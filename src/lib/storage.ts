import { createInitialDemoState } from "@/lib/demo-data";
import type { MediAssistState } from "@/types/index";

const STORAGE_KEY = "mediassist_ai_demo_state_v2_in";

function sanitizeState(
  parsed: Partial<MediAssistState> | null | undefined
): MediAssistState {
  const fallback = createInitialDemoState();
  if (!parsed || typeof parsed !== "object") {
    return fallback;
  }

  return {
    patients: Array.isArray(parsed.patients)
      ? parsed.patients
      : fallback.patients,
    doctors: Array.isArray(parsed.doctors) ? parsed.doctors : fallback.doctors,
    appointments: Array.isArray(parsed.appointments)
      ? parsed.appointments
      : fallback.appointments,
    queue: Array.isArray(parsed.queue) ? parsed.queue : fallback.queue,
    consultations: Array.isArray(parsed.consultations)
      ? parsed.consultations
      : fallback.consultations,
    prescriptionDemos: Array.isArray(parsed.prescriptionDemos)
      ? parsed.prescriptionDemos
      : fallback.prescriptionDemos,
    reportDemos: Array.isArray(parsed.reportDemos)
      ? parsed.reportDemos
      : fallback.reportDemos,
    labTests: Array.isArray(parsed.labTests)
      ? parsed.labTests
      : fallback.labTests,
    pharmacy: Array.isArray(parsed.pharmacy)
      ? parsed.pharmacy
      : fallback.pharmacy,
    dispenseLogs: Array.isArray(parsed.dispenseLogs)
      ? parsed.dispenseLogs
      : fallback.dispenseLogs,
    billing: Array.isArray(parsed.billing)
      ? parsed.billing.map((inv) => ({
          ...inv,
          paymentMethod: inv.paymentMethod ?? "UPI",
          paymentStatus:
            inv.paymentStatus === "Paid" ||
            inv.paymentStatus === "Pending" ||
            inv.paymentStatus === "Failed"
              ? inv.paymentStatus
              : "Pending",
        }))
      : fallback.billing,
    followUps: Array.isArray(parsed.followUps)
      ? parsed.followUps
      : fallback.followUps,
    activities: Array.isArray(parsed.activities)
      ? parsed.activities
      : fallback.activities,
    notifications: Array.isArray(parsed.notifications)
      ? parsed.notifications
      : fallback.notifications,
  };
}

export function readStorageState(): MediAssistState {
  const fallback = createInitialDemoState();
  if (typeof window === "undefined") {
    return fallback;
  }
  try {
    const storage = window.localStorage;
    if (!storage) return fallback;
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) {
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify(fallback));
      } catch {
        // Ignore storage write restriction in sandboxed iframe
      }
      return fallback;
    }
    const parsed = JSON.parse(raw) as Partial<MediAssistState> | null;
    return sanitizeState(parsed);
  } catch {
    return fallback;
  }
}

export function saveStorageState(state: MediAssistState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or iframe restrictions cleanly in demo mode
  }
}

export function addRecord<T>(
  list: T[],
  record: NoInfer<T>,
  prepend = true
): T[] {
  return prepend ? [record, ...list] : [...list, record];
}

export function updateRecord<T extends { id: string }>(
  list: T[],
  id: string,
  updater: (item: T) => T
): T[] {
  return list.map((item) => (item.id === id ? updater(item) : item));
}

export function deleteRecord<T extends { id: string }>(
  list: T[],
  id: string
): T[] {
  return list.filter((item) => item.id !== id);
}

export function resetDemoData(): MediAssistState {
  const fresh = createInitialDemoState();
  saveStorageState(fresh);
  return fresh;
}
