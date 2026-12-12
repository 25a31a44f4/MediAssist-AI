"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Download,
  FileSpreadsheet,
  FlaskConical,
  IndianRupee,
  Pill,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
  Smartphone,
  Wallet,
  X,
} from "lucide-react";
import StatCard from "@/components/StatCard";
import { apiRequest, type WorkspacePayload } from "@/lib/api-client";
import { INDIAN_HOSPITAL_INFO } from "@/lib/demo-data";
import { isSectionAllowedForRole } from "@/lib/rbac";
import {
  downloadTextDocument,
  formatDateTimeIST,
  formatINR,
} from "@/lib/utils";
import type {
  BillingInvoice,
  IndianPaymentMethod,
  MediAssistState,
  NavSectionId,
  StaffProfile,
} from "@/types/index";

interface BillingManagementProps {
  state: MediAssistState;
  token: string;
  currentUser: StaffProfile;
  onNavigate: (section: NavSectionId) => void;
  onWorkspaceSync: (payload: WorkspacePayload) => void;
}

const INDIAN_PAYMENT_METHODS: {
  id: IndianPaymentMethod;
  label: string;
  hint: string;
}[] = [
  { id: "UPI", label: "UPI", hint: "BHIM / Any UPI ID" },
  { id: "Google Pay", label: "Google Pay", hint: "GPay UPI" },
  { id: "PhonePe", label: "PhonePe", hint: "PhonePe UPI" },
  { id: "QR Code", label: "QR Code", hint: "Scan BharatQR / UPI" },
  { id: "Debit Card", label: "Debit Card", hint: "RuPay / Visa / MC" },
  { id: "Credit Card", label: "Credit Card", hint: "Visa / Mastercard" },
  { id: "Cash", label: "Cash", hint: "Hospital Counter" },
];

