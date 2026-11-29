# Antojitos POS — operación segura

## Estado

Supabase/PostgreSQL: proyecto `teeukvazcblktkoyahti`. Aplicadas las migraciones de admin global, venta por equipo activo y autorización de dispositivos; desplegada `invite-business-member` con JWT. El superadmin `adalberto82.perez@gmail.com` ya fue invitado y asignado; debe aceptar el correo y establecer contraseña. “Hamburguesas Chan” está creado a nombre del owner, y los 38 productos originales están cargados. Los endpoints one-shot de bootstrap/seed se cerraron luego de usarse.

Render: `https://antojitos-app.onrender.com`, servicio `antojitos-app`, repositorio `https://github.com/adalberto82perez-byte/antojitos`, rama `main`, auto-deploy por commit. Verificar después de cada push `/api/health`, `/manus-routes.json`, `/activate`, `/login` y `/superadmin`.

## Autorización

El POS `/` y el panel `/admin` requieren sesión Supabase y membresía activa. Sólo `owner`/`manager` administran; cajeros no tienen privilegios administrativos. `/superadmin` requiere además `platform_admin`. El directorio y los cambios globales no se exponen a `anon`.

Cada teléfono debe estar activado explícitamente en el negocio: un owner/manager crea QR en **Administración → Dispositivos**; el token se usa una vez, expira en 15 minutos y sólo lo consume un miembro. La app consulta `is_active_device` y bloquea ventas en ese teléfono hasta que se active; la política de Postgres vuelve a exigir dispositivo activo y atribuye la venta a `auth.uid()`. Un equipo sin internet puede operar sólo con una autorización previamente cacheada; al reconectar actualiza su estado. Una revocación offline no es instantánea.

La licencia comercial con pago, plan, vencimiento o renovación **no está implementada**. Cuenta/membresía/dispositivo son controles de acceso, no una licencia de facturación.

## Primer ingreso y catálogo

1. Abre el correo de invitación de Supabase para `adalberto82.perez@gmail.com`, acéptalo y establece contraseña.
2. Entra a `https://antojitos-app.onrender.com/superadmin` e inicia sesión.
3. El negocio “Hamburguesas Chan” y sus 38 productos originales ya están cargados y vinculados a tu usuario propietario. Revisa el menú.
4. En ese negocio, genera un QR. Abre la URL en el terminal deseado con sesión de un usuario miembro. Para autorizar más equipos, aumenta el límite y emite nuevos QR.
5. Prueba una venta de bajo importe con conexión; confirma atribución y sincronización antes del uso comercial.

## Offline, despliegue y seguridad

Ventas, identidad, negocio y menú se guardan primero en IndexedDB, y ventas pendientes se reintentan idempotentemente al volver internet. No cierres sesión/borres almacenamiento mientras haya pendientes. El despliegue usa variables runtime `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY`; sólo la publishable key puede llegar al navegador. Ninguna service-role/secret key debe ponerse en frontend, GitHub o configuración pública; las funciones privilegiadas la usan sólo en server-side Supabase.

Comprobaciones locales: `pnpm check`, `pnpm test` (7 pruebas) y `pnpm build`. Pasaron tras los últimos cambios de autorización en el entorno de desarrollo. No sustituyen una prueba E2E de Auth/RLS en el teléfono ni una certificación absoluta de malware. Impresión Bluetooth directa depende de compatibilidad/protocolo del modelo específico.
