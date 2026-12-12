import { NextResponse } from "next/server";
import {
  formatDateDDMMYYYY,
  formatDateTimeIST,
  generateId,
  getWeekdayShortIST,
} from "@/lib/utils";
import { requireRole } from "@/server/auth";
import { mutateServerStore, scopeWorkspaceForUser } from "@/server/store";
import type { Appointment } from "@/types/index";

export async function POST(request: Request) {
  const auth = requireRole(request, ["Admin", "Doctor", "Patient"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as {
      patientId?: string;
      doctorId?: string;
      date?: string;
      timeSlot?: string;
      reason?: string;
    };

    const targetPatientId =
      auth.user.role === "Patient"
        ? auth.user.patientId ?? ""
        : typeof body.patientId === "string"
        ? body.patientId.trim()
        : "";
    const doctorId = typeof body.doctorId === "string" ? body.doctorId.trim() : "";
    const date = typeof body.date === "string" ? body.date.trim() : "";
    const timeSlot = typeof body.timeSlot === "string" ? body.timeSlot.trim() : "";

    if (!targetPatientId || !doctorId || !date || !timeSlot) {
      return NextResponse.json(
        { error: "Patient, doctor, date, and available slot are required." },
        { status: 400 }
      );
    }

    const outcome = await mutateServerStore((store) => {
      const patient = store.workspace.patients.find(
        (p) => p.id === targetPatientId
      );
      const doctor = store.workspace.doctors.find((d) => d.id === doctorId);
      if (!patient || !doctor) {
        return { error: "Selected patient or doctor does not exist.", status: 404 as const };
      }

      const weekday = getWeekdayShortIST(date);
      if (!weekday || !doctor.availabilityDays.includes(weekday)) {
        return {
          error: `${doctor.name} is unavailable on ${weekday ?? "selected day"}. Available days: ${doctor.availabilityDays.join(", ")}.`,
          status: 409 as const,
        };
      }

      if (!doctor.slots.includes(timeSlot)) {
        return {
          error: `${timeSlot} is not in ${doctor.name}'s active schedule.`,
          status: 409 as const,
        };
      }

      const alreadyBooked = store.workspace.appointments.some(
        (a) =>
          a.doctorId === doctor.id &&
          a.date === date &&
          a.timeSlot === timeSlot &&
          a.status !== "Cancelled"
      );
      if (alreadyBooked) {
        return {
          error: `Slot ${timeSlot} on ${formatDateDDMMYYYY(date)} is already booked.`,
          status: 409 as const,
        };
      }

      const newApt: Appointment = {
        id: generateId("APT", store.workspace.appointments.length),
        patientId: patient.id,
        patientName: patient.fullName,
        doctorId: doctor.id,
        doctorName: doctor.name,
        department: doctor.department,
        date,
        timeSlot,
        reason:
          typeof body.reason === "string" && body.reason.trim()
            ? body.reason.trim()
            : "General clinical consultation",
        status: "Confirmed",
        createdAt: new Date().toISOString(),
      };

      store.workspace.appointments = [newApt, ...store.workspace.appointments];
      store.workspace.activities = [
        {
          id: `ACT-${Date.now()}`,
          type: "appointment_booked" as const,
          title: "Appointment booked",
          description: `${patient.fullName} scheduled with ${doctor.name} (${formatDateDDMMYYYY(
            date
          )} · ${timeSlot} IST)`,
          timestamp: formatDateTimeIST(),
        },
        ...store.workspace.activities,
      ].slice(0, 20);
      store.workspace.notifications = [
        {
          id: `NOTIF-${Date.now()}`,
          title: "Appointment Confirmed",
          detail: `${patient.fullName} confirmed with ${doctor.name} on ${formatDateDDMMYYYY(
            date
          )} at ${timeSlot} IST.`,
          category: "Appointment" as const,
          read: false,
          timestamp: formatDateTimeIST(),
          patientId: patient.id,
        },
        ...store.workspace.notifications,
      ].slice(0, 20);

      return {
        status: 201 as const,
        appointment: newApt,
        ...scopeWorkspaceForUser(store.workspace, auth.user),
      };
    });

    if ("error" in outcome) {
      return NextResponse.json({ error: outcome.error }, { status: outcome.status });
    }
    return NextResponse.json(outcome, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Unable to book appointment." },
      { status: 400 }
    );
  }
}

export async function PATCH(request: Request) {
  const auth = requireRole(request, ["Admin", "Doctor", "Patient"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as {
      action?: "reschedule" | "cancel" | "confirm" | "remind" | "doctor_availability";
      id?: string;
      date?: string;
      timeSlot?: string;
      doctorId?: string;
      availabilityDays?: string[];
      slots?: string[];
    };

    if (body.action === "doctor_availability") {
      if (auth.user.role === "Patient") {
        return NextResponse.json(
          { error: "Patients cannot modify doctor availability." },
          { status: 403 }
        );
      }
      const docId = typeof body.doctorId === "string" ? body.doctorId : "";
      if (
        auth.user.role === "Doctor" &&
        auth.user.doctorId &&
        auth.user.doctorId !== docId
      ) {
        return NextResponse.json(
          { error: "Doctors may only update their own availability." },
          { status: 403 }
        );
      }
      const res = await mutateServerStore((store) => {
        const doc = store.workspace.doctors.find((d) => d.id === docId);
        if (!doc) return null;
        if (Array.isArray(body.availabilityDays) && body.availabilityDays.length > 0) {
          doc.availabilityDays = body.availabilityDays;
        }
        if (Array.isArray(body.slots) && body.slots.length > 0) {
          doc.slots = body.slots;
        }
        return scopeWorkspaceForUser(store.workspace, auth.user);
      });
      if (!res) {
        return NextResponse.json({ error: "Doctor not found." }, { status: 404 });
      }
      return NextResponse.json(res);
    }

    const aptId = typeof body.id === "string" ? body.id.trim() : "";
    if (!aptId) {
      return NextResponse.json({ error: "Appointment ID is required." }, { status: 400 });
    }

    const outcome = await mutateServerStore((store) => {
      const idx = store.workspace.appointments.findIndex((a) => a.id === aptId);
      if (idx < 0) {
        return { error: "Appointment not found.", status: 404 as const };
      }
      const cur = store.workspace.appointments[idx];
      if (auth.user.role === "Patient" && cur.patientId !== auth.user.patientId) {
        return {
          error: "Patients may only manage their own appointments.",
          status: 403 as const,
        };
      }

      if (body.action === "cancel") {
        store.workspace.appointments[idx] = { ...cur, status: "Cancelled" };
      } else if (body.action === "confirm") {
        store.workspace.appointments[idx] = { ...cur, status: "Confirmed" };
      } else if (body.action === "remind") {
        const reminderTs = formatDateTimeIST();
        store.workspace.appointments[idx] = {
          ...cur,
          reminderSent: true,
          reminderSentAt: reminderTs,
        };
        store.workspace.notifications = [
          {
            id: `NOTIF-${Date.now()}`,
            title: "Appointment Reminder",
            detail: `Reminder: ${cur.patientName} has an appointment with ${cur.doctorName} on ${formatDateDDMMYYYY(
              cur.date
            )} at ${cur.timeSlot} IST.`,
            category: "Appointment" as const,
            read: false,
            timestamp: reminderTs,
            patientId: cur.patientId,
          },
          ...store.workspace.notifications,
        ].slice(0, 20);
      } else if (body.action === "reschedule") {
        const nextDate = typeof body.date === "string" ? body.date.trim() : cur.date;
        const nextSlot =
          typeof body.timeSlot === "string" ? body.timeSlot.trim() : "";
        if (!nextSlot) {
          return {
            error: "Please select an available slot to reschedule.",
            status: 400 as const,
          };
        }

        const doctor = store.workspace.doctors.find((d) => d.id === cur.doctorId);
        const weekday = getWeekdayShortIST(nextDate);
        if (doctor && (!weekday || !doctor.availabilityDays.includes(weekday))) {
          return {
            error: `${doctor.name} is not available on ${weekday ?? "selected day"}.`,
            status: 409 as const,
          };
        }
        if (doctor && !doctor.slots.includes(nextSlot)) {
          return {
            error: `${nextSlot} is not a valid slot for ${doctor.name}.`,
            status: 409 as const,
          };
        }

        const conflict = store.workspace.appointments.some(
          (a) =>
            a.id !== cur.id &&
            a.doctorId === cur.doctorId &&
            a.date === nextDate &&
            a.timeSlot === nextSlot &&
            a.status !== "Cancelled"
        );
        if (conflict) {
          return {
            error: `Slot ${nextSlot} on ${formatDateDDMMYYYY(nextDate)} is already booked.`,
            status: 409 as const,
          };
        }

        store.workspace.appointments[idx] = {
          ...cur,
          date: nextDate,
          timeSlot: nextSlot,
          status: "Rescheduled",
        };
      } else {
        return { error: "Invalid appointment action.", status: 400 as const };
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
      { error: "Unable to update appointment." },
      { status: 400 }
    );
  }
}
