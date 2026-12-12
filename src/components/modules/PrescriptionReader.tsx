"use client";

import React, { useRef, useState } from "react";
import Image from "next/image";
import {
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  Download,
  FileSearch,
  FileText,
  History,
  Loader2,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { apiRequest, type WorkspacePayload } from "@/lib/api-client";
import { ILLUSTRATIONS } from "@/lib/illustrations";
import {
  downloadTextDocument,
  formatDateTimeIST,
} from "@/lib/utils";
import type {
  DemoPrescriptionResult,
  MediAssistState,
  NavSectionId,
  StaffProfile,
} from "@/types/index";

interface PrescriptionReaderProps {
  state: MediAssistState;
  token: string;
  currentUser: StaffProfile;
  aiConfigured: boolean;
  onNavigate: (section: NavSectionId) => void;
  onWorkspaceSync: (payload: WorkspacePayload) => void;
}

export default function PrescriptionReader({
  state,
  token,
  currentUser,
  aiConfigured,
  onNavigate,
  onWorkspaceSync,
}: PrescriptionReaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadedPreview, setUploadedPreview] = useState<{
    name: string;
    type: string;
    sizeKb: number;
    previewUrl: string;
  } | null>(null);
  const [patientId, setPatientId] = useState<string>(
    currentUser.patientId ?? state.patients[0]?.id ?? ""
  );
  const [activeId, setActiveId] = useState<string | null>(
    state.prescriptionDemos[0]?.id ?? null
  );
  const [analyzing, setAnalyzing] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const canVerify =
    currentUser.role === "Pharmacist" || currentUser.role === "Doctor";

  const activeResult: DemoPrescriptionResult | null =
    state.prescriptionDemos.find((p) => p.id === activeId) ??
    state.prescriptionDemos[0] ??
    null;

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    const ok = [
      "image/png",
      "image/jpeg",
      "image/webp",
      "application/pdf",
    ].includes(file.type);
    if (!ok) {
      setError("Please upload a PNG, JPEG, WEBP, or PDF prescription file.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError("File exceeds 8 MB upload limit.");
      return;
    }
    setError(null);
    setStatusNote(null);
    setSelectedFile(file);
    setUploadedPreview({
      name: file.name,
      type: file.type,
      sizeKb: Math.max(1, Math.round(file.size / 1024)),
      previewUrl: URL.createObjectURL(file),
    });
  };

  const runAiExtraction = async () => {
    setError(null);
    setStatusNote(null);

    if (!selectedFile) {
      setError("Select or drop a prescription image or PDF before analysing.");
      return;
    }

    setAnalyzing(true);
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      if (patientId) {
        formData.append("patientId", patientId);
      }

      const res = await apiRequest<
        WorkspacePayload & { result: DemoPrescriptionResult }
      >("/api/ai/prescription", {
        method: "POST",
        token,
        formData,
      });

      onWorkspaceSync(res);
      setActiveId(res.result.id);
      const unclearCount = res.result.medicines.filter(
        (m) => m.clarity === "Unclear"
      ).length;
      setStatusNote(
        unclearCount > 0
          ? `Extracted ${res.result.medicines.length} item(s). ${unclearCount} unclear instruction(s) flagged — human Pharmacist or Doctor verification is required.`
          : `Extracted ${res.result.medicines.length} item(s). Awaiting Pharmacist or Doctor confirmation.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "AI Prescription Reader could not process this file."
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const toggleVerification = async (id: string, verified: boolean) => {
    if (!canVerify) return;
    setError(null);
    setStatusNote(null);
    setVerifying(true);
    try {
      const res = await apiRequest<
        WorkspacePayload & { result: DemoPrescriptionResult }
      >("/api/ai/prescription", {
        method: "PATCH",
        token,
        body: { id, verified },
      });
      onWorkspaceSync(res);
      setActiveId(res.result.id);
      setStatusNote(
        verified
          ? `Prescription verified by ${currentUser.name} (${currentUser.role}).`
          : "Verification cleared; marked pending review."
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update verification."
      );
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Subpage Switcher */}
      <div className="skyfall-glass rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate("ai-prescription")}
            className="flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold bg-[#5C70A4] text-white shadow-sm whitespace-nowrap shrink-0"
          >
            <FileText className="h-4 w-4" />
            <span>AI Prescription Reader</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate("ai-report")}
            className="flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold bg-white/75 text-[#182342] hover:bg-[#FFCDCD]/55 whitespace-nowrap shrink-0"
          >
            <FileSearch className="h-4 w-4" />
            <span>AI Medical Report Explainer</span>
          </button>
        </div>

        <span
          className={`text-xs font-bold ${
            aiConfigured ? "text-[#5C70A4]" : "text-[#9E3545]"
          }`}
        >
          {aiConfigured
            ? "Gemini AI Connected · Human Pharmacist/Doctor Verification Required"
            : "GEMINI_API_KEY Missing · Configure in Settings > Secrets"}
        </span>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Upload & Document Preview */}
        <section className="xl:col-span-5 skyfall-glass-secondary rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="skyfall-icon-chip flex h-9 w-9 items-center justify-center rounded-xl">
              <BrainCircuit className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#182342]">
                Upload Prescription
              </h2>
              <p className="text-xs text-[#44537A]">
                Extract medicine names, dosages & flag unclear handwriting
              </p>
            </div>
          </div>

          {currentUser.role !== "Patient" && state.patients.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-[#182342] mb-1">
                Link to Patient Record
              </label>
              <select
                value={patientId}
                onChange={(e) => setPatientId(e.target.value)}
                className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
              >
                <option value="">Auto-detect / Unlinked</option>
                {state.patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName} ({p.id})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Uploaded Document Preview or Medical Illustration */}
          <div className="overflow-hidden rounded-xl border border-white/85 bg-white/70">
            {uploadedPreview ? (
              uploadedPreview.type === "application/pdf" ? (
                <div className="p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-[#182342]">
                    <span>PDF Preview: {uploadedPreview.name}</span>
                    <span className="font-mono-num text-[#5C70A4]">
                      {uploadedPreview.sizeKb} KB
                    </span>
                  </div>
                  <iframe
                    src={uploadedPreview.previewUrl}
                    title="Uploaded prescription PDF preview"
                    className="w-full h-44 rounded-lg border border-[#5C70A4]/20 bg-white"
                  />
                </div>
              ) : (
                <div className="p-2">
                  <Image
                    src={uploadedPreview.previewUrl}
                    alt={`Preview of ${uploadedPreview.name}`}
                    width={640}
                    height={320}
                    unoptimized
                    className="w-full h-44 object-contain rounded-lg bg-white"
                  />
                </div>
              )
            ) : (
              <Image
                src={ILLUSTRATIONS.medicalDocumentOcr}
                alt="Prescription scanning illustration"
                width={640}
                height={320}
                unoptimized
                className="w-full h-40 object-cover"
              />
            )}
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleFile(e.dataTransfer.files?.[0]);
            }}
            onClick={() => inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
            }}
            className={`cursor-pointer rounded-2xl border-2 border-dashed p-5 text-center transition-colors ${
              dragging
                ? "border-[#5C70A4] bg-[#FFCDCD]/45"
                : "border-[#5C70A4]/40 bg-white/75 hover:bg-white/95"
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              className="hidden"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
            <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-[#FFCDCD]/65 text-[#182342]">
              <Upload className="h-5 w-5" />
            </div>
            <div className="text-sm font-bold text-[#182342]">
              {uploadedPreview
                ? uploadedPreview.name
                : "Drop prescription image or PDF here"}
            </div>
            <p className="text-xs text-[#44537A] mt-1">
              Click to select PNG, JPEG, WEBP, or PDF (max 8 MB)
            </p>
          </div>

          {!aiConfigured && (
            <div className="rounded-xl bg-[#FFCDCD]/65 border border-[#9E3545]/35 px-3 py-2.5 text-xs font-semibold text-[#9E3545]">
              Live Gemini extraction requires <code className="font-mono-num">GEMINI_API_KEY</code> in Settings &gt; Secrets. Saved sample records remain viewable on the right.
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-[#FFCDCD]/75 border border-[#9E3545]/35 px-3 py-2 text-xs font-semibold text-[#9E3545]">
              {error}
            </div>
          )}

          {statusNote && (
            <div className="rounded-xl bg-[#5C70A4]/15 border border-[#5C70A4]/30 px-3 py-2 text-xs font-semibold text-[#182342]">
              {statusNote}
            </div>
          )}

          <button
            type="button"
            disabled={analyzing}
            onClick={runAiExtraction}
            className="skyfall-btn-primary w-full rounded-xl py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {analyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Analysing Prescription with Gemini AI...</span>
              </>
            ) : (
              <span>Analyse Prescription with AI</span>
            )}
          </button>

          {state.prescriptionDemos.length > 0 && (
            <div className="pt-2 border-t border-[#5C70A4]/15 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#182342]">
                <History className="h-3.5 w-3.5 text-[#5C70A4]" />
                <span>Saved Extractions ({state.prescriptionDemos.length})</span>
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {state.prescriptionDemos.map((item) => {
                  const selected = activeResult?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveId(item.id)}
                      className={`w-full text-left rounded-xl px-3 py-2 text-xs border transition-colors ${
                        selected
                          ? "bg-[#5C70A4] text-white border-[#5C70A4]"
                          : "bg-white/80 text-[#182342] border-white hover:bg-[#FFCDCD]/45"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-bold">
                        <span className="truncate">{item.fileName}</span>
                        <span
                          className={`text-[10px] shrink-0 ${
                            selected ? "text-[#FFCDCD]" : "text-[#5C70A4]"
                          }`}
                        >
                          {item.source === "gemini-ai" ? "Gemini AI" : "Sample"}
                        </span>
                      </div>
                      <div
                        className={`text-[11px] truncate ${
                          selected ? "text-white/85" : "text-[#44537A]"
                        }`}
                      >
                        {item.patientName} ·{" "}
                        {item.pharmacistVerified ? "Verified" : "Needs Check"}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Extracted Results */}
        <section className="xl:col-span-7 skyfall-glass rounded-2xl p-5 space-y-4">
          {activeResult ? (
            <>
              <div className="rounded-xl bg-[#FFCDCD]/45 border border-[#9E3545]/25 px-3.5 py-2.5 text-xs font-semibold text-[#182342]">
                {activeResult.source === "gemini-ai"
                  ? "AI-Assisted Extraction: Unclear handwriting is flagged automatically and never auto-confirmed. Confirm with a Pharmacist or Doctor before dispensing."
                  : "Sample Saved Record: Pre-seeded reference prescription demonstrating unclear handwriting review workflow."}
              </div>

              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#5C70A4]/15 pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#182342]">
                    {activeResult.fileName}
                  </h3>
                  <p className="text-xs text-[#44537A]">
                    Patient: {activeResult.patientName} · Prescriber:{" "}
                    {activeResult.doctorName} ·{" "}
                    <span className="font-mono-num">
                      {formatDateTimeIST(activeResult.createdAt)}
                    </span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    downloadTextDocument(
                      `${activeResult.id}_prescription.txt`,
                      `MEDIASSIST AI - PRESCRIPTION EXTRACTION\nSource: ${
                        activeResult.source === "gemini-ai"
                          ? "Gemini AI Extraction"
                          : "Saved Sample"
                      }\nFile: ${activeResult.fileName}\nPatient: ${
                        activeResult.patientName
                      }\nDoctor: ${activeResult.doctorName}\n\nTranscript:\n${
                        activeResult.simulatedOcrText
                      }\n\nExtracted Medicines:\n${activeResult.medicines
                        .map(
                          (m) =>
                            `- ${m.medicineName} | ${m.dosage} | ${m.frequency} | ${m.duration} [${m.clarity}]${
                              m.note ? ` (${m.note})` : ""
                            }`
                        )
                        .join("\n")}\n\nVerification: ${
                        activeResult.pharmacistVerified
                          ? `Verified by ${activeResult.verifiedBy} (${
                              activeResult.verifiedByRole ?? "Staff"
                            })`
                          : "Pending Pharmacist/Doctor Verification"
                      }`
                    )
                  }
                  className="skyfall-btn-blush flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download Summary</span>
                </button>
              </div>

              {activeResult.unclearHighlights.length > 0 && (
                <div className="rounded-xl bg-[#FFCDCD]/65 border border-[#9E3545]/35 p-3.5 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#9E3545]">
                    <AlertTriangle className="h-4 w-4" />
                    <span>Unclear Text / Instructions Flagged</span>
                  </div>
                  {activeResult.unclearHighlights.map((h, i) => (
                    <p key={i} className="text-xs text-[#182342]">
                      · {h}
                    </p>
                  ))}
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#5C70A4]/15 text-[11px] font-semibold text-[#44537A]">
                      <th className="py-2 pr-3">Medicine Name</th>
                      <th className="py-2 pr-3">Dosage</th>
                      <th className="py-2 pr-3">Frequency</th>
                      <th className="py-2 pr-3">Duration</th>
                      <th className="py-2 text-right">Clarity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#5C70A4]/10 text-xs">
                    {activeResult.medicines.map((med, i) => (
                      <tr
                        key={i}
                        className={
                          med.clarity === "Unclear" ? "bg-[#FFCDCD]/35" : ""
                        }
                      >
                        <td className="py-2.5 pr-3 font-bold text-[#182342]">
                          {med.medicineName}
                          {med.note && (
                            <div className="text-[11px] font-normal text-[#9E3545]">
                              {med.note}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 font-mono-num text-[#182342]">
                          {med.dosage}
                        </td>
                        <td className="py-2.5 pr-3 text-[#44537A]">
                          {med.frequency}
                        </td>
                        <td className="py-2.5 pr-3 font-mono-num text-[#182342]">
                          {med.duration}
                        </td>
                        <td
                          className={`py-2.5 text-right font-semibold ${
                            med.clarity === "Unclear"
                              ? "text-[#9E3545]"
                              : "text-[#5C70A4]"
                          }`}
                        >
                          {med.clarity}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="rounded-xl bg-white/80 border border-white p-3 text-xs">
                <div className="font-semibold text-[#5C70A4] mb-1">
                  Extracted Document Transcript
                </div>
                <p className="font-mono-num text-[#182342] leading-relaxed">
                  {activeResult.simulatedOcrText}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#EDF1FA] border border-white p-3.5">
                <div className="flex items-center gap-2 text-xs">
                  <CheckCircle2
                    className={`h-4 w-4 ${
                      activeResult.pharmacistVerified
                        ? "text-[#5C70A4]"
                        : "text-[#9E3545]"
                    }`}
                  />
                  <span className="font-semibold text-[#182342]">
                    {activeResult.pharmacistVerified
                      ? `Verified by ${activeResult.verifiedBy}${
                          activeResult.verifiedByRole
                            ? ` (${activeResult.verifiedByRole})`
                            : ""
                        }`
                      : "Pending Pharmacist / Doctor Verification"}
                  </span>
                </div>

                {canVerify ? (
                  <button
                    type="button"
                    disabled={verifying}
                    onClick={() =>
                      toggleVerification(
                        activeResult.id,
                        !activeResult.pharmacistVerified
                      )
                    }
                    className="skyfall-btn-primary rounded-xl px-3.5 py-1.5 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>
                      {activeResult.pharmacistVerified
                        ? "Revoke Verification"
                        : `Confirm Verification (${currentUser.role})`}
                    </span>
                  </button>
                ) : (
                  <span className="text-[11px] font-semibold text-[#44537A]">
                    Verification restricted to Pharmacist or Doctor
                  </span>
                )}
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-xs text-[#44537A]">
              No saved prescription extractions found for this account yet. Upload a prescription on the left to begin.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
