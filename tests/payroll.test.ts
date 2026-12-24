import { describe, expect, test } from "bun:test";
import { buildMonthAttendance, type LeaveDayInfo } from "@/lib/attendance";
import { buildPayrollRow, formatMinutes, payrollCsv, payrollCutoff } from "@/lib/payroll";
import { addDays, createSchedule } from "@/lib/schedule";
import type { Attendance } from "@/lib/database.types";

// December 2026 starts on a Tuesday. Sundays: 6, 13, 20, 27.
const day = (n: number) => `2026-12-${String(n).padStart(2, "0")}`;
const at = (date: string, time: string) => new Date(`${date}T${time}:00+05:30`).toISOString();
const NIGHT = { name: "Night", hours: { start: "22:00:00", end: "06:00:00" }, workingDays: [1, 2, 3, 4, 5, 6] };

function punch(n: number, inTime: string, outTime: string | null, over: Partial<Attendance> = {}) {
  const overnight = outTime !== null && outTime <= inTime;
  return {
    attendance_date: day(n),
    punch_in: at(day(n), inTime),
    punch_out: outTime && at(overnight ? addDays(day(n), 1) : day(n), outTime),
    scheduled_start: null,
    scheduled_end: null,
    ...over,
  } as Attendance;
}

/** 9:30 to 18:30, Monday to Saturday, punched on time every working day unless said otherwise. */
function december({
  rows = {},
  skip = [],
  leave = {},
  holidays = {},
  branch = true,
  shift = false,
  start_date = "2026-01-01",
  end_date = null as string | null,
  is_active = true,
  today = "2027-01-05",
  now = new Date("2027-01-05T12:00:00+05:30"),
  overtimeLimit = 30,
}: {
  rows?: Record<number, Attendance>;
  skip?: number[];
  leave?: Record<number, LeaveDayInfo>;
  holidays?: Record<number, string>;
  branch?: boolean;
  shift?: boolean;
  start_date?: string;
  end_date?: string | null;
  is_active?: boolean;
  today?: string;
  now?: Date;
  overtimeLimit?: number;
} = {}) {
  const schedule = createSchedule({
    branch: branch
      ? { name: null, hours: { start: "09:30:00", end: "18:30:00" }, workingDays: [1, 2, 3, 4, 5, 6] }
      : null,
    shifts: new Map([["night", NIGHT]]),
    assignments: shift ? [{ effective_from: "2026-01-01", shift_id: "night" }] : [],
    roster: new Map(),
    holidays: new Map(Object.entries(holidays).map(([n, name]) => [day(Number(n)), name])),
  });
  const attendance: Attendance[] = [];
  for (let n = 1; n <= 31; n++) {
    const person = { start_date, end_date };
    const usual =
      schedule.on(day(n)).working && day(n) < today && day(n) >= person.start_date && (!end_date || day(n) <= end_date);
    if (rows[n]) attendance.push(rows[n]);
    else if (usual && !skip.includes(n) && !leave[n]) {
      attendance.push(shift ? punch(n, "22:00", "06:00") : punch(n, "09:30", "18:30"));
    }
  }
  const { days } = buildMonthAttendance({
    year: 2026,
    month: 12,
    schedule,
    person: { start_date, end_date },
    todayIST: today,
    rows: attendance,
    approvedLeave: new Map(Object.entries(leave).map(([n, info]) => [day(Number(n)), info])),
  });
  return buildPayrollRow(
    { user_id: "u", employee_name: "Asha", employee_code: "E1", branch_name: "Pune", is_active, end_date, days },
    { cutoff: payrollCutoff(day(1), day(31), today), overtimeLimit, now }
  );
}

const fullLeave = (unpaidDays = 0) => ({ leaveTypeName: "Casual", isHalfDay: false, unpaidDays });
const halfLeave = (unpaidDays = 0) => ({ leaveTypeName: "Casual", isHalfDay: true, unpaidDays });

