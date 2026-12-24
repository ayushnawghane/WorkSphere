import type { FieldVisit } from "@/lib/database.types";
import { formatMinutes } from "@/lib/payroll";
import { formatDate, formatTime } from "@/lib/utils";
import { csvCell } from "@/lib/validation";

/** Field visit rules, as pure functions. */

export const MAX_CLIENT_NAME = 120;
export const MAX_VISIT_NOTE = 1000;
export const MAX_VISIT_RANGE_DAYS = 31;
/** A visit running past midnight can still be checked out of for this long. */
const OVERNIGHT_HOURS = 12;

/** What the screens show. The photo is a short-lived link. */
export interface VisitView extends Omit<FieldVisit, "photo_path" | "organization_id"> {
  photo_url: string | null;
}

export interface VisitReportEntry extends VisitView {
  employee_name: string;
  employee_code: string;
  branch_id: string | null;
  branch_name: string | null;
}

/**
 * An open visit from an earlier day counts as "not checked out" straight
 * away. The row itself is only closed at the next check-in.
 */
export function visitStatus(
  visit: Pick<FieldVisit, "status" | "visit_date" | "check_in_at">,
  today: string,
  now: Date
): FieldVisit["status"] {
  if (visit.status !== "open" || visit.visit_date >= today) return visit.status;
  const hours = (now.getTime() - new Date(visit.check_in_at).getTime()) / 3_600_000;
  return hours > OVERNIGHT_HOURS ? "missed" : "open";
}

export function visitMinutes(visit: Pick<FieldVisit, "check_in_at" | "check_out_at">): number | null {
  if (!visit.check_out_at) return null;
  return Math.floor((+new Date(visit.check_out_at) - +new Date(visit.check_in_at)) / 60_000);
}

/** "10:05 AM to 11:20 AM, 1h 15m" */
export function describeVisitTime(visit: VisitView): string {
  const start = formatTime(visit.check_in_at);
  const minutes = visitMinutes(visit);
  if (minutes !== null) return `${start} to ${formatTime(visit.check_out_at)}, ${formatMinutes(minutes)}`;
  return visit.status === "open" ? `Since ${start}` : `${start}, not checked out`;
}

export const mapLink = (lat: number, lng: number) => `https://www.google.com/maps?q=${lat},${lng}`;

const STATUS_TEXT = { open: "There now", done: "Checked out", missed: "Not checked out" };

export function visitsCsv(visits: VisitReportEntry[]): string {
  const header = [
    "Date",
    "Employee code",
    "Name",
    "Branch",
    "Client",
    "Check in",
    "Check out",
    "Minutes",
    "Status",
    "Note",
    "Check-in place",
    "Check-out place",
  ];
  const lines = visits.map((v) => [
    v.visit_date,
    v.employee_code,
    v.employee_name,
    v.branch_name ?? "",
    v.client_name,
    formatTime(v.check_in_at),
    // The date too when it ended on another day.
    v.check_out_at
      ? `${formatDate(v.check_out_at) === formatDate(v.check_in_at) ? "" : `${formatDate(v.check_out_at)} `}${formatTime(v.check_out_at)}`
      : "",
    visitMinutes(v) ?? "",
    STATUS_TEXT[v.status],
    v.note ?? "",
    mapLink(v.check_in_lat, v.check_in_lng),
    v.check_out_lat !== null && v.check_out_lng !== null ? mapLink(v.check_out_lat, v.check_out_lng) : "",
  ]);
  return [header, ...lines].map((line) => line.map(csvCell).join(",")).join("\n");
}
