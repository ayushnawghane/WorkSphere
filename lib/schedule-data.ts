import type { SupabaseClient } from "@supabase/supabase-js";
import type { Branch, Database, Shift } from "@/lib/database.types";
import { createSchedule, type ShiftPattern, type WorkSchedule } from "@/lib/schedule";
import { fetchAllPages, idsForFilter } from "@/lib/supabase/admin";

type Admin = SupabaseClient<Database>;

export interface Schedules {
  shifts: Shift[];
  branchById: ReadonlyMap<string, Branch>;
  scheduleFor(person: { id: string; branch_id: string | null }): WorkSchedule;
}

const patternOf = (shift: Shift): ShiftPattern => ({
  name: shift.name,
  hours: { start: shift.start_time, end: shift.end_time },
  workingDays: shift.working_days,
});

const branchPattern = (branch: Branch): ShiftPattern => ({
  name: null,
  hours: { start: branch.work_start_time, end: branch.work_end_time },
  workingDays: branch.working_days,
});

/**
 * Loads branch hours, shifts, assignments, rosters and holidays, and works
 * out anyone's schedule from them. `userIds: null` means everyone. Dates
 * outside `from`/`to` have no roster entries or holidays loaded, so leave
 * those out only when every date matters. Takes the service-role client, so
 * the caller must already have checked who may be seen.
 */
export async function loadSchedules(
  admin: Admin,
  organizationId: string,
  { userIds, from, to }: { userIds: string[] | null; from?: string; to?: string }
): Promise<Schedules> {
  const ids = idsForFilter(userIds && [...new Set(userIds)]);

  const [branches, shifts, assignments, roster, holidays] = await Promise.all([
    admin.from("branches").select("*").eq("organization_id", organizationId),
    admin.from("shifts").select("*").eq("organization_id", organizationId).order("name"),
    fetchAllPages(async (page, size) => {
      let query = admin
        .from("shift_assignments")
        .select("user_id, effective_from, shift_id")
        .eq("organization_id", organizationId);
      if (ids) query = query.in("user_id", ids);
      const { data, error } = await query
        .order("user_id")
        .order("effective_from")
        .range((page - 1) * size, page * size - 1);
      if (error) throw error;
      return data;
    }),
    fetchAllPages(async (page, size) => {
      let query = admin
        .from("roster_entries")
        .select("user_id, date, shift_id")
        .eq("organization_id", organizationId);
      if (ids) query = query.in("user_id", ids);
      if (from) query = query.gte("date", from);
      if (to) query = query.lte("date", to);
      const { data, error } = await query
        .order("user_id")
        .order("date")
        .range((page - 1) * size, page * size - 1);
      if (error) throw error;
      return data;
    }),
    fetchAllPages(async (page, size) => {
      let query = admin.from("holidays").select("date, name, branch_id").eq("organization_id", organizationId);
      if (from) query = query.gte("date", from);
      if (to) query = query.lte("date", to);
      const { data, error } = await query.order("id").range((page - 1) * size, page * size - 1);
      if (error) throw error;
      return data;
    }),
  ]);

  // Pay depends on this, so half-loaded data has to stop the request.
  if (branches.error) throw branches.error;
  if (shifts.error) throw shifts.error;

  const branchById = new Map(branches.data.map((b) => [b.id, b]));
  const patterns = new Map(shifts.data.map((s) => [s.id, patternOf(s)]));
  const assignmentsByUser = groupByUser(assignments);
  const rosterByUser = groupByUser(roster);

  return {
    shifts: shifts.data,
    branchById,
    scheduleFor: (person) => {
      const branch = person.branch_id ? branchById.get(person.branch_id) : null;
      return createSchedule({
        branch: branch ? branchPattern(branch) : null,
        shifts: patterns,
        assignments: assignmentsByUser.get(person.id) ?? [],
        roster: new Map((rosterByUser.get(person.id) ?? []).map((r) => [r.date, r.shift_id])),
        holidays: new Map(
          holidays
            .filter((h) => h.branch_id === null || h.branch_id === person.branch_id)
            .map((h) => [h.date, h.name])
        ),
      });
    },
  };
}

export function groupByUser<T extends { user_id: string }>(rows: T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(row.user_id);
    if (group) group.push(row);
    else groups.set(row.user_id, [row]);
  }
  return groups;
}
