-- Avino: saved customers, coupons + loyalty points, inventory
-- Run in the Supabase SQL editor (or via the Management API). Safe to re-run.
-- All rules below are enforced in the database, not in the browser.

/* ============================================================
   1) customers — one row per phone: saved details + loyalty
   ============================================================ */
create table if not exists public.customers (
  phone         text primary key,
  name          text not null default '',
  area          text not null default '',
  address       text not null default '',
  points        int not null default 0,          -- current balance
  points_earned int not null default 0,
  points_used   int not null default 0,
  orders_count  int not null default 0,
  spend         numeric not null default 0,
  first_at      timestamptz not null default now(),
  last_at       timestamptz not null default now()
);
alter table public.customers enable row level security;

-- backfill from any orders already in the database
insert into public.customers(phone, name, area, address, orders_count, spend, first_at, last_at)
select phone,
       (array_agg(name    order by at desc))[1],
       (array_agg(area    order by at desc))[1],
       (array_agg(address order by at desc))[1],
       count(*), coalesce(sum(total), 0), min(at), max(at)
from (
  select coalesce(customer->>'phone','')   as phone,
         coalesce(customer->>'name','')    as name,
         coalesce(customer->>'area','')    as area,
         coalesce(customer->>'address','') as address,
         coalesce(total, 0) as total, at
  from public.orders
  where coalesce(customer->>'phone','') <> ''
) t
group by phone
on conflict (phone) do nothing;

/* ============================================================
   2) coupons — owner-managed discount codes
   ============================================================ */
create table if not exists public.coupons (
  code       text primary key,                    -- stored upper-case
  kind       text not null default 'percent' check (kind in ('percent','fixed','delivery')),
  value      numeric not null default 0,
  min_order  numeric not null default 0,
  max_uses   int,                                 -- null = unlimited
  used       int not null default 0,
  expires_at date,                                -- null = never expires
  active     boolean not null default true,
  note       text not null default '',
  created_at timestamptz not null default now()
);
alter table public.coupons enable row level security;

create table if not exists public.coupon_uses (
  order_id text primary key,                      -- one redemption per order
  code     text,
  phone    text not null default '',
  amount   numeric not null default 0,
  at       timestamptz not null default now()
);
alter table public.coupon_uses enable row level security;

-- seed from the promo codes that used to live in app_state
insert into public.coupons(code, kind, value, min_order, note, active)
select upper(p->>'code'),
       case when p->>'type' in ('percent','fixed','delivery') then p->>'type' else 'percent' end,
       coalesce((p->>'value')::numeric, 0),
       coalesce((p->>'min')::numeric, 0),
       coalesce(p->>'desc',''),
       true
from public.app_state s, jsonb_array_elements(coalesce(s.data->'promos','[]'::jsonb)) p
where s.id = 1 and coalesce(p->>'code','') <> ''
on conflict (code) do nothing;

/* ============================================================
   3) inventory — stock per menu item (item ids come from the menu)
   ============================================================ */
create table if not exists public.inventory (
  item_id    text primary key,
  qty        int,                                 -- null = count not tracked
  sold_out   boolean not null default false,
  low_at     int not null default 3,              -- "باقي كام" warning threshold
  updated_at timestamptz not null default now()
);
alter table public.inventory enable row level security;
drop policy if exists inventory_public_read on public.inventory;
create policy inventory_public_read on public.inventory for select to anon, authenticated using (true);
grant select on public.inventory to anon, authenticated;

/* ============================================================
   4) loyalty rules (single row, read by clients, edited by the owner)
   ============================================================ */
create table if not exists public.avino_config (
  id   int primary key default 1,
  data jsonb not null default '{}'::jsonb
);
insert into public.avino_config(id, data)
values (1, '{"earn_per":10,"point_value":0.2,"min_redeem":100,"max_pct":50}'::jsonb)
on conflict (id) do nothing;
alter table public.avino_config enable row level security;

/* ============================================================
   5) orders: extra columns used by coupons + loyalty
   ============================================================ */
alter table public.orders add column if not exists points_used    int not null default 0;
alter table public.orders add column if not exists points_disc    numeric not null default 0;
alter table public.orders add column if not exists points_awarded boolean not null default false;
alter table public.orders add column if not exists coupon_code    text not null default '';

