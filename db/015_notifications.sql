create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_id_idx on public.notifications(user_id, read_at);
create index notifications_organization_id_idx on public.notifications(organization_id);

alter table public.notifications enable row level security;

grant select, update on public.notifications to authenticated;

-- All inserts happen via service-role Route Handlers (same philosophy as
-- attendance/leave_requests) — these policies only need to let someone
-- read/mark-read their own notifications.
create policy "notifications_select_own"
on public.notifications for select to authenticated
using (user_id = auth.uid());

create policy "notifications_update_own"
on public.notifications for update to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());
