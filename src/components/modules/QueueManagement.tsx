"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  ListOrdered,
  Play,
  Ticket,
  UserCheck,
} from "lucide-react";
import { apiRequest, type WorkspacePayload } from "@/lib/api-client";
import { formatDateDDMMYYYY } from "@/lib/utils";
import type { MediAssistState, QueueItem, StaffProfile } from "@/types/index";

interface QueueManagementProps {
  state: MediAssistState;
  token: string;
  currentUser: StaffProfile;
  onWorkspaceSync: (payload: WorkspacePayload) => void;
}

export default function QueueManagement({
  state,
  token,
  currentUser,
  onWorkspaceSync,
}: QueueManagementProps) {
  const canManageQueue =
    currentUser.role === "Admin" || currentUser.role === "Doctor";
  const isPatientRole = currentUser.role === "Patient";

  const eligibleAppointments = useMemo(
    () =>
      state.appointments.filter(
        (a) =>
          (a.status === "Confirmed" || a.status === "Rescheduled") &&
          !a.queueToken
      ),
    [state.appointments]
  );

  const [checkInMode, setCheckInMode] = useState<"appointment" | "walkin">(
    "appointment"
  );
  const [appointmentId, setAppointmentId] = useState(
    eligibleAppointments[0]?.id ?? ""
  );
  const [patientId, setPatientId] = useState(
    currentUser.patientId ?? state.patients[0]?.id ?? ""
  );
  const [doctorId, setDoctorId] = useState(state.doctors[0]?.id ?? "");
  const [filterDoctorId, setFilterDoctorId] = useState("ALL");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const visibleQueue = useMemo(() => {
    if (filterDoctorId === "ALL") return state.queue;
    return state.queue.filter((q) => q.doctorId === filterDoctorId);
  }, [state.queue, filterDoctorId]);

  const inConsultation = visibleQueue.filter(
    (q) => q.status === "In Consultation"
  );
  const waiting = visibleQueue.filter((q) => q.status === "Waiting");
  const completed = visibleQueue.filter((q) => q.status === "Completed");
  const nextPatient = waiting[0] ?? null;

  const generateToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setSubmitting(true);
    try {
      const payloadBody =
        checkInMode === "appointment" && (appointmentId || eligibleAppointments[0]?.id)
          ? { appointmentId: appointmentId || eligibleAppointments[0]?.id }
          : {
              patientId: isPatientRole ? currentUser.patientId : patientId,
              doctorId,
            };

      const res = await apiRequest<
        WorkspacePayload & { queueItem: QueueItem }
      >("/api/queue", {
        method: "POST",
        token,
        body: payloadBody,
      });
      onWorkspaceSync(res);
      setMessage({
        type: "success",
        text: `Generated token ${res.queueItem.tokenNumber} for ${res.queueItem.patientName}${
          res.queueItem.estimatedWaitMins !== null
            ? ` (Est. wait ${res.queueItem.estimatedWaitMins} mins).`
            : " (Wait estimate pending timing data)."
        }`,
      });
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to generate token.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const updateStatus = async (id: string, nextStatus: QueueItem["status"]) => {
    if (!canManageQueue) return;
    setMessage(null);
    try {
      const res = await apiRequest<WorkspacePayload>("/api/queue", {
        method: "PATCH",
        token,
        body: { id, status: nextStatus },
      });
      onWorkspaceSync(res);
    } catch (err) {
      setMessage({
        type: "error",
        text:
          err instanceof Error ? err.message : "Failed to update queue status.",
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-5 skyfall-glass rounded-2xl p-5">
          <div className="flex items-center gap-2.5 pb-3 border-b border-[#5C70A4]/15">
            <div className="skyfall-icon-chip flex h-9 w-9 items-center justify-center rounded-xl">
              <Ticket className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#182342]">
                Digital Queue Token Generator
              </h2>
              <p className="text-xs text-[#44537A]">
                Check in linked appointments or walk-in patients
              </p>
            </div>
          </div>

          {message && (
            <div
              className={`mt-3 rounded-xl px-3 py-2 text-xs font-semibold border ${
                message.type === "success"
                  ? "bg-[#5C70A4]/15 border-[#5C70A4]/30 text-[#182342]"
                  : "bg-[#FFCDCD]/70 border-[#9E3545]/35 text-[#9E3545]"
              }`}
            >
              {message.text}
            </div>
          )}

          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => setCheckInMode("appointment")}
              className={`flex-1 rounded-xl py-1.5 text-xs font-semibold transition-colors ${
                checkInMode === "appointment"
                  ? "bg-[#5C70A4] text-white"
                  : "bg-white/75 text-[#44537A]"
              }`}
            >
              From Appointment ({eligibleAppointments.length})
            </button>
            {!isPatientRole && (
              <button
                type="button"
                onClick={() => setCheckInMode("walkin")}
                className={`flex-1 rounded-xl py-1.5 text-xs font-semibold transition-colors ${
                  checkInMode === "walkin"
                    ? "bg-[#5C70A4] text-white"
                    : "bg-white/75 text-[#44537A]"
                }`}
              >
                Walk-in Check-in
              </button>
            )}
          </div>

          <form onSubmit={generateToken} className="mt-4 space-y-3">
            {checkInMode === "appointment" ? (
              <div>
                <label className="block text-xs font-semibold text-[#182342] mb-1">
                  Confirmed Appointment
                </label>
                {eligibleAppointments.length === 0 ? (
                  <p className="rounded-xl bg-white/70 p-3 text-xs text-[#44537A]">
                    No pending confirmed appointments without an active queue
                    token.
                  </p>
                ) : (
                  <select
                    value={appointmentId || eligibleAppointments[0]?.id || ""}
                    onChange={(e) => setAppointmentId(e.target.value)}
                    className="w-full rounded-xl bg-white/85 border border-white px-3 py-2 text-xs text-[#182342]"
                  >
                    {eligibleAppointments.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.id} · {a.patientName} → {a.doctorName} (
                        {formatDateDDMMYYYY(a.date)} {a.timeSlot})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-semibold text-[#182342] mb-1">
                    Patient
                  </label>
                  <select
                    value={patientId}
                    onChange={(e) => setPatientId(e.target.value)}
                    className="w-full rounded-xl bg-white/85 border border-white px-3 py-2 text-sm text-[#182342]"
                  >
                    {state.patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.fullName} ({p.id})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#182342] mb-1">
                    Assigned Doctor
                  </label>
                  <select
                    value={doctorId}
                    onChange={(e) => setDoctorId(e.target.value)}
                    className="w-full rounded-xl bg-white/85 border border-white px-3 py-2 text-sm text-[#182342]"
                  >
                    {state.doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} · {d.department}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={
                submitting ||
                (checkInMode === "appointment" &&
                  eligibleAppointments.length === 0)
              }
              className="skyfall-btn-primary w-full rounded-xl py-2.5 text-sm font-semibold disabled:opacity-50"
            >
              {submitting ? "Generating..." : "Generate Queue Token"}
            </button>
          </form>
        </section>

        <section className="xl:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="skyfall-glass-secondary rounded-2xl p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#5C70A4]">
                Now Serving
              </span>
              <UserCheck className="h-5 w-5 text-[#5C70A4]" />
            </div>
            {inConsultation[0] ? (
              <div className="my-3 space-y-1">
                <div className="font-mono-num text-3xl font-bold text-[#182342]">
                  {inConsultation[0].tokenNumber}
                </div>
                <div className="text-base font-bold text-[#182342]">
                  {inConsultation[0].patientName}
                </div>
                <div className="text-xs text-[#44537A]">
                  {inConsultation[0].doctorName} ·{" "}
                  {inConsultation[0].department}
                </div>
              </div>
            ) : (
              <div className="my-4 text-sm text-[#44537A]">
                No patient currently in consultation.
              </div>
            )}
            {inConsultation[0] && canManageQueue && (
              <button
                type="button"
                onClick={() => updateStatus(inConsultation[0].id, "Completed")}
                className="skyfall-btn-primary rounded-xl py-2 text-xs font-semibold"
              >
                Mark Completed
              </button>
            )}
          </div>

          <div className="skyfall-glass rounded-2xl p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#9E3545]">
                Next Patient
              </span>
              <Clock className="h-5 w-5 text-[#9E3545]" />
            </div>
            {nextPatient ? (
              <div className="my-3 space-y-1">
                <div className="font-mono-num text-3xl font-bold text-[#182342]">
                  {nextPatient.tokenNumber}
                </div>
                <div className="text-base font-bold text-[#182342]">
                  {nextPatient.patientName}
                </div>
                <div className="text-xs text-[#44537A]">
                  Est. waiting time:{" "}
                  <span className="font-mono-num font-semibold text-[#182342]">
                    {nextPatient.estimatedWaitMins !== null
                      ? `${nextPatient.estimatedWaitMins} mins`
                      : "Insufficient timing data"}
                  </span>
                </div>
              </div>
            ) : (
              <div className="my-4 text-sm text-[#44537A]">
                Waiting queue is clear.
              </div>
            )}
            {nextPatient && canManageQueue && (
              <button
                type="button"
                onClick={() => updateStatus(nextPatient.id, "In Consultation")}
                className="skyfall-btn-blush rounded-xl py-2 text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Call Next Patient</span>
              </button>
            )}
          </div>
        </section>
      </div>

      {/* Doctor-Wise Queue Board */}
      <section className="skyfall-glass rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#5C70A4]/15 pb-3">
          <div className="flex items-center gap-2">
            <ListOrdered className="h-4 w-4 text-[#5C70A4]" />
            <h2 className="text-base font-bold text-[#182342]">
              Doctor-Wise Queue Status
            </h2>
          </div>

          <select
            value={filterDoctorId}
            onChange={(e) => setFilterDoctorId(e.target.value)}
            aria-label="Filter queue by doctor"
            className="rounded-xl bg-white/85 border border-white px-3 py-1.5 text-xs font-semibold text-[#182342]"
          >
            <option value="ALL">All Doctors ({state.queue.length})</option>
            {state.doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.department})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-xl bg-[#FFCDCD]/30 border border-white/75 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-[#182342]">Waiting</h3>
              <span className="font-mono-num text-xs font-bold text-[#9E3545]">
                {waiting.length}
              </span>
            </div>
            <div className="space-y-2.5">
              {waiting.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-xl bg-white/85 p-3 border border-white space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-num text-sm font-bold text-[#5C70A4]">
                      {entry.tokenNumber}
                    </span>
                    <span className="font-mono-num text-[11px] text-[#44537A]">
                      {entry.estimatedWaitMins !== null
                        ? `~${entry.estimatedWaitMins} min wait`
                        : "Timing data N/A"}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-[#182342]">
                    {entry.patientName} ·{" "}
                    <span className="font-mono-num font-normal text-[#44537A]">
                      {entry.patientId}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#44537A]">
                    {entry.doctorName} · {entry.checkedInAt}
                    {entry.appointmentId ? ` · ${entry.appointmentId}` : ""}
                  </div>
                  {canManageQueue && (
                    <button
                      type="button"
                      onClick={() => updateStatus(entry.id, "In Consultation")}
                      className="skyfall-btn-primary w-full rounded-lg py-1.5 text-[11px] font-semibold"
                    >
                      Start Consultation
                    </button>
                  )}
                </div>
              ))}
              {waiting.length === 0 && (
                <p className="text-xs text-[#44537A]">No waiting tokens.</p>
              )}
            </div>
          </div>

          <div className="rounded-xl bg-[#5C70A4]/12 border border-white/75 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-[#182342]">
                In Consultation
              </h3>
              <span className="font-mono-num text-xs font-bold text-[#5C70A4]">
                {inConsultation.length}
              </span>
            </div>
            <div className="space-y-2.5">
              {inConsultation.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-xl bg-white/90 p-3 border border-white space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-num text-sm font-bold text-[#182342]">
                      {entry.tokenNumber}
                    </span>
                    <span className="text-[11px] font-semibold text-[#5C70A4]">
                      Active
                    </span>
                  </div>
                  <div className="text-xs font-bold text-[#182342]">
                    {entry.patientName} ·{" "}
                    <span className="font-mono-num font-normal text-[#44537A]">
                      {entry.patientId}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#44537A]">
                    {entry.doctorName} · {entry.department}
                  </div>
                  {canManageQueue && (
                    <button
                      type="button"
                      onClick={() => updateStatus(entry.id, "Completed")}
                      className="skyfall-btn-blush w-full rounded-lg py-1.5 text-[11px] font-semibold"
                    >
                      Complete Visit
                    </button>
                  )}
                </div>
              ))}
              {inConsultation.length === 0 && (
                <p className="text-xs text-[#44537A]">
                  No active consultations.
                </p>
              )}
            </div>
          </div>

          <div className="rounded-xl bg-white/55 border border-white/75 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-[#182342]">Completed</h3>
              <span className="font-mono-num text-xs font-bold text-[#44537A]">
                {completed.length}
              </span>
            </div>
            <div className="space-y-2.5">
              {completed.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-xl bg-white/80 p-3 border border-white space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-num text-xs font-bold text-[#44537A]">
                      {entry.tokenNumber}
                    </span>
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-[#5C70A4]">
                      <CheckCircle2 className="h-3 w-3" />
                      Done
                    </span>
                  </div>
                  <div className="text-xs font-bold text-[#182342]">
                    {entry.patientName}
                  </div>
                  <div className="text-[11px] text-[#44537A]">
                    {entry.doctorName} · {entry.checkedInAt}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
