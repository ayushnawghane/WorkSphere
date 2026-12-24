-- Reporting lines. Being someone's manager_id is what makes a person a
-- manager: there is no separate role. Managers approve leave and attendance
-- corrections for their direct reports through app/api/team/**, which uses
-- the service-role client and filters by manager_id on every query. RLS is
-- deliberately not widened here, so a manager's own session still can't
-- read a teammate's rows directly.

alter table public.profiles
  add constraint profiles_org_id_key unique (organization_id, id);

alter table public.profiles add column manager_id uuid;

-- The composite key means a manager can only ever come from the same
-- organization, whatever the calling code does.
alter table public.profiles
  add constraint profiles_manager_fkey
  foreign key (organization_id, manager_id)
  references public.profiles (organization_id, id)
  on delete set null (manager_id);

alter table public.profiles
  add constraint profiles_manager_not_self check (manager_id is null or manager_id <> id);

create index profiles_manager_id_idx on public.profiles (manager_id) where manager_id is not null;
