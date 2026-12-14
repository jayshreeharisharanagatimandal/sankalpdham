-- Authorize the owner account by its confirmed phone identity. Email remains
-- an optional contact field in app metadata and is not an auth identifier.
insert into public.admin_user_roles (user_id, role_code)
select u.id, 'super_admin'
from auth.users u
where u.phone = '+919909520532'
  and exists (select 1 from public.admin_roles where code = 'super_admin')
on conflict (user_id, role_code) do nothing;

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
      and u.phone = '+919909520532'
  ) or exists (
    select 1
    from public.admin_user_roles ur
    join public.admin_role_permissions rp on rp.role_code = ur.role_code
    where ur.user_id = auth.uid()
      and rp.permission_code = has_admin_permission.permission_code
  );
$$;
