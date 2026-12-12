"use client";

import React, { useCallback, useEffect, useState } from "react";
import { HeartPulse } from "lucide-react";
import {
  AuthWorkspaceScreen,
  ProfileView,
  SettingsView,
} from "@/components/AccountViews";
import Dashboard from "@/components/Dashboard";
import Header from "@/components/Header";
import Sidebar from "@/components/Sidebar";
import AppointmentScheduling from "@/components/modules/AppointmentScheduling";
import BillingManagement from "@/components/modules/BillingManagement";
import BusinessIntelligence from "@/components/modules/BusinessIntelligence";
import DoctorConsultation from "@/components/modules/DoctorConsultation";
import LaboratoryManagement from "@/components/modules/LaboratoryManagement";
import MedicalReportExplainer from "@/components/modules/MedicalReportExplainer";
import PatientFollowUp from "@/components/modules/PatientFollowUp";
import PatientRegistration from "@/components/modules/PatientRegistration";
import PharmacyManagement from "@/components/modules/PharmacyManagement";
import PrescriptionReader from "@/components/modules/PrescriptionReader";
import QueueManagement from "@/components/modules/QueueManagement";
import { apiRequest, type WorkspacePayload } from "@/lib/api-client";
import { createGuestPreviewState } from "@/lib/demo-data";
import { isSectionAllowedForRole } from "@/lib/rbac";
import type { MediAssistState, NavSectionId, StaffProfile } from "@/types/index";

const GUEST_PREVIEW_USER: StaffProfile = {
  id: "GUEST-PREVIEW",
  name: "Guest Preview",
  email: "",
  phone: "",
  role: "Patient",
  department: "Hospital Overview",
  title: "Sign in to access personal & clinical records",
};

const VALID_SECTIONS: NavSectionId[] = [
  "dashboard",
  "patients",
  "appointments",
  "queue",
  "consultation",
  "ai-prescription",
  "ai-report",
  "lab",
  "pharmacy",
  "billing",
  "followup",
  "bi",
  "settings",
  "profile",
];

function isValidSection(value: string | null): value is NavSectionId {
  return value !== null && (VALID_SECTIONS as string[]).includes(value);
}

interface WorkspaceErrorBoundaryProps {
  onReset: () => void;
  children: React.ReactNode;
}

interface WorkspaceErrorBoundaryState {
  hasError: boolean;
}

class WorkspaceErrorBoundary extends React.Component<
  WorkspaceErrorBoundaryProps,
  WorkspaceErrorBoundaryState
