import { NextResponse } from "next/server";
import {
  formatDateDDMMYYYY,
  formatDateTimeIST,
  generateId,
} from "@/lib/utils";
import { requireRole } from "@/server/auth";
import { mutateServerStore, scopeWorkspaceForUser } from "@/server/store";
import type { FollowUpRecord } from "@/types/index";

export async function POST(request: Request) {
  const auth = requireRole(request, ["Admin", "Doctor"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as {
      patientId?: string;
      doctorName?: string;
      nextVisitDate?: string;
      reason?: string;
      consultationId?: string;
      appointmentId?: string;
    };

    const patientId = typeof body.patientId === "string" ? body.patientId.trim() : "";
    const nextVisitDate =
      typeof body.nextVisitDate === "string" ? body.nextVisitDate.trim() : "";
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";

    if (!patientId || !nextVisitDate || !reason) {
      return NextResponse.json(
        { error: "Patient, target follow-up date, and purpose are required." },
        { status: 400 }
      );
    }

    const outcome = await mutateServerStore((store) => {
      const patient = store.workspace.patients.find((p) => p.id === patientId);
      if (!patient) return null;

      const record: FollowUpRecord = {
        id: generateId("FU", store.workspace.followUps.length),
        patientId: patient.id,
        patientName: patient.fullName,
        doctorName:
          typeof body.doctorName === "string" && body.doctorName.trim()
            ? body.doctorName.trim()
            : auth.user.name,
        nextVisitDate,
        reason,
        status: "Scheduled",
        consultationId: body.consultationId,
        appointmentId: body.appointmentId,
      };
      store.workspace.followUps = [record, ...store.workspace.followUps];
      return scopeWorkspaceForUser(store.workspace, auth.user);
    });

    if (!outcome) {
      return NextResponse.json({ error: "Patient not found." }, { status: 404 });
    }
    return NextResponse.json(outcome, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Unable to create follow-up plan." },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  const auth = requireRole(request, ["Admin", "Doctor", "Patient"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as {
      id?: string;
      action?: "remind" | "complete" | "feedback";
      feedback?: string;
      rating?: number;
    };

    const id = typeof body.id === "string" ? body.id.trim() : "";
    if (!id) {
      return NextResponse.json(
        { error: "Follow-up ID is required." },
        { status: 400 }
      );
    }

    const outcome = await mutateServerStore((store) => {
      const idx = store.workspace.followUps.findIndex((f) => f.id === id);
      if (idx < 0) return { error: "Follow-up record not found.", status: 404 as const };

      const cur = store.workspace.followUps[idx];
      if (auth.user.role === "Patient" && cur.patientId !== auth.user.patientId) {
        return {
          error: "Patients may only submit feedback for their own follow-ups.",
          status: 403 as const,
        };
      }

      if (body.action === "remind") {
        if (auth.user.role === "Patient") {
          return {
            error: "Only clinical staff can dispatch follow-up reminders.",
            status: 403 as const,
          };
        }
        const ts = formatDateTimeIST();
        store.workspace.followUps[idx] = {
          ...cur,
          status: "Reminder Sent",
          reminderSentAt: ts,
        };
        store.workspace.notifications = [
          {
            id: `NOTIF-${Date.now()}`,
            title: "Follow-up Reminder Dispatched",
            detail: `Reminder sent to ${cur.patientName} for ${formatDateDDMMYYYY(
              cur.nextVisitDate
            )} with ${cur.doctorName}.`,
            category: "Follow-up" as const,
            read: false,
            timestamp: ts,
            patientId: cur.patientId,
          },
          ...store.workspace.notifications,
        ].slice(0, 20);
      } else {
        const rating =
          typeof body.rating === "number" && body.rating >= 1 && body.rating <= 5
            ? Math.round(body.rating)
            : cur.rating ?? 5;
        store.workspace.followUps[idx] = {
          ...cur,
          status: "Completed",
          feedback:
            typeof body.feedback === "string" && body.feedback.trim()
              ? body.feedback.trim()
              : cur.feedback || "Patient reported satisfactory recovery.",
          rating,
        };
      }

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
      { error: "Unable to update follow-up." },
      { status: 400 }
    );
  }
}
