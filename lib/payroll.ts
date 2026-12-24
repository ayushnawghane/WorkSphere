import type { DayEntry } from "@/lib/attendance";
import type { EmployeeReport } from "@/lib/attendance-report";
import { addDays, canStillPunchOut, shiftMinutes } from "@/lib/schedule";
import { csvCell } from "@/lib/validation";

/**
 * Turns a month of attendance into the days to pay, as pure functions.
 * Payable days are every day of the month, less absences and unpaid leave.
 */

export const MAX_OVERTIME_LIMIT = 240;

export interface PayrollCheck {
  /** Null when it is about the person rather than one day. */
  date: string | null;
  reason: string;
}

export interface PayrollRow {
  user_id: string;
  employee_name: string;
  employee_code: string;
  branch_name: string | null;
  /** Days of the month they were employed, up to the last day counted. */
  countedDays: number;
  payableDays: number;
  absentDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  lateDays: number;
  workedMinutes: number;
  overtimeMinutes: number;
  /** Things to look at before paying. */
  checks: PayrollCheck[];
}

/** The last day to count: the month's last day, or yesterday while it is still running. Null if it hasn't begun. */
export function payrollCutoff(startDate: string, endDate: string, today: string): string | null {
  const cutoff = today > endDate ? endDate : addDays(today, -1);
  return cutoff < startDate ? null : cutoff;
}

function overtimeOn(day: DayEntry, workedMinutes: number, limit: number): number {
  // With no hours to compare against there is nothing to call extra.
  if (!day.hours) return 0;
  if (!day.working) return workedMinutes;
  const { start, end } = shiftMinutes(day.hours);
  const extra = workedMinutes - (end - start);
  return extra > 0 && extra >= limit ? extra : 0;
}

export function buildPayrollRow(
  report: Omit<EmployeeReport, "summary">,
  { cutoff, overtimeLimit, now }: { cutoff: string | null; overtimeLimit: number; now: Date }
): PayrollRow {
  const row: PayrollRow = {
    user_id: report.user_id,
    employee_name: report.employee_name,
    employee_code: report.employee_code,
    branch_name: report.branch_name,
    countedDays: 0,
    payableDays: 0,
    absentDays: 0,
    paidLeaveDays: 0,
    unpaidLeaveDays: 0,
    lateDays: 0,
    workedMinutes: 0,
    overtimeMinutes: 0,
    checks: [],
  };
  let daysWithoutHours = 0;

  for (const day of report.days) {
    if (!cutoff || day.date > cutoff) break;
    const check = (reason: string) => row.checks.push({ date: day.date, reason });
    const { punch_in, punch_out } = day.attendance ?? {};

    if (!day.employed) {
      if (punch_in) check("Punched in outside their start and last working dates, so not counted");
      continue;
    }
    row.countedDays += 1;
    if (!day.hours) daysWithoutHours += 1;
    if (day.isLate) row.lateDays += 1;

    const leave = day.leaveInfo;
    if (punch_in && leave && !leave.isHalfDay) {
      check("Worked on a day of approved leave, so paid as a normal day");
    } else if (leave) {
      const length = leave.isHalfDay ? 0.5 : 1;
      row.unpaidLeaveDays += leave.unpaidDays;
      row.paidLeaveDays += length - leave.unpaidDays;
      if (leave.isHalfDay && !punch_in && day.working) row.absentDays += 0.5;
    } else if (day.status === "absent") {
      row.absentDays += 1;
    }

    if (punch_in && punch_out) {
      const worked = Math.max(0, Math.floor((+new Date(punch_out) - +new Date(punch_in)) / 60_000));
      row.workedMinutes += worked;
      row.overtimeMinutes += overtimeOn(day, worked, overtimeLimit);
    } else if (punch_in && !canStillPunchOut(day.date, day.hours, now)) {
      check("No punch-out, so paid in full with no overtime");
    }
  }

  row.payableDays = row.countedDays - row.absentDays - row.unpaidLeaveDays;

  if (daysWithoutHours > 0) {
    row.checks.push({ date: null, reason: "No branch or shift, so absences and overtime can't be worked out" });
  }
  if (!report.is_active && !report.end_date) {
    row.checks.push({ date: null, reason: "Deactivated with no last working day. Set it in Employees" });
  }
  return row;
}

/** 450 -> "7h 30m" */
export function formatMinutes(minutes: number): string {
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

const decimalHours = (minutes: number) => (minutes / 60).toFixed(2);

export function payrollCsv(rows: PayrollRow[], formatDay: (date: string) => string): string {
  const header = [
    "Employee code",
    "Name",
    "Branch",
    "Days counted",
    "Payable days",
    "Absent days",
    "Paid leave days",
    "Unpaid leave days",
    "Late marks",
    "Hours worked",
    "Overtime hours",
    "To check",
  ];
  const lines = rows.map((r) => [
    r.employee_code,
    r.employee_name,
    r.branch_name ?? "",
    r.countedDays,
    r.payableDays,
    r.absentDays,
    r.paidLeaveDays,
    r.unpaidLeaveDays,
    r.lateDays,
    decimalHours(r.workedMinutes),
    decimalHours(r.overtimeMinutes),
    r.checks.map((c) => (c.date ? `${formatDay(c.date)}: ${c.reason}` : c.reason)).join("; "),
  ]);
  return [header, ...lines].map((line) => line.map(csvCell).join(",")).join("\n");
}
