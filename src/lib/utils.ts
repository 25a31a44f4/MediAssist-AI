export const COUNTRY_CODES = [
  { code: "+91", label: "+91 (India)" },
  { code: "+971", label: "+971 (UAE)" },
  { code: "+65", label: "+65 (Singapore)" },
  { code: "+44", label: "+44 (UK)" },
  { code: "+1", label: "+1 (US/CA)" },
] as const;

export const INDIAN_STATES = [
  "Andhra Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Delhi (NCT)",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu & Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Tamil Nadu",
  "Telangana",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
] as const;

export function generateId(prefix: string, existingCount: number): string {
  const num = String(101 + existingCount).padStart(4, "0");
  const suffix = String(Math.floor(10 + Math.random() * 89));
  return `${prefix}-${num}${suffix}`;
}

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(safe);
}

export function getTodayIso(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function formatDateDDMMYYYY(input?: string): string {
  if (!input) return "—";
  const trimmed = input.trim();
  const ddmmyyyyMatch = /^(\d{2})-(\d{2})-(\d{4})$/.exec(trimmed);
  if (ddmmyyyyMatch) return trimmed;

  const isoDateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoDateMatch) {
    return `${isoDateMatch[3]}-${isoDateMatch[2]}-${isoDateMatch[1]}`;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;

  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).formatToParts(parsed);
    const d = parts.find((p) => p.type === "day")?.value ?? "01";
    const m = parts.find((p) => p.type === "month")?.value ?? "01";
    const y = parts.find((p) => p.type === "year")?.value ?? "2026";
    return `${d}-${m}-${y}`;
  } catch {
    return trimmed.slice(0, 10);
  }
}

export function formatTimeIST(dateInput: Date | string = new Date()): string {
  const parsed =
    typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(parsed.getTime())) return "—";
  try {
    const time = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(parsed);
    return `${time.toUpperCase()} IST`;
  } catch {
    return "10:00 AM IST";
  }
}

export function formatDateTimeIST(input?: string | Date): string {
  const parsed =
    input instanceof Date ? input : input ? new Date(input) : new Date();
  if (Number.isNaN(parsed.getTime())) {
    return typeof input === "string" ? formatDateDDMMYYYY(input) : "—";
  }
  const datePart = formatDateDDMMYYYY(parsed.toISOString());
  const timePart = formatTimeIST(parsed);
  return `${datePart} · ${timePart}`;
}

export function validatePhoneNumber(
  countryCode: string,
  digitsOnly: string
): { valid: boolean; cleaned: string; error?: string } {
  const cleaned = digitsOnly.replace(/\D/g, "");
  if (countryCode === "+91") {
    if (!/^[6-9]\d{9}$/.test(cleaned)) {
      return {
        valid: false,
        cleaned,
        error:
          "Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.",
      };
    }
    return { valid: true, cleaned };
  }
  if (!/^\d{7,15}$/.test(cleaned)) {
    return {
      valid: false,
      cleaned,
      error: "Enter a valid phone number (7 to 15 digits).",
    };
  }
  return { valid: true, cleaned };
}

export function formatIndianPhone(countryCode: string, digits: string): string {
  const cleaned = digits.replace(/\D/g, "");
  if (countryCode === "+91" && cleaned.length === 10) {
    return `+91 ${cleaned.slice(0, 5)} ${cleaned.slice(5)}`;
  }
  return `${countryCode} ${cleaned}`;
}

export function validatePinCode(pin: string): boolean {
  return /^[1-9]\d{5}$/.test(pin.trim());
}

export function calculateAgeFromDob(dob: string): number | null {
  if (!dob) return null;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return age >= 0 && age <= 130 ? age : null;
}

export function downloadTextDocument(filename: string, content: string): void {
  if (typeof window === "undefined") return;
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function getExpiryStatus(
  expiryDateIso: string,
  daysThreshold = 90
): "Expired" | "Expiring Soon" | "Valid" {
  if (!expiryDateIso) return "Valid";
  const parsed = new Date(expiryDateIso);
  if (Number.isNaN(parsed.getTime())) return "Valid";
  const now = new Date();
  const diffDays = Math.ceil(
    (parsed.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
  );
  if (diffDays < 0) return "Expired";
  if (diffDays <= daysThreshold) return "Expiring Soon";
  return "Valid";
}

export function getWeekdayShortIST(dateIso: string): string | null {
  if (!dateIso) return null;
  const parsed = new Date(`${dateIso}T12:00:00+05:30`);
  if (Number.isNaN(parsed.getTime())) return null;
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      weekday: "short",
    }).format(parsed);
  } catch {
    return null;
  }
}

