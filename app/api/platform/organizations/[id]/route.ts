import { NextRequest, NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/supabase/require-platform-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyOrgAdmins } from "@/lib/notifications";
import { isUuid, readJsonBody } from "@/lib/validation";
import type { Organization } from "@/lib/database.types";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requirePlatformAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isUuid(id)) {
    return NextResponse.json({ msg: "Invalid organization ID" }, { status: 422 });
  }
  const body = await readJsonBody(request);
  if (!body) {
    return NextResponse.json({ msg: "Invalid JSON body" }, { status: 400 });
  }

  const update: Partial<Organization> = {};
  if (body.name !== undefined) update.name = String(body.name).trim();
  if (body.is_active !== undefined) update.is_active = Boolean(body.is_active);

  if (update.name !== undefined && !update.name) {
    return NextResponse.json({ msg: "Name can't be empty" }, { status: 422 });
  }

  const admin = createAdminClient();
  const { data: before } = await admin
    .from("organizations")
    .select("is_active")
    .eq("id", id)
    .maybeSingle();

  if (!before) {
    return NextResponse.json({ msg: "Organization not found" }, { status: 404 });
  }

  const { data, error } = await admin
    .from("organizations")
    .update(update)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ msg: "Could not update organization" }, { status: 500 });
  }

  // Only notify on actual active -> suspended transition, while they can
  // still be reached in-app before hitting /suspended.
  if (before.is_active && update.is_active === false) {
    await notifyOrgAdmins(admin, id, {
      type: "org_suspended",
      title: "Your organization's account has been suspended",
      body: "Contact support for help.",
    });
  }

  return NextResponse.json({ organization: data });
}
