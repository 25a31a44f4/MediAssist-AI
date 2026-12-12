"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BrainCircuit,
  CalendarCheck,
  CalendarDays,
  ClipboardCheck,
  FileSearch,
  FlaskConical,
  IndianRupee,
  Languages,
  ListOrdered,
  Loader2,
  Mic,
  Pause,
  Pill,
  Play,
  Send,
  Square,
  Stethoscope,
  Trash2,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { SegmentedShareBar, WeeklyPatientChart } from "@/components/Charts";
import StatCard from "@/components/StatCard";
import { apiRequest } from "@/lib/api-client";
import { isSectionAllowedForRole } from "@/lib/rbac";
import { ILLUSTRATIONS } from "@/lib/illustrations";
import {
  formatDateDDMMYYYY,
  formatINR,
  getExpiryStatus,
  getTodayIso,
  getWeekdayShortIST,
} from "@/lib/utils";
import {
  FRIENDLY_GREETINGS,
  SUGGESTED_QUESTIONS_BILINGUAL,
  cleanSpeechText,
  detectBilingualLanguage,
  inspectVoiceCapabilities,
  pickVoiceForLanguage,
  type BilingualLang,
  type SpeechCapabilityStatus,
} from "@/lib/voice-assistant";
import type {
  AssistantApiResponse,
  AssistantLanguagePreference,
  HospitalActivity,
  MediAssistState,
  NavSectionId,
  StaffProfile,
} from "@/types/index";

interface DashboardProps {
  state: MediAssistState;
  token: string | null;
  currentUser: StaffProfile | null;
  aiConfigured: boolean;
  onNavigate: (section: NavSectionId) => void;
  onRequireAuth?: () => void;
}

interface ChatMessage {
  id: string;
  sender: "assistant" | "user";
  text: string;
  speechText?: string;
  language: BilingualLang;
  suggestedModule?: NavSectionId | null;
  requiresDoctorNotice?: boolean;
}

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: { transcript: string };
    };
  };
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onstart: (() => void) | null;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const MODULE_LABELS: Partial<Record<NavSectionId, string>> = {
  patients: "Module 01 · Patient Registration",
  appointments: "Module 02 · Appointment Scheduling",
  queue: "Module 03 · Queue Management",
  consultation: "Module 04 · Doctor Consultation",
  "ai-prescription": "Module 05 · AI Prescription Reader",
  "ai-report": "Module 05 · AI Medical Report Explainer",
  lab: "Module 06 · Laboratory Management",
  pharmacy: "Module 06 · Pharmacy Management",
  billing: "Module 06 · Billing Management",
  followup: "Module 07 · Patient Follow-up",
  bi: "Module 07 · Business Intelligence",
};

function ActivityIcon({ type }: { type: HospitalActivity["type"] }) {
  switch (type) {
    case "patient_registered":
      return <UserPlus className="h-4 w-4 text-[#5C70A4]" />;
    case "appointment_booked":
      return <CalendarCheck className="h-4 w-4 text-[#5C70A4]" />;
    case "consultation_completed":
      return <Stethoscope className="h-4 w-4 text-[#5C70A4]" />;
    case "prescription_analysed":
      return <BrainCircuit className="h-4 w-4 text-[#9E3545]" />;
    case "lab_uploaded":
      return <FlaskConical className="h-4 w-4 text-[#9E3545]" />;
    default:
      return <Activity className="h-4 w-4 text-[#5C70A4]" />;
  }
}

