alter table public.orders
add column if not exists payment_status text not null default 'unpaid',
add column if not exists payment_method text default 'manual_transfer_admin',
add column if not exists paid_at timestamptz;
