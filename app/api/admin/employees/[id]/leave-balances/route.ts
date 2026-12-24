import { NextRequest, NextResponse } from "next/server";
import { orError } from "@/lib/api";
import { loadLeaveBook } from "@/lib/leave-data";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/require-admin";
import { todayLocalDate } from "@/lib/utils";
import { isUuid, parseNumberField, readJsonBody } from "@/lib/validation";

const MAX_NOTE_LENGTH = 500;
const MAX_ADJUSTMENT_DAYS = 365;

type Context = { params: Promise<{ id: string }> };

async function requireEmployeeOfAdmin(context: Context) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth;

  const { id } = await context.params;
  const admin = createAdminClient();
  const { data } = isUuid(id)
    ? await admin
        .from("profiles")
        .select("id")
        .eq("id", id)
        .eq("organization_id", auth.organizationId)
        .maybeSingle()
    : { data: null };

  if (!data) {
    return { ok: false as const, response: NextResponse.json({ msg: "Employee not found" }, { status: 404 }) };
  }
  return { ok: true as const, admin, employeeId: id, userId: auth.userId, organizationId: auth.organizationId };
}

export async function GET(_request: NextRequest, context: Context) {
  const auth = await requireEmployeeOfAdmin(context);
  if (!auth.ok) return auth.response;

  return orError("Could not load leave balances", async () => {
    const [book, { data: adjustments, error }] = await Promise.all([
      loadLeaveBook(auth.admin, auth.organizationId, [auth.employeeId]),
      auth.admin
        .from("leave_adjustments")
        .select("*")
        .eq("organization_id", auth.organizationId)
        .eq("user_id", auth.employeeId)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);
    if (error) throw error;

    return NextResponse.json({
      leaveTypes: book.leaveTypes
        .filter((lt) => lt.is_active)
        .map((lt) => ({ ...lt, balance: book.balance(auth.employeeId, lt.id) })),
      adjustments: adjustments.map((a) => ({
        ...a,
        leave_type_name: book.leaveTypes.find((lt) => lt.id === a.leave_type_id)?.name ?? "Leave",
      })),
    });
  });
}

/** Adds or removes days in the current leave year. */
export async function POST(request: NextRequest, context: Context) {
  const auth = await requireEmployeeOfAdmin(context);
  if (!auth.ok) return auth.response;

  const body = await readJsonBody(request);
  const leaveTypeId = String(body?.leave_type_id ?? "");
  const days = parseNumberField(body?.days);
  const note = String(body?.note ?? "").trim();

  if (!isUuid(leaveTypeId)) {
    return NextResponse.json({ msg: "Choose a leave type" }, { status: 422 });
  }
  if (!Number.isInteger(days * 2) || days === 0 || Math.abs(days) > MAX_ADJUSTMENT_DAYS) {
    return NextResponse.json({ msg: "Days must be a whole or half number, and not zero" }, { status: 422 });
  }
  if (!note || note.length > MAX_NOTE_LENGTH) {
    return NextResponse.json({ msg: `Add a note of up to ${MAX_NOTE_LENGTH} characters` }, { status: 422 });
  }

  const { data: leaveType } = await auth.admin
    .from("leave_types")
    .select("id, annual_quota")
    .eq("id", leaveTypeId)
    .eq("organization_id", auth.organizationId)
    .maybeSingle();
  if (!leaveType) {
    return NextResponse.json({ msg: "Choose a leave type" }, { status: 422 });
  }
  if (leaveType.annual_quota === null) {
    return NextResponse.json({ msg: "This leave type has no limit, so there is nothing to adjust" }, { status: 422 });
  }

  const { data, error } = await auth.admin
    .from("leave_adjustments")
    .insert({
      organization_id: auth.organizationId,
      user_id: auth.employeeId,
      leave_type_id: leaveTypeId,
      effective_date: todayLocalDate(),
      days,
      note,
      created_by: auth.userId,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ msg: "Could not save the adjustment" }, { status: 500 });
  }
  return NextResponse.json({ adjustment: data });
}
