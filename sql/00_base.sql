-- أفينو: الجداول الأساسية اللي النظام كله بيكتب فيها (الطلبات، الحجوزات، حالة الموقع).
-- شغّل الملف ده الأول في Supabase SQL Editor. آمن لإعادة التشغيل.
-- قواعد الأمان (RLS policies) بتتضاف في sql/staff_b.sql بعد ما دالة is_staff() تتعمل.

create table if not exists public.orders (
  id text not null,
  number integer,
  at timestamptz default now(),
  type text,
  items jsonb default '[]'::jsonb,
  sub numeric default 0,
  disc numeric default 0,
  fee numeric default 0,
  total numeric default 0,
  promo text default ''::text,
  customer jsonb default '{}'::jsonb,
  pay text default 'cash'::text,
  status text default 'new'::text,
  history jsonb default '[]'::jsonb,
  rating integer default 0,
  review text default ''::text,
  track_token text,
  driver text default ''::text,
  primary key (id)
);

create table if not exists public.bookings (
  id text not null,
  at timestamptz default now(),
  date text,
  time text,
  guests integer default 2,
  name text,
  phone text,
  notes text default ''::text,
  status text default 'pending'::text,
  primary key (id)
);

create table if not exists public.app_state (
  id integer not null,
  data jsonb not null,
  updated_at timestamptz default now(),
  primary key (id)
);

alter table public.orders enable row level security;
alter table public.bookings enable row level security;
alter table public.app_state enable row level security;

-- صلاحيات الوصول العامة (RLS هي اللي بتحدد مين يشوف إيه)
grant select, insert, update, delete on public.orders to anon, authenticated;
grant select, insert, update, delete on public.bookings to anon, authenticated;
grant select, insert, update, delete on public.app_state to anon, authenticated;
