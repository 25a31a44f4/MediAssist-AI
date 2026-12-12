"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FlaskConical,
  PackagePlus,
  Pill,
  Receipt,
  RefreshCw,
  Search,
} from "lucide-react";
import StatCard from "@/components/StatCard";
import { apiRequest, type WorkspacePayload } from "@/lib/api-client";
import { isSectionAllowedForRole } from "@/lib/rbac";
import {
  formatDateDDMMYYYY,
  formatDateTimeIST,
  formatINR,
  getExpiryStatus,
} from "@/lib/utils";
import type {
  MediAssistState,
  NavSectionId,
  PharmacyDispenseRecord,
  PharmacyItem,
  StaffProfile,
} from "@/types/index";

interface PharmacyManagementProps {
  state: MediAssistState;
  token: string;
  currentUser: StaffProfile;
  onNavigate: (section: NavSectionId) => void;
  onWorkspaceSync: (payload: WorkspacePayload) => void;
}

export default function PharmacyManagement({
  state,
  token,
  currentUser,
  onNavigate,
  onWorkspaceSync,
}: PharmacyManagementProps) {
  const canManageBatch =
    currentUser.role === "Pharmacist" || currentUser.role === "Admin";
  const isPharmacist = currentUser.role === "Pharmacist";

  const [search, setSearch] = useState("");
  const [dispensePatientId, setDispensePatientId] = useState(
    state.patients[0]?.id ?? ""
  );
  const [selectedConsultationId, setSelectedConsultationId] = useState("");
  const [dispenseQty, setDispenseQty] = useState("10");

  const [name, setName] = useState("");
  const [category, setCategory] = useState("Cardiovascular");
  const [quantity, setQuantity] = useState("100");
  const [unitPrice, setUnitPrice] = useState("150");
  const [expiryDate, setExpiryDate] = useState("2028-06-30");
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const lowStockItems = useMemo(
    () => state.pharmacy.filter((item) => item.quantity <= item.reorderThreshold),
    [state.pharmacy]
  );

  const expiryAlertItems = useMemo(
    () =>
      state.pharmacy.filter((item) => {
        const st = getExpiryStatus(item.expiryDate);
        return st === "Expired" || st === "Expiring Soon";
      }),
    [state.pharmacy]
  );

  const pendingPrescriptions = useMemo(
    () =>
      state.consultations.filter(
        (c) => c.prescription.length > 0 && c.pharmacyStatus !== "Dispensed"
      ),
    [state.consultations]
  );

  const totalUnits = state.pharmacy.reduce(
    (sum, item) => sum + item.quantity,
    0
  );

  const filteredInventory = state.pharmacy.filter(
    (item) =>
      item.name.toLowerCase().includes(search.toLowerCase()) ||
      item.category.toLowerCase().includes(search.toLowerCase()) ||
      item.batchNumber.toLowerCase().includes(search.toLowerCase())
  );

  const handleAddMedicine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageBatch || !name.trim()) return;
    setToast(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<
        WorkspacePayload & { item: PharmacyItem }
      >("/api/pharmacy", {
        method: "POST",
        token,
        body: {
          action: "add",
          name: name.trim(),
          category,
          quantity: Math.max(1, Number(quantity) || 50),
          unitPrice: Math.max(1, Number(unitPrice) || 120),
          expiryDate,
        },
      });
      onWorkspaceSync(res);
      setName("");
      setToast({
        type: "success",
        text: `${res.item.name} added to pharmacy inventory.`,
      });
    } catch (err) {
      setToast({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to add medicine.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDispense = async (item: PharmacyItem) => {
    if (!isPharmacist) return;
    setToast(null);
    const qty = Math.max(1, Math.floor(Number(dispenseQty) || 1));
    try {
      const res = await apiRequest<
        WorkspacePayload & { dispenseRecord: PharmacyDispenseRecord }
      >("/api/pharmacy", {
        method: "POST",
        token,
        body: {
          action: "dispense",
          pharmacyItemId: item.id,
          patientId: dispensePatientId,
          quantityDispensed: qty,
          consultationId: selectedConsultationId || undefined,
        },
      });
      onWorkspaceSync(res);
      setToast({
        type: "success",
        text: `Dispensed ${qty} unit(s) of ${item.name} to ${res.dispenseRecord.patientName} (${formatINR(
          res.dispenseRecord.totalCharge
        )} synced for billing).`,
      });
    } catch (err) {
      setToast({
        type: "error",
        text: err instanceof Error ? err.message : "Dispense failed.",
      });
    }
  };

  const handleRestock = async (item: PharmacyItem) => {
    if (!canManageBatch) return;
    setToast(null);
    try {
      const res = await apiRequest<WorkspacePayload>("/api/pharmacy", {
        method: "PATCH",
        token,
        body: { id: item.id, addUnits: 100 },
      });
      onWorkspaceSync(res);
      setToast({
        type: "success",
        text: `Restocked +100 units for ${item.name}.`,
      });
    } catch (err) {
      setToast({
        type: "error",
        text: err instanceof Error ? err.message : "Restock failed.",
      });
    }
  };

  const handleVerifyConsultationRx = async (consultationId: string) => {
    if (!isPharmacist) return;
    setToast(null);
    try {
      const res = await apiRequest<WorkspacePayload>("/api/consultations", {
        method: "PATCH",
        token,
        body: { id: consultationId, action: "pharmacy_verify" },
      });
      onWorkspaceSync(res);
      setToast({
        type: "success",
        text: `Consultation Rx ${consultationId} verified by Pharmacist ${currentUser.name}.`,
      });
    } catch (err) {
      setToast({
        type: "error",
        text: err instanceof Error ? err.message : "Verification failed.",
      });
    }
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
          <button
            type="button"
            onClick={() => onNavigate("pharmacy")}
            className="flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold bg-[#5C70A4] text-white shadow-sm whitespace-nowrap shrink-0"
          >
            <Pill className="h-4 w-4" />
            <span>Pharmacy Management</span>
          </button>
          {isSectionAllowedForRole(currentUser.role, "billing") && (
            <button
              type="button"
              onClick={() => onNavigate("billing")}
              className="flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold bg-white/75 text-[#182342] hover:bg-[#FFCDCD]/55 whitespace-nowrap shrink-0"
            >
              <Receipt className="h-4 w-4" />
              <span>Billing Management</span>
            </button>
          )}
        </div>

        <span className="text-xs font-semibold text-[#5C70A4]">
          Module 06 · Stock Control, Expiry Alerts & Pharmacist Dispensing
        </span>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Active Medicine SKUs"
          value={state.pharmacy.length}
          trend="Catalogued Batches"
          icon={Pill}
        />
        <StatCard
          label="Total Stock Units"
          value={totalUnits}
          trend="Dispensary Inventory"
          icon={PackagePlus}
        />
        <StatCard
          label="Low Stock Alerts"
          value={lowStockItems.length}
          trend={lowStockItems.length > 0 ? "Reorder Needed" : "Healthy Levels"}
          icon={AlertTriangle}
        />
        <StatCard
          label="Expiry Alerts (≤90d)"
          value={expiryAlertItems.length}
          trend={
            expiryAlertItems.length > 0 ? "Review Batches" : "All Batches Valid"
          }
          icon={CalendarClock}
        />
      </div>

      {(lowStockItems.length > 0 || expiryAlertItems.length > 0) && (
        <div className="space-y-2">
          {lowStockItems.length > 0 && (
            <div className="rounded-2xl bg-[#FFCDCD]/55 border border-[#9E3545]/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[#9E3545]">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  Low Stock Alert: {lowStockItems.map((i) => i.name).join(", ")}
                </span>
              </div>
              <span className="text-[11px] font-semibold text-[#182342]">
                {canManageBatch
                  ? "Use Restock (+100) in inventory table to replenish"
                  : "Pharmacy reorder recommended"}
              </span>
            </div>
          )}

          {expiryAlertItems.length > 0 && (
            <div className="rounded-2xl bg-[#FFCDCD]/70 border border-[#9E3545]/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[#9E3545]">
                <CalendarClock className="h-4 w-4 shrink-0" />
                <span>
                  Expiry Alert:{" "}
                  {expiryAlertItems
                    .map(
                      (i) =>
                        `${i.name} (${getExpiryStatus(i.expiryDate)}: ${formatDateDDMMYYYY(
                          i.expiryDate
                        )})`
                    )
                    .join(" · ")}
                </span>
              </div>
              <span className="text-[11px] font-semibold text-[#182342]">
                Expired batches cannot be dispensed
              </span>
            </div>
          )}
        </div>
      )}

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

      {/* Doctor Prescriptions Awaiting Pharmacy Verification / Dispensing */}
      {pendingPrescriptions.length > 0 && (
        <section className="skyfall-glass rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-[#5C70A4]" />
              <h2 className="text-sm font-bold text-[#182342]">
                Prescriptions Awaiting Pharmacy Review (
                {pendingPrescriptions.length})
              </h2>
            </div>
            <span className="text-[11px] font-semibold text-[#44537A]">
              Verify digital Rx and link when dispensing
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingPrescriptions.map((con) => (
              <div
                key={con.id}
                className="rounded-xl bg-white/80 border border-white p-3.5 text-xs space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#182342]">
                    {con.patientName} ({con.id})
                  </span>
                  <span className="font-semibold text-[#5C70A4]">
                    {con.pharmacyStatus ?? "Pending Verification"}
                  </span>
                </div>
                <div className="text-[11px] text-[#44537A]">
                  Prescribed by {con.doctorName} ·{" "}
                  {con.prescription
                    .map((m) => `${m.name} ${m.dosage} (${m.frequency})`)
                    .join("; ")}
                </div>
                {isPharmacist && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {con.pharmacyStatus !== "Verified" && (
                      <button
                        type="button"
                        onClick={() => handleVerifyConsultationRx(con.id)}
                        className="skyfall-btn-blush rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                      >
                        Verify Rx
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setDispensePatientId(con.patientId);
                        setSelectedConsultationId(con.id);
                      }}
                      className="skyfall-btn-primary rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                    >
                      Select for Dispense
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Add Medicine & Dispense Target */}
        {canManageBatch && (
          <section className="xl:col-span-4 skyfall-glass-secondary rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="skyfall-icon-chip flex h-9 w-9 items-center justify-center rounded-xl">
                <PackagePlus className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#182342]">
                  Add Inventory Batch
                </h2>
                <p className="text-xs text-[#44537A]">
                  Register medicine stock, INR price & expiry date
                </p>
              </div>
            </div>

            <form onSubmit={handleAddMedicine} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#182342] mb-1">
                  Medicine Name & Strength
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Atorvastatin 20mg (Strip of 15)"
                  className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#182342] mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
                  >
                    <option value="Cardiovascular">Cardiovascular</option>
                    <option value="Endocrine">Endocrine</option>
                    <option value="Antibiotic">Antibiotic</option>
                    <option value="Respiratory">Respiratory</option>
                    <option value="Analgesic">Analgesic</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#182342] mb-1">
                    Initial Qty
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="font-mono-num w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#182342] mb-1">
                    Unit Price (INR ₹)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    className="font-mono-num w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#182342] mb-1">
                    Expiry Date
                  </label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="font-mono-num w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="skyfall-btn-primary w-full rounded-xl py-2.5 text-sm font-semibold disabled:opacity-50"
              >
                {submitting ? "Adding..." : "Add Medicine to Stock"}
              </button>
            </form>

            {isPharmacist && (
              <div className="pt-3 border-t border-[#5C70A4]/15 space-y-2.5">
                <div>
                  <label className="block text-xs font-semibold text-[#182342] mb-1">
                    Active Dispensing Patient
                  </label>
                  <select
                    value={dispensePatientId}
                    onChange={(e) => setDispensePatientId(e.target.value)}
                    className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-2 text-xs text-[#182342]"
                  >
                    {state.patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.fullName} ({p.id})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#182342] mb-1">
                      Dispense Qty
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={dispenseQty}
                      onChange={(e) => setDispenseQty(e.target.value)}
                      className="font-mono-num w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-3 py-1.5 text-xs text-[#182342]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#182342] mb-1">
                      Linked Rx (Opt.)
                    </label>
                    <select
                      value={selectedConsultationId}
                      onChange={(e) => setSelectedConsultationId(e.target.value)}
                      className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/90 px-2.5 py-1.5 text-xs text-[#182342]"
                    >
                      <option value="">Counter Sale</option>
                      {pendingPrescriptions.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.id} ({c.patientName})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Medicine Inventory Table */}
        <section
          className={`${
            canManageBatch ? "xl:col-span-8" : "xl:col-span-12"
          } skyfall-glass rounded-2xl p-5 space-y-4`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#182342]">
                Dispensary Inventory & Expiry Tracker
              </h2>
              <p className="text-xs text-[#44537A]">
                {isPharmacist
                  ? "Dispense verified prescriptions, track expiry & restock batches"
                  : "Live dispensary inventory and expiry status (dispensing restricted to Pharmacist)"}
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="h-3.5 w-3.5 text-[#5C70A4] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search medicine or batch..."
                className="w-full rounded-xl border border-[#5C70A4]/25 bg-white/85 pl-8 pr-3 py-1.5 text-xs text-[#182342]"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#5C70A4]/15 text-[11px] font-semibold text-[#44537A]">
                  <th className="py-2.5 pr-3">Medicine & Batch</th>
                  <th className="py-2.5 pr-3">Expiry</th>
                  <th className="py-2.5 pr-3 text-right">Stock</th>
                  <th className="py-2.5 pr-3 text-right">Unit Price (₹)</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#5C70A4]/10 text-xs">
                {filteredInventory.map((item) => {
                  const isLow = item.quantity <= item.reorderThreshold;
                  const expStatus = getExpiryStatus(item.expiryDate);
                  const isExpired = expStatus === "Expired";
                  const isExpiring = expStatus === "Expiring Soon";
                  return (
                    <tr
                      key={item.id}
                      className={
                        isLow || isExpired || isExpiring
                          ? "bg-[#FFCDCD]/25"
                          : "hover:bg-white/45"
                      }
                    >
                      <td className="py-3 pr-3">
                        <div className="font-bold text-[#182342]">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-[#44537A]">
                          {item.category} · Batch{" "}
                          <span className="font-mono-num">
                            {item.batchNumber}
                          </span>
                          {item.lastDispensedTo
                            ? ` · Last: ${item.lastDispensedTo}`
                            : ""}
                        </div>
                      </td>
                      <td className="py-3 pr-3 font-mono-num whitespace-nowrap">
                        <div className="text-[#182342]">
                          {formatDateDDMMYYYY(item.expiryDate)}
                        </div>
                        <span
                          className={`text-[10px] font-bold ${
                            isExpired || isExpiring
                              ? "text-[#9E3545]"
                              : "text-[#5C70A4]"
                          }`}
                        >
                          {expStatus}
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-right whitespace-nowrap">
                        <span
                          className={`font-mono-num font-bold ${
                            isLow ? "text-[#9E3545]" : "text-[#182342]"
                          }`}
                        >
                          {item.quantity}
                        </span>
                        <span className="block text-[10px] font-semibold text-[#44537A]">
                          {isLow ? "Low Stock" : "Available"}
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-right font-mono-num font-semibold text-[#182342]">
                        {formatINR(item.unitPrice)}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap space-x-1.5">
                        {isPharmacist && (
                          <button
                            type="button"
                            disabled={item.quantity === 0 || isExpired}
                            onClick={() => handleDispense(item)}
                            className="skyfall-btn-primary rounded-lg px-2.5 py-1 text-[11px] font-semibold disabled:opacity-45"
                          >
                            {isExpired
                              ? "Expired"
                              : `Dispense (-${Math.max(
                                  1,
                                  Math.floor(Number(dispenseQty) || 1)
                                )})`}
                          </button>
                        )}
                        {canManageBatch && (
                          <button
                            type="button"
                            onClick={() => handleRestock(item)}
                            className="skyfall-btn-blush rounded-lg px-2.5 py-1 text-[11px] font-semibold inline-flex items-center gap-1"
                          >
                            <RefreshCw className="h-3 w-3" />
                            <span>+100</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Recent Dispensing Ledger */}
      {state.dispenseLogs.length > 0 && (
        <section className="skyfall-glass rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#182342]">
            Recent Pharmacy Dispense Ledger
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#5C70A4]/15 text-[11px] font-semibold text-[#44537A]">
                  <th className="py-2 pr-3">Dispense ID & Time</th>
                  <th className="py-2 pr-3">Patient</th>
                  <th className="py-2 pr-3">Medicine & Qty</th>
                  <th className="py-2 pr-3">Pharmacist</th>
                  <th className="py-2 text-right">Charge (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#5C70A4]/10 text-xs">
                {state.dispenseLogs.slice(0, 8).map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 pr-3 whitespace-nowrap">
                      <span className="font-mono-num font-bold text-[#5C70A4]">
                        {log.id}
                      </span>
                      <div className="font-mono-num text-[10px] text-[#44537A]">
                        {formatDateTimeIST(log.dispensedAt)}
                      </div>
                    </td>
                    <td className="py-2 pr-3 font-semibold text-[#182342]">
                      {log.patientName} ({log.patientId})
                    </td>
                    <td className="py-2 pr-3 text-[#44537A]">
                      {log.quantityDispensed} × {log.medicineName}
                    </td>
                    <td className="py-2 pr-3 text-[#44537A]">
                      {log.dispensedBy}
                    </td>
                    <td className="py-2 text-right font-mono-num font-bold text-[#182342]">
                      {formatINR(log.totalCharge)}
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
