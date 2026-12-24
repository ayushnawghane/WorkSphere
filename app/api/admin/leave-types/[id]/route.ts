import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid, isValidHexColor, parseCarryForward, parseNumberField, readJsonBody } from "@/lib/validation";
import type { LeaveType } from "@/lib/database.types";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isUuid(id)) {
    return NextResponse.json({ msg: "Invalid leave type ID" }, { status: 422 });
  }
  const body = await readJsonBody(request);
  if (!body) {
    return NextResponse.json({ msg: "Invalid JSON body" }, { status: 400 });
  }

  const update: Partial<LeaveType> = {};
  if (body.name !== undefined) update.name = String(body.name).trim();
  if (body.is_paid !== undefined) update.is_paid = Boolean(body.is_paid);
  if (body.color !== undefined) update.color = String(body.color);
  if (body.is_active !== undefined) update.is_active = Boolean(body.is_active);
  if (body.annual_quota !== undefined) {
    update.annual_quota =
      body.annual_quota === "" || body.annual_quota === null ? null : parseNumberField(body.annual_quota);
  }
  if (body.carry_forward_max !== undefined) {
    const carryForward = parseCarryForward(body.carry_forward_max);
    if (carryForward === null) {
      return NextResponse.json({ msg: "Carry-over days must be a whole or half number" }, { status: 422 });
    }
    update.carry_forward_max = carryForward;
  }

  if (
    (update.name !== undefined && !update.name) ||
    (update.color !== undefined && !isValidHexColor(update.color)) ||
    (update.annual_quota !== undefined &&
      update.annual_quota !== null &&
      (!Number.isFinite(update.annual_quota) || update.annual_quota < 0))
  ) {
    return NextResponse.json({ msg: "Invalid leave type fields" }, { status: 422 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("leave_types")
    .update(update)
    .eq("id", id)
    .eq("organization_id", auth.organizationId)
    .select("*")
    .single();

  if (error) {
    const duplicateName = error.code === "23505";
    const notFound = error.code === "PGRST116";
    return NextResponse.json(
      {
        msg: duplicateName
          ? "That leave type name is already in use"
          : notFound
            ? "Leave type not found"
            : "Could not update leave type",
      },
      { status: duplicateName ? 422 : notFound ? 404 : 500 }
    );
  }

  return NextResponse.json({ leaveType: data });
}
