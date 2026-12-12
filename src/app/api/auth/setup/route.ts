import { NextResponse } from "next/server";
import { DEMO_STAFF_PROFILES } from "@/lib/demo-data";
import {
  hashPassword,
  isEnvAdminPasscodeConfigured,
  signSessionToken,
  type UserCredentialRecord,
} from "@/server/auth";
import { mutateServerStore, sanitizeUserForClient } from "@/server/store";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      adminName?: string;
      adminEmail?: string;
      adminPassword?: string;
      initializeDemoRoles?: boolean;
    };

    const password =
      typeof body.adminPassword === "string" ? body.adminPassword : "";
    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters long." },
        { status: 400 }
      );
    }

    if (isEnvAdminPasscodeConfigured()) {
      return NextResponse.json(
        {
          error:
            "Admin passcode is configured via environment variables. Please sign in directly.",
        },
        { status: 403 }
      );
    }

    const result = await mutateServerStore((store) => {
      if (store.adminClaimed) {
        return { conflict: true as const };
      }

      const now = new Date().toISOString();
      const adminSeed = DEMO_STAFF_PROFILES.Admin;
      const adminEmail =
        typeof body.adminEmail === "string" && body.adminEmail.includes("@")
          ? body.adminEmail.trim().toLowerCase()
          : adminSeed.email;
      const adminName =
        typeof body.adminName === "string" && body.adminName.trim()
          ? body.adminName.trim()
          : adminSeed.name;

      const adminCreds = hashPassword(password);
      const adminUser: UserCredentialRecord = {
        ...adminSeed,
        name: adminName,
        email: adminEmail,
        passwordSalt: adminCreds.salt,
        passwordHash: adminCreds.hash,
        createdAt: now,
      };

      store.users = store.users.filter((u) => u.email !== adminEmail);
      store.users.push(adminUser);

      // Optionally create individual login accounts for the seeded Doctor, Pharmacist, and Patient
      // using unique per-account scrypt salts and the user-chosen setup password.
      if (body.initializeDemoRoles !== false) {
        for (const roleKey of ["Doctor", "Pharmacist", "Patient"] as const) {
          const seed = DEMO_STAFF_PROFILES[roleKey];
          if (store.users.some((u) => u.email === seed.email)) continue;
          const creds = hashPassword(password);
          store.users.push({
            ...seed,
            passwordSalt: creds.salt,
            passwordHash: creds.hash,
            createdAt: now,
          });
        }
      }

      store.adminClaimed = true;
      return { conflict: false as const, adminUser };
    });

    if (result.conflict) {
      return NextResponse.json(
        {
          error:
            "Admin account has already been claimed. Please sign in with your credentials.",
        },
        { status: 403 }
      );
    }

    const cleanUser = sanitizeUserForClient(result.adminUser);
    const token = signSessionToken(cleanUser);
    return NextResponse.json({ token, user: cleanUser }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Invalid setup request." },
      { status: 400 }
    );
  }
}
