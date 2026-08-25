create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Platform operator accounts (the SaaS owner) — deliberately separate from
-- `profiles`/`role`, which is per-organization membership. A platform
-- admin doesn't belong to any single org.
create table public.platform_admins (
  id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.platform_admins where id = auth.uid())
$$;

grant select on public.organizations to authenticated;
grant execute on function public.is_platform_admin() to authenticated;

-- Backfill: everything that exists today belongs to one organization.
insert into public.organizations (name) values ('Sahajwani Narang & Associates');

alter table public.branches       add column organization_id uuid references public.organizations(id);
alter table public.profiles       add column organization_id uuid references public.organizations(id);
alter table public.attendance     add column organization_id uuid references public.organizations(id);
alter table public.holidays       add column organization_id uuid references public.organizations(id);
alter table public.leave_types    add column organization_id uuid references public.organizations(id);
alter table public.leave_requests add column organization_id uuid references public.organizations(id);

-- The tenant-scoping equivalent of is_admin() — every RLS policy that
-- currently means "everyone"/"any admin" needs to also mean "...in my own
-- org", and this is how policies express that without re-joining profiles
-- inline everywhere. Defined only now that profiles.organization_id
-- exists — check_function_bodies validates this SQL-language function's
-- body against the catalog at CREATE time, so it must come after the
-- column it references, not before.
create or replace function public.current_org_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select organization_id from public.profiles where id = auth.uid()
$$;

grant execute on function public.current_org_id() to authenticated;

update public.branches       set organization_id = (select id from public.organizations where name = 'Sahajwani Narang & Associates');
update public.profiles       set organization_id = (select id from public.organizations where name = 'Sahajwani Narang & Associates');
update public.attendance     set organization_id = (select id from public.organizations where name = 'Sahajwani Narang & Associates');
update public.holidays       set organization_id = (select id from public.organizations where name = 'Sahajwani Narang & Associates');
update public.leave_types    set organization_id = (select id from public.organizations where name = 'Sahajwani Narang & Associates');
update public.leave_requests set organization_id = (select id from public.organizations where name = 'Sahajwani Narang & Associates');

alter table public.branches       alter column organization_id set not null;
alter table public.profiles       alter column organization_id set not null;
alter table public.attendance     alter column organization_id set not null;
alter table public.holidays       alter column organization_id set not null;
alter table public.leave_types    alter column organization_id set not null;
alter table public.leave_requests alter column organization_id set not null;

create index branches_organization_id_idx       on public.branches(organization_id);
create index profiles_organization_id_idx       on public.profiles(organization_id);
create index attendance_organization_id_idx     on public.attendance(organization_id);
create index holidays_organization_id_idx       on public.holidays(organization_id);
create index leave_types_organization_id_idx    on public.leave_types(organization_id);
create index leave_requests_organization_id_idx on public.leave_requests(organization_id);

-- These were global-unique in a single-tenant world; two different
-- customers should both be able to use employee_code "EMP001" or a leave
-- type named "Sick Leave" without colliding with each other.
alter table public.profiles drop constraint profiles_employee_code_key;
alter table public.profiles add constraint profiles_org_employee_code_key unique (organization_id, employee_code);

alter table public.leave_types drop constraint leave_types_name_key;
alter table public.leave_types add constraint leave_types_org_name_key unique (organization_id, name);
