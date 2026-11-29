-- Explicit authorization for the current browser/device; members cannot enumerate device fingerprints.
create or replace function public.is_active_device(p_business_id uuid, p_fingerprint text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_business_role(p_business_id, array['owner','manager','cashier'])
     and exists (
       select 1 from public.devices d
       where d.business_id = p_business_id
         and d.device_fingerprint = p_fingerprint
         and d.active
     );
$$;
revoke all on function public.is_active_device(uuid,text) from public, anon;
grant execute on function public.is_active_device(uuid,text) to authenticated;

-- The Edge Function uses the service-role client for its one-time bootstrap.
grant all on public.platform_admins to service_role;
grant all on public.products to service_role;
