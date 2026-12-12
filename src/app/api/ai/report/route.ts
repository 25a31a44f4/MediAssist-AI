import { NextResponse } from "next/server";
import { formatDateTimeIST } from "@/lib/utils";
import { requireRole } from "@/server/auth";
import {
  explainMedicalReportWithGemini,
  isGeminiConfigured,
} from "@/server/gemini";
import { mutateServerStore, scopeWorkspaceForUser } from "@/server/store";
import type { DemoMedicalReportResult } from "@/types/index";

const ALLOWED_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
];

export async function POST(request: Request) {
  const auth = requireRole(request, ["Admin", "Doctor", "Pharmacist", "Patient"]);
  if (!auth.ok) return auth.response;

  if (!isGeminiConfigured()) {
    return NextResponse.json(
      {
        error:
          "AI Medical Report Explainer requires GEMINI_API_KEY configured in Settings > Secrets.",
      },
      { status: 503 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const requestedLang = formData.get("language");
    const requestedPatientId = formData.get("patientId");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please upload a medical report image (PNG/JPEG/WEBP) or PDF." },
        { status: 400 }
      );
    }

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: "Unsupported file type. Upload PNG, JPEG, WEBP, or PDF." },
        { status: 400 }
      );
    }

    if (file.size > 8 * 1024 * 1024) {
      return NextResponse.json(
        { error: "File exceeds 8 MB upload limit." },
        { status: 400 }
      );
    }

    const language: "English" | "Telugu" | "Bilingual" =
      requestedLang === "Telugu" || requestedLang === "Bilingual"
        ? requestedLang
        : "Bilingual";

    const buffer = Buffer.from(await file.arrayBuffer());
    const base64Data = buffer.toString("base64");
    const explained = await explainMedicalReportWithGemini(
      base64Data,
      file.type,
      language
    );

    const outcome = await mutateServerStore((store) => {
      const targetPatientId =
        auth.user.role === "Patient"
          ? auth.user.patientId
          : typeof requestedPatientId === "string" && requestedPatientId.trim()
          ? requestedPatientId.trim()
          : undefined;

      const result: DemoMedicalReportResult = {
        id: `REP-AI-${802 + store.workspace.reportDemos.length}`,
        fileName: file.name,
        patientId: targetPatientId,
        reportTitle: explained.reportTitle,
        language,
        summary: explained.summary,
        summaryTe: explained.summaryTe,
        disclaimer:
          "Educational explanation only — MediAssist AI never diagnoses diseases. Please consult a qualified doctor.",
        parameters: explained.parameters,
        source: "gemini-ai",
        createdAt: new Date().toISOString(),
      };

      store.workspace.reportDemos = [result, ...store.workspace.reportDemos];
      store.workspace.activities = [
        {
          id: `ACT-${Date.now()}`,
          type: "lab_uploaded" as const,
          title: "AI medical report explained",
          description: `${result.reportTitle} (${language}) processed from ${file.name}`,
          timestamp: formatDateTimeIST(),
        },
        ...store.workspace.activities,
      ].slice(0, 20);

      return {
        result,
        ...scopeWorkspaceForUser(store.workspace, auth.user),
      };
    });

    return NextResponse.json(outcome, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to explain medical report.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
