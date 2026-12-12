import adminFemaleHalf3d from "@/assets/images/admin_female_half_3d_1797002689501.jpg";
import doctorFemaleHalf3d from "@/assets/images/doctor_female_half_3d_1797002689463.jpg";
import patientFemaleHalf3d from "@/assets/images/patient_female_half_3d_1797002692179.jpg";
import type { UserRole } from "@/types/index";

export interface RoleCharacterAvatar {
  src: string;
  alt: string;
  characterRoleLabel: string;
}

export const ROLE_CHARACTER_AVATARS: Record<
  "Admin" | "Doctor" | "Patient",
  RoleCharacterAvatar
> = {
  Admin: {
    src: adminFemaleHalf3d.src,
    alt: "Female Hospital Administrator half-body 3D character illustration",
    characterRoleLabel: "Hospital Administrator",
  },
  Doctor: {
    src: doctorFemaleHalf3d.src,
    alt: "Female Attending Doctor half-body 3D character illustration",
    characterRoleLabel: "Attending Physician",
  },
  Patient: {
    src: patientFemaleHalf3d.src,
    alt: "Female Registered Patient half-body 3D character illustration",
    characterRoleLabel: "Registered Patient",
  },
};

export function getRoleCharacterAvatar(role: UserRole): RoleCharacterAvatar {
  if (role === "Admin") return ROLE_CHARACTER_AVATARS.Admin;
  if (role === "Doctor") return ROLE_CHARACTER_AVATARS.Doctor;
  if (role === "Patient") return ROLE_CHARACTER_AVATARS.Patient;
  return {
    src: doctorFemaleHalf3d.src,
    alt: "Female Clinical Pharmacist half-body 3D character illustration",
    characterRoleLabel: "Clinical Pharmacist",
  };
}
