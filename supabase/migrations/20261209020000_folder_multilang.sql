-- Add English, Gujarati, and Hindi name columns to folders
alter table public.folders
  add column if not exists name_en text,
  add column if not exists name_gu text,
  add column if not exists name_hi text;

-- Backfill existing folders so all 3 columns have a fallback value
update public.folders
set
  name_en = coalesce(name_en, name),
  name_gu = coalesce(name_gu, name),
  name_hi = coalesce(name_hi, name);
