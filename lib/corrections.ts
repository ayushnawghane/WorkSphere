import { canStillPunchOut, placeTimes, type Hours } from "@/lib/schedule";
import { isValidCalendarDate, isValidTimeOfDay } from "@/lib/validation";

/** How far back an employee can ask for a day to be corrected. */
export const CORRECTION_WINDOW_DAYS = 30;

/** Earliest date that can still be corrected, given today (both YYYY-MM-DD). */
export function earliestCorrectionDate(today: string): string {
  const ms = new Date(`${today}T00:00:00Z`).getTime() - CORRECTION_WINDOW_DAYS * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

/** Minutes from the start of a date in India -> UTC ISO timestamp. India has no daylight saving. */
export function istDateTime(date: string, minutes: number): string {
  return new Date(new Date(`${date}T00:00:00+05:30`).getTime() + minutes * 60_000).toISOString();
}

export type CorrectionCheck =
  | { ok: true; requestedIn: string; requestedOut: string | null }
  | { ok: false; msg: string };

export function checkCorrection({
  date,
  inTime,
  outTime,
  today,
  now,
  joinedDate,
  hours,
  recorded,
}: {
  date: string;
  inTime: string;
  outTime: string;
  today: string;
  now: Date;
  joinedDate: string;
  /** The hours that applied that day, to tell which times fall on the next morning. */
  hours: Hours | null;
  recorded: { punch_in: string | null; punch_out: string | null } | null;
}): CorrectionCheck {
  const fail = (msg: string): CorrectionCheck => ({ ok: false, msg });

  if (!isValidCalendarDate(date)) return fail("A valid date is required");
  if (date > today) return fail("You can't correct a future date");
  if (date < earliestCorrectionDate(today)) {
    return fail(`Corrections are only allowed for the last ${CORRECTION_WINDOW_DAYS} days`);
  }
  if (date < joinedDate) return fail("That date is before you started");
  if (!isValidTimeOfDay(inTime)) return fail("A valid punch-in time is required");
  if (outTime && !isValidTimeOfDay(outTime)) return fail("Punch-out time isn't valid");
  if (!outTime && !canStillPunchOut(date, hours, now)) return fail("Punch-out time is required for a past day");

  const placed = placeTimes(hours, inTime, outTime || null);
  const requestedIn = istDateTime(date, placed.in);
  const requestedOut = placed.out === null ? null : istDateTime(date, placed.out);
  const finalOut = requestedOut ?? recorded?.punch_out ?? null;

  if (new Date(requestedIn) > now || (requestedOut && new Date(requestedOut) > now)) {
    return fail("Times can't be in the future");
  }
  if (finalOut && new Date(finalOut) <= new Date(requestedIn)) {
    return fail("Punch-out must be after punch-in");
  }

  // Compared to the minute, since that is all the form can express.
  const sameMinute = (a: string | null, b: string | null) =>
    a === b || (a !== null && b !== null && Math.floor(+new Date(a) / 60000) === Math.floor(+new Date(b) / 60000));
  if (recorded && sameMinute(recorded.punch_in, requestedIn) && sameMinute(recorded.punch_out, finalOut)) {
    return fail("Those are already the recorded times");
  }

  return { ok: true, requestedIn, requestedOut };
}
