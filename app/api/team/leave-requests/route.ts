import { NextRequest } from "next/server";
import { orError } from "@/lib/api";
import { listLeaveRequests } from "@/lib/reviews";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireManager } from "@/lib/supabase/require-manager";

export async function GET(request: NextRequest) {
  const auth = await requireManager();
  if (!auth.ok) return auth.response;

  const scope = { organizationId: auth.organizationId, reviewerId: auth.userId, userIds: auth.teamIds };
  return orError("Could not load leave requests", () => listLeaveRequests(createAdminClient(), scope, request.url));
}
