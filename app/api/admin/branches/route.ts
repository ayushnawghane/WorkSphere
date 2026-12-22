import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  isValidLatLng,
  isValidTimeOfDay,
  parseNumberField,
  readJsonBody,
} from "@/lib/validation";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("branches")
    .select("*")
    .eq("organization_id", auth.organizationId)
    .order("name");

  if (error) {
    return NextResponse.json({ msg: "Could not load branches" }, { status: 500 });
  }

  return NextResponse.json({ branches: data });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const body = await readJsonBody(request);
  if (!body) {
    return NextResponse.json({ msg: "Invalid JSON body" }, { status: 400 });
  }
  const name = String(body.name ?? "").trim();
  const latitude = parseNumberField(body.latitude);
  const longitude = parseNumberField(body.longitude);
  const radius_meters =
    body.radius_meters === undefined || body.radius_meters === null || body.radius_meters === ""
      ? 150
      : parseNumberField(body.radius_meters);
  const working_days = Array.isArray(body.working_days)
    ? body.working_days.map(Number)
    : [1, 2, 3, 4, 5, 6];
  const work_start_time = String(body.work_start_time || "09:30:00");
  const work_end_time = String(body.work_end_time || "18:30:00");

  if (!name || !isValidLatLng(latitude, longitude)) {
    return NextResponse.json(
      { msg: "Name and valid latitude/longitude are required" },
      { status: 422 }
    );
  }
  if (!Number.isFinite(radius_meters) || radius_meters < 10 || radius_meters > 50000) {
    return NextResponse.json(
      { msg: "Radius must be between 10 and 50,000 meters" },
      { status: 422 }
    );
  }
  if (working_days.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) {
    return NextResponse.json({ msg: "Invalid working days" }, { status: 422 });
  }
  if (!isValidTimeOfDay(work_start_time) || !isValidTimeOfDay(work_end_time)) {
    return NextResponse.json({ msg: "Invalid working hours format" }, { status: 422 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("branches")
    .insert({
      organization_id: auth.organizationId,
      name,
      latitude,
      longitude,
      radius_meters,
      working_days,
      work_start_time,
      work_end_time,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ msg: "Could not create branch" }, { status: 500 });
  }

  return NextResponse.json({ branch: data });
}
