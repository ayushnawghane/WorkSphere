import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireEmployee } from "@/lib/supabase/require-employee";

type RequireManagerResult =
  | { ok: true; userId: string; organizationId: string; teamIds: string[] }
  | { ok: false; response: NextResponse };

/**
 * Call at the top of every app/api/team/** route handler. Someone is a
 * manager when at least one active employee has them as `manager_id`. Every
 * query in the calling route must be limited to the returned `teamIds`:
 * RLS gives managers no access to their team's rows, so this is the only
 * thing standing between a manager and the rest of the organization.
 */
export async function requireManager(): Promise<RequireManagerResult> {
  const auth = await requireEmployee();
  if (!auth.ok) return auth;

  const { data: team } = await createAdminClient()
    .from("profiles")
    .select("id")
    .eq("organization_id", auth.organizationId)
    .eq("manager_id", auth.userId)
    .eq("is_active", true);

  if (!team || team.length === 0) {
    return { ok: false, response: NextResponse.json({ msg: "Manager access required" }, { status: 403 }) };
  }

  return {
    ok: true,
    userId: auth.userId,
    organizationId: auth.organizationId,
    teamIds: team.map((member) => member.id),
  };
}
