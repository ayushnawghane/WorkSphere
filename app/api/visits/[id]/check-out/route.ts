import { NextRequest, NextResponse } from "next/server";
import { orError } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireVisitor } from "@/lib/supabase/require-visitor";
import { todayLocalDate } from "@/lib/utils";
import { isUuid, isValidLatLng, parseNumberField, readJsonBody } from "@/lib/validation";
import { visitStatus } from "@/lib/visits";
import { toVisitViews } from "@/lib/visits-data";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireVisitor();
  if (!auth.ok) return auth.response;
  const refuse = (msg: string, status = 422) => NextResponse.json({ msg }, { status });

  const { id } = await params;
  if (!isUuid(id)) return refuse("Invalid visit");
  const body = await readJsonBody(request);
  if (!body) return refuse("Invalid JSON body", 400);
  const lat = parseNumberField(body.lat);
  const lng = parseNumberField(body.lng);
  if (!isValidLatLng(lat, lng)) return refuse("Your location is required to check out");

  return orError("Could not check out", async () => {
    const admin = createAdminClient();
    const now = new Date();
    const { data: visit, error } = await admin
      .from("field_visits")
      .select("*")
      .eq("id", id)
      .eq("organization_id", auth.organizationId)
      .eq("user_id", auth.userId)
      .maybeSingle();
    if (error) throw error;
    if (!visit) return refuse("Visit not found", 404);
    const status = visitStatus(visit, todayLocalDate(), now);
    if (status === "done") return refuse("You have already checked out of this visit", 409);
    if (status === "missed") return refuse("That visit was on an earlier day, so it stays as not checked out", 409);

    const { data: saved, error: saveError } = await admin
      .from("field_visits")
      .update({ status: "done", check_out_at: now.toISOString(), check_out_lat: lat, check_out_lng: lng })
      .eq("id", id)
      .eq("status", "open")
      .select("*")
      .maybeSingle();
    if (saveError) throw saveError;
    if (!saved) return refuse("You have already checked out of this visit", 409);
    return NextResponse.json({ visit: (await toVisitViews(admin, [saved]))[0] });
  });
}
