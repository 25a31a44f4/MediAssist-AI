"use client";

import React, { useState } from "react";
import {
  Bell,
  CheckCheck,
  HeartPulse,
  LogOut,
  Menu,
  ShieldCheck,
  User,
} from "lucide-react";
import { getRoleCharacterAvatar } from "@/lib/role-avatars";
import type {
  HospitalNotification,
  NavSectionId,
  StaffProfile,
} from "@/types/index";

interface HeaderProps {
  activeSection: NavSectionId;
  user: StaffProfile | null;
  notifications: HospitalNotification[];
  onMarkNotificationsRead: () => void;
  onOpenMobileMenu: () => void;
  onOpenProfile: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
}

const SECTION_META: Record<NavSectionId, { title: string; subtitle: string }> = {
  dashboard: {
    title: "Healthcare Operations Dashboard",
    subtitle: "Role-scoped workspace across connected clinical modules",
  },
  patients: {
    title: "Patient Registration",
    subtitle: "Module 01 · Patient Registry, Digital Records & Medical History",
  },
  appointments: {
    title: "AI Appointment Scheduling",
    subtitle: "Module 02 · Live Specialist Availability & Slot Conflict Prevention",
  },
  queue: {
    title: "Smart Queue Management",
    subtitle: "Module 03 · Digital Tokens & Live Queue Progression",
  },
  consultation: {
    title: "Doctor Consultation",
    subtitle: "Module 04 · Clinical Examination, Lab History & Digital Prescriptions",
  },
  "ai-prescription": {
    title: "AI Prescription Reader",
    subtitle: "Module 05 · Gemini AI Extraction & Human Verification Workflow",
  },
  "ai-report": {
    title: "AI Medical Report Explainer",
    subtitle: "Module 05 · Plain-Language English & Telugu Report Summaries",
  },
  lab: {
    title: "Laboratory Management",
    subtitle: "Module 06 · Lab Test Orders, Status Tracking & Reports",
  },
  pharmacy: {
    title: "Pharmacy Management",
    subtitle: "Module 06 · Inventory, Expiry Alerts & Pharmacist Dispensing",
  },
  billing: {
    title: "Billing Management",
    subtitle: "Module 06 · Consolidated INR (₹) Invoices & Demo Indian Payments",
  },
  followup: {
    title: "Patient Follow-up",
    subtitle: "Module 07 · Reminders, Next Visit Dates & Patient Feedback",
  },
  bi: {
    title: "Hospital Business Intelligence",
    subtitle: "Module 07 · Live Revenue, Doctor Stats & Operational Analytics",
  },
  settings: {
    title: "Admin Settings & Provisioning",
    subtitle: "Role Credentials, Staff Accounts & Workspace Controls",
  },
  profile: {
    title: "My Profile",
    subtitle: "Authenticated Role Credentials & Access Overview",
  },
};

export default function Header({
  activeSection,
  user,
  notifications,
  onMarkNotificationsRead,
  onOpenMobileMenu,
  onOpenProfile,
  onOpenAuth,
  onLogout,
}: HeaderProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const unreadCount = user ? notifications.filter((n) => !n.read).length : 0;
  const meta = SECTION_META[activeSection];
  const character = user ? getRoleCharacterAvatar(user.role) : null;

  return (
    <header className="sticky top-0 z-20 px-4 sm:px-6 pt-3 pb-2">
      <div className="skyfall-glass rounded-2xl px-4 sm:px-5 py-3 flex items-center justify-between gap-4">
        {/* Left: Mobile Drawer Trigger + Compact Logo + Page Title */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="md:hidden flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#5C70A4] text-white hover:bg-[#46598A] transition-colors"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="md:hidden flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFCDCD] text-[#182342]">
            <HeartPulse className="h-4 w-4" />
          </div>

          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-[#182342] truncate leading-tight">
              {meta.title}
            </h1>
            <p className="text-xs text-[#44537A] truncate hidden sm:block mt-0.5">
              {meta.subtitle}
            </p>
          </div>
        </div>

        {/* Right: Sign In / Sign Up when guest, or Verified Role Session + Alerts + Profile + Sign Out */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          {!user ? (
            <button
              type="button"
              onClick={onOpenAuth}
              className="skyfall-btn-primary flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 shadow-xs"
            >
              <User className="h-3.5 w-3.5" />
              <span>Sign In / Sign Up</span>
            </button>
          ) : (
            <>
              <div className="hidden xl:flex items-center gap-1.5 rounded-xl bg-white/75 px-3 py-1.5 border border-[#5C70A4]/20 text-xs font-semibold text-[#182342]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#5C70A4]" />
                <span>{user.role} Session</span>
              </div>

              {/* Notification Bell */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((prev) => !prev)}
                  aria-label="Open notifications"
                  className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-white/75 border border-white/80 text-[#5C70A4] hover:bg-[#FFCDCD]/55 hover:text-[#182342] transition-colors"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="font-mono-num absolute -top-1 -right-1 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-[#5C70A4] text-[10px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white/95 backdrop-blur-xl border border-[#5C70A4]/20 shadow-xl p-4 z-40">
                    <div className="flex items-center justify-between pb-2.5 border-b border-[#5C70A4]/15">
                      <span className="text-sm font-bold text-[#182342]">
                        Hospital Alerts
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onMarkNotificationsRead();
                          setNotifOpen(false);
                        }}
                        className="flex items-center gap-1 text-xs font-semibold text-[#5C70A4] hover:text-[#182342]"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        <span>Mark all read</span>
                      </button>
                    </div>

                    <div className="mt-2.5 max-h-72 overflow-y-auto divide-y divide-[#5C70A4]/10">
                      {notifications.length === 0 ? (
                        <p className="py-4 text-xs text-[#44537A] text-center">
                          No alerts right now.
                        </p>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n.id}
                            className={`py-2.5 px-2 rounded-lg ${
                              !n.read ? "bg-[#FFCDCD]/25" : ""
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#182342]">
                                {n.title}
                              </span>
                              <span className="text-[11px] text-[#44537A] font-mono-num shrink-0">
                                {n.timestamp}
                              </span>
                            </div>
                            <p className="text-xs text-[#44537A] mt-0.5 leading-relaxed">
                              {n.detail}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Profile Trigger */}
              <button
                type="button"
                onClick={onOpenProfile}
                className="flex items-center gap-2.5 rounded-xl bg-white/75 border border-white/80 pl-1.5 pr-3 py-1 hover:bg-[#FFCDCD]/45 transition-colors text-left"
              >
                <div className="h-10 w-8 shrink-0 overflow-hidden rounded-lg border border-[#FFCDCD] bg-gradient-to-b from-[#FFF2F2] to-[#EEF2FB]">
                  {character && (
                    <img
                      src={character.src}
                      alt={character.alt}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-top"
                    />
                  )}
                </div>
                <div className="hidden sm:block min-w-0">
                  <div className="text-xs font-bold text-[#182342] truncate max-w-[130px]">
                    {user.name}
                  </div>
                  <div className="flex items-center gap-1 text-[11px] font-medium text-[#5C70A4]">
                    <ShieldCheck className="h-3 w-3 shrink-0" />
                    <span>{user.role}</span>
                  </div>
                </div>
              </button>

              {/* Logout / Switch Account Button */}
              <button
                type="button"
                onClick={onLogout}
                className="skyfall-btn-blush flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
