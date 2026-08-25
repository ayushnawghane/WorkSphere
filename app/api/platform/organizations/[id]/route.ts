import { NextRequest, NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/supabase/require-platform-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Organization } from "@/lib/database.types";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requirePlatformAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const body = await request.json();

  const update: Partial<Organization> = {};
  if (body.name !== undefined) update.name = String(body.name).trim();
  if (body.is_active !== undefined) update.is_active = Boolean(body.is_active);

  if (update.name !== undefined && !update.name) {
    return NextResponse.json({ msg: "Name can't be empty" }, { status: 422 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("organizations")
    .update(update)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ msg: "Could not update organization" }, { status: 500 });
  }

  return NextResponse.json({ organization: data });
}
