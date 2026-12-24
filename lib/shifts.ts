import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Shift } from "@/lib/database.types";
import { notify } from "@/lib/notifications";
import { formatHours, MAX_SHIFT_NAME } from "@/lib/schedule";
import { fetchAllPages } from "@/lib/supabase/admin";
import { todayLocalDate } from "@/lib/utils";
import { isUuid, isValidTimeOfDay } from "@/lib/validation";

type Admin = SupabaseClient<Database>;

type ShiftFields = Pick<Shift, "name" | "start_time" | "end_time" | "working_days">;

/** Checks a shift form. Returns the fields to save, or what is wrong with them. */
export function parseShift(body: Record<string, unknown>): ShiftFields | { msg: string } {
  const name = String(body.name ?? "").trim();
  const start_time = String(body.start_time ?? "");
  const end_time = String(body.end_time ?? "");
  const working_days = Array.isArray(body.working_days)
    ? [...new Set(body.working_days.map(Number))].sort((a, b) => a - b)
    : [];

  if (!name) return { msg: "Shift name is required" };
  if (name.length > MAX_SHIFT_NAME) return { msg: `Shift name must be ${MAX_SHIFT_NAME} characters or fewer` };
  if (!isValidTimeOfDay(start_time) || !isValidTimeOfDay(end_time)) {
    return { msg: "Valid start and end times are required" };
  }
  if (start_time.slice(0, 5) === end_time.slice(0, 5)) {
    return { msg: "Start and end times can't be the same" };
  }
  if (working_days.length === 0) return { msg: "Choose at least one working day" };
  if (working_days.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) {
    return { msg: "Working days must be between 0 and 6" };
  }
  return { name, start_time, end_time, working_days };
}

/** "Night, 10:00 PM to 6:00 AM" */
export const describeShift = (shift: Shift) =>
  `${shift.name}, ${formatHours({ start: shift.start_time, end: shift.end_time })}`;

/** A shift people can be moved to: in this organization and not switched off. */
export async function findActiveShift(admin: Admin, organizationId: string, shiftId: string): Promise<Shift | null> {
  if (!isUuid(shiftId)) return null;
  const { data, error } = await admin
    .from("shifts")
    .select("*")
    .eq("id", shiftId)
    .eq("organization_id", organizationId)
    .eq("is_active", true)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** Everyone's usual shift as of today. People on branch hours are left out. */
export async function loadUsualShifts(
  admin: Admin,
  organizationId: string,
  userId?: string
): Promise<Map<string, string>> {
  const rows = await fetchAllPages(async (page, size) => {
    let query = admin
      .from("shift_assignments")
      .select("user_id, shift_id")
      .eq("organization_id", organizationId)
      .lte("effective_from", todayLocalDate());
    if (userId) query = query.eq("user_id", userId);
    const { data, error } = await query
      .order("effective_from")
      .order("user_id")
      .range((page - 1) * size, page * size - 1);
    if (error) throw error;
    return data;
  });

  const usual = new Map<string, string>();
  for (const { user_id, shift_id } of rows) {
    if (shift_id) usual.set(user_id, shift_id);
    else usual.delete(user_id);
  }
  return usual;
}

/** Moves someone to a shift (null for branch hours) from a date on, today by default. Earlier days keep the old one. */
export async function setUsualShift(
  admin: Admin,
  {
    organizationId,
    userId,
    shift,
    from = todayLocalDate(),
    changedBy,
    tellThem,
  }: {
    organizationId: string;
    userId: string;
    shift: Shift | null;
    from?: string;
    changedBy: string;
    tellThem: boolean;
  }
) {
  const { error } = await admin.from("shift_assignments").upsert(
    {
      user_id: userId,
      organization_id: organizationId,
      effective_from: from,
      shift_id: shift?.id ?? null,
      created_by: changedBy,
    },
    { onConflict: "user_id,effective_from" }
  );
  if (error) throw error;
  if (!tellThem || userId === changedBy) return;

  await notify(admin, {
    organizationId,
    userId,
    email: null,
    type: "shift_changed",
    title: "Your usual shift has changed",
    body: `From today: ${shift ? describeShift(shift) : "your branch's hours"}`,
    link: "/home",
  });
}
