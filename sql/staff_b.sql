create or replace function public.staff_ready() returns boolean language sql security definer as $$
  select exists(select 1 from staff);
$$;

drop policy if exists avino_orders on public.orders;
drop policy if exists avino_bookings on public.bookings;
drop policy if exists avino_state on public.app_state;
drop policy if exists orders_insert_public on public.orders;
drop policy if exists orders_staff_read on public.orders;
drop policy if exists orders_staff_update on public.orders;
drop policy if exists orders_staff_delete on public.orders;
drop policy if exists bookings_insert_public on public.bookings;
drop policy if exists bookings_staff_read on public.bookings;
drop policy if exists bookings_staff_update on public.bookings;
drop policy if exists bookings_staff_delete on public.bookings;
drop policy if exists state_read_public on public.app_state;
drop policy if exists state_staff_write on public.app_state;

create policy orders_insert_public on public.orders for insert to anon with check (true);
create policy orders_staff_read on public.orders for select to anon using (is_staff());
create policy orders_staff_update on public.orders for update to anon using (is_staff()) with check (is_staff());
create policy orders_staff_delete on public.orders for delete to anon using (is_staff(array['owner']));
create policy bookings_insert_public on public.bookings for insert to anon with check (true);
create policy bookings_staff_read on public.bookings for select to anon using (is_staff());
create policy bookings_staff_update on public.bookings for update to anon using (is_staff()) with check (is_staff());
create policy bookings_staff_delete on public.bookings for delete to anon using (is_staff(array['owner']));
create policy state_read_public on public.app_state for select to anon using (true);
create policy state_staff_write on public.app_state for all to anon using (is_staff(array['owner','cashier'])) with check (is_staff(array['owner','cashier']));

grant execute on all functions in schema public to anon, authenticated;
