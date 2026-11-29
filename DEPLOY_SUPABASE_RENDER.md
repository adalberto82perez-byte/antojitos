# Antojitos POS: Supabase, Render y acceso autorizado

## Estado del despliegue

- PWA React con caja offline-first y paneles de negocio/superadministración en el código de este proyecto.
- Supabase/PostgreSQL conectado al proyecto `teeukvazcblktkoyahti`; la migración `20261129000000_platform_admins_device_sales.sql` ya se aplicó.
- La Edge Function `invite-business-member` está desplegada en Supabase con verificación JWT. El secreto privilegiado permanece en el entorno de Supabase; no se envía al navegador ni se versiona.
- Render: `https://antojitos-app.onrender.com`, servicio `antojitos-app`, repo `https://github.com/adalberto82perez-byte/antojitos`, rama `main`, auto-deploy por commit. La revisión HTTP observada antes de publicar estos cambios respondió 200 en `/api/health`, pero seguía sirviendo rutas previas; no confirma el nuevo despliegue.
- `pnpm check`, `pnpm test` (7 pruebas) y `pnpm build` pasan en el código actual. Aún no existe una prueba end-to-end de ventas autenticadas: el usuario dueño no está creado en Supabase Auth y todavía no hay negocio, membresía, productos ni dispositivo.

## Inicialización del superadministrador

1. En Supabase → Authentication → Users, crea el usuario `adalberto82.perez@gmail.com` y establece una contraseña segura.
2. En SQL Editor, abre y ejecuta `supabase/bootstrap-superadmin.sql`. El archivo ya contiene el correo confirmado y otorga únicamente el rol de superadministrador a esa cuenta si existe en Auth.
3. Entra a `https://antojitos-app.onrender.com/superadmin` e inicia sesión. Crea el negocio y su cuenta propietaria. Para “Hamburguesas Chan”, crea ese negocio y ejecuta después `supabase/seed-chan.sql`, que carga sus 38 productos. El seed exige que exista el negocio con ese nombre exacto.

No se habilita registro público. El acceso al panel global requiere sesión y rol `platform_admin`; la administración de negocio requiere membresía activa con rol permitido. Las invitaciones sólo admiten gerente/cajero según el rol del remitente.

## Activación y operación

La PWA se publica en `https://antojitos-app.onrender.com`; los enlaces de activación apuntan a `/activate`. Una activación requiere sesión de un miembro invitado, token de un solo uso con caducidad y cupo de dispositivos. El límite inicial se configura en un dispositivo y el administrador puede aumentarlo/revocar equipos. En Postgres la inserción de venta sincronizada exige membresía, `cashier_user_id=auth.uid()` y dispositivo activo.

Las ventas primero se conservan en IndexedDB; el sincronizador las reintenta cuando regresa la conexión y la llave UUID evita duplicarlas al repetir el envío. El modo offline sólo puede operar con la sesión/snapshot previamente almacenados en ese equipo; una revocación no llega al terminal hasta que reconecte. No se ha probado este flujo end-to-end con usuario, membresía y terminal real, por lo que antes de cobrar ventas comerciales hay que completar el bootstrap y validar una venta de prueba.

La autorización actual es por cuenta, rol, membresía y dispositivo. **No hay una suscripción/licencia comercial con vencimiento, pago ni renovación implementada**; el cupo de dispositivos no es una licencia. Las revisiones offline pueden continuar hasta que el terminal vuelva a conectar.

## Configuración segura

Render expone las variables de cliente `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY` mediante `/api/platform/config.js`. Sólo la URL y la publishable key pueden llegar al navegador, siempre sujetas a RLS. Nunca agregar `sb_secret_` o `service_role` a Vite, cliente, GitHub o configuración pública. La Edge Function usa su secreto exclusivamente en el runtime server-side de Supabase.

En Supabase → Authentication → URL Configuration, agrega `https://antojitos-app.onrender.com` como Site URL y redirect permitido. Render sirve el contenedor Docker en `PORT` y `/api/health` es el health check. Después de cada push a `main`, esperar que termine el auto-deploy y comprobar `/api/health`, `/manus-routes.json`, `/` y `/superadmin`.

## Desarrollo y comprobaciones

Requisitos: Node 22 y pnpm 10.34.5.

```bash
pnpm install --frozen-lockfile
pnpm check
pnpm test
pnpm build
```

Pruebas actuales: 7 pruebas unitarias/servidor; no equivalen a prueba de integración Auth/RLS/venta offline. El POS original conserva la interfaz y catálogo inicial; la impresión Bluetooth directa depende del protocolo de impresora y no se garantiza para cualquier modelo. Exporta respaldo y no borres los datos del navegador mientras haya ventas pendientes.
