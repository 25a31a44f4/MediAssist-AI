import { NextResponse } from "next/server";
import { isSectionAllowedForRole } from "@/lib/rbac";
import { getTodayIso } from "@/lib/utils";
import { detectBilingualLanguage } from "@/lib/voice-assistant";
import { requireRole } from "@/server/auth";
import {
  askBilingualAssistantWithGemini,
  isGeminiConfigured,
} from "@/server/gemini";
import { readServerStore, scopeWorkspaceForUser } from "@/server/store";
import type {
  AssistantHistoryTurn,
  AssistantLanguagePreference,
  MediAssistState,
  StaffProfile,
} from "@/types/index";

function buildSanitizedAssistantContext(
  fullState: MediAssistState,
  scopedState: MediAssistState,
  occupiedSlots: Record<string, string[]>,
  user: StaffProfile
): Record<string, unknown> {
  const today = getTodayIso();

  // Compute remaining available slots per doctor for today without exposing other patients' PII
  const doctorAvailability = scopedState.doctors.map((doc) => {
    const takenToday = occupiedSlots[`${doc.id}__${today}`] ?? [];
    const availableToday = doc.slots.filter((s) => !takenToday.includes(s));
    return {
      id: doc.id,
      name: doc.name,
      department: doc.department,
      specialty: doc.specialty,
      consultationFeeINR: doc.consultationFee,
      availabilityDays: doc.availabilityDays,
      availableSlotsToday: availableToday,
    };
  });

  // Public medicine availability (name, category, inStock boolean, unitPriceINR) — no internal batch or patient PII
  const medicineAvailability = fullState.pharmacy.map((m) => ({
    medicineName: m.name,
    category: m.category,
    inStock: m.quantity > 0,
    stockLevel:
      user.role === "Pharmacist" || user.role === "Admin"
        ? m.quantity
        : m.quantity > 0
        ? "Available"
        : "Out of stock",
    unitPriceINR: m.unitPrice,
  }));

  const appointmentsSummary = scopedState.appointments.slice(0, 12).map((a) => ({
    id: a.id,
    patientRef: user.role === "Patient" ? "Self" : a.patientId,
    doctorName: a.doctorName,
    department: a.department,
    date: a.date,
    timeSlot: a.timeSlot,
    status: a.status,
    queueToken: a.queueToken ?? null,
  }));

  const queueSummary = scopedState.queue.slice(0, 12).map((q) => ({
    tokenNumber: q.tokenNumber,
    doctorName: q.doctorName,
    department: q.department,
    status: q.status,
    estimatedWaitMins: q.estimatedWaitMins,
    waitBasis: q.waitBasis ?? "Insufficient timing history",
    isCurrentUsersToken:
      user.role === "Patient" ? q.patientId === user.patientId : undefined,
  }));

  const labSummary = scopedState.labTests.slice(0, 10).map((l) => ({
    id: l.id,
    patientRef: user.role === "Patient" ? "Self" : l.patientId,
    testName: l.testName,
    priority: l.priority,
    status: l.status,
    chargeINR: l.charge,
    reportSummary: l.reportSummary ?? null,
  }));

  const consultationSummary = scopedState.consultations.slice(0, 8).map((c) => ({
    id: c.id,
    patientRef: user.role === "Patient" ? "Self" : c.patientId,
    doctorName: c.doctorName,
    diagnosis: c.diagnosis,
    treatmentDetails: c.treatmentDetails,
    pharmacyStatus: c.pharmacyStatus ?? null,
    followUpDate: c.followUpDate ?? null,
    prescribedMedicines: c.prescription.map((rx) => ({
      name: rx.name,
      dosage: rx.dosage,
      frequency: rx.frequency,
      duration: rx.duration,
    })),
  }));

  const prescriptionReaderSummary = scopedState.prescriptionDemos
    .slice(0, 5)
    .map((p) => ({
      id: p.id,
      fileName: p.fileName,
      doctorName: p.doctorName,
      pharmacistVerified: p.pharmacistVerified,
      unclearHighlightsCount: p.unclearHighlights.length,
      medicines: p.medicines.map((m) => ({
        medicineName: m.medicineName,
        dosage: m.dosage,
        frequency: m.frequency,
        duration: m.duration,
        clarity: m.clarity,
      })),
    }));

  const reportExplainerSummary = scopedState.reportDemos.slice(0, 5).map((r) => ({
    id: r.id,
    reportTitle: r.reportTitle,
    summary: r.summary,
    summaryTe: r.summaryTe ?? null,
    parameters: r.parameters.map((p) => ({
      testName: p.testName,
      value: p.value,
      unit: p.unit,
      referenceRange: p.referenceRange,
      status: p.status,
    })),
  }));

  const billingSummary = {
    totalInvoices: scopedState.billing.length,
    pendingCount: scopedState.billing.filter((b) => b.paymentStatus === "Pending")
      .length,
    pendingTotalINR: scopedState.billing
      .filter((b) => b.paymentStatus === "Pending")
      .reduce((s, b) => s + b.totalAmount, 0),
    paidTotalINR: scopedState.billing
      .filter((b) => b.paymentStatus === "Paid")
      .reduce((s, b) => s + b.totalAmount, 0),
    recentInvoices: scopedState.billing.slice(0, 6).map((b) => ({
      invoiceNumber: b.invoiceNumber,
      totalAmountINR: b.totalAmount,
      paymentMethod: b.paymentMethod,
      paymentStatus: b.paymentStatus,
    })),
  };

  const followUpSummary = scopedState.followUps.slice(0, 8).map((f) => ({
    id: f.id,
    patientRef: user.role === "Patient" ? "Self" : f.patientId,
    doctorName: f.doctorName,
    nextVisitDate: f.nextVisitDate,
    reason: f.reason,
    status: f.status,
  }));

  const context: Record<string, unknown> = {
    todayIST: today,
    role: user.role,
    selfPatientSummary:
      user.role === "Patient" && scopedState.patients[0]
        ? {
            patientId: scopedState.patients[0].id,
            age: scopedState.patients[0].age,
            gender: scopedState.patients[0].gender,
            bloodGroup: scopedState.patients[0].bloodGroup,
            medicalConditions: scopedState.patients[0].medicalConditions,
          }
        : undefined,
    registeredPatientsCount: scopedState.patients.length,
    doctors: doctorAvailability,
    appointments: appointmentsSummary,
    queue: queueSummary,
    consultations: consultationSummary,
    prescriptionReaderRecords: prescriptionReaderSummary,
    medicalReportExplainerRecords: reportExplainerSummary,
    labTests: labSummary,
    medicineAvailability,
    billing: billingSummary,
    followUps: followUpSummary,
  };

  if (user.role === "Admin" || user.role === "Doctor") {
    const biReady =
      scopedState.appointments.length >= 6 &&
      scopedState.consultations.length >= 3 &&
      scopedState.billing.length >= 4;
    context.businessIntelligence = {
      predictiveAnalyticsStatus: biReady
        ? "Ready"
        : "Insufficient data for reliable prediction",
      thresholdsRequired: "6 appointments, 3 consultations, 4 billing records",
    };
  }

  return context;
}

