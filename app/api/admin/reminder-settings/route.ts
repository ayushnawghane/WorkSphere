import { NextRequest, NextResponse } from "next/server";
import { MAX_REMINDER_MINUTES } from "@/lib/schedule";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/require-admin";
import { parseNumberField, readJsonBody } from "@/lib/validation";

const COLUMNS = "punch_reminders_enabled, punch_in_reminder_minutes, punch_out_reminder_minutes";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { data, error } = await createAdminClient()
    .from("organizations")
    .select(COLUMNS)
    .eq("id", auth.organizationId)
    .single();

  if (error) return NextResponse.json({ msg: "Could not load reminder settings" }, { status: 500 });
  return NextResponse.json(data);
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const body = await readJsonBody(request);
  if (!body) return NextResponse.json({ msg: "Invalid JSON body" }, { status: 400 });

  const inMinutes = parseNumberField(body.punch_in_reminder_minutes);
  const outMinutes = parseNumberField(body.punch_out_reminder_minutes);
  const valid = (n: number) => Number.isInteger(n) && n >= 0 && n <= MAX_REMINDER_MINUTES;
  if (typeof body.punch_reminders_enabled !== "boolean" || !valid(inMinutes) || !valid(outMinutes)) {
    return NextResponse.json(
      { msg: `Minutes must be whole numbers from 0 to ${MAX_REMINDER_MINUTES}` },
      { status: 422 }
    );
  }

  const { data, error } = await createAdminClient()
    .from("organizations")
    .update({
      punch_reminders_enabled: body.punch_reminders_enabled,
      punch_in_reminder_minutes: inMinutes,
      punch_out_reminder_minutes: outMinutes,
    })
    .eq("id", auth.organizationId)
    .select(COLUMNS)
    .single();

  if (error) return NextResponse.json({ msg: "Could not save reminder settings" }, { status: 500 });
  return NextResponse.json(data);
}
