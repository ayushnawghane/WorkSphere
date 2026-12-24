-- Payroll report: when each person started and left, and the overtime limit.

-- People already here started on the day they were added, as before. India
-- dates, like every other date in the app.
alter table public.profiles
  add column start_date date,
  -- Last working day. Only set for people who have been deactivated.
  add column end_date date;

update public.profiles set start_date = (created_at at time zone 'Asia/Kolkata')::date;

alter table public.profiles
  alter column start_date set not null,
  alter column start_date set default ((now() at time zone 'Asia/Kolkata')::date),
  add constraint profiles_end_after_start check (end_date is null or end_date >= start_date),
  add constraint profiles_end_only_inactive check (end_date is null or not is_active);

-- Extra minutes on a day count as overtime once they reach this.
alter table public.organizations
  add column overtime_min_minutes smallint not null default 30
    check (overtime_min_minutes between 0 and 240);
