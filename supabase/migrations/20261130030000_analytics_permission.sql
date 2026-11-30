-- Add analytics.view permission and assign to super_admin
insert into public.admin_permissions (code, description) values
  ('analytics.view', 'View income and expense analytics board')
on conflict (code) do nothing;

insert into public.admin_role_permissions (role_code, permission_code)
values ('super_admin', 'analytics.view')
on conflict do nothing;
