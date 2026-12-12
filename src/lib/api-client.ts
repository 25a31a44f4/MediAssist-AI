import type { MediAssistState, StaffProfile } from "@/types/index";

export interface WorkspacePayload {
  user?: StaffProfile;
  workspace: MediAssistState;
  occupiedSlots: Record<string, string[]>;
  aiConfigured?: boolean;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
    formData?: FormData;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.token === "") {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("mediassist:require-auth"));
    }
    throw new Error(
      "Sign in required. Click Sign In / Sign Up in the top-right corner to continue."
    );
  }
  if (options.token) {
    headers["Authorization"] = `Bearer ${options.token}`;
  }
  if (options.body !== undefined && !options.formData) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(path, {
    method: options.method ?? "GET",
    headers,
    body: options.formData
      ? options.formData
      : options.body !== undefined
      ? JSON.stringify(options.body)
      : undefined,
  });

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}
