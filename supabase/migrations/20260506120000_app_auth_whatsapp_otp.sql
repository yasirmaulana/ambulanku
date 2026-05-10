create table public.app_users (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique,
  email text unique,
  full_name text not null,
  role public.app_role not null default 'patient',
  is_active boolean not null default true,
  last_login_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.auth_otps (
  id uuid primary key default gen_random_uuid(),
  phone text not null,
  purpose text not null default 'login',
  otp_hash text not null,
  expires_at timestamptz not null,
  verified_at timestamptz,
  attempt_count integer not null default 0,
  resend_count integer not null default 0,
  created_at timestamptz not null default timezone('utc', now())
);

create index idx_auth_otps_phone_created_at
on public.auth_otps (phone, created_at desc);

create index idx_auth_otps_phone_verified_at
on public.auth_otps (phone, verified_at);

alter table public.profiles
  drop constraint if exists profiles_id_fkey;

create trigger set_app_users_updated_at
before update on public.app_users
for each row execute function public.set_updated_at();
