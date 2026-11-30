-- Add data_entry role, data_entry permissions, audit logs, and DB permission helper

insert into public.admin_roles (code, name, description)
values
  ('data_entry', 'Data Entry', 'Access to data entry workflows only.')
on conflict (code) do update
set name = excluded.name, description = excluded.description;

insert into public.admin_permissions (code, description)
values
  ('data_entry.view', 'View the data entry workspace.'),
  ('data_entry.write', 'Create and update data entry records.')
on conflict (code) do update
set description = excluded.description;

-- Super admin gets all permissions including new ones
insert into public.admin_role_permissions (role_code, permission_code)
select 'super_admin', code
from public.admin_permissions
on conflict do nothing;

-- Data entry role gets dashboard.view + data_entry permissions
insert into public.admin_role_permissions (role_code, permission_code)
values
  ('data_entry', 'dashboard.view'),
  ('data_entry', 'data_entry.view'),
  ('data_entry', 'data_entry.write')
on conflict do nothing;

-- Helper function for RLS policies to verify permissions at the database layer
create or replace function public.has_admin_permission(required_permission text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_user_roles ur
    join public.admin_role_permissions rp
      on rp.role_code = ur.role_code
    where ur.user_id = auth.uid()
      and rp.permission_code = required_permission
  );
$$;

grant execute on function public.has_admin_permission(text) to authenticated;

-- Audit log table for RBAC and administrative actions
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  target_user_id uuid references auth.users(id) on delete set null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.admin_audit_logs enable row level security;

drop policy if exists "Admins with audit.read can view audit logs" on public.admin_audit_logs;
create policy "Admins with audit.read can view audit logs"
  on public.admin_audit_logs for select
  to authenticated
  using (public.has_admin_permission('audit.read'));

grant select on public.admin_audit_logs to authenticated;
grant all on public.admin_roles to service_role;
grant all on public.admin_permissions to service_role;
grant all on public.admin_role_permissions to service_role;
grant all on public.admin_user_roles to service_role;
grant all on public.admin_audit_logs to service_role;
