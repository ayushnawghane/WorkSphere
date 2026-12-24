import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Shift } from "@/lib/database.types";
import { orError } from "@/lib/api";
import { loadApprovedLeave } from "@/lib/attendance-report";
import { expandDateRange } from "@/lib/leave";
import { notify } from "@/lib/notifications";
import { addDays, type DaySchedule } from "@/lib/schedule";
import { loadSchedules } from "@/lib/schedule-data";
import { describeShift, findActiveShift } from "@/lib/shifts";
import { fetchAllPages, idsForFilter } from "@/lib/supabase/admin";
import { formatDate, todayLocalDate } from "@/lib/utils";
import { isUuid, isValidCalendarDate, readJsonBody } from "@/lib/validation";

type Admin = SupabaseClient<Database>;

/** Whose roster this is. Admins pass `userIds: null`, managers their direct reports. */
export interface RosterScope {
  organizationId: string;
  editorId: string;
  userIds: string[] | null;
}

export const MAX_ROSTER_DAYS = 31;

export interface RosterDay extends DaySchedule {
  date: string;
  leaveName: string | null;
}

export interface RosterPerson {
  user_id: string;
  employee_name: string;
  employee_code: string;
  branch_id: string | null;
  branch_name: string | null;
  days: RosterDay[];
}

export interface RosterWeek {
  dates: string[];
  shifts: Shift[];
  people: RosterPerson[];
}

const fail = (msg: string, status: number) => NextResponse.json({ msg }, { status });

/** Seven days from `?from=`, today by default. */
export async function readRoster(admin: Admin, scope: RosterScope, url: string) {
  const from = new URL(url).searchParams.get("from") ?? todayLocalDate();
  if (!isValidCalendarDate(from)) return fail("A valid start date is required", 422);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const range = { userIds: scope.userIds, from, to: dates[6] };

  return orError("Could not load the roster", async () => {
    const urlIds = idsForFilter(scope.userIds);
    const [profiles, schedules, approvedLeave] = await Promise.all([
      fetchAllPages(async (page, size) => {
        let query = admin
          .from("profiles")
          .select("id, full_name, employee_code, branch_id")
          .eq("organization_id", scope.organizationId)
          .eq("is_active", true);
        if (urlIds) query = query.in("id", urlIds);
        const { data, error } = await query
          .order("full_name")
          .order("id")
          .range((page - 1) * size, page * size - 1);
        if (error) throw error;
        return data;
      }),
      loadSchedules(admin, scope.organizationId, range),
      loadApprovedLeave(admin, scope.organizationId, range),
    ]);

    const week: RosterWeek = {
      dates,
      shifts: schedules.shifts.filter((s) => s.is_active),
      people: profiles
        .filter((p) => !scope.userIds || scope.userIds.includes(p.id))
        .map((p) => {
          const schedule = schedules.scheduleFor(p);
          const leave = approvedLeave(p.id, schedule);
          return {
            user_id: p.id,
            employee_name: p.full_name,
            employee_code: p.employee_code,
            branch_id: p.branch_id,
            branch_name: (p.branch_id && schedules.branchById.get(p.branch_id)?.name) || null,
            days: dates.map((date) => ({
              date,
              ...schedule.on(date),
              leaveName: leave.get(date)?.leaveTypeName ?? null,
            })),
          };
        }),
    };
    return NextResponse.json(week);
  });
}

/** Sets a shift or a day off for a range of dates, or puts them back to the usual pattern. */
export async function changeRoster(admin: Admin, scope: RosterScope, request: Request) {
  const body = await readJsonBody(request);
  if (!body) return fail("Invalid JSON body", 400);

  const userId = String(body.user_id ?? "");
  const start = String(body.start_date ?? "");
  const end = String(body.end_date ?? "");
  const choice = body.choice === "usual" || body.choice === "off" || body.choice === "shift" ? body.choice : null;

  if (!isUuid(userId)) return fail("Invalid employee ID", 422);
  if (!choice) return fail("Choose a shift, a day off, or the usual shift", 422);
  if (!isValidCalendarDate(start) || !isValidCalendarDate(end)) return fail("Valid dates are required", 422);
  if (end < start) return fail("The last day can't be before the first", 422);
  if (start < todayLocalDate()) return fail("Past days can't be changed", 422);
  if (end > addDays(start, MAX_ROSTER_DAYS - 1)) {
    return fail(`Change up to ${MAX_ROSTER_DAYS} days at a time`, 422);
  }

  return orError("Could not save the roster", async () => {
    const { data: person, error: personError } = await admin
      .from("profiles")
      .select("id")
      .eq("id", userId)
      .eq("organization_id", scope.organizationId)
      .eq("is_active", true)
      .maybeSingle();
    if (personError) throw personError;
    if (!person || (scope.userIds && !scope.userIds.includes(userId))) return fail("Employee not found", 404);

    const shift =
      choice === "shift" ? await findActiveShift(admin, scope.organizationId, String(body.shift_id ?? "")) : null;
    if (choice === "shift" && !shift) return fail("Invalid shift", 422);

    const { error } =
      choice === "usual"
        ? await admin
            .from("roster_entries")
            .delete()
            .eq("organization_id", scope.organizationId)
            .eq("user_id", userId)
            .gte("date", start)
            .lte("date", end)
        : await admin.from("roster_entries").upsert(
            expandDateRange(start, end).map((date) => ({
              user_id: userId,
              organization_id: scope.organizationId,
              date,
              shift_id: shift?.id ?? null,
              created_by: scope.editorId,
            })),
            { onConflict: "user_id,date" }
          );
    if (error) throw error;

    if (userId !== scope.editorId) {
      const day = (date: string) => formatDate(`${date}T00:00:00+05:30`);
      const what = shift ? describeShift(shift) : choice === "off" ? "Day off" : "Your usual shift";
      await notify(admin, {
        organizationId: scope.organizationId,
        userId,
        email: null,
        type: "roster_changed",
        title: "Your shifts have changed",
        body: `${day(start)}${end === start ? "" : ` to ${day(end)}`}: ${what}`,
        link: "/home",
      });
    }
    return NextResponse.json({ msg: "Roster saved" });
  });
}
