-- The fixed owner identity is always a super admin, including for permissions
-- created after this migration. Supabase's auth schema remains managed by Supabase.

create index if not exists idx_admin_user_roles_role
  on public.admin_user_roles(role_code);

create index if not exists idx_admin_audit_logs_actor
  on public.admin_audit_logs(actor_id);

create index if not exists idx_admin_audit_logs_target
  on public.admin_audit_logs(target_user_id);

-- Keep the role editor in sync when new permissions are added later.
create or replace function public.grant_new_permission_to_super_admin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.admin_role_permissions (role_code, permission_code)
  select 'super_admin', new.code
  where exists (select 1 from public.admin_roles where code = 'super_admin')
  on conflict (role_code, permission_code) do nothing;
  return new;
end;
$$;

drop trigger if exists admin_permissions_grant_super_admin on public.admin_permissions;
create trigger admin_permissions_grant_super_admin
  after insert on public.admin_permissions
  for each row execute function public.grant_new_permission_to_super_admin();

insert into public.admin_role_permissions (role_code, permission_code)
select 'super_admin', code
from public.admin_permissions
where exists (select 1 from public.admin_roles where code = 'super_admin')
on conflict (role_code, permission_code) do nothing;

-- Link an already-created account for the designated mobile number to the
-- protected role. The password remains managed and hashed by Supabase Auth.
insert into public.admin_user_roles (user_id, role_code)
select u.id, 'super_admin'
from auth.users u
where lower(u.email) = '9909520532@mobile.sankalpdham.local'
  and exists (select 1 from public.admin_roles where code = 'super_admin')
on conflict (user_id, role_code) do nothing;

-- Keep database row-level security aligned with the app's owner identity rule.
create or replace function public.has_admin_permission(permission_code text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from auth.users u
    where u.id = auth.uid()
      and lower(u.email) = '9909520532@mobile.sankalpdham.local'
  ) or exists (
    select 1
    from public.admin_user_roles ur
    join public.admin_role_permissions rp on rp.role_code = ur.role_code
    where ur.user_id = auth.uid()
      and rp.permission_code = has_admin_permission.permission_code
  );
$$;
