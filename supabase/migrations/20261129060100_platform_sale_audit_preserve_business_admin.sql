-- Preserve the existing owner/manager UPDATE policy while recording changes;
-- only platform admins can edit across businesses through the global panel.
create or replace function public.capture_platform_sale_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_platform_admin()
     and not public.has_business_role(new.business_id, array['owner','manager']) then
    raise exception 'not_authorized_to_update_sale';
  end if;
  if (to_jsonb(new) - array['updated_at','voided_at','voided_by','void_reason'])
     is distinct from (to_jsonb(old) - array['updated_at','voided_at','voided_by','void_reason'])
     or new.voided_at is distinct from old.voided_at
     or new.void_reason is distinct from old.void_reason then
    new.updated_at := now();
    if old.voided_at is null and new.voided_at is not null then
      new.voided_by := (select auth.uid());
    end if;
    insert into public.platform_sale_audit(sale_id,business_id,action,changed_by,old_sale,new_sale)
    values (new.id,new.business_id,case when new.voided_at is not null and old.voided_at is null then 'voided' else 'updated' end,(select auth.uid()),to_jsonb(old),to_jsonb(new));
  end if;
  return new;
end; $$;
revoke all on function public.capture_platform_sale_change() from public, anon, authenticated;