/* ============================================================
   6) customer-facing RPCs
   ============================================================ */

-- what the menu shows on the offers page
create or replace function public.coupons_public()
returns json language sql security definer set search_path = public stable as $$
  select coalesce(json_agg(json_build_object(
      'code', code, 'kind', kind, 'value', value, 'min_order', min_order, 'note', note,
      'expires_at', case when expires_at is null then null else to_char(expires_at,'YYYY-MM-DD') end,
      'left', case when max_uses is null then null else greatest(max_uses - used, 0) end
    ) order by created_at desc), '[]'::json)
  from coupons
  where active
    and (expires_at is null or expires_at >= current_date)
    and (max_uses is null or used < max_uses);
$$;

-- validate a code against a cart subtotal and return the discount
create or replace function public.coupon_check(p_code text, p_sub numeric)
returns json language plpgsql security definer set search_path = public as $$
declare c coupons; d numeric := 0;
begin
  select * into c from coupons where upper(code) = upper(trim(coalesce(p_code,'')));
  if c.code is null then return json_build_object('ok', false, 'error', 'كود غير صحيح'); end if;
  if not c.active then return json_build_object('ok', false, 'error', 'الكود مش شغال دلوقتي'); end if;
  if c.expires_at is not null and c.expires_at < current_date then return json_build_object('ok', false, 'error', 'الكود انتهت صلاحيته'); end if;
  if c.max_uses is not null and c.used >= c.max_uses then return json_build_object('ok', false, 'error', 'الكود خلص عدد مراته'); end if;
  if coalesce(p_sub,0) < c.min_order then
    return json_build_object('ok', false, 'error', 'الكود للطلبات من ' || trim(to_char(c.min_order,'FM999999')) || ' ج.م');
  end if;
  if c.kind = 'percent' then d := round(coalesce(p_sub,0) * c.value / 100);
  elsif c.kind = 'fixed' then d := least(c.value, coalesce(p_sub,0));
  else d := 0;
  end if;
  return json_build_object('ok', true, 'code', c.code, 'kind', c.kind, 'value', c.value,
                           'disc', d, 'note', c.note, 'free_delivery', c.kind = 'delivery');
end $$;

-- loyalty rules for the client
create or replace function public.loyalty_rules()
returns json language sql security definer set search_path = public stable as $$
  select coalesce((select data from avino_config where id = 1), '{}'::jsonb);
$$;

-- the customer's own saved details + points.
-- p_token must be the tracking token of an order placed with that phone: that is the credential.
create or replace function public.customer_me(p_phone text, p_token text)
returns json language plpgsql security definer set search_path = public as $$
declare c customers;
begin
  if coalesce(p_token,'') = '' or coalesce(p_phone,'') = '' then return json_build_object('ok', false); end if;
  if not exists (select 1 from orders o
                 where o.track_token = p_token
                   and coalesce(o.customer->>'phone','') = p_phone) then
    return json_build_object('ok', false);
  end if;
  select * into c from customers where phone = p_phone;
  if c.phone is null then return json_build_object('ok', false); end if;
  return json_build_object('ok', true, 'phone', c.phone, 'name', c.name, 'area', c.area, 'address', c.address,
    'points', c.points, 'orders_count', c.orders_count, 'spend', c.spend, 'last_at', c.last_at);
end $$;

/* ============================================================
   7) order bookkeeping — runs before every insert
      * re-prices the order from the coupon row (a client cannot fake the discount)
      * validates + deducts loyalty points
      * refuses items that are sold out
      * decrements stock
      * creates / updates the customer record
   ============================================================ */
create or replace function public.avino_order_created()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  c coupons;
  cfg jsonb;
  v_phone text;
  it jsonb;
  line_qty int;
  sub numeric := coalesce(new.sub, 0);
  disc numeric := 0;
  fee numeric := coalesce(new.fee, 0);
  pv numeric;
  pts int;
  max_pts int;
  have int;
