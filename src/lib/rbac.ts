import type { NavSectionId, UserRole } from "@/types/index";

const ROLE_ALLOWED_SECTIONS: Record<UserRole, NavSectionId[]> = {
  Patient: [
    "dashboard",
    "patients",
    "appointments",
    "queue",
    "consultation",
    "ai-prescription",
    "ai-report",
    "lab",
    "billing",
    "followup",
    "profile",
  ],
  Doctor: [
    "dashboard",
    "patients",
    "appointments",
    "queue",
    "consultation",
    "ai-prescription",
    "ai-report",
    "lab",
    "pharmacy",
    "followup",
    "bi",
    "profile",
  ],
  Pharmacist: [
    "dashboard",
    "consultation",
    "ai-prescription",
    "ai-report",
    "pharmacy",
    "billing",
    "profile",
  ],
  Admin: [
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
  ],
};

export function isSectionAllowedForRole(
  role: UserRole,
  section: NavSectionId
): boolean {
  return ROLE_ALLOWED_SECTIONS[role].includes(section);
}

export function getAllowedSectionsForRole(role: UserRole): NavSectionId[] {
  return ROLE_ALLOWED_SECTIONS[role];
}
