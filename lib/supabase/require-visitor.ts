import { NextResponse } from "next/server";
import { requireEmployee } from "@/lib/supabase/require-employee";

/** Someone an admin has allowed to log field visits. */
export async function requireVisitor(): ReturnType<typeof requireEmployee> {
  const auth = await requireEmployee();
  if (!auth.ok || auth.profile.field_visits_enabled) return auth;
  return {
    ok: false,
    response: NextResponse.json({ msg: "Field visits aren't switched on for you" }, { status: 403 }),
  };
}
