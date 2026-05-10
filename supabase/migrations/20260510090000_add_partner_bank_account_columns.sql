alter table public.partners
add column if not exists bank_name text,
add column if not exists bank_account_number text,
add column if not exists bank_account_holder text;
