-- Run once in Supabase → SQL Editor to let the app work WITHOUT login.
-- Replaces the "logged-in staff only" rules with "anyone using the app".
drop policy if exists "staff read"   on public.orders;
drop policy if exists "staff insert" on public.orders;
drop policy if exists "staff update" on public.orders;
drop policy if exists "staff delete" on public.orders;

create policy "staff read"   on public.orders for select to anon, authenticated using (true);
create policy "staff insert" on public.orders for insert to anon, authenticated with check (true);
create policy "staff update" on public.orders for update to anon, authenticated using (true) with check (true);
create policy "staff delete" on public.orders for delete to anon, authenticated using (true);
