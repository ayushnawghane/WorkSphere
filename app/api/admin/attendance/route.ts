import { NextRequest, NextResponse } from "next/server";
import { orError } from "@/lib/api";
import { buildAttendanceReport } from "@/lib/attendance-report";
import { requireAdmin } from "@/lib/supabase/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { todayLocalDate } from "@/lib/utils";
import { isUuid, parseYearMonth } from "@/lib/validation";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const ym = parseYearMonth(searchParams.get("year"), searchParams.get("month"), todayLocalDate());
  if (!ym) {
    return NextResponse.json({ msg: "Invalid year or month" }, { status: 422 });
  }
  const branchId = searchParams.get("branch_id");
  const employeeId = searchParams.get("employee_id");
  if ((branchId && !isUuid(branchId)) || (employeeId && !isUuid(employeeId))) {
    return NextResponse.json({ msg: "Invalid filter ID" }, { status: 422 });
  }

  return orError("Could not load attendance", async () => {
    const employees = await buildAttendanceReport(createAdminClient(), {
      organizationId: auth.organizationId,
      userIds: employeeId ? [employeeId] : null,
      branchId,
      ...ym,
    });
    return NextResponse.json({ ...ym, employees });
  });
}
