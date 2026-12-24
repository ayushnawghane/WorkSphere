import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, DayBreakdown, LeaveRequest, LeaveType } from "@/lib/database.types";
import { fetchAllPages, idsForFilter } from "@/lib/supabase/admin";
import { loadSchedules } from "@/lib/schedule-data";
import { todayLocalDate } from "@/lib/utils";
import {
  approvedBreakdown,
  balanceForYear,
  countedLeaveDays,
  leaveYearStart,
  splitLeave,
  type LeaveBalance,
  type LeaveLedger,
  type WorkCalendar,
} from "@/lib/leave-balance";

type Admin = SupabaseClient<Database>;

export interface LeaveBook {
  leaveTypes: LeaveType[];
  leaveYearStartMonth: number;
  calendarFor(userId: string): WorkCalendar;
  /** Balance in the leave year containing `date` (today by default), from approved leave only. */
  balance(userId: string, leaveTypeId: string, date?: string): LeaveBalance;
  /**
   * How a request would be split between paid and unpaid. `after` lists the
   * employee's other waiting requests that should use up the balance first.
   */
  split(
    request: Pick<LeaveRequest, "user_id" | "leave_type_id" | "start_date" | "end_date" | "is_half_day">,
    after?: LeaveRequest[]
  ): DayBreakdown;
}

/**
 * Loads what the leave rules need for a set of employees. Takes the
 * service-role client, so the caller must already have checked that the
 * signed-in person may see every id in `userIds`.
 */
export async function loadLeaveBook(
  admin: Admin,
  organizationId: string,
  userIds: string[]
): Promise<LeaveBook> {
  const ids = idsForFilter([...new Set(userIds)]);

  const [organization, leaveTypes, policies, profiles, schedules, adjustments, approved] =
    await Promise.all([
      admin.from("organizations").select("leave_year_start_month").eq("id", organizationId).single(),
      admin.from("leave_types").select("*").eq("organization_id", organizationId).order("name"),
      admin.from("leave_type_policies").select("*").eq("organization_id", organizationId),
      fetchAllPages(async (page, size) => {
        let query = admin
          .from("profiles")
          .select("id, branch_id, start_date")
          .eq("organization_id", organizationId);
        if (ids) query = query.in("id", ids);
        const { data, error } = await query.order("id").range((page - 1) * size, page * size - 1);
        if (error) throw error;
        return data;
      }),
      loadSchedules(admin, organizationId, { userIds }),
      fetchAllPages(async (page, size) => {
        let query = admin.from("leave_adjustments").select("*").eq("organization_id", organizationId);
        if (ids) query = query.in("user_id", ids);
        const { data, error } = await query.order("id").range((page - 1) * size, page * size - 1);
        if (error) throw error;
        return data;
      }),
      fetchAllPages(async (page, size) => {
        let query = admin
          .from("leave_requests")
          .select("*")
          .eq("organization_id", organizationId)
          .eq("status", "approved");
        if (ids) query = query.in("user_id", ids);
        const { data, error } = await query.order("id").range((page - 1) * size, page * size - 1);
        if (error) throw error;
        return data;
      }),
    ]);

  // A balance worked out from half-loaded data would dock someone's pay, so
  // any failure here has to stop the request.
  const failed = [organization, leaveTypes, policies].find((r) => r.error);
  if (failed?.error) throw failed.error;

  const startMonth = organization.data!.leave_year_start_month;
  const typeById = new Map(leaveTypes.data!.map((lt) => [lt.id, lt]));
  const profileById = new Map(profiles.map((p) => [p.id, p]));

  const calendars = new Map<string, WorkCalendar>();
  const calendarFor = (userId: string): WorkCalendar => {
    let calendar = calendars.get(userId);
    if (!calendar) {
      calendar = schedules.scheduleFor(profileById.get(userId) ?? { id: userId, branch_id: null });
      calendars.set(userId, calendar);
    }
    return calendar;
  };

  const ledgerFor = (userId: string, leaveTypeId: string): LeaveLedger => {
    const type = typeById.get(leaveTypeId);
    const profile = profileById.get(userId);
    if (!type || !profile) throw new Error("Unknown employee or leave type");
    const calendar = calendarFor(userId);
    const joined = profile.start_date;
    const typeCreated = type.created_at.slice(0, 10);

    return {
      startMonth,
      isPaidType: type.is_paid,
      countsFrom: joined > typeCreated ? joined : typeCreated,
      policies: policies.data!.filter((p) => p.leave_type_id === leaveTypeId),
      adjustments: adjustments.filter((a) => a.user_id === userId && a.leave_type_id === leaveTypeId),
      approved: approved
        .filter((r) => r.user_id === userId && r.leave_type_id === leaveTypeId)
        .map((r) => approvedBreakdown(r, type.is_paid, calendar)),
    };
  };

  return {
    leaveTypes: leaveTypes.data!,
    leaveYearStartMonth: startMonth,
    calendarFor,
    balance: (userId, leaveTypeId, date = todayLocalDate()) =>
      balanceForYear(ledgerFor(userId, leaveTypeId), leaveYearStart(date, startMonth)),
    split: (request, after = []) => {
      const calendar = calendarFor(request.user_id);
      const ledger = ledgerFor(request.user_id, request.leave_type_id);
      for (const earlier of after) {
        if (earlier.leave_type_id !== request.leave_type_id) continue;
        ledger.approved.push(splitLeave(countedLeaveDays(earlier, calendar), ledger));
      }
      return splitLeave(countedLeaveDays(request, calendar), ledger);
    },
  };
}
