-- Add permission codes used by the current admin pages and seed the standard
-- data-entry role for a new project.
insert into public.admin_permissions (code, description) values
  ('settings.manage', 'Manage administrative settings.'),
  ('data_entry.view', 'Open the data-entry workspace.'),
  ('data_entry.write', 'Enter donation and expense records.')
on conflict (code) do nothing;

insert into public.admin_roles (code, name, description)
values ('data_entry', 'Data Entry', 'Enter donation and expense records.')
on conflict (code) do nothing;

insert into public.admin_role_permissions (role_code, permission_code) values
  ('data_entry', 'dashboard.view'),
  ('data_entry', 'donations.view'),
  ('data_entry', 'donations.write'),
  ('data_entry', 'expenses.view'),
  ('data_entry', 'expenses.write'),
  ('data_entry', 'data_entry.view'),
  ('data_entry', 'data_entry.write')
on conflict (role_code, permission_code) do nothing;
