"use client";

import React, { useMemo, useState } from "react";
import {
  BellRing,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  Clock,
  Phone,
  RefreshCw,
  Stethoscope,
  XCircle,
} from "lucide-react";
import { apiRequest, type WorkspacePayload } from "@/lib/api-client";
import {
  formatDateDDMMYYYY,
  formatINR,
  getTodayIso,
  getWeekdayShortIST,
} from "@/lib/utils";
import type { MediAssistState, StaffProfile } from "@/types/index";

interface AppointmentSchedulingProps {
  state: MediAssistState;
  occupiedSlots: Record<string, string[]>;
  token: string;
  currentUser: StaffProfile;
  onWorkspaceSync: (payload: WorkspacePayload) => void;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function AppointmentScheduling({
  state,
  occupiedSlots,
  token,
  currentUser,
  onWorkspaceSync,
}: AppointmentSchedulingProps) {
  const isPatientRole = currentUser.role === "Patient";
  const canEditAvailability =
    currentUser.role === "Admin" || currentUser.role === "Doctor";

  const departments = useMemo(
    () => Array.from(new Set(state.doctors.map((d) => d.department))),
    [state.doctors]
  );

  const [selectedDept, setSelectedDept] = useState(
    departments[0] ?? "Cardiology"
  );
  const deptDoctors = useMemo(
    () => state.doctors.filter((d) => d.department === selectedDept),
    [state.doctors, selectedDept]
  );

  const [doctorId, setDoctorId] = useState(state.doctors[0]?.id ?? "");
  const activeDoctor =
    state.doctors.find((d) => d.id === doctorId) ??
    deptDoctors[0] ??
    state.doctors[0];

  const [patientId, setPatientId] = useState(
    currentUser.patientId ?? state.patients[0]?.id ?? ""
  );
  const [date, setDate] = useState(() => getTodayIso());
  const [selectedSlot, setSelectedSlot] = useState("");
  const [reason, setReason] = useState("");
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const selectedWeekday = useMemo(() => getWeekdayShortIST(date), [date]);
  const isDoctorAvailableOnDate = Boolean(
    activeDoctor &&
      selectedWeekday &&
      activeDoctor.availabilityDays.includes(selectedWeekday)
  );

  const bookedSlots = useMemo(() => {
    if (!activeDoctor) return new Set<string>();
    const key = `${activeDoctor.id}__${date}`;
    return new Set<string>(occupiedSlots[key] ?? []);
  }, [occupiedSlots, activeDoctor, date]);

  // Never display unavailable slots as available
  const availableSlots = useMemo(() => {
    if (!activeDoctor || !isDoctorAvailableOnDate) return [];
    return activeDoctor.slots.filter((slot) => !bookedSlots.has(slot));
  }, [activeDoctor, isDoctorAvailableOnDate, bookedSlots]);

  const handleDepartmentChange = (dept: string) => {
    setSelectedDept(dept);
    const first = state.doctors.find((d) => d.department === dept);
    if (first) setDoctorId(first.id);
    setSelectedSlot("");
  };

  const handleBookOrReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);

    if (!selectedSlot) {
      setNotice({
        type: "error",
        text: "Please select an available time-slot card.",
      });
      return;
    }

