import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { orError } from "@/lib/api";
import { sendPunchReminders } from "@/lib/reminders";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 60;

/**
 * Called every few minutes by a scheduler (see README), not by a person, so
 * there is no session: the shared secret is the only thing protecting it.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ msg: "CRON_SECRET is not set" }, { status: 503 });
  }
  const digest = (value: string) => createHash("sha256").update(value).digest();
  if (!timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`))) {
    return NextResponse.json({ msg: "Not allowed" }, { status: 401 });
  }

  return orError("Could not send punch reminders", async () =>
    NextResponse.json(await sendPunchReminders(createAdminClient()))
  );
}
