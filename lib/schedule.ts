import { formatTimeOfDay, timeStringToMinutes, weekdayOf } from "@/lib/utils";

/**
 * Who should be working when, as pure functions. Dates are YYYY-MM-DD
 * strings in India time. Times on a date are minutes from that date's
 * midnight, so 6 AM at the end of a night shift is 1800, not 360.
 */

const DAY = 1440;
/** A punch-out still counts for a shift this long after it ends. */
export const PUNCH_OUT_GRACE = 6 * 60;
/** Arriving this long before the next shift means the last one is over. */
const NEXT_SHIFT_LEAD = 60;
/** Shifts starting this soon after midnight can be punched into the evening before. */
const EARLY_START = 2 * 60;
const EARLY_PUNCH_IN = 2 * 60;
const LATE_GRACE = 10;

export const MAX_SHIFT_NAME = 60;
export const MAX_REMINDER_MINUTES = 120;

export interface Hours {
  /** "HH:MM" or "HH:MM:SS" */
  start: string;
  end: string;
}

export interface ShiftPattern {
  name: string | null;
  hours: Hours;
  workingDays: number[];
}

export interface DaySchedule {
  /** Expected to work: false on days off and holidays. */
  working: boolean;
  /**
   * The hours that apply if they do come in, so still set on a weekly off.
   * Null when the person has neither a branch nor a shift.
   */
  hours: Hours | null;
  shiftName: string | null;
  holidayName: string | null;
  /** Set for this date on the roster, rather than following the usual pattern. */
  rostered: boolean;
  /** Given the day off on the roster. */
  rosteredOff: boolean;
}

export interface WorkSchedule {
  on(date: string): DaySchedule;
  /** Whether a day of leave uses up balance. With no schedule at all, every day but holidays does. */
  countsAsLeave(date: string): boolean;
}

export interface ScheduleSource {
  branch: ShiftPattern | null;
  shifts: ReadonlyMap<string, ShiftPattern>;
  assignments: Array<{ effective_from: string; shift_id: string | null }>;
  /** Date -> shift id, or null for a day off. */
  roster: ReadonlyMap<string, string | null>;
  /** Date -> holiday name. */
  holidays: ReadonlyMap<string, string>;
}

/** Order for any date: holiday, roster entry, assigned shift, branch hours. */
export function createSchedule({ branch, shifts, assignments, roster, holidays }: ScheduleSource): WorkSchedule {
  const newestFirst = [...assignments].sort((a, b) => (a.effective_from < b.effective_from ? 1 : -1));

  const usualPattern = (date: string): ShiftPattern | null => {
    const assigned = newestFirst.find((a) => a.effective_from <= date)?.shift_id;
    return (assigned && shifts.get(assigned)) || branch;
  };

  const on = (date: string): DaySchedule => {
    const holidayName = holidays.get(date) ?? null;
    const rosterShift = roster.get(date);
    const rostered = rosterShift !== undefined;
    const rosteredOff = rosterShift === null;
    const pattern = (rosterShift && shifts.get(rosterShift)) || usualPattern(date);
    const due = rostered ? !rosteredOff : Boolean(pattern?.workingDays.includes(weekdayOf(date)));

    return {
      working: due && !holidayName,
      hours: pattern?.hours ?? null,
      shiftName: rosteredOff ? null : pattern?.name ?? null,
      holidayName,
      rostered,
      rosteredOff,
    };
  };

  return {
    on,
    countsAsLeave: (date) => {
      const day = on(date);
      if (day.holidayName) return false;
      if (day.rostered) return day.working;
      return day.working || !usualPattern(date)?.workingDays.length;
    },
  };
}

/** Whether a date falls between someone's start date and last working day. */
export function isEmployedOn(person: { start_date: string; end_date: string | null }, date: string): boolean {
  return date >= person.start_date && (person.end_date === null || date <= person.end_date);
}

