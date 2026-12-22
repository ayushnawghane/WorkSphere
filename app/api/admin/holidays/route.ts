import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { branchBelongsToOrg, isValidCalendarDate, readJsonBody } from "@/lib/validation";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const year = searchParams.get("year");

  const admin = createAdminClient();
  let query = admin
    .from("holidays")
    .select("*")
    .eq("organization_id", auth.organizationId)
    .order("date");
  if (year) {
    const yearNum = Number(year);
    if (!Number.isInteger(yearNum) || yearNum < 2000 || yearNum > 2100) {
      return NextResponse.json({ msg: "Invalid year" }, { status: 422 });
    }
    query = query.gte("date", `${yearNum}-01-01`).lte("date", `${yearNum}-12-31`);
  }

  const { data, error } = await query;

  if (error) {
    return NextResponse.json({ msg: "Could not load holidays" }, { status: 500 });
  }

  return NextResponse.json({ holidays: data });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const body = await readJsonBody(request);
  if (!body) {
    return NextResponse.json({ msg: "Invalid JSON body" }, { status: 400 });
  }
  const name = String(body.name ?? "").trim();
  const date = String(body.date ?? "");
  const branch_id = body.branch_id ? String(body.branch_id) : null;

  if (!name || !isValidCalendarDate(date)) {
    return NextResponse.json({ msg: "Name and a valid date are required" }, { status: 422 });
  }

  const admin = createAdminClient();
  if (branch_id && !(await branchBelongsToOrg(admin, auth.organizationId, branch_id))) {
    return NextResponse.json({ msg: "Invalid branch" }, { status: 422 });
  }
  const { data, error } = await admin
    .from("holidays")
    .insert({ organization_id: auth.organizationId, name, date, branch_id })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ msg: "Could not add holiday" }, { status: 500 });
  }

  return NextResponse.json({ holiday: data });
}
