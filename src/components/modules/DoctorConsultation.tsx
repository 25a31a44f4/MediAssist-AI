"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Edit3,
  FileText,
  FlaskConical,
  Pill,
  Plus,
  Save,
  ShieldCheck,
  Stethoscope,
  Trash2,
  User,
} from "lucide-react";
import { apiRequest, type WorkspacePayload } from "@/lib/api-client";
import { formatDateDDMMYYYY } from "@/lib/utils";
import type {
  ConsultationRecord,
  MediAssistState,
  PrescribedMedicine,
  StaffProfile,
} from "@/types/index";

interface DoctorConsultationProps {
  state: MediAssistState;
  token: string;
  currentUser: StaffProfile;
  onWorkspaceSync: (payload: WorkspacePayload) => void;
}

export default function DoctorConsultation({
  state,
  token,
  currentUser,
  onWorkspaceSync,
}: DoctorConsultationProps) {
  const isDoctor = currentUser.role === "Doctor";
  const isPharmacist = currentUser.role === "Pharmacist";

  const [selectedPatientId, setSelectedPatientId] = useState(
    currentUser.patientId ?? state.patients[0]?.id ?? ""
  );
  const patient = useMemo(
    () =>
      state.patients.find((p) => p.id === selectedPatientId) ??
      state.patients[0],
    [state.patients, selectedPatientId]
  );

  const patientConsultations = useMemo(
    () => state.consultations.filter((c) => c.patientId === patient?.id),
    [state.consultations, patient]
  );

  const patientLabs = useMemo(
    () => state.labTests.filter((l) => l.patientId === patient?.id),
    [state.labTests, patient]
  );

  const activeAppointmentsForPatient = useMemo(
    () =>
      state.appointments.filter(
        (a) =>
          a.patientId === patient?.id &&
          (a.status === "Confirmed" || a.status === "Rescheduled")
      ),
    [state.appointments, patient]
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [appointmentId, setAppointmentId] = useState("");
  const [symptoms, setSymptoms] = useState("");
  const [examinationNotes, setExaminationNotes] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [treatmentDetails, setTreatmentDetails] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [followUpReason, setFollowUpReason] = useState("");
  const [prescription, setPrescription] = useState<PrescribedMedicine[]>([
    { name: "", dosage: "", frequency: "", duration: "" },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const addMedicineRow = () => {
    setPrescription((prev) => [
      ...prev,
      { name: "", dosage: "", frequency: "", duration: "" },
    ]);
  };

  const updateMedicineRow = (
    idx: number,
    field: keyof PrescribedMedicine,
    val: string
  ) => {
    setPrescription((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: val } : row))
    );
  };

  const removeMedicineRow = (idx: number) => {
    setPrescription((prev) =>
      prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev
    );
  };

  const startEdit = (c: ConsultationRecord) => {
    if (!isDoctor) return;
    setEditingId(c.id);
    setSelectedPatientId(c.patientId);
    setSymptoms(c.symptoms);
    setExaminationNotes(c.examinationNotes);
    setDiagnosis(c.diagnosis);
    setTreatmentDetails(c.treatmentDetails);
    setFollowUpDate(c.followUpDate ?? "");
    setFollowUpReason(c.followUpReason ?? "");
    setPrescription(
      c.prescription.length > 0
        ? c.prescription
        : [{ name: "", dosage: "", frequency: "", duration: "" }]
    );
    setNotice(null);
  };

  const resetForm = () => {
    setEditingId(null);
    setAppointmentId("");
    setSymptoms("");
    setExaminationNotes("");
    setDiagnosis("");
    setTreatmentDetails("");
    setFollowUpDate("");
    setFollowUpReason("");
    setPrescription([{ name: "", dosage: "", frequency: "", duration: "" }]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isDoctor) return;
    setNotice(null);

    if (!patient || !symptoms.trim() || !diagnosis.trim()) {
      setNotice({
        type: "error",
        text: "Current symptoms and diagnosis are required.",
      });
      return;
    }

    setSubmitting(true);
    try {
      if (editingId) {
        const res = await apiRequest<WorkspacePayload>("/api/consultations", {
          method: "PATCH",
          token,
          body: {
            id: editingId,
            action: "edit",
            symptoms,
            examinationNotes,
            diagnosis,
            treatmentDetails,
            prescription: prescription.filter((r) => r.name.trim() !== ""),
            followUpDate: followUpDate || undefined,
            followUpReason: followUpReason || undefined,
          },
        });
        onWorkspaceSync(res);
        setNotice({
          type: "success",
          text: `Updated clinical record ${editingId}.`,
        });
        resetForm();
      } else {
        const res = await apiRequest<
          WorkspacePayload & { consultation: ConsultationRecord }
        >("/api/consultations", {
          method: "POST",
          token,
          body: {
            patientId: patient.id,
            appointmentId: appointmentId || undefined,
            symptoms,
            examinationNotes,
            diagnosis,
            treatmentDetails,
            prescription,
            followUpDate: followUpDate || undefined,
            followUpReason: followUpReason || undefined,
          },
        });
        onWorkspaceSync(res);
        setNotice({
          type: "success",
          text: `Consultation ${res.consultation.id} saved and synced with Pharmacy & Follow-up.`,
        });
        resetForm();
      }
    } catch (err) {
      setNotice({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Failed to save clinical consultation.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handlePharmacyVerify = async (conId: string) => {
    try {
      const res = await apiRequest<WorkspacePayload>("/api/consultations", {
        method: "PATCH",
        token,
        body: { id: conId, action: "pharmacy_verify" },
      });
      onWorkspaceSync(res);
      setNotice({
        type: "success",
        text: `Prescription on ${conId} verified by ${currentUser.name}.`,
      });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Verification failed.",
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Patient Information, Lab Results & Medical History */}
        <section className="xl:col-span-5 skyfall-glass rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-[#5C70A4]/15">
            <div className="skyfall-icon-chip flex h-9 w-9 items-center justify-center rounded-xl">
              <User className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#182342]">
                Patient Clinical File
              </h2>
              <p className="text-xs text-[#44537A]">
                Medical history, lab reports & past prescriptions
              </p>
            </div>
          </div>

          {state.patients.length > 1 && (
            <div>
              <label className="block text-xs font-semibold text-[#182342] mb-1">
                Select Patient
              </label>
              <select
                value={patient?.id ?? ""}
                onChange={(e) => setSelectedPatientId(e.target.value)}
                className="w-full rounded-xl bg-white/85 border border-white px-3 py-2 text-sm font-medium text-[#182342]"
              >
                {state.patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName} ({p.id})
                  </option>
                ))}
              </select>
            </div>
          )}

          {patient && (
            <div className="space-y-3">
              <div className="rounded-xl bg-white/80 border border-white p-4 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#182342]">
                    {patient.fullName}
                  </span>
                  <span className="font-mono-num font-bold text-[#9E3545]">
                    Blood {patient.bloodGroup}
                  </span>
                </div>
                <div className="text-[#44537A]">
                  {patient.age} yrs · {patient.gender} · DOB{" "}
                  <span className="font-mono-num">
                    {formatDateDDMMYYYY(patient.dob)}
                  </span>
                </div>
                <div className="font-mono-num text-[#44537A]">
                  Mobile: {patient.phone} · Emergency: {patient.emergencyContact}
                </div>
                <div className="pt-1.5 border-t border-[#5C70A4]/10 text-[#182342]">
                  <strong>Conditions:</strong> {patient.medicalConditions}
                </div>
                <div className="text-[#44537A]">
                  <strong>Medical History:</strong> {patient.medicalHistory}
                </div>
              </div>

              {/* Linked Lab Reports */}
              <div className="space-y-1.5">
                <h3 className="text-xs font-bold text-[#182342] flex items-center gap-1.5">
                  <FlaskConical className="h-3.5 w-3.5 text-[#5C70A4]" />
                  <span>Linked Lab Reports ({patientLabs.length})</span>
                </h3>
                {patientLabs.length === 0 ? (
                  <p className="text-xs text-[#44537A] rounded-xl bg-white/55 p-2.5">
                    No lab reports linked for this patient.
                  </p>
                ) : (
                  patientLabs.map((l) => (
                    <div
                      key={l.id}
                      className="rounded-xl bg-white/75 border border-white p-2.5 text-xs"
                    >
                      <div className="flex justify-between font-bold text-[#182342]">
                        <span>{l.testName}</span>
                        <span className="text-[#5C70A4]">{l.status}</span>
                      </div>
                      {l.reportSummary && (
                        <p className="text-[11px] text-[#44537A] mt-0.5">
                          {l.reportSummary}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold text-[#182342] flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-[#5C70A4]" />
                  <span>
                    Previous Consultations ({patientConsultations.length})
                  </span>
                </h3>
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {patientConsultations.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl bg-[#FFCDCD]/25 border border-white/80 p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between font-bold text-[#182342]">
                        <span>{c.diagnosis}</span>
                        <span className="font-mono-num text-[11px] text-[#5C70A4]">
                          {formatDateDDMMYYYY(c.createdAt)}
                        </span>
                      </div>
                      <div className="text-[#44537A]">
                        {c.doctorName} · {c.symptoms}
                      </div>
                      {c.prescription.map((rx, i) => (
                        <div
                          key={`${c.id}-${i}`}
                          className="flex items-center gap-1.5 text-[#182342]"
                        >
                          <Pill className="h-3 w-3 text-[#5C70A4]" />
                          <span>
                            {rx.name} {rx.dosage} · {rx.frequency} (
                            {rx.duration})
                          </span>
                        </div>
                      ))}
                    </div>
                  ))}
                  {patientConsultations.length === 0 && (
                    <p className="text-xs text-[#44537A] rounded-xl bg-white/55 p-3">
                      No prior consultations recorded.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Right Column: Doctor-Only Consultation Workspace */}
        <section className="xl:col-span-7 skyfall-glass rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#5C70A4]/15">
            <div className="flex items-center gap-2.5">
              <div className="skyfall-icon-chip flex h-9 w-9 items-center justify-center rounded-xl">
                <Stethoscope className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#182342]">
                  {editingId
                    ? `Edit Consultation (${editingId})`
                    : "Consultation Workspace"}
                </h2>
                <p className="text-xs text-[#44537A]">
                  Clinical notes, digital prescriptions & follow-up plans
                </p>
              </div>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-[#5C70A4]"
              >
                Cancel Edit
              </button>
            )}
          </div>

          {notice && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold border ${
                notice.type === "success"
                  ? "bg-[#5C70A4]/15 border-[#5C70A4]/30 text-[#182342]"
                  : "bg-[#FFCDCD]/70 border-[#9E3545]/35 text-[#9E3545]"
              }`}
            >
              {notice.text}
            </div>
          )}

          {!isDoctor ? (
            <div className="rounded-xl bg-[#FFCDCD]/45 border border-[#9E3545]/25 p-4 space-y-2 text-xs text-[#182342]">
              <div className="flex items-center gap-2 font-bold text-[#9E3545]">
                <ShieldCheck className="h-4 w-4" />
                <span>Read-Only Access ({currentUser.role})</span>
              </div>
              <p className="text-[#44537A] leading-relaxed">
                Only authorized Doctors may create or modify clinical
                examination notes, diagnoses, and prescriptions.{" "}
                {isPharmacist
                  ? "As a Pharmacist, you can verify pending prescriptions in the table below before dispensing."
                  : "You can review authorized consultation history and prescriptions below."}
              </p>
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-3.5">
              {!editingId && activeAppointmentsForPatient.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-[#182342] mb-1">
                    Link to Scheduled Appointment (Optional)
                  </label>
                  <select
                    value={appointmentId}
                    onChange={(e) => setAppointmentId(e.target.value)}
                    className="w-full rounded-xl bg-white/85 border border-white px-3 py-2 text-xs text-[#182342]"
                  >
                    <option value="">Walk-in / Standalone Consultation</option>
                    {activeAppointmentsForPatient.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.id} · {formatDateDDMMYYYY(a.date)} {a.timeSlot} (
                        {a.doctorName})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#182342] mb-1">
                  Current Symptoms *
                </label>
                <textarea
                  rows={2}
                  required
                  value={symptoms}
                  onChange={(e) => setSymptoms(e.target.value)}
                  placeholder="Presenting complaints, duration, severity..."
                  className="w-full rounded-xl bg-white/85 border border-white px-3 py-2 text-sm text-[#182342]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#182342] mb-1">
                  Examination Notes
                </label>
                <textarea
                  rows={2}
                  value={examinationNotes}
                  onChange={(e) => setExaminationNotes(e.target.value)}
                  placeholder="Vitals, physical findings..."
                  className="w-full rounded-xl bg-white/85 border border-white px-3 py-2 text-sm text-[#182342]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#182342] mb-1">
                    Diagnosis *
                  </label>
                  <input
                    type="text"
                    required
                    value={diagnosis}
                    onChange={(e) => setDiagnosis(e.target.value)}
                    placeholder="Clinical diagnosis"
                    className="w-full rounded-xl bg-white/85 border border-white px-3 py-2 text-sm text-[#182342]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#182342] mb-1">
                    Treatment Details
                  </label>
                  <input
                    type="text"
                    value={treatmentDetails}
                    onChange={(e) => setTreatmentDetails(e.target.value)}
                    placeholder="Care plan & advice"
                    className="w-full rounded-xl bg-white/85 border border-white px-3 py-2 text-sm text-[#182342]"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-[#FFCDCD]/25 border border-white/80 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#182342]">
                    Digital Prescription Form (Syncs to Pharmacy)
                  </span>
                  <button
                    type="button"
                    onClick={addMedicineRow}
                    className="skyfall-btn-blush flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Medicine</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {prescription.map((row, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                    >
                      <input
                        type="text"
                        value={row.name}
                        onChange={(e) =>
                          updateMedicineRow(idx, "name", e.target.value)
                        }
                        placeholder="Medicine name"
                        className="sm:col-span-4 rounded-lg bg-white/90 border border-white px-2.5 py-1.5 text-xs text-[#182342]"
                      />
                      <input
                        type="text"
                        value={row.dosage}
                        onChange={(e) =>
                          updateMedicineRow(idx, "dosage", e.target.value)
                        }
                        placeholder="Dosage"
                        className="sm:col-span-2 rounded-lg bg-white/90 border border-white px-2.5 py-1.5 text-xs text-[#182342]"
                      />
                      <input
                        type="text"
                        value={row.frequency}
                        onChange={(e) =>
                          updateMedicineRow(idx, "frequency", e.target.value)
                        }
                        placeholder="Frequency"
                        className="sm:col-span-3 rounded-lg bg-white/90 border border-white px-2.5 py-1.5 text-xs text-[#182342]"
                      />
                      <input
                        type="text"
                        value={row.duration}
                        onChange={(e) =>
                          updateMedicineRow(idx, "duration", e.target.value)
                        }
                        placeholder="Duration"
                        className="sm:col-span-2 rounded-lg bg-white/90 border border-white px-2.5 py-1.5 text-xs text-[#182342]"
                      />
                      <button
                        type="button"
                        onClick={() => removeMedicineRow(idx)}
                        aria-label="Remove medicine"
                        className="sm:col-span-1 flex justify-center text-[#9E3545]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Follow-up Recommendation */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-[#EDF1FA]/75 border border-white p-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#182342] mb-1">
                    Recommended Follow-up Date (Syncs to Module 07)
                  </label>
                  <input
                    type="date"
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                    className="font-mono-num w-full rounded-lg bg-white border border-white px-2.5 py-1.5 text-xs text-[#182342]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#182342] mb-1">
                    Follow-up Notes
                  </label>
                  <input
                    type="text"
                    value={followUpReason}
                    onChange={(e) => setFollowUpReason(e.target.value)}
                    placeholder="e.g. Repeat TSH & BP diary check"
                    className="w-full rounded-lg bg-white border border-white px-2.5 py-1.5 text-xs text-[#182342]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="skyfall-btn-primary w-full rounded-xl py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                <span>
                  {submitting
                    ? "Saving..."
                    : editingId
                    ? "Update Consultation"
                    : "Save Consultation"}
                </span>
              </button>
            </form>
          )}
        </section>
      </div>

      {/* Consultation History */}
      <section className="skyfall-glass rounded-2xl p-5">
        <h2 className="text-base font-bold text-[#182342] mb-3">
          Consultation & Prescription History
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#5C70A4]/15 text-[11px] font-semibold text-[#44537A]">
                <th className="py-2 pr-4">ID & Date</th>
                <th className="py-2 pr-4">Patient</th>
                <th className="py-2 pr-4">Doctor</th>
                <th className="py-2 pr-4">Diagnosis</th>
                <th className="py-2 pr-4">Rx Status</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#5C70A4]/10 text-xs sm:text-sm">
              {state.consultations.map((c) => (
                <tr key={c.id}>
                  <td className="py-2.5 pr-4">
                    <div className="font-mono-num font-semibold text-[#5C70A4]">
                      {c.id}
                    </div>
                    <div className="font-mono-num text-[11px] text-[#44537A]">
                      {formatDateDDMMYYYY(c.createdAt)}
                    </div>
                  </td>
                  <td className="py-2.5 pr-4 font-semibold text-[#182342]">
                    {c.patientName}
                  </td>
                  <td className="py-2.5 pr-4 text-[#44537A]">{c.doctorName}</td>
                  <td className="py-2.5 pr-4 text-[#182342]">{c.diagnosis}</td>
                  <td className="py-2.5 pr-4 text-xs">
                    <span className="font-semibold text-[#5C70A4]">
                      {c.prescription.length} item(s)
                    </span>
                    {c.pharmacyStatus && (
                      <div className="text-[11px] text-[#44537A]">
                        {c.pharmacyStatus}
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 text-right whitespace-nowrap space-x-1.5">
                    {isDoctor && (
                      <button
                        type="button"
                        onClick={() => startEdit(c)}
                        className="skyfall-btn-blush inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>Edit</span>
                      </button>
                    )}
                    {isPharmacist &&
                      c.prescription.length > 0 &&
                      c.pharmacyStatus === "Pending Verification" && (
                        <button
                          type="button"
                          onClick={() => handlePharmacyVerify(c.id)}
                          className="skyfall-btn-primary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          <span>Verify Rx</span>
                        </button>
                      )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
