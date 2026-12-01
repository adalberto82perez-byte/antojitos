-- Configurable local-business operating interval; defaults to 17:00–02:00 next day.
alter table public.businesses
  add column if not exists operating_day_start time without time zone not null default '17:00',
  add column if not exists operating_day_end time without time zone not null default '02:00';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'business_operating_hours_valid'
      and conrelid = 'public.businesses'::regclass
  ) then
    alter table public.businesses
      add constraint business_operating_hours_valid
      check (operating_day_start <> operating_day_end);
  end if;
end;
$$;

-- Keep the existing column-level UPDATE permissions and explicitly permit only these settings.
grant update (operating_day_start, operating_day_end)
  on public.businesses to authenticated;
