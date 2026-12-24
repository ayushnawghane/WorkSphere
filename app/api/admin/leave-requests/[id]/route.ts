import { NextRequest } from "next/server";
import { orError } from "@/lib/api";
import { decideLeaveRequest } from "@/lib/reviews";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/require-admin";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const scope = { organizationId: auth.organizationId, reviewerId: auth.userId, userIds: null };
  return orError("Could not save your decision", () => decideLeaveRequest(createAdminClient(), scope, id, request));
}
