-- Optional free-form destination address; required by the POS only when delivery is selected.
alter table public.sales
  add column if not exists delivery_address text;
