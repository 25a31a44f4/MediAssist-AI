import { GoogleGenAI, Type } from "@google/genai";
import type {
  AssistantApiResponse,
  AssistantHistoryTurn,
  AssistantLanguagePreference,
  NavSectionId,
  UserRole,
} from "@/types/index";

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== "MY_GEMINI_API_KEY");
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error(
      "GEMINI_API_KEY is not configured. Add GEMINI_API_KEY in Settings > Secrets to run real AI document analysis."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

export interface ExtractedPrescriptionPayload {
  patientNameFromDoc?: string;
  doctorNameFromDoc?: string;
  rawTranscript: string;
  unclearHighlights: string[];
  medicines: {
    medicineName: string;
    dosage: string;
    frequency: string;
    duration: string;
    clarity: "Clear" | "Unclear";
    note?: string;
  }[];
}

export async function analyzePrescriptionWithGemini(
  base64Data: string,
  mimeType: string
): Promise<ExtractedPrescriptionPayload> {
  const ai = getGeminiClient();

  const response = await ai.models.generateContent({
    model: "gemini-4-hydrogen",
    contents: {
      parts: [
        {
          inlineData: {
            mimeType,
            data: base64Data,
          },
        },
        {
          text: "Extract the prescription details from this uploaded document. Identify each medicine name, dosage, frequency, and duration ONLY if clearly legible. If any handwriting, abbreviation, dosage, frequency, or medicine name is smudged, ambiguous, or hard to read, mark clarity as 'Unclear', explain what is uncertain in note, and list it in unclearHighlights. Never guess or fabricate illegible instructions.",
        },
      ],
    },
    config: {
      systemInstruction:
        "You are a clinical prescription transcription assistant. Extract only visible prescription content faithfully. Never invent missing medicines or auto-resolve ambiguous handwriting; flag any uncertainty as 'Unclear' for human pharmacist or doctor review.",
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          patientNameFromDoc: { type: Type.STRING },
          doctorNameFromDoc: { type: Type.STRING },
          rawTranscript: { type: Type.STRING },
          unclearHighlights: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          medicines: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                medicineName: { type: Type.STRING },
                dosage: { type: Type.STRING },
                frequency: { type: Type.STRING },
                duration: { type: Type.STRING },
                clarity: { type: Type.STRING },
                note: { type: Type.STRING },
              },
            },
          },
        },
      },
    },
  });

  const text = (response.text ?? "{}").trim();
  const parsed = JSON.parse(text) as Partial<ExtractedPrescriptionPayload>;
  return {
    patientNameFromDoc: parsed.patientNameFromDoc,
    doctorNameFromDoc: parsed.doctorNameFromDoc,
    rawTranscript:
      parsed.rawTranscript || "No readable prescription text extracted.",
    unclearHighlights: Array.isArray(parsed.unclearHighlights)
      ? parsed.unclearHighlights
      : [],
    medicines: Array.isArray(parsed.medicines)
      ? parsed.medicines.map((m) => ({
          medicineName: m.medicineName || "Unrecognized item",
          dosage: m.dosage || "Not specified / unclear",
          frequency: m.frequency || "Verify with prescriber",
          duration: m.duration || "Not specified",
          clarity: m.clarity === "Clear" ? "Clear" : "Unclear",
          note: m.note,
        }))
      : [],
  };
}

export interface ExtractedMedicalReportPayload {
  reportTitle: string;
  summary: string;
  summaryTe: string;
  parameters: {
    testName: string;
    value: string;
    unit: string;
    referenceRange: string;
    status: "Normal" | "High" | "Low" | "Unspecified";
    plainExplanation: string;
    plainExplanationTe: string;
  }[];
}

