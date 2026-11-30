-- Customer name is captured by the POS for every sale; phone remains optional.
alter table public.sales
  add column if not exists customer_phone text not null default '';
***
