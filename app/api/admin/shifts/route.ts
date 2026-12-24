import { NextRequest, NextResponse } from "next/server";
import { orError } from "@/lib/api";
import { loadUsualShifts, parseShift } from "@/lib/shifts";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/require-admin";
import { readJsonBody } from "@/lib/validation";

/** Every shift, with how many people have it as their usual one. */
export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  return orError("Could not load shifts", async () => {
    const admin = createAdminClient();
    const [shifts, usual] = await Promise.all([
      admin.from("shifts").select("*").eq("organization_id", auth.organizationId).order("name"),
      loadUsualShifts(admin, auth.organizationId),
    ]);
    if (shifts.error) throw shifts.error;

    const counts = new Map<string, number>();
    for (const shiftId of usual.values()) counts.set(shiftId, (counts.get(shiftId) ?? 0) + 1);
    return NextResponse.json({
      shifts: shifts.data.map((s) => ({ ...s, people: counts.get(s.id) ?? 0 })),
    });
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const body = await readJsonBody(request);
  if (!body) return NextResponse.json({ msg: "Invalid JSON body" }, { status: 400 });
  const fields = parseShift(body);
  if ("msg" in fields) return NextResponse.json(fields, { status: 422 });

  const { data, error } = await createAdminClient()
    .from("shifts")
    .insert({ ...fields, organization_id: auth.organizationId })
    .select("*")
    .single();

  if (error) {
    const duplicate = error.code === "23505";
    return NextResponse.json(
      { msg: duplicate ? "A shift with that name already exists" : "Could not create the shift" },
      { status: duplicate ? 422 : 500 }
    );
  }
  return NextResponse.json({ shift: data });
}
