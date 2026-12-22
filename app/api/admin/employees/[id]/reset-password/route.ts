import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid, readJsonBody } from "@/lib/validation";

export async function POST(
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
  const password = String(body.password ?? "");

  if (password.length < 6) {
    return NextResponse.json({ msg: "Password must be at least 6 characters" }, { status: 422 });
  }

  const admin = createAdminClient();

  // auth.users has no organization_id to filter by directly — confirm the
  // target profile belongs to the caller's org before touching their login.
  const { data: targetProfile } = await admin
    .from("profiles")
    .select("id")
    .eq("id", id)
    .eq("organization_id", auth.organizationId)
    .maybeSingle();

  if (!targetProfile) {
    return NextResponse.json({ msg: "Employee not found" }, { status: 404 });
  }

  const { error } = await admin.auth.admin.updateUserById(id, { password });

  if (error) {
    return NextResponse.json({ msg: "Could not reset password" }, { status: 500 });
  }

  return NextResponse.json({ msg: "Password updated" });
}
