import type { LeaveRequest } from "@/lib/database.types";
import { isUuid, isValidCalendarDate } from "@/lib/validation";

/** Inclusive list of YYYY-MM-DD days between start and end (both YYYY-MM-DD). */
export function expandDateRange(start: string, end: string): string[] {
  const days: string[] = [];
  let cursor = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);

  while (cursor.getTime() <= last.getTime()) {
    days.push(cursor.toISOString().slice(0, 10));
    cursor = new Date(cursor.getTime() + 24 * 60 * 60 * 1000);
  }

  return days;
}

/** Longest single request. Keeps one form submission from expanding into thousands of days. */
const MAX_LEAVE_RANGE_DAYS = 366;

type LeaveDatesInput = Pick<LeaveRequest, "leave_type_id" | "start_date" | "end_date" | "is_half_day">;

/** Checks the type and dates of a leave application, for both the preview and the real request. */
export function parseLeaveDates(
  input: Record<string, unknown>
): { ok: true; dates: LeaveDatesInput } | { ok: false; msg: string } {
  const leave_type_id = String(input.leave_type_id ?? "");
  const start_date = String(input.start_date ?? "");
  const end_date = String(input.end_date ?? start_date);
  const is_half_day = Boolean(input.is_half_day);

  if (!isUuid(leave_type_id) || !isValidCalendarDate(start_date) || !isValidCalendarDate(end_date)) {
    return { ok: false, msg: "Valid leave type and dates are required" };
  }
  if (end_date < start_date) {
    return { ok: false, msg: "End date can't be before start date" };
  }
  if (is_half_day && end_date !== start_date) {
    return { ok: false, msg: "Half-day leave must be a single date" };
  }
  const days = (Date.parse(end_date) - Date.parse(start_date)) / 86_400_000 + 1;
  if (days > MAX_LEAVE_RANGE_DAYS) {
    return { ok: false, msg: "A single request can't be longer than a year" };
  }
  return { ok: true, dates: { leave_type_id, start_date, end_date, is_half_day } };
}
