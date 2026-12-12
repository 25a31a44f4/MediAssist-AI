import { NextResponse } from "next/server";
import { formatDateTimeIST, generateId } from "@/lib/utils";
import { requireRole } from "@/server/auth";
import { mutateServerStore, scopeWorkspaceForUser } from "@/server/store";
import type {
  ConsultationRecord,
  FollowUpRecord,
  PrescribedMedicine,
} from "@/types/index";

export async function POST(request: Request) {
  // Strictly authorized Doctors ONLY may create clinical consultation records
  const auth = requireRole(request, ["Doctor"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as {
      patientId?: string;
      appointmentId?: string;
      symptoms?: string;
      examinationNotes?: string;
      diagnosis?: string;
      treatmentDetails?: string;
      prescription?: PrescribedMedicine[];
      followUpDate?: string;
      followUpReason?: string;
    };

    const patientId = typeof body.patientId === "string" ? body.patientId.trim() : "";
    const symptoms = typeof body.symptoms === "string" ? body.symptoms.trim() : "";
    const diagnosis = typeof body.diagnosis === "string" ? body.diagnosis.trim() : "";

    if (!patientId || !symptoms || !diagnosis) {
      return NextResponse.json(
        { error: "Patient, current symptoms, and diagnosis are required." },
        { status: 400 }
      );
    }

    const cleanedRx: PrescribedMedicine[] = Array.isArray(body.prescription)
      ? body.prescription
          .filter((r) => r && typeof r.name === "string" && r.name.trim() !== "")
          .map((r) => ({
            name: r.name.trim(),
            dosage: typeof r.dosage === "string" ? r.dosage.trim() : "As directed",
            frequency:
              typeof r.frequency === "string" ? r.frequency.trim() : "As directed",
            duration:
              typeof r.duration === "string" ? r.duration.trim() : "As advised",
          }))
      : [];

    const outcome = await mutateServerStore((store) => {
      const patient = store.workspace.patients.find((p) => p.id === patientId);
      if (!patient) {
        return { error: "Selected patient not found.", status: 404 as const };
      }

      const consultationId = `CON-${503 + store.workspace.consultations.length}`;
      const followUpDate =
        typeof body.followUpDate === "string" && body.followUpDate.trim()
          ? body.followUpDate.trim()
          : undefined;
      const followUpReason =
        typeof body.followUpReason === "string" && body.followUpReason.trim()
          ? body.followUpReason.trim()
          : followUpDate
          ? `Follow-up for ${diagnosis}`
          : undefined;

      const record: ConsultationRecord = {
        id: consultationId,
        patientId: patient.id,
        patientName: patient.fullName,
        doctorId: auth.user.doctorId,
        doctorName: auth.user.name,
        appointmentId:
          typeof body.appointmentId === "string" && body.appointmentId.trim()
            ? body.appointmentId.trim()
            : undefined,
        symptoms,
        examinationNotes:
          typeof body.examinationNotes === "string"
            ? body.examinationNotes.trim()
            : "",
        diagnosis,
        treatmentDetails:
          typeof body.treatmentDetails === "string"
            ? body.treatmentDetails.trim()
            : "",
        prescription: cleanedRx,
        followUpDate,
        followUpReason,
        pharmacyStatus: cleanedRx.length > 0 ? "Pending Verification" : undefined,
        createdAt: new Date().toISOString(),
      };

      store.workspace.consultations = [record, ...store.workspace.consultations];

      // Sync appointment & active queue if linked
      if (record.appointmentId) {
        const apt = store.workspace.appointments.find(
          (a) => a.id === record.appointmentId
        );
        if (apt) {
          apt.status = "Completed";
          apt.consultationId = consultationId;
        }
      }

      for (const q of store.workspace.queue) {
        if (
          q.patientId === patient.id &&
          q.status === "In Consultation" &&
          (!auth.user.doctorId || q.doctorId === auth.user.doctorId)
        ) {
          q.status = "Completed";
          q.estimatedWaitMins = 0;
          q.completedAt = new Date().toISOString();
        }
      }

      // Sync Follow-up recommendation into Module 07
      if (followUpDate) {
        const fu: FollowUpRecord = {
          id: generateId("FU", store.workspace.followUps.length),
          patientId: patient.id,
          patientName: patient.fullName,
          doctorName: auth.user.name,
          nextVisitDate: followUpDate,
          reason: followUpReason || `Review ${diagnosis}`,
          status: "Scheduled",
          consultationId,
          appointmentId: record.appointmentId,
        };
        store.workspace.followUps = [fu, ...store.workspace.followUps];
      }

      // Notify Pharmacist if prescription was issued
      if (cleanedRx.length > 0) {
        store.workspace.notifications = [
          {
            id: `NOTIF-${Date.now()}`,
            title: "New Clinical Prescription Ready for Verification",
            detail: `${auth.user.name} prescribed ${cleanedRx.length} medicine(s) for ${patient.fullName} (${consultationId}).`,
            category: "Pharmacy" as const,
            read: false,
            timestamp: formatDateTimeIST(),
            patientId: patient.id,
          },
          ...store.workspace.notifications,
        ].slice(0, 20);
      }

      store.workspace.activities = [
        {
          id: `ACT-${Date.now()}`,
          type: "consultation_completed" as const,
          title: "Consultation completed",
          description: `${auth.user.name} saved consultation (${consultationId}) & ${cleanedRx.length} Rx item(s) for ${patient.fullName}`,
          timestamp: formatDateTimeIST(),
        },
        ...store.workspace.activities,
      ].slice(0, 20);

      return {
        status: 201 as const,
        consultation: record,
        ...scopeWorkspaceForUser(store.workspace, auth.user),
      };
    });

    if ("error" in outcome) {
      return NextResponse.json({ error: outcome.error }, { status: outcome.status });
    }
    return NextResponse.json(outcome, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Failed to save clinical consultation." },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  const auth = requireRole(request, ["Doctor", "Pharmacist"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as {
      id?: string;
      action?: "edit" | "pharmacy_verify";
      symptoms?: string;
      examinationNotes?: string;
      diagnosis?: string;
      treatmentDetails?: string;
      prescription?: PrescribedMedicine[];
      followUpDate?: string;
      followUpReason?: string;
    };

    const id = typeof body.id === "string" ? body.id.trim() : "";
    if (!id) {
      return NextResponse.json(
        { error: "Consultation ID is required." },
        { status: 400 }
      );
    }

    if (body.action !== "pharmacy_verify" && auth.user.role !== "Doctor") {
      return NextResponse.json(
        { error: "Only authorized Doctors may modify clinical consultation records." },
        { status: 403 }
      );
    }

    const outcome = await mutateServerStore((store) => {
      const idx = store.workspace.consultations.findIndex((c) => c.id === id);
      if (idx < 0) return null;

      const cur = store.workspace.consultations[idx];
      if (body.action === "pharmacy_verify") {
        store.workspace.consultations[idx] = {
          ...cur,
          pharmacyStatus: "Verified",
          verifiedBy: auth.user.name,
        };
      } else {
        store.workspace.consultations[idx] = {
          ...cur,
          symptoms: body.symptoms?.trim() || cur.symptoms,
          examinationNotes:
            typeof body.examinationNotes === "string"
              ? body.examinationNotes.trim()
              : cur.examinationNotes,
          diagnosis: body.diagnosis?.trim() || cur.diagnosis,
          treatmentDetails:
            typeof body.treatmentDetails === "string"
              ? body.treatmentDetails.trim()
              : cur.treatmentDetails,
          prescription: Array.isArray(body.prescription)
            ? body.prescription
            : cur.prescription,
          followUpDate: body.followUpDate ?? cur.followUpDate,
          followUpReason: body.followUpReason ?? cur.followUpReason,
        };
      }

      return scopeWorkspaceForUser(store.workspace, auth.user);
    });

    if (!outcome) {
      return NextResponse.json(
        { error: "Consultation record not found." },
        { status: 404 }
      );
    }
    return NextResponse.json(outcome);
  } catch {
    return NextResponse.json(
      { error: "Unable to update consultation record." },
      { status: 400 }
    );
  }
}
