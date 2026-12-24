import { NextResponse } from "next/server";
import { orError } from "@/lib/api";
import { loadDayBoard } from "@/lib/day-board";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireManager } from "@/lib/supabase/require-manager";

/** Who is in right now, plus how many requests are waiting for this manager. */
export async function GET() {
  const auth = await requireManager();
  if (!auth.ok) return auth.response;

  return orError("Could not load your team", async () => {
    const admin = createAdminClient();
    const waiting = (table: "leave_requests" | "attendance_corrections") =>
      admin
        .from(table)
        .select("id", { count: "exact", head: true })
        .eq("organization_id", auth.organizationId)
        .eq("status", "pending")
        .in("user_id", auth.teamIds);

    const [people, leave, corrections] = await Promise.all([
      loadDayBoard(admin, auth.organizationId, auth.teamIds),
      waiting("leave_requests"),
      waiting("attendance_corrections"),
    ]);

    return NextResponse.json({
      people,
      pendingLeave: leave.count ?? 0,
      pendingCorrections: corrections.count ?? 0,
    });
  });
}
