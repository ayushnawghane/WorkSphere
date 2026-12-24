# Database setup

SQL for the Supabase project, matching the schema in the approved plan
(`~/.claude/plans/witty-riding-riddle.md`). Run these in order — either
paste each file into the Supabase Dashboard's SQL Editor, or apply all of
them in one shot with:

```
npm run migrate
```

That runs `scripts/run-migrations.mjs`, which connects directly to Postgres
via the session pooler (see `.env.example` for the required
`SUPABASE_DB_*` vars) and applies every file in `db/` in order — tracked in
a `public._migrations` table, so each file only ever runs once. Re-running
`npm run migrate` after adding a new file only applies the new one.

| File | Purpose |
|---|---|
| `001_extensions.sql` | Ensures `pgcrypto` is enabled for `gen_random_uuid()`. |
| `002_tables.sql` | `branches`, `profiles`, `attendance` tables + indexes. |
| `003_updated_at_trigger.sql` | Auto-updates `attendance.updated_at` on punch-out. |
| `004_rls_policies.sql` | Table grants for `authenticated` + Row Level Security so employees can only read/write their own data. |
| `005_storage.sql` | Private `punch-photos` storage bucket + per-employee folder policies. |
| `006_admin.sql` | `profiles.role` (`employee`/`admin`), `is_admin()` helper, admin-scoped RLS for the admin area. |
| `007_punch_type.sql` | `profiles.punch_type` (`app`/`selfie`) — per-employee control over whether punching in/out asks for a selfie. |
| `008_employee_phone.sql` | `profiles.phone` — phone number in the employee master, alongside name/email/employee code. |
| `009_branch_working_hours.sql` | `branches.working_days`/`work_start_time`/`work_end_time` — basis for late-mark and absent detection in reports. |
| `010_holidays.sql` | `holidays` table (date, name, optional branch scope) — shown to employees and excluded from "Absent" in reports. |
| `011_leave_types.sql` | `leave_types` master (name, paid/unpaid, annual quota; see `020` for how the quota is applied). |
| `012_leave_requests.sql` | `leave_requests` — employee apply / admin approve-reject workflow. |
| `013_organizations.sql` | `organizations` + `platform_admins` tables, `is_platform_admin()`/`current_org_id()` helpers, `organization_id` added (and backfilled) on every tenant table. Multi-tenant conversion. |
| `014_org_scoped_rls.sql` | Updates every "everyone"/"any admin" RLS policy to also require `organization_id = current_org_id()`, so one organization can never see another's data. |
| `015_notifications.sql` | `notifications` table — in-app + email notification center. Read/mark-read RLS for the owning user only; rows are always inserted by service-role Route Handlers. |
| `016_push_subscriptions.sql` | `push_subscriptions` table — stores each device's Web Push endpoint/keys so the server can send browser push notifications. Full select/insert/update/delete RLS for the owning user. |
| `017_profile_tour.sql` | `profiles.tour_completed_at` — tracks whether an employee has finished (or skipped) the in-app onboarding tour, so it auto-launches once and can be replayed manually from Profile. |
| `018_security_hardening.sql` | RLS on the remaining tables, no privileges for `anon`, no direct client writes to attendance, organizations or notifications. |
| `019_managers.sql` | `profiles.manager_id` — who approves this person's requests. Must be someone else in the same organization. |
| `020_leave_balances.sql` | Leave year per organization, carry-forward limit per leave type, `leave_type_policies` (quota history, kept by triggers), `leave_adjustments`, and `leave_requests.day_breakdown` (paid/unpaid split, fixed at approval). |
| `021_attendance_corrections.sql` | `attendance_corrections` + `approve_attendance_correction()`, which updates the request and the attendance row in one transaction. |
| `022_shifts.sql` | `shifts`, `shift_assignments` (a person's usual shift from a date on), `roster_entries` (one-off changes per date), and the scheduled hours saved on each `attendance` row. |
| `023_punch_reminders.sql` | Reminder settings per organization, and `punch_reminders`, which records each reminder so it is sent once. |
| `024_payroll.sql` | `profiles.start_date` (filled from the day each person was added) and `end_date` (last working day, only for deactivated people), and the overtime limit per organization. |
| `025_field_visits.sql` | `profiles.field_visits_enabled` and `field_visits`, one open visit per person. Photos go in the `punch-photos` bucket under `{user_id}/visits/`. |

## Notes

- This assumes the project was created with **"Automatically expose new
  tables"** turned **off** (Supabase's recommended setting). `004_rls_policies.sql`
  grants `authenticated` explicit table privileges to compensate — if that
  file hasn't run, every query will fail with a `42501 permission denied`
  error even though RLS looks correct.
- **Multi-tenant since `013`/`014`**: every table (`branches`, `profiles`,
  `attendance`, `holidays`, `leave_types`, `leave_requests`) belongs to one
  `organizations` row. `app/api/admin/**` routes filter by
  `organizationId` (from `requireAdmin()`) on every query — RLS's
  `current_org_id()` checks are the backstop, not the primary boundary,
  same philosophy as the admin/employee role split. Employee-facing
  routes (`attendance/*`, `leave/*`) rely on RLS directly.
- **Managers** have no RLS access to their team. `app/api/team/**` uses the
  service-role client and limits every query to the ids returned by
  `requireManager()`, so that filter is the access boundary.
- **Platform admins** (`platform_admins` table) are a separate concept from
  org `role='admin'` — they don't belong to any organization, and manage
  *all* organizations from `/platform/*`, which always uses the
  service-role client (never relies on RLS for cross-org access).
- Organizations and their first admin login are created from
  `/platform/organizations` (or `scripts/seed-test-employee.mjs` locally,
  which creates a test org too). Employees within an org are provisioned by
  that org's own admin from `/admin/employees`.
- Seed at least one row in `branches` with real `latitude`/`longitude` before
  testing punch in/out, and point a profile's `branch_id` at it.
- All punch in/out writes happen through the app's server-side Route
  Handlers using the service-role key, so the RLS policies here are a
  defense-in-depth safety net, not the primary access control.
