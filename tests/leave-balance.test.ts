import { describe, expect, test } from "bun:test";
import {
  approvedBreakdown,
  balanceForYear,
  breakdownTotals,
  countedLeaveDays,
  leaveYearEnd,
  leaveYearStart,
  splitLeave,
  type LeaveLedger,
} from "@/lib/leave-balance";
import { weekdayOf } from "@/lib/utils";

const SIX_DAY_WEEK = { countsAsLeave: (date: string) => weekdayOf(date) !== 0 };
const EVERY_DAY = { countsAsLeave: () => true };

const leave = (start_date: string, end_date = start_date, is_half_day = false) => ({
  start_date,
  end_date,
  is_half_day,
});

const ledger = (over: Partial<LeaveLedger> = {}): LeaveLedger => ({
  startMonth: 1,
  isPaidType: true,
  countsFrom: "2026-01-01",
  policies: [{ effective_from: "2000-01-01", annual_quota: 12, carry_forward_max: 0 }],
  adjustments: [],
  approved: [],
  ...over,
});

/** Approved, fully paid days starting on a date. */
const taken = (start: string, days: number) =>
  approvedBreakdown(
    {
      ...leave(start, new Date(Date.parse(`${start}T00:00:00Z`) + (days - 1) * 864e5).toISOString().slice(0, 10)),
      day_breakdown: null,
    },
    true,
    EVERY_DAY
  );

describe("leave year", () => {
  test("January to December", () => {
    expect(leaveYearStart("2026-12-31", 1)).toBe("2026-01-01");
    expect(leaveYearEnd("2026-01-01")).toBe("2026-12-31");
  });
  test("April to March", () => {
    expect(leaveYearStart("2027-03-31", 4)).toBe("2026-04-01");
    expect(leaveYearStart("2027-04-01", 4)).toBe("2027-04-01");
    expect(leaveYearEnd("2026-04-01")).toBe("2027-03-31");
  });
});

describe("days that count", () => {
  test("weekly off inside a leave is skipped", () => {
    // Fri 11 to Mon 14 December 2026, Sunday off
    expect(countedLeaveDays(leave("2026-12-11", "2026-12-14"), SIX_DAY_WEEK).map((d) => d.date)).toEqual([
      "2026-12-11",
      "2026-12-12",
      "2026-12-14",
    ]);
  });
  test("holiday inside a leave is skipped", () => {
    const calendar = { countsAsLeave: (date: string) => date !== "2026-12-25" && SIX_DAY_WEEK.countsAsLeave(date) };
    expect(countedLeaveDays(leave("2026-12-24", "2026-12-26"), calendar)).toHaveLength(2);
  });
  test("someone with no branch has every day counted", () => {
    expect(countedLeaveDays(leave("2026-12-11", "2026-12-14"), EVERY_DAY)).toHaveLength(4);
  });
  test("half day counts as half", () => {
    expect(countedLeaveDays(leave("2026-12-11", "2026-12-11", true), SIX_DAY_WEEK)).toEqual([
      { date: "2026-12-11", amount: 0.5 },
    ]);
  });
});

