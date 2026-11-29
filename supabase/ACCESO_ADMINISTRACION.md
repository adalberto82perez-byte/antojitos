# Acceso administrativo de Antojitos POS

## Panel superadministrativo

La ruta pública del panel es `https://antojitos-app.onrender.com/superadmin`. Se inicia sesión con una cuenta de Supabase Auth. No existe un registro público: la primera cuenta debe crearse manualmente en Supabase y promoverse desde SQL Editor.

1. En Supabase Dashboard, proyecto `app generica antojitos` (ref. `teeukvazcblktkoyahti`), abre **Authentication → Users → Add user**. Crea el usuario con el correo que será el superadministrador y define una contraseña segura. No compartas esa cuenta con cajeros.
2. Abre **SQL Editor**, copia [`bootstrap-superadmin.sql`](bootstrap-superadmin.sql), reemplaza `CORREO_DEL_SUPERADMIN` por ese correo y ejecútalo. El SQL vincula sólo esa cuenta a `public.platform_admins`; el cliente no recibe permisos privilegiados.
3. Ve a `https://antojitos-app.onrender.com/superadmin`, inicia sesión con ese correo y contraseña y crea negocios. El link **Administrar menú y equipo** abre el panel del negocio seleccionado.

El superadministrador crea cada negocio como su propietario inicial. Desde el panel del negocio puedes cambiar nombre, giro, pie de ticket, logotipo, productos, categorías, precios e imágenes por URL. Para cargar el menú original de Hamburguesas Chan, crea un negocio con ese nombre exacto y ejecuta una vez [`seed-chan.sql`](seed-chan.sql) en SQL Editor; el script hace upsert por nombre y carga el catálogo inicial.

## Usuarios, roles y dispositivos

En el panel del negocio, el propietario o gerente puede invitar integrantes desde **Usuarios**. Las invitaciones usan Supabase Auth en una Edge Function y la membresía se controla en la base de datos. Un gerente sólo invita cajeros. El propietario puede invitar gerentes o cajeros. No hay contraseñas compartidas ni registro público.

En **Dispositivos**, establece el límite de equipos y genera un QR. El token es de un solo uso y vence después de 15 minutos. Quien recibe el QR debe abrirlo en el equipo nuevo e iniciar sesión con una cuenta que ya sea miembro de ese negocio. La primera caja puede generar el QR como propietario y escanearlo en otra pantalla/dispositivo; para una sola terminal, puede abrir la URL QR en el mismo navegador. Al activar, el equipo descarga negocio y menú para cachearlos en IndexedDB.

El panel permite revocar o reactivar equipos. La revocación de un equipo desconectado se aplica cuando vuelve a consultar el servidor; las ventas hechas offline se conservan localmente, pero Supabase rechazará su sincronización si el equipo ya no está activo.

## Operación sin conexión y sincronización

Inicia sesión y activa el equipo al menos una vez con internet. El POS guarda primero ventas, negocio y menú localmente, y conserva la atribución al UUID del usuario autenticado. Al recuperar internet, refresca los datos autorizados e intenta sincronizar cambios pendientes y ventas. Las ventas llevan UUID y se reintentan sin crear duplicados. Revisa **Administración → Supabase** para ver pendientes, reintentar o exportar un respaldo JSON.

No cierres sesión ni borres los datos del navegador antes de sincronizar ventas pendientes. Un dispositivo offline no puede recibir una revocación hasta reconectarse. La validación del servidor/RLS es la autoridad para sincronización; no uses un equipo desactivado para trabajar online.
