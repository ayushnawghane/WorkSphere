import { NextRequest } from "next/server";
import { orError } from "@/lib/api";
import { listLeaveRequests } from "@/lib/reviews";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/require-admin";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const scope = { organizationId: auth.organizationId, reviewerId: auth.userId, userIds: null };
  return orError("Could not load leave requests", () => listLeaveRequests(createAdminClient(), scope, request.url));
}
