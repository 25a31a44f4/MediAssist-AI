import { NextResponse } from "next/server";
import {
  extractBearerToken,
  isEnvAdminPasscodeConfigured,
  payloadToStaffProfile,
  verifySessionToken,
} from "@/server/auth";
import { readServerStore } from "@/server/store";

export async function GET(request: Request) {
  try {
    const store = await readServerStore();
    const envConfigured = isEnvAdminPasscodeConfigured();
    const adminConfigured = envConfigured || store.adminClaimed;

    const token = extractBearerToken(request);
    const payload = verifySessionToken(token);
    const sessionUser = payload ? payloadToStaffProfile(payload) : null;

    return NextResponse.json({
      adminConfigured,
      envPasscodeConfigured: envConfigured,
      sessionUser,
      registeredAccountsCount: store.users.length,
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to read authentication status." },
      { status: 500 }
    );
  }
}
