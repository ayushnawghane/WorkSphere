import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

type RequirePlatformAdminResult =
  | { ok: true; userId: string }
  | { ok: false; response: NextResponse };

/**
 * Call at the top of every app/api/platform/** route handler. Platform
 * admins aren't tied to any organization (see db/013_organizations.sql's
 * platform_admins table) — this is a completely separate check from
 * requireAdmin(), which only ever confirms "admin of my own org".
 */
export async function requirePlatformAdmin(): Promise<RequirePlatformAdminResult> {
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

  const { data: isPlatformAdmin } = await supabase.rpc("is_platform_admin");

  if (!isPlatformAdmin) {
    return {
      ok: false,
      response: NextResponse.json({ msg: "Platform admin access required" }, { status: 403 }),
    };
  }

  return { ok: true, userId: user.id };
}
