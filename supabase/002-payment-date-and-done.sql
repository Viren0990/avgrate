-- Run once in Supabase → SQL Editor (single-page ledger update).
-- payment_date: when the customer paid / we paid the distributor (optional)
-- done: customer order → delivered; distributor order → gold received
alter table public.orders add column if not exists payment_date date;
alter table public.orders add column if not exists done boolean not null default false;

create index if not exists orders_flow_idx
  on public.orders (order_date, order_time, created_at);
