-- Allows only server-side service_role to run the one-time initial catalog seed.
grant all on public.products to service_role;
