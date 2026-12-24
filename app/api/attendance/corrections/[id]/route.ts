import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireEmployee } from "@/lib/supabase/require-employee";
import { isUuid } from "@/lib/validation";

/** Cancels the employee's own request while it is still waiting. */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireEmployee();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isUuid(id)) {
    return NextResponse.json({ msg: "Invalid correction ID" }, { status: 422 });
  }

  const { data, error } = await createAdminClient()
    .from("attendance_corrections")
    .delete()
    .eq("id", id)
    .eq("organization_id", auth.organizationId)
    .eq("user_id", auth.userId)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ msg: "Could not cancel the correction" }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ msg: "Only your own waiting requests can be cancelled" }, { status: 422 });
  }
  return NextResponse.json({ msg: "Correction cancelled" });
}
