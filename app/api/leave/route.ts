import { NextRequest, NextResponse } from "next/server";
import { orError } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireEmployee } from "@/lib/supabase/require-employee";
import { approvedBreakdown, breakdownTotals, formatDays } from "@/lib/leave-balance";
import { loadLeaveBook } from "@/lib/leave-data";
import { parseLeaveDates } from "@/lib/leave";
import { notifyApprovers } from "@/lib/notifications";
import { readJsonBody } from "@/lib/validation";

const MAX_REASON_LENGTH = 1000;

export async function GET() {
  const auth = await requireEmployee();
  if (!auth.ok) return auth.response;

  return orError("Could not load leave requests", async () => {
    const { data: requests, error } = await auth.supabase
      .from("leave_requests")
      .select("*")
      .eq("user_id", auth.userId)
      .order("start_date", { ascending: false });
    if (error) throw error;

    const book = await loadLeaveBook(createAdminClient(), auth.organizationId, [auth.userId]);
    const paidTypes = new Map(book.leaveTypes.map((lt) => [lt.id, lt.is_paid]));
    const waiting = requests
      .filter((r) => r.status === "pending")
      .sort((a, b) => a.created_at.localeCompare(b.created_at));

    return NextResponse.json({
      leaveYearStartMonth: book.leaveYearStartMonth,
      leaveTypes: book.leaveTypes
        .filter((lt) => lt.is_active)
        .map((lt) => ({ ...lt, balance: book.balance(auth.userId, lt.id) })),
      requests: requests.map((r) => {
        const { paid, unpaid } = breakdownTotals(
          r.status === "approved"
            ? approvedBreakdown(r, paidTypes.get(r.leave_type_id) ?? true, book.calendarFor(auth.userId))
            : book.split(r, r.status === "pending" ? waiting.slice(0, waiting.indexOf(r)) : [])
        );
        return {
          ...r,
          leave_type_name: book.leaveTypes.find((lt) => lt.id === r.leave_type_id)?.name ?? "Leave",
          paid_days: paid,
          unpaid_days: unpaid,
        };
      }),
    });
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireEmployee();
  if (!auth.ok) return auth.response;
  const { supabase, profile } = auth;

  const body = await readJsonBody(request);
  if (!body) {
    return NextResponse.json({ msg: "Invalid JSON body" }, { status: 400 });
  }
  const reason = body.reason ? String(body.reason).trim() || null : null;
  if (reason && reason.length > MAX_REASON_LENGTH) {
    return NextResponse.json(
      { msg: `Reason must be ${MAX_REASON_LENGTH} characters or fewer` },
      { status: 422 }
    );
  }

  const parsed = parseLeaveDates(body);
  if (!parsed.ok) {
    return NextResponse.json({ msg: parsed.msg }, { status: 422 });
  }
  const { leave_type_id, start_date, end_date, is_half_day } = parsed.dates;

  return orError("Could not submit leave request", async () => {
    const admin = createAdminClient();
    const book = await loadLeaveBook(admin, auth.organizationId, [auth.userId]);
    const leaveType = book.leaveTypes.find((lt) => lt.id === leave_type_id && lt.is_active);
    if (!leaveType) {
      return NextResponse.json({ msg: "Invalid leave type" }, { status: 422 });
    }

    const { data: waiting, error: waitingError } = await supabase
      .from("leave_requests")
      .select("*")
      .eq("user_id", auth.userId)
      .eq("status", "pending")
      .order("created_at");
    if (waitingError) throw waitingError;

    const split = book.split({ user_id: auth.userId, ...parsed.dates }, waiting);
    if (Object.keys(split).length === 0) {
      return NextResponse.json(
        { msg: "Those dates are already weekly offs or holidays, so no leave is needed" },
        { status: 422 }
      );
    }

    const { data: overlapping, error: overlapError } = await supabase
      .from("leave_requests")
      .select("id")
      .eq("user_id", auth.userId)
      .in("status", ["pending", "approved"])
      .lte("start_date", end_date)
      .gte("end_date", start_date)
      .limit(1);
    if (overlapError) throw overlapError;
    if (overlapping.length > 0) {
      return NextResponse.json(
        { msg: "You already have a pending or approved leave request overlapping those dates" },
        { status: 409 }
      );
    }

    const { data, error } = await supabase
      .from("leave_requests")
      .insert({
        organization_id: auth.organizationId,
        user_id: auth.userId,
        leave_type_id,
        start_date,
        end_date,
        is_half_day,
        reason,
        status: "pending",
      })
      .select("*")
      .single();
    if (error) throw error;

    const { unpaid } = breakdownTotals(split);
    await notifyApprovers(admin, profile, {
      type: "leave_submitted",
      title: `New leave request from ${profile.full_name}`,
      body: `${leaveType.name} · ${start_date}${end_date !== start_date ? ` to ${end_date}` : ""}${
        unpaid > 0 ? ` · ${formatDays(unpaid)} without pay` : ""
      }`,
      adminLink: "/admin/leave-requests",
      teamLink: "/team/leave-requests",
    });

    return NextResponse.json({ request: data });
  });
}