export async function POST(request: Request) {
  const auth = requireRole(request, ["Admin", "Doctor", "Pharmacist", "Patient"]);
  if (!auth.ok) return auth.response;

  if (!isGeminiConfigured()) {
    return NextResponse.json(
      {
        error:
          "MediAssist AI Assistant requires GEMINI_API_KEY configured in Settings > Secrets.",
      },
      { status: 503 }
    );
  }

  try {
    const body = (await request.json()) as {
      message?: string;
      preferredLanguage?: AssistantLanguagePreference;
      history?: AssistantHistoryTurn[];
      consentAccepted?: boolean;
    };

    if (body.consentAccepted !== true) {
      return NextResponse.json(
        {
          error:
            "Please accept the AI privacy & educational-only consent before sending your query to Gemini AI.",
        },
        { status: 400 }
      );
    }

    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!message || message.length > 1500) {
      return NextResponse.json(
        { error: "Please enter a valid message (1 to 1500 characters)." },
        { status: 400 }
      );
    }

    const preferredLanguage: AssistantLanguagePreference =
      body.preferredLanguage === "English" || body.preferredLanguage === "Telugu"
        ? body.preferredLanguage
        : "Auto";

    const history: AssistantHistoryTurn[] = Array.isArray(body.history)
      ? body.history
          .filter(
            (h) =>
              h &&
              (h.sender === "user" || h.sender === "assistant") &&
              typeof h.text === "string" &&
              h.text.trim().length > 0
          )
          .slice(-10)
          .map((h) => ({
            sender: h.sender,
            text: h.text.trim().slice(0, 800),
            language: h.language === "te" ? "te" : "en",
          }))
      : [];

    const store = await readServerStore();
    const scoped = scopeWorkspaceForUser(store.workspace, auth.user);
    const authorizedContext = buildSanitizedAssistantContext(
      store.workspace,
      scoped.workspace,
      scoped.occupiedSlots,
      auth.user
    );

    const fallbackDetectedLang =
      preferredLanguage === "Telugu"
        ? "te"
        : preferredLanguage === "English"
        ? "en"
        : detectBilingualLanguage(message);

    const aiResponse = await askBilingualAssistantWithGemini({
      message,
      preferredLanguage,
      history,
      userRole: auth.user.role,
      authorizedContext,
      fallbackDetectedLang,
    });

    const safeSuggestedModule =
      aiResponse.suggestedModule &&
      isSectionAllowedForRole(auth.user.role, aiResponse.suggestedModule)
        ? aiResponse.suggestedModule
        : null;

    return NextResponse.json({
      ...aiResponse,
      suggestedModule: safeSuggestedModule,
      aiConfigured: true,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to reach MediAssist AI.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
