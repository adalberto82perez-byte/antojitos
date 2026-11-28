# Publicar Antojitos POS en Supabase y Render

Esta guía prepara el proyecto de datos en Supabase y el servicio React/Express para Render. Supabase alojará Postgres/Auth; Render alojará la PWA y el servidor HTTP. **A fecha de esta versión, la caja local y PWA funcionan, pero el flujo de inicio de sesión, activación real y sincronización remota todavía no están conectados en el frontend. El conector de Supabase estaba deshabilitado en esta sesión, así que `schema.sql` y `seed-chan.sql` no se han ejecutado ni se ha verificado el proyecto remoto `antojitos`.** Aplicar el SQL o añadir variables por sí solos no activa sincronización; el panel lo indica para no aparentar que las ventas ya llegaron a nube. La clave secreta de Supabase no debe añadirse al navegador ni al repositorio.

## 1. Crear el proyecto y claves en Supabase

1. Entra a [Supabase Dashboard](https://supabase.com/dashboard), crea una organización si la necesitas y selecciona **New project**. Elige región cercana a tu negocio, guarda la contraseña de base de datos en un gestor seguro y espera a que termine el aprovisionamiento.
2. Abre **Project Settings → API Keys** o el diálogo **Connect**. Guarda el **Project URL** y la **Publishable key** que comienza con `sb_publishable_`. La clave publicable se puede enviar a un navegador, pero por sí sola no identifica a la persona y nunca sustituye las políticas RLS. La key `sb_secret_` (o su antigua `service_role`) concede acceso privilegiado y omite RLS; no la pegues en la PWA ni en GitHub. [Supabase explica la diferencia entre API keys y Auth aquí][1].
3. En **Authentication → URL Configuration**, configura por ahora un `Site URL` temporal de desarrollo si todavía no tienes dominio. Más tarde cámbialo por la URL Render `https://TU-SERVICIO.onrender.com`. En `Redirect URLs`, añade esa URL exacta y las URLs locales que vayas a usar. Supabase Auth solo debe redirigir a los destinos permitidos. La guía oficial de React describe la creación del proyecto, la instalación del SDK y la configuración de Auth. [2]
4. En **Authentication → Providers → Email**, decide si exigirás verificación de correo. Para un POS de negocio, desactiva el registro público y crea/invita usuarios desde el panel administrativo cuando el flujo de invitación esté conectado. No compartas contraseñas del dueño con cajeros.

## 2. Crear tablas y permisos

1. En el proyecto Supabase abre **SQL Editor → New query**.
2. Abre el archivo [`supabase/schema.sql`](supabase/schema.sql), copia todo el contenido y ejecútalo una sola vez en tu proyecto. Crea negocios, membresías, productos, ventas, dispositivos y activaciones; activa RLS y declara políticas por rol. La configuración aplica a todos los clientes del Data API, y por eso no basta con ocultar botones en la interfaz. Supabase recomienda habilitar RLS en cada tabla expuesta y configurar explícitamente los grants y políticas. [3]
3. Crea el usuario dueño desde **Authentication → Users → Add user** o **Invite user**. Usa el correo del administrador que controlará los negocios.
4. En SQL Editor ejecuta este bloque, sustituyendo el correo. Crea el negocio inicial y el trigger del esquema vincula automáticamente a su dueño. El SQL Editor opera con privilegios de administración; no copies esas credenciales a la aplicación.

```sql
insert into public.businesses (name, subtitle, ticket_footer, currency, logo, device_limit, owner_user_id)
select 'Hamburguesas Chan', 'Hamburguesas, Hot Dogs y Antojitos',
       '¡Gracias por su preferencia en Hamburguesas Chan!', 'MXN', '🍔', 1, u.id
from auth.users u where u.email = 'CORREO_DEL_DUENO';
```

5. Verifica que se creó una fila de negocio y una fila `owner` en `public.business_members`. Si ya existe un negocio con ese correo, no ejecutes otra vez el bloque: revisa antes de crear duplicados.
6. Para cargar el menú original, abre una nueva consulta, pega [`supabase/seed-chan.sql`](supabase/seed-chan.sql) y ejecútala después de que exista un negocio llamado exactamente `Hamburguesas Chan`. Carga/actualiza sus 38 productos. Si cambias el nombre del negocio, actualiza primero el `where name = 'Hamburguesas Chan'` del archivo.
7. Mantén RLS encendido. No pongas una política `using (true)` para `anon` en las ventas, usuarios, dispositivos o menús privados. La función de activación exige una sesión de Supabase Auth y verifica vencimiento, uso único, pertenencia al negocio y límite de dispositivos. La revocación de un equipo offline solo se puede aplicar cuando el equipo vuelva a conectarse.

## 3. Ejecutar localmente y hacer commit

1. Abre el repositorio del proyecto en un entorno Node 22 y PNPM 10.34.5.
2. Instala exactamente las dependencias del lockfile y ejecuta diagnósticos/build:

```bash
pnpm install --frozen-lockfile
pnpm check
pnpm build
```

3. La app web no necesita un disco persistente de Render para conservar la caja local: el menú y las ventas no sincronizadas viven en IndexedDB del navegador del equipo. El navegador debe conservar los datos de sitio; borrar almacenamiento del navegador puede borrar ventas todavía no sincronizadas. Exporta respaldos JSON con regularidad hasta habilitar sincronización remota real.
4. Sube el repositorio completo a una cuenta GitHub conectada a Render, incluyendo `Dockerfile`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, la carpeta `client`, `server`, `shared`, `supabase`, `.env.example`, `plan.md`, `TODO.md` y esta guía. No subas `.env`, tokens, claves ni service-role/secret key.

## 4. Crear el servicio de Render

El proyecto trae Dockerfile que instala PNPM, ejecuta `pnpm build` y arranca `node dist/index.js`. Express sirve la PWA y expone `GET /api/health`; además escucha en `0.0.0.0` usando `process.env.PORT`. Render requiere enlazar en `0.0.0.0` y usar el `PORT` que inyecta la plataforma. [4]

1. Entra a [Render Dashboard](https://dashboard.render.com), selecciona **New → Web Service** y conecta el repositorio GitHub.
2. Elige la rama que vas a publicar (por ejemplo `main`), el nombre del servicio y una región cercana a Supabase. En **Language/Runtime** selecciona **Docker** para que use el `Dockerfile` incluido.
3. Mantén la ruta del Dockerfile como `Dockerfile`. No escribas Build Command/Start Command de Node adicionales cuando seleccionas Docker: Render toma los comandos y el puerto del Dockerfile y la app.
4. En **Advanced → Health Check Path**, introduce `/api/health`.
5. En **Environment → Add Environment Variable**, añade estas variables cuando conectes el cliente de Supabase. Sólo la URL y la Publishable key son valores para cliente; este servidor las entrega en `/api/platform/config.js` en tiempo de ejecución:

```text
SUPABASE_URL=https://TU_PROJECT_REF.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_TU_CLAVE
```

También se admite la clave antigua `anon` como Publishable key mientras el proyecto Supabase la mantenga activa, pero se recomienda una publishable key actual. No añadas `VITE_` al nombre: esa variante haría que la variable se compile al paquete estático, mientras que Antojitos POS la expone de forma controlada en runtime. No añadas `SUPABASE_SECRET_KEY` por ahora; el frontend/servidor actual todavía no tiene una operación de administración que la requiera. Si más adelante se agrega un endpoint que invite usuarios o ejecute acciones privilegiadas, esa clave debe ir como secreto de backend en Render y el endpoint tiene que verificar rol antes de usarla.
6. Pulsa **Create Web Service** y espera a que el build/deploy termine. Render ofrece servicios web desde un proveedor Git y permite configurar secretos y health check en Advanced. [4]
7. Abre `https://TU-SERVICIO.onrender.com/api/health`; debe responder `{"status":"ok"}`. Después abre `https://TU-SERVICIO.onrender.com/` y prueba el catálogo/caja.
8. Regresa a **Supabase → Authentication → URL Configuration** y establece la `Site URL` como `https://TU-SERVICIO.onrender.com`. Añade esa URL a Redirect URLs. Si conectas un dominio propio, inclúyelo también y vuelve a desplegar si actualizas variables.
9. En Render, habilita auto-deploy sólo si quieres que cada cambio enviado a la rama configurada se publique automáticamente. El quickstart oficial de Render muestra la creación con proveedor Git y comandos de build/start; el servicio Docker del proyecto toma esos valores de `Dockerfile`. [5]

## 5. Instalar la PWA en la caja

Abre la URL Render con Chrome/Edge en Android o escritorio, usa **Instalar aplicación** / **Agregar a pantalla de inicio** y permite almacenamiento local. Abre la app al menos una vez con internet para que el navegador cachee el shell y cargue el menú. En este estado inicial, las ventas se guardan localmente y aparecen como pendientes/no sincronizadas. No limpies datos del navegador antes de exportar o confirmar respaldo.

## 6. Impresión y Bluetooth

La app conserva imprimir ticket con el diálogo del navegador. Web Bluetooth es una API del navegador con disponibilidad limitada y muchos modelos de impresora de punto de venta usan Bluetooth clásico/ESC-POS propietario, no un servicio BLE compatible; el botón de detección no significa que el ticket ya se pueda enviar en bytes ESC/POS. Haz pruebas con el modelo exacto de impresora y el dispositivo que usarás. Si el navegador no expone un servicio compatible, utiliza el diálogo de impresión, la app oficial del fabricante o planea un puente nativo.

## 7. Qué debe completarse para habilitar nube

La versión actual ofrece modo local-first y deja los valores de conexión preparados, pero no implementa todavía el formulario de Auth, la invitación desde administración ni el motor de sincronización a las tablas Supabase. Por tanto, **no registres ventas contando con que esta entrega ya las transmite al proyecto Supabase**. El siguiente trabajo de integración debe autenticar al cajero, cargar membresías y negocio, sincronizar productos/ventas con el usuario autenticado, procesar la cola idempotente tras recuperar red y probar las políticas RLS con una cuenta sin permisos. El esquema SQL y los pasos previos dejan preparado ese backend.

## Referencias oficiales

[1]: https://supabase.com/docs/guides/api/api-keys "Supabase API Keys"
[2]: https://supabase.com/docs/guides/auth/quickstarts/react "Use Supabase Auth with React"
[3]: https://supabase.com/docs/guides/database/postgres/row-level-security "Supabase Row Level Security"
[4]: https://render.com/docs/web-services "Render Web Services"
[5]: https://render.com/docs/deploy-node-express-app "Deploy a Node Express App on Render"
