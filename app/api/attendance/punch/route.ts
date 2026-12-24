import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { distanceInMeters } from "@/lib/geo";
import { loadCurrentDays } from "@/lib/day-board";
import { PHOTO_BUCKET, withSignedPhotoUrls } from "@/lib/attendance";
import { checkPhoto } from "@/lib/photo";
import { isValidLatLng, parseNumberField } from "@/lib/validation";
import type { Json } from "@/lib/database.types";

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
  // Not always today: a 6 AM punch-out belongs to the night shift that
  // started yesterday. Failing here beats filing a punch under the wrong day.
  let current;
  try {
    [current] = await loadCurrentDays(admin, profile.organization_id, { userIds: [user.id] });
  } catch (error) {
    console.error("Could not work out the shift for a punch:", error);
  }
  if (!current) {
    return NextResponse.json({ msg: "Could not load your shift, please try again" }, { status: 500 });
  }
  const { date: attendance_date, record: existing, day } = current;

  if (existing?.punch_in && existing?.punch_out) {
    return NextResponse.json(
      { msg: "You have already punched out for this shift" },
      { status: 409 }
    );
  }

  const direction: "in" | "out" = existing?.punch_in ? "out" : "in";
  const nowIso = new Date().toISOString();

  let photoPath: string | null = null;
  if (photo instanceof File && photo.size > 0) {
    const checked = checkPhoto(photo);
    if ("msg" in checked) return NextResponse.json({ msg: checked.msg }, { status: 422 });
    photoPath = `${user.id}/${attendance_date}-${direction}.${checked.ext}`;
    const { error: uploadError } = await admin.storage
      .from(PHOTO_BUCKET)
      .upload(photoPath, photo, {
        contentType: photo.type,
        upsert: true,
      });
    if (uploadError) {
      return NextResponse.json({ msg: "Failed to upload photo" }, { status: 500 });
    }
  } else if (profile.punch_type === "selfie") {
    return NextResponse.json(
      { msg: `A selfie is required to punch ${direction}` },
      { status: 422 }
    );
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
            scheduled_start: day.rosteredOff ? null : day.hours?.start ?? null,
            scheduled_end: day.rosteredOff ? null : day.hours?.end ?? null,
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
