import { describe, expect, test } from "bun:test";
import {
  addDays,
  canStillPunchOut,
  createSchedule,
  currentWorkDate,
  formatHours,
  isLatePunch,
  placeTimes,
  shiftMinutes,
  type PunchRecord,
  type ScheduleSource,
  type ShiftPattern,
} from "@/lib/schedule";

const WEEK = [1, 2, 3, 4, 5, 6];
const pattern = (name: string | null, start: string, end: string, workingDays = WEEK): ShiftPattern => ({
  name,
  hours: { start, end },
  workingDays,
});
const shifts = new Map([
  ["night", pattern("Night", "22:00:00", "06:00:00")],
  ["early", pattern("Early", "00:30:00", "08:30:00")],
  ["morning", pattern("Morning", "07:00:00", "15:00:00")],
  ["evening", pattern("Evening", "15:00:00", "23:00:00")],
]);
const make = (over: Partial<ScheduleSource> = {}) =>
  createSchedule({
    branch: pattern(null, "09:30:00", "18:30:00"),
    shifts,
    assignments: [],
    roster: new Map(),
    holidays: new Map(),
    ...over,
  });
const usual = (shift_id: string) => ({ assignments: [{ effective_from: "2026-01-01", shift_id }] });
const at = (date: string, time: string) => new Date(`${date}T${time}:00+05:30`);
const record = (punchIn: Date | null, punchOut: Date | null = null, saved?: [string, string]): PunchRecord => ({
  punch_in: punchIn?.toISOString() ?? null,
  punch_out: punchOut?.toISOString() ?? null,
  scheduled_start: saved?.[0] ?? null,
  scheduled_end: saved?.[1] ?? null,
});

// 2026-12-22 is a Tuesday, 2026-12-27 a Sunday.
describe("which hours apply", () => {
  test("branch hours when nothing else is set", () => {
    expect(make().on("2026-12-22")).toMatchObject({ working: true, shiftName: null, hours: { start: "09:30:00" } });
    expect(make().on("2026-12-27").working).toBe(false);
  });
  test("an assigned shift applies from its start date only", () => {
    const schedule = make({
      assignments: [
        { effective_from: "2026-12-24", shift_id: null },
        { effective_from: "2026-12-22", shift_id: "night" },
      ],
    });
    expect(schedule.on("2026-12-21").shiftName).toBeNull();
    expect(schedule.on("2026-12-22").shiftName).toBe("Night");
    expect(schedule.on("2026-12-23").shiftName).toBe("Night");
    expect(schedule.on("2026-12-24").shiftName).toBeNull();
  });
  test("a roster entry beats the shift, a holiday beats the roster", () => {
    const schedule = make({
      ...usual("night"),
      roster: new Map([
        ["2026-12-22", "morning"],
        ["2026-12-23", null],
        ["2026-12-25", "morning"],
        ["2026-12-27", "morning"],
      ]),
      holidays: new Map([["2026-12-25", "Christmas"]]),
    });
    expect(schedule.on("2026-12-22")).toMatchObject({ working: true, shiftName: "Morning", rostered: true });
    expect(schedule.on("2026-12-23")).toMatchObject({ working: false, rosteredOff: true, shiftName: null });
    expect(schedule.on("2026-12-25")).toMatchObject({ working: false, holidayName: "Christmas" });
    expect(schedule.on("2026-12-27").working).toBe(true); // rostered on a Sunday
  });
  test("leave counts rostered days, not days off or holidays", () => {
    const schedule = make({
      roster: new Map<string, string | null>([["2026-12-23", null], ["2026-12-27", "morning"]]),
      holidays: new Map([["2026-12-25", "Christmas"]]),
    });
    expect(["22", "23", "25", "27"].map((d) => schedule.countsAsLeave(`2026-12-${d}`))).toEqual([true, false, false, true]);
  });
  test("with no branch and no shift, every day but holidays counts for leave", () => {
    const schedule = make({ branch: null, holidays: new Map([["2026-12-25", "Christmas"]]) });
    expect(schedule.on("2026-12-22")).toMatchObject({ working: false, hours: null });
    expect(schedule.countsAsLeave("2026-12-27")).toBe(true);
    expect(schedule.countsAsLeave("2026-12-25")).toBe(false);
  });
});

