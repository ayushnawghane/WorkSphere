import { NextRequest, NextResponse } from "next/server";
import { parseShift } from "@/lib/shifts";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/require-admin";
import { isUuid, readJsonBody } from "@/lib/validation";

/**
 * Saves the whole form, or switches the shift on or off with
 * `{ is_active }`. A shift that is off can't be given to anyone new, but
 * people who already have it keep it.
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ msg: "Invalid shift ID" }, { status: 422 });
  const body = await readJsonBody(request);
  if (!body) return NextResponse.json({ msg: "Invalid JSON body" }, { status: 400 });

  const update = typeof body.is_active === "boolean" ? { is_active: body.is_active } : parseShift(body);
  if ("msg" in update) return NextResponse.json(update, { status: 422 });

  const { data, error } = await createAdminClient()
    .from("shifts")
    .update(update)
    .eq("id", id)
    .eq("organization_id", auth.organizationId)
    .select("*")
    .maybeSingle();

  if (error) {
    const duplicate = error.code === "23505";
    return NextResponse.json(
      { msg: duplicate ? "A shift with that name already exists" : "Could not save the shift" },
      { status: duplicate ? 422 : 500 }
    );
  }
  if (!data) return NextResponse.json({ msg: "Shift not found" }, { status: 404 });
  return NextResponse.json({ shift: data });
}
