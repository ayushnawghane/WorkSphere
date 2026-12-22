import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { branchBelongsToOrg, isUuid, isValidCalendarDate, readJsonBody } from "@/lib/validation";
import type { Holiday } from "@/lib/database.types";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isUuid(id)) {
    return NextResponse.json({ msg: "Invalid holiday ID" }, { status: 422 });
  }
  const body = await readJsonBody(request);
  if (!body) {
    return NextResponse.json({ msg: "Invalid JSON body" }, { status: 400 });
  }

  const update: Partial<Holiday> = {};
  if (body.name !== undefined) update.name = String(body.name).trim();
  if (body.date !== undefined) update.date = String(body.date);
  if (body.branch_id !== undefined) update.branch_id = body.branch_id ? String(body.branch_id) : null;

  if (
    (update.name !== undefined && !update.name) ||
    (update.date !== undefined && !isValidCalendarDate(update.date))
  ) {
    return NextResponse.json({ msg: "Invalid holiday fields" }, { status: 422 });
  }

  const admin = createAdminClient();
  if (update.branch_id && !(await branchBelongsToOrg(admin, auth.organizationId, update.branch_id))) {
    return NextResponse.json({ msg: "Invalid branch" }, { status: 422 });
  }
  const { data, error } = await admin
    .from("holidays")
    .update(update)
    .eq("id", id)
    .eq("organization_id", auth.organizationId)
    .select("*")
    .single();

  if (error) {
    const notFound = error.code === "PGRST116";
    return NextResponse.json(
      { msg: notFound ? "Holiday not found" : "Could not update holiday" },
      { status: notFound ? 404 : 500 }
    );
  }

  return NextResponse.json({ holiday: data });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isUuid(id)) {
    return NextResponse.json({ msg: "Invalid holiday ID" }, { status: 422 });
  }
  const admin = createAdminClient();
  const { error } = await admin
    .from("holidays")
    .delete()
    .eq("id", id)
    .eq("organization_id", auth.organizationId);

  if (error) {
    return NextResponse.json({ msg: "Could not delete holiday" }, { status: 500 });
  }

  return NextResponse.json({ msg: "Holiday deleted" });
}
