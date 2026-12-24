import { NextRequest } from "next/server";
import { changeRoster, readRoster } from "@/lib/roster";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireManager } from "@/lib/supabase/require-manager";

export async function GET(request: NextRequest) {
  const auth = await requireManager();
  if (!auth.ok) return auth.response;
  const scope = { organizationId: auth.organizationId, editorId: auth.userId, userIds: auth.teamIds };
  return readRoster(createAdminClient(), scope, request.url);
}

export async function PUT(request: NextRequest) {
  const auth = await requireManager();
  if (!auth.ok) return auth.response;
  const scope = { organizationId: auth.organizationId, editorId: auth.userId, userIds: auth.teamIds };
  return changeRoster(createAdminClient(), scope, request);
}
