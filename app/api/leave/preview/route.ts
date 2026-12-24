import { NextRequest, NextResponse } from "next/server";
import { orError } from "@/lib/api";
import { parseLeaveDates } from "@/lib/leave";
import { breakdownTotals } from "@/lib/leave-balance";
import { loadLeaveBook } from "@/lib/leave-data";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireEmployee } from "@/lib/supabase/require-employee";

/** What a request would cost, shown while the employee fills in the form. */
export async function GET(request: NextRequest) {
  const auth = await requireEmployee();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const parsed = parseLeaveDates({
    leave_type_id: searchParams.get("leave_type_id"),
    start_date: searchParams.get("start_date"),
    end_date: searchParams.get("end_date"),
    is_half_day: searchParams.get("is_half_day") === "true",
  });
  if (!parsed.ok) {
    return NextResponse.json({ msg: parsed.msg }, { status: 422 });
  }

  return orError("Could not check your balance", async () => {
    const book = await loadLeaveBook(createAdminClient(), auth.organizationId, [auth.userId]);
    if (!book.leaveTypes.some((lt) => lt.id === parsed.dates.leave_type_id)) {
      return NextResponse.json({ msg: "Invalid leave type" }, { status: 422 });
    }

    const { data: waiting, error } = await auth.supabase
      .from("leave_requests")
      .select("*")
      .eq("user_id", auth.userId)
      .eq("status", "pending")
      .order("created_at");
    if (error) throw error;

    const { paid, unpaid } = breakdownTotals(
      book.split({ user_id: auth.userId, ...parsed.dates }, waiting)
    );
    return NextResponse.json({ paid_days: paid, unpaid_days: unpaid });
  });
}