begin
  /* رقم الطلب: من عداد واحد على السيرفر، مش من المتصفح */
  update avino_counters set value = value + 1 where id = 1 returning value into new.number;

  v_phone := coalesce(new.customer->>'phone','');
  cfg := coalesce((select data from avino_config where id = 1), '{}'::jsonb);

  /* --- coupon: authoritative price --- */
  if coalesce(new.promo,'') <> '' then
    select * into c from coupons where upper(code) = upper(new.promo);
    if c.code is null then raise exception 'COUPON_INVALID'; end if;
    if not c.active then raise exception 'COUPON_INACTIVE'; end if;
    if c.expires_at is not null and c.expires_at < current_date then raise exception 'COUPON_EXPIRED'; end if;
    if c.max_uses is not null and c.used >= c.max_uses then raise exception 'COUPON_USED_UP'; end if;
    if sub < c.min_order then raise exception 'COUPON_MIN'; end if;
    if c.kind = 'percent' then disc := round(sub * c.value / 100);
    elsif c.kind = 'fixed' then disc := least(c.value, sub);
    else disc := 0; fee := 0;
    end if;
    update coupons set used = used + 1 where code = c.code;
    insert into coupon_uses(order_id, code, phone, amount)
      values (new.id, c.code, v_phone, disc)
      on conflict (order_id) do nothing;
  end if;

  /* --- loyalty redemption --- */
  pv  := coalesce((cfg->>'point_value')::numeric, 0.2);
  pts := greatest(coalesce(new.points_used, 0), 0);
  if pts > 0 then
    select points into have from customers cu where cu.phone = v_phone;
    if have is null then
      pts := 0;
    else
      pts := least(pts, have);
      max_pts := floor(greatest(sub - disc, 0) * coalesce((cfg->>'max_pct')::numeric, 50) / 100 / greatest(pv, 0.01));
      pts := least(pts, greatest(max_pts, 0));
      if pts < coalesce((cfg->>'min_redeem')::int, 100) then pts := 0; end if;
    end if;
  end if;

  new.points_used := pts;
  new.points_disc := round(pts * pv);
  new.disc := disc;
  new.fee := fee;
  new.total := greatest(sub - disc - new.points_disc, 0) + fee;
  new.coupon_code := coalesce(c.code, '');

  if pts > 0 then
    update customers cu
       set points = greatest(cu.points - pts, 0), points_used = cu.points_used + pts, last_at = now()
     where cu.phone = v_phone;
  end if;

  /* --- stock: refuse sold-out lines, then decrement --- */
  for it in select * from jsonb_array_elements(coalesce(new.items, '[]'::jsonb)) loop
    line_qty := greatest(coalesce((it->>'qty')::int, 1), 1);
    if exists (select 1 from inventory i
               where i.item_id = it->>'id'
                 and (i.sold_out or (i.qty is not null and i.qty <= 0))) then
      raise exception 'SOLD_OUT:%', it->>'id';
    end if;
  end loop;
  for it in select * from jsonb_array_elements(coalesce(new.items, '[]'::jsonb)) loop
    line_qty := greatest(coalesce((it->>'qty')::int, 1), 1);
    update inventory i
       set qty = greatest(i.qty - line_qty, 0),
           sold_out = case when i.qty - line_qty <= 0 then true else i.sold_out end,
           updated_at = now()
     where i.item_id = it->>'id' and i.qty is not null;
  end loop;

  /* --- customer record --- */
  if v_phone <> '' then
    insert into customers(phone, name, area, address, orders_count, spend, last_at)
    values (v_phone, coalesce(new.customer->>'name',''), coalesce(new.customer->>'area',''),
            coalesce(new.customer->>'address',''), 1, new.total, coalesce(new.at, now()))
    on conflict (phone) do update set
      name         = case when excluded.name    <> '' then excluded.name    else customers.name    end,
      area         = case when excluded.area    <> '' then excluded.area    else customers.area    end,
      address      = case when excluded.address <> '' then excluded.address else customers.address end,
      orders_count = customers.orders_count + 1,
      spend        = customers.spend + excluded.spend,
      last_at      = excluded.last_at;
  end if;

  return new;
end $$;

drop trigger if exists avino_order_created_trg on public.orders;
create trigger avino_order_created_trg before insert on public.orders
for each row execute function public.avino_order_created();

