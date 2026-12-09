-- Grant table privileges on public.folders for Supabase API roles
grant all on table public.folders to postgres, service_role;
grant select, insert, update, delete on table public.folders to authenticated;
