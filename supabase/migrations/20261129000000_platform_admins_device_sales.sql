-- Global platform-admin bootstrap and device-bound sale inserts.
-- Additive migration for the initial Antojitos POS schema.

create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from anon, authenticated;
grant select on public.platform_admins to authenticated;
create policy platform_admin_read_self on public.platform_admins
  for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.platform_admins a where a.user_id = (select auth.uid()));
$$;
revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

-- A platform admin can inspect the global business directory. Creating a business
-- still uses the regular owner insert policy so its creator receives the owner membership trigger.
create policy businesses_read_platform_admin on public.businesses
  for select to authenticated using (public.is_platform_admin());

-- A sale is accepted only from a currently active device registered to that business
-- and attributed to the authenticated cashier. Offline devices learn revocations on reconnect.
drop policy if exists sales_insert_member on public.sales;
create policy sales_insert_member on public.sales
  for insert to authenticated
  with check (
    public.has_business_role(business_id, array['owner','manager','cashier'])
    and cashier_user_id = (select auth.uid())
    and exists (
      select 1 from public.devices d
      where d.business_id = sales.business_id
        and d.device_fingerprint = sales.device_id
        and d.active
    )
  );
