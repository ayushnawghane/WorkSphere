import { NextRequest, NextResponse } from "next/server";
import { orError } from "@/lib/api";
import { buildAttendanceReport } from "@/lib/attendance-report";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireManager } from "@/lib/supabase/require-manager";
import { todayLocalDate } from "@/lib/utils";
import { parseYearMonth } from "@/lib/validation";

export async function GET(request: NextRequest) {
  const auth = await requireManager();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const ym = parseYearMonth(searchParams.get("year"), searchParams.get("month"), todayLocalDate());
  if (!ym) {
    return NextResponse.json({ msg: "Invalid year or month" }, { status: 422 });
  }

  return orError("Could not load attendance", async () => {
    const employees = await buildAttendanceReport(createAdminClient(), {
      organizationId: auth.organizationId,
      userIds: auth.teamIds,
      ...ym,
    });
    return NextResponse.json({ ...ym, employees });
  });
}
