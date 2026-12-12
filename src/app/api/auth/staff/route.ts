import { NextResponse } from "next/server";
import { formatIndianPhone, validatePhoneNumber } from "@/lib/utils";
import {
  hashPassword,
  requireRole,
  type UserCredentialRecord,
} from "@/server/auth";
import {
  mutateServerStore,
  readServerStore,
  sanitizeUserForClient,
} from "@/server/store";
import type { UserRole } from "@/types/index";

const ALLOWED_ROLES: UserRole[] = ["Patient", "Doctor", "Admin", "Pharmacist"];

export async function GET(request: Request) {
  const auth = requireRole(request, ["Admin"]);
  if (!auth.ok) return auth.response;

  const store = await readServerStore();
  return NextResponse.json({
    users: store.users.map(sanitizeUserForClient),
  });
}

export async function POST(request: Request) {
  const auth = requireRole(request, ["Admin"]);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as {
      name?: string;
      email?: string;
      phoneDigits?: string;
      countryCode?: string;
      role?: UserRole;
      department?: string;
      title?: string;
      password?: string;
      patientId?: string;
      doctorId?: string;
    };

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const role = body.role;
    const countryCode = typeof body.countryCode === "string" ? body.countryCode : "+91";
    const phoneDigits = typeof body.phoneDigits === "string" ? body.phoneDigits : "";

    if (!name || !email.includes("@") || !role || !ALLOWED_ROLES.includes(role)) {
      return NextResponse.json(
        { error: "Valid name, email, and role are required." },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters." },
        { status: 400 }
      );
    }

    const phoneCheck = validatePhoneNumber(countryCode, phoneDigits);
    if (!phoneCheck.valid) {
      return NextResponse.json(
        { error: phoneCheck.error ?? "Invalid phone number." },
        { status: 400 }
      );
    }

    const formattedPhone = formatIndianPhone(countryCode, phoneCheck.cleaned);

    const created = await mutateServerStore((store) => {
      const creds = hashPassword(password);
      const existingIdx = store.users.findIndex(
        (u) => u.email.toLowerCase() === email
      );

      const record: UserCredentialRecord = {
        id:
          existingIdx >= 0
            ? store.users[existingIdx].id
            : `USR-${role.slice(0, 3).toUpperCase()}-${Date.now()}`,
        name,
        email,
        phone: formattedPhone,
        role,
        department:
          typeof body.department === "string" && body.department.trim()
            ? body.department.trim()
            : role === "Doctor"
            ? "Cardiology"
            : role === "Pharmacist"
            ? "Clinical Pharmacy"
            : "Hospital Operations",
        title:
          typeof body.title === "string" && body.title.trim()
            ? body.title.trim()
            : `${role} Account`,
        patientId: role === "Patient" ? body.patientId : undefined,
        doctorId: role === "Doctor" ? body.doctorId : undefined,
        passwordSalt: creds.salt,
        passwordHash: creds.hash,
        createdAt: new Date().toISOString(),
      };

      if (existingIdx >= 0) {
        store.users[existingIdx] = record;
      } else {
        store.users.push(record);
      }

      return sanitizeUserForClient(record);
    });

    return NextResponse.json({ user: created }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Unable to save user account." },
      { status: 400 }
    );
  }
}
