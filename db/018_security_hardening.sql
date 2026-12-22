-- Security hardening migration addressing Supabase advisor errors/warnings
-- and defense-in-depth gaps found during audit:
--   1. Enable RLS on _migrations, organizations, and platform_admins.
--   2. Revoke all table privileges from anon across public schema.
--   3. Revoke direct authenticated writes on _migrations, organizations,
--      platform_admins, attendance (must go through geofence-validated
--      service-role API route), and notifications inserts/deletes.
--   4. Harden set_updated_at() search_path and require is_active in is_admin().
--   5. Revoke EXECUTE on security definer helpers from PUBLIC and anon.
--   6. Scope push_subscriptions INSERT/UPDATE with org check.

-- 1. Enable RLS on previously unprotected tables
alter table public._migrations enable row level security;
alter table public.organizations enable row level security;
alter table public.platform_admins enable row level security;

-- Authenticated users may read only their own organization (needed by
-- AppLayout and requireAdmin() to check is_active). All writes remain
-- service-role only (via /api/platform/organizations).
drop policy if exists "organizations_select_own" on public.organizations;
create policy "organizations_select_own"
on public.organizations
for select
to authenticated
using (id = (select public.current_org_id()));

-- 2. Revoke all privileges from anon on all public tables
revoke all on all tables in schema public from anon;

-- 3. Tighten authenticated table privileges to least privilege
revoke insert, update, delete, truncate, references, trigger on public._migrations from authenticated;
revoke select on public._migrations from authenticated;

revoke insert, update, delete, truncate, references, trigger on public.platform_admins from authenticated;
revoke select on public.platform_admins from authenticated;

revoke insert, update, delete, truncate, references, trigger on public.organizations from authenticated;

revoke insert, update, delete, truncate, references, trigger on public.attendance from authenticated;
drop policy if exists "attendance_insert_own" on public.attendance;
drop policy if exists "attendance_update_own" on public.attendance;

revoke insert, delete, truncate, references, trigger on public.notifications from authenticated;

-- 4. Fix mutable search_path on set_updated_at trigger function
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Require active profile in is_admin() so deactivated admins lose RLS access
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
      and is_active = true
  );
$$;

-- 5. Revoke public/anon execution on SECURITY DEFINER helper functions
revoke execute on function public.current_org_id() from public, anon;
revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.is_platform_admin() from public, anon;
grant execute on function public.current_org_id() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_platform_admin() to authenticated;

-- 6. Ensure push_subscriptions writes are scoped to the caller's organization
drop policy if exists "push_subscriptions_insert_own" on public.push_subscriptions;
create policy "push_subscriptions_insert_own"
on public.push_subscriptions
for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and organization_id = (select public.current_org_id())
);

drop policy if exists "push_subscriptions_update_own" on public.push_subscriptions;
create policy "push_subscriptions_update_own"
on public.push_subscriptions
for update
to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and organization_id = (select public.current_org_id())
);
