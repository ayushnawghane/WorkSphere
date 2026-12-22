import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { leaveRequestDayCount } from "@/lib/leave";
import { notifyOrgAdmins } from "@/lib/notifications";
import { todayLocalDate } from "@/lib/utils";
import { isUuid, isValidCalendarDate, readJsonBody } from "@/lib/validation";

const MAX_REASON_LENGTH = 1000;

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ msg: "Not authenticated" }, { status: 401 });
  }

  const [{ data: leaveTypes }, { data: requests, error }] = await Promise.all([
    supabase.from("leave_types").select("*").eq("is_active", true).order("name"),
    supabase
      .from("leave_requests")
      .select("*")
      .eq("user_id", user.id)
      .order("start_date", { ascending: false }),
  ]);

  if (error) {
    return NextResponse.json({ msg: "Could not load leave requests" }, { status: 500 });
  }

  // Informational only — days used this calendar year per leave type, from
  // approved requests. Never blocks a new application.
  const currentYear = todayLocalDate().slice(0, 4);
  const usedByType = new Map<string, number>();
  (requests ?? [])
    .filter((r) => r.status === "approved" && r.start_date.startsWith(currentYear))
    .forEach((r) => {
      usedByType.set(r.leave_type_id, (usedByType.get(r.leave_type_id) ?? 0) + leaveRequestDayCount(r));
    });

  return NextResponse.json({
    leaveTypes: leaveTypes ?? [],
    requests: requests ?? [],
    usedByType: Object.fromEntries(usedByType),
  });
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ msg: "Not authenticated" }, { status: 401 });
  }

  const body = await readJsonBody(request);
  if (!body) {
    return NextResponse.json({ msg: "Invalid JSON body" }, { status: 400 });
  }
  const leave_type_id = String(body.leave_type_id ?? "");
  const start_date = String(body.start_date ?? "");
  const end_date = String(body.end_date ?? start_date);
  const is_half_day = Boolean(body.is_half_day);
  const rawReason = body.reason ? String(body.reason).trim() : null;
  const reason = rawReason ? rawReason.slice(0, MAX_REASON_LENGTH) : null;

  if (rawReason && rawReason.length > MAX_REASON_LENGTH) {
    return NextResponse.json(
      { msg: `Reason must be ${MAX_REASON_LENGTH} characters or fewer` },
      { status: 422 }
    );
  }

  if (!isUuid(leave_type_id) || !isValidCalendarDate(start_date) || !isValidCalendarDate(end_date)) {
    return NextResponse.json({ msg: "Valid leave type and dates are required" }, { status: 422 });
  }
  if (end_date < start_date) {
    return NextResponse.json({ msg: "End date can't be before start date" }, { status: 422 });
  }
  if (is_half_day && end_date !== start_date) {
    return NextResponse.json({ msg: "Half-day leave must be a single date" }, { status: 422 });
  }

  const [{ data: leaveType }, { data: profile }] = await Promise.all([
    supabase.from("leave_types").select("id, name").eq("id", leave_type_id).eq("is_active", true).maybeSingle(),
    supabase.from("profiles").select("full_name, organization_id, is_active").eq("id", user.id).single(),
  ]);

  if (!leaveType) {
    return NextResponse.json({ msg: "Invalid leave type" }, { status: 422 });
  }
  if (!profile || !profile.is_active) {
    return NextResponse.json({ msg: "Employee not found or inactive" }, { status: 403 });
  }

  const { data: organization } = await supabase
    .from("organizations")
    .select("is_active")
    .eq("id", profile.organization_id)
    .single();

  if (!organization?.is_active) {
    return NextResponse.json({ msg: "This account has been suspended" }, { status: 403 });
  }

  const { data: overlapping } = await supabase
    .from("leave_requests")
    .select("id")
    .eq("user_id", user.id)
    .in("status", ["pending", "approved"])
    .lte("start_date", end_date)
    .gte("end_date", start_date)
    .limit(1);

  if (overlapping && overlapping.length > 0) {
    return NextResponse.json(
      { msg: "You already have a pending or approved leave request overlapping those dates" },
      { status: 409 }
    );
  }

  const { data, error } = await supabase
    .from("leave_requests")
    .insert({
      organization_id: profile.organization_id,
      user_id: user.id,
      leave_type_id,
      start_date,
      end_date,
      is_half_day,
      reason,
      status: "pending",
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ msg: "Could not submit leave request" }, { status: 500 });
  }

  await notifyOrgAdmins(createAdminClient(), profile.organization_id, {
    type: "leave_submitted",
    title: `New leave request from ${profile.full_name}`,
    body: `${leaveType.name} · ${start_date}${end_date !== start_date ? ` to ${end_date}` : ""}`,
    link: "/admin/leave-requests",
  });

  return NextResponse.json({ request: data });
}
