import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { branchBelongsToOrg, isUuid, readJsonBody } from "@/lib/validation";
import type { Profile } from "@/lib/database.types";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isUuid(id)) {
    return NextResponse.json({ msg: "Invalid employee ID" }, { status: 422 });
  }
  const body = await readJsonBody(request);
  if (!body) {
    return NextResponse.json({ msg: "Invalid JSON body" }, { status: 400 });
  }
  const isSelf = id === auth.userId;

  if (isSelf && body.role === "employee") {
    return NextResponse.json(
      { msg: "You can't remove your own admin access" },
      { status: 422 }
    );
  }
  if (isSelf && body.is_active === false) {
    return NextResponse.json(
      { msg: "You can't deactivate your own account" },
      { status: 422 }
    );
  }

  const admin = createAdminClient();

  const update: Partial<Profile> = {};
  if (body.full_name !== undefined) {
    const fullName = String(body.full_name).trim();
    if (!fullName) {
      return NextResponse.json({ msg: "Full name can't be empty" }, { status: 422 });
    }
    update.full_name = fullName;
  }
  if (body.employee_code !== undefined) {
    const code = String(body.employee_code).trim();
    if (!code) {
      return NextResponse.json({ msg: "Employee code can't be empty" }, { status: 422 });
    }
    update.employee_code = code;
  }
  if (body.phone !== undefined) update.phone = body.phone ? String(body.phone).trim() : null;
  if (body.branch_id !== undefined) {
    const branchId = body.branch_id ? String(body.branch_id) : null;
    if (branchId && !(await branchBelongsToOrg(admin, auth.organizationId, branchId))) {
      return NextResponse.json({ msg: "Invalid branch" }, { status: 422 });
    }
    update.branch_id = branchId;
  }
  if (body.role !== undefined) update.role = body.role === "admin" ? "admin" : "employee";
  if (body.punch_type !== undefined) {
    update.punch_type = body.punch_type === "selfie" ? "selfie" : "app";
  }
  if (body.location_required !== undefined) update.location_required = Boolean(body.location_required);
  if (body.is_active !== undefined) update.is_active = Boolean(body.is_active);
  const { data, error } = await admin
    .from("profiles")
    .update(update)
    .eq("id", id)
    .eq("organization_id", auth.organizationId)
    .select("*")
    .single();

  if (error) {
    const duplicateCode = error.code === "23505";
    const notFound = error.code === "PGRST116";
    return NextResponse.json(
      {
        msg: duplicateCode
          ? "That employee code is already in use"
          : notFound
            ? "Employee not found"
            : "Could not update employee",
      },
      { status: duplicateCode ? 422 : notFound ? 404 : 500 }
    );
  }

  return NextResponse.json({ employee: data });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isUuid(id)) {
    return NextResponse.json({ msg: "Invalid employee ID" }, { status: 422 });
  }
  if (id === auth.userId) {
    return NextResponse.json(
      { msg: "You can't deactivate your own account" },
      { status: 422 }
    );
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .update({ is_active: false })
    .eq("id", id)
    .eq("organization_id", auth.organizationId)
    .select("*")
    .single();

  if (error) {
    const notFound = error.code === "PGRST116";
    return NextResponse.json(
      { msg: notFound ? "Employee not found" : "Could not deactivate employee" },
      { status: notFound ? 404 : 500 }
    );
  }

  return NextResponse.json({ employee: data });
}