export function addDays(date: string, days: number): string {
  return new Date(new Date(`${date}T00:00:00Z`).getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

/** Whole minutes from the start of `date` in India to a moment. Negative before it. */
export function minutesInto(date: string, at: string | Date): number {
  const midnight = new Date(`${date}T00:00:00+05:30`).getTime();
  return Math.floor((new Date(at).getTime() - midnight) / 60_000);
}

/** Start and end in minutes from the date's midnight; past 1440 is the next day. */
export function shiftMinutes(hours: Hours): { start: number; end: number; overnight: boolean } {
  const start = timeStringToMinutes(hours.start);
  const end = timeStringToMinutes(hours.end);
  const overnight = end <= start;
  return { start, end: overnight ? end + DAY : end, overnight };
}

/** "10:00 PM to 6:00 AM" */
export function formatHours(hours: Hours): string {
  return `${formatTimeOfDay(hours.start)} to ${formatTimeOfDay(hours.end)}`;
}

/** The columns of an attendance row these rules look at. */
export interface PunchRecord {
  punch_in: string | null;
  punch_out: string | null;
  scheduled_start: string | null;
  scheduled_end: string | null;
}

/** The hours saved when they punched in, or the current ones for older rows. */
export function hoursOf(record: PunchRecord | null, day: DaySchedule): Hours | null {
  if (record?.scheduled_start && record.scheduled_end) {
    return { start: record.scheduled_start, end: record.scheduled_end };
  }
  return day.hours;
}

export function isLatePunch(date: string, record: PunchRecord | null, day: DaySchedule): boolean {
  if (!record?.punch_in) return false;
  const saved = record.scheduled_start;
  if (!saved && day.rosteredOff) return false;
  const start = saved ?? day.hours?.start;
  return start ? minutesInto(date, record.punch_in) > timeStringToMinutes(start) + LATE_GRACE : false;
}

/**
 * Which day someone is on right now: the date their next punch belongs to.
 * Usually today, but a night shift belongs to the day it started, and a
 * shift starting just after midnight can be punched into the evening before.
 */
export function currentWorkDate({
  today,
  now,
  schedule,
  recordOn,
}: {
  today: string;
  now: Date;
  schedule: WorkSchedule;
  recordOn: (date: string) => PunchRecord | null;
}): string {
  const todaySchedule = schedule.on(today);
  const todayRecord = recordOn(today);

  const yesterday = addDays(today, -1);
  const lastRecord = recordOn(yesterday);
  const lastDay = schedule.on(yesterday);
  const lastHours = hoursOf(lastRecord, lastDay);

  if (lastHours && !todayRecord?.punch_in) {
    const last = shiftMinutes(lastHours);
    const minute = minutesInto(yesterday, now);
    // Someone turning up for today's shift isn't still on yesterday's.
    const nextShift =
      todaySchedule.working && todaySchedule.hours
        ? DAY + shiftMinutes(todaySchedule.hours).start - NEXT_SHIFT_LEAD
        : Infinity;

    const open = Boolean(lastRecord?.punch_in && !lastRecord.punch_out);
    if (open && minute <= last.end + PUNCH_OUT_GRACE && minute < Math.max(nextShift, last.end)) {
      return yesterday;
    }
    const onShift = lastDay.working || Boolean(lastRecord?.punch_in);
    if (!open && onShift && last.overnight && minute < Math.min(last.end, nextShift)) return yesterday;
  }

  const tomorrow = addDays(today, 1);
  const next = schedule.on(tomorrow);
  if (next.working && next.hours && timeStringToMinutes(next.hours.start) <= EARLY_START) {
    const minute = minutesInto(today, now);
    const opensAt = DAY + timeStringToMinutes(next.hours.start) - EARLY_PUNCH_IN;
    const open = Boolean(todayRecord?.punch_in && !todayRecord.punch_out);
    const stillDueToday =
      !todayRecord?.punch_in &&
      todaySchedule.working &&
      todaySchedule.hours !== null &&
      minute < shiftMinutes(todaySchedule.hours).end;
    if (minute >= opensAt && !open && !stillDueToday) return tomorrow;
  }

  return today;
}

/**
 * Places the clock times from a correction form on a work day. On a night
 * shift "01:00" is the next morning; on a shift starting just after
 * midnight "23:45" is the evening before. Returns minutes from the date's
 * midnight.
 */
export function placeTimes(
  hours: Hours | null,
  inTime: string,
  outTime: string | null
): { in: number; out: number | null } {
  let inAt = timeStringToMinutes(inTime);
  let outAt = outTime ? timeStringToMinutes(outTime) : null;
  if (!hours) return { in: inAt, out: outAt };

  const { start, end, overnight } = shiftMinutes(hours);
  if (overnight) {
    // Halfway through the hours nobody works: before that, it's the morning after.
    if (inAt < (end - DAY + start) / 2) inAt += DAY;
  } else if (start <= EARLY_START && inAt >= DAY + start - EARLY_PUNCH_IN) {
    inAt -= DAY;
  }
  if (outAt !== null && outAt <= inAt && outAt + DAY <= end + PUNCH_OUT_GRACE) outAt += DAY;
  return { in: inAt, out: outAt };
}

/** True while the person could still punch out of that day's shift themselves. */
export function canStillPunchOut(date: string, hours: Hours | null, now: Date): boolean {
  const lastMinute = hours ? Math.max(DAY - 1, shiftMinutes(hours).end + PUNCH_OUT_GRACE) : DAY - 1;
  return minutesInto(date, now) <= lastMinute;
}
