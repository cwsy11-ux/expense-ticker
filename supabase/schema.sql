-- Expense Ticker Supabase PostgreSQL Schema
-- 請複製全部內容並在 Supabase SQL Editor 貼上執行 (Run)

create table if not exists public.expenses (
  id text primary key,
  amount_hkd numeric(12, 2) not null,
  original_amount numeric(14, 2),
  original_currency text,
  fx_rate_to_hkd numeric(12, 6),
  category text not null,
  payment_method text not null,
  note text not null default '',
  created_at timestamptz not null default now(),
  source text not null default 'manual',
  status text not null default 'confirmed',
  linked_advance_id text
);

alter table public.expenses
  add column if not exists status text not null default 'confirmed';

create table if not exists public.advances (
  id text primary key,
  person_name text not null,
  amount_hkd numeric(12, 2) not null,
  reason text not null default '',
  date date not null default current_date,
  created_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending', 'settled')),
  settled_at timestamptz,
  settled_by text,
  linked_expense_id text
);

create table if not exists public.app_settings (
  id text primary key default 'default',
  monthly_budget_hkd numeric(12, 2) not null default 10000,
  pin_hash text,
  updated_at timestamptz not null default now()
);

alter table public.app_settings
  add column if not exists pin_hash text;

create index if not exists idx_expenses_created_at on public.expenses (created_at desc);
create index if not exists idx_advances_status on public.advances (status, created_at desc);

alter table public.expenses enable row level security;
alter table public.advances enable row level security;
alter table public.app_settings enable row level security;

-- 開放 Schema 與資料表權限給 anon / authenticated 角色
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table
  public.expenses,
  public.advances,
  public.app_settings
to anon, authenticated;

-- 允許前端 Publishable Key (anon) 讀寫個人帳目資料
drop policy if exists "Allow anon all on expenses" on public.expenses;
create policy "Allow anon all on expenses"
  on public.expenses for all to anon, authenticated
  using (true) with check (true);

drop policy if exists "Allow anon all on advances" on public.advances;
create policy "Allow anon all on advances"
  on public.advances for all to anon, authenticated
  using (true) with check (true);

drop policy if exists "Allow anon all on app_settings" on public.app_settings;
create policy "Allow anon all on app_settings"
  on public.app_settings for all to anon, authenticated
  using (true) with check (true);