describe("balance", () => {
  test("quota minus used, plus adjustments", () => {
    const b = balanceForYear(
      ledger({ approved: [taken("2026-02-02", 3)], adjustments: [{ effective_date: "2026-06-01", days: 1.5 }] }),
      "2026-01-01"
    );
    expect(b).toMatchObject({ quota: 12, carried: 0, adjusted: 1.5, used: 3, available: 10.5 });
  });
  test("unused days carry over up to the limit", () => {
    const policies = [{ effective_from: "2000-01-01", annual_quota: 12, carry_forward_max: 5 }];
    expect(balanceForYear(ledger({ policies, approved: [taken("2026-02-02", 3)] }), "2027-01-01")).toMatchObject({
      carried: 5,
      available: 17,
    });
    expect(balanceForYear(ledger({ policies, approved: [taken("2026-02-02", 10)] }), "2027-01-01")).toMatchObject({
      carried: 2,
      available: 14,
    });
  });
  test("a limit of zero carries nothing", () => {
    expect(balanceForYear(ledger(), "2027-01-01").carried).toBe(0);
  });
  test("nothing builds up from before the person joined", () => {
    const policies = [{ effective_from: "2000-01-01", annual_quota: 12, carry_forward_max: 30 }];
    expect(balanceForYear(ledger({ policies, countsFrom: "2026-09-10" }), "2026-01-01").carried).toBe(0);
    expect(balanceForYear(ledger({ policies, countsFrom: "2026-09-10" }), "2027-01-01").carried).toBe(12);
  });
  test("raising the quota this year leaves last year's leftovers alone", () => {
    const policies = [
      { effective_from: "2000-01-01", annual_quota: 12, carry_forward_max: 10 },
      { effective_from: "2027-01-01", annual_quota: 20, carry_forward_max: 10 },
    ];
    expect(balanceForYear(ledger({ policies, approved: [taken("2026-02-02", 8)] }), "2027-01-01")).toMatchObject({
      quota: 20,
      carried: 4,
      available: 24,
    });
  });
  test("no quota means no limit", () => {
    const policies = [{ effective_from: "2000-01-01", annual_quota: null, carry_forward_max: 0 }];
    expect(balanceForYear(ledger({ policies }), "2026-01-01").available).toBeNull();
  });
  test("overused leave never shows below zero or carries a debt", () => {
    const policies = [{ effective_from: "2000-01-01", annual_quota: 2, carry_forward_max: 5 }];
    const l = ledger({ policies, approved: [taken("2026-02-02", 5)] });
    expect(balanceForYear(l, "2026-01-01").available).toBe(0);
    expect(balanceForYear(l, "2027-01-01")).toMatchObject({ carried: 0, available: 2 });
  });
  test("April to March counts February in the earlier year", () => {
    const l = ledger({ startMonth: 4, countsFrom: "2026-04-01", approved: [taken("2027-02-01", 2)] });
    expect(balanceForYear(l, "2026-04-01").used).toBe(2);
    expect(balanceForYear(l, "2027-04-01").used).toBe(0);
  });
});

describe("paid and unpaid split", () => {
  const days = (start: string, end: string) => countedLeaveDays(leave(start, end), EVERY_DAY);
  const quota = (annual_quota: number, carry_forward_max = 0) => [
    { effective_from: "2000-01-01", annual_quota, carry_forward_max },
  ];

  test("everything within the balance is paid", () => {
    expect(breakdownTotals(splitLeave(days("2026-12-01", "2026-12-05"), ledger()))).toEqual({ paid: 5, unpaid: 0 });
  });
  test("the last days are the unpaid ones", () => {
    const split = splitLeave(days("2026-12-01", "2026-12-05"), ledger({ policies: quota(2) }));
    expect(breakdownTotals(split)).toEqual({ paid: 2, unpaid: 3 });
    expect(split["2026-12-02"]).toEqual({ paid: 1, unpaid: 0 });
    expect(split["2026-12-03"]).toEqual({ paid: 0, unpaid: 1 });
  });
  test("half a day left makes one day half paid", () => {
    const l = ledger({ policies: quota(2), adjustments: [{ effective_date: "2026-01-01", days: -0.5 }] });
    expect(splitLeave(days("2026-12-01", "2026-12-02"), l)["2026-12-02"]).toEqual({ paid: 0.5, unpaid: 0.5 });
  });
  test("an unpaid leave type is never paid", () => {
    expect(breakdownTotals(splitLeave(days("2026-12-01", "2026-12-02"), ledger({ isPaidType: false })))).toEqual({
      paid: 0,
      unpaid: 2,
    });
  });
  test("leave across two years uses each year's own balance", () => {
    const l = ledger({ policies: quota(2), approved: [taken("2026-03-02", 1)] });
    const split = splitLeave(days("2026-12-30", "2027-01-03"), l);
    expect(split["2026-12-30"].paid).toBe(1);
    expect(split["2026-12-31"].paid).toBe(0);
    expect(split["2027-01-01"].paid).toBe(1);
    expect(split["2027-01-02"].paid).toBe(1);
    expect(split["2027-01-03"].paid).toBe(0);
  });
  test("days used in December are not also carried into January", () => {
    // 2 left in December, both taken by this same request
    const l = ledger({ policies: quota(2, 2) });
    expect(breakdownTotals(splitLeave(days("2026-12-30", "2027-01-04"), l))).toEqual({ paid: 4, unpaid: 2 });
  });
  test("a frozen split is used as it was saved", () => {
    const saved = { "2026-12-01": { paid: 0, unpaid: 1 } };
    expect(approvedBreakdown({ ...leave("2026-12-01"), day_breakdown: saved }, true, EVERY_DAY)).toBe(saved);
  });
});
