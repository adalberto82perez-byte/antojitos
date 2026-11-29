-- Global administrators may edit or void registered sales, without changing the
-- device-bound policy required for INSERT. Every change is recorded for audit.
alter table public.sales
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists voided_at timestamptz,
  add column if not exists voided_by uuid references auth.users(id),
  add column if not exists void_reason text;

create table if not exists public.platform_sale_audit (
  id bigint generated always as identity primary key,
  sale_id uuid not null,
  business_id uuid not null references public.businesses(id) on delete cascade,
  action text not null check (action in ('updated','voided')),
  changed_by uuid not null references auth.users(id),
  changed_at timestamptz not null default now(),
  old_sale jsonb not null,
  new_sale jsonb not null
);
alter table public.platform_sale_audit enable row level security;
revoke all on public.platform_sale_audit from anon, authenticated;
grant select on public.platform_sale_audit to authenticated;
create policy platform_sale_audit_read_admin on public.platform_sale_audit
  for select to authenticated using (public.is_platform_admin());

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

drop trigger if exists capture_platform_sale_change on public.sales;
create trigger capture_platform_sale_change
before update on public.sales
for each row execute function public.capture_platform_sale_change();

drop policy if exists sales_update_platform_admin on public.sales;
create policy sales_update_platform_admin on public.sales
  for update to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());