describe("overnight hours", () => {
  test("an end at or before the start is the next day", () => {
    expect(shiftMinutes({ start: "22:00", end: "06:00" })).toEqual({ start: 1320, end: 1800, overnight: true });
    expect(shiftMinutes({ start: "16:00", end: "00:00" })).toEqual({ start: 960, end: 1440, overnight: true });
    expect(shiftMinutes({ start: "09:30", end: "18:30" }).overnight).toBe(false);
    expect(formatHours({ start: "22:00:00", end: "06:00:00" })).toBe("10:00 PM to 6:00 AM");
  });
  test("days add up across months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });
});

describe("which day a punch belongs to", () => {
  const pick = (now: Date, today: string, schedule = make(), records: Record<string, PunchRecord> = {}) =>
    currentWorkDate({ today, now, schedule, recordOn: (date) => records[date] ?? null });

  test("day shift: today", () => {
    expect(pick(at("2026-12-22", "09:25"), "2026-12-22")).toBe("2026-12-22");
    // Forgot to punch out yesterday, now arriving for today.
    const open = { "2026-12-21": record(at("2026-12-21", "09:30")) };
    expect(pick(at("2026-12-22", "09:25"), "2026-12-22", make(), open)).toBe("2026-12-22");
  });
  test("night shift: punching out in the morning belongs to the day before", () => {
    const night = make(usual("night"));
    const open = { "2026-12-31": record(at("2026-12-31", "21:55")) };
    expect(pick(at("2027-01-01", "06:05"), "2027-01-01", night, open)).toBe("2026-12-31");
    expect(pick(at("2027-01-01", "12:00"), "2027-01-01", night, open)).toBe("2026-12-31");
    expect(pick(at("2027-01-01", "12:01"), "2027-01-01", night, open)).toBe("2027-01-01");
  });
  test("night shift: arriving after midnight is still last night", () => {
    const night = make(usual("night"));
    expect(pick(at("2026-12-23", "00:20"), "2026-12-23", night)).toBe("2026-12-22");
    expect(pick(at("2026-12-23", "06:00"), "2026-12-23", night)).toBe("2026-12-23");
  });
  test("leaving early doesn't open the next day until the shift is over", () => {
    const night = make(usual("night"));
    const done = { "2026-12-22": record(at("2026-12-22", "22:00"), at("2026-12-23", "04:00")) };
    expect(pick(at("2026-12-23", "04:01"), "2026-12-23", night, done)).toBe("2026-12-22");
    expect(pick(at("2026-12-23", "06:30"), "2026-12-23", night, done)).toBe("2026-12-23");
  });
  test("no shift last night means no spill into this morning", () => {
    // Sunday off, so 1 AM on Monday is Monday.
    expect(pick(at("2026-12-28", "01:00"), "2026-12-28", make(usual("night")))).toBe("2026-12-28");
  });
  test("a forgotten punch-out doesn't swallow the next shift", () => {
    const schedule = make({ ...usual("night"), roster: new Map([["2026-12-23", "morning"]]) });
    const open = { "2026-12-22": record(at("2026-12-22", "22:00")) };
    expect(pick(at("2026-12-23", "05:59"), "2026-12-23", schedule, open)).toBe("2026-12-22");
    expect(pick(at("2026-12-23", "06:45"), "2026-12-23", schedule, open)).toBe("2026-12-23");
  });
  test("an evening shift that runs past midnight still closes on its own day", () => {
    const open = { "2026-12-22": record(at("2026-12-22", "15:00")) };
    expect(pick(at("2026-12-23", "00:15"), "2026-12-23", make(usual("evening")), open)).toBe("2026-12-22");
  });
  test("the hours saved at punch-in decide, even if the shift changed since", () => {
    const open = { "2026-12-22": record(at("2026-12-22", "22:00"), null, ["22:00:00", "06:00:00"]) };
    expect(pick(at("2026-12-23", "06:05"), "2026-12-23", make(), open)).toBe("2026-12-22");
  });
  test("a shift just after midnight can be punched into the evening before", () => {
    const early = make(usual("early"));
    const doneToday = { "2026-12-22": record(at("2026-12-22", "00:30"), at("2026-12-22", "08:30")) };
    expect(pick(at("2026-12-22", "22:29"), "2026-12-22", early, doneToday)).toBe("2026-12-22");
    expect(pick(at("2026-12-22", "22:30"), "2026-12-22", early, doneToday)).toBe("2026-12-23");
    expect(pick(at("2026-12-23", "00:10"), "2026-12-23", early, doneToday)).toBe("2026-12-23");
    // Still at work: finish today first.
    const open = { "2026-12-22": record(at("2026-12-22", "00:30")) };
    expect(pick(at("2026-12-22", "23:00"), "2026-12-22", early, open)).toBe("2026-12-22");
    // Saturday night before a Sunday off.
    expect(pick(at("2026-12-26", "23:00"), "2026-12-26", early)).toBe("2026-12-26");
  });
});

describe("late marks", () => {
  const day = (shift?: string) => make(shift ? usual(shift) : {}).on("2026-12-22");
  test("ten minutes of grace", () => {
    expect(isLatePunch("2026-12-22", record(at("2026-12-22", "09:40")), day())).toBe(false);
    expect(isLatePunch("2026-12-22", record(at("2026-12-22", "09:41")), day())).toBe(true);
  });
  test("measured from the night the shift started", () => {
    expect(isLatePunch("2026-12-22", record(at("2026-12-22", "22:05")), day("night"))).toBe(false);
    expect(isLatePunch("2026-12-22", record(at("2026-12-23", "00:20")), day("night"))).toBe(true);
    expect(isLatePunch("2026-12-22", record(at("2026-12-21", "23:50")), day("early"))).toBe(false);
  });
  test("saved hours win over current ones", () => {
    const saved = record(at("2026-12-22", "10:00"), null, ["10:00:00", "19:00:00"]);
    expect(isLatePunch("2026-12-22", saved, day())).toBe(false);
  });
  test("nobody is late on a rostered day off, or with no hours", () => {
    const off = make({ roster: new Map([["2026-12-22", null]]) }).on("2026-12-22");
    expect(isLatePunch("2026-12-22", record(at("2026-12-22", "13:00")), off)).toBe(false);
    const none = make({ branch: null }).on("2026-12-22");
    expect(isLatePunch("2026-12-22", record(at("2026-12-22", "13:00")), none)).toBe(false);
  });
});

describe("placing correction times", () => {
  const night = { start: "22:00", end: "06:00" };
  test("night shift", () => {
    expect(placeTimes(night, "22:00", "06:00")).toEqual({ in: 1320, out: 1800 });
    expect(placeTimes(night, "22:00", "23:30")).toEqual({ in: 1320, out: 1410 });
    expect(placeTimes(night, "00:30", "06:00")).toEqual({ in: 1470, out: 1800 });
    expect(placeTimes(night, "21:45", null)).toEqual({ in: 1305, out: null });
  });
  test("evening shift running past midnight", () => {
    expect(placeTimes({ start: "15:00", end: "23:00" }, "15:00", "00:20")).toEqual({ in: 900, out: 1460 });
  });
  test("shift just after midnight, punched in the evening before", () => {
    expect(placeTimes({ start: "00:30", end: "08:30" }, "23:50", "08:30")).toEqual({ in: -10, out: 510 });
  });
  test("day shift, and no hours, stay on the same day", () => {
    expect(placeTimes({ start: "09:30", end: "18:30" }, "18:30", "09:30")).toEqual({ in: 1110, out: 570 });
    expect(placeTimes(null, "22:00", "06:00")).toEqual({ in: 1320, out: 360 });
  });
  test("punching out yourself stays possible until six hours after the end", () => {
    expect(canStillPunchOut("2026-12-22", night, at("2026-12-23", "12:00"))).toBe(true);
    expect(canStillPunchOut("2026-12-22", night, at("2026-12-23", "12:01"))).toBe(false);
    expect(canStillPunchOut("2026-12-22", null, at("2026-12-22", "23:59"))).toBe(true);
    expect(canStillPunchOut("2026-12-22", null, at("2026-12-23", "00:00"))).toBe(false);
  });
});
