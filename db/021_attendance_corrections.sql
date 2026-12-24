-- Attendance corrections: an employee asks for a day's punch times to be
-- fixed, and their manager or an admin decides. All writes go through the
-- service-role Route Handlers; employees and admins get read access only.

alter table public.attendance add column is_corrected boolean not null default false;

create table public.attendance_corrections (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id),
  user_id uuid not null references public.profiles (id) on delete cascade,
  attendance_date date not null,
  requested_in timestamptz not null,
  -- Null only for today, when the employee will still punch out themselves.
  requested_out timestamptz,
  reason text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  -- What the attendance row said just before approval replaced it.
  previous_in timestamptz,
  previous_out timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requested_out is null or requested_out > requested_in)
);

create unique index attendance_corrections_one_pending_idx
  on public.attendance_corrections (user_id, attendance_date)
  where status = 'pending';
create index attendance_corrections_user_date_idx
  on public.attendance_corrections (user_id, attendance_date);
create index attendance_corrections_org_status_idx
  on public.attendance_corrections (organization_id, status);

create trigger attendance_corrections_set_updated_at
before update on public.attendance_corrections
for each row execute function public.set_updated_at();

alter table public.attendance_corrections enable row level security;

revoke all on public.attendance_corrections from anon, authenticated;
grant select on public.attendance_corrections to authenticated;
grant all on public.attendance_corrections to service_role;

create policy "attendance_corrections_select_own"
on public.attendance_corrections for select to authenticated
using (user_id = (select auth.uid()));

create policy "attendance_corrections_admin_select_all"
on public.attendance_corrections for select to authenticated
using ((select public.is_admin()) and organization_id = (select public.current_org_id()));

-- Approves a pending correction and updates the attendance row in one
-- transaction. Returns no row if it was already decided or cancelled. The
-- caller has already checked that p_reviewer may review this employee.
create or replace function public.approve_attendance_correction(
  p_correction_id uuid,
  p_organization_id uuid,
  p_reviewer uuid,
  p_note text
)
returns setof public.attendance_corrections
language plpgsql
set search_path = public
as $$
declare
  v_request public.attendance_corrections;
  v_day public.attendance;
  v_out timestamptz;
begin
  select * into v_request
    from public.attendance_corrections
   where id = p_correction_id
     and organization_id = p_organization_id
     and status = 'pending'
     for update;
  if not found then
    return;
  end if;

  -- Make sure there is a row to lock, so a punch arriving at the same
  -- moment waits instead of being overwritten.
  insert into public.attendance (organization_id, user_id, branch_id, attendance_date)
  select p.organization_id, p.id, p.branch_id, v_request.attendance_date
    from public.profiles p
   where p.id = v_request.user_id
  on conflict (user_id, attendance_date) do nothing;

  select * into v_day
    from public.attendance
   where user_id = v_request.user_id
     and attendance_date = v_request.attendance_date
     for update;

  v_out := coalesce(v_request.requested_out, v_day.punch_out);
  if v_out is not null and v_out <= v_request.requested_in then
    raise exception 'punch out must be after punch in' using errcode = '22023';
  end if;

  update public.attendance
     set punch_in = v_request.requested_in,
         punch_out = v_out,
         is_corrected = true,
         log_data = coalesce(log_data, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
           'ts', now(),
           'type', 'correction',
           'correction_id', v_request.id,
           'approved_by', p_reviewer,
           'previous_in', v_day.punch_in,
           'previous_out', v_day.punch_out
         ))
   where id = v_day.id;

  return query
  update public.attendance_corrections
     set status = 'approved',
         previous_in = v_day.punch_in,
         previous_out = v_day.punch_out,
         reviewed_by = p_reviewer,
         reviewed_at = now(),
         review_note = p_note
   where id = v_request.id
  returning *;
end;
$$;

revoke execute on function public.approve_attendance_correction(uuid, uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.approve_attendance_correction(uuid, uuid, uuid, text)
  to service_role;
