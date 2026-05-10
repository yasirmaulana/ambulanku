alter table public.orders
add column if not exists payment_proof_url text,
add column if not exists payment_submitted_at timestamptz;
