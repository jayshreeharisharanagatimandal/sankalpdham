-- Folders (Seva / Fund categories) created by admins, e.g. Mandir Utara Bhavan, Janma Jayanti
create table if not exists public.folders (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.folders enable row level security;

create policy "folders_select_admin"
  on public.folders for select
  using (public.has_admin_permission('dashboard.view'));

create policy "folders_insert_admin"
  on public.folders for insert
  with check (public.has_admin_permission('folders.manage'));

create policy "folders_update_admin"
  on public.folders for update
  using (public.has_admin_permission('folders.manage'))
  with check (public.has_admin_permission('folders.manage'));

create policy "folders_delete_admin"
  on public.folders for delete
  using (public.has_admin_permission('folders.manage'));

-- Link donations and expenses to a folder
alter table public.donations
  add column if not exists folder_id uuid references public.folders(id) on delete set null;

alter table public.expenses
  add column if not exists folder_id uuid references public.folders(id) on delete set null;

create index if not exists idx_donations_folder on public.donations(folder_id);
create index if not exists idx_expenses_folder on public.expenses(folder_id);

-- Add folders.manage permission and auto-assign to super_admin
insert into public.admin_permissions (code, description) values
  ('folders.manage', 'Create, rename, and delete fund folders')
on conflict (code) do nothing;

insert into public.admin_role_permissions (role_code, permission_code)
values ('super_admin', 'folders.manage')
on conflict do nothing;
