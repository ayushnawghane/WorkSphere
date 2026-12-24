import { NextRequest } from "next/server";
import { orError } from "@/lib/api";
import { decideLeaveRequest } from "@/lib/reviews";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireManager } from "@/lib/supabase/require-manager";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireManager();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const scope = { organizationId: auth.organizationId, reviewerId: auth.userId, userIds: auth.teamIds };
  return orError("Could not save your decision", () => decideLeaveRequest(createAdminClient(), scope, id, request));
}
