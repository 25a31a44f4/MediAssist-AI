import { NextResponse } from "next/server";
import { formatDateTimeIST, formatTimeIST } from "@/lib/utils";
import { requireRole } from "@/server/auth";
import { mutateServerStore, scopeWorkspaceForUser } from "@/server/store";
import type { MediAssistState, QueueItem } from "@/types/index";

function computeEstimatedWait(
  state: MediAssistState,
  doctorId: string,
  waitingAheadCount: number
): { mins: number | null; basis: string } {
  const timedForDoc = state.queue.filter(
    (q) =>
      q.doctorId === doctorId &&
      q.status === "Completed" &&
      typeof q.durationMins === "number" &&
      q.durationMins > 0
  );
  const timedClinic = state.queue.filter(
    (q) =>
      q.status === "Completed" &&
      typeof q.durationMins === "number" &&
      q.durationMins > 0
  );

  if (timedForDoc.length >= 2) {
    const avg =
      timedForDoc.reduce((sum, q) => sum + (q.durationMins ?? 0), 0) /
      timedForDoc.length;
    return {
      mins: Math.max(5, Math.round(avg * (waitingAheadCount + 1))),
      basis: `Based on ${timedForDoc.length} timed doctor consultations`,
    };
  }

  if (timedClinic.length >= 2) {
    const avg =
      timedClinic.reduce((sum, q) => sum + (q.durationMins ?? 0), 0) /
      timedClinic.length;
    return {
      mins: Math.max(5, Math.round(avg * (waitingAheadCount + 1))),
      basis: `Based on ${timedClinic.length} timed clinic consultations`,
    };
  }

  return {
    mins: null,
    basis: "Insufficient timing history",
  };
}

