# Acceso administrativo de Antojitos POS

## Superadministración

Panel: `https://antojitos-app.onrender.com/superadmin`. Requiere iniciar sesión con la cuenta habilitada en `public.platform_admins`; no hay registro público. La cuenta `adalberto82.perez@gmail.com` ya fue invitada y añadida a esa lista. Acepta el mensaje de invitación de Supabase y define tu contraseña. Después inicia sesión en el panel.

El bootstrap fue de un solo uso, restringido a ese correo y queda cerrado una vez que existe el primer superadmin. El cliente nunca recibe claves privilegiadas. Se conserva [`bootstrap-superadmin.sql`](bootstrap-superadmin.sql) como verificación/recuperación manual desde SQL Editor.

Crea cada negocio desde el panel global. El superadministrador queda como propietario inicial. Para Hamburguesas Chan, crea el negocio con ese nombre exacto y luego ejecuta [`seed-chan.sql`](seed-chan.sql) para cargar los 38 productos.

## Miembros y autorización del equipo

El POS y `/admin` requieren una sesión Supabase y membresía activa en el negocio. Un usuario sin invitación/membresía no carga los datos ni puede cobrar. Los cajeros tienen permiso operativo limitado; sólo owner/manager ven la administración del negocio. La superadministración requiere además el rol global `platform_admin`.

La caja cloud no guarda ventas sin una autorización de equipo válida. El propietario/gerente genera un QR desde Dispositivos; el QR es de un solo uso, expira a los 15 minutos y sólo lo puede consumir una cuenta miembro. El teléfono queda registrado por su huella del navegador. El límite inicial por negocio es uno; se puede aumentar y revocar en el panel. La verificación online consulta `is_active_device` en Postgres. Al reconectar, los equipos offline vuelven a validar; una revocación no puede propagarse mientras sigan sin internet.

Las invitaciones de usuarios las maneja `invite-business-member` con JWT obligatorio: un gerente sólo invita cajeros y un propietario puede invitar gerente/cajero. Nunca compartas credenciales de propietario.

## Uso offline y sincronización

Inicia sesión, activa el teléfono mediante QR y descarga el snapshot mientras hay internet. Después, ese mismo navegador puede operar sin red con datos y autorización previamente guardados; las ventas permanecen en IndexedDB y se reintentan cuando vuelve internet. La base rechaza ventas sincronizadas desde un equipo revocado/no activado y requiere que el usuario coincida con el actor de la venta.

No cierres sesión ni borres el almacenamiento del navegador mientras existan ventas pendientes. Un equipo desactivado no debe seguir usándose en línea. Prueba primero una venta real de bajo importe y confirma su atribución/sincronización antes del uso comercial.

**Licencias:** el control de usuario, membresía y dispositivo no implementa facturación, planes, pago ni vencimiento de una licencia comercial. Si se necesita ese modelo, aún hay que definirlo e implementarlo por separado.
