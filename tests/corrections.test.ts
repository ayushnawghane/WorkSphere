import { describe, expect, test } from "bun:test";
import { checkCorrection, earliestCorrectionDate, istDateTime } from "@/lib/corrections";

const base = {
  date: "2026-12-22",
  inTime: "09:30",
  outTime: "18:30",
  today: "2026-12-23",
  now: new Date("2026-12-23T08:00:00Z"), // 1:30 PM in India
  joinedDate: "2026-01-01",
  hours: { start: "09:30:00", end: "18:30:00" },
  recorded: null,
};
const msg = (over: Partial<Parameters<typeof checkCorrection>[0]>) => {
  const result = checkCorrection({ ...base, ...over });
  return result.ok ? null : result.msg;
};

describe("attendance corrections", () => {
  test("times are read as India time", () => {
    expect(istDateTime("2026-12-22", 570)).toBe("2026-12-22T04:00:00.000Z");
    expect(istDateTime("2026-12-22", 120)).toBe("2026-12-21T20:30:00.000Z");
  });
  test("a complete past day is accepted", () => {
    expect(checkCorrection(base)).toEqual({
      ok: true,
      requestedIn: "2026-12-22T04:00:00.000Z",
      requestedOut: "2026-12-22T13:00:00.000Z",
    });
  });
  test("only the last 30 days", () => {
    expect(earliestCorrectionDate("2026-12-23")).toBe("2026-11-23");
    expect(msg({ date: "2026-11-23" })).toBeNull();
    expect(msg({ date: "2026-11-22" })).toContain("30 days");
  });
  test("no future date or time", () => {
    expect(msg({ date: "2026-12-24" })).toContain("future");
    expect(msg({ date: "2026-12-23", inTime: "09:30", outTime: "14:00" })).toContain("future");
  });
  test("a past day needs both times, today doesn't", () => {
    expect(msg({ outTime: "" })).toContain("required for a past day");
    expect(msg({ date: "2026-12-23", outTime: "" })).toBeNull();
  });
  test("punch-out must be after punch-in", () => {
    expect(msg({ inTime: "18:30", outTime: "09:30" })).toContain("after punch-in");
    expect(msg({ outTime: "09:30" })).toContain("after punch-in");
  });
  test("night shift: morning times belong to the day after", () => {
    const night = { hours: { start: "22:00:00", end: "06:00:00" }, inTime: "22:00", outTime: "06:00" };
    expect(checkCorrection({ ...base, ...night })).toEqual({
      ok: true,
      requestedIn: "2026-12-22T16:30:00.000Z",
      requestedOut: "2026-12-23T00:30:00.000Z",
    });
    // Tonight's shift hasn't ended, so neither time can have happened yet.
    expect(msg({ ...night, date: "2026-12-23" })).toContain("future");
    // 11:30 AM the morning after: they can still punch out themselves.
    expect(msg({ ...night, outTime: "", now: new Date("2026-12-23T06:00:00Z") })).toBeNull();
    expect(msg({ ...night, outTime: "" })).toContain("required for a past day");
  });
  test("a recorded punch-out still applies when none is given", () => {
    const recorded = { punch_in: istDateTime("2026-12-23", 540), punch_out: istDateTime("2026-12-23", 600) };
    expect(msg({ date: "2026-12-23", inTime: "11:00", outTime: "", recorded })).toContain("after punch-in");
  });
  test("asking for the recorded times again is refused", () => {
    const recorded = { punch_in: "2026-12-22T04:00:41.000Z", punch_out: "2026-12-22T13:00:12.000Z" };
    expect(msg({ recorded })).toContain("already the recorded times");
    expect(msg({ recorded, outTime: "18:31" })).toBeNull();
  });
  test("not before joining, and not with bad input", () => {
    expect(msg({ joinedDate: "2026-12-23" })).toContain("before you started");
    expect(msg({ date: "2026-02-31" })).toContain("valid date");
    expect(msg({ inTime: "25:00" })).toContain("punch-in time");
  });
});
