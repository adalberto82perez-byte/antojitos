-- Ticket contact/copies and per-sale delivery fees; safe for existing deployed data.
alter table public.businesses
  add column if not exists phone text not null default '',
  add column if not exists ticket_copies integer not null default 2;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.businesses'::regclass
      and conname = 'businesses_ticket_copies_check'
  ) then
    alter table public.businesses
      add constraint businesses_ticket_copies_check check (ticket_copies in (1,2));
  end if;
end $$;

alter table public.sales
  add column if not exists shipping_fee numeric(12,2) not null default 0;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.sales'::regclass
      and conname = 'sales_shipping_fee_check'
  ) then
    alter table public.sales
      add constraint sales_shipping_fee_check check (shipping_fee in (0,10,15,20,25,30,35));
  end if;
end $$;

revoke update on public.businesses from authenticated;
grant update (name,subtitle,ticket_footer,currency,logo,phone,ticket_copies,device_limit,updated_at)
  on public.businesses to authenticated;

-- The platform-admin flag alone is not sufficient: only the designated account
-- and an explicitly bootstrapped row can pass this security-definer check.
create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.platform_admins a
    join auth.users u on u.id = a.user_id
    where a.user_id = (select auth.uid())
      and lower(u.email) = 'adalberto82.perez@gmail.com'
  );
$$;
revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

drop policy if exists platform_admin_read_self on public.platform_admins;
create policy platform_admin_read_self on public.platform_admins
  for select to authenticated using (user_id = (select auth.uid()) and public.is_platform_admin());

drop policy if exists businesses_insert_owner on public.businesses;
create policy businesses_insert_owner on public.businesses
  for insert to authenticated
  with check (owner_user_id = (select auth.uid()) and public.is_platform_admin());
