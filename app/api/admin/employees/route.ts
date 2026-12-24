import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/supabase/require-admin";
import { createAdminClient, fetchAllPages } from "@/lib/supabase/admin";
import { createEmployee, MIN_PASSWORD } from "@/lib/create-employee";
import { findActiveShift, loadUsualShifts } from "@/lib/shifts";
import { todayLocalDate } from "@/lib/utils";
import { branchBelongsToOrg, isValidEmploymentDate, isValidManager, readJsonBody } from "@/lib/validation";

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const admin = createAdminClient();

  // Both the profiles table and Supabase's auth admin API cap a single
  // request at 1000 rows — fetchAllPages loops until a page comes back
  // short so no employee is silently dropped once the org grows past that.
  let profiles;
  let users;
  let usualShifts;
  try {
    [profiles, users, usualShifts] = await Promise.all([
      fetchAllPages(async (page, pageSize) => {
        const { data, error } = await admin
          .from("profiles")
          .select("*")
          .eq("organization_id", auth.organizationId)
          .order("full_name")
          .range((page - 1) * pageSize, page * pageSize - 1);
        if (error) throw error;
        return data ?? [];
      }),
      fetchAllPages(async (page, perPage) => {
        const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
        if (error) throw error;
        return data.users;
      }),
      loadUsualShifts(admin, auth.organizationId),
    ]);
  } catch {
    return NextResponse.json({ msg: "Could not load employees" }, { status: 500 });
  }

  const [{ data: branches }, { data: shifts }] = await Promise.all([
    admin.from("branches").select("id, name").eq("organization_id", auth.organizationId),
    admin.from("shifts").select("id, name").eq("organization_id", auth.organizationId),
  ]);

  const branchNameById = new Map((branches ?? []).map((b) => [b.id, b.name]));
  const shiftNameById = new Map((shifts ?? []).map((s) => [s.id, s.name]));
  const profileNameById = new Map(profiles.map((p) => [p.id, p.full_name]));
  const emailById = new Map(users.map((u) => [u.id, u.email ?? null]));

  const employees = profiles.map((p) => ({
    ...p,
    shift_id: usualShifts.get(p.id) ?? null,
    shift_name: shiftNameById.get(usualShifts.get(p.id) ?? "") ?? null,
    email: emailById.get(p.id) ?? null,
    branch_name: p.branch_id ? branchNameById.get(p.branch_id) ?? null : null,
    manager_name: p.manager_id ? profileNameById.get(p.manager_id) ?? null : null,
  }));

  return NextResponse.json({ employees });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const body = await readJsonBody(request);
  if (!body) {
    return NextResponse.json({ msg: "Invalid JSON body" }, { status: 400 });
  }
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  const full_name = String(body.full_name ?? "").trim();
  const employee_code = String(body.employee_code ?? "").trim();
  const phone = body.phone ? String(body.phone).trim() : null;
  const branch_id = body.branch_id ? String(body.branch_id) : null;
  const manager_id = body.manager_id ? String(body.manager_id) : null;
  const shift_id = body.shift_id ? String(body.shift_id) : null;
  const role = body.role === "admin" ? "admin" : "employee";
  const punch_type = body.punch_type === "selfie" ? "selfie" : "app";
  const location_required = body.location_required !== false;
  const start_date = body.start_date ? String(body.start_date) : todayLocalDate();

  if (!email || !password || !full_name || !employee_code) {
    return NextResponse.json(
      { msg: "Email, password, name, and employee code are required" },
      { status: 422 }
    );
  }
  if (password.length < MIN_PASSWORD) {
    return NextResponse.json({ msg: `Password must be at least ${MIN_PASSWORD} characters` }, { status: 422 });
  }
  if (!isValidEmploymentDate(start_date)) {
    return NextResponse.json({ msg: "A valid start date is required" }, { status: 422 });
  }

  const admin = createAdminClient();

  if (branch_id && !(await branchBelongsToOrg(admin, auth.organizationId, branch_id))) {
    return NextResponse.json({ msg: "Invalid branch" }, { status: 422 });
  }
  if (manager_id && !(await isValidManager(admin, auth.organizationId, manager_id, null))) {
    return NextResponse.json({ msg: "Invalid manager" }, { status: 422 });
  }
  const shift = shift_id ? await findActiveShift(admin, auth.organizationId, shift_id).catch(() => null) : null;
  if (shift_id && !shift) {
    return NextResponse.json({ msg: "Invalid shift" }, { status: 422 });
  }

  const result = await createEmployee(
    admin,
    { organizationId: auth.organizationId, createdBy: auth.userId },
    {
      email,
      password,
      full_name,
      employee_code,
      phone,
      branch_id,
      manager_id,
      shift,
      role,
      punch_type,
      location_required,
      field_visits_enabled: body.field_visits_enabled === true,
      start_date,
    }
  );
  if (!result.ok) return NextResponse.json({ msg: result.msg }, { status: 422 });
  if (!result.shiftSaved) {
    return NextResponse.json(
      { msg: "Employee added, but the shift wasn't saved. Edit them to set it." },
      { status: 500 }
    );
  }

  return NextResponse.json({ employee: { ...result.profile, email } });
}
