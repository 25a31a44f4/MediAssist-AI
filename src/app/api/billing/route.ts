import { NextResponse } from "next/server";
import { formatDateTimeIST, formatINR } from "@/lib/utils";
import { requireRole } from "@/server/auth";
import { mutateServerStore, scopeWorkspaceForUser } from "@/server/store";
import type { BillingInvoice, IndianPaymentMethod } from "@/types/index";

const VALID_METHODS: IndianPaymentMethod[] = [
  "UPI",
  "Google Pay",
  "PhonePe",
  "QR Code",
  "Debit Card",
  "Credit Card",
  "Cash",
];

export async function POST(request: Request) {
  const auth = requireRole(request, ["Admin", "Pharmacist"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as {
      patientId?: string;
      consultationCharge?: number;
      labCharge?: number;
      medicineCharge?: number;
      discountAmount?: number;
      paymentMethod?: IndianPaymentMethod;
      notes?: string;
      syncFromRecords?: boolean;
    };

    const patientId = typeof body.patientId === "string" ? body.patientId.trim() : "";
    if (!patientId) {
      return NextResponse.json(
        { error: "Patient selection is required." },
        { status: 400 }
      );
    }

    const method: IndianPaymentMethod = VALID_METHODS.includes(
      body.paymentMethod as IndianPaymentMethod
    )
      ? (body.paymentMethod as IndianPaymentMethod)
      : "UPI";

    const outcome = await mutateServerStore((store) => {
      const patient = store.workspace.patients.find((p) => p.id === patientId);
      if (!patient) return null;

      const invNumber = `INV-2027-${885 + store.workspace.billing.length}`;

      let consultationCharge = Math.max(
        0,
        Number(body.consultationCharge) || 0
      );
      let labCharge = Math.max(0, Number(body.labCharge) || 0);
      let medicineCharge = Math.max(0, Number(body.medicineCharge) || 0);
      const linkedConsultationIds: string[] = [];
      const linkedLabIds: string[] = [];
      const linkedDispenseIds: string[] = [];

      if (body.syncFromRecords) {
        const unbilledConsultations = store.workspace.consultations.filter(
          (c) => c.patientId === patient.id && !c.billedInvoiceId
        );
        const unbilledLabs = store.workspace.labTests.filter(
          (l) => l.patientId === patient.id && !l.billedInvoiceId
        );
        const unbilledDispenses = store.workspace.dispenseLogs.filter(
          (d) => d.patientId === patient.id && !d.billedInvoiceId
        );

        let syncedConsultFee = 0;
        for (const c of unbilledConsultations) {
          const doc = store.workspace.doctors.find(
            (d) => d.id === c.doctorId || d.name === c.doctorName
          );
          syncedConsultFee += doc?.consultationFee ?? 700;
          c.billedInvoiceId = invNumber;
          linkedConsultationIds.push(c.id);
        }

        let syncedLabFee = 0;
        for (const l of unbilledLabs) {
          syncedLabFee += l.charge;
          l.billedInvoiceId = invNumber;
          linkedLabIds.push(l.id);
        }

        let syncedMedFee = 0;
        for (const d of unbilledDispenses) {
          syncedMedFee += d.totalCharge;
          d.billedInvoiceId = invNumber;
          linkedDispenseIds.push(d.id);
        }

        if (syncedConsultFee > 0 || syncedLabFee > 0 || syncedMedFee > 0) {
          consultationCharge = syncedConsultFee;
          labCharge = syncedLabFee;
          medicineCharge = syncedMedFee;
        }
      }

      const gross = consultationCharge + labCharge + medicineCharge;
      const discount = Math.min(
        gross,
        Math.max(0, Number(body.discountAmount) || 0)
      );
      const totalAmount = Math.max(0, gross - discount);

      const newInvoice: BillingInvoice = {
        id: `BILL-${Date.now()}`,
        invoiceNumber: invNumber,
        patientId: patient.id,
        patientName: patient.fullName,
        consultationCharge,
        labCharge,
        medicineCharge,
        discountAmount: discount,
        totalAmount,
        paymentMethod: method,
        paymentStatus: "Pending",
        transactionRef: `DEMO-${method.replace(/\s+/g, "").toUpperCase()}-${String(
          Date.now()
        ).slice(-5)}`,
        linkedConsultationIds,
        linkedLabIds,
        linkedDispenseIds,
        issuedAt: new Date().toISOString(),
        notes:
          typeof body.notes === "string" && body.notes.trim()
            ? body.notes.trim()
            : "Consolidated hospital invoice (Demo)",
      };

      store.workspace.billing = [newInvoice, ...store.workspace.billing];
      store.workspace.notifications = [
        {
          id: `NOTIF-${Date.now()}`,
          title: `Invoice ${invNumber} Generated`,
          detail: `INR ${formatINR(totalAmount)} invoice issued for ${patient.fullName}.`,
          category: "Billing" as const,
          read: false,
          timestamp: formatDateTimeIST(),
          patientId: patient.id,
        },
        ...store.workspace.notifications,
      ].slice(0, 20);

      return {
        invoice: newInvoice,
        ...scopeWorkspaceForUser(store.workspace, auth.user),
      };
    });

    if (!outcome) {
      return NextResponse.json({ error: "Patient not found." }, { status: 404 });
    }
    return NextResponse.json(outcome, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Unable to generate invoice." },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  const auth = requireRole(request, ["Admin", "Pharmacist", "Patient"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as {
      id?: string;
      paymentStatus?: BillingInvoice["paymentStatus"];
      paymentMethod?: IndianPaymentMethod;
    };

    const id = typeof body.id === "string" ? body.id.trim() : "";
    const status = body.paymentStatus;
    if (
      !id ||
      (status !== "Paid" && status !== "Pending" && status !== "Failed")
    ) {
      return NextResponse.json(
        { error: "Valid invoice ID and payment status are required." },
        { status: 400 }
      );
    }

    const outcome = await mutateServerStore((store) => {
      const idx = store.workspace.billing.findIndex((b) => b.id === id);
      if (idx < 0) {
        return { error: "Invoice not found.", status: 404 as const };
      }
      const cur = store.workspace.billing[idx];
      if (auth.user.role === "Patient" && cur.patientId !== auth.user.patientId) {
        return {
          error: "Patients may only update payment on their own invoices.",
          status: 403 as const,
        };
      }

      const method =
        body.paymentMethod && VALID_METHODS.includes(body.paymentMethod)
          ? body.paymentMethod
          : cur.paymentMethod;
      const nextRef = `DEMO-${status.toUpperCase()}-${String(Date.now()).slice(
        -5
      )}`;

      store.workspace.billing[idx] = {
        ...cur,
        paymentStatus: status,
        paymentMethod: method,
        transactionRef: nextRef,
        paidAt: status === "Paid" ? new Date().toISOString() : cur.paidAt,
      };

      store.workspace.activities = [
        {
          id: `ACT-${Date.now()}`,
          type: "payment_updated" as const,
          title: `Demo payment ${status.toLowerCase()}`,
          description: `${cur.invoiceNumber} (${formatINR(
            cur.totalAmount
          )}) marked ${status} via ${method} [DEMO MODE]`,
          timestamp: formatDateTimeIST(),
        },
        ...store.workspace.activities,
      ].slice(0, 20);

      return {
        status: 200 as const,
        ...scopeWorkspaceForUser(store.workspace, auth.user),
      };
    });

    if ("error" in outcome) {
      return NextResponse.json({ error: outcome.error }, { status: outcome.status });
    }
    return NextResponse.json(outcome);
  } catch {
    return NextResponse.json(
      { error: "Unable to update payment status." },
      { status: 400 }
    );
  }
}
