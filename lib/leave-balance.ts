import { expandDateRange } from "@/lib/leave";
import type {
  DayBreakdown,
  LeaveAdjustment,
  LeaveRequest,
  LeaveTypePolicy,
} from "@/lib/database.types";

/**
 * Leave balance rules, as pure functions. Nothing here is stored: a balance
 * is always worked out from the quota history, adjustments and approved
 * requests. The one thing that is stored is the paid/unpaid split on a
 * request, frozen when it is approved (leave_requests.day_breakdown).
 *
 * Every date is a plain YYYY-MM-DD string, so string comparison is date
 * comparison.
 */

export const LEAVE_YEAR_OPTIONS = [
  { startMonth: 1, label: "January to December" },
  { startMonth: 4, label: "April to March" },
] as const;

/** First day of the leave year containing `date`. Matches public.leave_year_start(). */
export function leaveYearStart(date: string, startMonth: number): string {
  const [year, month] = date.split("-").map(Number);
  const startYear = month < startMonth ? year - 1 : year;
  return `${startYear}-${String(startMonth).padStart(2, "0")}-01`;
}

function nextLeaveYear(yearStart: string): string {
  return `${Number(yearStart.slice(0, 4)) + 1}${yearStart.slice(4)}`;
}

/** Last day of the leave year that starts on `yearStart`. */
export function leaveYearEnd(yearStart: string): string {
  const dayBefore = new Date(`${nextLeaveYear(yearStart)}T00:00:00Z`).getTime() - 86_400_000;
  return new Date(dayBefore).toISOString().slice(0, 10);
}

/** Which days use up an employee's leave. */
export interface WorkCalendar {
  /** False on days off and holidays. WorkSchedule in lib/schedule.ts provides this. */
  countsAsLeave(date: string): boolean;
}

type LeaveDates = Pick<LeaveRequest, "start_date" | "end_date" | "is_half_day">;

export interface CountedDay {
  date: string;
  amount: number;
}

/** The days of a request that use up leave: weekly offs and holidays don't. */
export function countedLeaveDays(request: LeaveDates, calendar: WorkCalendar): CountedDay[] {
  const amount = request.is_half_day ? 0.5 : 1;
  return expandDateRange(request.start_date, request.end_date)
    .filter((date) => calendar.countsAsLeave(date))
    .map((date) => ({ date, amount }));
}

/**
 * The split of an approved request. Requests approved before splits were
 * recorded are fully paid, unless the leave type itself is unpaid.
 */
export function approvedBreakdown(
  request: LeaveDates & Pick<LeaveRequest, "day_breakdown">,
  isPaidType: boolean,
  calendar: WorkCalendar
): DayBreakdown {
  if (request.day_breakdown) return request.day_breakdown;
  return Object.fromEntries(
    countedLeaveDays(request, calendar).map(({ date, amount }) => [
      date,
      isPaidType ? { paid: amount, unpaid: 0 } : { paid: 0, unpaid: amount },
    ])
  );
}

export function breakdownTotals(breakdown: DayBreakdown): { paid: number; unpaid: number } {
  return Object.values(breakdown).reduce(
    (sum, day) => ({ paid: sum.paid + day.paid, unpaid: sum.unpaid + day.unpaid }),
    { paid: 0, unpaid: 0 }
  );
}

/** Everything needed to work out one employee's balance for one leave type. */
export interface LeaveLedger {
  startMonth: number;
  isPaidType: boolean;
  /** Unused days only build up from here: the later of joining and the type being created. */
  countsFrom: string;
  policies: Array<Pick<LeaveTypePolicy, "effective_from" | "annual_quota" | "carry_forward_max">>;
  adjustments: Array<Pick<LeaveAdjustment, "effective_date" | "days">>;
  approved: DayBreakdown[];
}

export interface LeaveBalance {
  yearStart: string;
  yearEnd: string;
  /** Null means no limit. */
  quota: number | null;
  carried: number;
  adjusted: number;
  used: number;
  /** Paid days left, never below zero. Null means no limit. */
  available: number | null;
}

function policyFor(ledger: LeaveLedger, yearStart: string) {
  const sorted = [...ledger.policies].sort((a, b) => a.effective_from.localeCompare(b.effective_from));
  return sorted.filter((p) => p.effective_from <= yearStart).at(-1) ?? sorted[0];
}

export function balanceForYear(ledger: LeaveLedger, yearStart: string): LeaveBalance {
  const firstYear = leaveYearStart(ledger.countsFrom, ledger.startMonth);
  let current = firstYear < yearStart ? firstYear : yearStart;
  let unused = 0;

  while (true) {
    const yearEnd = leaveYearEnd(current);
    const inYear = (date: string) => date >= current && date <= yearEnd;
    const policy = policyFor(ledger, current);
    const quota = policy?.annual_quota ?? null;
    const carried = quota === null ? 0 : Math.min(unused, Number(policy?.carry_forward_max ?? 0));
    const adjusted = ledger.adjustments
      .filter((a) => inYear(a.effective_date))
      .reduce((sum, a) => sum + Number(a.days), 0);
    const used = ledger.approved
      .flatMap((breakdown) => Object.entries(breakdown))
      .filter(([date]) => inYear(date))
      .reduce((sum, [, day]) => sum + day.paid, 0);
    const available = quota === null ? null : Math.max(0, quota + carried + adjusted - used);

    if (current >= yearStart) {
      return { yearStart: current, yearEnd, quota, carried, adjusted, used, available };
    }
    unused = available ?? 0;
    current = nextLeaveYear(current);
  }
}

/**
 * Splits a request into paid days and leave without pay. Days are taken in
 * date order, each from the leave year it falls in, so the earliest days are
 * paid and whatever is over the balance is not.
 */
export function splitLeave(days: CountedDay[], ledger: LeaveLedger): DayBreakdown {
  const result: DayBreakdown = {};
  const years = [...new Set(days.map((d) => leaveYearStart(d.date, ledger.startMonth)))].sort();

  for (const yearStart of years) {
    // Including the earlier years' result matters: days taken in December
    // are no longer left over to carry into January.
    const { available } = balanceForYear(
      { ...ledger, approved: [...ledger.approved, result] },
      yearStart
    );
    let left = ledger.isPaidType ? available ?? Number.POSITIVE_INFINITY : 0;

    for (const { date, amount } of days) {
      if (leaveYearStart(date, ledger.startMonth) !== yearStart) continue;
      const paid = Math.min(amount, left);
      left -= paid;
      result[date] = { paid, unpaid: amount - paid };
    }
  }

  return result;
}

/** 1 -> "1 day", 2.5 -> "2.5 days" */
export function formatDays(days: number): string {
  return `${days} day${days === 1 ? "" : "s"}`;
}
