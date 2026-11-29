-- Preserve the active-device requirement while evaluating the device lookup
-- through the SECURITY DEFINER helper, because authenticated managers cannot
-- directly SELECT rows from public.devices under its RLS policies.
drop policy if exists sales_insert_authorized_device on public.sales;
create policy sales_insert_authorized_device on public.sales
  for insert to authenticated
  with check (
    (public.is_platform_admin() or public.has_business_role(business_id, array['owner','manager','cashier']))
    and cashier_user_id = (select auth.uid())
    and public.is_active_device(business_id, device_id)
  );
