import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/database.types";

type RequireEmployeeResult =
  | {
      ok: true;
      userId: string;
      organizationId: string;
      profile: Profile;
      supabase: Awaited<ReturnType<typeof createClient>>;
    }
  | { ok: false; response: NextResponse };

/** Any signed-in, active person in an active organization. */
export async function requireEmployee(): Promise<RequireEmployeeResult> {
  const fail = (msg: string, status: number): RequireEmployeeResult => ({
    ok: false,
    response: NextResponse.json({ msg }, { status }),
  });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail("Not authenticated", 401);

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  if (!profile || !profile.is_active) return fail("Employee not found or inactive", 403);

  const { data: organization } = await supabase
    .from("organizations")
    .select("is_active")
    .eq("id", profile.organization_id)
    .single();
  if (!organization?.is_active) return fail("This account has been suspended", 403);

  return { ok: true, userId: user.id, organizationId: profile.organization_id, profile, supabase };
}
