create extension if not exists "pgcrypto";

create type public.app_role as enum ('patient', 'partner_admin', 'driver', 'operator', 'admin');
create type public.service_type as enum ('darurat', 'terjadwal', 'jenazah');
create type public.order_status as enum (
  'pending_confirmation',
  'confirmed',
  'assigned',
  'en_route',
  'arrived',
  'completed',
  'cancelled'
);
create type public.verification_status as enum ('pending', 'approved', 'rejected');

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text unique,
  role public.app_role not null default 'patient',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.partners (
  id text primary key,
  owner_user_id uuid references public.profiles(id) on delete set null,
  name text not null,
  legal_name text,
  slug text unique,
  city text not null default 'Depok',
  operational_radius_km numeric(6,2) not null default 15,
  is_active boolean not null default false,
  verification_status public.verification_status not null default 'pending',
  stnk_url text,
  sio_url text,
  fleet_photo_url text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.ambulance_units (
  id text primary key,
  partner_id text not null references public.partners(id) on delete cascade,
  unit_code text not null,
  service_type public.service_type not null,
  support_level text not null,
  card_color text not null default 'mint',
  badge_label text,
  plate_number text,
  base_area text not null,
  is_active boolean not null default true,
  is_available boolean not null default true,
  current_lat numeric(10,7),
  current_lng numeric(10,7),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (partner_id, unit_code)
);

create table public.partner_price_rules (
  id uuid primary key default gen_random_uuid(),
  partner_id text not null references public.partners(id) on delete cascade,
  service_type public.service_type not null,
  min_amount integer not null,
  max_amount integer not null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (partner_id, service_type)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  patient_user_id uuid references public.profiles(id) on delete set null,
  partner_id text references public.partners(id) on delete set null,
  selected_unit_id text references public.ambulance_units(id) on delete set null,
  service_type public.service_type not null,
  status public.order_status not null default 'pending_confirmation',
  customer_name text not null,
  customer_phone text not null,
  pickup_address text not null,
  destination_address text not null,
  pickup_lat numeric(10,7),
  pickup_lng numeric(10,7),
  destination_lat numeric(10,7),
  destination_lng numeric(10,7),
  notes text,
  estimated_price_min integer,
  estimated_price_max integer,
  final_price integer,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  status public.order_status not null,
  note text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now())
);

create table public.driver_assignments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  driver_user_id uuid references public.profiles(id) on delete set null,
  unit_id text references public.ambulance_units(id) on delete set null,
  assigned_at timestamptz not null default timezone('utc', now())
);

create index idx_orders_status on public.orders(status);
create index idx_orders_partner_id on public.orders(partner_id);
create index idx_orders_service_type on public.orders(service_type);
create index idx_units_partner_id on public.ambulance_units(partner_id);
create index idx_units_service_type on public.ambulance_units(service_type);

create trigger set_profiles_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger set_partners_updated_at
before update on public.partners
for each row execute function public.set_updated_at();

create trigger set_ambulance_units_updated_at
before update on public.ambulance_units
for each row execute function public.set_updated_at();

create trigger set_partner_price_rules_updated_at
before update on public.partner_price_rules
for each row execute function public.set_updated_at();

create trigger set_orders_updated_at
before update on public.orders
for each row execute function public.set_updated_at();

create or replace view public.ambulance_catalog as
select
  u.id as unit_id,
  u.partner_id,
  p.name as partner_name,
  u.service_type,
  u.support_level,
  u.card_color,
  coalesce(u.badge_label, 'Siap jalan') as badge_label,
  u.base_area as coverage_area,
  u.is_available,
  case
    when u.service_type = 'darurat' then 8
    when u.service_type = 'terjadwal' then 20
    else 15
  end as eta_minutes,
  case
    when u.partner_id = 'partner-yssm' then 1.2
    else 2.8
  end as distance_km,
  pr.min_amount as price_min_amount,
  pr.max_amount as price_max_amount
from public.ambulance_units u
join public.partners p on p.id = u.partner_id
left join public.partner_price_rules pr
  on pr.partner_id = u.partner_id
 and pr.service_type = u.service_type;

create or replace view public.partner_dashboard_stats as
select
  p.id as partner_id,
  'Order bulan ini'::text as label,
  count(o.id)::text as value
from public.partners p
left join public.orders o
  on o.partner_id = p.id
 and date_trunc('month', o.created_at) = date_trunc('month', now())
group by p.id

union all

select
  p.id as partner_id,
  'Pendapatan bersih'::text as label,
  coalesce('Rp ' || round(coalesce(sum(o.final_price), 0) / 1000000.0, 1)::text || 'jt', 'Rp 0jt') as value
from public.partners p
left join public.orders o
  on o.partner_id = p.id
 and o.status = 'completed'
group by p.id

union all

select
  p.id as partner_id,
  'Armada aktif'::text as label,
  count(u.id)::text as value
from public.partners p
left join public.ambulance_units u
  on u.partner_id = p.id
 and u.is_active = true
group by p.id

union all

select
  p.id as partner_id,
  'Rating rata-rata'::text as label,
  '4,8'::text as value
from public.partners p;

create or replace view public.partner_recent_orders as
select
  o.partner_id,
  o.customer_name as patient_name,
  to_char(o.created_at at time zone 'Asia/Jakarta', 'DD Mon YYYY HH24:MI') || ' · ' || initcap(o.service_type::text) as meta,
  case
    when o.status = 'completed' then 'Selesai'
    when o.status = 'cancelled' then 'Dibatalkan'
    else 'Berjalan'
  end as status_label
from public.orders o
where o.partner_id is not null
order by o.created_at desc;

alter table public.profiles enable row level security;
alter table public.partners enable row level security;
alter table public.ambulance_units enable row level security;
alter table public.partner_price_rules enable row level security;
alter table public.orders enable row level security;
alter table public.order_status_history enable row level security;
alter table public.driver_assignments enable row level security;

create policy "public can read active catalog"
on public.partners
for select
using (is_active = true);

create policy "public can read active units"
on public.ambulance_units
for select
using (is_active = true);

create policy "public can read price rules"
on public.partner_price_rules
for select
using (true);

create policy "users read own profile"
on public.profiles
for select
using (auth.uid() = id);

create policy "users update own profile"
on public.profiles
for update
using (auth.uid() = id);

create policy "patients create own orders"
on public.orders
for insert
with check (
  auth.uid() = patient_user_id
  or patient_user_id is null
);

create policy "patients read own orders"
on public.orders
for select
using (auth.uid() = patient_user_id);

create policy "partner admins read partner orders"
on public.orders
for select
using (
  exists (
    select 1
    from public.partners p
    where p.id = orders.partner_id
      and p.owner_user_id = auth.uid()
  )
);
