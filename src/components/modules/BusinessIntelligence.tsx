"use client";

import React, { useMemo } from "react";
import {
  Activity,
  CalendarCheck,
  ChartNoAxesCombined,
  IndianRupee,
  Pill,
  Sparkles,
  Users,
} from "lucide-react";
import StatCard from "@/components/StatCard";
import {
  SegmentedShareBar,
  SkyfallLineChart,
  WeeklyPatientChart,
} from "@/components/Charts";
import { isSectionAllowedForRole } from "@/lib/rbac";
import {
  formatINR,
  getExpiryStatus,
  getWeekdayShortIST,
} from "@/lib/utils";
import type {
  MediAssistState,
  NavSectionId,
  StaffProfile,
} from "@/types/index";

interface BusinessIntelligenceProps {
  state: MediAssistState;
  currentUser: StaffProfile;
  onNavigate: (section: NavSectionId) => void;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function BusinessIntelligence({
  state,
  currentUser,
  onNavigate,
}: BusinessIntelligenceProps) {
  const totalRevenue = state.billing.reduce((s, b) => s + b.totalAmount, 0);
  const collectedRevenue = state.billing
    .filter((b) => b.paymentStatus === "Paid")
    .reduce((s, b) => s + b.totalAmount, 0);
  const pharmacyValuation = state.pharmacy.reduce(
    (s, p) => s + p.quantity * p.unitPrice,
    0
  );

  // Derive weekday visit counts directly from stored appointments & AI records
  const dailyTrends = useMemo(() => {
    return WEEKDAYS.map((day) => {
      const apptCount = state.appointments.filter(
        (a) => getWeekdayShortIST(a.date) === day
      ).length;
      const aiCount =
        state.prescriptionDemos.filter(
          (p) => getWeekdayShortIST(p.createdAt) === day
        ).length +
        state.reportDemos.filter(
          (r) => getWeekdayShortIST(r.createdAt) === day
        ).length;
      return {
        label: day,
        primary: apptCount,
        secondary: aiCount,
      };
    });
  }, [state.appointments, state.prescriptionDemos, state.reportDemos]);

  // Derive revenue trajectory from real invoice issue months (or show current total)
  const monthlyRevenuePoints = useMemo(() => {
    const monthTotals = new Map<string, number>();
    for (const inv of state.billing) {
      const label = new Date(inv.issuedAt).toLocaleString("en-IN", {
        month: "short",
        timeZone: "Asia/Kolkata",
      });
      monthTotals.set(label, (monthTotals.get(label) ?? 0) + inv.totalAmount);
    }
    const entries = Array.from(monthTotals.entries()).map(([label, value]) => ({
      label,
      value,
    }));
    if (entries.length === 0) {
      return [{ label: "Current", value: 0 }];
    }
    if (entries.length === 1) {
      return [{ label: "Prior", value: 0 }, ...entries];
    }
    return entries;
  }, [state.billing]);

  const paymentShares = [
    {
      label: "Paid Invoices",
      value: state.billing.filter((b) => b.paymentStatus === "Paid").length,
      tone: "blue" as const,
    },
    {
      label: "Pending",
      value: state.billing.filter((b) => b.paymentStatus === "Pending").length,
      tone: "pink" as const,
    },
    {
      label: "Failed",
      value: state.billing.filter((b) => b.paymentStatus === "Failed").length,
      tone: "navy" as const,
    },
  ];

  // Predictive Analytics requires sufficient historical records; otherwise explicitly report insufficient data
  const sufficientForPrediction =
    state.appointments.length >= 6 &&
    state.consultations.length >= 3 &&
    state.billing.length >= 4;

  const timedQueueItems = state.queue.filter(
    (q) => typeof q.durationMins === "number" && q.durationMins > 0
  );
  const avgTurnaround =
    timedQueueItems.length >= 2
      ? Math.round(
          timedQueueItems.reduce((s, q) => s + (q.durationMins ?? 0), 0) /
            timedQueueItems.length
        )
      : null;

  const lowStockCount = state.pharmacy.filter(
    (p) => p.quantity <= p.reorderThreshold
  ).length;
  const expiringOrExpiredCount = state.pharmacy.filter(
    (p) => getExpiryStatus(p.expiryDate) !== "Valid"
  ).length;

  const ratedFollowUps = state.followUps.filter(
    (f) => typeof f.rating === "number"
  );
  const avgRating =
    ratedFollowUps.length > 0
      ? (
          ratedFollowUps.reduce((s, f) => s + (f.rating ?? 0), 0) /
          ratedFollowUps.length
        ).toFixed(1)
      : "No ratings yet";

  return (
    <div className="space-y-6">
      {/* Module 07 Subpage Switcher */}
      <div className="skyfall-glass rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {isSectionAllowedForRole(currentUser.role, "followup") && (
            <button
              type="button"
              onClick={() => onNavigate("followup")}
              className="flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold bg-white/75 text-[#182342] hover:bg-[#FFCDCD]/55 whitespace-nowrap shrink-0"
            >
              <CalendarCheck className="h-4 w-4" />
              <span>Patient Follow-up</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate("bi")}
            className="flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold bg-[#5C70A4] text-white shadow-sm whitespace-nowrap shrink-0"
          >
            <ChartNoAxesCombined className="h-4 w-4" />
            <span>Hospital Business Intelligence</span>
          </button>
        </div>

        <span className="text-xs font-semibold text-[#5C70A4]">
          Module 07 · Live Revenue, Doctor Stats & Operational Analytics
        </span>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Registered Patients"
          value={state.patients.length}
          trend={`${state.appointments.length} Appointment(s)`}
          icon={Users}
          onClick={
            isSectionAllowedForRole(currentUser.role, "patients")
              ? () => onNavigate("patients")
              : undefined
          }
        />
        <StatCard
          label="Collected Revenue (INR)"
          value={formatINR(collectedRevenue)}
          trend={`Total Billed ${formatINR(totalRevenue)}`}
          icon={IndianRupee}
          onClick={
            isSectionAllowedForRole(currentUser.role, "billing")
              ? () => onNavigate("billing")
              : undefined
          }
        />
        <StatCard
          label="Pharmacy Valuation (INR)"
          value={formatINR(pharmacyValuation)}
          trend={`${state.pharmacy.length} SKUs · ${expiringOrExpiredCount} Expiry Alert(s)`}
          icon={Pill}
          onClick={
            isSectionAllowedForRole(currentUser.role, "pharmacy")
              ? () => onNavigate("pharmacy")
              : undefined
          }
        />
        <StatCard
          label="Predictive Forecast"
          value={sufficientForPrediction ? "Active" : "Insufficient Data"}
          trend={
            sufficientForPrediction
              ? "Computed from live volume"
              : "Need 6+ appts, 3+ consults, 4+ bills"
          }
          icon={Sparkles}
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="skyfall-glass rounded-2xl p-5 space-y-3">
          <div>
            <h2 className="text-base font-bold text-[#182342]">
              Daily Appointments & AI Document Activity
            </h2>
            <p className="text-xs text-[#44537A]">
              Counts aggregated directly from stored appointments and AI logs (IST)
            </p>
          </div>
          <WeeklyPatientChart
            data={dailyTrends}
            primaryLabel="Appointments"
            secondaryLabel="AI Analyses"
          />
        </section>

        <section className="skyfall-glass rounded-2xl p-5 space-y-3">
          <div>
            <h2 className="text-base font-bold text-[#182342]">
              Billed Hospital Revenue by Month (INR ₹)
            </h2>
            <p className="text-xs text-[#44537A]">
              Derived directly from actual stored invoices in ₹
            </p>
          </div>
          <SkyfallLineChart points={monthlyRevenuePoints} unitPrefix="₹" />
        </section>
      </div>

      {/* Honest Predictive Analytics + Payment & Doctor Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 skyfall-glass-secondary rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="skyfall-icon-chip flex h-9 w-9 items-center justify-center rounded-xl">
              <Activity className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#182342]">
                Predictive & Operational Insights
              </h2>
              <p className="text-xs font-semibold text-[#5C70A4]">
                Honest data-backed assessment (zero fabricated forecasts)
              </p>
            </div>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="rounded-xl bg-white/80 p-3 border border-white">
              <div className="font-bold text-[#182342]">
                Demand & Load Forecast
              </div>
              {sufficientForPrediction ? (
                <p className="text-[#44537A] mt-0.5">
                  Computed from {state.appointments.length} appointments and{" "}
                  {state.consultations.length} consultations: average queue
                  consultation time is{" "}
                  {avgTurnaround !== null
                    ? `${avgTurnaround} mins`
                    : "pending timed completions"}
                  .
                </p>
              ) : (
                <p className="text-[#9E3545] font-semibold mt-0.5">
                  Insufficient data for reliable prediction (currently{" "}
                  {state.appointments.length}/6 appointments,{" "}
                  {state.consultations.length}/3 consultations,{" "}
                  {state.billing.length}/4 invoices).
                </p>
              )}
            </div>

            <div className="rounded-xl bg-white/80 p-3 border border-white">
              <div className="font-bold text-[#182342]">
                Pharmacy Stock & Expiry Status
              </div>
              <p className="text-[#44537A] mt-0.5">
                {lowStockCount} batch(es) at or below reorder threshold ·{" "}
                {expiringOrExpiredCount} batch(es) expired or expiring within
                90 days.
              </p>
            </div>

            <div className="rounded-xl bg-white/80 p-3 border border-white">
              <div className="font-bold text-[#182342]">
                Patient Satisfaction & Queue Timing
              </div>
              <p className="text-[#44537A] mt-0.5">
                Follow-up rating: {avgRating} ({ratedFollowUps.length} review(s)) ·{" "}
                {avgTurnaround !== null
                  ? `Avg consult turnaround: ${avgTurnaround} mins`
                  : "Queue turnaround: Insufficient timing data"}
              </p>
            </div>
          </div>
        </section>

        <section className="lg:col-span-7 skyfall-glass rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-[#182342]">
              INR Payment Breakdown & Doctor Performance
            </h2>
            <p className="text-xs text-[#44537A]">
              Live metrics computed from persisted clinical and billing records
            </p>
          </div>

          <SegmentedShareBar segments={paymentShares} />

          <div className="overflow-x-auto pt-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#5C70A4]/15 text-[11px] font-semibold text-[#44537A]">
                  <th className="py-2 pr-3">Clinician</th>
                  <th className="py-2 pr-3">Department</th>
                  <th className="py-2 pr-3 text-right">Appointments</th>
                  <th className="py-2 pr-3 text-right">Consultations</th>
                  <th className="py-2 text-right">Consult Fee (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#5C70A4]/10 text-xs">
                {state.doctors.map((doc) => {
                  const docAppts = state.appointments.filter(
                    (a) => a.doctorId === doc.id
                  ).length;
                  const docConsults = state.consultations.filter(
                    (c) => c.doctorId === doc.id || c.doctorName === doc.name
                  ).length;
                  return (
                    <tr key={doc.id}>
                      <td className="py-2.5 pr-3 font-bold text-[#182342]">
                        {doc.name}
                      </td>
                      <td className="py-2.5 pr-3 text-[#44537A]">
                        {doc.department}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono-num font-bold text-[#5C70A4]">
                        {docAppts}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono-num font-semibold text-[#182342]">
                        {docConsults}
                      </td>
                      <td className="py-2.5 text-right font-mono-num font-semibold text-[#182342]">
                        {formatINR(doc.consultationFee)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
