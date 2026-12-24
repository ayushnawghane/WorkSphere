import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Profile, Shift } from "@/lib/database.types";
import { setUsualShift } from "@/lib/shifts";
import { todayLocalDate } from "@/lib/utils";

export const MIN_PASSWORD = 6;

export type NewEmployee = Pick<
  Profile,
  | "employee_code"
  | "full_name"
  | "phone"
  | "branch_id"
  | "manager_id"
  | "role"
  | "punch_type"
  | "location_required"
  | "field_visits_enabled"
  | "start_date"
> & { email: string; password: string; shift: Shift | null };

export type CreateEmployeeResult =
  | { ok: true; profile: Profile; shiftSaved: boolean }
  | { ok: false; msg: string };

/**
 * Creates the login and the profile. Takes the service-role client: the
 * caller must already have checked that the signed-in person is an admin of
 * `organizationId`, and that the branch, manager and shift belong to it.
 */
export async function createEmployee(
  admin: SupabaseClient<Database>,
  { organizationId, createdBy }: { organizationId: string; createdBy: string },
  { email, password, shift, ...fields }: NewEmployee
): Promise<CreateEmployeeResult> {
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (createError) {
    const alreadyExists = createError.message.toLowerCase().includes("already");
    return { ok: false, msg: alreadyExists ? "That email is already in use" : "Could not create login" };
  }

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .insert({ id: created.user.id, organization_id: organizationId, ...fields })
    .select("*")
    .single();
  if (profileError) {
    // Don't leave an orphaned auth user behind if the profile insert failed.
    await admin.auth.admin.deleteUser(created.user.id);
    return {
      ok: false,
      msg: profileError.code === "23505" ? "That employee code is already in use" : "Could not create employee",
    };
  }

  if (!shift) return { ok: true, profile, shiftSaved: true };
  try {
    const today = todayLocalDate();
    await setUsualShift(admin, {
      organizationId,
      userId: profile.id,
      shift,
      // Days already worked before they were added were on this shift too.
      from: profile.start_date < today ? profile.start_date : today,
      changedBy: createdBy,
      tellThem: false,
    });
    return { ok: true, profile, shiftSaved: true };
  } catch (error) {
    console.error("Could not set the new employee's shift:", error);
    return { ok: true, profile, shiftSaved: false };
  }
}
