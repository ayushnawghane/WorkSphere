import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireManager } from "@/lib/supabase/require-manager";
import { visitReport } from "@/lib/visits-data";

export async function GET(request: NextRequest) {
  const auth = await requireManager();
  if (!auth.ok) return auth.response;
  const scope = { organizationId: auth.organizationId, userIds: auth.teamIds };
  return visitReport(createAdminClient(), scope, request.url);
}
