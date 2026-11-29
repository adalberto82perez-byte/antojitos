-- The invite-business-member Edge Function authenticates the caller itself and
-- uses the server-only service_role client to inspect and upsert memberships.
-- This does not grant these privileges to anon or authenticated clients.
grant select, insert, update, delete on table public.business_members to service_role;
