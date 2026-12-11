create extension if not exists pgcrypto;

create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  name text not null default '',
  pass_hash text not null,
  role text not null default 'cashier',
  active boolean not null default true,
  created_at timestamptz default now()
);
create table if not exists public.staff_sessions (
  token text primary key,
  staff_id uuid references public.staff(id) on delete cascade,
  created_at timestamptz default now(),
  expires_at timestamptz default now() + interval '30 days'
);
alter table public.staff enable row level security;
alter table public.staff_sessions enable row level security;

create or replace function public.staff_login(p_email text, p_pass text)
returns json language plpgsql security definer set search_path=public as $$
declare s staff; t text;
begin
  select * into s from staff where lower(email)=lower(p_email) and active limit 1;
  if s.id is null or s.pass_hash <> crypt(p_pass, s.pass_hash) then
    return json_build_object('error','bad credentials');
  end if;
  t := encode(gen_random_bytes(24),'hex');
  insert into staff_sessions(token, staff_id) values (t, s.id);
  return json_build_object('token',t,'role',s.role,'name',s.name,'email',s.email);
end $$;

create or replace function public.staff_logout(p_token text) returns void language sql security definer as $$
  delete from staff_sessions where token=p_token;
$$;

create or replace function public.staff_whoami(p_token text) returns json language sql security definer as $$
  select json_build_object('role',s.role,'name',s.name,'email',s.email)
  from staff_sessions ss join staff s on s.id=ss.staff_id
  where ss.token=p_token and ss.expires_at>now() and s.active;
$$;

create or replace function public.staff_bootstrap(p_email text, p_pass text, p_name text default '')
returns json language plpgsql security definer set search_path=public as $$
begin
  if exists(select 1 from staff) then return json_build_object('error','already initialized'); end if;
  insert into staff(email,name,pass_hash,role) values (p_email, p_name, crypt(p_pass, gen_salt('bf')), 'owner');
  return json_build_object('ok',true);
end $$;

create or replace function public.staff_add(p_token text, p_email text, p_pass text, p_name text, p_role text)
returns json language plpgsql security definer set search_path=public as $$
begin
  if not exists(select 1 from staff_sessions ss join staff s on s.id=ss.staff_id where ss.token=p_token and ss.expires_at>now() and s.role='owner' and s.active) then
    return json_build_object('error','not allowed');
  end if;
  insert into staff(email,name,pass_hash,role) values (p_email,p_name,crypt(p_pass,gen_salt('bf')),p_role);
  return json_build_object('ok',true);
end $$;

create or replace function public.staff_list(p_token text) returns json language sql security definer as $$
  select coalesce(json_agg(json_build_object('id',id,'email',email,'name',name,'role',role,'active',active) order by created_at), '[]'::json)
  from staff where exists(select 1 from staff_sessions ss join staff s2 on s2.id=ss.staff_id where ss.token=p_token and ss.expires_at>now() and s2.role='owner' and s2.active);
$$;

create or replace function public.staff_update(p_token text, p_id uuid, p_role text default null, p_active boolean default null)
returns json language plpgsql security definer set search_path=public as $$
begin
  if not exists(select 1 from staff_sessions ss join staff s on s.id=ss.staff_id where ss.token=p_token and ss.expires_at>now() and s.role='owner' and s.active) then
    return json_build_object('error','not allowed');
  end if;
  update staff set role=coalesce(p_role,role), active=coalesce(p_active,active) where id=p_id;
  return json_build_object('ok',true);
end $$;

create or replace function public.is_staff(roles text[] default null)
returns boolean language sql stable security definer set search_path=public as $$
  select exists(
    select 1 from staff_sessions ss join staff s on s.id=ss.staff_id
    where ss.token = coalesce((current_setting('request.headers', true)::json->>'x-staff-token'), '')
      and ss.expires_at > now() and s.active
      and (roles is null or s.role = any(roles))
  );
$$;

alter table public.orders add column if not exists track_token text;
update public.orders set track_token = encode(gen_random_bytes(12),'hex') where track_token is null;
alter table public.orders add column if not exists driver text default '';

create or replace function public.track_order(t text) returns json language sql security definer as $$
  select json_build_object('id',id,'number',number,'at',at,'type',type,'items',items,'sub',sub,'disc',disc,'fee',fee,'total',total,'promo',promo,'status',status,'history',history,'driver',driver,'rating',rating)
  from orders where track_token = t;
$$;

create or replace function public.rate_order(t text, p_rating int, p_review text default '')
returns json language plpgsql security definer set search_path=public as $$
begin
  update orders set rating=p_rating, review=coalesce(p_review,'') where track_token=t;
  if not found then return json_build_object('error','not found'); end if;
  return json_build_object('ok',true);
end $$;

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
drop policy if exists state_read_public on public.app_state;
drop policy if exists state_staff_write on public.app_state;

create policy orders_insert_public on public.orders for insert to anon with check (true);
create policy orders_staff_read on public.orders for select to anon using (is_staff());
create policy orders_staff_update on public.orders for update to anon using (is_staff()) with check (is_staff());
create policy orders_staff_delete on public.orders for delete to anon using (is_staff(array['owner']));
create policy bookings_insert_public on public.bookings for insert to anon with check (true);
create policy bookings_staff_read on public.bookings for select to anon using (is_staff());
create policy bookings_staff_update on public.bookings for update to anon using (is_staff()) with check (is_staff());
create policy state_read_public on public.app_state for select to anon using (true);
create policy state_staff_write on public.app_state for all to anon using (is_staff(array['owner','cashier'])) with check (is_staff(array['owner','cashier']));

grant execute on all functions in schema public to anon, authenticated;
