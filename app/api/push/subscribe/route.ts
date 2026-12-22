import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isValidPushEndpoint, readJsonBody } from "@/lib/validation";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ msg: "Not authenticated" }, { status: 401 });
  }

  const body = await readJsonBody(request);
  if (!body) {
    return NextResponse.json({ msg: "Invalid JSON body" }, { status: 400 });
  }
  const endpoint = String(body.endpoint ?? "");
  const keys = body.keys && typeof body.keys === "object" ? (body.keys as Record<string, unknown>) : null;
  const p256dh = String(keys?.p256dh ?? "");
  const auth = String(keys?.auth ?? "");

  if (!endpoint || !p256dh || !auth || !isValidPushEndpoint(endpoint)) {
    return NextResponse.json({ msg: "Invalid push subscription" }, { status: 422 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("organization_id")
    .eq("id", user.id)
    .single();

  if (!profile) {
    return NextResponse.json({ msg: "Profile not found" }, { status: 404 });
  }

  const { error } = await supabase.from("push_subscriptions").upsert(
    {
      organization_id: profile.organization_id,
      user_id: user.id,
      endpoint,
      p256dh,
      auth,
    },
    { onConflict: "endpoint" }
  );

  if (error) {
    return NextResponse.json({ msg: "Could not save push subscription" }, { status: 500 });
  }

  return NextResponse.json({ msg: "Subscribed" });
}
