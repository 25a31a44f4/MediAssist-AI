import fs from "fs/promises";
import path from "path";
import { createInitialDemoState } from "@/lib/demo-data";
import type { UserCredentialRecord } from "@/server/auth";
import type { MediAssistState, StaffProfile } from "@/types/index";

export interface ServerStoreData {
  workspace: MediAssistState;
  users: UserCredentialRecord[];
  adminClaimed: boolean;
}

const DATA_DIR = path.resolve(process.cwd(), ".data");
const STORE_PATH = path.resolve(DATA_DIR, "mediassist-store.json");

const g = globalThis as {
  __mediassistStorePromise?: Promise<void>;
  __mediassistStoreCache?: ServerStoreData;
};

function sanitizeWorkspace(raw: Partial<MediAssistState> | undefined): MediAssistState {
  const fallback = createInitialDemoState();
  if (!raw || typeof raw !== "object") return fallback;
  return {
    patients: Array.isArray(raw.patients) ? raw.patients : fallback.patients,
    doctors: Array.isArray(raw.doctors) ? raw.doctors : fallback.doctors,
    appointments: Array.isArray(raw.appointments)
      ? raw.appointments
      : fallback.appointments,
    queue: Array.isArray(raw.queue) ? raw.queue : fallback.queue,
    consultations: Array.isArray(raw.consultations)
      ? raw.consultations
      : fallback.consultations,
    prescriptionDemos: Array.isArray(raw.prescriptionDemos)
      ? raw.prescriptionDemos
      : fallback.prescriptionDemos,
    reportDemos: Array.isArray(raw.reportDemos)
      ? raw.reportDemos
      : fallback.reportDemos,
    labTests: Array.isArray(raw.labTests) ? raw.labTests : fallback.labTests,
    pharmacy: Array.isArray(raw.pharmacy) ? raw.pharmacy : fallback.pharmacy,
    dispenseLogs: Array.isArray(raw.dispenseLogs)
      ? raw.dispenseLogs
      : fallback.dispenseLogs,
    billing: Array.isArray(raw.billing) ? raw.billing : fallback.billing,
    followUps: Array.isArray(raw.followUps)
      ? raw.followUps
      : fallback.followUps,
    activities: Array.isArray(raw.activities)
      ? raw.activities
      : fallback.activities,
    notifications: Array.isArray(raw.notifications)
      ? raw.notifications
      : fallback.notifications,
  };
}

async function loadStoreFromDisk(): Promise<ServerStoreData> {
  if (g.__mediassistStoreCache) {
    return g.__mediassistStoreCache;
  }

  try {
    const content = await fs.readFile(STORE_PATH, "utf8");
    const parsed = JSON.parse(content) as Partial<ServerStoreData>;
    const store: ServerStoreData = {
      workspace: sanitizeWorkspace(parsed.workspace),
      users: Array.isArray(parsed.users) ? parsed.users : [],
      adminClaimed: Boolean(parsed.adminClaimed),
    };
    g.__mediassistStoreCache = store;
    return store;
  } catch {
    const initial: ServerStoreData = {
      workspace: createInitialDemoState(),
      users: [],
      adminClaimed: false,
    };
    await saveStoreToDisk(initial);
    return initial;
  }
}

async function saveStoreToDisk(store: ServerStoreData): Promise<void> {
  g.__mediassistStoreCache = store;
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmpPath = `${STORE_PATH}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(store, null, 2), "utf8");
  await fs.rename(tmpPath, STORE_PATH);
}

export async function readServerStore(): Promise<ServerStoreData> {
  const prev = g.__mediassistStorePromise ?? Promise.resolve();
  let result!: ServerStoreData;
  g.__mediassistStorePromise = prev.then(async () => {
    result = await loadStoreFromDisk();
  });
  await g.__mediassistStorePromise;
  return result;
}

export async function mutateServerStore<T>(
  mutator: (store: ServerStoreData) => Promise<T> | T
): Promise<T> {
  const prev = g.__mediassistStorePromise ?? Promise.resolve();
  let result!: T;
  let thrown: unknown = null;

  g.__mediassistStorePromise = prev.then(async () => {
    try {
      const store = await loadStoreFromDisk();
      result = await mutator(store);
      await saveStoreToDisk(store);
    } catch (err) {
      thrown = err;
    }
  });

  await g.__mediassistStorePromise;
  if (thrown) throw thrown;
  return result;
}

export function sanitizeUserForClient(u: UserCredentialRecord): StaffProfile {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    role: u.role,
    department: u.department,
    title: u.title,
    patientId: u.patientId,
    doctorId: u.doctorId,
  };
}

export function scopeWorkspaceForUser(
  state: MediAssistState,
  user: StaffProfile
): {
  workspace: MediAssistState;
  occupiedSlots: Record<string, string[]>;
} {
  // Always compute occupied slots without exposing other patients' PII
  const occupiedSlots: Record<string, string[]> = {};
  for (const apt of state.appointments) {
    if (apt.status === "Cancelled") continue;
    const key = `${apt.doctorId}__${apt.date}`;
    if (!occupiedSlots[key]) occupiedSlots[key] = [];
    if (!occupiedSlots[key].includes(apt.timeSlot)) {
      occupiedSlots[key].push(apt.timeSlot);
    }
  }

  if (user.role === "Patient") {
    const pid = user.patientId ?? "";
    const myQueue = state.queue.filter((q) => q.patientId === pid);
    // For queue visibility, let patient see their own tokens plus anonymized "Now Serving" token numbers per doctor
    const servingAnonymous = state.queue
      .filter((q) => q.status === "In Consultation" && q.patientId !== pid)
      .map((q) => ({
        ...q,
        patientId: "PROTECTED",
        patientName: "Another Patient (Serving)",
      }));

    return {
      occupiedSlots,
      workspace: {
        patients: state.patients.filter((p) => p.id === pid),
        doctors: state.doctors,
        appointments: state.appointments.filter((a) => a.patientId === pid),
        queue: [...myQueue, ...servingAnonymous],
        consultations: state.consultations.filter((c) => c.patientId === pid),
        prescriptionDemos: state.prescriptionDemos.filter(
          (p) => p.patientId === pid || !p.patientId
        ),
        reportDemos: state.reportDemos.filter(
          (r) => r.patientId === pid || !r.patientId
        ),
        labTests: state.labTests.filter((l) => l.patientId === pid),
        pharmacy: [],
        dispenseLogs: state.dispenseLogs.filter((d) => d.patientId === pid),
        billing: state.billing.filter((b) => b.patientId === pid),
        followUps: state.followUps.filter((f) => f.patientId === pid),
        activities: state.activities.filter((act) =>
          act.description.includes(pid) ||
          (user.name ? act.description.includes(user.name) : false)
        ),
        notifications: state.notifications.filter(
          (n) => !n.patientId || n.patientId === pid
        ),
      },
    };
  }

  if (user.role === "Pharmacist") {
    return {
      occupiedSlots,
      workspace: {
        ...state,
        // Pharmacists see patient ID/name/allergies/conditions for safe dispensing, and clinical prescriptions
        consultations: state.consultations.map((c) => ({
          ...c,
          examinationNotes: "Restricted to attending physician",
          symptoms: "Restricted to attending physician",
        })),
      },
    };
  }

  return {
    occupiedSlots,
    workspace: state,
  };
}