describe("payable days", () => {
  test("a full month at work pays every day, weekends included", () => {
    expect(december()).toMatchObject({
      countedDays: 31,
      payableDays: 31,
      absentDays: 0,
      lateDays: 0,
      workedMinutes: 27 * 540,
      overtimeMinutes: 0,
      checks: [],
    });
  });
  test("absences and unpaid leave come off, paid leave doesn't", () => {
    const row = december({ skip: [1, 2], leave: { 3: fullLeave(), 4: fullLeave(1), 5: fullLeave(0.5) } });
    expect(row).toMatchObject({ payableDays: 27.5, absentDays: 2, paidLeaveDays: 1.5, unpaidLeaveDays: 1.5, checks: [] });
  });
  test("half-day leave: the other half must be worked", () => {
    const worked = { rows: { 7: punch(7, "14:00", "18:30") } };
    expect(december({ ...worked, leave: { 7: halfLeave() } })).toMatchObject({ payableDays: 31, paidLeaveDays: 0.5, absentDays: 0 });
    expect(december({ ...worked, leave: { 7: halfLeave(0.5) } })).toMatchObject({ payableDays: 30.5, unpaidLeaveDays: 0.5 });
    expect(december({ leave: { 7: halfLeave() } })).toMatchObject({ payableDays: 30.5, absentDays: 0.5 });
    expect(december({ leave: { 7: halfLeave(0.5) } })).toMatchObject({ payableDays: 30, absentDays: 0.5, unpaidLeaveDays: 0.5 });
  });
  test("worked through full-day leave: paid, and flagged", () => {
    const row = december({ rows: { 8: punch(8, "09:30", "18:30") }, leave: { 8: fullLeave(1) } });
    expect(row).toMatchObject({ payableDays: 31, paidLeaveDays: 0, unpaidLeaveDays: 0 });
    expect(row.checks).toEqual([{ date: day(8), reason: expect.stringContaining("approved leave") }]);
  });
  test("holidays are paid", () => {
    expect(december({ holidays: { 25: "Christmas" } })).toMatchObject({ payableDays: 31, absentDays: 0 });
  });
  test("late marks are counted but don't touch pay", () => {
    expect(december({ rows: { 1: punch(1, "10:00", "18:30") } })).toMatchObject({ lateDays: 1, payableDays: 31 });
  });
  test("joining and leaving part way through", () => {
    expect(december({ start_date: day(10) })).toMatchObject({ countedDays: 22, payableDays: 22, absentDays: 0 });
    expect(december({ end_date: day(10), is_active: false })).toMatchObject({ countedDays: 10, payableDays: 10, checks: [] });
    expect(december({ start_date: day(10), end_date: day(12), is_active: false, skip: [11] })).toMatchObject({
      countedDays: 3,
      payableDays: 2,
    });
    // Leave and holidays after they left don't pay.
    expect(december({ end_date: day(10), is_active: false, leave: { 11: fullLeave() }, holidays: { 25: "Christmas" } })).toMatchObject({
      payableDays: 10,
      paidLeaveDays: 0,
    });
  });
  test("a punch outside those dates is flagged and not paid", () => {
    const row = december({ start_date: day(10), rows: { 9: punch(9, "09:30", "20:30") } });
    expect(row).toMatchObject({ payableDays: 22, overtimeMinutes: 0, workedMinutes: 19 * 540 });
    expect(row.checks).toHaveLength(1);
  });
  test("deactivated with no last working day", () => {
    expect(december({ is_active: false }).checks).toEqual([{ date: null, reason: expect.stringContaining("no last working day") }]);
  });
  test("no branch or shift: never absent, no overtime, flagged once", () => {
    const row = december({ branch: false, rows: { 1: punch(1, "08:00", "22:00") } });
    expect(row).toMatchObject({ payableDays: 31, absentDays: 0, overtimeMinutes: 0, workedMinutes: 840 });
    expect(row.checks).toEqual([{ date: null, reason: expect.stringContaining("No branch or shift") }]);
    expect(december({ branch: false, leave: { 7: halfLeave() } }).absentDays).toBe(0);
  });
});

