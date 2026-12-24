import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { orError } from "@/lib/api";
import { loadCurrentDays } from "@/lib/day-board";
import { addDays } from "@/lib/schedule";
import { createAdminClient } from "@/lib/supabase/admin";
import { withSignedPhotoUrls } from "@/lib/attendance";

const UPCOMING_DAYS = 7;

export async function GET() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ msg: "Not authenticated" }, { status: 401 });
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    return NextResponse.json({ msg: "Profile not found" }, { status: 404 });
  }

  const admin = createAdminClient();

  return orError("Could not load today's attendance", async () => {
    const [{ data: branch }, [current], { data: isPlatformAdmin }, { count: teamSize }] = await Promise.all([
      profile.branch_id
        ? supabase.from("branches").select("*").eq("id", profile.branch_id).maybeSingle()
        : Promise.resolve({ data: null }),
      loadCurrentDays(admin, profile.organization_id, { userIds: [user.id], daysAhead: UPCOMING_DAYS }),
      supabase.rpc("is_platform_admin"),
      admin
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", profile.organization_id)
        .eq("manager_id", user.id)
        .eq("is_active", true),
    ]);

    // Nothing comes back for a deactivated account.
    const shift = current ? { date: current.date, ...current.day } : null;
    const upcoming = current
      ? Array.from({ length: UPCOMING_DAYS }, (_, i) => {
          const date = addDays(current.date, i + 1);
          return {
            date,
            ...current.schedule.on(date),
            leaveName: current.leaveByDate.get(date)?.leaveTypeName ?? null,
          };
        })
      : [];

    return NextResponse.json({
      profile,
      branch: branch ?? null,
      attendance: current?.record ? await withSignedPhotoUrls(supabase, current.record) : null,
      shift,
      upcoming,
      holidayToday: shift?.holidayName ?? null,
      leaveToday: current?.leave
        ? { leaveTypeName: current.leave.leaveTypeName, isHalfDay: current.leave.isHalfDay }
        : null,
      isPlatformAdmin: Boolean(isPlatformAdmin),
      isManager: Boolean(teamSize),
    });
  });
}
