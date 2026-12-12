"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Database,
  HeartPulse,
  KeyRound,
  Lock,
  LogOut,
  RefreshCcw,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { apiRequest, type WorkspacePayload } from "@/lib/api-client";
import { DEMO_STAFF_PROFILES } from "@/lib/demo-data";
import { getRoleCharacterAvatar } from "@/lib/role-avatars";
import {
  COUNTRY_CODES,
  INDIAN_STATES,
  validatePhoneNumber,
  validatePinCode,
} from "@/lib/utils";
import type { MediAssistState, StaffProfile, UserRole } from "@/types/index";

const ROLE_PERMISSIONS: Record<UserRole, string[]> = {
  Admin: [
    "Full access to all seven clinical & operational modules",
    "Hospital Business Intelligence & executive INR financial oversight",
    "Staff & patient account provisioning and workspace data reset",
  ],
  Doctor: [
    "Patient medical history, lab report review, clinical consultations & digital prescriptions",
    "Smart queue token progression, availability management & follow-up scheduling",
    "Gemini AI Prescription Reader & Medical Report Explainer (English & Telugu)",
  ],
  Pharmacist: [
    "AI Prescription Reader verification & unclear handwriting sign-off",
    "Pharmacy inventory management, expiry alerts & verified dispensing",
    "Consolidated INR billing synchronization & payment tracking",
  ],
  Patient: [
    "View own patient profile, digital medical history & lab reports",
    "Book/reschedule/cancel appointments, view live queue token & pay INR bills (Demo)",
    "Upload prescriptions & medical reports for plain English & Telugu AI explanations",
  ],
};

