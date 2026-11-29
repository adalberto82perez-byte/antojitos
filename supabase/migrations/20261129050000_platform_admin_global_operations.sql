-- Allow the explicitly registered platform administrator to inspect and manage
-- business operations globally, while keeping sale creation device-bound.

drop policy if exists businesses_update_platform_admin on public.businesses;
create policy businesses_update_platform_admin on public.businesses
  for update to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

drop policy if exists products_platform_admin_all on public.products;
create policy products_platform_admin_all on public.products
  for all to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

drop policy if exists sales_read_platform_admin on public.sales;
create policy sales_read_platform_admin on public.sales
  for select to authenticated
  using (public.is_platform_admin());

drop policy if exists sales_insert_member on public.sales;
create policy sales_insert_authorized_device on public.sales
  for insert to authenticated
  with check (
    (public.is_platform_admin() or public.has_business_role(business_id, array['owner','manager','cashier']))
    and cashier_user_id = (select auth.uid())
    and exists (
      select 1 from public.devices d
      where d.business_id = sales.business_id
        and d.device_fingerprint = sales.device_id
        and d.active
    )
  );

drop policy if exists business_members_read_platform_admin on public.business_members;
create policy business_members_read_platform_admin on public.business_members
  for select to authenticated
  using (public.is_platform_admin());

drop policy if exists business_members_update_platform_admin on public.business_members;
create policy business_members_update_platform_admin on public.business_members
  for update to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

create or replace function public.is_active_device(p_business_id uuid, p_fingerprint text)
returns boolean language sql stable security definer set search_path = '' as $$
  select (public.is_platform_admin() or public.has_business_role(p_business_id, array['owner','manager','cashier']))
     and exists (
       select 1 from public.devices d
       where d.business_id = p_business_id
         and d.device_fingerprint = p_fingerprint
         and d.active
     );
$$;
revoke all on function public.is_active_device(uuid,text) from public, anon;
grant execute on function public.is_active_device(uuid,text) to authenticated;

create or replace function public.consume_device_activation(p_token text, p_device_fingerprint text, p_label text default 'Caja')
returns public.devices language plpgsql security definer set search_path = '' as $$
declare activation public.device_activations; used_count integer; new_device public.devices;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  select * into activation from public.device_activations
    where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
      and consumed_at is null and expires_at > now() for update;
  if activation.id is null then raise exception 'activation_invalid_or_expired'; end if;
  if not public.is_platform_admin()
     and not public.has_business_role(activation.business_id, array['owner','manager','cashier']) then
    raise exception 'not_a_business_member';
  end if;
  select count(*) into used_count from public.devices where business_id = activation.business_id and active;
  if not exists (
       select 1 from public.devices
       where business_id = activation.business_id and device_fingerprint = p_device_fingerprint and active
     ) and used_count >= (select device_limit from public.businesses where id = activation.business_id) then
    raise exception 'device_limit_reached';
  end if;
  update public.device_activations set consumed_at = now() where id = activation.id;
  insert into public.devices(business_id, device_fingerprint, label, active, last_seen_at)
  values (activation.business_id, p_device_fingerprint, p_label, true, now())
  on conflict (business_id, device_fingerprint) do update
    set active = true, label = excluded.label, last_seen_at = now()
  returning * into new_device;
  return new_device;
end; $$;
revoke all on function public.consume_device_activation(text,text,text) from public, anon;
grant execute on function public.consume_device_activation(text,text,text) to authenticated;
