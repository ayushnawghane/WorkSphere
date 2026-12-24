import { NextResponse } from "next/server";
import { orError } from "@/lib/api";
import { loadDayBoard } from "@/lib/day-board";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/require-admin";

/** Where everyone in the organization stands right now. */
export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  return orError("Could not load who's in", async () =>
    NextResponse.json({ people: await loadDayBoard(createAdminClient(), auth.organizationId, null) })
  );
}
