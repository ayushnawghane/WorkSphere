import { NextRequest, NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/supabase/require-platform-admin";
import { createAdminClient, fetchAllPages } from "@/lib/supabase/admin";
import { notify } from "@/lib/notifications";
import { readJsonBody } from "@/lib/validation";

export async function GET() {
  const auth = await requirePlatformAdmin();
  if (!auth.ok) return auth.response;

  const admin = createAdminClient();

  const [{ data: organizations, error }, profiles] = await Promise.all([
    admin.from("organizations").select("*").order("created_at", { ascending: false }),
    fetchAllPages(async (page, pageSize) => {
      const { data, error: profilesError } = await admin
        .from("profiles")
        .select("id, organization_id")
        .range((page - 1) * pageSize, page * pageSize - 1);
      if (profilesError) throw profilesError;
      return data ?? [];
    }),
  ]);

  if (error) {
    return NextResponse.json({ msg: "Could not load organizations" }, { status: 500 });
  }

  const employeeCountByOrg = new Map<string, number>();
  profiles.forEach((p) => {
    employeeCountByOrg.set(p.organization_id, (employeeCountByOrg.get(p.organization_id) ?? 0) + 1);
  });

  const withCounts = (organizations ?? []).map((org) => ({
    ...org,
    employee_count: employeeCountByOrg.get(org.id) ?? 0,
  }));

  return NextResponse.json({ organizations: withCounts });
}

export async function POST(request: NextRequest) {
  const auth = await requirePlatformAdmin();
  if (!auth.ok) return auth.response;

  const body = await readJsonBody(request);
  if (!body) {
    return NextResponse.json({ msg: "Invalid JSON body" }, { status: 400 });
  }
  const orgName = String(body.organization_name ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  const fullName = String(body.full_name ?? "").trim();

  if (!orgName || !email || !password || !fullName) {
    return NextResponse.json(
      { msg: "Organization name, admin name, email, and password are required" },
      { status: 422 }
    );
  }
  if (password.length < 6) {
    return NextResponse.json({ msg: "Password must be at least 6 characters" }, { status: 422 });
  }

  const admin = createAdminClient();

  const { data: org, error: orgError } = await admin
    .from("organizations")
    .insert({ name: orgName })
    .select("*")
    .single();

  if (orgError) {
    return NextResponse.json({ msg: "Could not create organization" }, { status: 500 });
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (createError) {
    await admin.from("organizations").delete().eq("id", org.id);
    const alreadyExists = createError.message.toLowerCase().includes("already");
    return NextResponse.json(
      { msg: alreadyExists ? "That email is already in use" : "Could not create login" },
      { status: 422 }
    );
  }

  const { error: profileError } = await admin.from("profiles").insert({
    id: created.user.id,
    organization_id: org.id,
    employee_code: "ADMIN",
    full_name: fullName,
    role: "admin",
  });

  if (profileError) {
    await admin.auth.admin.deleteUser(created.user.id);
    await admin.from("organizations").delete().eq("id", org.id);
    return NextResponse.json({ msg: "Could not create the organization's admin login" }, { status: 500 });
  }

  // Welcome notification — deliberately doesn't include the password
  // itself; that belongs in whatever private channel you relayed it
  // through, not sitting in an inbox indefinitely.
  await notify(admin, {
    organizationId: org.id,
    userId: created.user.id,
    email,
    type: "org_created",
    title: `Welcome to WorkSphere, ${orgName}`,
    body: `Your organization is set up. Sign in with ${email} to get started.`,
    link: "/admin",
  });

  return NextResponse.json({ organization: org });
}
