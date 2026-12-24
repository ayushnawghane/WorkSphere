import { describe, expect, test } from "bun:test";
import { dueReminder } from "@/lib/reminders";
import type { Attendance } from "@/lib/database.types";
import type { DaySchedule } from "@/lib/schedule";

const settings = { punch_reminders_enabled: true, punch_in_reminder_minutes: 5, punch_out_reminder_minutes: 30 };
const day: DaySchedule = {
  working: true,
  hours: { start: "09:30:00", end: "18:30:00" },
  shiftName: null,
  holidayName: null,
  rostered: false,
  rosteredOff: false,
};
const night = { ...day, hours: { start: "22:00:00", end: "06:00:00" } };
const profile = { created_at: "2026-01-01T00:00:00Z", start_date: "2026-01-01", end_date: null };
const punched = (over: Partial<Attendance> = {}) =>
  ({
    punch_in: "2026-12-22T04:00:00Z",
    punch_out: null,
    scheduled_start: null,
    scheduled_end: null,
    ...over,
  }) as Attendance;
const at = (time: string, date = "2026-12-22") => new Date(`${date}T${time}:00+05:30`);
const due = (now: Date, over: Partial<Parameters<typeof dueReminder>[0]> = {}, change = {}) =>
  dueReminder(
    { date: "2026-12-22", day, record: null, leave: null, profile, ...over },
    { ...settings, ...change },
    now
  );

describe("punch reminders", () => {
  test("punch in: from 5 minutes after the start, for an hour", () => {
    expect(due(at("09:34"))).toBeNull();
    expect(due(at("09:35"))).toBe("in");
    expect(due(at("10:34"))).toBe("in");
    expect(due(at("10:35"))).toBeNull();
  });
  test("punch out: from 30 minutes after the end, for an hour", () => {
    const record = punched();
    expect(due(at("18:59"), { record })).toBeNull();
    expect(due(at("19:00"), { record })).toBe("out");
    expect(due(at("20:00"), { record })).toBeNull();
    expect(due(at("19:00"), { record: punched({ punch_out: "2026-12-22T13:00:00Z" }) })).toBeNull();
    // Nothing to punch out of.
    expect(due(at("19:00"))).toBeNull();
  });
  test("the organization's own minutes, and off", () => {
    expect(due(at("09:30"), {}, { punch_in_reminder_minutes: 0 })).toBe("in");
    expect(due(at("09:35"), {}, { punch_in_reminder_minutes: 20 })).toBeNull();
    expect(due(at("09:35"), {}, { punch_reminders_enabled: false })).toBeNull();
  });
  test("nobody is chased on a day off or on leave", () => {
    expect(due(at("09:35"), { day: { ...day, working: false } })).toBeNull();
    const leave = { leaveTypeName: "Casual", isHalfDay: false, unpaidDays: 0 };
    expect(due(at("09:35"), { leave })).toBeNull();
    expect(due(at("09:35"), { leave: { ...leave, isHalfDay: true } })).toBeNull();
    // Came in for the other half: the punch-out one still applies.
    expect(due(at("19:00"), { leave: { ...leave, isHalfDay: true }, record: punched() })).toBe("out");
  });
  test("night shift, on both sides of midnight", () => {
    expect(due(at("22:05"), { day: night })).toBe("in");
    const record = punched({ punch_in: "2026-12-22T16:30:00Z" });
    expect(due(at("06:30", "2026-12-23"), { day: night, record })).toBe("out");
    expect(due(at("06:00", "2026-12-23"), { day: night, record })).toBeNull();
  });
  test("added to the app during the shift", () => {
    expect(due(at("09:40"), { profile: { ...profile, created_at: "2026-12-22T04:05:00Z" } })).toBeNull();
  });
  test("added ahead of their first day", () => {
    expect(due(at("09:35"), { profile: { ...profile, start_date: "2026-12-23" } })).toBeNull();
    expect(due(at("09:35"), { profile: { ...profile, start_date: "2026-12-22" } })).toBe("in");
  });
  test("no hours, no reminder", () => {
    expect(due(at("09:40"), { day: { ...day, hours: null } })).toBeNull();
  });
});
