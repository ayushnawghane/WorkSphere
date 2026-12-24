import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/require-admin";
import { visitReport } from "@/lib/visits-data";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  return visitReport(createAdminClient(), { organizationId: auth.organizationId, userIds: null }, request.url);
}
