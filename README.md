# WorkSphere Attendance

A location-based punch in / punch out PWA. Next.js (App Router) on Vercel,
Supabase for auth/database/storage — free-tier friendly, no server to manage.

## Stack

- **Next.js 15** (App Router, TypeScript) — frontend + API Route Handlers
- **Supabase** — Postgres, Auth (email/password + forgot-password recovery), Storage (punch selfies)
- **Tailwind CSS** + **framer-motion** for the UI
- **@ducanh2912/next-pwa** for installability / offline fallback, plus a
  custom service worker (`worker/index.js`) for Web Push
- **Resend** — transactional email for notifications and org welcome mail

## 1. Create a Supabase project

Create a free project at [supabase.com/dashboard](https://supabase.com/dashboard).
When prompted, it's fine to leave **"Automatically expose new tables"**
either on or off — `db/004_rls_policies.sql` grants `authenticated` its
privileges explicitly either way, and Row Level Security is what actually
scopes access per-row.

## 2. Configure environment variables

```
cp .env.example .env.local
```

Fill in from Supabase:

- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
  `SUPABASE_SERVICE_ROLE_KEY` — from **Project Settings → API**.
- `SUPABASE_DB_PASSWORD` — the database password you set when creating the
  project.
- `SUPABASE_DB_POOLER_HOST`, `SUPABASE_DB_POOLER_USER` — from the
  **"Connect"** button → **Session pooler** tab. (Newer Supabase projects'
  *direct* `db.<ref>.supabase.co` host is IPv6-only and often unreachable;
  the pooler is IPv4-compatible and what `npm run migrate` uses.)
- `RESEND_API_KEY` — free at [resend.com](https://resend.com) (no card
  required); used for notification and forgot-password emails. Without it,
  the app still works — emails are just skipped with a console warning.
- `NEXT_PUBLIC_SITE_URL` — the deployed URL (e.g. `https://your-app.vercel.app`),
  used to build links inside emails and the password-reset redirect.
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` — a
  Web Push key pair for browser push notifications. Generate your own with:
  ```
  node -e "const w=require('web-push');const k=w.generateVAPIDKeys();console.log(k)"
  ```
  `VAPID_SUBJECT` is a `mailto:` address the push service can contact you
  at, e.g. `mailto:you@example.com`.
- `CRON_SECRET` — a long random value that protects the punch reminder
  endpoint. Only needed for reminders, see [Punch reminders](#punch-reminders).

## 3. Install, migrate, seed, run

```
npm install
npm run migrate   # applies db/*.sql to your Supabase project
npm run seed      # creates one test branch + one test employee to log in with
npm run icons     # regenerates public/icons/* and app/icon.png (already committed, rarely needed)
npm run dev
bun test          # schedule, leave, correction, reminder, payroll, import and visit rules
```

`npm run seed` creates a test organization, branch, and employee, and
prints a test login (email/password) at the end. Without
`SEED_BRANCH_LAT`/`SEED_BRANCH_LNG` set, it creates the test employee with
geofencing off so you can punch in/out from anywhere immediately; pass real
coordinates to test the geofence for real — see the comment header in
[`scripts/seed-test-employee.mjs`](scripts/seed-test-employee.mjs).

For production use (not just testing), provision real employees the same
way `seed-test-employee.mjs` does: create the person in **Authentication →
Users**, then a matching row in `public.profiles` with the same `id`,
pointing `branch_id` at a real row in `public.branches`.

Open http://localhost:3000 — you'll be redirected to `/login`. Geolocation
requires a secure context; `localhost` is exempt so it works over plain
HTTP in dev.

## How punch in/out works

All the validation lives server-side in `app/api/attendance/punch/route.ts`,
never trusting the client:

1. Client gets the browser's geolocation, captures a selfie if the
   employee's punch type is `selfie`, and `POST`s `{ lat, lng, photo? }`.
   A selfie employee's punch without a photo is rejected.
2. The route handler looks up the employee's assigned branch, computes the
   distance (`lib/geo.ts`, Haversine) and rejects the punch if it's outside
   the branch's `radius_meters` (when `location_required` is on).
3. It uses the server's own clock for the timestamp — never the client's.
4. First punch of the shift inserts a row (`punch_in`); the next punch fills
   in `punch_out` on that same row. A `log_data` JSON array on the row keeps
   every punch attempt (timestamp/lat/lng) for audit purposes.
5. The row's date is the day the shift started, so a 6 AM punch-out closes
   the night shift from the day before (`currentWorkDate` in
   `lib/schedule.ts`). The scheduled hours are saved on the row, so editing
   a shift later doesn't change past late marks.

See the full design in the plan this app was built from, or skim
`app/api/attendance/*/route.ts` and `components/PunchScreen.tsx`.

## Shifts and rosters

Working hours for a person on a date come from the first of these that
applies: a company holiday, a roster entry for that date, their usual
shift, their branch's hours. The rules are pure functions in
`lib/schedule.ts`, covered by `tests/schedule.test.ts`.

- **Admin → Shifts** defines shifts. An end time at or before the start
  means the shift ends the next day. Shifts are switched off, never deleted.
- A person's usual shift is set on **Admin → Employees** and applies from
  that day on (`shift_assignments`), so past days keep the old one.
- **Roster** (`/admin/roster`, or `/team/roster` for a manager's own team)
  changes single dates, from today onward (`roster_entries`).
- A punch-out counts for a shift until 6 hours after it ends, or one hour
  before the next one starts. After that it needs a correction.

## Punch reminders

`POST /api/cron/punch-reminders` reminds people who haven't punched in a
few minutes after their shift starts, or out after it ends, in the app and
by push (no email). Admins switch it on or off and set the minutes on
**Admin → Shifts**. The rules are in `lib/reminders.ts`. Each reminder is
sent once, however often the endpoint is called.

Something has to call it every few minutes, and Vercel's free tier can't,
so use the scheduler in your Supabase project:

1. Pick a long random `CRON_SECRET`, add it to the Vercel project's
   environment variables, and redeploy.
2. In Supabase → SQL Editor, run this once with your own URL and secret:

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret('<your CRON_SECRET>', 'punch_reminder_secret');

select cron.schedule('punch-reminders', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://<your-app>.vercel.app/api/cron/punch-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (
        select decrypted_secret from vault.decrypted_secrets
        where name = 'punch_reminder_secret'
      )
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$$);
```

To check it, look at the newest rows of `net._http_response`: a working
call has status 200 and says how many reminders were sent. To stop it, run
`select cron.unschedule('punch-reminders');`.

## Attendance corrections

An employee can ask for any day in the last 30 days to be corrected from
**History** (`lib/corrections.ts` holds the rules). Approving calls the
`approve_attendance_correction()` database function, which updates the
request and the attendance row together, marks the day as corrected, and
keeps the original times on the request and in `log_data`.

## Leave balances

The rules are pure functions in `lib/leave-balance.ts`, covered by
`tests/leave-balance.test.ts`:

- Days left = yearly limit + carried over + adjustments − paid days used.
  Nothing is stored; it is worked out when needed.
- The admin picks the leave year (January to December or April to March)
  and a carry-over limit per leave type, both on **Admin → Leave Types**.
- Weekly offs and holidays inside a leave don't count.
- Going over the balance is allowed. The extra days are leave without pay:
  the employee is warned before applying, and the split is fixed on the
  request when it is approved, so later changes don't alter past pay.
- A changed limit applies from the current leave year; earlier years keep
  the values they had (`leave_type_policies`).

## Payroll report

**Admin → Payroll** shows one row per person for a month, with a CSV
export. It gives days and hours, not salary amounts. The rules are pure
functions in `lib/payroll.ts`, covered by `tests/payroll.test.ts`:

- Payable days = every day of the month they were employed, less absences
  and unpaid leave. The current month is counted up to yesterday.
- A day with no punch-out is paid in full, with no overtime, and is listed
  as a day to check.
- Overtime is time worked beyond the shift's length. Extra time below the
  limit (30 minutes to start, set on the page) is ignored; once it reaches
  the limit all of it counts. On a day off or holiday every hour counts.
- Breaks aren't recorded, so a shift's length includes them. Late marks are
  shown but don't change pay.

Days before someone's start date or after their last working day aren't
counted anywhere. Deactivating someone asks for that last day.

## Importing employees

**Admin → Employees → Import** reads a CSV file, or rows pasted from Excel
or Google Sheets (`lib/import-employees.ts`). Every row is checked and
shown before anything is saved. The page then sends a few people per
request, so a long list doesn't hit Vercel's time limit, and links managers
last, since they can be in the same list. Temporary passwords are shown
once as a download; they are never stored or emailed. Existing people are
never changed, so importing the same list twice is safe.

## Field visits

People with **Can log field visits** switched on in Admin → Employees get a
Field visits page. Checking in needs a client name, a photo and their
location, all checked by the server. They can have one visit open at a
time, and one left open from an earlier day is closed as not checked out.
Location is recorded only at check-in and check-out. Visits don't affect
attendance, so if they punch from client sites, switch off their branch
location check. Admins see every visit and can export them; managers see
their own team's.

## Multi-tenant model

This is a multi-tenant SaaS: every company using it is an `organizations`
row, and every table (`branches`, `profiles`, `attendance`, `holidays`,
`leave_types`, `leave_requests`) belongs to exactly one org. A company's
own admin (`profiles.role = 'admin'`) manages that company from
`/admin/*` — branches, employees, holidays, leave, and attendance reports
— and can never see another organization's data (enforced both in the
`app/api/admin/**` route handlers and, as a backstop, in RLS via
`current_org_id()`; see `db/013_organizations.sql`/`db/014_org_scoped_rls.sql`).

**Managers** aren't a role. Setting someone as another person's
`manager_id` (Admin → Employees) gives them the `/team` area, where they
see their direct reports, plan their roster, and approve their leave and
attendance corrections. New requests go to the manager, or to the admins if there is
no active manager. Admins can always review everything.

**Platform admins** are a separate concept from any org's `admin` role —
they don't belong to an organization at all. From `/platform/*` they
create new client organizations (with that org's first admin login) and
suspend/reactivate accounts. To make an account a platform admin:

```
node --env-file=.env.local -e "
import('@supabase/supabase-js').then(async ({ createClient }) => {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  await admin.from('platform_admins').insert({ id: '<auth-user-id>' });
});
"
```

There's no public signup page by design — new organizations are created
from `/platform/organizations`, not self-serve (see the plan this feature
was built from for why).

## Notifications, push, and forgot-password

- **In-app notifications** — a bell icon (`components/NotificationBell.tsx`)
  shows an unread-count badge and links to `/notifications`
  (`components/NotificationsScreen.tsx`). Every notification is written by
  a service-role Route Handler via `lib/notifications.ts`'s `notify()` /
  `notifyOrgAdmins()` helpers, never inserted directly by the client — RLS
  (`db/015_notifications.sql`) only grants the owning user select/mark-read.
- **Email** — the same `notify()` call also sends an email via
  `lib/email.ts` (Resend). Email is best-effort: a failed send is logged
  and swallowed, never allowed to break the action that triggered it
  (leave approval, org creation, etc.).
- **Web Push** — a PWA-only extra: with `NEXT_PUBLIC_VAPID_PUBLIC_KEY`
  configured, `components/ProfileScreen.tsx` offers a "turn on push
  notifications" toggle. The browser subscription is stored in
  `push_subscriptions` (`db/016_push_subscriptions.sql`) and
  `lib/push.ts` sends to it server-side alongside the in-app/email
  notification. The custom service worker in `worker/index.js` handles the
  `push` and `notificationclick` events (bundled in automatically by
  `@ducanh2912/next-pwa`'s `customWorkerSrc`). Requires a production build
  (`npm run build && npm run start`) to test — the service worker is
  disabled in `next dev`.
- Notification events currently wired up: leave request or attendance
  correction submitted (→ the manager, or org admins if there is none),
  either one approved/rejected (→ the employee), organization created
  (→ its first admin, welcome email — deliberately excludes the password),
  organization suspended (→ its admins), shift or roster changed and missed
  punch (→ the employee, in-app and push only).
- **Forgot password** uses Supabase Auth's built-in recovery flow directly
  (no Resend involved): `/forgot-password` calls
  `resetPasswordForEmail()`, the emailed link lands on `/reset-password`,
  which listens for the `PASSWORD_RECOVERY` auth event and calls
  `updateUser({ password })`. **One manual step required**: add
  `<your-site-url>/reset-password` to Supabase Dashboard →
  Authentication → URL Configuration → Redirect URLs, or the emailed link
  won't work.

## Deploy to Vercel

1. Push this repo to GitHub.
2. Import it in Vercel, set `NEXT_PUBLIC_SUPABASE_URL`,
   `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` as
   encrypted Project env vars (`SUPABASE_SERVICE_ROLE_KEY` especially must
   stay server-only — never prefix it with `NEXT_PUBLIC_`). The
   `SUPABASE_DB_*` vars aren't needed on Vercel — they're only for running
   `npm run migrate`/`npm run seed` locally against the database.
3. Deploy. Vercel's free tier covers this comfortably. The one scheduled
   job, punch reminders, runs from Supabase (see above).
4. On a phone, open the deployed HTTPS URL and use "Add to Home Screen" /
   the install prompt to install it as a PWA.

## Project layout

```
app/
  login/                 sign-in
  forgot-password/       request a password reset email
  reset-password/        set a new password from the emailed link
  suspended/             shown to a suspended org's users instead of the app
  (app)/home/            punch in/out screen
  (app)/history/         monthly attendance history + filters
  (app)/leave/           employee: apply for / view leave requests
  (app)/visits/          field visits, for people it is switched on for
  (app)/notifications/   employee: in-app notification center
  (app)/profile/         employee info + sign out
  (app)/admin/           one company's admin panel (branches, employees,
                          shifts, roster, live board, holidays, leave
                          types, leave requests, corrections, reports,
                          payroll, field visits)
  (app)/team/            a manager's own team (today, roster, requests, attendance, visits)
  platform/               platform admin only — manage client organizations
  api/attendance/        today / punch / history route handlers
  api/leave/              employee leave request routes
  api/visits/             check in and out at a client
  api/notifications/      in-app notification list / mark-read routes
  api/push/                Web Push subscribe/unsubscribe routes
  api/admin/              one company's admin API (org-scoped)
  api/team/               a manager's API (limited to direct reports)
  api/cron/               called by a scheduler, protected by CRON_SECRET
  api/platform/           platform admin API (spans all organizations)
components/              UI + screen components
  admin/                    branch/employee form components
  platform/                 organization form component
lib/
  supabase/                 session/admin/platform-admin clients + guards
  attendance.ts              present/absent/late/holiday/leave day-status logic
  attendance-report.ts       monthly report for admins and managers
  leave-balance.ts, leave-data.ts  leave balance rules and data loading
  schedule.ts, schedule-data.ts  who should be working when, and data loading
  shifts.ts, roster.ts       shift and roster changes, shared by admin and team
  day-board.ts               where everyone stands right now
  reminders.ts               punch reminder rules and sending
  corrections.ts             attendance correction rules
  payroll.ts                 payable days and overtime
  import-employees.ts        reading and checking an employee list
  create-employee.ts         creates a login and profile, for the form and the import
  visits.ts, visits-data.ts  field visit rules and data loading
  reviews.ts                 list/approve/reject, shared by admin and team
  email.ts, notifications.ts, push.ts, push-client.ts  notification/email/push helpers
  geo.ts, leave.ts, utils.ts  shared helpers
worker/                  custom service worker source (Web Push handlers)
db/                      Supabase SQL migrations (see db/README.md)
scripts/
  generate-icons.mjs        regenerates the PWA icon set
  run-migrations.mjs        applies db/*.sql (npm run migrate)
  seed-test-employee.mjs    creates a test org + branch + employee (npm run seed)
```
