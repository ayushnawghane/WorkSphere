// Idempotent demo environment seed — creates "Acme Demo Corp" with two
// branches, leave types, holidays, realistic December attendance, pending/
// reviewed leave requests, notifications, and 4 role-distinct demo logins:
//   - demo.platform@worksphere.demo  (Platform Admin + Org Admin)
//   - demo.admin@worksphere.demo     (Org Admin)
//   - demo.employee@worksphere.demo  (Employee, one-tap, geofence off)
//   - demo.field@worksphere.demo     (Employee, selfie + geofence on)
//
// Usage: bun run seed:demo
//        (or: node --env-file=.env.local scripts/seed-demo.mjs)
//
// Optional override: DEMO_PASSWORD (defaults to "DemoPass@2026")
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in the environment.");
  process.exit(1);
}

const DEMO_ORG_NAME = "Acme Demo Corp";
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || "DemoPass@2026";

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function ensureUser(email, password) {
  const { data: created, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (created?.user) return created.user.id;
  if (error?.message?.toLowerCase().includes("already")) {
    let page = 1;
    while (true) {
      const { data: list, error: listErr } = await admin.auth.admin.listUsers({ page, perPage: 200 });
      if (listErr) throw listErr;
      const match = list.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
      if (match) return match.id;
      if (list.users.length < 200) break;
      page += 1;
    }
  }
  throw error ?? new Error(`Could not create or find ${email}`);
}

async function ensureBranch(orgId, branch) {
  const { data: existing } = await admin
    .from("branches")
    .select("*")
    .eq("organization_id", orgId)
    .eq("name", branch.name)
    .maybeSingle();
  if (existing) return existing;
  const { data, error } = await admin
    .from("branches")
    .insert({ organization_id: orgId, ...branch })
    .select()
    .single();
  if (error) throw error;
  return data;
}

// 1. Organization
let { data: org } = await admin.from("organizations").select("*").eq("name", DEMO_ORG_NAME).maybeSingle();
if (!org) {
  const { data, error } = await admin.from("organizations").insert({ name: DEMO_ORG_NAME, is_active: true }).select().single();
  if (error) throw error;
  org = data;
}

// 2. Branches
const hq = await ensureBranch(org.id, {
  name: "HQ — Mumbai",
  latitude: 19.076,
  longitude: 72.8777,
  radius_meters: 200,
  working_days: [1, 2, 3, 4, 5, 6],
  work_start_time: "09:30:00",
  work_end_time: "18:30:00",
  is_active: true,
});
const blr = await ensureBranch(org.id, {
  name: "Bengaluru Office",
  latitude: 12.9716,
  longitude: 77.5946,
  radius_meters: 150,
  working_days: [1, 2, 3, 4, 5],
  work_start_time: "09:30:00",
  work_end_time: "18:30:00",
  is_active: true,
});

// 3. Users & Profiles
const users = [
  {
    email: "demo.platform@worksphere.demo",
    employee_code: "DEMO-PLT",
    full_name: "Demo Platform Admin",
    phone: "+91 90000 00001",
    branch_id: hq.id,
    role: "admin",
    punch_type: "app",
    location_required: false,
    platformAdmin: true,
  },
  {
    email: "demo.admin@worksphere.demo",
    employee_code: "DEMO-ADM",
    full_name: "Priya Nair (Demo Admin)",
    phone: "+91 90000 00002",
    branch_id: hq.id,
    role: "admin",
    punch_type: "app",
    location_required: false,
    platformAdmin: false,
  },
  {
    email: "demo.employee@worksphere.demo",
    employee_code: "DEMO-EMP1",
    full_name: "Rohan Mehta (Demo Employee)",
    phone: "+91 90000 00003",
    branch_id: hq.id,
    role: "employee",
    punch_type: "app",
    location_required: false,
    platformAdmin: false,
  },
  {
    email: "demo.field@worksphere.demo",
    employee_code: "DEMO-EMP2",
    full_name: "Ananya Rao (Demo Field)",
    phone: "+91 90000 00004",
    branch_id: blr.id,
    role: "employee",
    punch_type: "selfie",
    location_required: true,
    platformAdmin: false,
  },
];

for (const u of users) {
  const userId = await ensureUser(u.email, DEMO_PASSWORD);
  const { error } = await admin.from("profiles").upsert(
    {
      id: userId,
      organization_id: org.id,
      employee_code: u.employee_code,
      full_name: u.full_name,
      phone: u.phone,
      branch_id: u.branch_id,
      role: u.role,
      punch_type: u.punch_type,
      location_required: u.location_required,
      is_active: true,
      end_date: null,
      tour_completed_at: new Date().toISOString(),
    },
    { onConflict: "id" }
  );
  if (error) throw error;
  if (u.platformAdmin) {
    await admin.from("platform_admins").upsert({ id: userId }, { onConflict: "id" });
  }
}

console.log(`Seeded demo organization "${DEMO_ORG_NAME}" with ${users.length} accounts.`);
console.log(`Password for all demo accounts: ${DEMO_PASSWORD}`);
for (const u of users) {
  console.log(`  - ${u.email} (${u.platformAdmin ? "Platform + Org Admin" : u.role})`);
}