export async function explainMedicalReportWithGemini(
  base64Data: string,
  mimeType: string,
  language: "English" | "Telugu" | "Bilingual"
): Promise<ExtractedMedicalReportPayload> {
  const ai = getGeminiClient();

  const response = await ai.models.generateContent({
    model: "gemini-4-hydrogen",
    contents: {
      parts: [
        {
          inlineData: {
            mimeType,
            data: base64Data,
          },
        },
        {
          text: `Extract the lab test names, measured values, units, and provided reference ranges from this medical report. Compare each value ONLY against the reference range provided in the document (if no reference range is given, set referenceRange to 'Not provided in report' and status to 'Unspecified'). Provide simple, educational explanations in ${
            language === "Telugu"
              ? "Telugu (తెలుగు) and short English fallback"
              : language === "Bilingual"
              ? "both English (summary, plainExplanation) and Telugu (summaryTe, plainExplanationTe)"
              : "English (and also include summaryTe / plainExplanationTe in Telugu)"
          }. Never diagnose any disease or prescribe treatment.`,
        },
      ],
    },
    config: {
      systemInstruction:
        "You are a patient-friendly medical report educator. Explain lab terminology clearly and neutrally in English and Telugu (తెలుగు). Always state educational guidance only and NEVER claim to diagnose diseases, recommend medications, or invent missing reference ranges.",
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          reportTitle: { type: Type.STRING },
          summary: { type: Type.STRING },
          summaryTe: { type: Type.STRING },
          parameters: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                testName: { type: Type.STRING },
                value: { type: Type.STRING },
                unit: { type: Type.STRING },
                referenceRange: { type: Type.STRING },
                status: { type: Type.STRING },
                plainExplanation: { type: Type.STRING },
                plainExplanationTe: { type: Type.STRING },
              },
            },
          },
        },
      },
    },
  });

  const text = (response.text ?? "{}").trim();
  const parsed = JSON.parse(text) as Partial<ExtractedMedicalReportPayload>;
  return {
    reportTitle: parsed.reportTitle || "Uploaded Medical Report Explanation",
    summary:
      parsed.summary ||
      "Educational summary generated from the uploaded medical report.",
    summaryTe:
      parsed.summaryTe ||
      "అప్‌లోడ్ చేసిన వైద్య నివేదిక ఆధారంగా సాధారణ విద్యాపరమైన వివరణ. ఇది వ్యాధి నిర్ధారణ కాదు.",
    parameters: Array.isArray(parsed.parameters)
      ? parsed.parameters.map((p) => ({
          testName: p.testName || "Parameter",
          value: p.value || "—",
          unit: p.unit || "",
          referenceRange: p.referenceRange || "Not provided in report",
          status:
            p.status === "Normal" ||
            p.status === "High" ||
            p.status === "Low"
              ? p.status
              : "Unspecified",
          plainExplanation:
            p.plainExplanation ||
            "Educational description unavailable for this line item.",
          plainExplanationTe:
            p.plainExplanationTe ||
            "ఈ పరీక్ష విలువ గురించి మీ వైద్యుడిని సంప్రదించి తెలుసుకోండి.",
        }))
      : [],
  };
}

const VALID_NAV_MODULES: NavSectionId[] = [
  "dashboard",
  "patients",
  "appointments",
  "queue",
  "consultation",
  "ai-prescription",
  "ai-report",
  "lab",
  "pharmacy",
  "billing",
  "followup",
  "bi",
  "settings",
  "profile",
];

