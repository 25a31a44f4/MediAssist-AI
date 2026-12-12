import { NextResponse } from "next/server";
import { DEMO_STAFF_PROFILES } from "@/lib/demo-data";
import {
  isEnvAdminPasscodeConfigured,
  signSessionToken,
  verifyEnvAdminPasscode,
  verifyPassword,
} from "@/server/auth";
import { readServerStore, sanitizeUserForClient } from "@/server/store";
import type { UserRole } from "@/types/index";

const VALID_ROLES: UserRole[] = ["Patient", "Doctor", "Admin", "Pharmacist"];

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      identifier?: string;
      password?: string;
      role?: string;
    };

    const identifier =
      typeof body.identifier === "string" ? body.identifier.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const role = body.role as UserRole;

    if (!identifier || !password || !VALID_ROLES.includes(role)) {
      return NextResponse.json(
        { error: "Role, email/ID, and password are required." },
        { status: 400 }
      );
    }

    const store = await readServerStore();

    if (role === "Admin" && isEnvAdminPasscodeConfigured()) {
      const adminSeed = DEMO_STAFF_PROFILES.Admin;
      if (
        (identifier === adminSeed.email.toLowerCase() ||
          identifier === adminSeed.id.toLowerCase()) &&
        verifyEnvAdminPasscode(password)
      ) {
        const token = signSessionToken(adminSeed);
        return NextResponse.json({ token, user: adminSeed });
      }
    }

    const matchedUser = store.users.find(
      (u) =>
        u.role === role &&
        (u.email.toLowerCase() === identifier ||
          u.id.toLowerCase() === identifier ||
          (u.patientId ? u.patientId.toLowerCase() === identifier : false))
    );

    if (
      !matchedUser ||
      !verifyPassword(password, matchedUser.passwordSalt, matchedUser.passwordHash)
    ) {
      return NextResponse.json(
        { error: "Invalid credentials for the selected role." },
        { status: 401 }
      );
    }

    const cleanUser = sanitizeUserForClient(matchedUser);
    const token = signSessionToken(cleanUser);
    return NextResponse.json({ token, user: cleanUser });
  } catch {
    return NextResponse.json(
      { error: "Authentication failed." },
      { status: 400 }
    );
  }
}
