-- Punch reminders. POST /api/cron/punch-reminders runs every few minutes
-- (see README) and reminds anyone who has missed a punch.

-- Minutes after the shift starts / ends before a reminder is sent.
alter table public.organizations
  add column punch_reminders_enabled boolean not null default true,
  add column punch_in_reminder_minutes smallint not null default 5
    check (punch_in_reminder_minutes between 0 and 120),
  add column punch_out_reminder_minutes smallint not null default 30
    check (punch_out_reminder_minutes between 0 and 120);

-- One row per reminder sent. The primary key is what stops a second one
-- when two runs overlap.
create table public.punch_reminders (
  user_id uuid not null references public.profiles (id) on delete cascade,
  attendance_date date not null,
  kind text not null check (kind in ('in', 'out')),
  organization_id uuid not null references public.organizations (id),
  sent_at timestamptz not null default now(),
  primary key (user_id, attendance_date, kind)
);

create index punch_reminders_organization_id_idx on public.punch_reminders (organization_id);

-- Server only: nobody needs to read this from the browser.
alter table public.punch_reminders enable row level security;
revoke all on public.punch_reminders from anon, authenticated;
grant all on public.punch_reminders to service_role;
