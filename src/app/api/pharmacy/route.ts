import { NextResponse } from "next/server";
import {
  formatDateTimeIST,
  generateId,
  getExpiryStatus,
} from "@/lib/utils";
import { requireRole } from "@/server/auth";
import { mutateServerStore, scopeWorkspaceForUser } from "@/server/store";
import type { PharmacyDispenseRecord, PharmacyItem } from "@/types/index";

export async function POST(request: Request) {
  const auth = requireRole(request, ["Pharmacist", "Admin"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as {
      action?: "add" | "dispense";
      // Add fields
      name?: string;
      category?: string;
      quantity?: number;
      reorderThreshold?: number;
      unitPrice?: number;
      expiryDate?: string;
      // Dispense fields
      pharmacyItemId?: string;
      patientId?: string;
      quantityDispensed?: number;
      consultationId?: string;
    };

    if (body.action === "dispense") {
      if (auth.user.role !== "Pharmacist") {
        return NextResponse.json(
          { error: "Only an authorized Pharmacist may dispense medicines." },
          { status: 403 }
        );
      }

      const itemId = typeof body.pharmacyItemId === "string" ? body.pharmacyItemId : "";
      const patientId = typeof body.patientId === "string" ? body.patientId : "";
      const qty =
        typeof body.quantityDispensed === "number" &&
        Number.isFinite(body.quantityDispensed)
          ? Math.floor(body.quantityDispensed)
          : 1;

      if (!itemId || !patientId || qty <= 0) {
        return NextResponse.json(
          { error: "Valid medicine, patient, and positive quantity are required." },
          { status: 400 }
        );
      }

      const outcome = await mutateServerStore((store) => {
        const item = store.workspace.pharmacy.find((m) => m.id === itemId);
        const patient = store.workspace.patients.find((p) => p.id === patientId);
        if (!item || !patient) {
          return { error: "Medicine or patient not found.", status: 404 as const };
        }

        if (getExpiryStatus(item.expiryDate) === "Expired") {
          return {
            error: `Cannot dispense ${item.name} (Batch ${item.batchNumber}) because it is expired.`,
            status: 409 as const,
          };
        }

        if (item.quantity < qty) {
          return {
            error: `Insufficient stock for ${item.name}. Available: ${item.quantity}, requested: ${qty}.`,
            status: 409 as const,
          };
        }

        item.quantity -= qty;
        item.lastDispensedTo = patient.fullName;
        item.verifiedBy = auth.user.name;

        const dispenseRecord: PharmacyDispenseRecord = {
          id: generateId("DSP", store.workspace.dispenseLogs.length),
          patientId: patient.id,
          patientName: patient.fullName,
          pharmacyItemId: item.id,
          medicineName: item.name,
          quantityDispensed: qty,
          unitPrice: item.unitPrice,
          totalCharge: qty * item.unitPrice,
          dispensedBy: auth.user.name,
          verifiedBy: auth.user.name,
          consultationId: body.consultationId,
          dispensedAt: new Date().toISOString(),
        };

        store.workspace.dispenseLogs = [
          dispenseRecord,
          ...store.workspace.dispenseLogs,
        ];

        if (body.consultationId) {
          const con = store.workspace.consultations.find(
            (c) => c.id === body.consultationId
          );
          if (con) {
            con.pharmacyStatus = "Dispensed";
            con.verifiedBy = auth.user.name;
          }
        }

        if (item.quantity <= item.reorderThreshold) {
          store.workspace.notifications = [
            {
              id: `NOTIF-${Date.now()}`,
              title: "Pharmacy Low Stock Alert",
              detail: `${item.name} dropped to ${item.quantity} unit(s) after dispensing to ${patient.fullName}.`,
              category: "Pharmacy" as const,
              read: false,
              timestamp: formatDateTimeIST(),
            },
            ...store.workspace.notifications,
          ].slice(0, 20);
        }

        store.workspace.activities = [
          {
            id: `ACT-${Date.now()}`,
            type: "pharmacy_dispensed" as const,
            title: "Medicine dispensed",
            description: `${qty}x ${item.name} dispensed to ${patient.fullName} (${patient.id}) by ${auth.user.name}`,
            timestamp: formatDateTimeIST(),
          },
          ...store.workspace.activities,
        ].slice(0, 20);

        return {
          status: 201 as const,
          dispenseRecord,
          ...scopeWorkspaceForUser(store.workspace, auth.user),
        };
      });

      if ("error" in outcome) {
        return NextResponse.json({ error: outcome.error }, { status: outcome.status });
      }
      return NextResponse.json(outcome, { status: 201 });
    }

    // Add inventory batch
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const expiryDate = typeof body.expiryDate === "string" ? body.expiryDate : "";
    const quantity =
      typeof body.quantity === "number" && Number.isFinite(body.quantity)
        ? Math.max(1, Math.floor(body.quantity))
        : 50;
    const unitPrice =
      typeof body.unitPrice === "number" && Number.isFinite(body.unitPrice)
        ? Math.max(1, Math.round(body.unitPrice))
        : 120;

    if (!name || !expiryDate) {
      return NextResponse.json(
        { error: "Medicine name and expiry date are required." },
        { status: 400 }
      );
    }

    const outcome = await mutateServerStore((store) => {
      const newItem: PharmacyItem = {
        id: generateId("MED", store.workspace.pharmacy.length),
        name,
        category:
          typeof body.category === "string" && body.category.trim()
            ? body.category.trim()
            : "General",
        quantity,
        reorderThreshold:
          typeof body.reorderThreshold === "number" && body.reorderThreshold > 0
            ? Math.floor(body.reorderThreshold)
            : 30,
        unitPrice,
        expiryDate,
        batchNumber: `BCH-${2740 + store.workspace.pharmacy.length}`,
        verifiedBy: auth.user.name,
      };
      store.workspace.pharmacy = [newItem, ...store.workspace.pharmacy];
      return {
        item: newItem,
        ...scopeWorkspaceForUser(store.workspace, auth.user),
      };
    });

    return NextResponse.json(outcome, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Pharmacy operation failed." },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  const auth = requireRole(request, ["Pharmacist", "Admin"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as {
      id?: string;
      addUnits?: number;
    };
    const id = typeof body.id === "string" ? body.id.trim() : "";
    const addUnits =
      typeof body.addUnits === "number" && Number.isFinite(body.addUnits)
        ? Math.max(1, Math.floor(body.addUnits))
        : 100;

    if (!id) {
      return NextResponse.json(
        { error: "Pharmacy item ID is required." },
        { status: 400 }
      );
    }

    const outcome = await mutateServerStore((store) => {
      const item = store.workspace.pharmacy.find((m) => m.id === id);
      if (!item) return null;
      item.quantity += addUnits;
      item.verifiedBy = auth.user.name;
      return scopeWorkspaceForUser(store.workspace, auth.user);
    });

    if (!outcome) {
      return NextResponse.json(
        { error: "Inventory item not found." },
        { status: 404 }
      );
    }
    return NextResponse.json(outcome);
  } catch {
    return NextResponse.json(
      { error: "Unable to restock pharmacy item." },
      { status: 400 }
    );
  }
}