describe("the month so far", () => {
  test("counts up to yesterday", () => {
    expect(december({ today: day(11), now: new Date(at(day(11), "12:00")) })).toMatchObject({
      countedDays: 10,
      payableDays: 10,
      absentDays: 0,
    });
  });
  test("the last day to count", () => {
    expect(payrollCutoff(day(1), day(31), "2027-01-01")).toBe(day(31));
    expect(payrollCutoff(day(1), day(31), day(31))).toBe(day(30));
    expect(payrollCutoff(day(1), day(31), day(1))).toBeNull();
    expect(payrollCutoff(day(1), day(31), "2026-11-20")).toBeNull();
  });
  test("nothing to count yet", () => {
    expect(december({ today: day(1), now: new Date(at(day(1), "12:00")) })).toMatchObject({ countedDays: 0, payableDays: 0, checks: [] });
  });
});

describe("missing punch-outs", () => {
  test("paid in full, no overtime, flagged", () => {
    const row = december({ rows: { 14: punch(14, "09:30", null) } });
    expect(row).toMatchObject({ payableDays: 31, overtimeMinutes: 0, workedMinutes: 26 * 540 });
    expect(row.checks).toEqual([{ date: day(14), reason: expect.stringContaining("No punch-out") }]);
  });
  test("not flagged while last night's shift is still running", () => {
    const options = { shift: true, today: day(11), rows: { 10: punch(10, "22:00", null) } };
    expect(december({ ...options, now: new Date(at(day(11), "03:00")) }).checks).toEqual([]);
    expect(december({ ...options, now: new Date(at(day(11), "13:00")) }).checks).toHaveLength(1);
  });
});

describe("overtime", () => {
  const stayed = (out: string, overtimeLimit = 30) => december({ rows: { 1: punch(1, "09:30", out) }, overtimeLimit }).overtimeMinutes;
  test("all of it counts once it reaches the limit", () => {
    expect(stayed("18:55")).toBe(0);
    expect(stayed("18:59")).toBe(0);
    expect(stayed("19:00")).toBe(30);
    expect(stayed("19:10")).toBe(40);
  });
  test("the organization's own limit", () => {
    expect(stayed("18:31", 0)).toBe(1);
    expect(stayed("18:30", 0)).toBe(0);
    expect(stayed("19:29", 60)).toBe(0);
    expect(stayed("19:30", 60)).toBe(60);
  });
  test("it is hours worked that count, not the time on the clock", () => {
    expect(december({ rows: { 1: punch(1, "11:00", "19:30") } }).overtimeMinutes).toBe(0);
    expect(december({ rows: { 1: punch(1, "08:30", "18:30") } }).overtimeMinutes).toBe(60);
  });
  test("days off and holidays: every hour, however short", () => {
    expect(december({ rows: { 6: punch(6, "10:00", "10:20") } })).toMatchObject({ overtimeMinutes: 20, payableDays: 31 });
    expect(december({ rows: { 25: punch(25, "10:00", "14:00") }, holidays: { 25: "Christmas" } })).toMatchObject({
      overtimeMinutes: 240,
      payableDays: 31,
    });
  });
  test("night shifts", () => {
    expect(december({ shift: true }).overtimeMinutes).toBe(0);
    expect(december({ shift: true, rows: { 1: punch(1, "22:00", "07:15") } }).overtimeMinutes).toBe(75);
  });
  test("the hours saved at punch-in win over today's", () => {
    const saved = { scheduled_start: "09:30:00", scheduled_end: "13:30:00" };
    expect(december({ rows: { 1: punch(1, "09:30", "18:30", saved) } }).overtimeMinutes).toBe(300);
  });
});

test("CSV", () => {
  const row = december({ rows: { 14: punch(14, "09:30", null), 1: punch(1, "09:30", "20:00") }, skip: [2] });
  const csv = payrollCsv([{ ...row, employee_name: '=Asha "A"' }], (d) => d);
  const [header, line, ...rest] = csv.split("\n");
  expect(header.split(",")).toHaveLength(12);
  expect(line).toBe(
    `"E1","'=Asha ""A""","Pune","31","30","1","0","0","0","${((24 * 540 + 630) / 60).toFixed(2)}","1.50","2026-12-14: No punch-out, so paid in full with no overtime"`
  );
  expect(rest).toEqual([]);
  expect(formatMinutes(455)).toBe("7h 35m");
});
