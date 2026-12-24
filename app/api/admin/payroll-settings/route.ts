import { NextRequest, NextResponse } from "next/server";
import { MAX_OVERTIME_LIMIT } from "@/lib/payroll";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/require-admin";
import { parseNumberField, readJsonBody } from "@/lib/validation";

export async function PATCH(request: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const body = await readJsonBody(request);
  if (!body) return NextResponse.json({ msg: "Invalid JSON body" }, { status: 400 });

  const minutes = parseNumberField(body.overtime_min_minutes);
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > MAX_OVERTIME_LIMIT) {
    return NextResponse.json(
      { msg: `Minutes must be a whole number from 0 to ${MAX_OVERTIME_LIMIT}` },
      { status: 422 }
    );
  }

  const { data, error } = await createAdminClient()
    .from("organizations")
    .update({ overtime_min_minutes: minutes })
    .eq("id", auth.organizationId)
    .select("overtime_min_minutes")
    .single();

  if (error) return NextResponse.json({ msg: "Could not save the overtime limit" }, { status: 500 });
  return NextResponse.json(data);
}
