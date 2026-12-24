import type { SupabaseClient } from "@supabase/supabase-js";
import type { Attendance, Database, Profile } from "@/lib/database.types";
import type { LeaveDayInfo } from "@/lib/attendance";
import { loadApprovedLeave } from "@/lib/attendance-report";
import { groupByUser, loadSchedules } from "@/lib/schedule-data";
import {
  addDays,
  currentWorkDate,
  hoursOf,
  isEmployedOn,
  isLatePunch,
  minutesInto,
  shiftMinutes,
  type DaySchedule,
  type Hours,
  type WorkSchedule,
} from "@/lib/schedule";
import { fetchAllPages, idsForFilter } from "@/lib/supabase/admin";
import { todayLocalDate } from "@/lib/utils";

/** A person on the day their next punch belongs to: last night's shift until it is over, otherwise today. */
export interface CurrentDay {
  profile: Profile;
  branchName: string | null;
  date: string;
  day: DaySchedule;
  record: Attendance | null;
  leave: LeaveDayInfo | null;
  schedule: WorkSchedule;
  leaveByDate: ReadonlyMap<string, LeaveDayInfo>;
}

/**
 * Where each active person stands right now. Takes the service-role client,
 * so the caller must already have checked who may be seen.
 */
export async function loadCurrentDays(
  admin: SupabaseClient<Database>,
  organizationId: string,
  { userIds, now = new Date(), daysAhead = 1 }: { userIds: string[] | null; now?: Date; daysAhead?: number }
): Promise<CurrentDay[]> {
  const today = todayLocalDate();
  const from = addDays(today, -1);
  // The work date can be tomorrow, so look one day further.
  const to = addDays(today, daysAhead + 1);
  const urlIds = idsForFilter(userIds);

  const [profiles, schedules, rows, approvedLeave] = await Promise.all([
    fetchAllPages(async (page, size) => {
      let query = admin.from("profiles").select("*").eq("organization_id", organizationId).eq("is_active", true);
      if (urlIds) query = query.in("id", urlIds);
      const { data, error } = await query
        .order("full_name")
        .order("id")
        .range((page - 1) * size, page * size - 1);
      if (error) throw error;
      return data;
    }),
    loadSchedules(admin, organizationId, { userIds, from, to }),
    fetchAllPages(async (page, size) => {
      let query = admin
        .from("attendance")
        .select("*")
        .eq("organization_id", organizationId)
        .gte("attendance_date", from)
        .lte("attendance_date", addDays(today, 1));
      if (urlIds) query = query.in("user_id", urlIds);
      const { data, error } = await query.order("id").range((page - 1) * size, page * size - 1);
      if (error) throw error;
      return data;
    }),
    loadApprovedLeave(admin, organizationId, { userIds, from, to }),
  ]);

  const rowsByUser = groupByUser(rows);
  const wanted = userIds && new Set(userIds);

  return profiles
    .filter((profile) => !wanted || wanted.has(profile.id))
    .map((profile) => {
      const schedule = schedules.scheduleFor(profile);
      const own = new Map((rowsByUser.get(profile.id) ?? []).map((r) => [r.attendance_date, r]));
      const date = currentWorkDate({ today, now, schedule, recordOn: (d) => own.get(d) ?? null });
      const leaveByDate = approvedLeave(profile.id, schedule);
      return {
        profile,
        branchName: (profile.branch_id && schedules.branchById.get(profile.branch_id)?.name) || null,
        date,
        day: schedule.on(date),
        record: own.get(date) ?? null,
        leave: leaveByDate.get(date) ?? null,
        schedule,
        leaveByDate,
      };
    });
}

export type BoardStatus = "in" | "late" | "waiting" | "leave" | "done" | "off";

export interface BoardEntry {
  user_id: string;
  employee_name: string;
  employee_code: string;
  branch_id: string | null;
  branch_name: string | null;
  status: BoardStatus;
  /** The day they are on, which is yesterday for a night shift still running. */
  work_date: string;
  punch_in: string | null;
  punch_out: string | null;
  is_late: boolean;
  shift_name: string | null;
  hours: Hours | null;
  /** Due by now, but no punch yet. */
  overdue: boolean;
  leave_name: string | null;
  is_half_day: boolean;
  holiday_name: string | null;
}

export function toBoardEntry({ profile, branchName, date, day, record, leave }: CurrentDay, now: Date): BoardEntry {
  const is_late = isLatePunch(date, record, day);
  const hours = hoursOf(record, day);

  let status: BoardStatus;
  if (record?.punch_in && record.punch_out) status = "done";
  else if (record?.punch_in) status = is_late ? "late" : "in";
  else if (day.holidayName) status = "off";
  else if (leave) status = "leave";
  else status = day.working && isEmployedOn(profile, date) ? "waiting" : "off";

  return {
    user_id: profile.id,
    employee_name: profile.full_name,
    employee_code: profile.employee_code,
    branch_id: profile.branch_id,
    branch_name: branchName,
    status,
    work_date: date,
    punch_in: record?.punch_in ?? null,
    punch_out: record?.punch_out ?? null,
    is_late,
    shift_name: day.shiftName,
    hours,
    overdue: status === "waiting" && hours !== null && minutesInto(date, now) > shiftMinutes(hours).start,
    leave_name: leave?.leaveTypeName ?? null,
    is_half_day: leave?.isHalfDay ?? false,
    holiday_name: day.holidayName,
  };
}

export async function loadDayBoard(
  admin: SupabaseClient<Database>,
  organizationId: string,
  userIds: string[] | null
): Promise<BoardEntry[]> {
  const now = new Date();
  const people = await loadCurrentDays(admin, organizationId, { userIds, now });
  return people.map((person) => toBoardEntry(person, now));
}
