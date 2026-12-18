-- Gold Bullion Average Tracker — run this once in Supabase → SQL Editor.
--
-- TIMEZONE: order_date / order_time are plain `date` and `time` (no timezone).
-- They store exactly what staff entered (IST wall-clock) and are never
-- converted by Postgres, Supabase, the server, or the browser.
-- created_at / updated_at are timestamptz and only used as an audit trail.

create table if not exists public.orders (
  id            uuid primary key default gen_random_uuid(),
  side          text not null check (side in ('customer', 'distributor')),
  order_date    date not null,
  order_time    time(0) not null,
  grams         numeric(12, 3) not null check (grams > 0),
  rate_per_10g  numeric(12, 2) not null check (rate_per_10g > 0),
  payment_date  date,
  party         text,
  notes         text,
  done          boolean not null default false, -- customer: delivered · distributor: received
  created_by    uuid default auth.uid() references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists orders_flow_idx
  on public.orders (order_date, order_time, created_at);

-- keep updated_at fresh on edits
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists orders_set_updated_at on public.orders;
create trigger orders_set_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

-- Row Level Security: no login in this app, so the public (anon) key can read/write.
-- Keep the app URL private — anyone with it can see and change orders.
alter table public.orders enable row level security;

drop policy if exists "staff read"   on public.orders;
drop policy if exists "staff insert" on public.orders;
drop policy if exists "staff update" on public.orders;
drop policy if exists "staff delete" on public.orders;

create policy "staff read"   on public.orders for select to anon, authenticated using (true);
create policy "staff insert" on public.orders for insert to anon, authenticated with check (true);
create policy "staff update" on public.orders for update to anon, authenticated using (true) with check (true);
create policy "staff delete" on public.orders for delete to anon, authenticated using (true);

-- Live updates across all staff devices
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders'
  ) then
    alter publication supabase_realtime add table public.orders;
  end if;
end $$;
