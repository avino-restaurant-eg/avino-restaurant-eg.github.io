-- Avino push notifications: subscriptions, send log, delivery receipts, order-status trigger
-- Run in the Supabase SQL editor. Safe to re-run.

create extension if not exists pg_net;

/* ---------- subscriptions: one row per browser/device ---------- */
create table if not exists public.push_subs (
  id uuid primary key default gen_random_uuid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  name text default '',
  phone text default '',
  tokens text[] not null default '{}',      -- order track tokens this device owns
  ua text default '',
  active boolean not null default true,
  fails int not null default 0,
  created_at timestamptz default now(),
  last_seen timestamptz default now()
);
alter table public.push_subs enable row level security;

/* ---------- what was sent ---------- */
create table if not exists public.push_log (
  id bigserial primary key,
  kind text not null,                        -- 'status' | 'promo'
  title text default '',
  body text default '',
  order_id text default '',
  status text default '',
  staff text default '',
  targeted int default 0,
  sent int default 0,
  failed int default 0,
  created_at timestamptz default now()
);
alter table public.push_log enable row level security;

/* ---------- delivery receipts written by the service worker when a push arrives ---------- */
create table if not exists public.push_receipts (
  id bigserial primary key,
  title text default '',
  body text default '',
  tag text default '',
  kind text default '',
  order_id text default '',
  sub_id text default '',
  at timestamptz default now()
);
alter table public.push_receipts enable row level security;
drop policy if exists push_receipts_insert on public.push_receipts;
create policy push_receipts_insert on public.push_receipts for insert to anon with check (true);

/* ---------- private settings read by security-definer functions only ---------- */
create table if not exists public.avino_secrets (key text primary key, value text not null);
alter table public.avino_secrets enable row level security;

/* ---------- customer RPCs ---------- */
create or replace function public.push_subscribe(
  p_endpoint text, p_p256dh text, p_auth text, p_token text default null,
  p_name text default '', p_phone text default '', p_ua text default '')
returns json language plpgsql security definer set search_path = public as $$
begin
  if coalesce(p_endpoint,'') = '' or coalesce(p_p256dh,'') = '' or coalesce(p_auth,'') = '' then
    return json_build_object('error', 'missing subscription fields');
  end if;
  insert into push_subs(endpoint, p256dh, auth, tokens, name, phone, ua, active, last_seen)
  values (p_endpoint, p_p256dh, p_auth,
          case when coalesce(p_token,'') = '' then '{}'::text[] else array[p_token] end,
          coalesce(p_name,''), coalesce(p_phone,''), left(coalesce(p_ua,''), 300), true, now())
  on conflict (endpoint) do update set
    p256dh = excluded.p256dh,
    auth = excluded.auth,
    tokens = (select coalesce(array_agg(distinct x), '{}'::text[]) from unnest(push_subs.tokens || excluded.tokens) x where x is not null and x <> ''),
    name = case when excluded.name <> '' then excluded.name else push_subs.name end,
    phone = case when excluded.phone <> '' then excluded.phone else push_subs.phone end,
    ua = excluded.ua, active = true, fails = 0, last_seen = now();
  return json_build_object('ok', true);
end $$;

create or replace function public.push_bind_token(p_endpoint text, p_token text)
returns json language plpgsql security definer set search_path = public as $$
begin
  if coalesce(p_endpoint,'') = '' or coalesce(p_token,'') = '' then return json_build_object('ok', false); end if;
  update push_subs set tokens = (select coalesce(array_agg(distinct x), '{}'::text[]) from unnest(tokens || array[p_token]) x where x is not null and x <> ''),
    last_seen = now(), active = true
  where endpoint = p_endpoint;
  return json_build_object('ok', true);
end $$;

create or replace function public.push_unsubscribe(p_endpoint text)
returns json language plpgsql security definer set search_path = public as $$
begin
  update push_subs set active = false where endpoint = p_endpoint;
  return json_build_object('ok', true);
end $$;

/* ---------- admin: counts, log, receipts ---------- */
create or replace function public.push_stats(p_token text)
returns json language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from staff_sessions ss join staff s on s.id = ss.staff_id
                 where ss.token = p_token and ss.expires_at > now() and s.active and s.role in ('owner','manager')) then
    return json_build_object('error', 'not allowed');
  end if;
  return json_build_object(
    'subs', (select count(*) from push_subs where active),
    'sent7', (select count(*) from push_log where created_at > now() - interval '7 days'),
    'log', (select coalesce(json_agg(json_build_object('kind',kind,'title',title,'body',body,'targeted',targeted,'sent',sent,'failed',failed,'at',created_at) order by created_at desc), '[]'::json)
            from (select * from push_log order by created_at desc limit 20) x),
    'receipts', (select coalesce(json_agg(json_build_object('title',title,'body',body,'at',at) order by at desc), '[]'::json)
                 from (select * from push_receipts order by at desc limit 10) y)
  );
end $$;

grant execute on function public.push_subscribe(text,text,text,text,text,text,text) to anon, authenticated;
grant execute on function public.push_bind_token(text,text) to anon, authenticated;
grant execute on function public.push_unsubscribe(text) to anon, authenticated;
grant execute on function public.push_stats(text) to anon, authenticated;

/* ---------- status change -> edge function (fires once per real status change) ---------- */
create or replace function public.avino_notify_order_status() returns trigger
language plpgsql security definer set search_path = public, net as $$
declare u text; s text;
begin
  if new.status is not distinct from old.status then return new; end if;
  if new.status not in ('accepted','preparing','delivering','done','cancelled') then return new; end if;
  select value into u from public.avino_secrets where key = 'fn_url';
  select value into s from public.avino_secrets where key = 'hook';
  if u is null then return new; end if;
  perform net.http_post(
    url := u,
    headers := jsonb_build_object('Content-Type','application/json','x-avino-hook', coalesce(s,'')),
    body := jsonb_build_object('kind','status','order_id',new.id,'status',new.status)
  );
  return new;
end $$;

drop trigger if exists avino_order_status_push on public.orders;
create trigger avino_order_status_push
after update of status on public.orders
for each row execute function public.avino_notify_order_status();
