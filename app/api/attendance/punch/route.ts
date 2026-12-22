import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { distanceInMeters } from "@/lib/geo";
import { todayLocalDate } from "@/lib/utils";
import { PHOTO_BUCKET, withSignedPhotoUrls } from "@/lib/attendance";
import { isValidLatLng, parseNumberField } from "@/lib/validation";
import type { Json } from "@/lib/database.types";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED_PHOTO_TYPES = new Map<string, string>([
  ["image/jpeg", "jpg"],
  ["image/jpg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ msg: "Not authenticated" }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (!profile || !profile.is_active) {
    return NextResponse.json(
      { msg: "Employee not found or inactive" },
      { status: 422 }
    );
  }

  const { data: organization } = await supabase
    .from("organizations")
    .select("is_active")
    .eq("id", profile.organization_id)
    .single();

  if (!organization?.is_active) {
    return NextResponse.json(
      { msg: "This account has been suspended" },
      { status: 403 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ msg: "Invalid request payload" }, { status: 400 });
  }

  const lat = parseNumberField(formData.get("lat"));
  const lng = parseNumberField(formData.get("lng"));
  const photo = formData.get("photo");

  if (!isValidLatLng(lat, lng)) {
    return NextResponse.json(
      { msg: "A valid location is required to punch in/out" },
      { status: 422 }
    );
  }

  let branch = null;
  if (profile.branch_id) {
    const { data } = await supabase
      .from("branches")
      .select("*")
      .eq("id", profile.branch_id)
      .maybeSingle();
    branch = data;
  }

  if (profile.location_required) {
    if (!branch) {
      return NextResponse.json(
        { msg: "No branch assigned — contact HR" },
        { status: 422 }
      );
    }
    const distance = distanceInMeters(branch.latitude, branch.longitude, lat, lng);
    if (distance > branch.radius_meters) {
      return NextResponse.json(
        {
          msg: `You are ${Math.round(distance)}m away from ${branch.name} — move within ${branch.radius_meters}m to punch.`,
        },
        { status: 422 }
      );
    }
  }

  // Everything past this point is the authoritative write path — uses the
  // service-role client so the geofence/time checks above can't be bypassed
  // by a client that skips straight to a direct table write.
  const admin = createAdminClient();
  const attendance_date = todayLocalDate();

  const { data: existing } = await admin
    .from("attendance")
    .select("*")
    .eq("user_id", user.id)
    .eq("organization_id", profile.organization_id)
    .eq("attendance_date", attendance_date)
    .maybeSingle();

  if (existing?.punch_in && existing?.punch_out) {
    return NextResponse.json(
      { msg: "You have already punched out today" },
      { status: 409 }
    );
  }

  const direction: "in" | "out" = existing?.punch_in ? "out" : "in";
  const nowIso = new Date().toISOString();

  let photoPath: string | null = null;
  if (photo instanceof File && photo.size > 0) {
    const ext = ALLOWED_PHOTO_TYPES.get(photo.type);
    if (!ext) {
      return NextResponse.json(
        { msg: "Selfie must be a JPEG, PNG, or WebP image" },
        { status: 422 }
      );
    }
    if (photo.size > MAX_PHOTO_BYTES) {
      return NextResponse.json(
        { msg: "Selfie image must be smaller than 5 MB" },
        { status: 422 }
      );
    }
    photoPath = `${user.id}/${attendance_date}-${direction}.${ext}`;
    const { error: uploadError } = await admin.storage
      .from(PHOTO_BUCKET)
      .upload(photoPath, photo, {
        contentType: photo.type,
        upsert: true,
      });
    if (uploadError) {
      return NextResponse.json({ msg: "Failed to upload photo" }, { status: 500 });
    }
  }

  const existingLog: Json[] = Array.isArray(existing?.log_data)
    ? (existing!.log_data as Json[])
    : [];
  const log_data = [...existingLog, { ts: nowIso, lat, lng, direction }] as Json;

  const { data: saved, error: saveError } =
    direction === "in"
      ? await admin
          .from("attendance")
          .insert({
            organization_id: profile.organization_id,
            user_id: user.id,
            branch_id: profile.branch_id,
            attendance_date,
            punch_in: nowIso,
            punch_in_lat: lat,
            punch_in_lng: lng,
            punch_in_photo_url: photoPath,
            log_data,
          })
          .select("*")
          .single()
      : await admin
          .from("attendance")
          .update({
            punch_out: nowIso,
            punch_out_lat: lat,
            punch_out_lng: lng,
            punch_out_photo_url: photoPath,
            log_data,
          })
          .eq("id", existing!.id)
          .is("punch_out", null)
          .select("*")
          .single();

  if (saveError || !saved) {
    if (saveError?.code === "23505" || saveError?.code === "PGRST116") {
      return NextResponse.json(
        { msg: "Attendance was already updated — please refresh" },
        { status: 409 }
      );
    }
    return NextResponse.json({ msg: "Could not save attendance" }, { status: 500 });
  }

  return NextResponse.json({
    msg: direction === "in" ? "Punched in successfully" : "Punched out successfully",
    attendance: await withSignedPhotoUrls(supabase, saved),
  });
}
