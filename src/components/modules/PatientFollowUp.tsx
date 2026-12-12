"use client";

import React, { useState } from "react";
import {
  BellRing,
  CalendarCheck,
  ChartNoAxesCombined,
  CheckCircle2,
  MessageSquareHeart,
  Star,
} from "lucide-react";
import StatCard from "@/components/StatCard";
import { apiRequest, type WorkspacePayload } from "@/lib/api-client";
import { isSectionAllowedForRole } from "@/lib/rbac";
import { formatDateDDMMYYYY, getTodayIso } from "@/lib/utils";
import type {
  FollowUpRecord,
  MediAssistState,
  NavSectionId,
  StaffProfile,
} from "@/types/index";

interface PatientFollowUpProps {
  state: MediAssistState;
  token: string;
  currentUser: StaffProfile;
  onNavigate: (section: NavSectionId) => void;
  onWorkspaceSync: (payload: WorkspacePayload) => void;
}

export default function PatientFollowUp({
  state,
  token,
  currentUser,
  onNavigate,
  onWorkspaceSync,
}: PatientFollowUpProps) {
  const canManageFollowUp =
    currentUser.role === "Admin" || currentUser.role === "Doctor";

  const [patientId, setPatientId] = useState(state.patients[0]?.id ?? "");
  const [doctorName, setDoctorName] = useState(
    currentUser.role === "Doctor"
      ? currentUser.name
      : state.doctors[0]?.name ?? "Dr. Arjun Deshmukh"
  );
  const [nextVisitDate, setNextVisitDate] = useState(() => getTodayIso());
  const [reason, setReason] = useState("");
  const [feedbackMap, setFeedbackMap] = useState<Record<string, string>>({});
  const [ratingMap, setRatingMap] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const scheduledCount = state.followUps.filter(
    (f) => f.status !== "Completed"
  ).length;
  const remindersSent = state.followUps.filter(
    (f) => f.status === "Reminder Sent"
  ).length;
  const completedCount = state.followUps.filter(
    (f) => f.status === "Completed"
  ).length;

  const handleScheduleFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageFollowUp || !patientId || !reason.trim()) return;
    setToast(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<WorkspacePayload>("/api/followups", {
        method: "POST",
        token,
        body: {
          patientId,
          doctorName,
          nextVisitDate,
          reason: reason.trim(),
        },
      });
      onWorkspaceSync(res);
      setReason("");
      setToast({
        type: "success",
        text: `Follow-up scheduled for ${formatDateDDMMYYYY(nextVisitDate)}.`,
      });
    } catch (err) {
      setToast({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Unable to schedule follow-up plan.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReminder = async (item: FollowUpRecord) => {
    if (!canManageFollowUp) return;
    setToast(null);
    try {
      const res = await apiRequest<WorkspacePayload>("/api/followups", {
        method: "PATCH",
        token,
        body: { id: item.id, action: "remind" },
      });
      onWorkspaceSync(res);
      setToast({
        type: "success",
        text: `Follow-up reminder notification logged for ${item.patientName}.`,
      });
    } catch (err) {
      setToast({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to send reminder.",
      });
    }
  };

  const handleSaveFeedback = async (item: FollowUpRecord) => {
    setToast(null);
    const text = (feedbackMap[item.id] ?? "").trim();
    const rating = ratingMap[item.id] ?? 5;
    try {
      const res = await apiRequest<WorkspacePayload>("/api/followups", {
        method: "PATCH",
        token,
        body: {
          id: item.id,
          action: "complete",
          feedback: text || "Patient reported satisfactory recovery.",
          rating,
        },
      });
      onWorkspaceSync(res);
      setToast({
        type: "success",
        text: `Follow-up for ${item.patientName} marked Completed (${rating}/5).`,
      });
    } catch (err) {
      setToast({
        type: "error",
        text: err instanceof Error ? err.message : "Unable to save feedback.",
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Module 07 Subpage Switcher */}
      <div className="skyfall-glass rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate("followup")}
            className="flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold bg-[#5C70A4] text-white shadow-sm whitespace-nowrap shrink-0"
          >
            <CalendarCheck className="h-4 w-4" />
            <span>Patient Follow-up</span>
          </button>
          {isSectionAllowedForRole(currentUser.role, "bi") && (
            <button
              type="button"
              onClick={() => onNavigate("bi")}
              className="flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold bg-white/75 text-[#182342] hover:bg-[#FFCDCD]/55 whitespace-nowrap shrink-0"
            >
              <ChartNoAxesCombined className="h-4 w-4" />
              <span>Hospital Business Intelligence</span>
            </button>
          )}
        </div>

        <span className="text-xs font-semibold text-[#5C70A4]">
          Module 07 · Continuity of Care, Reminders & Patient Feedback
        </span>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Active Follow-ups"
          value={scheduledCount}
          trend="Upcoming Visits"
          icon={CalendarCheck}
        />
        <StatCard
          label="Reminders Sent"
          value={remindersSent}
          trend="Outreach Logged"
          icon={BellRing}
        />
        <StatCard
          label="Completed Reviews"
          value={completedCount}
          trend="Feedback Recorded"
          icon={MessageSquareHeart}
        />
      </div>

      {toast && (
        <div
          className={`flex items-center justify-between rounded-xl px-4 py-2.5 text-xs font-semibold border ${
            toast.type === "success"
              ? "bg-white/85 border-[#5C70A4]/25 text-[#182342]"
              : "bg-[#FFCDCD]/75 border-[#9E3545]/35 text-[#9E3545]"
          }`}
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#5C70A4]" />
            {toast.text}
          </span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-[#44537A] hover:text-[#182342]"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Schedule Follow-up Form (Doctor / Admin) */}
        {canManageFollowUp && (
          <section className="xl:col-span-4 skyfall-glass-secondary rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="skyfall-icon-chip flex h-9 w-9 items-center justify-center rounded-xl">
                <CalendarCheck className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#182342]">
                  Schedule Follow-up Visit
                </h2>
                <p className="text-xs text-[#44537A]">
                  Set reminder date & post-visit check-in
                </p>
              </div>
            </div>

            <form onSubmit={handleScheduleFollowUp} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#182342] mb-1">
                  Patient
                </label>
                <select
                  value={patientId}
                  onChange={(e) => setPatientId(e.target.value)}
                  className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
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
                  Consulting Physician
                </label>
                <select
                  value={doctorName}
                  onChange={(e) => setDoctorName(e.target.value)}
                  className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
                >
                  {state.doctors.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name} ({d.department})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#182342] mb-1">
                  Next Visit Date
                </label>
                <input
                  type="date"
                  required
                  value={nextVisitDate}
                  onChange={(e) => setNextVisitDate(e.target.value)}
                  className="font-mono-num w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#182342] mb-1">
                  Follow-up Purpose
                </label>
                <textarea
                  rows={3}
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Repeat lipid panel review & blood pressure diary check"
                  className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="skyfall-btn-primary w-full rounded-xl py-2.5 text-sm font-semibold disabled:opacity-50"
              >
                {submitting ? "Saving..." : "Add Follow-up Plan"}
              </button>
            </form>
          </section>
        )}

        {/* Follow-up Cards & Feedback */}
        <section
          className={`${
            canManageFollowUp ? "xl:col-span-8" : "xl:col-span-12"
          } skyfall-glass rounded-2xl p-5 space-y-4`}
        >
          <div>
            <h2 className="text-base font-bold text-[#182342]">
              {currentUser.role === "Patient"
                ? "My Follow-ups & Recovery Feedback"
                : "Follow-up Reminders & Recovery Feedback"}
            </h2>
            <p className="text-xs text-[#44537A]">
              {currentUser.role === "Patient"
                ? "View scheduled follow-up reminders and share your recovery feedback & rating"
                : "Dispatch reminders and capture patient feedback notes"}
            </p>
          </div>

          <div className="space-y-3">
            {state.followUps.map((item) => {
              const selectedRating = ratingMap[item.id] ?? 5;
              return (
                <div
                  key={item.id}
                  className="rounded-xl bg-white/80 border border-white p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-[#182342]">
                          {item.patientName}
                        </span>
                        <span className="font-mono-num text-[11px] font-semibold text-[#5C70A4]">
                          {item.id}
                        </span>
                      </div>
                      <p className="text-xs text-[#44537A] mt-0.5">
                        {item.doctorName} · Target Date:{" "}
                        <span className="font-mono-num font-semibold text-[#182342]">
                          {formatDateDDMMYYYY(item.nextVisitDate)} (IST)
                        </span>
                      </p>
                      <p className="text-xs text-[#182342] mt-1">
                        {item.reason}
                      </p>
                    </div>

                    <span
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                        item.status === "Completed"
                          ? "bg-[#EDF1FA] text-[#5C70A4]"
                          : "bg-[#FFCDCD]/70 text-[#182342]"
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>

                  {item.feedback ? (
                    <div className="rounded-lg bg-[#EDF1FA] px-3 py-2 text-xs text-[#182342] flex items-center justify-between gap-2">
                      <span>Feedback: &ldquo;{item.feedback}&rdquo;</span>
                      {item.rating && (
                        <span className="flex items-center gap-1 font-mono-num font-bold text-[#5C70A4] shrink-0">
                          <Star className="h-3.5 w-3.5 fill-[#FFCDCD] text-[#5C70A4]" />
                          {item.rating}/5
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={feedbackMap[item.id] ?? ""}
                        onChange={(e) =>
                          setFeedbackMap((prev) => ({
                            ...prev,
                            [item.id]: e.target.value,
                          }))
                        }
                        placeholder="Record patient recovery feedback..."
                        className="flex-1 min-w-[200px] rounded-lg border border-[#5C70A4]/20 bg-white px-3 py-1.5 text-xs text-[#182342]"
                      />
                      <select
                        value={selectedRating}
                        onChange={(e) =>
                          setRatingMap((prev) => ({
                            ...prev,
                            [item.id]: Number(e.target.value),
                          }))
                        }
                        aria-label="Rating out of 5"
                        className="rounded-lg border border-[#5C70A4]/20 bg-white px-2 py-1.5 text-xs font-semibold text-[#182342]"
                      >
                        {[5, 4, 3, 2, 1].map((r) => (
                          <option key={r} value={r}>
                            {r} ★
                          </option>
                        ))}
                      </select>
                      {canManageFollowUp && item.status === "Scheduled" && (
                        <button
                          type="button"
                          onClick={() => handleSendReminder(item)}
                          className="skyfall-btn-blush rounded-lg px-3 py-1.5 text-xs font-semibold"
                        >
                          Send Reminder
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleSaveFeedback(item)}
                        className="skyfall-btn-primary rounded-lg px-3 py-1.5 text-xs font-semibold"
                      >
                        Submit Feedback
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            {state.followUps.length === 0 && (
              <p className="py-6 text-center text-xs text-[#44537A]">
                No follow-up plans recorded yet.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
