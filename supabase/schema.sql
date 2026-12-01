-- Antojitos POS - Supabase schema (Postgres)
-- Apply once in Supabase Dashboard > SQL Editor. Test first in a separate Supabase project.
create extension if not exists pgcrypto;

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  subtitle text not null default '',
  ticket_footer text not null default '¡Gracias por su compra!',
  currency text not null default 'MXN',
  logo text not null default '🏪',
  phone text not null default '',
  ticket_copies integer not null default 2 check (ticket_copies in (1,2)),
  operating_day_start time without time zone not null default '17:00',
  operating_day_end time without time zone not null default '02:00',
  constraint business_operating_hours_valid check (operating_day_start <> operating_day_end),
  device_limit integer not null default 1 check (device_limit >= 1),
  owner_user_id uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.business_members (
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','manager','cashier')),
  active boolean not null default true,
  display_name text not null default '',
  created_at timestamptz not null default now(),
  primary key (business_id,user_id)
);

-- Assign the owner membership atomically when an authenticated owner creates a business.
create or replace function public.attach_business_owner_membership()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.business_members (business_id,user_id,role,display_name)
  values (new.id,new.owner_user_id,'owner','Administrador')
  on conflict (business_id,user_id) do nothing;
  return new;
end; $$;
revoke all on function public.attach_business_owner_membership() from public,anon,authenticated;
drop trigger if exists businesses_attach_owner_membership on public.businesses;
create trigger businesses_attach_owner_membership after insert on public.businesses
for each row execute function public.attach_business_owner_membership();

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  category text not null default 'General',
  price numeric(12,2) not null check(price >= 0),
  icon text not null default '🍽️',
  image_url text,
  description text not null default '',
  variants jsonb not null default '[]'::jsonb,
  ingredients jsonb not null default '[]'::jsonb,
  extras jsonb not null default '[]'::jsonb,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);
create index if not exists products_business_idx on public.products(business_id,active,category);
create unique index if not exists products_business_name_uq on public.products(business_id,name);

create table if not exists public.sales (
  id uuid primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  device_id text not null,
  folio text not null,
  sold_at timestamptz not null,
  cashier_user_id uuid references auth.users(id) on delete set null,
  cashier_name text not null,
  items jsonb not null,
  total numeric(12,2) not null check(total >= 0),
  shipping_fee numeric(12,2) not null default 0 check(shipping_fee in (0,10,15,20,25,30,35)),
  payment_method text not null check(payment_method in ('Efectivo','Tarjeta','Transferencia')),
  cash_received numeric(12,2) not null default 0,
  change_given numeric(12,2) not null default 0,
  created_at timestamptz not null default now(),
  unique (business_id,device_id,folio)
);
create index if not exists sales_business_date_idx on public.sales(business_id,sold_at desc);

create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  device_fingerprint text not null,
  label text not null default 'Caja',
  active boolean not null default true,
  activated_at timestamptz not null default now(),
  last_seen_at timestamptz,
  unique (business_id,device_fingerprint)
);

create table if not exists public.device_activations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists activation_business_idx on public.device_activations(business_id,expires_at);

create or replace function public.has_business_role(p_business_id uuid, p_roles text[] default array['owner','manager','cashier'])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.business_members m where m.business_id=p_business_id and m.user_id=(select auth.uid()) and m.active and m.role=any(p_roles));
$$;
revoke all on function public.has_business_role(uuid,text[]) from public, anon;
grant execute on function public.has_business_role(uuid,text[]) to authenticated;

alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.products enable row level security;
alter table public.sales enable row level security;
alter table public.devices enable row level security;
alter table public.device_activations enable row level security;

revoke all on public.businesses,public.business_members,public.products,public.sales,public.devices,public.device_activations from anon,authenticated;
grant select,insert,update,delete on public.businesses,public.business_members,public.products,public.sales,public.devices,public.device_activations to authenticated;

-- Prevent membership role/user/business changes via PostgREST. Only status/name are editable.
revoke update on public.business_members from authenticated;
grant update (active,display_name) on public.business_members to authenticated;
-- Managers may edit business profile fields, but cannot transfer ownership or change the primary key.
revoke update on public.businesses from authenticated;
grant update (name,subtitle,ticket_footer,currency,logo,phone,ticket_copies,operating_day_start,operating_day_end,updated_at) on public.businesses to authenticated;

