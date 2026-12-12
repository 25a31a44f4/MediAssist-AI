import { NextResponse } from "next/server";
import { createInitialDemoState } from "@/lib/demo-data";
import { requireRole } from "@/server/auth";
import { isGeminiConfigured } from "@/server/gemini";
import {
  mutateServerStore,
  readServerStore,
  scopeWorkspaceForUser,
} from "@/server/store";

export async function GET(request: Request) {
  const auth = requireRole(request);
  if (!auth.ok) return auth.response;

  const store = await readServerStore();
  const scoped = scopeWorkspaceForUser(store.workspace, auth.user);
  return NextResponse.json({
    user: auth.user,
    workspace: scoped.workspace,
    occupiedSlots: scoped.occupiedSlots,
    aiConfigured: isGeminiConfigured(),
  });
}

export async function POST(request: Request) {
  const auth = requireRole(request);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as { action?: string };

    if (body.action === "mark_notifications_read") {
      const updated = await mutateServerStore((store) => {
        store.workspace.notifications = store.workspace.notifications.map((n) => {
          if (auth.user.role === "Patient" && n.patientId && n.patientId !== auth.user.patientId) {
            return n;
          }
          return { ...n, read: true };
        });
        return scopeWorkspaceForUser(store.workspace, auth.user);
      });
      return NextResponse.json(updated);
    }

    if (body.action === "reset_workspace") {
      if (auth.user.role !== "Admin") {
        return NextResponse.json(
          { error: "Only Hospital Admin can reset workspace data." },
          { status: 403 }
        );
      }
      const reset = await mutateServerStore((store) => {
        store.workspace = createInitialDemoState();
        return scopeWorkspaceForUser(store.workspace, auth.user);
      });
      return NextResponse.json(reset);
    }

    return NextResponse.json({ error: "Unknown workspace action." }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}
