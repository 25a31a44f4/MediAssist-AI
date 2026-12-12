"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  ClipboardPlus,
  Eye,
  FileText,
  FlaskConical,
  Pill,
  Receipt,
  Upload,
  X,
} from "lucide-react";
import StatCard from "@/components/StatCard";
import { apiRequest, type WorkspacePayload } from "@/lib/api-client";
import { isSectionAllowedForRole } from "@/lib/rbac";
import {
  formatDateDDMMYYYY,
  formatDateTimeIST,
  formatINR,
} from "@/lib/utils";
import type {
  LabTestRequest,
  MediAssistState,
  NavSectionId,
  StaffProfile,
} from "@/types/index";

interface LaboratoryManagementProps {
  state: MediAssistState;
  token: string;
  currentUser: StaffProfile;
  onNavigate: (section: NavSectionId) => void;
  onWorkspaceSync: (payload: WorkspacePayload) => void;
}

const COMMON_TESTS: { name: string; charge: number }[] = [
  { name: "Complete Blood Count (CBC)", charge: 450 },
  { name: "Comprehensive Metabolic Panel", charge: 950 },
  { name: "Lipid Profile", charge: 700 },
  { name: "HbA1c Glycated Hemoglobin", charge: 550 },
  { name: "Thyroid Function Panel (TSH, T3, T4)", charge: 650 },
  { name: "Chest X-Ray (PA View)", charge: 850 },
];

