import { NextRequest, NextResponse } from "next/server";
import { LEAVE_YEAR_OPTIONS } from "@/lib/leave-balance";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/require-admin";
import { readJsonBody } from "@/lib/validation";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { data, error } = await createAdminClient()
    .from("organizations")
    .select("leave_year_start_month")
    .eq("id", auth.organizationId)
    .single();

  if (error) {
    return NextResponse.json({ msg: "Could not load leave settings" }, { status: 500 });
  }
  return NextResponse.json(data);
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const body = await readJsonBody(request);
  const option = LEAVE_YEAR_OPTIONS.find((o) => o.startMonth === body?.leave_year_start_month);
  if (!option) {
    return NextResponse.json({ msg: "Choose January to December or April to March" }, { status: 422 });
  }

  const { data, error } = await createAdminClient()
    .from("organizations")
    .update({ leave_year_start_month: option.startMonth })
    .eq("id", auth.organizationId)
    .select("leave_year_start_month")
    .single();

  if (error) {
    return NextResponse.json({ msg: "Could not save the leave year" }, { status: 500 });
  }
  return NextResponse.json(data);
}