export async function askBilingualAssistantWithGemini(params: {
  message: string;
  preferredLanguage: AssistantLanguagePreference;
  history: AssistantHistoryTurn[];
  userRole: UserRole;
  authorizedContext: Record<string, unknown>;
  fallbackDetectedLang: "en" | "te";
}): Promise<AssistantApiResponse> {
  const ai = getGeminiClient();

  const historyLines = params.history
    .slice(-10)
    .map(
      (turn, idx) =>
        `${idx + 1}. ${turn.sender === "user" ? "User" : "Assistant"}${
          turn.language ? ` [${turn.language}]` : ""
        }: ${turn.text}`
    )
    .join("\n");

  const languageDirective =
    params.preferredLanguage === "Telugu"
      ? "The user explicitly selected TELUGU mode. Reply in natural, simple, everyday Telugu script (తెలుగు), keeping clinical identifiers like HbA1c, TKN-101, or rupee amounts legible. Set detectedLanguage to 'te'."
      : params.preferredLanguage === "English"
      ? "The user explicitly selected ENGLISH mode. Reply in clear, friendly, simple Indian English. Set detectedLanguage to 'en'."
      : `AUTO-DETECT language from the user's latest message:
- If the message is in Telugu script (తెలుగు), Tanglish (Telugu words written in English letters such as 'Na blood report explain cheyyava?', 'Appointment ela book cheskovali?', 'Mandulu unnaya?', 'Queue status cheppandi'), or Telugu-English mixed phrasing where Telugu intent is primary, you MUST reply in clear, natural Telugu script (తెలుగు) and set detectedLanguage to 'te'. NEVER force English when the user writes or speaks Telugu or Tanglish!
- If the message is in English, reply in clear, simple Indian English and set detectedLanguage to 'en'.`;

  const response = await ai.models.generateContent({
    model: "gemini-4-hydrogen",
    contents: {
      parts: [
        {
          text: `User Role: ${params.userRole}
Language Instruction:
${languageDirective}

Recent Conversation History (preserve topic context even across language switches):
${historyLines || "None (first turn)"}

Authorized Role-Scoped Hospital Data (ONLY cite facts from this JSON; never invent patients, doctors, slots, tokens, medicines, or bills):
${JSON.stringify(params.authorizedContext)}

Latest User Message:
${params.message}`,
        },
      ],
    },
    config: {
      systemInstruction: `You are MediAssist AI, a bilingual Telugu and Indian English healthcare platform assistant.
Follow these strict rules:
1. Language & Tone: Speak warmly and clearly in simple Telugu (తెలుగు) or Indian English according to the user's language (including Tanglish / mixed Telugu-English). Keep responses concise (2-5 short sentences or crisp steps).
2. Grounded Data Only: Answer strictly using the Authorized Role-Scoped Hospital Data JSON. Never invent appointments, queue numbers, wait times, medicine stock, lab results, or invoices. If timing data says insufficient or data is missing, state that honestly.
3. Medical Safety: NEVER diagnose diseases, NEVER prescribe medicines, and NEVER advise changing medication dosages. Provide educational explanations only and encourage consulting a qualified doctor for clinical decisions.
4. Clean Speech Output: Produce 'speechText' as plain spoken text with ZERO markdown symbols (*, #, **, bullets, backticks, pipes) and convert currency symbols (e.g. ₹800 -> '800 rupees' in English or '800 రూపాయలు' in Telugu) so browser text-to-speech reads smoothly.
5. Suggested Module: Return the single most relevant module ID from [${VALID_NAV_MODULES.join(", ")}] or null if general.`,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          detectedLanguage: { type: Type.STRING },
          reply: { type: Type.STRING },
          speechText: { type: Type.STRING },
          suggestedModule: { type: Type.STRING },
          requiresDoctorNotice: { type: Type.BOOLEAN },
        },
      },
    },
  });

  const rawText = (response.text ?? "{}").trim();
  const parsed = JSON.parse(rawText) as {
    detectedLanguage?: string;
    reply?: string;
    speechText?: string;
    suggestedModule?: string | null;
    requiresDoctorNotice?: boolean;
  };

  const resolvedLang: "en" | "te" =
    params.preferredLanguage === "Telugu"
      ? "te"
      : params.preferredLanguage === "English"
      ? "en"
      : parsed.detectedLanguage === "te" || parsed.detectedLanguage === "en"
      ? parsed.detectedLanguage
      : params.fallbackDetectedLang;

  const reply =
    typeof parsed.reply === "string" && parsed.reply.trim()
      ? parsed.reply.trim()
      : resolvedLang === "te"
      ? "క్షమించండి, దయచేసి మీ ప్రశ్నను మళ్లీ స్పష్టంగా అడగండి."
      : "I could not generate a complete answer for that request. Please try rephrasing your question.";

  const speechText =
    typeof parsed.speechText === "string" && parsed.speechText.trim()
      ? parsed.speechText.trim()
      : reply;

  const candidateMod = parsed.suggestedModule ?? null;
  const suggestedModule =
    candidateMod && (VALID_NAV_MODULES as string[]).includes(candidateMod)
      ? (candidateMod as NavSectionId)
      : null;

  return {
    reply,
    speechText,
    detectedLanguage: resolvedLang,
    suggestedModule,
    requiresDoctorNotice: Boolean(parsed.requiresDoctorNotice),
  };
}

