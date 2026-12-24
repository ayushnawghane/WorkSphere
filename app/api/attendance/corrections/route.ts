import { NextRequest, NextResponse } from "next/server";
import { checkCorrection } from "@/lib/corrections";
import { notifyApprovers } from "@/lib/notifications";
import { hoursOf } from "@/lib/schedule";
import { loadSchedules } from "@/lib/schedule-data";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireEmployee } from "@/lib/supabase/require-employee";
import { formatDate, formatTime, todayLocalDate } from "@/lib/utils";
import { isValidCalendarDate, readJsonBody } from "@/lib/validation";

const MAX_REASON_LENGTH = 1000;

/** The employee's own requests that are waiting or were decided. */
export async function GET() {
  const auth = await requireEmployee();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("attendance_corrections")
    .select("*")
    .eq("user_id", auth.userId)
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) {
    return NextResponse.json({ msg: "Could not load corrections" }, { status: 500 });
  }
  return NextResponse.json({ corrections: data });
}

export async function POST(request: NextRequest) {
  const auth = await requireEmployee();
  if (!auth.ok) return auth.response;

  const body = await readJsonBody(request);
  if (!body) {
    return NextResponse.json({ msg: "Invalid JSON body" }, { status: 400 });
  }
  const date = String(body.attendance_date ?? "");
  const reason = String(body.reason ?? "").trim();
  if (!reason) {
    return NextResponse.json({ msg: "Please give a reason" }, { status: 422 });
  }
  if (reason.length > MAX_REASON_LENGTH) {
    return NextResponse.json(
      { msg: `Reason must be ${MAX_REASON_LENGTH} characters or fewer` },
      { status: 422 }
    );
  }

  const admin = createAdminClient();
  let recorded = null;
  let hours = null;
  if (isValidCalendarDate(date)) {
    try {
      const [row, schedules] = await Promise.all([
        admin
          .from("attendance")
          .select("punch_in, punch_out, scheduled_start, scheduled_end")
          .eq("organization_id", auth.organizationId)
          .eq("user_id", auth.userId)
          .eq("attendance_date", date)
          .maybeSingle(),
        loadSchedules(admin, auth.organizationId, { userIds: [auth.userId], from: date, to: date }),
      ]);
      if (row.error) throw row.error;
      recorded = row.data;
      hours = hoursOf(recorded, schedules.scheduleFor(auth.profile).on(date));
    } catch (error) {
      console.error("Could not load the day for a correction:", error);
      return NextResponse.json({ msg: "Could not submit the correction" }, { status: 500 });
    }
  }

  const check = checkCorrection({
    date,
    inTime: String(body.punch_in ?? ""),
    outTime: String(body.punch_out ?? ""),
    today: todayLocalDate(),
    now: new Date(),
    joinedDate: auth.profile.start_date,
    hours,
    recorded,
  });
  if (!check.ok) {
    return NextResponse.json({ msg: check.msg }, { status: 422 });
  }

  const { data, error } = await admin
    .from("attendance_corrections")
    .insert({
      organization_id: auth.organizationId,
      user_id: auth.userId,
      attendance_date: date,
      requested_in: check.requestedIn,
      requested_out: check.requestedOut,
      reason,
    })
    .select("*")
    .single();

  if (error) {
    const alreadyWaiting = error.code === "23505";
    return NextResponse.json(
      {
        msg: alreadyWaiting
          ? "You already have a correction waiting for that day"
          : "Could not submit the correction",
      },
      { status: alreadyWaiting ? 409 : 500 }
    );
  }

  await notifyApprovers(admin, auth.profile, {
    type: "correction_submitted",
    title: `Attendance correction from ${auth.profile.full_name}`,
    body: `${formatDate(`${date}T00:00:00+05:30`)} · ${formatTime(check.requestedIn)} to ${
      check.requestedOut ? formatTime(check.requestedOut) : "not punched out"
    }`,
    adminLink: "/admin/corrections",
    teamLink: "/team/corrections",
  });

  return NextResponse.json({ correction: data });
}
