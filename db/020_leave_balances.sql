-- Leave balances: a leave year per organization, carry-forward limits,
-- manual adjustments, and a paid/unpaid split frozen on each request when it
-- is approved. The balance itself is never stored: lib/leave-balance.ts
-- works it out from the rows below.

-- 1 = January to December, 4 = April to March.
alter table public.organizations
  add column leave_year_start_month smallint not null default 1
  check (leave_year_start_month in (1, 4));

-- Most unused days that move into the next leave year. 0 = none.
alter table public.leave_types
  add column carry_forward_max numeric(5,1) not null default 0
  check (carry_forward_max >= 0);

-- { "2026-12-30": { "paid": 0.5, "unpaid": 0.5 }, ... }, holding only the
-- days that count (weekly offs and holidays are left out). Written by the
-- server at approval. Null on anything approved before this migration,
-- which is treated as fully paid.
alter table public.leave_requests add column day_breakdown jsonb;

-- First day of the leave year containing a date.
create or replace function public.leave_year_start(p_date date, p_start_month smallint)
returns date
language sql
immutable
set search_path = public
as $$
  select make_date(
    extract(year from p_date)::int
      - case when extract(month from p_date) < p_start_month then 1 else 0 end,
    p_start_month,
    1
  );
$$;

-- Quota and carry-forward limit over time, so raising a quota this year
-- doesn't rewrite last year's leftover days.
create table public.leave_type_policies (
  leave_type_id uuid not null references public.leave_types (id) on delete cascade,
  organization_id uuid not null references public.organizations (id),
  effective_from date not null,
  annual_quota int,
  carry_forward_max numeric(5,1) not null default 0,
  primary key (leave_type_id, effective_from)
);

create index leave_type_policies_organization_id_idx on public.leave_type_policies (organization_id);

insert into public.leave_type_policies
  (leave_type_id, organization_id, effective_from, annual_quota, carry_forward_max)
select id, organization_id, date '2000-01-01', annual_quota, carry_forward_max
from public.leave_types;

-- Security definer because an admin's own session may update leave_types
-- under RLS but has no write access to the policy table.
create or replace function public.record_leave_type_policy()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_from date;
begin
  if tg_op = 'INSERT' then
    v_from := date '2000-01-01';
  else
    select public.leave_year_start((now() at time zone 'Asia/Kolkata')::date, o.leave_year_start_month)
      into v_from
      from public.organizations o
     where o.id = new.organization_id;
  end if;

  insert into public.leave_type_policies
    (leave_type_id, organization_id, effective_from, annual_quota, carry_forward_max)
  values (new.id, new.organization_id, v_from, new.annual_quota, new.carry_forward_max)
  on conflict (leave_type_id, effective_from) do update
    set annual_quota = excluded.annual_quota,
        carry_forward_max = excluded.carry_forward_max;

  return new;
end;
$$;

create trigger leave_types_policy_insert
after insert on public.leave_types
for each row execute function public.record_leave_type_policy();

create trigger leave_types_policy_update
after update on public.leave_types
for each row
when (
  old.annual_quota is distinct from new.annual_quota
  or old.carry_forward_max is distinct from new.carry_forward_max
)
execute function public.record_leave_type_policy();

-- Moving to a different leave year starts a new "current year", so today's
-- quotas need an entry on its first day.
create or replace function public.record_leave_year_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.leave_type_policies
    (leave_type_id, organization_id, effective_from, annual_quota, carry_forward_max)
  select lt.id, lt.organization_id,
         public.leave_year_start((now() at time zone 'Asia/Kolkata')::date, new.leave_year_start_month),
         lt.annual_quota, lt.carry_forward_max
    from public.leave_types lt
   where lt.organization_id = new.id
  on conflict (leave_type_id, effective_from) do update
    set annual_quota = excluded.annual_quota,
        carry_forward_max = excluded.carry_forward_max;

  return new;
end;
$$;

create trigger organizations_leave_year_change
after update on public.organizations
for each row
when (old.leave_year_start_month is distinct from new.leave_year_start_month)
execute function public.record_leave_year_change();

-- Days an admin adds or takes away by hand (opening balance, mid-year
-- joiner). Dated rather than tied to a leave year, so an entry still lands
-- in the right year if the organization changes its leave year.
create table public.leave_adjustments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  user_id uuid not null references public.profiles (id) on delete cascade,
  leave_type_id uuid not null references public.leave_types (id),
  effective_date date not null,
  days numeric(5,1) not null check (days <> 0 and days * 2 = trunc(days * 2)),
  note text not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index leave_adjustments_user_id_idx on public.leave_adjustments (user_id, leave_type_id);
create index leave_adjustments_organization_id_idx on public.leave_adjustments (organization_id);

alter table public.leave_type_policies enable row level security;
alter table public.leave_adjustments enable row level security;

revoke all on public.leave_type_policies, public.leave_adjustments from anon, authenticated;
grant select on public.leave_type_policies, public.leave_adjustments to authenticated;
grant all on public.leave_type_policies, public.leave_adjustments to service_role;

create policy "leave_type_policies_select_org"
on public.leave_type_policies for select to authenticated
using (organization_id = (select public.current_org_id()));

create policy "leave_adjustments_select_own"
on public.leave_adjustments for select to authenticated
using (user_id = (select auth.uid()));

create policy "leave_adjustments_admin_select_all"
on public.leave_adjustments for select to authenticated
using ((select public.is_admin()) and organization_id = (select public.current_org_id()));

revoke execute on function public.record_leave_type_policy() from public, anon, authenticated;
revoke execute on function public.record_leave_year_change() from public, anon, authenticated;