/* ============================================================
   8) loyalty accrual — points are granted when the order is delivered
   ============================================================ */
create or replace function public.avino_order_points()
returns trigger language plpgsql security definer set search_path = public as $$
declare cfg jsonb; earn numeric; p int; v_phone text;
begin
  v_phone := coalesce(new.customer->>'phone','');
  cfg  := coalesce((select data from avino_config where id = 1), '{}'::jsonb);
  earn := greatest(coalesce((cfg->>'earn_per')::numeric, 10), 1);

  if new.status = 'done' and not coalesce(old.points_awarded, false) then
    p := floor(coalesce(new.total, 0) / earn);
    if p > 0 and v_phone <> '' then
      update customers cu set points = cu.points + p, points_earned = cu.points_earned + p, last_at = now()
       where cu.phone = v_phone;
    end if;
    new.points_awarded := true;
  end if;

  /* a cancelled order gives back what it took */
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    perform avino_release_coupon(new.id);
    if coalesce(new.points_used, 0) > 0 and v_phone <> '' then
      update customers cu set points = cu.points + new.points_used,
                              points_used = greatest(cu.points_used - new.points_used, 0)
       where cu.phone = v_phone;
      new.points_used := 0;
      new.points_disc := 0;
      new.total := greatest(new.sub - new.disc, 0) + new.fee;
    end if;
    if coalesce(old.points_awarded, false) and v_phone <> '' then
      p := floor(coalesce(new.total, 0) / earn);
      if p > 0 then
        update customers cu set points = greatest(cu.points - p, 0),
                                points_earned = greatest(cu.points_earned - p, 0)
         where cu.phone = v_phone;
      end if;
      new.points_awarded := false;
    end if;
  end if;

  return new;
end $$;

drop trigger if exists avino_order_points_trg on public.orders;
create trigger avino_order_points_trg before update of status on public.orders
for each row execute function public.avino_order_points();

/* ============================================================
   8b) order numbers + releasing coupons and loyalty when an order goes away
   ============================================================ */
create table if not exists public.avino_counters (
  id int primary key,
  value int not null default 1000
);
insert into public.avino_counters(id, value)
select 1, greatest(coalesce((select max(number) from public.orders), 1000), 1000)
on conflict (id) do nothing;
update public.avino_counters
   set value = greatest(value, coalesce((select max(number) from public.orders), 1000))
 where id = 1;
alter table public.avino_counters enable row level security;

/* give a coupon redemption back to its code */
create or replace function public.avino_release_coupon(p_order_id text)
returns void language plpgsql security definer set search_path = public as $$
declare c text;
begin
  delete from coupon_uses where order_id = p_order_id returning code into c;
  if c is not null then
    update coupons set used = greatest(used - 1, 0) where code = c;
  end if;
end $$;

/* deleting an order undoes what it added: coupon usage, customer counters, points */
create or replace function public.avino_order_deleted()
returns trigger language plpgsql security definer set search_path = public as $$
declare cfg jsonb; earn numeric; p int; v_phone text;
begin
  perform avino_release_coupon(old.id);
  v_phone := coalesce(old.customer->>'phone','');
  if v_phone <> '' then
    cfg  := coalesce((select data from avino_config where id = 1), '{}'::jsonb);
    earn := greatest(coalesce((cfg->>'earn_per')::numeric, 10), 1);
    p := case when coalesce(old.points_awarded, false) then floor(coalesce(old.total,0) / earn) else 0 end;
    update customers cu
       set orders_count = greatest(cu.orders_count - 1, 0),
           spend = greatest(cu.spend - coalesce(old.total,0), 0),
           points = greatest(cu.points - p + coalesce(old.points_used,0), 0),
           points_used = greatest(cu.points_used - coalesce(old.points_used,0), 0),
           points_earned = greatest(cu.points_earned - p, 0)
     where cu.phone = v_phone;
  end if;
  return old;
end $$;

drop trigger if exists avino_order_deleted_trg on public.orders;
create trigger avino_order_deleted_trg after delete on public.orders
for each row execute function public.avino_order_deleted();

