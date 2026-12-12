import { NextResponse } from "next/server";
import { formatDateTimeIST } from "@/lib/utils";
import { requireRole } from "@/server/auth";
import {
  analyzePrescriptionWithGemini,
  isGeminiConfigured,
} from "@/server/gemini";
import { mutateServerStore, scopeWorkspaceForUser } from "@/server/store";
import type { DemoPrescriptionResult } from "@/types/index";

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
          "AI Prescription Reader requires GEMINI_API_KEY configured in Settings > Secrets.",
      },
      { status: 503 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const requestedPatientId = formData.get("patientId");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please upload a prescription image (PNG/JPEG/WEBP) or PDF." },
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

    const buffer = Buffer.from(await file.arrayBuffer());
    const base64Data = buffer.toString("base64");
    const extracted = await analyzePrescriptionWithGemini(base64Data, file.type);

    const outcome = await mutateServerStore((store) => {
      const targetPatientId =
        auth.user.role === "Patient"
          ? auth.user.patientId
          : typeof requestedPatientId === "string" && requestedPatientId.trim()
          ? requestedPatientId.trim()
          : undefined;
      const patient = targetPatientId
        ? store.workspace.patients.find((p) => p.id === targetPatientId)
        : undefined;

      const result: DemoPrescriptionResult = {
        id: `RX-AI-${702 + store.workspace.prescriptionDemos.length}`,
        fileName: file.name,
        patientId: patient?.id,
        patientName:
          patient?.fullName ??
          extracted.patientNameFromDoc ??
          (auth.user.role === "Patient" ? auth.user.name : "Unlinked Patient"),
        doctorName:
          extracted.doctorNameFromDoc || "Prescriber extracted from document",
        simulatedOcrText: extracted.rawTranscript,
        unclearHighlights: extracted.unclearHighlights,
        medicines: extracted.medicines,
        // Never auto-confirm extracted prescriptions — require explicit human Pharmacist/Doctor verification
        pharmacistVerified: false,
        source: "gemini-ai",
        createdAt: new Date().toISOString(),
      };

      store.workspace.prescriptionDemos = [
        result,
        ...store.workspace.prescriptionDemos,
      ];
      store.workspace.activities = [
        {
          id: `ACT-${Date.now()}`,
          type: "prescription_analysed" as const,
          title: "AI prescription extracted",
          description: `Extracted ${result.medicines.length} medicine line(s) from ${file.name} (${
            result.medicines.filter((m) => m.clarity === "Unclear").length
          } unclear flagged for verification)`,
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
      err instanceof Error ? err.message : "Failed to analyse prescription.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

export async function PATCH(request: Request) {
  // Only Pharmacist or Doctor may confirm/verify prescription extractions
  const auth = requireRole(request, ["Pharmacist", "Doctor"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as {
      id?: string;
      verified?: boolean;
    };
    const id = typeof body.id === "string" ? body.id.trim() : "";
    if (!id) {
      return NextResponse.json(
        { error: "Prescription extraction ID is required." },
        { status: 400 }
      );
    }

    const outcome = await mutateServerStore((store) => {
      const idx = store.workspace.prescriptionDemos.findIndex(
        (p) => p.id === id
      );
      if (idx < 0) return null;

      const cur = store.workspace.prescriptionDemos[idx];
      const verified = Boolean(body.verified);
      const updated: DemoPrescriptionResult = {
        ...cur,
        pharmacistVerified: verified,
        verifiedBy: verified ? auth.user.name : undefined,
        verifiedByRole: verified
          ? (auth.user.role as "Doctor" | "Pharmacist")
          : undefined,
        verifiedAt: verified ? new Date().toISOString() : undefined,
      };
      store.workspace.prescriptionDemos[idx] = updated;

      return {
        result: updated,
        ...scopeWorkspaceForUser(store.workspace, auth.user),
      };
    });

    if (!outcome) {
      return NextResponse.json(
        { error: "Prescription record not found." },
        { status: 404 }
      );
    }
    return NextResponse.json(outcome);
  } catch {
    return NextResponse.json(
      { error: "Unable to verify prescription." },
      { status: 400 }
    );
  }
}