    setSubmitting(true);
    try {
      if (rescheduleId) {
        const res = await apiRequest<WorkspacePayload>("/api/appointments", {
          method: "PATCH",
          token,
          body: {
            action: "reschedule",
            id: rescheduleId,
            date,
            timeSlot: selectedSlot,
          },
        });
        onWorkspaceSync(res);
        setNotice({
          type: "success",
          text: `Appointment ${rescheduleId} rescheduled to ${formatDateDDMMYYYY(
            date
          )} · ${selectedSlot} IST.`,
        });
        setRescheduleId(null);
        setSelectedSlot("");
      } else {
        const effectivePatientId = isPatientRole
          ? currentUser.patientId ?? ""
          : patientId;
        const res = await apiRequest<WorkspacePayload>("/api/appointments", {
          method: "POST",
          token,
          body: {
            patientId: effectivePatientId,
            doctorId: activeDoctor?.id,
            date,
            timeSlot: selectedSlot,
            reason,
          },
        });
        onWorkspaceSync(res);
        setNotice({
          type: "success",
          text: `Appointment confirmed with ${activeDoctor?.name} on ${formatDateDDMMYYYY(
            date
          )} at ${selectedSlot} IST.`,
        });
        setSelectedSlot("");
        setReason("");
      }
    } catch (err) {
      setNotice({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Unable to complete appointment request.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAction = async (
    id: string,
    action: "cancel" | "confirm" | "remind"
  ) => {
    setNotice(null);
    try {
      const res = await apiRequest<WorkspacePayload>("/api/appointments", {
        method: "PATCH",
        token,
        body: { id, action },
      });
      onWorkspaceSync(res);
      setNotice({
        type: "success",
        text:
          action === "cancel"
            ? `Appointment ${id} has been cancelled.`
            : action === "remind"
            ? `Reminder sent for appointment ${id}.`
            : `Appointment ${id} confirmed.`,
      });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Action failed.",
      });
    }
  };

  const toggleDoctorDay = async (day: string) => {
    if (!activeDoctor || !canEditAvailability) return;
    const exists = activeDoctor.availabilityDays.includes(day);
    const nextDays = exists
      ? activeDoctor.availabilityDays.filter((d) => d !== day)
      : [...activeDoctor.availabilityDays, day];
    if (nextDays.length === 0) {
      setNotice({
        type: "error",
        text: "A doctor must retain at least one active clinic day.",
      });
      return;
    }
    try {
      const res = await apiRequest<WorkspacePayload>("/api/appointments", {
        method: "PATCH",
        token,
        body: {
          action: "doctor_availability",
          doctorId: activeDoctor.id,
          availabilityDays: nextDays,
        },
      });
      onWorkspaceSync(res);
      setNotice({
        type: "success",
        text: `Updated availability days for ${activeDoctor.name}.`,
      });
    } catch (err) {
      setNotice({
        type: "error",
        text:
          err instanceof Error ? err.message : "Failed to update availability.",
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-7 skyfall-glass rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#5C70A4]/15 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="skyfall-icon-chip flex h-9 w-9 items-center justify-center rounded-xl">
                <CalendarDays className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#182342]">
                  {rescheduleId
                    ? `Reschedule Appointment (${rescheduleId})`
                    : "Schedule Specialist Appointment"}
                </h2>
                <p className="text-xs text-[#44537A]">
                  Select department, consultant, date (DD-MM-YYYY), and open IST
                  slot
                </p>
              </div>
            </div>
            {rescheduleId && (
              <button
                type="button"
                onClick={() => setRescheduleId(null)}
                className="text-xs font-semibold text-[#5C70A4]"
              >
                Cancel Reschedule
              </button>
            )}
          </div>

          {notice && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2 border ${
                notice.type === "success"
                  ? "bg-[#5C70A4]/15 border-[#5C70A4]/30 text-[#182342]"
                  : "bg-[#FFCDCD]/70 border-[#9E3545]/35 text-[#9E3545]"
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{notice.text}</span>
            </div>
          )}

          <form onSubmit={handleBookOrReschedule} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#182342] mb-1">
                  Department
                </label>
                <select
                  value={selectedDept}
                  onChange={(e) => handleDepartmentChange(e.target.value)}
                  disabled={Boolean(rescheduleId)}
                  className="w-full rounded-xl bg-white/85 border border-white px-3 py-2 text-sm text-[#182342]"
                >
                  {departments.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#182342] mb-1">
                  Doctor
                </label>
                <select
                  value={activeDoctor?.id ?? ""}
                  onChange={(e) => {
                    setDoctorId(e.target.value);
                    setSelectedSlot("");
                  }}
                  disabled={Boolean(rescheduleId)}
                  className="w-full rounded-xl bg-white/85 border border-white px-3 py-2 text-sm text-[#182342]"
                >
                  {deptDoctors.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {activeDoctor && (
              <div className="rounded-xl bg-[#FFCDCD]/35 border border-white/80 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Stethoscope className="h-4 w-4 text-[#5C70A4]" />
                    <div>
                      <div className="text-xs font-bold text-[#182342]">
                        {activeDoctor.name} · {activeDoctor.specialty}
                      </div>
                      <div className="text-[11px] text-[#44537A] flex flex-wrap items-center gap-2">
                        <span>
                          Available: {activeDoctor.availabilityDays.join(", ")}
                        </span>
                        <span className="font-mono-num inline-flex items-center gap-1">
                          <Phone className="h-3 w-3 text-[#5C70A4]" />
                          {activeDoctor.phone}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="font-mono-num text-xs font-bold text-[#182342]">
                    Fee: {formatINR(activeDoctor.consultationFee)}
                  </div>
                </div>

                {canEditAvailability && (
                  <div className="pt-2 border-t border-white/60 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-[#44537A] mr-1">
                      Manage Days:
                    </span>
                    {WEEKDAYS.map((day) => {
                      const active = activeDoctor.availabilityDays.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => toggleDoctorDay(day)}
                          className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                            active
                              ? "bg-[#5C70A4] text-white"
                              : "bg-white/75 text-[#44537A] hover:bg-white"
                          }`}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#182342] mb-1">
                  Patient
                </label>
                {isPatientRole ? (
                  <div className="w-full rounded-xl bg-white/85 border border-white px-3 py-2 text-sm font-semibold text-[#182342]">
                    {currentUser.name} ({currentUser.patientId})
                  </div>
                ) : (
                  <select
                    value={patientId}
                    onChange={(e) => setPatientId(e.target.value)}
                    disabled={Boolean(rescheduleId)}
                    className="w-full rounded-xl bg-white/85 border border-white px-3 py-2 text-sm text-[#182342]"
                  >
                    {state.patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.fullName} ({p.id})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#182342] mb-1">
                  Appointment Date (IST)
                </label>
                <input
                  type="date"
                  value={date}
                  min={getTodayIso()}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setSelectedSlot("");
                  }}
                  className="w-full rounded-xl bg-white/85 border border-white px-3 py-2 text-sm text-[#182342]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-semibold text-[#182342]">
                  Available Time Slots ({formatDateDDMMYYYY(date)} ·{" "}
                  {selectedWeekday ?? "IST"})
                </label>
                <span className="text-[11px] text-[#44537A]">
                  {bookedSlots.size > 0
                    ? `${bookedSlots.size} occupied slot(s) hidden`
                    : "Asia/Kolkata (IST)"}
                </span>
              </div>

              {!isDoctorAvailableOnDate ? (
                <div className="rounded-xl bg-[#FFCDCD]/45 border border-[#9E3545]/25 p-3.5 text-xs font-semibold text-[#9E3545]">
                  {activeDoctor?.name} does not hold clinic hours on{" "}
                  {selectedWeekday ?? "this date"}. Available days:{" "}
                  {activeDoctor?.availabilityDays.join(", ")}.
                </div>
              ) : availableSlots.length === 0 ? (
                <div className="rounded-xl bg-[#FFCDCD]/45 border border-[#9E3545]/25 p-3.5 text-xs font-semibold text-[#9E3545]">
                  All slots for {activeDoctor?.name} on{" "}
                  {formatDateDDMMYYYY(date)} are booked. Please choose another
                  date or consultant.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {availableSlots.map((slot) => {
                    const isSelected = selectedSlot === slot;
                    return (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setSelectedSlot(slot)}
                        className={`rounded-xl px-3 py-2.5 text-xs font-semibold border flex items-center justify-center gap-1.5 transition-all ${
                          isSelected
                            ? "bg-[#5C70A4] border-[#5C70A4] text-white shadow-sm"
                            : "bg-white/85 border-white text-[#182342] hover:bg-[#FFCDCD]/65"
                        }`}
                      >
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span className="font-mono-num">{slot}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {!rescheduleId && (
              <div>
                <label className="block text-xs font-semibold text-[#182342] mb-1">
                  Visit Reason
                </label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Routine cardiovascular check-up"
                  className="w-full rounded-xl bg-white/85 border border-white px-3 py-2 text-sm text-[#182342]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !isDoctorAvailableOnDate || availableSlots.length === 0}
              className="skyfall-btn-primary w-full rounded-xl py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <CalendarCheck className="h-4 w-4" />
              <span>
                {submitting
                  ? "Processing..."
                  : rescheduleId
                  ? "Confirm Reschedule"
                  : "Book Appointment"}
              </span>
            </button>
          </form>
        </section>

        <section className="xl:col-span-5 skyfall-glass rounded-2xl p-5">
          <div className="pb-3 border-b border-[#5C70A4]/15">
            <h2 className="text-base font-bold text-[#182342]">
              Appointment History
            </h2>
            <p className="text-xs text-[#44537A]">
              {state.appointments.length} authorized appointment(s) · DD-MM-YYYY
              (IST)
            </p>
          </div>

          <div className="mt-4 space-y-3 max-h-[560px] overflow-y-auto pr-1">
            {state.appointments.length === 0 ? (
              <p className="text-xs text-[#44537A] py-6 text-center">
                No appointments found.
              </p>
            ) : (
              state.appointments.map((apt) => (
                <div
                  key={apt.id}
                  className="rounded-xl bg-white/80 border border-white/85 p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-[#182342]">
                        {apt.patientName}
                      </div>
                      <div className="text-xs text-[#44537A]">
                        {apt.doctorName} · {apt.department}
                      </div>
                    </div>
                    <span
                      className={`font-mono-num text-[11px] font-bold ${
                        apt.status === "Cancelled"
                          ? "text-[#9E3545]"
                          : "text-[#5C70A4]"
                      }`}
                    >
                      {apt.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#44537A]">
                    <span className="font-mono-num text-[#182342] font-medium">
                      {formatDateDDMMYYYY(apt.date)} · {apt.timeSlot} IST
                    </span>
                    <span className="font-mono-num text-[11px]">
                      {apt.id}
                      {apt.queueToken ? ` · Token ${apt.queueToken}` : ""}
                    </span>
                  </div>

                  {apt.reminderSent && (
                    <div className="text-[11px] font-semibold text-[#5C70A4]">
                      Reminder sent ({apt.reminderSentAt})
                    </div>
                  )}

                  {apt.status !== "Cancelled" && apt.status !== "Completed" && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setRescheduleId(apt.id);
                          setSelectedDept(apt.department);
                          setDoctorId(apt.doctorId);
                          setDate(apt.date);
                          setSelectedSlot("");
                        }}
                        className="skyfall-btn-blush flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>Reschedule</span>
                      </button>
                      {!isPatientRole && (
                        <button
                          type="button"
                          onClick={() => handleAction(apt.id, "remind")}
                          className="rounded-lg bg-[#EDF1FA] px-2.5 py-1 text-[11px] font-semibold text-[#182342] hover:bg-[#FFCDCD]/55 inline-flex items-center gap-1"
                        >
                          <BellRing className="h-3 w-3" />
                          <span>Remind</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleAction(apt.id, "cancel")}
                        className="flex items-center gap-1 rounded-lg bg-white/80 border border-[#9E3545]/25 px-2.5 py-1 text-[11px] font-semibold text-[#9E3545] hover:bg-[#FFCDCD]/50"
                      >
                        <XCircle className="h-3 w-3" />
                        <span>Cancel</span>
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
