import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/database.types";

type RequireAdminResult =
  | { ok: true; userId: string; organizationId: string; profile: Profile }
  | { ok: false; response: NextResponse };

/**
 * Call at the top of every app/api/admin/** route handler. The RLS
 * policies in db/006_admin.sql / db/014_org_scoped_rls.sql are a backstop
 * — this is the real access boundary, same as the session check in
 * app/api/attendance/punch/route.ts. Every admin-client query in the
 * calling route must filter by the returned `organizationId` — this
 * function only confirms the caller is an admin of *some* org, not which
 * rows they're allowed to touch.
 */
export async function requireAdmin(): Promise<RequireAdminResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ msg: "Not authenticated" }, { status: 401 }),
    };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (!profile || profile.role !== "admin" || !profile.is_active) {
    return {
      ok: false,
      response: NextResponse.json({ msg: "Admin access required" }, { status: 403 }),
    };
  }

  const { data: organization } = await supabase
    .from("organizations")
    .select("is_active")
    .eq("id", profile.organization_id)
    .single();

  if (!organization?.is_active) {
    return {
      ok: false,
      response: NextResponse.json({ msg: "This account has been suspended" }, { status: 403 }),
    };
  }

  return { ok: true, userId: user.id, organizationId: profile.organization_id, profile };
}
