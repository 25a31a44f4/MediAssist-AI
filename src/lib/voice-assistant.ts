export type BilingualLang = "en" | "te";

export const FRIENDLY_GREETINGS: Record<BilingualLang, string> = {
  en: "Hello! I am MediAssist AI. You can communicate with me in English or Telugu using text or voice. How can I help you today?",
  te: "నమస్కారం! నేను MediAssist AI. మీరు నాతో తెలుగు లేదా ఇంగ్లీష్‌లో మాట్లాడవచ్చు. మీకు ఎలా సహాయం చేయగలను?",
};

export const SUGGESTED_QUESTIONS_BILINGUAL: {
  en: string[];
  te: string[];
} = {
  en: [
    "Explain my medical report.",
    "Read my prescription.",
    "Book an appointment.",
    "Check my queue status.",
    "Check medicine availability.",
  ],
  te: [
    "నా మెడికల్ రిపోర్ట్ వివరించండి.",
    "నా ప్రిస్క్రిప్షన్ చదవండి.",
    "అపాయింట్మెంట్ ఎలా బుక్ చేసుకోవాలి?",
    "నా క్యూ స్టేటస్ చెప్పండి.",
    "మందులు అందుబాటులో ఉన్నాయా?",
  ],
};

const TELUGU_SCRIPT_RE = /[\u0C00-\u0C7F]/;

// Common Tanglish (Telugu typed in Latin script) tokens & verb/pronoun endings
const TANGLISH_KEYWORDS = [
  "cheyyava",
  "cheyava",
  "cheyyandi",
  "cheyandi",
  "cheppava",
  "cheppandi",
  "cheppu",
  "cheskovali",
  "chesukovali",
  "cheyali",
  "cheyyali",
  "vivarinchandi",
  "vivarinchu",
  "chadavandi",
  "chaduvu",
  "ela",
  "eppudu",
  "ekkada",
  "entha",
  "emiti",
  "enti",
  "enduku",
  "evaru",
  "unnaya",
  "unnayi",
  "undi",
  "ledu",
  "ledhu",
  "kavali",
  "kaavali",
  "mandulu",
  "mandu",
  "naa",
  "nenu",
  "meeru",
  "meeku",
  "maaku",
  "naaku",
  "naku",
  "gurinchi",
  "daggara",
  "vastundi",
  "vasthundi",
  "bagunnara",
  "namaskaram",
  "telugu",
  "avunu",
  "kadha",
  "kada",
  "koncham",
  "sarigga",
];

export function detectBilingualLanguage(text: string): BilingualLang {
  const trimmed = text.trim();
  if (!trimmed) return "en";
  if (TELUGU_SCRIPT_RE.test(trimmed)) return "te";

  const words = trimmed
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  let hits = 0;
  for (const w of words) {
    if (TANGLISH_KEYWORDS.includes(w)) {
      hits += 1;
    }
  }
  if (hits >= 1) return "te";

  // Check common "na <noun>" Tanglish phrasing like "na blood report"
  if (/\bna\s+(blood|medical|lab|report|prescription|appointment|queue|token|bill|mandulu)/i.test(trimmed)) {
    return "te";
  }

  return "en";
}

export function cleanSpeechText(text: string, lang: BilingualLang): string {
  let cleaned = text
    // Remove markdown links while preserving label
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    // Strip formatting characters
    .replace(/[*_`~#>|]/g, " ")
    // Replace bullet dashes at line starts
    .replace(/^\s*[-•]\s+/gm, "")
    // Normalize INR symbol into spoken words
    .replace(/₹\s?([\d,]+(?:\.\d+)?)/g, (_m, amt: string) =>
      lang === "te" ? `${amt.replace(/,/g, "")} రూపాయలు` : `${amt.replace(/,/g, "")} rupees`
    )
    .replace(/₹/g, lang === "te" ? "రూపాయలు " : "rupees ")
    // Replace % symbol
    .replace(/(\d+(?:\.\d+)?)\s*%/g, (_m, num: string) =>
      lang === "te" ? `${num} శాతం` : `${num} percent`
    )
    // Replace technical separators with short pauses
    .replace(/\s*[·/]+\s*/g, ", ")
    .replace(/\s+/g, " ")
    .trim();

  // Remove trailing orphan punctuation artifacts
  cleaned = cleaned.replace(/^[,.\s]+/, "");
  return cleaned;
}

export interface SpeechCapabilityStatus {
  sttSupported: boolean;
  ttsSupported: boolean;
  hasTeluguVoice: boolean;
  hasEnglishVoice: boolean;
  teluguVoiceName: string | null;
  englishVoiceName: string | null;
}

export function inspectVoiceCapabilities(): SpeechCapabilityStatus {
  if (typeof window === "undefined") {
    return {
      sttSupported: false,
      ttsSupported: false,
      hasTeluguVoice: false,
      hasEnglishVoice: false,
      teluguVoiceName: null,
      englishVoiceName: null,
    };
  }

  const win = window as unknown as {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  const sttSupported = Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
  const ttsSupported = typeof window.speechSynthesis !== "undefined";

  let hasTeluguVoice = false;
  let hasEnglishVoice = false;
  let teluguVoiceName: string | null = null;
  let englishVoiceName: string | null = null;

  if (ttsSupported) {
    const voices = window.speechSynthesis.getVoices();
    const teVoice =
      voices.find((v) => v.lang.toLowerCase() === "te-in") ??
      voices.find((v) => v.lang.toLowerCase().startsWith("te"));
    if (teVoice) {
      hasTeluguVoice = true;
      teluguVoiceName = teVoice.name;
    }

    const enVoice =
      voices.find((v) => v.lang.toLowerCase() === "en-in") ??
      voices.find((v) => v.lang.toLowerCase().startsWith("en-gb")) ??
      voices.find((v) => v.lang.toLowerCase().startsWith("en"));
    if (enVoice) {
      hasEnglishVoice = true;
      englishVoiceName = enVoice.name;
    }
  }

  return {
    sttSupported,
    ttsSupported,
    hasTeluguVoice,
    hasEnglishVoice,
    teluguVoiceName,
    englishVoiceName,
  };
}

export function pickVoiceForLanguage(
  lang: BilingualLang
): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || typeof window.speechSynthesis === "undefined") {
    return null;
  }
  const voices = window.speechSynthesis.getVoices();
  if (lang === "te") {
    return (
      voices.find((v) => v.lang.toLowerCase() === "te-in") ??
      voices.find((v) => v.lang.toLowerCase().startsWith("te")) ??
      null
    );
  }
  return (
    voices.find((v) => v.lang.toLowerCase() === "en-in") ??
    voices.find((v) => v.lang.toLowerCase().startsWith("en-gb")) ??
    voices.find((v) => v.lang.toLowerCase().startsWith("en")) ??
    null
  );
}
