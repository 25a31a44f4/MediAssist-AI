import crypto from "crypto";
import { NextResponse } from "next/server";
import type { StaffProfile, UserRole } from "@/types/index";

export interface UserCredentialRecord extends StaffProfile {
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
}

export interface SessionTokenPayload {
  uid: string;
  role: UserRole;
  name: string;
  email: string;
  phone: string;
  department: string;
  title: string;
  patientId?: string;
  doctorId?: string;
  exp: number;
}

function getSigningSecret(): Buffer {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return crypto.createHash("sha256").update(envSecret).digest();
  }
  const g = globalThis as { __mediassistSessionSecret?: Buffer };
  if (!g.__mediassistSessionSecret) {
    g.__mediassistSessionSecret = crypto.randomBytes(32);
  }
  return g.__mediassistSessionSecret;
}

export function hashPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash: derived };
}

export function verifyPassword(
  password: string,
  salt: string,
  expectedHash: string
): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHash, "hex");
    if (derived.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derived, expectedBuf);
  } catch {
    return false;
  }
}

export function isEnvAdminPasscodeConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
}

export function verifyEnvAdminPasscode(password: string): boolean {
  const configured = process.env.ADMIN_PASSCODE?.trim();
  if (!configured) return false;
  const a = crypto.createHash("sha256").update(password).digest();
  const b = crypto.createHash("sha256").update(configured).digest();
  return crypto.timingSafeEqual(a, b);
}

export function signSessionToken(user: StaffProfile): string {
  const payload: SessionTokenPayload = {
    uid: user.id,
    role: user.role,
    name: user.name,
    email: user.email,
    phone: user.phone,
    department: user.department,
    title: user.title,
    patientId: user.patientId,
    doctorId: user.doctorId,
    exp: Date.now() + 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(
  token: string | null | undefined
): SessionTokenPayload | null {
  if (!token || !token.includes(".")) return null;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;

  try {
    const expectedSig = crypto
      .createHmac("sha256", getSigningSecret())
      .update(encoded)
      .digest();
    const actualSig = Buffer.from(sig, "base64url");
    if (expectedSig.length !== actualSig.length) return null;
    if (!crypto.timingSafeEqual(expectedSig, actualSig)) return null;

    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionTokenPayload;

    if (!parsed || typeof parsed.exp !== "number" || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function extractBearerToken(request: Request): string | null {
  const authHeader = request.headers.get("authorization") ?? "";
  if (!authHeader.toLowerCase().startsWith("bearer ")) return null;
  return authHeader.slice(7).trim() || null;
}

export function payloadToStaffProfile(
  payload: SessionTokenPayload
): StaffProfile {
  return {
    id: payload.uid,
    role: payload.role,
    name: payload.name,
    email: payload.email,
    phone: payload.phone,
    department: payload.department,
    title: payload.title,
    patientId: payload.patientId,
    doctorId: payload.doctorId,
  };
}

export function requireRole(
  request: Request,
  allowedRoles?: UserRole[]
):
  | { ok: true; user: StaffProfile }
  | { ok: false; response: NextResponse } {
  const token = extractBearerToken(request);
  const payload = verifySessionToken(token);
  if (!payload) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Authentication required. Please sign in." },
        { status: 401 }
      ),
    };
  }
  const user = payloadToStaffProfile(payload);
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `Access denied. Role '${user.role}' is not authorized for this action.`,
        },
        { status: 403 }
      ),
    };
  }
  return { ok: true, user };
}
