"use client";

import React, { useMemo, useState } from "react";
import {
  CalendarDays,
  Droplets,
  Edit3,
  Eye,
  FileText,
  FlaskConical,
  HeartPulse,
  Mail,
  MapPin,
  Phone,
  Pill,
  Receipt,
  Search,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { apiRequest, type WorkspacePayload } from "@/lib/api-client";
import {
  COUNTRY_CODES,
  INDIAN_STATES,
  calculateAgeFromDob,
  formatDateDDMMYYYY,
  formatDateTimeIST,
  formatINR,
  validatePhoneNumber,
  validatePinCode,
} from "@/lib/utils";
import type { MediAssistState, Patient, UserRole } from "@/types/index";

interface PatientRegistrationProps {
  state: MediAssistState;
  token: string;
  userRole: UserRole;
  onWorkspaceSync: (payload: WorkspacePayload) => void;
}

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

function splitPhoneParts(rawPhone: string): {
  countryCode: string;
  digits: string;
} {
  const trimmed = rawPhone.trim();
  const matched = COUNTRY_CODES.find((c) => trimmed.startsWith(c.code));
  if (matched) {
    return {
      countryCode: matched.code,
      digits: trimmed.slice(matched.code.length).replace(/\D/g, ""),
    };
  }
  return {
    countryCode: "+91",
    digits: trimmed.replace(/\D/g, "").slice(-10),
  };
}

export default function PatientRegistration({
  state,
  token,
  userRole,
  onWorkspaceSync,
}: PatientRegistrationProps) {
  const isPatientRole = userRole === "Patient";
  const canCreate = userRole === "Admin" || userRole === "Doctor";
  const canDelete = userRole === "Admin";

  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewingPatient, setViewingPatient] = useState<Patient | null>(null);
  const [confirmDeletePatient, setConfirmDeletePatient] =
    useState<Patient | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [fullName, setFullName] = useState("");
  const [dob, setDob] = useState("");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState<Patient["gender"]>("Female");
  const [countryCode, setCountryCode] = useState("+91");
  const [phoneDigits, setPhoneDigits] = useState("");
  const [email, setEmail] = useState("");

  const [houseNo, setHouseNo] = useState("");
  const [area, setArea] = useState("");
  const [city, setCity] = useState("");
  const [indianState, setIndianState] = useState("Karnataka");
  const [pinCode, setPinCode] = useState("");

  const [bloodGroup, setBloodGroup] = useState("O+");
  const [medicalConditions, setMedicalConditions] = useState("");
  const [emergencyName, setEmergencyName] = useState("");
  const [emergencyCode, setEmergencyCode] = useState("+91");
  const [emergencyDigits, setEmergencyDigits] = useState("");
  const [medicalHistory, setMedicalHistory] = useState("");

  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const previewPatientId = useMemo(
    () =>
      editingId ??
      `PAT-2027-0${101 + state.patients.length} (auto-generated)`,
    [editingId, state.patients.length]
  );

  const filteredPatients = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return state.patients;
    return state.patients.filter(
      (p) =>
        p.fullName.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.bloodGroup.toLowerCase().includes(q) ||
        (p.city ?? "").toLowerCase().includes(q) ||
        (p.pinCode ?? "").toLowerCase().includes(q)
    );
  }, [state.patients, search]);

  const handleDobChange = (val: string) => {
    setDob(val);
    const computed = calculateAgeFromDob(val);
    if (computed !== null) {
      setAge(String(computed));
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setFullName("");
    setDob("");
    setAge("");
    setGender("Female");
    setCountryCode("+91");
    setPhoneDigits("");
    setEmail("");
    setHouseNo("");
    setArea("");
    setCity("");
    setIndianState("Karnataka");
    setPinCode("");
    setBloodGroup("O+");
    setMedicalConditions("");
    setEmergencyName("");
    setEmergencyCode("+91");
    setEmergencyDigits("");
    setMedicalHistory("");
  };

  const startEdit = (p: Patient) => {
    const parts = splitPhoneParts(p.phone);
    setEditingId(p.id);
    setFullName(p.fullName);
    setDob(p.dob);
    setAge(String(p.age));
    setGender(p.gender);
    setCountryCode(p.countryCode ?? parts.countryCode);
    setPhoneDigits(parts.digits);
    setEmail(p.email);
    setHouseNo(p.houseNo ?? "");
    setArea(p.area ?? "");
    setCity(p.city ?? "");
    setIndianState(p.state ?? "Karnataka");
    setPinCode(p.pinCode ?? "");
    setBloodGroup(p.bloodGroup);
    setMedicalConditions(p.medicalConditions);

    const emMatch = /^(.*?)\s*\(([^)]+)\)$/.exec(p.emergencyContact ?? "");
    if (emMatch) {
      setEmergencyName(emMatch[1].trim());
      const emParts = splitPhoneParts(emMatch[2]);
      setEmergencyCode(emParts.countryCode);
      setEmergencyDigits(emParts.digits);
    } else {
      setEmergencyName(p.emergencyContact ?? "");
      setEmergencyCode("+91");
      setEmergencyDigits("");
    }

    setMedicalHistory(p.medicalHistory);
    setNotice(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);

    const parsedAge = Number(age);
    if (
      !fullName.trim() ||
      !dob ||
      !Number.isFinite(parsedAge) ||
      parsedAge < 0 ||
      parsedAge > 130
    ) {
      setNotice({
        type: "error",
        text: "Please enter a valid full name, date of birth, and age (0–130).",
      });
      return;
    }

    const phoneValidation = validatePhoneNumber(countryCode, phoneDigits);
    if (!phoneValidation.valid) {
      setNotice({
        type: "error",
        text: phoneValidation.error ?? "Invalid mobile number.",
      });
      return;
    }

    if (emergencyDigits.trim()) {
      const emValidation = validatePhoneNumber(emergencyCode, emergencyDigits);
      if (!emValidation.valid) {
        setNotice({
          type: "error",
          text: `Emergency Contact: ${emValidation.error}`,
        });
        return;
      }
    }

    if (!houseNo.trim() || !area.trim() || !city.trim() || !indianState.trim()) {
      setNotice({
        type: "error",
        text: "Please complete House / Flat Number, Area / Locality, City, and State.",
      });
      return;
    }

    if (!validatePinCode(pinCode)) {
      setNotice({
        type: "error",
        text: "Please enter a valid 6-digit Indian PIN Code (e.g. 560038).",
      });
      return;
    }

    setSubmitting(true);
    try {
      if (editingId) {
        const res = await apiRequest<WorkspacePayload & { patient: Patient }>(
          "/api/patients",
          {
            method: "PATCH",
            token,
            body: {
              id: editingId,
              fullName,
              dob,
              age: parsedAge,
              gender,
              countryCode,
              phoneDigits: phoneValidation.cleaned,
              email,
              houseNo,
              area,
              city,
              state: indianState,
              pinCode,
              bloodGroup,
              medicalConditions,
              emergencyName,
              emergencyCode,
              emergencyDigits,
              medicalHistory,
            },
          }
        );
        onWorkspaceSync(res);
        setNotice({
          type: "success",
          text: `Updated patient record ${res.patient.fullName} (${res.patient.id}).`,
        });
        resetForm();
      } else {
        const res = await apiRequest<WorkspacePayload & { patient: Patient }>(
          "/api/patients",
          {
            method: "POST",
            token,
            body: {
              fullName,
              dob,
              age: parsedAge,
              gender,
              countryCode,
              phoneDigits: phoneValidation.cleaned,
              email,
              houseNo,
              area,
              city,
              state: indianState,
              pinCode,
              bloodGroup,
              medicalConditions,
              emergencyName,
              emergencyCode,
              emergencyDigits,
              medicalHistory,
            },
          }
        );
        onWorkspaceSync(res);
        setNotice({
          type: "success",
          text: `Registered ${res.patient.fullName} with Patient ID ${res.patient.id}.`,
        });
        resetForm();
      }
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Unable to save patient.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeletePatient) return;
    const target = confirmDeletePatient;
    try {
      const res = await apiRequest<WorkspacePayload>(
        `/api/patients?id=${encodeURIComponent(target.id)}`,
        {
          method: "DELETE",
          token,
        }
      );
      onWorkspaceSync(res);
      if (editingId === target.id) resetForm();
      setConfirmDeletePatient(null);
      setNotice({
        type: "success",
        text: `Removed patient record ${target.fullName} (${target.id}).`,
      });
    } catch (err) {
      setConfirmDeletePatient(null);
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Unable to delete patient.",
      });
    }
  };

  // Linked digital medical records for the viewed patient
  const viewingConsultations = viewingPatient
    ? state.consultations.filter((c) => c.patientId === viewingPatient.id)
    : [];
  const viewingLabs = viewingPatient
    ? state.labTests.filter((l) => l.patientId === viewingPatient.id)
    : [];
  const viewingAppointments = viewingPatient
    ? state.appointments.filter((a) => a.patientId === viewingPatient.id)
    : [];
  const viewingInvoices = viewingPatient
    ? state.billing.filter((b) => b.patientId === viewingPatient.id)
    : [];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Registration / Profile Edit Form */}
        {(canCreate || editingId) && (
          <section className="xl:col-span-5 skyfall-glass rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#5C70A4]/15">
              <div className="flex items-center gap-2.5">
                <div className="skyfall-icon-chip flex h-9 w-9 items-center justify-center rounded-xl">
                  <UserPlus className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#182342]">
                    {editingId
                      ? "Edit Patient Details"
                      : "Patient Registration"}
                  </h2>
                  <p className="font-mono-num text-[11px] text-[#5C70A4]">
                    ID: {previewPatientId}
                  </p>
                </div>
              </div>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs font-semibold text-[#5C70A4] hover:text-[#182342]"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            {notice && (
              <div
                className={`mt-3 rounded-xl px-3.5 py-2.5 text-xs font-semibold border ${
                  notice.type === "success"
                    ? "bg-[#5C70A4]/15 border-[#5C70A4]/30 text-[#182342]"
                    : "bg-[#FFCDCD]/70 border-[#9E3545]/35 text-[#9E3545]"
                }`}
              >
                {notice.text}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#182342] mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Ananya Krishnan"
                  className="w-full rounded-xl bg-white/85 border border-white px-3 py-2 text-sm text-[#182342] focus:outline-none focus:ring-2 focus:ring-[#5C70A4]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#182342] mb-1">
                    Date of Birth *
                  </label>
                  <input
                    type="date"
                    required
                    value={dob}
                    onChange={(e) => handleDobChange(e.target.value)}
                    className="w-full rounded-xl bg-white/85 border border-white px-3 py-2 text-sm text-[#182342]"
                  />
                  {dob && (
                    <span className="font-mono-num text-[10px] text-[#5C70A4]">
                      {formatDateDDMMYYYY(dob)}
                    </span>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#182342] mb-1">
                    Age *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={130}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="Years"
                    className="font-mono-num w-full rounded-xl bg-white/85 border border-white px-3 py-2 text-sm text-[#182342]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#182342] mb-1">
                    Gender
                  </label>
                  <select
                    value={gender}
                    onChange={(e) =>
                      setGender(e.target.value as Patient["gender"])
                    }
                    className="w-full rounded-xl bg-white/85 border border-white px-3 py-2 text-sm text-[#182342]"
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#182342] mb-1">
                    Mobile Number (+91) *
                  </label>
                  <div className="flex gap-1.5">
                    <select
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      aria-label="Country code"
                      className="font-mono-num w-24 shrink-0 rounded-xl bg-white/85 border border-white px-2 py-2 text-xs font-semibold text-[#182342]"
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
                      value={phoneDigits}
                      onChange={(e) =>
                        setPhoneDigits(
                          e.target.value.replace(/\D/g, "").slice(0, 15)
                        )
                      }
                      placeholder="9845012345"
                      className="font-mono-num flex-1 min-w-0 rounded-xl bg-white/85 border border-white px-3 py-2 text-sm text-[#182342]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#182342] mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="patient@demo.in"
                    className="w-full rounded-xl bg-white/85 border border-white px-3 py-2 text-sm text-[#182342]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#182342] mb-1">
                    Blood Group
                  </label>
                  <select
                    value={bloodGroup}
                    onChange={(e) => setBloodGroup(e.target.value)}
                    className="w-full rounded-xl bg-white/85 border border-white px-3 py-2 text-sm text-[#182342]"
                  >
                    {BLOOD_GROUPS.map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#182342] mb-1">
                    Emergency Contact Name & Mobile
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={emergencyName}
                      onChange={(e) => setEmergencyName(e.target.value)}
                      placeholder="Contact name"
                      className="w-1/2 rounded-xl bg-white/85 border border-white px-2.5 py-2 text-xs text-[#182342]"
                    />
                    <select
                      value={emergencyCode}
                      onChange={(e) => setEmergencyCode(e.target.value)}
                      aria-label="Emergency country code"
                      className="font-mono-num w-16 shrink-0 rounded-xl bg-white/85 border border-white px-1.5 py-2 text-xs text-[#182342]"
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code}
                        </option>
                      ))}
                    </select>
                    <input
                      type="tel"
                      value={emergencyDigits}
                      onChange={(e) =>
                        setEmergencyDigits(
                          e.target.value.replace(/\D/g, "").slice(0, 15)
                        )
                      }
                      placeholder="10-digit mobile"
                      className="font-mono-num flex-1 min-w-0 rounded-xl bg-white/85 border border-white px-2.5 py-2 text-xs text-[#182342]"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-[#FFCDCD]/20 border border-white/80 p-3 space-y-2.5">
                <div className="text-xs font-bold text-[#182342]">
                  Indian Residential Address *
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#44537A] mb-0.5">
                      House / Flat Number *
                    </label>
                    <input
                      type="text"
                      required
                      value={houseNo}
                      onChange={(e) => setHouseNo(e.target.value)}
                      placeholder="e.g. Flat 4B, Lotus Apts"
                      className="w-full rounded-lg bg-white/90 border border-white px-2.5 py-1.5 text-xs text-[#182342]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#44537A] mb-0.5">
                      Area / Locality *
                    </label>
                    <input
                      type="text"
                      required
                      value={area}
                      onChange={(e) => setArea(e.target.value)}
                      placeholder="e.g. Indiranagar 2nd Stage"
                      className="w-full rounded-lg bg-white/90 border border-white px-2.5 py-1.5 text-xs text-[#182342]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#44537A] mb-0.5">
                      City *
                    </label>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g. Bengaluru"
                      className="w-full rounded-lg bg-white/90 border border-white px-2.5 py-1.5 text-xs text-[#182342]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#44537A] mb-0.5">
                      State *
                    </label>
                    <select
                      value={indianState}
                      onChange={(e) => setIndianState(e.target.value)}
                      className="w-full rounded-lg bg-white/90 border border-white px-2 py-1.5 text-xs text-[#182342]"
                    >
                      {INDIAN_STATES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#44537A] mb-0.5">
                      PIN Code *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={pinCode}
                      onChange={(e) =>
                        setPinCode(
                          e.target.value.replace(/\D/g, "").slice(0, 6)
                        )
                      }
                      placeholder="560038"
                      className="font-mono-num w-full rounded-lg bg-white/90 border border-white px-2.5 py-1.5 text-xs text-[#182342]"
                    />
                  </div>
                </div>
              </div>

              {!isPatientRole && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-[#182342] mb-1">
                      Medical Conditions
                    </label>
                    <input
                      type="text"
                      value={medicalConditions}
                      onChange={(e) => setMedicalConditions(e.target.value)}
                      placeholder="e.g. Hypertension, Type 2 Diabetes, None"
                      className="w-full rounded-xl bg-white/85 border border-white px-3 py-2 text-sm text-[#182342]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#182342] mb-1">
                      Medical History
                    </label>
                    <textarea
                      rows={2}
                      value={medicalHistory}
                      onChange={(e) => setMedicalHistory(e.target.value)}
                      placeholder="Allergies, surgeries, chronic treatments..."
                      className="w-full rounded-xl bg-white/85 border border-white px-3 py-2 text-sm text-[#182342]"
                    />
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="skyfall-btn-primary w-full rounded-xl py-2.5 text-sm font-semibold disabled:opacity-50"
              >
                {submitting
                  ? "Saving..."
                  : editingId
                  ? "Save Updated Patient"
                  : "Add & Register Patient"}
              </button>
            </form>
          </section>
        )}

        {/* Patient Directory & Search */}
        <section
          className={`${
            canCreate || editingId ? "xl:col-span-7" : "xl:col-span-12"
          } skyfall-glass rounded-2xl p-5`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#5C70A4]/15">
            <div>
              <h2 className="text-base font-bold text-[#182342]">
                {isPatientRole
                  ? "My Patient Profile & Digital Medical Records"
                  : "Registered Patients"}
              </h2>
              <p className="text-xs text-[#44537A]">
                {filteredPatients.length} authorized patient record(s)
              </p>
            </div>
            {!isPatientRole && (
              <div className="relative w-full sm:w-64">
                <Search className="h-4 w-4 text-[#5C70A4] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, ID, +91, PIN..."
                  className="w-full rounded-xl bg-white/85 border border-white pl-9 pr-3 py-2 text-xs text-[#182342]"
                />
              </div>
            )}
          </div>

          {notice && !canCreate && !editingId && (
            <div
              className={`mt-3 rounded-xl px-3.5 py-2.5 text-xs font-semibold border ${
                notice.type === "success"
                  ? "bg-[#5C70A4]/15 border-[#5C70A4]/30 text-[#182342]"
                  : "bg-[#FFCDCD]/70 border-[#9E3545]/35 text-[#9E3545]"
              }`}
            >
              {notice.text}
            </div>
          )}

          <div className="mt-4 space-y-3 max-h-[680px] overflow-y-auto pr-1">
            {filteredPatients.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#44537A]">
                No authorized patient records match your search.
              </div>
            ) : (
              filteredPatients.map((patient) => (
                <div
                  key={patient.id}
                  className="rounded-xl bg-white/75 border border-white/85 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/95 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-[#182342]">
                      <span>{patient.fullName}</span>
                      <span className="text-[#44537A] font-normal">·</span>
                      <span className="font-mono-num text-xs font-semibold text-[#5C70A4]">
                        {patient.id}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-[#44537A]">
                      <span>
                        {patient.age} yrs · {patient.gender} · DOB{" "}
                        <span className="font-mono-num">
                          {formatDateDDMMYYYY(patient.dob)}
                        </span>
                      </span>
                      <span className="flex items-center gap-1 font-semibold text-[#9E3545]">
                        <Droplets className="h-3 w-3" />
                        {patient.bloodGroup}
                      </span>
                      <span className="font-mono-num flex items-center gap-1">
                        <Phone className="h-3 w-3 text-[#5C70A4]" />
                        {patient.phone}
                      </span>
                    </div>
                    <p className="text-xs text-[#44537A] truncate">
                      {patient.address} · Conditions: {patient.medicalConditions}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setViewingPatient(patient)}
                      className="skyfall-btn-blush flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Records</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(patient)}
                      className="skyfall-btn-primary flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeletePatient(patient)}
                        aria-label={`Delete ${patient.fullName}`}
                        className="rounded-xl bg-white/85 border border-[#9E3545]/25 px-2.5 py-1.5 text-xs font-semibold text-[#9E3545] hover:bg-[#FFCDCD]/55"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Patient Digital Medical Records Modal */}
      {viewingPatient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#182342]/45 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="skyfall-glass rounded-2xl max-w-2xl w-full p-6 bg-white/95 space-y-4 my-6">
            <div className="flex items-start justify-between border-b border-[#5C70A4]/15 pb-3">
              <div className="flex items-center gap-3">
                <div className="skyfall-icon-chip flex h-11 w-11 items-center justify-center rounded-xl">
                  <HeartPulse className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-[#182342]">
                    {viewingPatient.fullName}
                  </h3>
                  <p className="font-mono-num text-xs text-[#5C70A4]">
                    {viewingPatient.id} · DOB{" "}
                    {formatDateDDMMYYYY(viewingPatient.dob)} (
                    {viewingPatient.age} yrs · {viewingPatient.gender})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingPatient(null)}
                className="rounded-lg p-1.5 text-[#44537A] hover:bg-[#FFCDCD]/45"
                aria-label="Close profile modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-[#EDF1FA]/75 p-3 space-y-1">
                <div className="font-semibold text-[#5C70A4]">
                  Contact & Indian Address
                </div>
                <div className="font-mono-num flex items-center gap-1.5 text-[#182342]">
                  <Phone className="h-3.5 w-3.5 text-[#5C70A4]" />
                  {viewingPatient.phone}
                </div>
                <div className="flex items-center gap-1.5 text-[#182342]">
                  <Mail className="h-3.5 w-3.5 text-[#5C70A4]" />
                  {viewingPatient.email || "Not provided"}
                </div>
                <div className="flex items-start gap-1.5 text-[#182342]">
                  <MapPin className="h-3.5 w-3.5 text-[#5C70A4] shrink-0 mt-0.5" />
                  <span>{viewingPatient.address || "Not provided"}</span>
                </div>
                <div className="font-mono-num text-[11px] text-[#44537A] pt-1">
                  Registered: {formatDateTimeIST(viewingPatient.registeredAt)}
                </div>
              </div>

              <div className="rounded-xl bg-[#FFCDCD]/35 p-3 space-y-1">
                <div className="font-semibold text-[#9E3545]">
                  Clinical Overview
                </div>
                <div className="text-[#182342]">
                  <strong>Blood Group:</strong> {viewingPatient.bloodGroup}
                </div>
                <div className="text-[#182342]">
                  <strong>Conditions:</strong>{" "}
                  {viewingPatient.medicalConditions}
                </div>
                <div className="text-[#182342]">
                  <strong>Emergency:</strong>{" "}
                  {viewingPatient.emergencyContact || "Not provided"}
                </div>
                <div className="text-[#44537A] pt-1">
                  <strong>History:</strong> {viewingPatient.medicalHistory}
                </div>
              </div>
            </div>

            {/* Connected Digital Medical Records */}
            <div className="space-y-3 max-h-72 overflow-y-auto pr-1 text-xs">
              <div className="rounded-xl bg-white border border-[#5C70A4]/15 p-3 space-y-1.5">
                <div className="font-bold text-[#182342] flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-[#5C70A4]" />
                  <span>
                    Consultations & Prescriptions ({viewingConsultations.length})
                  </span>
                </div>
                {viewingConsultations.length === 0 ? (
                  <p className="text-[#44537A]">No recorded consultations.</p>
                ) : (
                  viewingConsultations.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-lg bg-[#EDF1FA]/60 p-2 space-y-1"
                    >
                      <div className="flex justify-between font-bold text-[#182342]">
                        <span>
                          {c.diagnosis} ({c.id})
                        </span>
                        <span className="font-mono-num text-[#5C70A4]">
                          {formatDateDDMMYYYY(c.createdAt)}
                        </span>
                      </div>
                      <div className="text-[#44537A]">
                        {c.doctorName} · {c.treatmentDetails || c.symptoms}
                      </div>
                      {c.prescription.map((rx, i) => (
                        <div
                          key={i}
                          className="flex items-center gap-1 text-[#182342]"
                        >
                          <Pill className="h-3 w-3 text-[#5C70A4]" />
                          <span>
                            {rx.name} {rx.dosage} · {rx.frequency} ({rx.duration})
                          </span>
                        </div>
                      ))}
                    </div>
                  ))
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="rounded-xl bg-white border border-[#5C70A4]/15 p-2.5 space-y-1">
                  <div className="font-bold text-[#182342] flex items-center gap-1">
                    <CalendarDays className="h-3.5 w-3.5 text-[#5C70A4]" />
                    <span>Appointments ({viewingAppointments.length})</span>
                  </div>
                  {viewingAppointments.slice(0, 3).map((a) => (
                    <div key={a.id} className="text-[11px] text-[#44537A]">
                      {formatDateDDMMYYYY(a.date)} · {a.status}
                    </div>
                  ))}
                </div>
                <div className="rounded-xl bg-white border border-[#5C70A4]/15 p-2.5 space-y-1">
                  <div className="font-bold text-[#182342] flex items-center gap-1">
                    <FlaskConical className="h-3.5 w-3.5 text-[#5C70A4]" />
                    <span>Lab Reports ({viewingLabs.length})</span>
                  </div>
                  {viewingLabs.slice(0, 3).map((l) => (
                    <div key={l.id} className="text-[11px] text-[#44537A]">
                      {l.testName} · {l.status}
                    </div>
                  ))}
                </div>
                <div className="rounded-xl bg-white border border-[#5C70A4]/15 p-2.5 space-y-1">
                  <div className="font-bold text-[#182342] flex items-center gap-1">
                    <Receipt className="h-3.5 w-3.5 text-[#5C70A4]" />
                    <span>Invoices ({viewingInvoices.length})</span>
                  </div>
                  {viewingInvoices.slice(0, 3).map((inv) => (
                    <div
                      key={inv.id}
                      className="font-mono-num text-[11px] text-[#44537A]"
                    >
                      {inv.invoiceNumber}: {formatINR(inv.totalAmount)} (
                      {inv.paymentStatus})
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const p = viewingPatient;
                  setViewingPatient(null);
                  startEdit(p);
                }}
                className="skyfall-btn-blush rounded-xl px-4 py-2 text-xs font-semibold"
              >
                Edit Patient
              </button>
              <button
                type="button"
                onClick={() => setViewingPatient(null)}
                className="skyfall-btn-primary rounded-xl px-4 py-2 text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeletePatient && canDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#182342]/45 backdrop-blur-xs p-4">
          <div className="skyfall-glass rounded-2xl max-w-sm w-full p-6 bg-white/95 space-y-4">
            <h3 className="text-base font-bold text-[#182342]">
              Confirm Patient Deletion
            </h3>
            <p className="text-xs text-[#44537A] leading-relaxed">
              Are you sure you want to remove{" "}
              <strong className="text-[#182342]">
                {confirmDeletePatient.fullName}
              </strong>{" "}
              ({confirmDeletePatient.id}) from hospital records?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeletePatient(null)}
                className="rounded-xl bg-white border border-[#5C70A4]/25 px-4 py-2 text-xs font-semibold text-[#182342]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="rounded-xl bg-[#9E3545] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