-- Membership rows can be read by their user. Only owner/manager can manage membership.
create policy members_read_self on public.business_members for select to authenticated using (user_id=(select auth.uid()) or public.has_business_role(business_id,array['owner','manager']));
create policy members_insert_admin on public.business_members for insert to authenticated with check (public.has_business_role(business_id,array['owner','manager']) and role in ('manager','cashier'));
create policy members_update_admin on public.business_members for update to authenticated using (public.has_business_role(business_id,array['owner','manager']) and role <> 'owner' and user_id <> (select auth.uid())) with check (public.has_business_role(business_id,array['owner','manager']) and role <> 'owner' and user_id <> (select auth.uid()));
create policy members_delete_admin on public.business_members for delete to authenticated using (public.has_business_role(business_id,array['owner']) and role <> 'owner' and user_id <> (select auth.uid()));

create policy businesses_read_member on public.businesses for select to authenticated using (public.has_business_role(id,array['owner','manager','cashier']));
create policy businesses_insert_owner on public.businesses for insert to authenticated with check (owner_user_id=(select auth.uid()));
create policy businesses_update_admin on public.businesses for update to authenticated using (public.has_business_role(id,array['owner','manager'])) with check (public.has_business_role(id,array['owner','manager']));
create policy businesses_delete_owner on public.businesses for delete to authenticated using (public.has_business_role(id,array['owner']));

create policy products_read_member on public.products for select to authenticated using (public.has_business_role(business_id,array['owner','manager','cashier']));
create policy products_insert_admin on public.products for insert to authenticated with check (public.has_business_role(business_id,array['owner','manager']));
create policy products_update_admin on public.products for update to authenticated using (public.has_business_role(business_id,array['owner','manager'])) with check (public.has_business_role(business_id,array['owner','manager']));
create policy products_delete_admin on public.products for delete to authenticated using (public.has_business_role(business_id,array['owner','manager']));

create policy sales_read_member on public.sales for select to authenticated using (public.has_business_role(business_id,array['owner','manager','cashier']));
create policy sales_insert_member on public.sales for insert to authenticated with check (public.has_business_role(business_id,array['owner','manager','cashier']) and (cashier_user_id is null or cashier_user_id=(select auth.uid())));
create policy sales_update_admin on public.sales for update to authenticated using (public.has_business_role(business_id,array['owner','manager'])) with check (public.has_business_role(business_id,array['owner','manager']));
create policy sales_delete_owner on public.sales for delete to authenticated using (public.has_business_role(business_id,array['owner']));

create policy devices_read_admin on public.devices for select to authenticated using (public.has_business_role(business_id,array['owner','manager']));
create policy devices_manage_admin on public.devices for all to authenticated using (public.has_business_role(business_id,array['owner','manager'])) with check (public.has_business_role(business_id,array['owner','manager']));
create policy activations_read_admin on public.device_activations for select to authenticated using (public.has_business_role(business_id,array['owner','manager']));
create policy activations_create_admin on public.device_activations for insert to authenticated with check (created_by=(select auth.uid()) and public.has_business_role(business_id,array['owner','manager']));
create policy activations_update_admin on public.device_activations for update to authenticated using (public.has_business_role(business_id,array['owner','manager'])) with check (public.has_business_role(business_id,array['owner','manager']));

-- Consumes a QR token once and enforces the current per-business active device quota.
-- Token is generated client-side with crypto.getRandomValues; only SHA-256 hex is stored in token_hash.
create or replace function public.consume_device_activation(p_token text,p_device_fingerprint text,p_label text default 'Caja')
returns public.devices language plpgsql security definer set search_path = '' as $$
declare activation public.device_activations; used_count integer; new_device public.devices;
begin
  if auth.uid() is null then raise exception 'authentication_required'; end if;
  select * into activation from public.device_activations
    where token_hash=encode(extensions.digest(p_token,'sha256'),'hex')
      and consumed_at is null and expires_at>now() for update;
  if activation.id is null then raise exception 'activation_invalid_or_expired'; end if;
  if not public.has_business_role(activation.business_id,array['owner','manager','cashier']) then raise exception 'not_a_business_member'; end if;
  select count(*) into used_count from public.devices where business_id=activation.business_id and active;
  if not exists(select 1 from public.devices where business_id=activation.business_id and device_fingerprint=p_device_fingerprint and active)
     and used_count >= (select device_limit from public.businesses where id=activation.business_id) then raise exception 'device_limit_reached'; end if;
  update public.device_activations set consumed_at=now() where id=activation.id;
  insert into public.devices(business_id,device_fingerprint,label,active,last_seen_at)
  values(activation.business_id,p_device_fingerprint,p_label,true,now())
  on conflict(business_id,device_fingerprint) do update set active=true,label=excluded.label,last_seen_at=now()
  returning * into new_device;
  return new_device;
end; $$;
revoke all on function public.consume_device_activation(text,text,text) from public,anon;
grant execute on function public.consume_device_activation(text,text,text) to authenticated;
