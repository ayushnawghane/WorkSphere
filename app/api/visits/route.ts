import { NextRequest, NextResponse } from "next/server";
import { orError } from "@/lib/api";
import { PHOTO_BUCKET } from "@/lib/attendance";
import { checkPhoto } from "@/lib/photo";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireVisitor } from "@/lib/supabase/require-visitor";
import { todayLocalDate } from "@/lib/utils";
import { isValidLatLng, parseNumberField } from "@/lib/validation";
import { MAX_CLIENT_NAME, MAX_VISIT_NOTE, visitStatus } from "@/lib/visits";
import { toVisitViews } from "@/lib/visits-data";

const RECENT_VISITS = 30;

/** The signed-in person's own latest visits. */
export async function GET() {
  const auth = await requireVisitor();
  if (!auth.ok) return auth.response;

  return orError("Could not load your visits", async () => {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("field_visits")
      .select("*")
      .eq("organization_id", auth.organizationId)
      .eq("user_id", auth.userId)
      .order("check_in_at", { ascending: false })
      .limit(RECENT_VISITS);
    if (error) throw error;
    return NextResponse.json({ visits: await toVisitViews(admin, data) });
  });
}

/** Checks in at a client: name, photo and location, plus an optional note. */
export async function POST(request: NextRequest) {
  const auth = await requireVisitor();
  if (!auth.ok) return auth.response;
  const refuse = (msg: string, status = 422) => NextResponse.json({ msg }, { status });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return refuse("Invalid request payload", 400);
  }
  const text = (key: string) => {
    const value = form.get(key);
    return typeof value === "string" ? value.trim() : "";
  };
  const client_name = text("client_name");
  const note = text("note");
  const lat = parseNumberField(form.get("lat"));
  const lng = parseNumberField(form.get("lng"));
  const photo = form.get("photo");

  if (!client_name) return refuse("Client name is required");
  if (client_name.length > MAX_CLIENT_NAME) {
    return refuse(`Client name must be ${MAX_CLIENT_NAME} characters or fewer`);
  }
  if (note.length > MAX_VISIT_NOTE) return refuse(`Note must be ${MAX_VISIT_NOTE} characters or fewer`);
  if (!isValidLatLng(lat, lng)) return refuse("Your location is required to check in");
  if (!(photo instanceof File) || photo.size === 0) return refuse("A photo is required to check in");
  const checked = checkPhoto(photo);
  if ("msg" in checked) return refuse(checked.msg);

  return orError("Could not check in", async () => {
    const admin = createAdminClient();
    const now = new Date();
    const today = todayLocalDate();
    const alreadyIn = () => refuse("You're already checked in at a client. Check out of there first.", 409);

    const { data: open, error: openError } = await admin
      .from("field_visits")
      .select("*")
      .eq("organization_id", auth.organizationId)
      .eq("user_id", auth.userId)
      .eq("status", "open")
      .maybeSingle();
    if (openError) throw openError;
    if (open && visitStatus(open, today, now) === "open") return alreadyIn();

    const photo_path = `${auth.userId}/visits/${crypto.randomUUID()}.${checked.ext}`;
    const { error: uploadError } = await admin.storage
      .from(PHOTO_BUCKET)
      .upload(photo_path, photo, { contentType: photo.type });
    if (uploadError) throw uploadError;

    try {
      if (open) {
        const { error } = await admin
          .from("field_visits")
          .update({ status: "missed" })
          .eq("id", open.id)
          .eq("status", "open");
        if (error) throw error;
      }
      const { data: visit, error } = await admin
        .from("field_visits")
        .insert({
          organization_id: auth.organizationId,
          user_id: auth.userId,
          visit_date: today,
          client_name,
          note: note || null,
          photo_path,
          check_in_at: now.toISOString(),
          check_in_lat: lat,
          check_in_lng: lng,
        })
        .select("*")
        .single();
      if (error) throw error;
      return NextResponse.json({ visit: (await toVisitViews(admin, [visit]))[0] });
    } catch (error) {
      await admin.storage.from(PHOTO_BUCKET).remove([photo_path]);
      // Tapped twice: the other request got there first.
      if ((error as { code?: string }).code === "23505") return alreadyIn();
      throw error;
    }
  });
}