export default function Dashboard({
  state,
  token,
  currentUser,
  aiConfigured,
  onNavigate,
  onRequireAuth,
}: DashboardProps) {
  const [languagePref, setLanguagePref] =
    useState<AssistantLanguagePreference>("Auto");
  const [micLang, setMicLang] = useState<"en-IN" | "te-IN">("en-IN");
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      sender: "assistant",
      text: FRIENDLY_GREETINGS.en,
      speechText: FRIENDLY_GREETINGS.en,
      language: "en",
    },
  ]);
  const [input, setInput] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [assistantError, setAssistantError] = useState<string | null>(null);

  // Voice Input (STT) state
  const [isListening, setIsListening] = useState(false);
  const [voiceInputError, setVoiceInputError] = useState<string | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const baseInputBeforeVoiceRef = useRef<string>("");

  // Voice Output (TTS) state
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [speechState, setSpeechState] = useState<"idle" | "playing" | "paused">(
    "idle"
  );
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [voiceOutputNotice, setVoiceOutputNotice] = useState<string | null>(
    null
  );
  const [voiceCaps, setVoiceCaps] = useState<SpeechCapabilityStatus>({
    sttSupported: false,
    ttsSupported: false,
    hasTeluguVoice: false,
    hasEnglishVoice: false,
    teluguVoiceName: null,
    englishVoiceName: null,
  });

  const msgCounterRef = useRef(1);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const refreshCaps = () => setVoiceCaps(inspectVoiceCapabilities());
    refreshCaps();
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.addEventListener("voiceschanged", refreshCaps);
      return () => {
        window.speechSynthesis.removeEventListener(
          "voiceschanged",
          refreshCaps
        );
      };
    }
    return undefined;
  }, []);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore cleanup errors
      }
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, isThinking]);

  const stopSpeaking = useCallback(() => {
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setSpeechState("idle");
    setSpeakingMsgId(null);
  }, []);

  const speakMessage = useCallback(
    (msg: ChatMessage) => {
      setVoiceOutputNotice(null);
      if (typeof window === "undefined" || !window.speechSynthesis) {
        setVoiceOutputNotice(
          "Speech output is not supported in this browser."
        );
        return;
      }

      const caps = inspectVoiceCapabilities();
      setVoiceCaps(caps);

      if (msg.language === "te" && !caps.hasTeluguVoice) {
        stopSpeaking();
        setVoiceOutputNotice(
          "Telugu voice synthesis (te-IN) is unavailable on this browser/device. Read the Telugu response above or enable a Telugu TTS voice in device settings."
        );
        return;
      }

      const selectedVoice = pickVoiceForLanguage(msg.language);
      if (msg.language === "en" && !selectedVoice && !caps.ttsSupported) {
        setVoiceOutputNotice(
          "English voice output is unavailable on this browser."
        );
        return;
      }

      const cleanText = cleanSpeechText(
        msg.speechText ?? msg.text,
        msg.language
      );
      if (!cleanText) return;

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = msg.language === "te" ? "te-IN" : "en-IN";
      if (selectedVoice) {
        utterance.voice = selectedVoice;
      }
      utterance.rate = 0.98;

      utterance.onstart = () => {
        setSpeakingMsgId(msg.id);
        setSpeechState("playing");
      };
      utterance.onpause = () => {
        setSpeechState("paused");
      };
      utterance.onresume = () => {
        setSpeechState("playing");
      };
      utterance.onend = () => {
        setSpeechState("idle");
        setSpeakingMsgId(null);
      };
      utterance.onerror = () => {
        setSpeechState("idle");
        setSpeakingMsgId(null);
        setVoiceOutputNotice(
          msg.language === "te"
            ? "Could not play Telugu audio on this device. Telugu text remains displayed above."
            : "Audio playback interrupted on this device."
        );
      };

      setSpeakingMsgId(msg.id);
      setSpeechState("playing");
      window.speechSynthesis.speak(utterance);
    },
    [stopSpeaking]
  );

  const pauseSpeaking = () => {
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.pause();
      setSpeechState("paused");
    }
  };

  const resumeSpeaking = () => {
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.resume();
      setSpeechState("playing");
    }
  };

  const handleLanguageChange = (nextPref: AssistantLanguagePreference) => {
    setLanguagePref(nextPref);
    if (nextPref === "Telugu") {
      setMicLang("te-IN");
    } else if (nextPref === "English") {
      setMicLang("en-IN");
    }

    // Update initial greeting only if user hasn't started chatting yet; otherwise preserve full conversation context
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === "welcome") {
        const gLang: BilingualLang = nextPref === "Telugu" ? "te" : "en";
        return [
          {
            id: "welcome",
            sender: "assistant",
            text: FRIENDLY_GREETINGS[gLang],
            speechText: FRIENDLY_GREETINGS[gLang],
            language: gLang,
          },
        ];
      }
      return prev;
    });
  };

  const handleClearConversation = () => {
    stopSpeaking();
    setAssistantError(null);
    setVoiceOutputNotice(null);
    const gLang: BilingualLang = languagePref === "Telugu" ? "te" : "en";
    setMessages([
      {
        id: "welcome",
        sender: "assistant",
        text: FRIENDLY_GREETINGS[gLang],
        speechText: FRIENDLY_GREETINGS[gLang],
        language: gLang,
      },
    ]);
  };

  const startVoiceRecording = () => {
    setVoiceInputError(null);
    if (typeof window === "undefined") return;

    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceInputError(
        "Voice input is not supported in this browser. Please type in English, Telugu, or Tanglish."
      );
      return;
    }

    try {
      stopSpeaking();
      const rec = new SpeechRec();
      recognitionRef.current = rec;
      rec.lang = micLang;
      rec.interimResults = true;
      rec.continuous = false;
      baseInputBeforeVoiceRef.current = input.trim();

      rec.onstart = () => {
        setIsListening(true);
      };

      rec.onresult = (event: BrowserSpeechRecognitionEvent) => {
        let transcript = "";
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0]?.transcript ?? "";
        }
        const prefix = baseInputBeforeVoiceRef.current;
        const combined = prefix
          ? `${prefix} ${transcript.trim()}`
          : transcript.trim();
        // Always place speech into editable input so user can review/edit before sending
        setInput(combined);
      };

      rec.onerror = (event) => {
        const code = event.error ?? "unknown";
        if (code === "not-allowed" || code === "service-not-allowed") {
          setVoiceInputError(
            "Microphone permission denied. Please allow microphone access in your browser settings."
          );
        } else if (code === "no-speech") {
          setVoiceInputError(
            "No speech detected. Please speak clearly and try again."
          );
        } else if (code === "audio-capture") {
          setVoiceInputError("No microphone found on this device.");
        } else if (code === "language-not-supported") {
          setVoiceInputError(
            `${micLang} speech recognition is not supported by this browser. Try switching mic language or typing.`
          );
        } else if (code !== "aborted") {
          setVoiceInputError(`Voice recognition stopped (${code}).`);
        }
        setIsListening(false);
      };

      rec.onend = () => {
        setIsListening(false);
      };

      rec.start();
    } catch {
      setIsListening(false);
      setVoiceInputError(
        "Unable to start microphone recording on this device."
      );
    }
  };

  const stopVoiceRecording = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore stop error
    }
    setIsListening(false);
  };

  const today = getTodayIso();
  const appointmentsToday = state.appointments.filter(
    (a) => a.date === today && a.status !== "Cancelled"
  ).length;
  const activeQueueItems = state.queue.filter((q) => q.status !== "Completed");
  const waitingQueue = state.queue.filter((q) => q.status === "Waiting");
  const consultingQueue = state.queue.filter(
    (q) => q.status === "In Consultation"
  );
  const completedQueue = state.queue.filter((q) => q.status === "Completed");

  const collectedRevenue = state.billing
    .filter((b) => b.paymentStatus === "Paid")
    .reduce((sum, b) => sum + b.totalAmount, 0);
  const pendingBillsAmount = state.billing
    .filter((b) => b.paymentStatus === "Pending")
    .reduce((sum, b) => sum + b.totalAmount, 0);

  const paidInvoicesCount = state.billing.filter(
    (b) => b.paymentStatus === "Paid"
  ).length;
  const pendingInvoicesCount = state.billing.filter(
    (b) => b.paymentStatus === "Pending"
  ).length;
  const failedInvoicesCount = state.billing.filter(
    (b) => b.paymentStatus === "Failed"
  ).length;

  const timedCompletions = completedQueue.filter(
    (q) => typeof q.durationMins === "number" && q.durationMins > 0
  );
  const avgWaitLabel =
    timedCompletions.length >= 2
      ? `Avg ${Math.round(
          timedCompletions.reduce((s, q) => s + (q.durationMins ?? 0), 0) /
            timedCompletions.length
        )} mins`
      : "Insufficient timing data";

  // Pharmacist specific metrics
  const pendingRxCount =
    state.consultations.filter(
      (c) => c.prescription.length > 0 && c.pharmacyStatus !== "Dispensed"
    ).length +
    state.prescriptionDemos.filter((p) => !p.pharmacistVerified).length;
  const lowStockCount = state.pharmacy.filter(
    (i) => i.quantity <= i.reorderThreshold
  ).length;
  const expiryAlertCount = state.pharmacy.filter(
    (i) => getExpiryStatus(i.expiryDate) !== "Valid"
  ).length;

  // Derived weekly trend from real appointments & AI logs (never hardcoded)
  const weeklyData = useMemo(() => {
    return WEEKDAYS.map((day) => ({
      label: day,
      primary: state.appointments.filter((a) => getWeekdayShortIST(a.date) === day)
        .length,
      secondary:
        state.prescriptionDemos.filter(
          (p) => getWeekdayShortIST(p.createdAt) === day
        ).length +
        state.reportDemos.filter((r) => getWeekdayShortIST(r.createdAt) === day)
          .length,
    }));
  }, [state.appointments, state.prescriptionDemos, state.reportDemos]);

  const handleSend = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || isThinking) return;

    setAssistantError(null);
    if (!token || !currentUser) {
      setAssistantError(
        "Please sign in via the top-right Sign In / Sign Up button to ask MediAssist AI."
      );
      onRequireAuth?.();
      return;
    }

    if (!consentAccepted) {
      setAssistantError(
        "Please accept the AI educational & privacy consent checkbox below before sending a question."
      );
      return;
    }

    if (isListening) {
      stopVoiceRecording();
    }

    const userLang: BilingualLang =
      languagePref === "Telugu"
        ? "te"
        : languagePref === "English"
        ? "en"
        : detectBilingualLanguage(trimmed);

    const userMessage: ChatMessage = {
      id: `u-${msgCounterRef.current++}`,
      sender: "user",
      text: trimmed,
      language: userLang,
    };

    const historySnapshot = messages
      .filter((m) => m.id !== "welcome")
      .slice(-10)
      .map((m) => ({
        sender: m.sender,
        text: m.text,
        language: m.language,
      }));

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setIsThinking(true);

    try {
      const res = await apiRequest<AssistantApiResponse>("/api/ai/assistant", {
        method: "POST",
        token,
        body: {
          message: trimmed,
          preferredLanguage: languagePref,
          history: historySnapshot,
          consentAccepted: true,
        },
      });

      const assistantMsg: ChatMessage = {
        id: `a-${msgCounterRef.current++}`,
        sender: "assistant",
        text: res.reply,
        speechText: res.speechText,
        language: res.detectedLanguage,
        suggestedModule: res.suggestedModule,
        requiresDoctorNotice: res.requiresDoctorNotice,
      };

      setMessages((prev) => [...prev, assistantMsg]);

      if (autoSpeak) {
        speakMessage(assistantMsg);
      }
    } catch (err) {
      setAssistantError(
        err instanceof Error
          ? err.message
          : "Unable to reach MediAssist AI right now. Please try again."
      );
    } finally {
      setIsThinking(false);
    }
  };

  const myActiveToken = state.queue.find((q) => q.status !== "Completed");

  return (
    <div className="space-y-6">
      {/* Role-Specific Top 4 Statistics Cards */}
      <section aria-label={`${currentUser ? currentUser.role : "Hospital"} Dashboard Summary`}>
        {!currentUser && (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              label="Registered Patients"
              value={state.patients.length}
              trend="Sign In for Full Records"
              icon={Users}
              onClick={() => onNavigate("patients")}
            />
            <StatCard
              label="Appointments Today"
              value={appointmentsToday}
              trend={`${state.appointments.length} Total Bookings`}
              icon={CalendarDays}
              onClick={() => onNavigate("appointments")}
            />
            <StatCard
              label="Patients in Queue"
              value={activeQueueItems.length}
              trend={avgWaitLabel}
              icon={ListOrdered}
              onClick={() => onNavigate("queue")}
            />
            <StatCard
              label="INR Billing Overview"
              value={formatINR(collectedRevenue)}
              trend={`${paidInvoicesCount} Paid · Sign In to Manage`}
              icon={IndianRupee}
              onClick={() => onNavigate("billing")}
            />
          </div>
        )}

        {currentUser?.role === "Patient" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              label="My Appointments"
              value={
                state.appointments.filter((a) => a.status !== "Cancelled").length
              }
              trend={`${appointmentsToday} Scheduled Today`}
              icon={CalendarDays}
              onClick={() => onNavigate("appointments")}
            />
            <StatCard
              label="My Live Queue Token"
              value={myActiveToken ? myActiveToken.tokenNumber : "None"}
              trend={
                myActiveToken
                  ? myActiveToken.estimatedWaitMins !== null
                    ? `${myActiveToken.status} · Est. ${myActiveToken.estimatedWaitMins}m`
                    : `${myActiveToken.status} · Timing pending`
                  : "Check in on visit day"
              }
              icon={ListOrdered}
              onClick={() => onNavigate("queue")}
            />
            <StatCard
              label="Completed Lab Reports"
              value={
                state.labTests.filter((l) => l.status === "Completed").length
              }
              trend={`${state.labTests.length} Total Order(s)`}
              icon={FlaskConical}
              onClick={() => onNavigate("lab")}
            />
            <StatCard
              label="Pending Bills (INR)"
              value={formatINR(pendingBillsAmount)}
              trend={`${pendingInvoicesCount} Pending Invoice(s)`}
              icon={IndianRupee}
              onClick={() => onNavigate("billing")}
            />
          </div>
        )}

        {currentUser?.role === "Doctor" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              label="Registered Patients"
              value={state.patients.length}
              trend="Clinical Files"
              icon={Users}
              onClick={() => onNavigate("patients")}
            />
            <StatCard
              label="Appointments Today"
              value={appointmentsToday}
              trend={`${state.appointments.length} Total Bookings`}
              icon={CalendarDays}
              onClick={() => onNavigate("appointments")}
            />
            <StatCard
              label="Active Queue Tokens"
              value={activeQueueItems.length}
              trend={avgWaitLabel}
              icon={ListOrdered}
              onClick={() => onNavigate("queue")}
            />
            <StatCard
              label="Consultations & Labs"
              value={state.consultations.length}
              trend={`${state.labTests.filter((l) => l.status !== "Completed").length} Pending Labs`}
              icon={Stethoscope}
              onClick={() => onNavigate("consultation")}
            />
          </div>
        )}

        {currentUser?.role === "Pharmacist" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              label="Rx Awaiting Review"
              value={pendingRxCount}
              trend="Verify Before Dispense"
              icon={ClipboardCheck}
              onClick={() => onNavigate("pharmacy")}
            />
            <StatCard
              label="Active Medicine SKUs"
              value={state.pharmacy.length}
              trend={`${state.dispenseLogs.length} Dispense Log(s)`}
              icon={Pill}
              onClick={() => onNavigate("pharmacy")}
            />
            <StatCard
              label="Low Stock & Expiry Alerts"
              value={lowStockCount + expiryAlertCount}
              trend={`${lowStockCount} Low · ${expiryAlertCount} Expiry`}
              icon={AlertTriangle}
              onClick={() => onNavigate("pharmacy")}
            />
            <StatCard
              label="Billed Invoices (INR)"
              value={formatINR(collectedRevenue)}
              trend={`${pendingInvoicesCount} Pending Invoice(s)`}
              icon={IndianRupee}
              onClick={() => onNavigate("billing")}
            />
          </div>
        )}

        {currentUser?.role === "Admin" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              label="Total Registered Patients"
              value={state.patients.length}
              trend="Server Registry"
              icon={Users}
              onClick={() => onNavigate("patients")}
            />
            <StatCard
              label="Appointments Today"
              value={appointmentsToday}
              trend={`${state.appointments.length} Total Bookings`}
              icon={CalendarDays}
              onClick={() => onNavigate("appointments")}
            />
            <StatCard
              label="Patients in Queue"
              value={activeQueueItems.length}
              trend={avgWaitLabel}
              icon={ListOrdered}
              onClick={() => onNavigate("queue")}
            />
            <StatCard
              label="Collected Revenue (INR)"
              value={formatINR(collectedRevenue)}
              trend={`${paidInvoicesCount} Paid · ${pendingInvoicesCount} Pending`}
              icon={IndianRupee}
              onClick={() => onNavigate("billing")}
            />
          </div>
        )}
      </section>

      {/* Bilingual Telugu & English MediAssist AI Voice Assistant + Role Activity / Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section className="lg:col-span-7 skyfall-glass-secondary rounded-2xl p-5 flex flex-col justify-between gap-3.5">
          {/* Assistant Header + Language Selector + Voice Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/60 pb-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#5C70A4] text-white shadow-xs shrink-0">
                <BrainCircuit className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-[#182342]">
                    MediAssist AI Assistant
                  </h2>
                  <span
                    className={`text-[11px] font-bold ${
                      !currentUser
                        ? "text-[#5C70A4]"
                        : aiConfigured
                        ? "text-[#5C70A4]"
                        : "text-[#9E3545]"
                    }`}
                  >
                    {!currentUser
                      ? "· Sign In to Chat · EN / తెలుగు"
                      : aiConfigured
                      ? "· Gemini AI · EN / తెలుగు"
                      : "· API Key Needed"}
                  </span>
                </div>
                <p className="text-xs text-[#44537A]">
                  Ask in English, Telugu (తెలుగు), or Tanglish via text or voice
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {/* Language Selector: Auto | English | తెలుగు */}
              <div
                className="flex items-center rounded-xl bg-white/80 border border-white p-0.5 text-[11px] font-semibold"
                role="group"
                aria-label="Assistant language selector"
              >
                <Languages className="h-3.5 w-3.5 text-[#5C70A4] mx-1.5 hidden sm:block" />
                {(
                  [
                    { id: "Auto", label: "Auto" },
                    { id: "English", label: "English" },
                    { id: "Telugu", label: "తెలుగు" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleLanguageChange(opt.id)}
                    className={`rounded-lg px-2.5 py-1 transition-colors ${
                      languagePref === opt.id
                        ? "bg-[#5C70A4] text-white shadow-xs"
                        : "text-[#182342] hover:bg-[#FFCDCD]/45"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleClearConversation}
                title="Clear conversation"
                className="flex items-center gap-1 rounded-xl bg-white/80 hover:bg-[#FFCDCD]/65 border border-white px-2.5 py-1.5 text-[11px] font-semibold text-[#182342] transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5 text-[#5C70A4]" />
                <span className="hidden sm:inline">Clear</span>
              </button>

              <div className="hidden xl:block h-10 w-16 overflow-hidden rounded-xl border border-white/70">
                <Image
                  src={ILLUSTRATIONS.heroWorkspace}
                  alt="MediAssist AI workspace illustration"
                  width={128}
                  height={80}
                  unoptimized
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* Voice Output Controls Bar + Device Capability Status */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/65 border border-white/80 px-3 py-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setAutoSpeak((prev) => !prev)}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold border transition-colors ${
                  autoSpeak
                    ? "bg-[#5C70A4] text-white border-[#5C70A4]"
                    : "bg-white text-[#182342] border-[#5C70A4]/20 hover:bg-[#FFCDCD]/45"
                }`}
              >
                {autoSpeak ? (
                  <Volume2 className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5 text-[#44537A]" />
                )}
                <span>Auto-Voice: {autoSpeak ? "On" : "Off"}</span>
              </button>

              {speechState !== "idle" && (
                <div className="flex items-center gap-1 bg-[#FFCDCD]/55 rounded-lg px-2 py-1 border border-white">
                  {speechState === "playing" ? (
                    <button
                      type="button"
                      onClick={pauseSpeaking}
                      className="flex items-center gap-1 font-semibold text-[#182342] hover:text-[#5C70A4]"
                    >
                      <Pause className="h-3 w-3" />
                      <span>Pause</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={resumeSpeaking}
                      className="flex items-center gap-1 font-semibold text-[#182342] hover:text-[#5C70A4]"
                    >
                      <Play className="h-3 w-3" />
                      <span>Resume</span>
                    </button>
                  )}
                  <span className="text-[#44537A] mx-0.5">·</span>
                  <button
                    type="button"
                    onClick={stopSpeaking}
                    className="flex items-center gap-1 font-semibold text-[#9E3545] hover:opacity-80"
                  >
                    <Square className="h-3 w-3" />
                    <span>Stop</span>
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[#44537A]">
              <span>
                Mic: {voiceCaps.sttSupported ? "Supported" : "Unsupported"}
              </span>
              <span>·</span>
              <span>
                Telugu Voice:{" "}
                <strong
                  className={
                    voiceCaps.hasTeluguVoice
                      ? "text-[#5C70A4]"
                      : "text-[#9E3545]"
                  }
                >
                  {voiceCaps.hasTeluguVoice ? "Available" : "Unavailable on device"}
                </strong>
              </span>
            </div>
          </div>

          {/* Conversation History */}
          <div
            ref={chatScrollRef}
            className="flex-1 min-h-[190px] max-h-64 overflow-y-auto space-y-2.5 pr-1"
          >
            {messages.map((m) => {
              const isThisSpeaking = speakingMsgId === m.id && speechState !== "idle";
              const moduleAllowed =
                m.suggestedModule &&
                (!currentUser ||
                  isSectionAllowedForRole(currentUser.role, m.suggestedModule));

              return (
                <div
                  key={m.id}
                  className={`flex ${
                    m.sender === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed space-y-2 ${
                      m.sender === "user"
                        ? "bg-[#5C70A4] text-white"
                        : "bg-white/90 text-[#182342] border border-white"
                    }`}
                  >
                    <p className="whitespace-pre-line">{m.text}</p>

                    {m.sender === "assistant" && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#5C70A4]/12 text-[11px]">
                        <div className="flex items-center gap-1.5">
                          {isThisSpeaking ? (
                            <>
                              {speechState === "playing" ? (
                                <button
                                  type="button"
                                  onClick={pauseSpeaking}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#FFCDCD]/75 px-2 py-1 font-semibold text-[#182342]"
                                >
                                  <Pause className="h-3 w-3" />
                                  <span>Pause</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={resumeSpeaking}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#5C70A4] px-2 py-1 font-semibold text-white"
                                >
                                  <Play className="h-3 w-3" />
                                  <span>Resume</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={stopSpeaking}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#EDF1FA] px-2 py-1 font-semibold text-[#9E3545]"
                              >
                                <Square className="h-3 w-3" />
                                <span>Stop</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => speakMessage(m)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#EDF1FA] hover:bg-[#FFCDCD]/65 px-2 py-1 font-semibold text-[#182342] transition-colors"
                              aria-label={
                                m.language === "te"
                                  ? "Listen in Telugu"
                                  : "Listen in English"
                              }
                            >
                              <Volume2 className="h-3.5 w-3.5 text-[#5C70A4]" />
                              <span>
                                {m.language === "te" ? "వినండి (TE)" : "Listen (EN)"}
                              </span>
                            </button>
                          )}

                          <span className="text-[#44537A]">
                            {m.language === "te" ? "తెలుగు" : "English"}
                          </span>
                        </div>

                        {moduleAllowed && m.suggestedModule && (
                          <button
                            type="button"
                            onClick={() => onNavigate(m.suggestedModule!)}
                            className="inline-flex items-center gap-1 font-semibold text-[#5C70A4] hover:text-[#182342]"
                          >
                            <span>
                              {MODULE_LABELS[m.suggestedModule] ?? "Open Module"}
                            </span>
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {isThinking && (
              <div className="flex justify-start">
                <div className="rounded-2xl bg-white/90 border border-white px-3.5 py-2.5 text-xs text-[#44537A] flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#5C70A4]" />
                  <span>
                    {languagePref === "Telugu"
                      ? "MediAssist AI ఆలోచిస్తోంది..."
                      : "MediAssist AI is thinking..."}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Alerts for Missing Key / Voice Warnings / Errors */}
          {currentUser && !aiConfigured && (
            <div className="rounded-xl bg-[#FFCDCD]/70 border border-[#9E3545]/30 px-3 py-2 text-[11px] font-semibold text-[#9E3545]">
              Gemini AI requires <code className="font-mono-num">GEMINI_API_KEY</code> in Settings &gt; Secrets to answer live questions.
            </div>
          )}

          {voiceOutputNotice && (
            <div className="rounded-xl bg-[#FFCDCD]/65 border border-[#9E3545]/30 px-3 py-2 text-[11px] font-semibold text-[#9E3545]">
              {voiceOutputNotice}
            </div>
          )}

          {voiceInputError && (
            <div className="rounded-xl bg-[#FFCDCD]/65 border border-[#9E3545]/30 px-3 py-2 text-[11px] font-semibold text-[#9E3545]">
              {voiceInputError}
            </div>
          )}

          {assistantError && (
            <div className="rounded-xl bg-[#FFCDCD]/75 border border-[#9E3545]/35 px-3 py-2 text-[11px] font-semibold text-[#9E3545]">
              {assistantError}
            </div>
          )}

          {/* Suggested Bilingual Questions + Input Controls */}
          <div className="space-y-2.5 pt-1">
            <div className="space-y-1.5">
              {(languagePref === "Auto" || languagePref === "English") && (
                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTED_QUESTIONS_BILINGUAL.en.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={isThinking}
                      onClick={() => handleSend(q)}
                      className="rounded-xl bg-white/80 hover:bg-[#FFCDCD]/75 border border-white px-2.5 py-1 text-[11px] font-semibold text-[#182342] transition-colors disabled:opacity-50"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}

              {(languagePref === "Auto" || languagePref === "Telugu") && (
                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTED_QUESTIONS_BILINGUAL.te.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={isThinking}
                      onClick={() => handleSend(q)}
                      className="rounded-xl bg-[#EDF1FA] hover:bg-[#FFCDCD]/75 border border-white px-2.5 py-1 text-[11px] font-semibold text-[#182342] transition-colors disabled:opacity-50"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Privacy & Non-Diagnostic Educational Consent */}
            <label className="flex items-start gap-2 text-[11px] text-[#44537A] cursor-pointer">
              <input
                type="checkbox"
                checked={consentAccepted}
                onChange={(e) => {
                  setConsentAccepted(e.target.checked);
                  if (e.target.checked) setAssistantError(null);
                }}
                className="mt-0.5 rounded border-[#5C70A4]/40"
              />
              <span>
                I consent to share my question and de-identified clinical summary with Gemini AI for educational guidance only (never a medical diagnosis or prescription).
              </span>
            </label>

            {/* Listening Animation Banner */}
            {isListening && (
              <div className="flex items-center justify-between rounded-xl bg-[#FFCDCD]/75 border border-white px-3 py-2 text-xs font-semibold text-[#182342]">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#9E3545] opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#9E3545]" />
                  </span>
                  <span>
                    Listening ({micLang === "te-IN" ? "తెలుగు te-IN" : "English en-IN"}) — review and edit text before sending
                  </span>
                </div>
                <button
                  type="button"
                  onClick={stopVoiceRecording}
                  className="rounded-lg bg-[#5C70A4] text-white px-2.5 py-1 text-[11px] font-semibold"
                >
                  Stop
                </button>
              </div>
            )}

            {/* Chat Input with Mic Language Switcher + Microphone Button + Send Button */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend(input);
              }}
              className="flex flex-wrap sm:flex-nowrap items-center gap-2"
            >
              <div className="flex flex-1 min-w-[200px] items-center gap-1.5 rounded-xl bg-white/90 border border-white px-2.5 py-1.5 focus-within:ring-2 focus-within:ring-[#5C70A4]">
                <button
                  type="button"
                  onClick={() =>
                    setMicLang((prev) => (prev === "en-IN" ? "te-IN" : "en-IN"))
                  }
                  disabled={isListening}
                  title="Toggle Microphone Language (en-IN / te-IN)"
                  className="rounded-lg bg-[#EDF1FA] hover:bg-[#FFCDCD]/65 px-2 py-1 text-[11px] font-bold text-[#5C70A4] shrink-0 disabled:opacity-50"
                >
                  {micLang === "te-IN" ? "TE" : "EN"}
                </button>

                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={
                    languagePref === "Telugu"
                      ? "తెలుగులో లేదా Tanglishలో అడగండి..."
                      : "Ask in English, తెలుగు, or Tanglish..."
                  }
                  className="flex-1 min-w-0 bg-transparent py-1 text-sm text-[#182342] placeholder:text-[#44537A]/70 focus:outline-none"
                />

                {!isListening ? (
                  <button
                    type="button"
                    onClick={startVoiceRecording}
                    disabled={isThinking}
                    title={`Speak in ${micLang === "te-IN" ? "Telugu (te-IN)" : "Indian English (en-IN)"}`}
                    aria-label="Start voice input"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FFCDCD]/65 hover:bg-[#FFCDCD] text-[#182342] transition-colors disabled:opacity-50"
                  >
                    <Mic className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopVoiceRecording}
                    aria-label="Stop voice input"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#9E3545] text-white animate-pulse"
                  >
                    <Square className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={!input.trim() || isThinking}
                className="skyfall-btn-primary flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0 w-full sm:w-auto disabled:opacity-50"
              >
                {isThinking ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span>Send</span>
              </button>
            </form>
          </div>
        </section>

        {/* Right Panel: Patient Notifications OR Staff Activity Feed */}
        <section className="lg:col-span-5 skyfall-glass rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between border-b border-[#5C70A4]/15 pb-3">
            <h2 className="text-base font-bold text-[#182342]">
              {!currentUser
                ? "Hospital Overview & Access"
                : currentUser.role === "Patient"
                ? "My Care Alerts & Reminders"
                : "Recent Hospital Activity"}
            </h2>
            <span className="text-xs font-medium text-[#5C70A4]">
              {!currentUser
                ? "Preview Mode"
                : currentUser.role === "Patient"
                ? "Personal Feed"
                : "Server Audit Log"}
            </span>
          </div>

          <div className="mt-3 flex-1 divide-y divide-[#5C70A4]/12 overflow-y-auto max-h-72">
            {currentUser?.role === "Patient" ? (
              state.notifications.length > 0 ? (
                state.notifications.slice(0, 6).map((n) => (
                  <div key={n.id} className="py-2.5 flex items-start gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FFCDCD]/45 border border-white/80">
                      <CalendarCheck className="h-4 w-4 text-[#5C70A4]" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#182342] truncate">
                          {n.title}
                        </span>
                        <span className="font-mono-num text-[11px] text-[#44537A] shrink-0">
                          {n.timestamp}
                        </span>
                      </div>
                      <p className="text-xs text-[#44537A] mt-0.5 leading-snug">
                        {n.detail}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <p className="py-6 text-xs text-[#44537A] text-center">
                  No personal alerts right now.
                </p>
              )
            ) : (
              state.activities.slice(0, 6).map((act) => (
                <div key={act.id} className="py-2.5 flex items-start gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FFCDCD]/45 border border-white/80">
                    <ActivityIcon type={act.type} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#182342] truncate">
                        {act.title}
                      </span>
                      <span className="font-mono-num text-[11px] text-[#44537A] shrink-0">
                        {act.timestamp}
                      </span>
                    </div>
                    <p className="text-xs text-[#44537A] mt-0.5 leading-snug">
                      {act.description}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Role-Specific Middle Section */}
      {currentUser?.role !== "Pharmacist" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-6 skyfall-glass rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-base font-bold text-[#182342]">
                  {currentUser?.role === "Patient"
                    ? "My Visit & AI Report Activity"
                    : "Weekly Appointment & AI Activity"}
                </h2>
                <p className="text-xs text-[#44537A]">
                  Aggregated directly from persisted appointments and AI extractions
                </p>
              </div>
              {(!currentUser || isSectionAllowedForRole(currentUser.role, "bi")) && (
                <button
                  type="button"
                  onClick={() => onNavigate("bi")}
                  className="text-xs font-semibold text-[#5C70A4] hover:text-[#182342]"
                >
                  Open BI Analytics →
                </button>
              )}
            </div>
            <WeeklyPatientChart
              data={weeklyData}
              primaryLabel="Appointments"
              secondaryLabel="AI Analyses"
            />
          </section>

          <div className="lg:col-span-6 grid grid-cols-1 gap-5">
            {(!currentUser || isSectionAllowedForRole(currentUser.role, "billing")) && (
              <section className="skyfall-glass rounded-2xl p-5">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-base font-bold text-[#182342]">
                    {currentUser?.role === "Patient"
                      ? "My INR Billing Status"
                      : "INR Payment Status Overview"}
                  </h2>
                  <button
                    type="button"
                    onClick={() => onNavigate("billing")}
                    className="text-xs font-semibold text-[#5C70A4] hover:text-[#182342]"
                  >
                    Open Billing →
                  </button>
                </div>
                <SegmentedShareBar
                  segments={[
                    { label: "Paid", value: paidInvoicesCount, tone: "blue" },
                    {
                      label: "Pending",
                      value: pendingInvoicesCount,
                      tone: "pink",
                    },
                    { label: "Failed", value: failedInvoicesCount, tone: "navy" },
                  ]}
                />
              </section>
            )}

            <section className="skyfall-glass rounded-2xl p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold text-[#182342]">
                  Queue Status
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate("queue")}
                  className="text-xs font-semibold text-[#5C70A4] hover:text-[#182342]"
                >
                  Open Queue →
                </button>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl bg-[#FFCDCD]/40 border border-white/80 p-3">
                  <div className="font-mono-num text-xl font-bold text-[#182342]">
                    {waitingQueue.length}
                  </div>
                  <div className="text-xs font-medium text-[#44537A]">
                    Waiting
                  </div>
                </div>
                <div className="rounded-xl bg-[#5C70A4]/15 border border-white/80 p-3">
                  <div className="font-mono-num text-xl font-bold text-[#182342]">
                    {consultingQueue.length}
                  </div>
                  <div className="text-xs font-medium text-[#44537A]">
                    In Consultation
                  </div>
                </div>
                <div className="rounded-xl bg-white/75 border border-white/80 p-3">
                  <div className="font-mono-num text-xl font-bold text-[#182342]">
                    {completedQueue.length}
                  </div>
                  <div className="text-xs font-medium text-[#44537A]">
                    Completed
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      ) : (
        /* Pharmacist Middle Section: Billing Share + Pending Prescriptions */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-6 skyfall-glass rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#182342]">
                Pending Consultations & AI Prescriptions
              </h2>
              <button
                type="button"
                onClick={() => onNavigate("pharmacy")}
                className="text-xs font-semibold text-[#5C70A4] hover:text-[#182342]"
              >
                Open Pharmacy →
              </button>
            </div>
            <div className="space-y-2">
              {state.consultations.slice(0, 4).map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl bg-white/80 border border-white px-3.5 py-2.5 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-bold text-[#182342]">
                      {c.patientName} ({c.id})
                    </div>
                    <div className="text-[#44537A]">
                      {c.doctorName} · {c.prescription.length} medicine(s)
                    </div>
                  </div>
                  <span className="font-semibold text-[#5C70A4]">
                    {c.pharmacyStatus ?? "Pending Verification"}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="lg:col-span-6 skyfall-glass rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#182342]">
                INR Payment Status Overview
              </h2>
              <button
                type="button"
                onClick={() => onNavigate("billing")}
                className="text-xs font-semibold text-[#5C70A4] hover:text-[#182342]"
              >
                Open Billing →
              </button>
            </div>
            <SegmentedShareBar
              segments={[
                { label: "Paid", value: paidInvoicesCount, tone: "blue" },
                { label: "Pending", value: pendingInvoicesCount, tone: "pink" },
                { label: "Failed", value: failedInvoicesCount, tone: "navy" },
              ]}
            />
          </section>
        </div>
      )}

      {/* Bottom Table: Appointments (Patient/Doctor/Admin) OR Dispense Logs (Pharmacist) */}
      {currentUser?.role !== "Pharmacist" ? (
        <section className="skyfall-glass rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-[#182342]">
                {currentUser?.role === "Patient"
                  ? "My Appointments"
                  : "Recent Appointments"}
              </h2>
              <p className="text-xs text-[#44537A]">
                {currentUser
                  ? `Live server-persisted appointments scoped to your ${currentUser.role} permissions`
                  : "Sample schedule preview · Sign in via the top-right corner for live patient records"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate("ai-report")}
                className="skyfall-btn-blush flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                <FileSearch className="h-3.5 w-3.5" />
                <span>Report Explainer</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate("appointments")}
                className="skyfall-btn-primary flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                <CalendarDays className="h-3.5 w-3.5" />
                <span>Book Appointment</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#5C70A4]/15 text-[11px] font-semibold text-[#44537A]">
                  <th className="py-2.5 pr-4">Patient</th>
                  <th className="py-2.5 pr-4">Doctor</th>
                  <th className="py-2.5 pr-4">Department</th>
                  <th className="py-2.5 pr-4">Date & Slot</th>
                  <th className="py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#5C70A4]/10 text-xs sm:text-sm">
                {state.appointments.slice(0, 5).map((apt) => (
                  <tr key={apt.id} className="hover:bg-white/40 transition-colors">
                    <td className="py-3 pr-4 font-semibold text-[#182342]">
                      <div>{apt.patientName}</div>
                      <div className="font-mono-num text-[11px] font-normal text-[#44537A]">
                        {apt.patientId}
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-[#182342]">{apt.doctorName}</td>
                    <td className="py-3 pr-4 text-[#44537A]">{apt.department}</td>
                    <td className="py-3 pr-4 font-mono-num text-xs text-[#182342]">
                      {formatDateDDMMYYYY(apt.date)} · {apt.timeSlot} IST
                    </td>
                    <td className="py-3 text-right font-semibold text-xs text-[#5C70A4]">
                      {apt.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="skyfall-glass rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-[#182342]">
                Pharmacy Stock Alerts & Recent Dispensing
              </h2>
              <p className="text-xs text-[#44537A]">
                Monitor reorder thresholds and 90-day expiry warnings
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("ai-prescription")}
              className="skyfall-btn-primary flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
            >
              <BrainCircuit className="h-3.5 w-3.5" />
              <span>AI Prescription Reader</span>
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#5C70A4]/15 text-[11px] font-semibold text-[#44537A]">
                  <th className="py-2 pr-4">Medicine</th>
                  <th className="py-2 pr-4">Batch & Expiry</th>
                  <th className="py-2 pr-4 text-right">Stock</th>
                  <th className="py-2 text-right">Unit Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#5C70A4]/10 text-xs">
                {state.pharmacy.slice(0, 6).map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 pr-4 font-bold text-[#182342]">
                      {item.name}
                    </td>
                    <td className="py-2.5 pr-4 font-mono-num text-[#44537A]">
                      {item.batchNumber} · {formatDateDDMMYYYY(item.expiryDate)} (
                      {getExpiryStatus(item.expiryDate)})
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono-num font-bold text-[#182342]">
                      {item.quantity}
                    </td>
                    <td className="py-2.5 text-right font-mono-num font-semibold text-[#5C70A4]">
                      {formatINR(item.unitPrice)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
