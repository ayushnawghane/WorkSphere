import { describe, expect, test } from "bun:test";
import { describeVisitTime, visitsCsv, visitStatus, type VisitReportEntry } from "@/lib/visits";

const at = (date: string, time: string) => new Date(`${date}T${time}:00+05:30`);
const visit = (over: Partial<VisitReportEntry> = {}): VisitReportEntry => ({
  id: "v",
  user_id: "u",
  visit_date: "2026-12-22",
  client_name: "Acme",
  note: null,
  check_in_at: at("2026-12-22", "10:00").toISOString(),
  check_in_lat: 18.5,
  check_in_lng: 73.8,
  check_out_at: null,
  check_out_lat: null,
  check_out_lng: null,
  status: "open",
  photo_url: null,
  employee_name: "Asha",
  employee_code: "E1",
  branch_id: null,
  branch_name: null,
  ...over,
});

describe("visits left open", () => {
  const open = visit();
  test("open for the rest of the day, not checked out after", () => {
    expect(visitStatus(open, "2026-12-22", at("2026-12-22", "23:59"))).toBe("open");
    expect(visitStatus(open, "2026-12-23", at("2026-12-23", "09:00"))).toBe("missed");
  });
  test("a late visit running past midnight is still open", () => {
    const late = visit({ check_in_at: at("2026-12-22", "22:00").toISOString() });
    expect(visitStatus(late, "2026-12-23", at("2026-12-23", "01:00"))).toBe("open");
    expect(visitStatus(late, "2026-12-23", at("2026-12-23", "10:01"))).toBe("missed");
  });
  test("closed visits stay as they are", () => {
    expect(visitStatus(visit({ status: "done" }), "2026-12-30", new Date())).toBe("done");
  });
});

test("times and CSV", () => {
  const done = visit({
    status: "done",
    check_out_at: at("2026-12-22", "11:15").toISOString(),
    check_out_lat: 18.6,
    check_out_lng: 73.9,
    client_name: "=Acme",
    note: 'Said "yes"',
  });
  expect(describeVisitTime(done)).toBe("10:00 AM to 11:15 AM, 1h 15m");
  expect(describeVisitTime(visit())).toBe("Since 10:00 AM");
  expect(describeVisitTime(visit({ status: "missed" }))).toBe("10:00 AM, not checked out");
  expect(visitsCsv([done]).split("\n")[1]).toBe(
    `"2026-12-22","E1","Asha","","'=Acme","10:00 AM","11:15 AM","75","Checked out","Said ""yes""","https://www.google.com/maps?q=18.5,73.8","https://www.google.com/maps?q=18.6,73.9"`
  );
});
