-- Makes every "everyone"/"any admin" policy also mean "...in my own org".
-- "select own"/"insert own" policies keyed to auth.uid() don't need the
-- org check added to `using` (a row keyed to the caller can only ever be
-- their own), but leave_requests_insert_own's `with check` gets the org
-- check added so a client can't forge a different org's id on insert.

-- branches
drop policy "branches_select_authenticated" on public.branches;
create policy "branches_select_authenticated"
on public.branches for select to authenticated
using (organization_id = current_org_id());

drop policy "branches_admin_write" on public.branches;
create policy "branches_admin_write"
on public.branches for all to authenticated
using (is_admin() and organization_id = current_org_id())
with check (is_admin() and organization_id = current_org_id());

-- profiles
drop policy "profiles_admin_select_all" on public.profiles;
create policy "profiles_admin_select_all"
on public.profiles for select to authenticated
using (is_admin() and organization_id = current_org_id());

-- attendance
drop policy "attendance_admin_select_all" on public.attendance;
create policy "attendance_admin_select_all"
on public.attendance for select to authenticated
using (is_admin() and organization_id = current_org_id());

-- holidays
drop policy "holidays_select_authenticated" on public.holidays;
create policy "holidays_select_authenticated"
on public.holidays for select to authenticated
using (organization_id = current_org_id());

drop policy "holidays_admin_write" on public.holidays;
create policy "holidays_admin_write"
on public.holidays for all to authenticated
using (is_admin() and organization_id = current_org_id())
with check (is_admin() and organization_id = current_org_id());

-- leave_types
drop policy "leave_types_select_authenticated" on public.leave_types;
create policy "leave_types_select_authenticated"
on public.leave_types for select to authenticated
using (organization_id = current_org_id());

drop policy "leave_types_admin_write" on public.leave_types;
create policy "leave_types_admin_write"
on public.leave_types for all to authenticated
using (is_admin() and organization_id = current_org_id())
with check (is_admin() and organization_id = current_org_id());

-- leave_requests
drop policy "leave_requests_insert_own" on public.leave_requests;
create policy "leave_requests_insert_own"
on public.leave_requests for insert to authenticated
with check (user_id = auth.uid() and status = 'pending' and organization_id = current_org_id());

drop policy "leave_requests_admin_select_all" on public.leave_requests;
create policy "leave_requests_admin_select_all"
on public.leave_requests for select to authenticated
using (is_admin() and organization_id = current_org_id());

drop policy "leave_requests_admin_update_all" on public.leave_requests;
create policy "leave_requests_admin_update_all"
on public.leave_requests for update to authenticated
using (is_admin() and organization_id = current_org_id())
with check (is_admin() and organization_id = current_org_id());
