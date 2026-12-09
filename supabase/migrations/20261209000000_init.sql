-- Clean, minimal schema for Sankalpdham Admin Panel
-- Only tables and columns actively used by the application.

-- ─── 1. RBAC TABLES ──────────────────────────────────────────────────────────

create table public.admin_roles (
  code text primary key,
  name text not null,
  description text not null default ''
);

create table public.admin_permissions (
  code text primary key,
  description text not null default ''
);

create table public.admin_role_permissions (
  role_code text not null references public.admin_roles(code) on delete cascade,
  permission_code text not null references public.admin_permissions(code) on delete cascade,
  primary key (role_code, permission_code)
);

create table public.admin_user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role_code text not null references public.admin_roles(code) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, role_code)
);

create table public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  target_user_id uuid references auth.users(id) on delete set null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index idx_admin_audit_logs_created on public.admin_audit_logs(created_at desc);

-- Helper for RLS policies
create or replace function public.has_admin_permission(permission_code text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_user_roles ur
    join public.admin_role_permissions rp on rp.role_code = ur.role_code
    where ur.user_id = auth.uid()
      and rp.permission_code = has_admin_permission.permission_code
  );
$$;

-- ─── 2. FOLDERS, DONATIONS & EXPENSES ────────────────────────────────────────

create table public.folders (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  name_en text,
  name_gu text,
  name_hi text,
  description text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.donations (
  id uuid primary key default gen_random_uuid(),
  folder_id uuid references public.folders(id) on delete set null,
  donor_name text not null,
  amount numeric(12, 2) not null check (amount > 0),
  mode text not null default 'offline',
  receipt_no text,
  notes text,
  donated_at date not null default current_date,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index idx_donations_folder on public.donations(folder_id);
create index idx_donations_date on public.donations(donated_at desc, created_at desc);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  folder_id uuid references public.folders(id) on delete set null,
  description text not null,
  amount numeric(12, 2) not null check (amount > 0),
  mode text not null default 'offline',
  proof_path text,
  proof_url text,
  expense_at date not null default current_date,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index idx_expenses_folder on public.expenses(folder_id);
create index idx_expenses_date on public.expenses(expense_at desc, created_at desc);

-- ─── 3. ROW LEVEL SECURITY & GRANTS ──────────────────────────────────────────

alter table public.admin_roles enable row level security;
alter table public.admin_permissions enable row level security;
alter table public.admin_role_permissions enable row level security;
alter table public.admin_user_roles enable row level security;
alter table public.admin_audit_logs enable row level security;
alter table public.folders enable row level security;
alter table public.donations enable row level security;
alter table public.expenses enable row level security;

create policy "Authenticated users can read admin roles"
  on public.admin_roles for select to authenticated using (true);

create policy "Authenticated users can read admin permissions"
  on public.admin_permissions for select to authenticated using (true);

create policy "Authenticated users can read admin role permissions"
  on public.admin_role_permissions for select to authenticated using (true);

create policy "Users can read their own admin roles"
  on public.admin_user_roles for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Admins can read audit logs"
  on public.admin_audit_logs for select to authenticated
  using (public.has_admin_permission('audit.read'));

create policy "folders_select_admin"
  on public.folders for select to authenticated
  using (public.has_admin_permission('dashboard.view'));

create policy "folders_insert_admin"
  on public.folders for insert to authenticated
  with check (public.has_admin_permission('folders.manage'));

create policy "folders_update_admin"
  on public.folders for update to authenticated
  using (public.has_admin_permission('folders.manage'))
  with check (public.has_admin_permission('folders.manage'));

create policy "folders_delete_admin"
  on public.folders for delete to authenticated
  using (public.has_admin_permission('folders.manage'));

create policy "donations_select_admin"
  on public.donations for select to authenticated
  using (public.has_admin_permission('donations.view'));

create policy "donations_insert_admin"
  on public.donations for insert to authenticated
  with check (public.has_admin_permission('donations.write'));

create policy "donations_update_admin"
  on public.donations for update to authenticated
  using (public.has_admin_permission('donations.write'))
  with check (public.has_admin_permission('donations.write'));

create policy "donations_delete_admin"
  on public.donations for delete to authenticated
  using (public.has_admin_permission('donations.write'));

create policy "expenses_select_admin"
  on public.expenses for select to authenticated
  using (public.has_admin_permission('expenses.view'));

create policy "expenses_insert_admin"
  on public.expenses for insert to authenticated
  with check (public.has_admin_permission('expenses.write'));

create policy "expenses_update_admin"
  on public.expenses for update to authenticated
  using (public.has_admin_permission('expenses.write'))
  with check (public.has_admin_permission('expenses.write'));

create policy "expenses_delete_admin"
  on public.expenses for delete to authenticated
  using (public.has_admin_permission('expenses.write'));

grant all on all tables in schema public to postgres, service_role;
grant select on public.admin_roles, public.admin_permissions, public.admin_role_permissions, public.admin_user_roles, public.admin_audit_logs to authenticated;
grant select, insert, update, delete on public.folders, public.donations, public.expenses to authenticated;

-- ─── 4. SEED DEFAULT ROLES & PERMISSIONS ─────────────────────────────────────

insert into public.admin_roles (code, name, description) values
  ('super_admin', 'Super Admin', 'Full access to all admin capabilities.'),
  ('admin', 'Admin', 'Manage folders, donations, expenses, and view reports.');

insert into public.admin_permissions (code, description) values
  ('dashboard.view', 'Open the admin app (Home screen).'),
  ('folders.manage', 'Create, rename, and delete fund folders.'),
  ('donations.view', 'View donations.'),
  ('donations.write', 'Add, edit, and delete donations.'),
  ('expenses.view', 'View expenses.'),
  ('expenses.write', 'Add, edit, and delete expenses.'),
  ('analytics.view', 'View income and expense reports.'),
  ('users.read', 'View the user directory.'),
  ('users.manage', 'Create, update, and deactivate users.'),
  ('roles.manage', 'Manage admin roles and permissions.'),
  ('audit.read', 'View administrative activity logs.');

insert into public.admin_role_permissions (role_code, permission_code)
select 'super_admin', code from public.admin_permissions;

insert into public.admin_role_permissions (role_code, permission_code) values
  ('admin', 'dashboard.view'),
  ('admin', 'folders.manage'),
  ('admin', 'donations.view'),
  ('admin', 'donations.write'),
  ('admin', 'expenses.view'),
  ('admin', 'expenses.write'),
  ('admin', 'analytics.view'),
  ('admin', 'users.read');
