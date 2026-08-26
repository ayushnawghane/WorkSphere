import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ msg: "Not authenticated" }, { status: 401 });
  }

  const body = await request.json();
  const endpoint = String(body.endpoint ?? "");

  if (!endpoint) {
    return NextResponse.json({ msg: "Endpoint is required" }, { status: 422 });
  }

  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);

  if (error) {
    return NextResponse.json({ msg: "Could not remove push subscription" }, { status: 500 });
  }

  return NextResponse.json({ msg: "Unsubscribed" });
}
