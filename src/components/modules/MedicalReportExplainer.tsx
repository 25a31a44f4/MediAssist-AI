"use client";

import React, { useRef, useState } from "react";
import Image from "next/image";
import {
  BrainCircuit,
  Download,
  FileSearch,
  FileText,
  History,
  Languages,
  Loader2,
  ShieldAlert,
  Upload,
} from "lucide-react";
import { apiRequest, type WorkspacePayload } from "@/lib/api-client";
import { ILLUSTRATIONS } from "@/lib/illustrations";
import {
  downloadTextDocument,
  formatDateTimeIST,
} from "@/lib/utils";
import type {
  DemoMedicalReportResult,
  MediAssistState,
  NavSectionId,
  StaffProfile,
} from "@/types/index";

interface MedicalReportExplainerProps {
  state: MediAssistState;
  token: string;
  currentUser: StaffProfile;
  aiConfigured: boolean;
  onNavigate: (section: NavSectionId) => void;
  onWorkspaceSync: (payload: WorkspacePayload) => void;
}

const MEDICAL_DISCLAIMER =
  "Educational explanation only — MediAssist AI never diagnoses diseases. Please consult a qualified doctor regarding your lab report.";

export default function MedicalReportExplainer({
  state,
  token,
  currentUser,
  aiConfigured,
  onNavigate,
  onWorkspaceSync,
}: MedicalReportExplainerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadedPreview, setUploadedPreview] = useState<{
    name: string;
    type: string;
    sizeKb: number;
    previewUrl: string;
  } | null>(null);
  const [language, setLanguage] = useState<"Bilingual" | "English" | "Telugu">(
    "Bilingual"
  );
  const [patientId, setPatientId] = useState<string>(
    currentUser.patientId ?? state.patients[0]?.id ?? ""
  );
  const [activeId, setActiveId] = useState<string | null>(
    state.reportDemos[0]?.id ?? null
  );
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const activeReport: DemoMedicalReportResult | null =
    state.reportDemos.find((r) => r.id === activeId) ??
    state.reportDemos[0] ??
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
      setError("Please upload a PNG, JPEG, WEBP, or PDF medical report.");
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

  const runAiExplanation = async () => {
    setError(null);
    setStatusNote(null);
    if (!selectedFile) {
      setError("Select or drop a lab report image or PDF before analysing.");
      return;
    }

    setAnalyzing(true);
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("language", language);
      if (patientId) {
        formData.append("patientId", patientId);
      }

      const res = await apiRequest<
        WorkspacePayload & { result: DemoMedicalReportResult }
      >("/api/ai/report", {
        method: "POST",
        token,
        formData,
      });

      onWorkspaceSync(res);
      setActiveId(res.result.id);
      setStatusNote(
        `Report "${res.result.reportTitle}" explained in ${language} (${res.result.parameters.length} parameters extracted).`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "AI Medical Report Explainer could not process this report."
      );
    } finally {
      setAnalyzing(false);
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
            className="flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold bg-white/75 text-[#182342] hover:bg-[#FFCDCD]/55 whitespace-nowrap shrink-0"
          >
            <FileText className="h-4 w-4" />
            <span>AI Prescription Reader</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate("ai-report")}
            className="flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold bg-[#5C70A4] text-white shadow-sm whitespace-nowrap shrink-0"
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
            ? "Gemini AI Connected · English & Telugu (తెలుగు) Non-Diagnostic Explainer"
            : "GEMINI_API_KEY Missing · Configure in Settings > Secrets"}
        </span>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-5 skyfall-glass-secondary rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="skyfall-icon-chip flex h-9 w-9 items-center justify-center rounded-xl">
              <BrainCircuit className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#182342]">
                Upload Medical Report
              </h2>
              <p className="text-xs text-[#44537A]">
                Extract parameters, highlight out-of-range values & explain in English / తెలుగు
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-[#182342] mb-1">
                <Languages className="h-3.5 w-3.5 text-[#5C70A4]" />
                <span>Explanation Language</span>
              </label>
              <select
                value={language}
                onChange={(e) =>
                  setLanguage(
                    e.target.value as "Bilingual" | "English" | "Telugu"
                  )
                }
                className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
              >
                <option value="Bilingual">English + Telugu (తెలుగు)</option>
                <option value="English">English Only</option>
                <option value="Telugu">Telugu Primary (తెలుగు)</option>
              </select>
            </div>

            {currentUser.role !== "Patient" && state.patients.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-[#182342] mb-1">
                  Link to Patient
                </label>
                <select
                  value={patientId}
                  onChange={(e) => setPatientId(e.target.value)}
                  className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
                >
                  <option value="">General / Unlinked</option>
                  {state.patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName} ({p.id})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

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
                    title="Uploaded medical report PDF preview"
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
                alt="Medical report scanning illustration"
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
                : "Drop PDF or image report here"}
            </div>
            <p className="text-xs text-[#44537A] mt-1">
              Click to select PDF, PNG, JPEG, or WEBP (max 8 MB)
            </p>
          </div>

          {!aiConfigured && (
            <div className="rounded-xl bg-[#FFCDCD]/65 border border-[#9E3545]/35 px-3 py-2.5 text-xs font-semibold text-[#9E3545]">
              Live Gemini explanation requires <code className="font-mono-num">GEMINI_API_KEY</code> in Settings &gt; Secrets. Saved bilingual sample reports remain viewable on the right.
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
            onClick={runAiExplanation}
            className="skyfall-btn-primary w-full rounded-xl py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {analyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Explaining Report with Gemini AI...</span>
              </>
            ) : (
              <span>Explain Report in English & Telugu</span>
            )}
          </button>

          {state.reportDemos.length > 0 && (
            <div className="pt-2 border-t border-[#5C70A4]/15 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#182342]">
                <History className="h-3.5 w-3.5 text-[#5C70A4]" />
                <span>Saved Report Summaries ({state.reportDemos.length})</span>
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {state.reportDemos.map((rep) => {
                  const selected = activeReport?.id === rep.id;
                  return (
                    <button
                      key={rep.id}
                      type="button"
                      onClick={() => setActiveId(rep.id)}
                      className={`w-full text-left rounded-xl px-3 py-2 text-xs border transition-colors ${
                        selected
                          ? "bg-[#5C70A4] text-white border-[#5C70A4]"
                          : "bg-white/80 text-[#182342] border-white hover:bg-[#FFCDCD]/45"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-bold">
                        <span className="truncate">{rep.reportTitle}</span>
                        <span
                          className={`text-[10px] shrink-0 ${
                            selected ? "text-[#FFCDCD]" : "text-[#5C70A4]"
                          }`}
                        >
                          {rep.source === "gemini-ai" ? "Gemini AI" : "Sample"}
                        </span>
                      </div>
                      <div
                        className={`text-[11px] truncate ${
                          selected ? "text-white/85" : "text-[#44537A]"
                        }`}
                      >
                        {rep.fileName} · {rep.language ?? "Bilingual"}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        <section className="xl:col-span-7 skyfall-glass rounded-2xl p-5 space-y-4">
          {/* Mandatory Medical Non-Diagnostic Notice */}
          <div className="rounded-xl bg-[#FFCDCD]/60 border border-[#9E3545]/35 p-3.5 flex items-start gap-2.5 text-xs text-[#182342]">
            <ShieldAlert className="h-4 w-4 text-[#9E3545] shrink-0 mt-0.5" />
            <p className="font-semibold leading-relaxed">
              {activeReport?.disclaimer || MEDICAL_DISCLAIMER}
            </p>
          </div>

          {activeReport ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#5C70A4]/15 pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#182342]">
                    {activeReport.reportTitle}
                  </h3>
                  <p className="text-xs text-[#44537A]">
                    File: {activeReport.fileName} ·{" "}
                    {activeReport.source === "gemini-ai"
                      ? "Gemini AI Extraction"
                      : "Saved Sample"}{" "}
                    ·{" "}
                    <span className="font-mono-num">
                      {formatDateTimeIST(activeReport.createdAt)}
                    </span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    downloadTextDocument(
                      `${activeReport.id}_report_explanation.txt`,
                      `MEDIASSIST AI - MEDICAL REPORT EXPLANATION\n${
                        activeReport.disclaimer ?? MEDICAL_DISCLAIMER
                      }\n\nTitle: ${activeReport.reportTitle}\nFile: ${
                        activeReport.fileName
                      }\n\nEnglish Summary:\n${activeReport.summary}${
                        activeReport.summaryTe
                          ? `\n\nTelugu Summary (తెలుగు సారాంశం):\n${activeReport.summaryTe}`
                          : ""
                      }\n\nParameters:\n${activeReport.parameters
                        .map(
                          (p) =>
                            `- ${p.testName}: ${p.value} ${p.unit} (Ref: ${p.referenceRange}) [${p.status}]\n  English: ${p.plainExplanation}${
                              p.plainExplanationTe
                                ? `\n  Telugu: ${p.plainExplanationTe}`
                                : ""
                            }`
                        )
                        .join("\n")}`
                    )
                  }
                  className="skyfall-btn-blush flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download Summary</span>
                </button>
              </div>

              <div className="space-y-3">
                <div className="rounded-xl bg-white/85 border border-white p-4">
                  <div className="text-xs font-bold text-[#5C70A4] mb-1">
                    Plain-Language Summary (English)
                  </div>
                  <p className="text-sm text-[#182342] leading-relaxed">
                    {activeReport.summary}
                  </p>
                </div>

                {activeReport.summaryTe && (
                  <div className="rounded-xl bg-[#EDF1FA]/90 border border-white p-4">
                    <div className="text-xs font-bold text-[#5C70A4] mb-1">
                      సరళమైన తెలుగు సారాంశం (Telugu Explanation)
                    </div>
                    <p className="text-sm text-[#182342] leading-relaxed">
                      {activeReport.summaryTe}
                    </p>
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <div className="text-xs font-bold text-[#182342]">
                  Extracted Lab Values & Reference Ranges
                </div>
                {activeReport.parameters.map((param, idx) => {
                  const abnormal =
                    param.status === "High" || param.status === "Low";
                  return (
                    <div
                      key={idx}
                      className={`rounded-xl p-3.5 border space-y-1.5 ${
                        abnormal
                          ? "bg-[#FFCDCD]/45 border-[#9E3545]/35"
                          : "bg-white/80 border-white"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#182342]">
                          {param.testName}
                        </span>
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono-num font-bold text-[#182342]">
                            {param.value} {param.unit}
                          </span>
                          <span className="font-mono-num text-[11px] text-[#44537A]">
                            (Ref: {param.referenceRange})
                          </span>
                          <span
                            className={`font-bold text-[11px] ${
                              abnormal ? "text-[#9E3545]" : "text-[#5C70A4]"
                            }`}
                          >
                            {param.status}
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-[#44537A] leading-relaxed">
                        {param.plainExplanation}
                      </p>
                      {param.plainExplanationTe && (
                        <p className="text-xs text-[#182342] bg-white/65 rounded-lg px-2.5 py-1.5 leading-relaxed">
                          <strong className="text-[#5C70A4]">తెలుగు:</strong>{" "}
                          {param.plainExplanationTe}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-xs text-[#44537A]">
              No saved lab report explanations found for this account yet. Upload a report on the left to generate an English & Telugu summary.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