/* order tracking for the customer's device (also returns the server's own numbers) */
create or replace function public.track_order(t text)
returns json language sql security definer set search_path = public as $$
  select json_build_object('id',id,'number',number,'at',at,'type',type,'items',items,'sub',sub,'disc',disc,
    'fee',fee,'total',total,'promo',promo,'coupon_code',coupon_code,'points_used',points_used,
    'points_disc',points_disc,'status',status,'history',history,'driver',driver,'rating',rating)
  from orders where track_token = t;
$$;

/* ============================================================
   9) staff RPCs (owner / manager), verified by staff session token
   ============================================================ */
create or replace function public.coupons_admin(p_token text)
returns json language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from staff_sessions ss join staff s on s.id = ss.staff_id
                 where ss.token = p_token and ss.expires_at > now() and s.active
                   and s.role in ('owner','manager')) then
    return json_build_object('error','not allowed');
  end if;
  return coalesce((
    select json_agg(json_build_object(
      'code', code, 'kind', kind, 'value', value, 'min_order', min_order,
      'max_uses', max_uses, 'used', used, 'note', note, 'active', active,
      'expires_at', case when expires_at is null then null else to_char(expires_at,'YYYY-MM-DD') end,
      'revenue', (select coalesce(sum(amount),0) from coupon_uses cu where cu.code = coupons.code)
    ) order by created_at desc)
    from coupons), '[]'::json);
end $$;

create or replace function public.coupon_save(
  p_token text, p_code text, p_kind text, p_value numeric, p_min numeric,
  p_max_uses int, p_expires text, p_note text, p_active boolean)
returns json language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not exists (select 1 from staff_sessions ss join staff s on s.id = ss.staff_id
                 where ss.token = p_token and ss.expires_at > now() and s.active
                   and s.role in ('owner','manager')) then
    return json_build_object('error','not allowed');
  end if;
  c := upper(trim(coalesce(p_code,'')));
  if c = '' then return json_build_object('error','اكتب كود'); end if;
  if coalesce(p_value, 0) <= 0 and coalesce(p_kind,'') <> 'delivery' then
    return json_build_object('error','قيمة الخصم لازم تكون أكبر من صفر');
  end if;
  insert into coupons(code, kind, value, min_order, max_uses, expires_at, note, active)
  values (c, coalesce(p_kind,'percent'), coalesce(p_value,0), coalesce(p_min,0), p_max_uses,
          case when coalesce(p_expires,'') = '' then null else p_expires::date end,
          coalesce(p_note,''), coalesce(p_active, true))
  on conflict (code) do update set
    kind = excluded.kind, value = excluded.value, min_order = excluded.min_order,
    max_uses = excluded.max_uses, expires_at = excluded.expires_at,
    note = excluded.note, active = excluded.active;
  return json_build_object('ok', true, 'code', c);
end $$;

create or replace function public.coupon_toggle(p_token text, p_code text, p_active boolean)
returns json language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from staff_sessions ss join staff s on s.id = ss.staff_id
                 where ss.token = p_token and ss.expires_at > now() and s.active
                   and s.role in ('owner','manager')) then
    return json_build_object('error','not allowed');
  end if;
  update coupons set active = coalesce(p_active, true) where code = upper(trim(p_code));
  return json_build_object('ok', true);
end $$;

create or replace function public.coupon_delete(p_token text, p_code text)
returns json language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from staff_sessions ss join staff s on s.id = ss.staff_id
                 where ss.token = p_token and ss.expires_at > now() and s.active and s.role = 'owner') then
    return json_build_object('error','not allowed');
  end if;
  delete from coupons where code = upper(trim(p_code));
  return json_build_object('ok', true);
end $$;

create or replace function public.inventory_admin(p_token text)
returns json language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from staff_sessions ss join staff s on s.id = ss.staff_id
                 where ss.token = p_token and ss.expires_at > now() and s.active
                   and s.role in ('owner','manager','kitchen')) then
    return json_build_object('error','not allowed');
  end if;
  return coalesce((
    select json_agg(json_build_object('item_id', item_id, 'qty', qty, 'sold_out', sold_out,
                                      'low_at', low_at, 'updated_at', updated_at) order by item_id)
    from inventory), '[]'::json);
end $$;

