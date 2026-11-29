-- Only the designated platform account manages device licenses and device authorization.
revoke update on public.businesses from authenticated;
grant update (name,subtitle,ticket_footer,currency,logo,phone,ticket_copies,updated_at)
  on public.businesses to authenticated;

drop policy if exists devices_read_admin on public.devices;
create policy devices_read_admin on public.devices
  for select to authenticated
  using (public.is_platform_admin());

drop policy if exists devices_manage_admin on public.devices;
create policy devices_manage_platform_admin on public.devices
  for all to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

drop policy if exists activations_read_admin on public.device_activations;
create policy activations_read_platform_admin on public.device_activations
  for select to authenticated using (public.is_platform_admin());

drop policy if exists activations_create_admin on public.device_activations;
create policy activations_create_platform_admin on public.device_activations
  for insert to authenticated
  with check (created_by=(select auth.uid()) and public.is_platform_admin());

drop policy if exists activations_update_admin on public.device_activations;
create policy activations_update_platform_admin on public.device_activations
  for update to authenticated using (public.is_platform_admin())
  with check (public.is_platform_admin());

create or replace function public.set_platform_device_limit(p_business_id uuid, p_device_limit integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not public.is_platform_admin() then
    raise exception 'platform_admin_required';
  end if;
  if p_device_limit is null or p_device_limit < 1 or p_device_limit > 1000 then
    raise exception 'device_limit_out_of_range';
  end if;
  update public.businesses
    set device_limit=p_device_limit, updated_at=now()
    where id=p_business_id;
  if not found then raise exception 'business_not_found'; end if;
end; $$;
revoke all on function public.set_platform_device_limit(uuid,integer) from public, anon;
grant execute on function public.set_platform_device_limit(uuid,integer) to authenticated;
