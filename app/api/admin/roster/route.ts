import { NextRequest } from "next/server";
import { changeRoster, readRoster } from "@/lib/roster";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/require-admin";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const scope = { organizationId: auth.organizationId, editorId: auth.userId, userIds: null };
  return readRoster(createAdminClient(), scope, request.url);
}

export async function PUT(request: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const scope = { organizationId: auth.organizationId, editorId: auth.userId, userIds: null };
  return changeRoster(createAdminClient(), scope, request);
}
