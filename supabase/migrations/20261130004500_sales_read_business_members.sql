-- Make the sales read path deterministic for an already-provisioned project.
-- Members must see every sale in their active business, regardless of payment
-- status, sale date, device, or cashier.  A security-definer membership helper
-- avoids recursion through the business_members RLS policies.
create or replace function public.has_business_role(
  p_business_id uuid,
  p_roles text[] default array['owner','manager','cashier']
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.business_members m
    where m.business_id = p_business_id
      and m.user_id = (select auth.uid())
      and m.active
      and m.role = any(p_roles)
  );
$$;
revoke all on function public.has_business_role(uuid,text[]) from public, anon;
grant execute on function public.has_business_role(uuid,text[]) to authenticated;

grant select on public.sales to authenticated;
drop policy if exists sales_read_member on public.sales;
drop policy if exists sales_read_business_members on public.sales;
drop policy if exists sales_read_platform_admin on public.sales;
create policy sales_read_business_members on public.sales
  for select to authenticated
  using (
    public.is_platform_admin()
    or public.has_business_role(business_id, array['owner','manager','cashier'])
  );