export async function POST(request: Request) {
  const auth = requireRole(request, ["Admin", "Doctor", "Patient"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as {
      appointmentId?: string;
      patientId?: string;
      doctorId?: string;
    };

    const outcome = await mutateServerStore((store) => {
      let patientId =
        auth.user.role === "Patient"
          ? auth.user.patientId ?? ""
          : typeof body.patientId === "string"
          ? body.patientId.trim()
          : "";
      let doctorId = typeof body.doctorId === "string" ? body.doctorId.trim() : "";
      const appointmentId =
        typeof body.appointmentId === "string" && body.appointmentId.trim()
          ? body.appointmentId.trim()
          : undefined;

      if (appointmentId) {
        const apt = store.workspace.appointments.find(
          (a) => a.id === appointmentId
        );
        if (!apt) {
          return { error: "Linked appointment not found.", status: 404 as const };
        }
        if (apt.status === "Cancelled") {
          return {
            error: "Cannot issue a queue token for a cancelled appointment.",
            status: 409 as const,
          };
        }
        if (auth.user.role === "Patient" && apt.patientId !== auth.user.patientId) {
          return {
            error: "Patients may only check in for their own appointments.",
            status: 403 as const,
          };
        }
        const existingToken = store.workspace.queue.find(
          (q) => q.appointmentId === apt.id && q.status !== "Completed"
        );
        if (existingToken) {
          return {
            error: `Appointment ${apt.id} already has active token ${existingToken.tokenNumber}.`,
            status: 409 as const,
          };
        }
        patientId = apt.patientId;
        doctorId = apt.doctorId;
      }

      const patient = store.workspace.patients.find((p) => p.id === patientId);
      const doctor = store.workspace.doctors.find((d) => d.id === doctorId);
      if (!patient || !doctor) {
        return { error: "Valid patient and doctor are required.", status: 404 as const };
      }

      const waitingAhead = store.workspace.queue.filter(
        (q) => q.doctorId === doctor.id && q.status !== "Completed"
      ).length;

      const waitCalc = computeEstimatedWait(store.workspace, doctor.id, waitingAhead);
      const tokenNumber = `TKN-${104 + store.workspace.queue.length}`;

      const entry: QueueItem = {
        id: `QUE-${Date.now()}`,
        tokenNumber,
        patientId: patient.id,
        patientName: patient.fullName,
        doctorId: doctor.id,
        doctorName: doctor.name,
        department: doctor.department,
        appointmentId,
        status: "Waiting",
        estimatedWaitMins: waitCalc.mins,
        waitBasis: waitCalc.basis,
        checkedInAt: formatTimeIST(new Date()),
      };

      store.workspace.queue = [...store.workspace.queue, entry];

      if (appointmentId) {
        const apt = store.workspace.appointments.find((a) => a.id === appointmentId);
        if (apt) apt.queueToken = tokenNumber;
      }

      store.workspace.notifications = [
        {
          id: `NOTIF-${Date.now()}`,
          title: `Token ${tokenNumber} Issued`,
          detail: `${patient.fullName} checked in for ${doctor.name}${
            appointmentId ? ` (${appointmentId})` : ""
          }.`,
          category: "Queue" as const,
          read: false,
          timestamp: formatDateTimeIST(),
          patientId: patient.id,
        },
        ...store.workspace.notifications,
      ].slice(0, 20);

      return {
        status: 201 as const,
        queueItem: entry,
        ...scopeWorkspaceForUser(store.workspace, auth.user),
      };
    });

    if ("error" in outcome) {
      return NextResponse.json({ error: outcome.error }, { status: outcome.status });
    }
    return NextResponse.json(outcome, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Unable to issue queue token." },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  const auth = requireRole(request, ["Admin", "Doctor"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as {
      id?: string;
      status?: QueueItem["status"];
    };
    const id = typeof body.id === "string" ? body.id.trim() : "";
    const nextStatus = body.status;

    if (
      !id ||
      (nextStatus !== "Waiting" &&
        nextStatus !== "In Consultation" &&
        nextStatus !== "Completed")
    ) {
      return NextResponse.json(
        { error: "Valid queue item ID and status are required." },
        { status: 400 }
      );
    }

    const outcome = await mutateServerStore((store) => {
      const target = store.workspace.queue.find((q) => q.id === id);
      if (!target) {
        return { error: "Queue item not found.", status: 404 as const };
      }

      const nowIso = new Date().toISOString();

      if (nextStatus === "In Consultation") {
        for (const q of store.workspace.queue) {
          if (
            q.doctorId === target.doctorId &&
            q.status === "In Consultation" &&
            q.id !== target.id
          ) {
            const startedMs = q.startedAt ? Date.parse(q.startedAt) : NaN;
            const dur = Number.isFinite(startedMs)
              ? Math.max(5, Math.round((Date.now() - startedMs) / 60000))
              : 12;
            q.status = "Completed";
            q.estimatedWaitMins = 0;
            q.completedAt = nowIso;
            q.durationMins = dur;
          }
        }
        target.status = "In Consultation";
        target.estimatedWaitMins = 0;
        target.startedAt = nowIso;
      } else if (nextStatus === "Completed") {
        const startedMs = target.startedAt ? Date.parse(target.startedAt) : NaN;
        const dur = Number.isFinite(startedMs)
          ? Math.max(5, Math.round((Date.now() - startedMs) / 60000))
          : 12;
        target.status = "Completed";
        target.estimatedWaitMins = 0;
        target.completedAt = nowIso;
        target.durationMins = dur;

        if (target.appointmentId) {
          const apt = store.workspace.appointments.find(
            (a) => a.id === target.appointmentId
          );
          if (apt && apt.status !== "Cancelled") {
            apt.status = "Completed";
          }
        }
      } else {
        target.status = "Waiting";
        const waitCalc = computeEstimatedWait(store.workspace, target.doctorId, 0);
        target.estimatedWaitMins = waitCalc.mins;
        target.waitBasis = waitCalc.basis;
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
      { error: "Unable to update queue status." },
      { status: 400 }
    );
  }
}