export default function BillingManagement({
  state,
  token,
  currentUser,
  onNavigate,
  onWorkspaceSync,
}: BillingManagementProps) {
  const canCreateInvoice =
    currentUser.role === "Admin" || currentUser.role === "Pharmacist";

  const [patientId, setPatientId] = useState(
    currentUser.patientId ?? state.patients[0]?.id ?? ""
  );
  const [syncFromRecords, setSyncFromRecords] = useState(true);
  const [consultationCharge, setConsultationCharge] = useState("800");
  const [labCharge, setLabCharge] = useState("650");
  const [medicineCharge, setMedicineCharge] = useState("320");
  const [discountAmount, setDiscountAmount] = useState("0");
  const [paymentMethod, setPaymentMethod] =
    useState<IndianPaymentMethod>("UPI");
  const [notes, setNotes] = useState(
    "Outpatient consultation, diagnostics & pharmacy (Demo)"
  );
  const [previewInvoice, setPreviewInvoice] = useState<BillingInvoice | null>(
    null
  );
  const [statusFilter, setStatusFilter] = useState<
    "All" | "Paid" | "Pending" | "Failed"
  >("All");
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const unbilledPreview = useMemo(() => {
    const consults = state.consultations.filter(
      (c) => c.patientId === patientId && !c.billedInvoiceId
    );
    const labs = state.labTests.filter(
      (l) => l.patientId === patientId && !l.billedInvoiceId
    );
    const dispenses = state.dispenseLogs.filter(
      (d) => d.patientId === patientId && !d.billedInvoiceId
    );

    const consultFee = consults.reduce((sum, c) => {
      const doc = state.doctors.find(
        (d) => d.id === c.doctorId || d.name === c.doctorName
      );
      return sum + (doc?.consultationFee ?? 700);
    }, 0);
    const labFee = labs.reduce((sum, l) => sum + l.charge, 0);
    const medFee = dispenses.reduce((sum, d) => sum + d.totalCharge, 0);

    return {
      consultCount: consults.length,
      labCount: labs.length,
      dispenseCount: dispenses.length,
      consultFee,
      labFee,
      medFee,
      hasUnbilled:
        consults.length > 0 || labs.length > 0 || dispenses.length > 0,
    };
  }, [
    state.consultations,
    state.labTests,
    state.dispenseLogs,
    state.doctors,
    patientId,
  ]);

  const applyUnbilledAmounts = () => {
    setConsultationCharge(String(unbilledPreview.consultFee));
    setLabCharge(String(unbilledPreview.labFee));
    setMedicineCharge(String(unbilledPreview.medFee));
  };

  const totalCollected = state.billing
    .filter((b) => b.paymentStatus === "Paid")
    .reduce((sum, b) => sum + b.totalAmount, 0);
  const pendingReceivables = state.billing
    .filter((b) => b.paymentStatus === "Pending")
    .reduce((sum, b) => sum + b.totalAmount, 0);
  const failedCount = state.billing.filter(
    (b) => b.paymentStatus === "Failed"
  ).length;

  const activeConsult = syncFromRecords && unbilledPreview.hasUnbilled
    ? unbilledPreview.consultFee
    : Number(consultationCharge) || 0;
  const activeLab = syncFromRecords && unbilledPreview.hasUnbilled
    ? unbilledPreview.labFee
    : Number(labCharge) || 0;
  const activeMed = syncFromRecords && unbilledPreview.hasUnbilled
    ? unbilledPreview.medFee
    : Number(medicineCharge) || 0;

  const grossSubtotal = activeConsult + activeLab + activeMed;
  const safeDiscount = Math.min(
    grossSubtotal,
    Math.max(0, Number(discountAmount) || 0)
  );
  const computedTotal = Math.max(0, grossSubtotal - safeDiscount);

  const visibleInvoices =
    statusFilter === "All"
      ? state.billing
      : state.billing.filter((b) => b.paymentStatus === statusFilter);

  const handleGenerateBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreateInvoice || !patientId) return;
    setToast(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<
        WorkspacePayload & { invoice: BillingInvoice }
      >("/api/billing", {
        method: "POST",
        token,
        body: {
          patientId,
          consultationCharge: Math.max(0, Number(consultationCharge) || 0),
          labCharge: Math.max(0, Number(labCharge) || 0),
          medicineCharge: Math.max(0, Number(medicineCharge) || 0),
          discountAmount: safeDiscount,
          paymentMethod,
          notes: notes.trim() || undefined,
          syncFromRecords,
        },
      });
      onWorkspaceSync(res);
      setPreviewInvoice(res.invoice);
      setToast({
        type: "success",
        text: `Invoice ${res.invoice.invoiceNumber} (${formatINR(
          res.invoice.totalAmount
        )}) generated in DEMO MODE.`,
      });
    } catch (err) {
      setToast({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to generate bill.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const updatePaymentStatus = async (
    invoiceId: string,
    status: BillingInvoice["paymentStatus"],
    methodOverride?: IndianPaymentMethod
  ) => {
    setToast(null);
    try {
      const res = await apiRequest<WorkspacePayload>("/api/billing", {
        method: "PATCH",
        token,
        body: {
          id: invoiceId,
          paymentStatus: status,
          paymentMethod: methodOverride,
        },
      });
      onWorkspaceSync(res);
      const updated = res.workspace.billing.find((b) => b.id === invoiceId);
      if (updated && previewInvoice?.id === invoiceId) {
        setPreviewInvoice(updated);
      }
      setToast({
        type: "success",
        text: `DEMO MODE: Simulated payment status updated to ${status} (${
          updated?.transactionRef ?? "DEMO"
        }).`,
      });
    } catch (err) {
      setToast({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Unable to update payment status.",
      });
    }
  };

  const downloadInvoiceText = (inv: BillingInvoice) => {
    downloadTextDocument(
      `${inv.invoiceNumber}.txt`,
      `${INDIAN_HOSPITAL_INFO.name.toUpperCase()}
${INDIAN_HOSPITAL_INFO.address}
Phone: ${INDIAN_HOSPITAL_INFO.phone} | GSTIN: ${INDIAN_HOSPITAL_INFO.gstin}
------------------------------------------------------------
DEMO MODE INVOICE (Simulated prototype — no real money transfer)
Invoice Number   : ${inv.invoiceNumber}
Issued Date (IST): ${formatDateTimeIST(inv.issuedAt)}
Patient          : ${inv.patientName} (${inv.patientId})
Payment Method   : ${inv.paymentMethod}
Payment Status   : ${inv.paymentStatus}
Demo Txn Ref     : ${inv.transactionRef ?? "DEMO-TXN"}

Itemized Charges (INR):
- Consultation Fee       : ${formatINR(inv.consultationCharge)}
- Laboratory Diagnostics : ${formatINR(inv.labCharge)}
- Pharmacy & Medicines   : ${formatINR(inv.medicineCharge)}
- Discount Applied       : -${formatINR(inv.discountAmount ?? 0)}
------------------------------------------------------------
Total Amount Payable     : ${formatINR(inv.totalAmount)}

Notes: ${inv.notes ?? "Standard outpatient demo invoice"}`
    );
  };

  return (
    <div className="space-y-6">
      {/* Module 06 Subpage Switcher */}
      <div className="skyfall-glass rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {isSectionAllowedForRole(currentUser.role, "lab") && (
            <button
              type="button"
              onClick={() => onNavigate("lab")}
              className="flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold bg-white/75 text-[#182342] hover:bg-[#FFCDCD]/55 whitespace-nowrap shrink-0"
            >
              <FlaskConical className="h-4 w-4" />
              <span>Laboratory Management</span>
            </button>
          )}
          {isSectionAllowedForRole(currentUser.role, "pharmacy") && (
            <button
              type="button"
              onClick={() => onNavigate("pharmacy")}
              className="flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold bg-white/75 text-[#182342] hover:bg-[#FFCDCD]/55 whitespace-nowrap shrink-0"
            >
              <Pill className="h-4 w-4" />
              <span>Pharmacy Management</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate("billing")}
            className="flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold bg-[#5C70A4] text-white shadow-sm whitespace-nowrap shrink-0"
          >
            <Receipt className="h-4 w-4" />
            <span>Billing Management</span>
          </button>
        </div>

        <span className="text-xs font-bold text-[#9E3545]">
          DEMO MODE · INR Billing & Indian Payments (No Live Gateway)
        </span>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Total Invoices"
          value={state.billing.length}
          trend="Billing Ledger"
          icon={FileSpreadsheet}
          onClick={() => setStatusFilter("All")}
        />
        <StatCard
          label="Paid Total (INR)"
          value={formatINR(totalCollected)}
          trend="Paid Bills"
          icon={IndianRupee}
          onClick={() => setStatusFilter("Paid")}
        />
        <StatCard
          label="Pending Receivables"
          value={formatINR(pendingReceivables)}
          trend="Awaiting Payment"
          icon={Receipt}
          onClick={() => setStatusFilter("Pending")}
        />
        <StatCard
          label="Failed Transactions"
          value={failedCount}
          trend="Retry Available"
          icon={AlertTriangle}
          onClick={() => setStatusFilter("Failed")}
        />
      </div>

      {/* Demo Payment Gateway Notice */}
      <div className="rounded-2xl bg-[#FFCDCD]/45 border border-[#9E3545]/25 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold text-[#182342]">
          DEMO MODE: Simulated Indian payment flows (UPI, Google Pay, PhonePe,
          QR Code, Cards, Cash). No real money transfer occurs — Razorpay /
          live payment gateway API keys and backend webhook secrets are not
          configured.
        </span>
      </div>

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

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Generate Bill Form (Admin / Pharmacist) */}
        {canCreateInvoice && (
          <section className="xl:col-span-4 skyfall-glass-secondary rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="skyfall-icon-chip flex h-9 w-9 items-center justify-center rounded-xl">
                <IndianRupee className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#182342]">
                  Generate INR Invoice
                </h2>
                <p className="text-xs text-[#44537A]">
                  Pull unbilled consultation, lab & pharmacy charges in ₹
                </p>
              </div>
            </div>

            <form onSubmit={handleGenerateBill} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#182342] mb-1">
                  Patient
                </label>
                <select
                  value={patientId}
                  onChange={(e) => setPatientId(e.target.value)}
                  className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
                >
                  {state.patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName} ({p.id})
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-xl bg-[#EDF1FA] border border-white p-3 space-y-1.5 text-[11px]">
                <label className="flex items-center justify-between gap-2 font-bold text-[#182342] cursor-pointer">
                  <span className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={syncFromRecords}
                      onChange={(e) => setSyncFromRecords(e.target.checked)}
                    />
                    <span>Auto-pull unbilled clinical charges</span>
                  </span>
                  {unbilledPreview.hasUnbilled && (
                    <button
                      type="button"
                      onClick={applyUnbilledAmounts}
                      className="text-[#5C70A4] inline-flex items-center gap-1 font-semibold"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Load</span>
                    </button>
                  )}
                </label>
                <div className="text-[#44537A]">
                  {unbilledPreview.hasUnbilled ? (
                    <span>
                      Unbilled: {unbilledPreview.consultCount} consult(s) (
                      {formatINR(unbilledPreview.consultFee)}) ·{" "}
                      {unbilledPreview.labCount} lab(s) (
                      {formatINR(unbilledPreview.labFee)}) ·{" "}
                      {unbilledPreview.dispenseCount} Rx dispense(s) (
                      {formatINR(unbilledPreview.medFee)})
                    </span>
                  ) : (
                    <span>
                      No unbilled clinical items found — using manual INR
                      charges below.
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-[#182342] mb-1">
                    Consultation (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    disabled={syncFromRecords && unbilledPreview.hasUnbilled}
                    value={
                      syncFromRecords && unbilledPreview.hasUnbilled
                        ? unbilledPreview.consultFee
                        : consultationCharge
                    }
                    onChange={(e) => setConsultationCharge(e.target.value)}
                    className="font-mono-num w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-2.5 py-2 text-xs text-[#182342] disabled:opacity-70"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#182342] mb-1">
                    Laboratory (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    disabled={syncFromRecords && unbilledPreview.hasUnbilled}
                    value={
                      syncFromRecords && unbilledPreview.hasUnbilled
                        ? unbilledPreview.labFee
                        : labCharge
                    }
                    onChange={(e) => setLabCharge(e.target.value)}
                    className="font-mono-num w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-2.5 py-2 text-xs text-[#182342] disabled:opacity-70"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#182342] mb-1">
                    Pharmacy (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    disabled={syncFromRecords && unbilledPreview.hasUnbilled}
                    value={
                      syncFromRecords && unbilledPreview.hasUnbilled
                        ? unbilledPreview.medFee
                        : medicineCharge
                    }
                    onChange={(e) => setMedicineCharge(e.target.value)}
                    className="font-mono-num w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-2.5 py-2 text-xs text-[#182342] disabled:opacity-70"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#182342] mb-1">
                    Discount (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(e.target.value)}
                    className="font-mono-num w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-2.5 py-2 text-xs text-[#182342]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#182342] mb-1.5">
                  Indian Payment Method
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {INDIAN_PAYMENT_METHODS.map((pm) => {
                    const selected = paymentMethod === pm.id;
                    return (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setPaymentMethod(pm.id)}
                        className={`rounded-xl px-2.5 py-2 text-left border text-[11px] transition-colors ${
                          selected
                            ? "bg-[#5C70A4] text-white border-[#5C70A4]"
                            : "bg-white/85 text-[#182342] border-white hover:bg-[#FFCDCD]/45"
                        }`}
                      >
                        <div className="font-bold">{pm.label}</div>
                        <div
                          className={`text-[10px] ${
                            selected ? "text-[#FFCDCD]" : "text-[#44537A]"
                          }`}
                        >
                          {pm.hint}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#182342] mb-1">
                  Billing Notes
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
                />
              </div>

              <div className="flex items-center justify-between rounded-xl bg-white/80 border border-white px-3.5 py-2.5">
                <span className="text-xs font-semibold text-[#44537A]">
                  Net Payable (INR)
                </span>
                <span className="font-mono-num text-lg font-bold text-[#182342]">
                  {formatINR(computedTotal)}
                </span>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="skyfall-btn-primary w-full rounded-xl py-2.5 text-sm font-semibold disabled:opacity-50"
              >
                {submitting ? "Generating..." : "Create INR Invoice (Demo)"}
              </button>
            </form>
          </section>
        )}

        {/* Billing & Payment History Table */}
        <section
          className={`${
            canCreateInvoice ? "xl:col-span-8" : "xl:col-span-12"
          } skyfall-glass rounded-2xl p-5 space-y-4`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#182342]">
                {currentUser.role === "Patient"
                  ? "My Invoices & Payment History"
                  : "INR Invoices & Payment History"}
              </h2>
              <p className="text-xs text-[#44537A]">
                DD-MM-YYYY · IST timestamps · Simulated Indian payment outcomes
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(["All", "Paid", "Pending", "Failed"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    statusFilter === st
                      ? "bg-[#5C70A4] text-white"
                      : "bg-white/70 text-[#44537A] hover:bg-[#FFCDCD]/45"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#5C70A4]/15 text-[11px] font-semibold text-[#44537A]">
                  <th className="py-2.5 pr-3">Invoice (IST)</th>
                  <th className="py-2.5 pr-3">Patient</th>
                  <th className="py-2.5 pr-3">Method</th>
                  <th className="py-2.5 pr-3 text-right">Breakdown (₹)</th>
                  <th className="py-2.5 pr-3 text-right">Total</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#5C70A4]/10 text-xs">
                {visibleInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-white/45">
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <div className="font-mono-num font-bold text-[#5C70A4]">
                        {inv.invoiceNumber}
                      </div>
                      <div className="font-mono-num text-[10px] text-[#44537A]">
                        {formatDateTimeIST(inv.issuedAt)}
                      </div>
                    </td>
                    <td className="py-3 pr-3 font-semibold text-[#182342]">
                      {inv.patientName}
                    </td>
                    <td className="py-3 pr-3 text-[#182342] whitespace-nowrap">
                      {inv.paymentMethod}
                    </td>
                    <td className="py-3 pr-3 text-right font-mono-num text-[11px] text-[#44537A] whitespace-nowrap">
                      C:{formatINR(inv.consultationCharge)} · L:
                      {formatINR(inv.labCharge)} · P:
                      {formatINR(inv.medicineCharge)}
                    </td>
                    <td className="py-3 pr-3 text-right font-mono-num font-bold text-[#182342]">
                      {formatINR(inv.totalAmount)}
                    </td>
                    <td className="py-3 pr-3">
                      <span
                        className={`inline-block rounded-lg px-2 py-0.5 text-[11px] font-semibold ${
                          inv.paymentStatus === "Paid"
                            ? "bg-[#EDF1FA] text-[#5C70A4]"
                            : inv.paymentStatus === "Failed"
                            ? "bg-[#9E3545] text-white"
                            : "bg-[#FFCDCD] text-[#9E3545]"
                        }`}
                      >
                        {inv.paymentStatus}
                      </span>
                    </td>
                    <td className="py-3 text-right whitespace-nowrap space-x-1.5">
                      {inv.paymentStatus !== "Paid" && (
                        <button
                          type="button"
                          onClick={() => updatePaymentStatus(inv.id, "Paid")}
                          className="skyfall-btn-primary rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                        >
                          Simulate Paid
                        </button>
                      )}
                      {inv.paymentStatus === "Pending" && (
                        <button
                          type="button"
                          onClick={() => updatePaymentStatus(inv.id, "Failed")}
                          className="rounded-lg bg-white border border-[#9E3545]/30 px-2 py-1 text-[11px] font-semibold text-[#9E3545] hover:bg-[#FFCDCD]/45"
                        >
                          Fail
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPreviewInvoice(inv)}
                        className="skyfall-btn-blush rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                      >
                        Invoice
                      </button>
                    </td>
                  </tr>
                ))}
                {visibleInvoices.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-8 text-center text-xs text-[#44537A]"
                    >
                      No invoices found for the selected filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Digital Indian Hospital Invoice Preview Modal */}
      {previewInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#182342]/45 p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl border border-[#FFCDCD] space-y-4">
            <div className="flex items-start justify-between border-b border-[#5C70A4]/15 pb-3">
              <div>
                <div className="text-[11px] font-bold tracking-wide text-[#5C70A4]">
                  {INDIAN_HOSPITAL_INFO.name.toUpperCase()}
                </div>
                <p className="text-[11px] text-[#44537A]">
                  {INDIAN_HOSPITAL_INFO.address} · {INDIAN_HOSPITAL_INFO.phone}
                </p>
                <h3 className="font-mono-num text-lg font-bold text-[#182342] mt-1">
                  {previewInvoice.invoiceNumber}
                </h3>
                <p className="font-mono-num text-xs text-[#44537A]">
                  {formatDateTimeIST(previewInvoice.issuedAt)} ·{" "}
                  {previewInvoice.patientName} ({previewInvoice.patientId})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewInvoice(null)}
                className="rounded-lg p-1 text-[#44537A] hover:bg-[#FFCDCD]/45"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[#FFCDCD]/40 border border-[#9E3545]/25 px-3 py-2 text-[11px] font-semibold text-[#9E3545]">
              DEMO MODE: Simulated Indian payment receipt — not an actual bank
              or UPI transfer.
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1.5 border-b border-[#5C70A4]/10">
                <span className="text-[#44537A]">Doctor Consultation Fee</span>
                <span className="font-mono-num font-semibold text-[#182342]">
                  {formatINR(previewInvoice.consultationCharge)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#5C70A4]/10">
                <span className="text-[#44537A]">Laboratory Diagnostics</span>
                <span className="font-mono-num font-semibold text-[#182342]">
                  {formatINR(previewInvoice.labCharge)}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#5C70A4]/10">
                <span className="text-[#44537A]">Pharmacy & Medications</span>
                <span className="font-mono-num font-semibold text-[#182342]">
                  {formatINR(previewInvoice.medicineCharge)}
                </span>
              </div>
              {(previewInvoice.discountAmount ?? 0) > 0 && (
                <div className="flex justify-between py-1.5 border-b border-[#5C70A4]/10">
                  <span className="text-[#44537A]">Discount Applied</span>
                  <span className="font-mono-num font-semibold text-[#5C70A4]">
                    -{formatINR(previewInvoice.discountAmount ?? 0)}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-2 text-sm font-bold text-[#182342]">
                <span>Total Amount (INR)</span>
                <span className="font-mono-num">
                  {formatINR(previewInvoice.totalAmount)}
                </span>
              </div>
            </div>

            {/* Payment Method & Simulated QR / UPI Status */}
            <div className="rounded-xl bg-[#EDF1FA] p-3.5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#44537A] flex items-center gap-1.5">
                  {previewInvoice.paymentMethod === "QR Code" ? (
                    <QrCode className="h-4 w-4 text-[#5C70A4]" />
                  ) : previewInvoice.paymentMethod === "Debit Card" ||
                    previewInvoice.paymentMethod === "Credit Card" ? (
                    <CreditCard className="h-4 w-4 text-[#5C70A4]" />
                  ) : previewInvoice.paymentMethod === "Cash" ? (
                    <Wallet className="h-4 w-4 text-[#5C70A4]" />
                  ) : (
                    <Smartphone className="h-4 w-4 text-[#5C70A4]" />
                  )}
                  <span>
                    {previewInvoice.paymentMethod} ·{" "}
                    <span className="font-mono-num">
                      {previewInvoice.transactionRef ?? "DEMO-TXN"}
                    </span>
                  </span>
                </span>
                <span
                  className={`font-bold ${
                    previewInvoice.paymentStatus === "Failed"
                      ? "text-[#9E3545]"
                      : "text-[#5C70A4]"
                  }`}
                >
                  {previewInvoice.paymentStatus}
                </span>
              </div>

              {(previewInvoice.paymentMethod === "UPI" ||
                previewInvoice.paymentMethod === "Google Pay" ||
                previewInvoice.paymentMethod === "PhonePe" ||
                previewInvoice.paymentMethod === "QR Code") && (
                <div className="flex items-center gap-3 rounded-lg bg-white/85 p-2.5 border border-white">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[#5C70A4]/10 text-[#5C70A4]">
                    <QrCode className="h-7 w-7" />
                  </div>
                  <div className="text-[11px] text-[#44537A]">
                    <div className="font-bold text-[#182342]">
                      Demo UPI ID: mediassist.demo@okicici
                    </div>
                    <div>
                      Scan QR or choose Simulate Paid / Failed below to test
                      workflow.
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    updatePaymentStatus(previewInvoice.id, "Paid")
                  }
                  className="skyfall-btn-primary rounded-lg px-3 py-1.5 text-[11px] font-semibold"
                >
                  Simulate Paid (Demo)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updatePaymentStatus(previewInvoice.id, "Failed")
                  }
                  className="rounded-lg bg-white border border-[#9E3545]/30 px-3 py-1.5 text-[11px] font-semibold text-[#9E3545]"
                >
                  Simulate Failed
                </button>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-xl bg-[#EDF1FA] px-3.5 py-2 text-xs font-semibold text-[#182342] hover:bg-[#FFCDCD]/55 inline-flex items-center gap-1.5"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print</span>
              </button>
              <button
                type="button"
                onClick={() => downloadInvoiceText(previewInvoice)}
                className="skyfall-btn-primary rounded-xl px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Invoice</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
