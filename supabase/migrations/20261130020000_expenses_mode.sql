-- Add payment mode (offline/online/upi/cheque/bank_transfer) to expenses
alter table public.expenses
  add column if not exists mode text not null default 'offline';
