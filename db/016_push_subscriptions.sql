-- One row per device/browser a user has enabled push notifications on
-- (a person can have several — phone + laptop, etc.).
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create index push_subscriptions_user_id_idx on public.push_subscriptions(user_id);

alter table public.push_subscriptions enable row level security;

-- Unlike notifications, subscribing/unsubscribing happens directly from
-- the browser (the PushSubscription object is only ever known client-side),
-- so authenticated users need insert/update/delete on their own rows, not
-- just select. Update is needed because re-subscribing on the same
-- endpoint is an upsert (on conflict do update), which requires an update
-- policy even though the app never issues a bare UPDATE itself.
grant select, insert, update, delete on public.push_subscriptions to authenticated;

create policy "push_subscriptions_select_own"
on public.push_subscriptions for select to authenticated
using (user_id = auth.uid());

create policy "push_subscriptions_insert_own"
on public.push_subscriptions for insert to authenticated
with check (user_id = auth.uid());

create policy "push_subscriptions_update_own"
on public.push_subscriptions for update to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

create policy "push_subscriptions_delete_own"
on public.push_subscriptions for delete to authenticated
using (user_id = auth.uid());
