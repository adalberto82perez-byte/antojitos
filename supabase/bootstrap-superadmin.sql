-- Ejecutar desde el SQL Editor del proyecto Supabase, después de crear manualmente
-- el usuario en Authentication > Users > Add user. Sustituir únicamente el correo.
-- No se habilita registro público ni se añade ninguna clave al cliente.
insert into public.platform_admins (user_id)
select id
from auth.users
where lower(email) = lower('adalberto82.perez@gmail.com')
on conflict (user_id) do nothing;

-- Verificar que se agregó exactamente la cuenta esperada:
select u.email, a.created_at
from public.platform_admins a
join auth.users u on u.id = a.user_id
where lower(u.email) = lower('adalberto82.perez@gmail.com')
limit 1;
