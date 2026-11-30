-- ─── DONATIONS TABLE ─────────────────────────────────────────────────────────
create table if not exists public.donations (
  id          uuid primary key default gen_random_uuid(),
  donor_name  text not null,
  amount      numeric(12, 2) not null check (amount > 0),
  mode        text not null default 'offline' check (mode in ('offline', 'online', 'upi', 'cheque', 'bank_transfer')),
  receipt_no  text,
  notes       text,
  donated_at  date not null default current_date,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists donations_created_at_idx on public.donations (created_at desc);
create index if not exists donations_donor_name_idx  on public.donations (donor_name);

-- ─── EXPENSES TABLE ───────────────────────────────────────────────────────────
create table if not exists public.expenses (
  id          uuid primary key default gen_random_uuid(),
  description text not null,
  amount      numeric(12, 2) not null check (amount > 0),
  proof_path  text,                      -- Supabase Storage path
  proof_url   text,                      -- public URL for display
  expense_at  date not null default current_date,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists expenses_created_at_idx on public.expenses (created_at desc);

-- ─── RLS ─────────────────────────────────────────────────────────────────────
alter table public.donations enable row level security;
alter table public.expenses  enable row level security;

-- Only authenticated users with the right permissions can read/write.
-- We use the has_admin_permission() helper defined in the RBAC migration.
drop policy if exists "donations: read" on public.donations;
create policy "donations: read"
  on public.donations for select
  to authenticated
  using (public.has_admin_permission('donations.view'));

drop policy if exists "donations: write" on public.donations;
create policy "donations: write"
  on public.donations for insert
  to authenticated
  with check (public.has_admin_permission('donations.write'));

drop policy if exists "donations: update" on public.donations;
create policy "donations: update"
  on public.donations for update
  to authenticated
  using (public.has_admin_permission('donations.write'));

drop policy if exists "donations: delete" on public.donations;
create policy "donations: delete"
  on public.donations for delete
  to authenticated
  using (public.has_admin_permission('donations.write'));

drop policy if exists "expenses: read" on public.expenses;
create policy "expenses: read"
  on public.expenses for select
  to authenticated
  using (public.has_admin_permission('expenses.view'));

drop policy if exists "expenses: write" on public.expenses;
create policy "expenses: write"
  on public.expenses for insert
  to authenticated
  with check (public.has_admin_permission('expenses.write'));

drop policy if exists "expenses: update" on public.expenses;
create policy "expenses: update"
  on public.expenses for update
  to authenticated
  using (public.has_admin_permission('expenses.write'));

drop policy if exists "expenses: delete" on public.expenses;
create policy "expenses: delete"
  on public.expenses for delete
  to authenticated
  using (public.has_admin_permission('expenses.write'));

-- Service role has full access
grant all on public.donations to service_role;
grant all on public.expenses  to service_role;

-- ─── NEW PERMISSIONS ──────────────────────────────────────────────────────────
insert into public.admin_permissions (code, description) values
  ('donations.view',  'View the donations list and totals.'),
  ('donations.write', 'Add, edit and delete donation records.'),
  ('expenses.view',   'View the expenses list and totals.'),
  ('expenses.write',  'Add, edit and delete expense records.')
on conflict (code) do update set description = excluded.description;

-- Grant all to super_admin
insert into public.admin_role_permissions (role_code, permission_code)
select 'super_admin', code
from public.admin_permissions
where code in ('donations.view','donations.write','expenses.view','expenses.write')
on conflict do nothing;

-- ─── STORAGE BUCKET FOR EXPENSE PROOFS ───────────────────────────────────────
insert into storage.buckets (id, name, public)
values ('expense-proofs', 'expense-proofs', false)
on conflict (id) do nothing;

drop policy if exists "expense proofs: upload" on storage.objects;
create policy "expense proofs: upload"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'expense-proofs'
    and public.has_admin_permission('expenses.write')
  );

drop policy if exists "expense proofs: read" on storage.objects;
create policy "expense proofs: read"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'expense-proofs'
    and public.has_admin_permission('expenses.view')
  );
