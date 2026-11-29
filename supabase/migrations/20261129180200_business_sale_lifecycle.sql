-- Add explicit customer, fulfillment and payment state while keeping old sales
-- readable and preserving the existing amount/method constraints.
-- The previous trigger authorizes UPDATEs by auth.uid(); migration backfills run
-- outside a user session, so remove it until the new trigger is installed below.
drop trigger if exists capture_platform_sale_change on public.sales;

alter table public.sales
  add column if not exists customer_name text not null default '',
  add column if not exists delivery_type text not null default 'pickup',
  add column if not exists payment_status text not null default 'paid',
  add column if not exists paid_at timestamptz;

update public.sales
set delivery_type = case
  when shipping_fee > 0 or nullif(btrim(coalesce(delivery_address, '')), '') is not null
    then 'delivery'
  else 'pickup'
end
where delivery_type = 'pickup';

update public.sales
set paid_at = sold_at
where payment_status = 'paid' and paid_at is null;

alter table public.sales
  drop constraint if exists sales_delivery_type_check,
  drop constraint if exists sales_payment_status_check,
  drop constraint if exists sales_payment_method_check,
  drop constraint if exists sales_payment_state_check;

alter table public.sales
  add constraint sales_delivery_type_check
    check (delivery_type = any (array['pickup'::text, 'delivery'::text])),
  add constraint sales_payment_status_check
    check (payment_status = any (array['paid'::text, 'pay_on_delivery'::text])),
  add constraint sales_payment_method_check
    check (payment_method = any (array['Efectivo'::text, 'Tarjeta'::text, 'Transferencia'::text, 'Pago al entregar'::text])),
  add constraint sales_payment_state_check
    check (
      (payment_status = 'paid'
        and payment_method = any (array['Efectivo'::text, 'Tarjeta'::text, 'Transferencia'::text])
        and paid_at is not null)
      or
      (payment_status = 'pay_on_delivery'
        and delivery_type = 'delivery'
        and payment_method = 'Pago al entregar'
        and paid_at is null
        and cash_received = 0
        and change_given = 0)
    );

-- RLS validates the browser/device making a request without changing the
-- original device_id snapshot stored on the sale.
create or replace function public.current_device_fingerprint()
returns text language sql stable set search_path = '' as $$
  select nullif(
    (pg_catalog.current_setting('request.headers', true)::jsonb ->> 'x-device-fingerprint'),
    ''
  );
$$;
revoke all on function public.current_device_fingerprint() from public, anon;
grant execute on function public.current_device_fingerprint() to authenticated;

-- Keep insertion bound to the signed-in cashier and active request device.
drop policy if exists sales_insert_authorized_device on public.sales;
create policy sales_insert_authorized_device on public.sales
  for insert to authenticated
  with check (
    (public.is_platform_admin() or public.has_business_role(business_id, array['owner','manager','cashier']))
    and cashier_user_id = (select auth.uid())
    and device_id = public.current_device_fingerprint()
    and public.is_active_device(business_id, public.current_device_fingerprint())
  );

-- Any authenticated business member can edit/cancel from the active device.
-- Superadmins retain their separate global UPDATE policy.
drop policy if exists sales_update_admin on public.sales;
drop policy if exists sales_delete_owner on public.sales;
drop policy if exists sales_update_business_member on public.sales;
create policy sales_update_business_member on public.sales
  for update to authenticated
  using (
    public.is_platform_admin()
    or (
      public.has_business_role(business_id, array['owner','manager','cashier'])
      and public.is_active_device(business_id, public.current_device_fingerprint())
    )
  )
  with check (
    public.is_platform_admin()
    or (
      public.has_business_role(business_id, array['owner','manager','cashier'])
      and public.is_active_device(business_id, public.current_device_fingerprint())
    )
  );

-- Sales are never physically deleted through the authenticated API; the POS
-- exposes logical annulment so the financial record and its audit remain.

create or replace function public.capture_platform_sale_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  actor_id uuid := (select auth.uid());
begin
  if tg_op = 'INSERT' then
    if new.voided_at is not null then
      if actor_id is null then raise exception 'authentication_required'; end if;
      if not public.is_platform_admin()
         and not public.has_business_role(new.business_id, array['owner','manager','cashier']) then
        raise exception 'not_authorized_to_void_sale';
      end if;
      if not public.is_platform_admin()
         and (new.device_id is distinct from public.current_device_fingerprint()
              or not public.is_active_device(new.business_id, public.current_device_fingerprint())) then
        raise exception 'active_device_required';
      end if;
      if nullif(btrim(coalesce(new.void_reason, '')), '') is null then
        raise exception 'sale_void_reason_required';
      end if;
      new.voided_at := now();
      new.voided_by := actor_id;
      new.updated_at := now();
      insert into public.platform_sale_audit(sale_id,business_id,action,changed_by,old_sale,new_sale)
      values (new.id,new.business_id,'voided',actor_id,'{}'::jsonb,to_jsonb(new));
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if not public.is_platform_admin()
       and not public.has_business_role(new.business_id, array['owner','manager','cashier']) then
      raise exception 'not_authorized_to_update_sale';
    end if;
    if not public.is_platform_admin()
       and not public.is_active_device(new.business_id, public.current_device_fingerprint()) then
      raise exception 'active_device_required';
    end if;
    if old.voided_at is not null then raise exception 'sale_already_voided'; end if;
    if new.id is distinct from old.id
       or new.business_id is distinct from old.business_id
       or new.device_id is distinct from old.device_id
       or new.folio is distinct from old.folio
       or new.sold_at is distinct from old.sold_at
       or new.cashier_user_id is distinct from old.cashier_user_id
       or new.cashier_name is distinct from old.cashier_name then
      raise exception 'sale_identity_fields_are_immutable';
    end if;
    if actor_id is null then raise exception 'authentication_required'; end if;
    if new.voided_at is not null then
      if nullif(btrim(coalesce(new.void_reason, '')), '') is null then
        raise exception 'sale_void_reason_required';
      end if;
      new.voided_at := now();
      new.voided_by := actor_id;
    end if;
    if (to_jsonb(new) - array['updated_at','voided_at','voided_by','void_reason'])
       is distinct from (to_jsonb(old) - array['updated_at','voided_at','voided_by','void_reason'])
       or new.voided_at is distinct from old.voided_at
       or new.void_reason is distinct from old.void_reason then
      new.updated_at := now();
      insert into public.platform_sale_audit(sale_id,business_id,action,changed_by,old_sale,new_sale)
      values (
        new.id,
        new.business_id,
        case when old.voided_at is null and new.voided_at is not null then 'voided' else 'updated' end,
        actor_id,
        to_jsonb(old),
        to_jsonb(new)
      );
    end if;
    return new;
  end if;
  return new;
end; $$;

revoke all on function public.capture_platform_sale_change() from public, anon, authenticated;
drop trigger if exists capture_platform_sale_change on public.sales;
create trigger capture_platform_sale_change
before insert or update on public.sales
for each row execute function public.capture_platform_sale_change();
