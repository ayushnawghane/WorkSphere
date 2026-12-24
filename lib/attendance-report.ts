import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { buildMonthAttendance, type DayEntry, type LeaveDayInfo, type MonthSummary } from "@/lib/attendance";
import { approvedBreakdown, type WorkCalendar } from "@/lib/leave-balance";
import { groupByUser, loadSchedules } from "@/lib/schedule-data";
import { fetchAllPages, idsForFilter } from "@/lib/supabase/admin";
import { todayLocalDate } from "@/lib/utils";

export interface EmployeeReport {
  user_id: string;
  employee_name: string;
  employee_code: string;
  branch_name: string | null;
  is_active: boolean;
  end_date: string | null;
  days: DayEntry[];
  summary: MonthSummary;
}

export function monthBounds(year: number, month: number) {
  const prefix = `${year}-${String(month).padStart(2, "0")}`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { startDate: `${prefix}-01`, endDate: `${prefix}-${String(lastDay).padStart(2, "0")}` };
}

/**
 * One month of attendance per employee, for the admin reports and payroll
 * pages (`userIds: null`, everyone) and a manager's team page (their
 * reports). Leaves out anyone who hadn't started or had already left, unless
 * they punched in that month.
 */
export async function buildAttendanceReport(
  admin: SupabaseClient<Database>,
  {
    organizationId,
    userIds,
    branchId,
    year,
    month,
  }: {
    organizationId: string;
    userIds: string[] | null;
    branchId?: string | null;
    year: number;
    month: number;
  }
): Promise<EmployeeReport[]> {
  const { startDate, endDate } = monthBounds(year, month);
  const todayIST = todayLocalDate();
  const urlIds = idsForFilter(userIds);

  // Attendance is paged: a month for about 40 people is already more than
  // the 1000 rows a single request returns.
  const [profiles, schedules, rows, approvedLeave] = await Promise.all([
    fetchAllPages(async (page, size) => {
      let query = admin.from("profiles").select("*").eq("organization_id", organizationId);
      if (urlIds) query = query.in("id", urlIds);
      if (branchId) query = query.eq("branch_id", branchId);
      const { data, error } = await query
        .order("full_name")
        .order("id")
        .range((page - 1) * size, page * size - 1);
      if (error) throw error;
      return data;
    }),
    loadSchedules(admin, organizationId, { userIds, from: startDate, to: endDate }),
    fetchAllPages(async (page, size) => {
      let query = admin
        .from("attendance")
        .select("*")
        .eq("organization_id", organizationId)
        .gte("attendance_date", startDate)
        .lte("attendance_date", endDate);
      if (urlIds) query = query.in("user_id", urlIds);
      const { data, error } = await query.order("id").range((page - 1) * size, page * size - 1);
      if (error) throw error;
      return data;
    }),
    loadApprovedLeave(admin, organizationId, { userIds, from: startDate, to: endDate }),
  ]);

  const rowsByUser = groupByUser(rows);

  const included = profiles.filter((p) => {
    if (userIds && !userIds.includes(p.id)) return false;
    if (rowsByUser.has(p.id)) return true;
    // Deactivated with no last working day: only the months they punched in are certain.
    if (!p.is_active && !p.end_date) return false;
    return p.start_date <= endDate && (!p.end_date || p.end_date >= startDate);
  });

  return included.map((profile) => {
    const schedule = schedules.scheduleFor(profile);

    const { days, summary } = buildMonthAttendance({
      year,
      month,
      schedule,
      person: profile,
      todayIST,
      rows: rowsByUser.get(profile.id) ?? [],
      approvedLeave: approvedLeave(profile.id, schedule),
    });

    return {
      user_id: profile.id,
      employee_name: profile.full_name,
      employee_code: profile.employee_code,
      branch_name: (profile.branch_id && schedules.branchById.get(profile.branch_id)?.name) || null,
      is_active: profile.is_active,
      end_date: profile.end_date,
      days,
      summary,
    };
  });
}

/**
 * Approved leave between two dates, as a lookup from a person to one entry
 * per day that counts as leave.
 */
export async function loadApprovedLeave(
  admin: SupabaseClient<Database>,
  organizationId: string,
  { userIds, from, to }: { userIds: string[] | null; from: string; to: string }
): Promise<(userId: string, calendar: WorkCalendar) => Map<string, LeaveDayInfo>> {
  const urlIds = idsForFilter(userIds);
  const [requests, leaveTypes] = await Promise.all([
    fetchAllPages(async (page, size) => {
      let query = admin
        .from("leave_requests")
        .select("id, user_id, start_date, end_date, is_half_day, leave_type_id, day_breakdown")
        .eq("organization_id", organizationId)
        .eq("status", "approved")
        .lte("start_date", to)
        .gte("end_date", from);
      if (urlIds) query = query.in("user_id", urlIds);
      const { data, error } = await query.order("id").range((page - 1) * size, page * size - 1);
      if (error) throw error;
      return data;
    }),
    admin.from("leave_types").select("id, name, is_paid").eq("organization_id", organizationId),
  ]);
  if (leaveTypes.error) throw leaveTypes.error;

  const typeById = new Map(leaveTypes.data.map((lt) => [lt.id, lt]));
  const byUser = groupByUser(requests);
  return (userId, calendar) => expandApprovedLeave(byUser.get(userId) ?? [], typeById, calendar);
}

/** Approved requests -> one entry per day that counts as leave. */
function expandApprovedLeave(
  requests: Array<Parameters<typeof approvedBreakdown>[0] & { leave_type_id: string }>,
  typeById: Map<string, { name: string; is_paid: boolean }>,
  calendar: WorkCalendar
): Map<string, LeaveDayInfo> {
  const byDate = new Map<string, LeaveDayInfo>();
  for (const request of requests) {
    const type = typeById.get(request.leave_type_id);
    const breakdown = approvedBreakdown(request, type?.is_paid ?? true, calendar);
    for (const [date, { unpaid }] of Object.entries(breakdown)) {
      byDate.set(date, { leaveTypeName: type?.name ?? "Leave", isHalfDay: request.is_half_day, unpaidDays: unpaid });
    }
  }
  return byDate;
}
