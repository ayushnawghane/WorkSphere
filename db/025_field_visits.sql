-- Field visits: people an admin picks check in at a client's site with a
-- photo and their location, then check out. Visits never change attendance.
-- All writes go through the service-role Route Handlers. Photos live in the
-- private punch-photos bucket: {user_id}/visits/{file}.

alter table public.profiles
  add column field_visits_enabled boolean not null default false;

create table public.field_visits (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  user_id uuid not null,
  -- The India date of the check-in.
  visit_date date not null,
  client_name text not null check (length(trim(client_name)) between 1 and 120),
  note text check (length(note) <= 1000),
  photo_path text not null,
  check_in_at timestamptz not null default now(),
  check_in_lat double precision not null check (check_in_lat between -90 and 90),
  check_in_lng double precision not null check (check_in_lng between -180 and 180),
  check_out_at timestamptz,
  check_out_lat double precision check (check_out_lat between -90 and 90),
  check_out_lng double precision check (check_out_lng between -180 and 180),
  -- missed: closed by a later check-in, because they never checked out.
  status text not null default 'open' check (status in ('open', 'done', 'missed')),
  -- The person must belong to this row's organization, whatever the calling
  -- code does.
  foreign key (organization_id, user_id)
    references public.profiles (organization_id, id) on delete cascade,
  constraint field_visits_check_out_complete check (
    case when status = 'done'
      then check_out_at is not null and check_out_at >= check_in_at
        and check_out_lat is not null and check_out_lng is not null
      else check_out_at is null and check_out_lat is null and check_out_lng is null
    end
  )
);

-- One visit at a time, even if the button is tapped twice.
create unique index field_visits_one_open_idx on public.field_visits (user_id) where status = 'open';
create index field_visits_user_date_idx on public.field_visits (user_id, visit_date);
create index field_visits_org_date_idx on public.field_visits (organization_id, visit_date);

alter table public.field_visits enable row level security;

revoke all on public.field_visits from anon, authenticated;
grant select on public.field_visits to authenticated;
grant all on public.field_visits to service_role;

create policy "field_visits_select_own"
on public.field_visits for select to authenticated
using (user_id = (select auth.uid()));

create policy "field_visits_admin_select_all"
on public.field_visits for select to authenticated
using ((select public.is_admin()) and organization_id = (select public.current_org_id()));
