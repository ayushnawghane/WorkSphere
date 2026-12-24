import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

/** Validates both YYYY-MM-DD syntax and real calendar date (rejects 2026-02-31). */
export function isValidCalendarDate(date: string): boolean {
  if (!DATE_RE.test(date)) return false;
  const [y, m, d] = date.split("-").map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  return (
    parsed.getUTCFullYear() === y &&
    parsed.getUTCMonth() === m - 1 &&
    parsed.getUTCDate() === d
  );
}

/** A start or last working day: a real date, in a year that isn't a typing slip. */
export function isValidEmploymentDate(date: string): boolean {
  return isValidCalendarDate(date) && date >= "1950-01-01" && date <= "2100-12-31";
}

export function isValidTimeOfDay(time: string): boolean {
  return TIME_RE.test(time);
}

export function isValidHexColor(color: string): boolean {
  return HEX_COLOR_RE.test(color);
}

export function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function parseNumberField(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "") return Number(value);
  return Number.NaN;
}

/** Carry-over limit in whole or half days. Empty means 0; null means invalid. */
export function parseCarryForward(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return 0;
  const days = parseNumberField(value);
  return Number.isInteger(days * 2) && days >= 0 && days <= 366 ? days : null;
}

export function parseYearMonth(
  yearRaw: string | null,
  monthRaw: string | null,
  fallbackDate: string
): { year: number; month: number } | null {
  const [fy, fm] = fallbackDate.split("-").map(Number);
  const year = yearRaw === null || yearRaw === "" ? fy : Number(yearRaw);
  const month = monthRaw === null || monthRaw === "" ? fm : Number(monthRaw);
  if (
    !Number.isInteger(year) ||
    year < 2000 ||
    year > 2100 ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12
  ) {
    return null;
  }
  return { year, month };
}

/**
 * Ensures a redirect/notification link is a relative same-origin path
 * (blocks open redirects like `https://evil.com`, `//evil.com`, or `/\evil`).
 */
export function isSafeInternalPath(path: string | null | undefined): path is string {
  if (!path || typeof path !== "string") return false;
  if (!path.startsWith("/") || path.startsWith("//")) return false;
  if (path.includes("\\") || /[\u0000-\u001F\u007F]/.test(path)) return false;
  return true;
}

export function safeInternalPath(path: string | null | undefined, fallback = "/home"): string {
  return isSafeInternalPath(path) ? path : fallback;
}

export function isValidPushEndpoint(endpoint: string): boolean {
  try {
    const parsed = new URL(endpoint);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Neutralizes spreadsheet formula injection (CWE-1236) before CSV quoting. */
export function csvCell(value: string | number): string {
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export async function readJsonBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const data = await request.json();
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    return data as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Verifies a manager_id is another active person in the caller's organization. */
export async function isValidManager(
  admin: SupabaseClient<Database>,
  organizationId: string,
  managerId: string,
  employeeId: string | null
): Promise<boolean> {
  if (!isUuid(managerId) || managerId === employeeId) return false;
  const { data } = await admin
    .from("profiles")
    .select("id")
    .eq("id", managerId)
    .eq("organization_id", organizationId)
    .eq("is_active", true)
    .maybeSingle();
  return Boolean(data);
}

/** Verifies a branch_id exists and belongs to the caller's organization. */
export async function branchBelongsToOrg(
  admin: SupabaseClient<Database>,
  organizationId: string,
  branchId: string
): Promise<boolean> {
  if (!isUuid(branchId)) return false;
  const { data } = await admin
    .from("branches")
    .select("id")
    .eq("id", branchId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  return Boolean(data);
}