create or replace function public.inventory_set(p_token text, p_item text, p_qty int, p_sold_out boolean)
returns json language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from staff_sessions ss join staff s on s.id = ss.staff_id
                 where ss.token = p_token and ss.expires_at > now() and s.active
                   and s.role in ('owner','manager','kitchen')) then
    return json_build_object('error','not allowed');
  end if;
  if coalesce(p_item,'') = '' then return json_build_object('error','no item'); end if;
  insert into inventory(item_id, qty, sold_out, updated_at)
  values (p_item, p_qty, coalesce(p_sold_out, false), now())
  on conflict (item_id) do update set
    qty = p_qty, sold_out = coalesce(p_sold_out, false), updated_at = now();
  return json_build_object('ok', true, 'item_id', p_item, 'qty', p_qty, 'sold_out', coalesce(p_sold_out,false));
end $$;

create or replace function public.customers_admin(p_token text)
returns json language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from staff_sessions ss join staff s on s.id = ss.staff_id
                 where ss.token = p_token and ss.expires_at > now() and s.active
                   and s.role in ('owner','manager','cashier')) then
    return json_build_object('error','not allowed');
  end if;
  return coalesce((
    select json_agg(json_build_object(
      'phone', phone, 'name', name, 'area', area, 'address', address,
      'points', points, 'orders_count', orders_count, 'spend', spend,
      'last_at', last_at, 'first_at', first_at) order by spend desc)
    from customers), '[]'::json);
end $$;

create or replace function public.loyalty_rules_save(p_token text, p_json jsonb)
returns json language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from staff_sessions ss join staff s on s.id = ss.staff_id
                 where ss.token = p_token and ss.expires_at > now() and s.active and s.role = 'owner') then
    return json_build_object('error','not allowed');
  end if;
  update avino_config
     set data = data || jsonb_build_object(
       'earn_per',    greatest(coalesce((p_json->>'earn_per')::numeric, 10), 1),
       'point_value', greatest(coalesce((p_json->>'point_value')::numeric, 0.2), 0.01),
       'min_redeem',  greatest(coalesce((p_json->>'min_redeem')::int, 100), 1),
       'max_pct',     least(greatest(coalesce((p_json->>'max_pct')::numeric, 50), 1), 100))
   where id = 1;
  return json_build_object('ok', true);
end $$;

/* ============================================================
   10) grants for the public (publishable) key
   ============================================================ */
grant execute on function public.coupons_public() to anon, authenticated;
grant execute on function public.coupon_check(text, numeric) to anon, authenticated;
grant execute on function public.loyalty_rules() to anon, authenticated;
grant execute on function public.customer_me(text, text) to anon, authenticated;
grant execute on function public.coupons_admin(text) to anon, authenticated;
grant execute on function public.coupon_save(text, text, text, numeric, numeric, int, text, text, boolean) to anon, authenticated;
grant execute on function public.coupon_toggle(text, text, boolean) to anon, authenticated;
grant execute on function public.coupon_delete(text, text) to anon, authenticated;
grant execute on function public.inventory_admin(text) to anon, authenticated;
grant execute on function public.inventory_set(text, text, int, boolean) to anon, authenticated;
grant execute on function public.customers_admin(text) to anon, authenticated;
grant execute on function public.loyalty_rules_save(text, jsonb) to anon, authenticated;
grant execute on function public.track_order(text) to anon, authenticated;

/* ============================================================
   11) sanity output
   ============================================================ */
select
  (select count(*) from information_schema.tables
     where table_schema='public' and table_name in ('customers','coupons','coupon_uses','inventory','avino_config')) as tables,
  (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
     where n.nspname='public' and p.proname in
       ('coupons_public','coupon_check','loyalty_rules','customer_me','coupons_admin','coupon_save',
        'coupon_toggle','coupon_delete','inventory_admin','inventory_set','customers_admin',
        'loyalty_rules_save','avino_order_created','avino_order_points')) as funcs,
  (select count(*) from pg_trigger where tgname in ('avino_order_created_trg','avino_order_points_trg','avino_order_deleted_trg')) as triggers,
  (select count(*) from coupons) as coupons,
  (select value from avino_counters where id = 1) as order_counter;
