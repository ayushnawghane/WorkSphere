import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  isUuid,
  isValidTimeOfDay,
  parseNumberField,
  readJsonBody,
} from "@/lib/validation";
import type { Branch } from "@/lib/database.types";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!isUuid(id)) {
    return NextResponse.json({ msg: "Invalid branch ID" }, { status: 422 });
  }
  const body = await readJsonBody(request);
  if (!body) {
    return NextResponse.json({ msg: "Invalid JSON body" }, { status: 400 });
  }

  const update: Partial<Branch> = {};
  if (body.name !== undefined) update.name = String(body.name).trim();
  if (body.latitude !== undefined) update.latitude = parseNumberField(body.latitude);
  if (body.longitude !== undefined) update.longitude = parseNumberField(body.longitude);
  if (body.radius_meters !== undefined) update.radius_meters = parseNumberField(body.radius_meters);
  if (body.working_days !== undefined) {
    if (!Array.isArray(body.working_days)) {
      return NextResponse.json({ msg: "Invalid working days" }, { status: 422 });
    }
    const days = body.working_days.map(Number);
    if (days.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) {
      return NextResponse.json({ msg: "Invalid working days" }, { status: 422 });
    }
    update.working_days = days;
  }
  if (body.work_start_time !== undefined) update.work_start_time = String(body.work_start_time);
  if (body.work_end_time !== undefined) update.work_end_time = String(body.work_end_time);
  if (body.is_active !== undefined) update.is_active = Boolean(body.is_active);

  if (
    (update.name !== undefined && !update.name) ||
    (update.latitude !== undefined &&
      (!Number.isFinite(update.latitude) || update.latitude < -90 || update.latitude > 90)) ||
    (update.longitude !== undefined &&
      (!Number.isFinite(update.longitude) || update.longitude < -180 || update.longitude > 180)) ||
    (update.radius_meters !== undefined &&
      (!Number.isFinite(update.radius_meters) ||
        update.radius_meters < 10 ||
        update.radius_meters > 50000)) ||
    (update.work_start_time !== undefined && !isValidTimeOfDay(update.work_start_time)) ||
    (update.work_end_time !== undefined && !isValidTimeOfDay(update.work_end_time))
  ) {
    return NextResponse.json({ msg: "Invalid branch fields" }, { status: 422 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("branches")
    .update(update)
    .eq("id", id)
    .eq("organization_id", auth.organizationId)
    .select("*")
    .single();

  if (error) {
    const notFound = error.code === "PGRST116";
    return NextResponse.json(
      { msg: notFound ? "Branch not found" : "Could not update branch" },
      { status: notFound ? 404 : 500 }
    );
  }

  return NextResponse.json({ branch: data });
}
