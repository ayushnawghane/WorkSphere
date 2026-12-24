import { NextRequest, NextResponse } from "next/server";
import { orError } from "@/lib/api";
import { buildAttendanceReport, monthBounds } from "@/lib/attendance-report";
import { buildPayrollRow, payrollCutoff } from "@/lib/payroll";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/require-admin";
import { todayLocalDate } from "@/lib/utils";
import { isUuid, parseYearMonth } from "@/lib/validation";

/** Days to pay and overtime for one month, one row per person. */
export async function GET(request: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const today = todayLocalDate();
  const ym = parseYearMonth(searchParams.get("year"), searchParams.get("month"), today);
  if (!ym) return NextResponse.json({ msg: "Invalid year or month" }, { status: 422 });
  const branchId = searchParams.get("branch_id");
  if (branchId && !isUuid(branchId)) return NextResponse.json({ msg: "Invalid branch" }, { status: 422 });

  return orError("Could not load payroll", async () => {
    const admin = createAdminClient();
    const { startDate, endDate } = monthBounds(ym.year, ym.month);
    const cutoff = payrollCutoff(startDate, endDate, today);
    const now = new Date();

    const [organization, reports] = await Promise.all([
      admin.from("organizations").select("overtime_min_minutes").eq("id", auth.organizationId).single(),
      cutoff
        ? buildAttendanceReport(admin, { organizationId: auth.organizationId, userIds: null, branchId, ...ym })
        : [],
    ]);
    if (organization.error) throw organization.error;
    const overtimeLimit = organization.data.overtime_min_minutes;

    return NextResponse.json({
      ...ym,
      cutoff,
      month_complete: cutoff === endDate,
      overtime_min_minutes: overtimeLimit,
      // Someone who starts later this month has nothing to pay yet.
      people: reports
        .map((report) => buildPayrollRow(report, { cutoff, overtimeLimit, now }))
        .filter((row) => row.countedDays > 0 || row.checks.length > 0),
    });
  });
}
