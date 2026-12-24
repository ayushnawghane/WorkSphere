-- Shifts and rosters. Working hours for a person on a date come from the
-- first of these that applies (lib/schedule.ts):
--   1. a roster entry for that date
--   2. the shift assigned to them on that date
--   3. their branch's hours
-- A company holiday beats all three. All writes go through the service-role
-- Route Handlers.

create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  name text not null check (length(trim(name)) between 1 and 60),
  start_time time not null,
  -- An end at or before the start means the shift ends the next day.
  end_time time not null check (end_time <> start_time),
  working_days smallint[] not null
    check (cardinality(working_days) > 0 and working_days <@ array[0,1,2,3,4,5,6]::smallint[]),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id)
);

create unique index shifts_name_idx on public.shifts (organization_id, lower(name));

create trigger shifts_set_updated_at
before update on public.shifts
for each row execute function public.set_updated_at();

-- A person's usual shift over time. The latest row on or before a date
-- applies, so moving someone to another shift leaves past days alone. A
-- null shift means "back to branch hours".
create table public.shift_assignments (
  user_id uuid not null,
  organization_id uuid not null references public.organizations (id),
  effective_from date not null,
  shift_id uuid,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, effective_from),
  -- Composite keys: the person and the shift must both belong to this row's
  -- organization, whatever the calling code does.
  foreign key (organization_id, user_id)
    references public.profiles (organization_id, id) on delete cascade,
  foreign key (organization_id, shift_id)
    references public.shifts (organization_id, id)
);

create index shift_assignments_organization_id_idx on public.shift_assignments (organization_id);

-- One-off changes for a single date. A null shift is a day off.
create table public.roster_entries (
  user_id uuid not null,
  organization_id uuid not null references public.organizations (id),
  date date not null,
  shift_id uuid,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, date),
  foreign key (organization_id, user_id)
    references public.profiles (organization_id, id) on delete cascade,
  foreign key (organization_id, shift_id)
    references public.shifts (organization_id, id)
);

create index roster_entries_org_date_idx on public.roster_entries (organization_id, date);

-- The hours in force when the person punched in, so editing a shift or a
-- branch later doesn't change past late marks. Null on older rows, on a
-- rostered day off, and for people with no hours at all.
alter table public.attendance
  add column scheduled_start time,
  add column scheduled_end time,
  add constraint attendance_schedule_complete
    check ((scheduled_start is null) = (scheduled_end is null));

alter table public.shifts enable row level security;
alter table public.shift_assignments enable row level security;
alter table public.roster_entries enable row level security;

revoke all on public.shifts, public.shift_assignments, public.roster_entries from anon, authenticated;
grant select on public.shifts, public.shift_assignments, public.roster_entries to authenticated;
grant all on public.shifts, public.shift_assignments, public.roster_entries to service_role;

create policy "shifts_select_org"
on public.shifts for select to authenticated
using (organization_id = (select public.current_org_id()));

create policy "shift_assignments_select_own"
on public.shift_assignments for select to authenticated
using (user_id = (select auth.uid()));

create policy "shift_assignments_admin_select_all"
on public.shift_assignments for select to authenticated
using ((select public.is_admin()) and organization_id = (select public.current_org_id()));

create policy "roster_entries_select_own"
on public.roster_entries for select to authenticated
using (user_id = (select auth.uid()));

create policy "roster_entries_admin_select_all"
on public.roster_entries for select to authenticated
using ((select public.is_admin()) and organization_id = (select public.current_org_id()));