export default function LaboratoryManagement({
  state,
  token,
  currentUser,
  onNavigate,
  onWorkspaceSync,
}: LaboratoryManagementProps) {
  const canManageLab =
    currentUser.role === "Admin" || currentUser.role === "Doctor";

  const [patientId, setPatientId] = useState(state.patients[0]?.id ?? "");
  const [testName, setTestName] = useState(COMMON_TESTS[0].name);
  const [orderedBy, setOrderedBy] = useState(
    currentUser.role === "Doctor"
      ? currentUser.name
      : state.doctors[0]?.name ?? "Dr. Arjun Deshmukh"
  );
  const [priority, setPriority] = useState<"Routine" | "Urgent">("Routine");
  const [charge, setCharge] = useState(String(COMMON_TESTS[0].charge));
  const [statusFilter, setStatusFilter] = useState<
    "All" | "Requested" | "Sample Collected" | "Completed"
  >("All");
  const [selectedReport, setSelectedReport] = useState<LabTestRequest | null>(
    null
  );
  const [uploadDraft, setUploadDraft] = useState<{
    testId: string;
    fileName: string;
    summary: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const requestedCount = state.labTests.filter(
    (t) => t.status === "Requested"
  ).length;
  const collectedCount = state.labTests.filter(
    (t) => t.status === "Sample Collected"
  ).length;
  const completedCount = state.labTests.filter(
    (t) => t.status === "Completed"
  ).length;

  const filteredTests =
    statusFilter === "All"
      ? state.labTests
      : state.labTests.filter((t) => t.status === statusFilter);

  const handleOrderTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageLab || !patientId || !testName.trim()) return;
    setToast(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<
        WorkspacePayload & { labTest: LabTestRequest }
      >("/api/lab", {
        method: "POST",
        token,
        body: {
          patientId,
          testName: testName.trim(),
          orderedBy,
          priority,
          charge: Math.max(0, Number(charge) || 450),
        },
      });
      onWorkspaceSync(res);
      setToast({
        type: "success",
        text: `Lab order ${res.labTest.id} created for ${res.labTest.patientName}.`,
      });
    } catch (err) {
      setToast({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to create lab order.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const advanceStatus = async (
    item: LabTestRequest,
    nextStatus: LabTestRequest["status"]
  ) => {
    if (!canManageLab) return;
    setToast(null);
    try {
      const res = await apiRequest<WorkspacePayload>("/api/lab", {
        method: "PATCH",
        token,
        body: { id: item.id, status: nextStatus },
      });
      onWorkspaceSync(res);
      setToast({
        type: "success",
        text: `${item.id} updated to ${nextStatus}.`,
      });
    } catch (err) {
      setToast({
        type: "error",
        text: err instanceof Error ? err.message : "Unable to update lab status.",
      });
    }
  };

  const handleCompleteWithReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageLab || !uploadDraft) return;
    setToast(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<WorkspacePayload>("/api/lab", {
        method: "PATCH",
        token,
        body: {
          id: uploadDraft.testId,
          status: "Completed",
          reportFileName: uploadDraft.fileName,
          reportSummary: uploadDraft.summary,
        },
      });
      onWorkspaceSync(res);
      setToast({
        type: "success",
        text: `Lab report ${uploadDraft.testId} published and linked to patient history & billing.`,
      });
      setUploadDraft(null);
    } catch (err) {
      setToast({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to publish lab report.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Module 06 Subpage Switcher */}
      <div className="skyfall-glass rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate("lab")}
            className="flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold bg-[#5C70A4] text-white shadow-sm whitespace-nowrap shrink-0"
          >
            <FlaskConical className="h-4 w-4" />
            <span>Laboratory Management</span>
          </button>
          {isSectionAllowedForRole(currentUser.role, "pharmacy") && (
            <button
              type="button"
              onClick={() => onNavigate("pharmacy")}
              className="flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold bg-white/75 text-[#182342] hover:bg-[#FFCDCD]/55 whitespace-nowrap shrink-0"
            >
              <Pill className="h-4 w-4" />
              <span>Pharmacy Management</span>
            </button>
          )}
          {isSectionAllowedForRole(currentUser.role, "billing") && (
            <button
              type="button"
              onClick={() => onNavigate("billing")}
              className="flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold bg-white/75 text-[#182342] hover:bg-[#FFCDCD]/55 whitespace-nowrap shrink-0"
            >
              <Receipt className="h-4 w-4" />
              <span>Billing Management</span>
            </button>
          )}
        </div>

        <span className="text-xs font-semibold text-[#5C70A4]">
          Module 06 · Clinical Diagnostics & Report History (INR)
        </span>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Requested Tests"
          value={requestedCount}
          trend="Awaiting Sample"
          icon={ClipboardPlus}
          onClick={() => setStatusFilter("Requested")}
        />
        <StatCard
          label="Sample Collected"
          value={collectedCount}
          trend="In Processing"
          icon={FlaskConical}
          onClick={() => setStatusFilter("Sample Collected")}
        />
        <StatCard
          label="Completed Reports"
          value={completedCount}
          trend="Ready for Review"
          icon={FileText}
          onClick={() => setStatusFilter("Completed")}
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
        {/* Order Lab Test Form (Doctors / Admin only) */}
        {canManageLab && (
          <section className="xl:col-span-4 skyfall-glass-secondary rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="skyfall-icon-chip flex h-9 w-9 items-center justify-center rounded-xl">
                <ClipboardPlus className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#182342]">
                  Order Lab Test
                </h2>
                <p className="text-xs text-[#44537A]">
                  Assign diagnostics & INR fee
                </p>
              </div>
            </div>

            <form onSubmit={handleOrderTest} className="space-y-3">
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
                  Diagnostic Test
                </label>
                <select
                  value={testName}
                  onChange={(e) => {
                    const chosen = COMMON_TESTS.find(
                      (c) => c.name === e.target.value
                    );
                    setTestName(e.target.value);
                    if (chosen) setCharge(String(chosen.charge));
                  }}
                  className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
                >
                  {COMMON_TESTS.map((t) => (
                    <option key={t.name} value={t.name}>
                      {t.name} ({formatINR(t.charge)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#182342] mb-1">
                    Ordering Doctor
                  </label>
                  <select
                    value={orderedBy}
                    onChange={(e) => setOrderedBy(e.target.value)}
                    className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
                  >
                    {state.doctors.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#182342] mb-1">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(e) =>
                      setPriority(e.target.value as "Routine" | "Urgent")
                    }
                    className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
                  >
                    <option value="Routine">Routine</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#182342] mb-1">
                  Lab Charge (INR ₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={charge}
                  onChange={(e) => setCharge(e.target.value)}
                  className="font-mono-num w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="skyfall-btn-primary w-full rounded-xl py-2.5 text-sm font-semibold disabled:opacity-50"
              >
                {submitting ? "Submitting..." : "Submit Lab Request"}
              </button>
            </form>
          </section>
        )}

        {/* Lab Queue & Results Table */}
        <section
          className={`${
            canManageLab ? "xl:col-span-8" : "xl:col-span-12"
          } skyfall-glass rounded-2xl p-5 space-y-4`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#182342]">
                {currentUser.role === "Patient"
                  ? "My Diagnostic Lab Reports"
                  : "Diagnostic Requests & Reports"}
              </h2>
              <p className="text-xs text-[#44537A]">
                {currentUser.role === "Patient"
                  ? "View your test status and completed lab report summaries (DD-MM-YYYY)"
                  : "Update sample lifecycle & attach lab report summaries (DD-MM-YYYY)"}
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                ["All", "Requested", "Sample Collected", "Completed"] as const
              ).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    statusFilter === st
                      ? "bg-[#5C70A4] text-white"
                      : "bg-white/70 text-[#44537A] hover:bg-[#FFCDCD]/45"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#5C70A4]/15 text-[11px] font-semibold text-[#44537A]">
                  <th className="py-2.5 pr-3">Order & Date</th>
                  <th className="py-2.5 pr-3">Patient & Test</th>
                  <th className="py-2.5 pr-3">Priority</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 pr-3 text-right">Fee (₹)</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#5C70A4]/10 text-xs">
                {filteredTests.map((item) => (
                  <tr key={item.id} className="hover:bg-white/45">
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <div className="font-mono-num font-bold text-[#5C70A4]">
                        {item.id}
                      </div>
                      <div className="font-mono-num text-[11px] text-[#44537A]">
                        {formatDateDDMMYYYY(item.requestedAt)}
                      </div>
                    </td>
                    <td className="py-3 pr-3">
                      <div className="font-bold text-[#182342]">
                        {item.testName}
                      </div>
                      <div className="text-[11px] text-[#44537A]">
                        {item.patientName} · Ordered by {item.orderedBy}
                      </div>
                    </td>
                    <td className="py-3 pr-3">
                      <span
                        className={`inline-block rounded-lg px-2 py-0.5 text-[11px] font-semibold ${
                          item.priority === "Urgent"
                            ? "bg-[#FFCDCD] text-[#9E3545]"
                            : "bg-[#EDF1FA] text-[#5C70A4]"
                        }`}
                      >
                        {item.priority}
                      </span>
                    </td>
                    <td className="py-3 pr-3 font-semibold text-[#182342] whitespace-nowrap">
                      {item.status}
                    </td>
                    <td className="py-3 pr-3 text-right font-mono-num font-semibold text-[#182342]">
                      {formatINR(item.charge)}
                    </td>
                    <td className="py-3 text-right whitespace-nowrap space-x-1.5">
                      {canManageLab && item.status === "Requested" && (
                        <button
                          type="button"
                          onClick={() =>
                            advanceStatus(item, "Sample Collected")
                          }
                          className="skyfall-btn-blush rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                        >
                          Collect Sample
                        </button>
                      )}
                      {canManageLab && item.status === "Sample Collected" && (
                        <button
                          type="button"
                          onClick={() =>
                            setUploadDraft({
                              testId: item.id,
                              fileName: `${item.id.toLowerCase()}_results.pdf`,
                              summary: "",
                            })
                          }
                          className="skyfall-btn-primary rounded-lg px-2.5 py-1 text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          <Upload className="h-3 w-3" />
                          <span>Upload Report</span>
                        </button>
                      )}
                      {item.status === "Completed" && (
                        <button
                          type="button"
                          onClick={() => setSelectedReport(item)}
                          className="rounded-lg bg-white/85 border border-[#5C70A4]/20 px-2.5 py-1 text-[11px] font-semibold text-[#182342] hover:bg-[#FFCDCD]/55 inline-flex items-center gap-1"
                        >
                          <Eye className="h-3 w-3" />
                          <span>View Report</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {filteredTests.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-8 text-center text-xs text-[#44537A]"
                    >
                      No laboratory orders match the current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Upload Report Modal */}
      {uploadDraft && canManageLab && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#182342]/45 p-4">
          <form
            onSubmit={handleCompleteWithReport}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-[#FFCDCD] space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#182342]">
                Publish Lab Report ({uploadDraft.testId})
              </h3>
              <button
                type="button"
                onClick={() => setUploadDraft(null)}
                className="rounded-lg p-1 text-[#44537A] hover:bg-[#FFCDCD]/45"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182342] mb-1">
                Report File Reference
              </label>
              <input
                type="file"
                accept=".pdf,image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    setUploadDraft({ ...uploadDraft, fileName: f.name });
                  }
                }}
                className="w-full text-xs text-[#44537A] file:mr-3 file:rounded-lg file:border-0 file:bg-[#FFCDCD]/70 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#182342]"
              />
              <p className="font-mono-num text-[11px] text-[#5C70A4] mt-1">
                Selected: {uploadDraft.fileName}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182342] mb-1">
                Clinical Findings Summary
              </label>
              <textarea
                rows={3}
                value={uploadDraft.summary}
                onChange={(e) =>
                  setUploadDraft({ ...uploadDraft, summary: e.target.value })
                }
                placeholder="Enter key findings (e.g., WBC 6.8 x10^9/L, Hemoglobin 13.8 g/dL)..."
                className="w-full rounded-xl border border-[#5C70A4]/25 px-3 py-2 text-xs text-[#182342]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUploadDraft(null)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-[#44537A] hover:bg-[#EDF1FA]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="skyfall-btn-primary rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
              >
                {submitting ? "Publishing..." : "Complete & Publish"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* View Report Modal */}
      {selectedReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#182342]/45 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl border border-[#FFCDCD] space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="font-mono-num text-xs font-bold text-[#5C70A4]">
                  {selectedReport.id} ·{" "}
                  {formatDateTimeIST(selectedReport.requestedAt)}
                </div>
                <h3 className="text-base font-bold text-[#182342]">
                  {selectedReport.testName}
                </h3>
                <p className="text-xs text-[#44537A]">
                  Patient: {selectedReport.patientName} · Ordered by{" "}
                  {selectedReport.orderedBy}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                className="rounded-lg p-1 text-[#44537A] hover:bg-[#FFCDCD]/45"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[#EDF1FA] p-4 space-y-2 text-xs">
              <div className="font-semibold text-[#5C70A4]">
                Attached Document:{" "}
                {selectedReport.reportFileName ?? "Lab_Report.pdf"}
              </div>
              <p className="text-[#182342] leading-relaxed">
                {selectedReport.reportSummary ??
                  "Diagnostic report reviewed and released to consulting physician."}
              </p>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                className="skyfall-btn-primary rounded-xl px-4 py-2 text-xs font-semibold"
              >
                Close Report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
