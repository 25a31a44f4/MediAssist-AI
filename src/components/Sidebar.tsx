"use client";

import React, { useState } from "react";
import {
  BrainCircuit,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronDown,
  ChevronRight,
  HeartPulse,
  Hospital,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Settings,
  Stethoscope,
  UserCircle,
  UserPlus,
  X,
} from "lucide-react";
import { isSectionAllowedForRole } from "@/lib/rbac";
import type { NavSectionId, UserRole } from "@/types/index";

interface SidebarProps {
  userRole: UserRole | null;
  activeSection: NavSectionId;
  onNavigate: (section: NavSectionId) => void;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface SubItem {
  id: NavSectionId;
  label: string;
}

interface ModuleNavItem {
  code: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  target?: NavSectionId;
  subpages?: SubItem[];
}

const SEVEN_MODULES: ModuleNavItem[] = [
  {
    code: "01",
    label: "Patient Registration",
    icon: UserPlus,
    target: "patients",
  },
  {
    code: "02",
    label: "AI Appointment Scheduling",
    icon: CalendarDays,
    target: "appointments",
  },
  {
    code: "03",
    label: "Smart Queue Management",
    icon: ListOrdered,
    target: "queue",
  },
  {
    code: "04",
    label: "Doctor Consultation",
    icon: Stethoscope,
    target: "consultation",
  },
  {
    code: "05",
    label: "MediAssist AI",
    icon: BrainCircuit,
    subpages: [
      { id: "ai-prescription", label: "AI Prescription Reader" },
      { id: "ai-report", label: "AI Medical Report Explainer" },
    ],
  },
  {
    code: "06",
    label: "Integrated Laboratory, Pharmacy & Billing Management",
    icon: Hospital,
    subpages: [
      { id: "lab", label: "Laboratory Management" },
      { id: "pharmacy", label: "Pharmacy Management" },
      { id: "billing", label: "Billing Management" },
    ],
  },
  {
    code: "07",
    label: "Patient Follow-up & Hospital Business Intelligence",
    icon: ChartNoAxesCombined,
    subpages: [
      { id: "followup", label: "Patient Follow-up" },
      { id: "bi", label: "Hospital Business Intelligence" },
    ],
  },
];

export default function Sidebar({
  userRole,
  activeSection,
  onNavigate,
  onLogout,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const [expandedModules, setExpandedModules] = useState<
    Record<string, boolean>
  >({
    "05": true,
    "06": true,
    "07": false,
  });

  const visibleModules = userRole
    ? SEVEN_MODULES.map((mod) => {
        if (mod.target) {
          return isSectionAllowedForRole(userRole, mod.target) ? mod : null;
        }
        if (mod.subpages) {
          const allowedSubs = mod.subpages.filter((sub) =>
            isSectionAllowedForRole(userRole, sub.id)
          );
          if (allowedSubs.length === 0) return null;
          return { ...mod, subpages: allowedSubs };
        }
        return null;
      }).filter((m): m is ModuleNavItem => m !== null)
    : SEVEN_MODULES;

  const handleModuleClick = (mod: ModuleNavItem) => {
    if (mod.target) {
      onNavigate(mod.target);
      onCloseMobile();
      return;
    }
    if (mod.subpages && mod.subpages.length > 0) {
      const inSub = mod.subpages.some((s) => s.id === activeSection);
      setExpandedModules((prev) => ({
        ...prev,
        [mod.code]: !prev[mod.code],
      }));
      if (!inSub) {
        onNavigate(mod.subpages[0].id);
        onCloseMobile();
      }
    }
  };

  const handleSubNavigate = (id: NavSectionId) => {
    onNavigate(id);
    onCloseMobile();
  };

  const sidebarBody = (
    <aside
      aria-label="Primary Healthcare Sidebar"
      className="skyfall-sidebar flex min-h-full w-full flex-col justify-between text-white select-none"
    >
      <div>
        {/* Top Branding */}
        <div className="flex items-center justify-between px-4 pt-4 pb-3.5 border-b border-white/20">
          <button
            type="button"
            onClick={() => handleSubNavigate("dashboard")}
            className="flex items-center gap-3 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFCDCD] rounded-xl p-1"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFCDCD] text-[#182342] transition-transform duration-200 group-hover:scale-105">
              <HeartPulse className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-wide text-white leading-tight">
                MEDIASSIST AI
              </div>
              <div className="text-[11px] text-white/85 font-medium leading-tight mt-0.5">
                All-in-One Healthcare Platform
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            className="md:hidden rounded-lg p-1.5 text-white hover:bg-white/15"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Dashboard Overview */}
        <div className="px-3 pt-3 pb-2">
          <button
            type="button"
            onClick={() => handleSubNavigate("dashboard")}
            className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors duration-150 ${
              activeSection === "dashboard"
                ? "bg-[#FFCDCD] text-[#182342]"
                : "text-white hover:bg-white/15"
            }`}
          >
            <LayoutDashboard
              className={`h-4 w-4 shrink-0 ${
                activeSection === "dashboard" ? "text-[#182342]" : "text-white"
              }`}
            />
            <span>{userRole ? `${userRole} Dashboard` : "Overview Dashboard"}</span>
          </button>
        </div>

        <div className="mx-3 my-1 h-px bg-white/20" />

        {/* Role-Filtered Seven Main Modules */}
        <nav className="px-3 py-2 space-y-1.5">
          {visibleModules.map((mod) => {
            const Icon = mod.icon;
            const isSubActive =
              mod.subpages?.some((s) => s.id === activeSection) ?? false;
            const isDirectActive = mod.target === activeSection;
            const isExpanded =
              Boolean(expandedModules[mod.code]) || isSubActive;

            return (
              <div key={mod.code} className="space-y-1">
                <button
                  type="button"
                  onClick={() => handleModuleClick(mod)}
                  aria-expanded={mod.subpages ? isExpanded : undefined}
                  className={`w-full flex items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFCDCD] ${
                    isDirectActive
                      ? "bg-[#FFCDCD] text-[#182342]"
                      : isSubActive
                      ? "bg-white/15 text-white"
                      : "text-white hover:bg-white/15"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 mt-0.5 ${
                      isDirectActive ? "text-[#182342]" : "text-white"
                    }`}
                  />
                  <div className="flex-1 min-w-0">
                    <div
                      className={`text-[10px] font-semibold tracking-wider leading-none mb-1 ${
                        isDirectActive ? "text-[#46598A]" : "text-white/80"
                      }`}
                    >
                      Module {mod.code}
                    </div>
                    <div className="text-[12.5px] font-semibold leading-snug break-words">
                      {mod.label}
                    </div>
                  </div>
                  {mod.subpages && (
                    <span className="mt-1 shrink-0">
                      {isExpanded ? (
                        <ChevronDown
                          className={`h-3.5 w-3.5 ${
                            isDirectActive ? "text-[#182342]" : "text-white"
                          }`}
                        />
                      ) : (
                        <ChevronRight
                          className={`h-3.5 w-3.5 ${
                            isDirectActive ? "text-[#182342]" : "text-white"
                          }`}
                        />
                      )}
                    </span>
                  )}
                </button>

                {mod.subpages && isExpanded && (
                  <div className="ml-5 pl-2.5 border-l border-white/30 space-y-1 py-0.5">
                    {mod.subpages.map((sub) => {
                      const subSelected = activeSection === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => handleSubNavigate(sub.id)}
                          className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] transition-colors ${
                            subSelected
                              ? "bg-[#FFCDCD] text-[#182342] font-semibold"
                              : "text-white font-medium hover:bg-white/15"
                          }`}
                        >
                          <span className="truncate">{sub.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </div>

      {/* Bottom Navigation (Authenticated Role Controls) */}
      {userRole && (
        <div className="px-3 pb-3 pt-2.5 border-t border-white/20 space-y-1">
          {isSectionAllowedForRole(userRole, "settings") && (
            <button
              type="button"
              onClick={() => handleSubNavigate("settings")}
              className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[12.5px] transition-colors ${
                activeSection === "settings"
                  ? "bg-[#FFCDCD] text-[#182342] font-semibold"
                  : "text-white font-medium hover:bg-white/15"
              }`}
            >
              <Settings
                className={`h-4 w-4 shrink-0 ${
                  activeSection === "settings" ? "text-[#182342]" : "text-white"
                }`}
              />
              <span>Admin Settings</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleSubNavigate("profile")}
            className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[12.5px] transition-colors ${
              activeSection === "profile"
                ? "bg-[#FFCDCD] text-[#182342] font-semibold"
                : "text-white font-medium hover:bg-white/15"
            }`}
          >
            <UserCircle
              className={`h-4 w-4 shrink-0 ${
                activeSection === "profile" ? "text-[#182342]" : "text-white"
              }`}
            />
            <span>My Profile</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onCloseMobile();
              onLogout();
            }}
            className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[12.5px] font-medium text-white hover:bg-white/15 transition-colors"
          >
            <LogOut className="h-4 w-4 shrink-0 text-white" />
            <span>Sign Out</span>
          </button>
        </div>
      )}
    </aside>
  );

  return (
    <>
      {/* Desktop & Tablet Permanent Fixed Sidebar */}
      <div className="hidden md:block md:w-[244px] lg:w-[276px] shrink-0">
        <div className="fixed inset-y-0 left-0 z-30 md:w-[244px] lg:w-[276px] overflow-y-auto bg-[#5C70A4]">
          {sidebarBody}
        </div>
      </div>

      {/* Mobile Collapsible Navigation Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-[#182342]/45 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-[280px] max-w-[85vw] h-full overflow-y-auto bg-[#5C70A4]">
            {sidebarBody}
          </div>
        </div>
      )}
    </>
  );
}
