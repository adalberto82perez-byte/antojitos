-- Allow authenticated business members to read the complete sales history,
-- including unpaid sales created by another authorized device.
drop policy if exists sales_read_business_members on public.sales;
create policy sales_read_business_members on public.sales
  for select to authenticated
  using (
    public.is_platform_admin()
    or public.has_business_role(business_id, array['owner','manager','cashier'])
  );
