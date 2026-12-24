import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { PHOTO_BUCKET, buildMonthAttendance } from "@/lib/attendance";
import { todayLocalDate } from "@/lib/utils";
import { orError } from "@/lib/api";
import { loadApprovedLeave } from "@/lib/attendance-report";
import { loadSchedules } from "@/lib/schedule-data";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseYearMonth } from "@/lib/validation";

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ msg: "Not authenticated" }, { status: 401 });
  }

  const todayIST = todayLocalDate();
  const { searchParams } = new URL(request.url);
  const ym = parseYearMonth(searchParams.get("year"), searchParams.get("month"), todayIST);
  if (!ym) {
    return NextResponse.json({ msg: "Invalid year or month" }, { status: 422 });
  }
  const { year, month } = ym;

  const startDate = `${year}-${String(month).padStart(2, "0")}-01`;
  const endDay = new Date(year, month, 0).getDate(); // last day of that month
  const endDate = `${year}-${String(month).padStart(2, "0")}-${String(endDay).padStart(2, "0")}`;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (!profile) {
    return NextResponse.json({ msg: "Profile not found" }, { status: 404 });
  }

  const admin = createAdminClient();
  const range = { userIds: [user.id], from: startDate, to: endDate };

  return orError("Could not load attendance history", async () => {
    const [{ data: rows, error }, schedules, approvedLeave] = await Promise.all([
      supabase
        .from("attendance")
        .select("*")
        .eq("user_id", user.id)
        .gte("attendance_date", startDate)
        .lte("attendance_date", endDate),
      loadSchedules(admin, profile.organization_id, range),
      loadApprovedLeave(admin, profile.organization_id, range),
    ]);
    if (error) throw error;

    const attendance = rows ?? [];

    const schedule = schedules.scheduleFor(profile);

    // Sign every photo path in one batched call instead of per-row round trips.
    const paths = attendance
      .flatMap((r) => [r.punch_in_photo_url, r.punch_out_photo_url])
      .filter((p): p is string => Boolean(p));

    const urlByPath = new Map<string, string>();
    if (paths.length > 0) {
      const { data: signed } = await supabase.storage
        .from(PHOTO_BUCKET)
        .createSignedUrls(paths, 3600);
      signed?.forEach((s) => {
        if (s.path && s.signedUrl) urlByPath.set(s.path, s.signedUrl);
      });
    }

    const withPhotos = attendance.map((r) => ({
      ...r,
      punch_in_photo_url: r.punch_in_photo_url
        ? urlByPath.get(r.punch_in_photo_url) ?? null
        : null,
      punch_out_photo_url: r.punch_out_photo_url
        ? urlByPath.get(r.punch_out_photo_url) ?? null
        : null,
    }));

    const { days, summary } = buildMonthAttendance({
      year,
      month,
      schedule,
      person: profile,
      todayIST,
      rows: withPhotos,
      approvedLeave: approvedLeave(user.id, schedule),
    });

    return NextResponse.json({ year, month, days: [...days].reverse(), summary });
  });
}