export function SettingsView({
  token,
  currentUser,
  state,
  aiConfigured,
  onWorkspaceSync,
}: {
  token: string;
  currentUser: StaffProfile;
  state: MediAssistState;
  aiConfigured: boolean;
  onWorkspaceSync: (payload: WorkspacePayload) => void;
}) {
  const [accounts, setAccounts] = useState<StaffProfile[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<UserRole>("Doctor");
  const [countryCode, setCountryCode] = useState("+91");
  const [phoneDigits, setPhoneDigits] = useState("");
  const [department, setDepartment] = useState("Cardiology");
  const [password, setPassword] = useState("");
  const [patientId, setPatientId] = useState(state.patients[0]?.id ?? "");
  const [doctorId, setDoctorId] = useState(state.doctors[0]?.id ?? "");

  const [confirmedReset, setConfirmedReset] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<{ users: StaffProfile[] }>("/api/auth/staff", { token })
      .then((res) => {
        if (active) setAccounts(res.users);
      })
      .catch(() => {
        // Ignore if session refreshed
      })
      .finally(() => {
        if (active) setLoadingAccounts(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setToast(null);
    const phoneCheck = validatePhoneNumber(countryCode, phoneDigits);
    if (!phoneCheck.valid) {
      setToast({
        type: "error",
        text: phoneCheck.error ?? "Invalid mobile number.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ user: StaffProfile }>("/api/auth/staff", {
        method: "POST",
        token,
        body: {
          name,
          email,
          role,
          countryCode,
          phoneDigits: phoneCheck.cleaned,
          department,
          password,
          patientId: role === "Patient" ? patientId : undefined,
          doctorId: role === "Doctor" ? doctorId : undefined,
        },
      });
      setAccounts((prev) => {
        const filtered = prev.filter((u) => u.email !== res.user.email);
        return [...filtered, res.user];
      });
      setName("");
      setEmail("");
      setPhoneDigits("");
      setPassword("");
      setToast({
        type: "success",
        text: `Saved ${res.user.role} account for ${res.user.email}.`,
      });
    } catch (err) {
      setToast({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save account.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async () => {
    setToast(null);
    try {
      const res = await apiRequest<WorkspacePayload>("/api/workspace", {
        method: "POST",
        token,
        body: { action: "reset_workspace" },
      });
      onWorkspaceSync(res);
      setConfirmedReset(false);
      setToast({
        type: "success",
        text: "Server workspace dataset restored to initial seeded clinical records.",
      });
    } catch (err) {
      setToast({
        type: "error",
        text:
          err instanceof Error ? err.message : "Unable to reset workspace data.",
      });
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {toast && (
        <div
          className={`flex items-center justify-between rounded-xl px-4 py-2.5 text-xs font-semibold border ${
            toast.type === "success"
              ? "bg-white/85 border-[#5C70A4]/25 text-[#182342]"
              : "bg-[#FFCDCD]/75 border-[#9E3545]/35 text-[#9E3545]"
          }`}
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#5C70A4]" />
            {toast.text}
          </span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-[#44537A] hover:text-[#182342]"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Provision Staff & Patient Accounts */}
      <section className="skyfall-glass rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="skyfall-icon-chip flex h-10 w-10 items-center justify-center rounded-xl">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#182342]">
              Role Access & Account Provisioning
            </h2>
            <p className="text-xs text-[#44537A]">
              Create or reset credentials for Patient, Doctor, Pharmacist, and Admin users (scrypt hashed)
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSaveAccount}
          className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-2xl bg-white/75 border border-white p-4"
        >
          <div>
            <label className="block text-[11px] font-semibold text-[#182342] mb-1">
              Full Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Dr. Kavya Rao"
              className="w-full rounded-xl border border-[#5C70A4]/25 bg-white px-3 py-2 text-xs text-[#182342]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#182342] mb-1">
              Email *
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="kavya.rao@mediassist.in"
              className="w-full rounded-xl border border-[#5C70A4]/25 bg-white px-3 py-2 text-xs text-[#182342]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#182342] mb-1">
              Role *
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="w-full rounded-xl border border-[#5C70A4]/25 bg-white px-3 py-2 text-xs text-[#182342]"
            >
              <option value="Doctor">Doctor</option>
              <option value="Pharmacist">Pharmacist</option>
              <option value="Patient">Patient</option>
              <option value="Admin">Admin</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#182342] mb-1">
              Indian Mobile *
            </label>
            <div className="flex gap-1.5">
              <select
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
                className="w-24 rounded-xl border border-[#5C70A4]/25 bg-white px-2 py-2 text-xs text-[#182342]"
              >
                {COUNTRY_CODES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
              <input
                type="tel"
                required
                value={phoneDigits}
                onChange={(e) => setPhoneDigits(e.target.value)}
                placeholder="9876543210"
                className="font-mono-num flex-1 rounded-xl border border-[#5C70A4]/25 bg-white px-3 py-2 text-xs text-[#182342]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#182342] mb-1">
              Department / Link
            </label>
            {role === "Patient" ? (
              <select
                value={patientId}
                onChange={(e) => setPatientId(e.target.value)}
                className="w-full rounded-xl border border-[#5C70A4]/25 bg-white px-3 py-2 text-xs text-[#182342]"
              >
                {state.patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    Link {p.fullName} ({p.id})
                  </option>
                ))}
              </select>
            ) : role === "Doctor" ? (
              <select
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                className="w-full rounded-xl border border-[#5C70A4]/25 bg-white px-3 py-2 text-xs text-[#182342]"
              >
                {state.doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.department})
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full rounded-xl border border-[#5C70A4]/25 bg-white px-3 py-2 text-xs text-[#182342]"
              />
            )}
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#182342] mb-1">
              Password (8+ chars) *
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min 8 characters"
              className="w-full rounded-xl border border-[#5C70A4]/25 bg-white px-3 py-2 text-xs text-[#182342]"
            />
          </div>

          <div className="md:col-span-3 flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="skyfall-btn-primary rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50"
            >
              {submitting ? "Saving Account..." : "Save User Account"}
            </button>
          </div>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#5C70A4]/15 text-[11px] font-semibold text-[#44537A]">
                <th className="py-2 pr-3">Name & Role</th>
                <th className="py-2 pr-3">Email</th>
                <th className="py-2 pr-3">Department</th>
                <th className="py-2 text-right">Linked Record</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#5C70A4]/10 text-xs">
              {loadingAccounts ? (
                <tr>
                  <td colSpan={4} className="py-4 text-[#44537A]">
                    Loading registered accounts...
                  </td>
                </tr>
              ) : (
                accounts.map((acc) => (
                  <tr key={acc.id}>
                    <td className="py-2 pr-3 font-bold text-[#182342]">
                      {acc.name}{" "}
                      <span className="font-semibold text-[#5C70A4]">
                        ({acc.role})
                      </span>
                    </td>
                    <td className="py-2 pr-3 font-mono-num text-[#44537A]">
                      {acc.email}
                    </td>
                    <td className="py-2 pr-3 text-[#44537A]">{acc.department}</td>
                    <td className="py-2 text-right font-mono-num text-[#5C70A4]">
                      {acc.patientId ?? acc.doctorId ?? acc.id}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Integration Status & Workspace Reset */}
      <section className="skyfall-glass-secondary rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="skyfall-icon-chip flex h-10 w-10 items-center justify-center rounded-xl">
            <Database className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#182342]">
              Server Persistence & Integration Status
            </h2>
            <p className="text-xs text-[#44537A]">
              Signed in as {currentUser.name} ({currentUser.role}). Data persists on the server in JSON storage.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl bg-white/80 border border-white p-3">
            <div className="font-bold text-[#182342]">Gemini AI (Module 05)</div>
            <p
              className={`mt-0.5 font-semibold ${
                aiConfigured ? "text-[#5C70A4]" : "text-[#9E3545]"
              }`}
            >
              {aiConfigured
                ? "Connected (GEMINI_API_KEY active)"
                : "Not configured — set GEMINI_API_KEY in Secrets"}
            </p>
          </div>
          <div className="rounded-xl bg-white/80 border border-white p-3">
            <div className="font-bold text-[#182342]">
              Razorpay / Live UPI Gateway
            </div>
            <p className="mt-0.5 text-[#44537A]">
              DEMO MODE only — live payment API keys & webhooks not configured.
            </p>
          </div>
          <div className="rounded-xl bg-white/80 border border-white p-3">
            <div className="font-bold text-[#182342]">
              SMS / WhatsApp Reminders
            </div>
            <p className="mt-0.5 text-[#44537A]">
              In-app notification logs active — external SMS/WhatsApp provider not configured.
            </p>
          </div>
        </div>

        {!confirmedReset ? (
          <button
            type="button"
            onClick={() => setConfirmedReset(true)}
            className="skyfall-btn-blush inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold"
          >
            <RefreshCcw className="h-4 w-4" />
            <span>Reset Server Clinical Data</span>
          </button>
        ) : (
          <div className="rounded-xl bg-white/90 border border-[#9E3545]/30 p-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-semibold text-[#182342]">
              Restore all seven clinical modules to initial seeded records? (User login accounts are preserved.)
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmedReset(false)}
                className="rounded-xl px-3.5 py-2 text-xs font-semibold text-[#44537A] hover:bg-[#EDF1FA]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="skyfall-btn-primary rounded-xl px-4 py-2 text-xs font-semibold"
              >
                Confirm Reset
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

export function ProfileView({
  user,
  onLogout,
}: {
  user: StaffProfile;
  onLogout: () => void;
}) {
  const character = getRoleCharacterAvatar(user.role);

  return (
    <div className="space-y-6 max-w-4xl">
      <section className="skyfall-glass rounded-2xl p-6 flex flex-col sm:flex-row items-center sm:items-stretch gap-6">
        <div className="w-48 sm:w-52 aspect-[3/4] shrink-0 overflow-hidden rounded-2xl border-2 border-[#FFCDCD] bg-gradient-to-b from-[#FFF2F2] to-[#EEF2FB] shadow-md">
          <img
            src={character.src}
            alt={character.alt}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-top"
          />
        </div>
        <div className="flex-1 flex flex-col justify-center space-y-2 text-center sm:text-left">
          <div className="text-xs font-bold text-[#5C70A4]">
            {user.role} · {character.characterRoleLabel} · {user.id}
          </div>
          <h2 className="text-2xl font-bold text-[#182342]">{user.name}</h2>
          <p className="text-sm text-[#44537A]">
            {user.title} — {user.department}
          </p>
          <p className="font-mono-num text-xs text-[#5C70A4]">
            {user.email} · {user.phone}
          </p>
        </div>
      </section>

      <section className="skyfall-glass-secondary rounded-2xl p-6 space-y-4">
        <h3 className="text-base font-bold text-[#182342]">
          Role Capabilities ({user.role})
        </h3>
        <ul className="space-y-2">
          {ROLE_PERMISSIONS[user.role].map((item) => (
            <li
              key={item}
              className="flex items-start gap-2.5 text-xs text-[#182342] bg-white/80 rounded-xl px-3.5 py-2.5 border border-white"
            >
              <UserCheck className="h-4 w-4 text-[#5C70A4] shrink-0 mt-0.5" />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-[#44537A]">
            To switch roles, sign out and authenticate with that role&apos;s credentials.
          </span>
          <button
            type="button"
            onClick={onLogout}
            className="skyfall-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out / Switch Account</span>
          </button>
        </div>
      </section>
    </div>
  );
}

export function AuthWorkspaceScreen({
  adminConfigured,
  envPasscodeConfigured,
  onAuthenticated,
  isModal = false,
  onClose,
}: {
  adminConfigured: boolean;
  envPasscodeConfigured: boolean;
  onAuthenticated: (token: string, user: StaffProfile) => void;
  isModal?: boolean;
  onClose?: () => void;
}) {
  const [mode, setMode] = useState<"setup" | "signin" | "register">(
    adminConfigured ? "signin" : "setup"
  );
  const effectiveMode =
    adminConfigured && mode === "setup" ? "signin" : mode;

  useEffect(() => {
    if (!isModal || !onClose) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isModal, onClose]);

  // First-run setup state
  const [setupName, setSetupName] = useState(DEMO_STAFF_PROFILES.Admin.name);
  const [setupEmail, setSetupEmail] = useState(DEMO_STAFF_PROFILES.Admin.email);
  const [setupPassword, setSetupPassword] = useState("");
  const [initDemoRoles, setInitDemoRoles] = useState(true);

  // Sign-in state
  const [loginRole, setLoginRole] = useState<UserRole>("Admin");
  const [identifier, setIdentifier] = useState(DEMO_STAFF_PROFILES.Admin.email);
  const [loginPassword, setLoginPassword] = useState("");

  // Patient self-registration state
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regDob, setRegDob] = useState("1994-06-15");
  const [regGender, setRegGender] = useState<"Female" | "Male" | "Other">(
    "Female"
  );
  const [regCountryCode, setRegCountryCode] = useState("+91");
  const [regPhoneDigits, setRegPhoneDigits] = useState("");
  const [regHouseNo, setRegHouseNo] = useState("");
  const [regArea, setRegArea] = useState("");
  const [regCity, setRegCity] = useState("Hyderabad");
  const [regState, setRegState] = useState("Telangana");
  const [regPin, setRegPin] = useState("");
  const [regBlood, setRegBlood] = useState("O+");
  const [regEmergency, setRegEmergency] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRolePreset = (role: UserRole) => {
    setLoginRole(role);
    setIdentifier(DEMO_STAFF_PROFILES[role].email);
    setError(null);
  };

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (setupPassword.length < 8) {
      setError("Admin setup password must be at least 8 characters.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: StaffProfile }>(
        "/api/auth/setup",
        {
          method: "POST",
          body: {
            adminName: setupName,
            adminEmail: setupEmail,
            adminPassword: setupPassword,
            initializeDemoRoles: initDemoRoles,
          },
        }
      );
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Setup failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: StaffProfile }>(
        "/api/auth/login",
        {
          method: "POST",
          body: {
            role: loginRole,
            identifier,
            password: loginPassword,
          },
        }
      );
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const phoneCheck = validatePhoneNumber(regCountryCode, regPhoneDigits);
    if (!phoneCheck.valid) {
      setError(phoneCheck.error ?? "Invalid mobile number.");
      return;
    }
    if (!validatePinCode(regPin)) {
      setError("Enter a valid 6-digit Indian PIN code.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: StaffProfile }>(
        "/api/auth/register",
        {
          method: "POST",
          body: {
            fullName: regName,
            email: regEmail,
            password: regPassword,
            dob: regDob,
            gender: regGender,
            countryCode: regCountryCode,
            phoneDigits: phoneCheck.cleaned,
            houseNo: regHouseNo,
            area: regArea,
            city: regCity,
            state: regState,
            pinCode: regPin,
            bloodGroup: regBlood,
            emergencyContact: regEmergency,
          },
        }
      );
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Patient registration failed."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const card = (
    <div
      role={isModal ? "dialog" : undefined}
      aria-modal={isModal ? true : undefined}
      aria-label={isModal ? "MEDIASSIST AI Sign In and Sign Up" : undefined}
      onClick={(e) => {
        if (isModal) e.stopPropagation();
      }}
      className={`w-full max-w-2xl skyfall-glass rounded-3xl p-6 sm:p-8 space-y-5 ${
        isModal ? "max-h-[92vh] overflow-y-auto shadow-2xl" : ""
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFCDCD] text-[#182342] shadow-sm">
            <HeartPulse className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#182342]">MEDIASSIST AI</h1>
            <p className="text-xs font-medium text-[#5C70A4]">
              All-in-One Healthcare Platform · Role-Protected Workspace
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {!adminConfigured && (
            <button
              type="button"
              onClick={() => {
                setMode("setup");
                setError(null);
              }}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold flex items-center gap-1 ${
                effectiveMode === "setup"
                  ? "bg-[#5C70A4] text-white"
                  : "bg-white/80 text-[#182342]"
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>First-Run Setup</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setMode("signin");
              setError(null);
            }}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold flex items-center gap-1 ${
              effectiveMode === "signin"
                ? "bg-[#5C70A4] text-white"
                : "bg-white/80 text-[#182342]"
            }`}
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Sign In</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError(null);
            }}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold flex items-center gap-1 ${
              effectiveMode === "register"
                ? "bg-[#5C70A4] text-white"
                : "bg-white/80 text-[#182342]"
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Patient Sign Up</span>
          </button>
          {isModal && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sign in modal"
              className="ml-1 flex h-8 w-8 items-center justify-center rounded-xl bg-white/80 text-[#182342] hover:bg-[#FFCDCD]/70 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

        {error && (
          <div className="rounded-xl bg-[#FFCDCD]/80 border border-[#9E3545]/35 px-3.5 py-2.5 text-xs font-semibold text-[#9E3545]">
            {error}
          </div>
        )}

        {effectiveMode === "setup" && !adminConfigured && (
          <form onSubmit={handleSetupSubmit} className="space-y-4">
            <div className="rounded-2xl bg-[#EDF1FA] border border-white p-4 text-xs text-[#182342] space-y-1">
              <div className="font-bold flex items-center gap-1.5 text-[#5C70A4]">
                <ShieldCheck className="h-4 w-4" />
                <span>Initial Workspace Administrator Setup</span>
              </div>
              <p className="text-[#44537A]">
                Claim the Hospital Admin account with your own strong password
                (8+ characters). This one-time setup locks automatically once
                completed.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#182342] mb-1">
                  Admin Full Name
                </label>
                <input
                  type="text"
                  required
                  value={setupName}
                  onChange={(e) => setSetupName(e.target.value)}
                  className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#182342] mb-1">
                  Admin Email
                </label>
                <input
                  type="email"
                  required
                  value={setupEmail}
                  onChange={(e) => setSetupEmail(e.target.value)}
                  className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#182342] mb-1">
                Choose Setup Password (min 8 characters) *
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={setupPassword}
                onChange={(e) => setSetupPassword(e.target.value)}
                placeholder="Enter a strong password..."
                className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-sm text-[#182342]"
              />
            </div>

            <label className="flex items-start gap-2 text-xs text-[#182342] cursor-pointer">
              <input
                type="checkbox"
                checked={initDemoRoles}
                onChange={(e) => setInitDemoRoles(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Also initialize seeded Doctor, Pharmacist, and Patient accounts (
                <span className="font-mono-num">
                  {DEMO_STAFF_PROFILES.Doctor.email},{" "}
                  {DEMO_STAFF_PROFILES.Pharmacist.email},{" "}
                  {DEMO_STAFF_PROFILES.Patient.email}
                </span>
                ) with this same setup password so you can test all 4 roles
                immediately.
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="skyfall-btn-primary w-full rounded-xl py-2.5 text-sm font-semibold disabled:opacity-50"
            >
              {submitting
                ? "Initializing Secure Workspace..."
                : "Initialize Admin & Enter Platform"}
            </button>
          </form>
        )}

        {effectiveMode === "signin" && (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#182342] mb-1.5">
                Select Account Role
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(["Patient", "Doctor", "Pharmacist", "Admin"] as UserRole[]).map(
                  (r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => handleRolePreset(r)}
                      className={`rounded-xl px-3 py-2 text-xs font-semibold border transition-colors ${
                        loginRole === r
                          ? "bg-[#5C70A4] text-white border-[#5C70A4]"
                          : "bg-white/80 text-[#182342] border-white hover:bg-[#FFCDCD]/55"
                      }`}
                    >
                      {r}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#182342] mb-1">
                  Email or User / Patient ID
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#182342] mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder={
                    envPasscodeConfigured && loginRole === "Admin"
                      ? "Enter configured ADMIN_PASSCODE"
                      : "Enter your account password"
                  }
                  className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
                />
              </div>
            </div>

            {!adminConfigured && (
              <p className="text-[11px] font-semibold text-[#9E3545]">
                No admin password has been set yet. Switch to &ldquo;First-Run
                Setup&rdquo; above to claim the workspace or register as a new
                Patient.
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="skyfall-btn-primary w-full rounded-xl py-2.5 text-sm font-semibold disabled:opacity-50"
            >
              {submitting ? "Signing In..." : `Sign In as ${loginRole}`}
            </button>
          </form>
        )}

        {effectiveMode === "register" && (
          <form onSubmit={handleRegisterSubmit} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#182342] mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Rohan Verma"
                  className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#182342] mb-1">
                  Email *
                </label>
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="rohan@example.in"
                  className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#182342] mb-1">
                  Password (8+ chars) *
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#182342] mb-1">
                  Date of Birth *
                </label>
                <input
                  type="date"
                  required
                  value={regDob}
                  onChange={(e) => setRegDob(e.target.value)}
                  className="font-mono-num w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#182342] mb-1">
                  Gender
                </label>
                <select
                  value={regGender}
                  onChange={(e) =>
                    setRegGender(
                      e.target.value as "Female" | "Male" | "Other"
                    )
                  }
                  className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
                >
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#182342] mb-1">
                  Blood Group
                </label>
                <select
                  value={regBlood}
                  onChange={(e) => setRegBlood(e.target.value)}
                  className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
                >
                  {["O+", "A+", "B+", "AB+", "O-", "A-", "B-", "AB-"].map(
                    (bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#182342] mb-1">
                  Mobile Number *
                </label>
                <div className="flex gap-1">
                  <select
                    value={regCountryCode}
                    onChange={(e) => setRegCountryCode(e.target.value)}
                    className="w-20 rounded-xl border border-[#5C70A4]/25 bg-white/90 px-1.5 py-2 text-xs text-[#182342]"
                  >
                    {COUNTRY_CODES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                  <input
                    type="tel"
                    required
                    value={regPhoneDigits}
                    onChange={(e) => setRegPhoneDigits(e.target.value)}
                    placeholder="9876543210"
                    className="font-mono-num flex-1 rounded-xl border border-[#5C70A4]/25 bg-white/90 px-2.5 py-2 text-xs text-[#182342]"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={regHouseNo}
                onChange={(e) => setRegHouseNo(e.target.value)}
                placeholder="House / Flat No. *"
                className="rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
              />
              <input
                type="text"
                required
                value={regArea}
                onChange={(e) => setRegArea(e.target.value)}
                placeholder="Street / Locality / Area *"
                className="rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
              />
              <input
                type="text"
                required
                value={regCity}
                onChange={(e) => setRegCity(e.target.value)}
                placeholder="City *"
                className="rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={regState}
                  onChange={(e) => setRegState(e.target.value)}
                  className="rounded-xl border border-[#5C70A4]/25 bg-white/90 px-2 py-2 text-xs text-[#182342]"
                >
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={regPin}
                  onChange={(e) => setRegPin(e.target.value)}
                  placeholder="PIN (6 digits)"
                  className="font-mono-num rounded-xl border border-[#5C70A4]/25 bg-white/90 px-2.5 py-2 text-xs text-[#182342]"
                />
              </div>
            </div>

            <input
              type="text"
              value={regEmergency}
              onChange={(e) => setRegEmergency(e.target.value)}
              placeholder="Emergency Contact (e.g. Priya Verma +91 9876543211)"
              className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
            />

            <button
              type="submit"
              disabled={submitting}
              className="skyfall-btn-primary w-full rounded-xl py-2.5 text-sm font-semibold disabled:opacity-50"
            >
              {submitting
                ? "Creating Patient Account..."
                : "Register & Enter Patient Portal"}
            </button>
          </form>
        )}
    </div>
  );

  if (isModal) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#182342]/45 backdrop-blur-xs"
        onClick={onClose}
      >
        {card}
      </div>
    );
  }

  return (
    <div className="cream-skyfall-bg min-h-screen flex items-center justify-center p-4">
      {card}
    </div>
  );
}