> {
  constructor(props: WorkspaceErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): WorkspaceErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="cream-skyfall-bg min-h-screen flex items-center justify-center p-6">
          <div className="skyfall-glass max-w-md rounded-2xl p-6 text-center space-y-4">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#FFCDCD] text-[#182342]">
              <HeartPulse className="h-5 w-5" />
            </div>
            <h2 className="text-base font-bold text-[#182342]">
              Recovered Workspace View
            </h2>
            <p className="text-xs text-[#44537A]">
              An unexpected UI error occurred. Reload the workspace dashboard to
              continue safely.
            </p>
            <button
              type="button"
              onClick={() => {
                this.props.onReset();
                this.setState({ hasError: false });
              }}
              className="skyfall-btn-primary rounded-xl px-4 py-2 text-xs font-semibold"
            >
              Return to Dashboard
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function MediAssistApp() {
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<StaffProfile | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authStatus, setAuthStatus] = useState<{
    adminConfigured: boolean;
    envPasscodeConfigured: boolean;
  }>({ adminConfigured: true, envPasscodeConfigured: false });

  const [state, setState] = useState<MediAssistState>(() =>
    createGuestPreviewState()
  );
  const [occupiedSlots, setOccupiedSlots] = useState<Record<string, string[]>>(
    {}
  );
  const [aiConfigured, setAiConfigured] = useState<boolean>(false);
  const [activeSection, setActiveSection] = useState<NavSectionId>("dashboard");
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleWorkspaceSync = useCallback((payload: WorkspacePayload) => {
    setState(payload.workspace);
    setOccupiedSlots(payload.occupiedSlots ?? {});
    if (typeof payload.aiConfigured === "boolean") {
      setAiConfigured(payload.aiConfigured);
    }
    if (payload.user) {
      setCurrentUser(payload.user);
    }
  }, []);

  useEffect(() => {
    let active = true;

    apiRequest<{
      adminConfigured: boolean;
      envPasscodeConfigured: boolean;
    }>("/api/auth/status")
      .then((status) => {
        if (!active) return;
        setAuthStatus({
          adminConfigured: status.adminConfigured,
          envPasscodeConfigured: status.envPasscodeConfigured,
        });
      })
      .catch(() => {
        // Keep safe defaults
      })
      .finally(() => {
        if (!active) return;
        try {
          const params = new URLSearchParams(window.location.search);
          const initialView = params.get("view");
          if (
            isValidSection(initialView) &&
            initialView !== "settings" &&
            initialView !== "profile"
          ) {
            setActiveSection(initialView);
          }
        } catch {
          // Keep default dashboard
        }
      });

    const handlePopState = () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const view = params.get("view");
        setActiveSection(isValidSection(view) ? view : "dashboard");
      } catch {
        setActiveSection("dashboard");
      }
    };

    const handleRequireAuth = () => {
      setAuthModalOpen(true);
    };

    window.addEventListener("popstate", handlePopState);
    window.addEventListener("mediassist:require-auth", handleRequireAuth);
    return () => {
      active = false;
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("mediassist:require-auth", handleRequireAuth);
    };
  }, []);

  const handleAuthenticated = async (token: string, user: StaffProfile) => {
    const payload = await apiRequest<WorkspacePayload>("/api/workspace", {
      token,
    });
    setAuthToken(token);
    setCurrentUser(payload.user ?? user);
    setAuthStatus((prev) => ({ ...prev, adminConfigured: true }));
    handleWorkspaceSync(payload);
    setAuthModalOpen(false);

    let initialView: NavSectionId = activeSection;
    if (!isSectionAllowedForRole(user.role, initialView)) {
      initialView = "dashboard";
    }
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const requested = params.get("view");
      if (
        isValidSection(requested) &&
        isSectionAllowedForRole(user.role, requested)
      ) {
        initialView = requested;
      }
    }
    setActiveSection(initialView);
  };

  const handleNavigate = (section: NavSectionId) => {
    if (!currentUser) {
      if (section === "settings" || section === "profile") {
        setAuthModalOpen(true);
        return;
      }
      setActiveSection(section);
      if (typeof window !== "undefined") {
        try {
          const url = new URL(window.location.href);
          if (section === "dashboard") {
            url.searchParams.delete("view");
          } else {
            url.searchParams.set("view", section);
          }
          window.history.pushState({}, "", url.toString());
          window.scrollTo({ top: 0, behavior: "smooth" });
        } catch {
          // Ignore history errors in restricted frames
        }
      }
      return;
    }

    const target = isSectionAllowedForRole(currentUser.role, section)
      ? section
      : "dashboard";
    setActiveSection(target);
    if (typeof window !== "undefined") {
      try {
        const url = new URL(window.location.href);
        if (target === "dashboard") {
          url.searchParams.delete("view");
        } else {
          url.searchParams.set("view", target);
        }
        window.history.pushState({}, "", url.toString());
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch {
        // Ignore history errors in restricted frames
      }
    }
  };

  const handleMarkNotificationsRead = async () => {
    if (!authToken) return;
    try {
      const res = await apiRequest<WorkspacePayload>("/api/workspace", {
        method: "POST",
        token: authToken,
        body: { action: "mark_notifications_read" },
      });
      handleWorkspaceSync(res);
    } catch {
      // Non-blocking notification read failure
    }
  };

  const handleLogout = () => {
    setAuthToken(null);
    setCurrentUser(null);
    setState(createGuestPreviewState());
    setOccupiedSlots({});
    setAiConfigured(false);
    setActiveSection("dashboard");
    setAuthModalOpen(false);
    apiRequest<{
      adminConfigured: boolean;
      envPasscodeConfigured: boolean;
    }>("/api/auth/status")
      .then((s) =>
        setAuthStatus({
          adminConfigured: s.adminConfigured,
          envPasscodeConfigured: s.envPasscodeConfigured,
        })
      )
      .catch(() => {});
  };

  const effectiveSection = currentUser
    ? isSectionAllowedForRole(currentUser.role, activeSection)
      ? activeSection
      : "dashboard"
    : activeSection === "settings" || activeSection === "profile"
    ? "dashboard"
    : activeSection;

  const moduleUser = currentUser ?? GUEST_PREVIEW_USER;
  const moduleToken = authToken ?? "";

  return (
    <WorkspaceErrorBoundary onReset={() => handleNavigate("dashboard")}>
      <div className="cream-skyfall-bg min-h-screen flex">
        {/* Permanent Left Sidebar */}
        <Sidebar
          userRole={currentUser?.role ?? null}
          activeSection={effectiveSection}
          onNavigate={handleNavigate}
          onLogout={handleLogout}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
        />

        {/* Top Navigation Header + Right Main Content Area */}
        <div className="flex-1 min-w-0 flex flex-col">
          <Header
            activeSection={effectiveSection}
            user={currentUser}
            notifications={currentUser ? state.notifications : []}
            onMarkNotificationsRead={handleMarkNotificationsRead}
            onOpenMobileMenu={() => setMobileOpen(true)}
            onOpenProfile={() => handleNavigate("profile")}
            onOpenAuth={() => setAuthModalOpen(true)}
            onLogout={handleLogout}
          />

          <main
            key={currentUser?.id ?? "guest"}
            className="flex-1 px-4 sm:px-6 pb-8 pt-3"
          >
            {effectiveSection === "dashboard" && (
              <Dashboard
                state={state}
                token={authToken}
                currentUser={currentUser}
                aiConfigured={aiConfigured}
                onNavigate={handleNavigate}
                onRequireAuth={() => setAuthModalOpen(true)}
              />
            )}

            {effectiveSection === "patients" && (
              <PatientRegistration
                state={state}
                token={moduleToken}
                userRole={moduleUser.role}
                onWorkspaceSync={handleWorkspaceSync}
              />
            )}

            {effectiveSection === "appointments" && (
              <AppointmentScheduling
                state={state}
                occupiedSlots={occupiedSlots}
                token={moduleToken}
                currentUser={moduleUser}
                onWorkspaceSync={handleWorkspaceSync}
              />
            )}

            {effectiveSection === "queue" && (
              <QueueManagement
                state={state}
                token={moduleToken}
                currentUser={moduleUser}
                onWorkspaceSync={handleWorkspaceSync}
              />
            )}

            {effectiveSection === "consultation" && (
              <DoctorConsultation
                state={state}
                token={moduleToken}
                currentUser={moduleUser}
                onWorkspaceSync={handleWorkspaceSync}
              />
            )}

            {effectiveSection === "ai-prescription" && (
              <PrescriptionReader
                state={state}
                token={moduleToken}
                currentUser={moduleUser}
                aiConfigured={aiConfigured}
                onNavigate={handleNavigate}
                onWorkspaceSync={handleWorkspaceSync}
              />
            )}

            {effectiveSection === "ai-report" && (
              <MedicalReportExplainer
                state={state}
                token={moduleToken}
                currentUser={moduleUser}
                aiConfigured={aiConfigured}
                onNavigate={handleNavigate}
                onWorkspaceSync={handleWorkspaceSync}
              />
            )}

            {effectiveSection === "lab" && (
              <LaboratoryManagement
                state={state}
                token={moduleToken}
                currentUser={moduleUser}
                onNavigate={handleNavigate}
                onWorkspaceSync={handleWorkspaceSync}
              />
            )}

            {effectiveSection === "pharmacy" && (
              <PharmacyManagement
                state={state}
                token={moduleToken}
                currentUser={moduleUser}
                onNavigate={handleNavigate}
                onWorkspaceSync={handleWorkspaceSync}
              />
            )}

            {effectiveSection === "billing" && (
              <BillingManagement
                state={state}
                token={moduleToken}
                currentUser={moduleUser}
                onNavigate={handleNavigate}
                onWorkspaceSync={handleWorkspaceSync}
              />
            )}

            {effectiveSection === "followup" && (
              <PatientFollowUp
                state={state}
                token={moduleToken}
                currentUser={moduleUser}
                onNavigate={handleNavigate}
                onWorkspaceSync={handleWorkspaceSync}
              />
            )}

            {effectiveSection === "bi" && (
              <BusinessIntelligence
                state={state}
                currentUser={moduleUser}
                onNavigate={handleNavigate}
              />
            )}

            {effectiveSection === "settings" && currentUser && authToken && (
              <SettingsView
                token={authToken}
                currentUser={currentUser}
                state={state}
                aiConfigured={aiConfigured}
                onWorkspaceSync={handleWorkspaceSync}
              />
            )}

            {effectiveSection === "profile" && currentUser && (
              <ProfileView user={currentUser} onLogout={handleLogout} />
            )}
          </main>
        </div>
      </div>

      {authModalOpen && (
        <AuthWorkspaceScreen
          isModal
          onClose={() => setAuthModalOpen(false)}
          adminConfigured={authStatus.adminConfigured}
          envPasscodeConfigured={authStatus.envPasscodeConfigured}
          onAuthenticated={handleAuthenticated}
        />
      )}
    </WorkspaceErrorBoundary>
  );
}
