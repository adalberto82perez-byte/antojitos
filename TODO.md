# Entregables y estado

- [~] **POS React y fidelidad al POS original.** Conserva UI, productos, búsqueda/categorías, personalización, comanda, pagos, cambio, historial y tickets; falta validar paridad visual completa y captura por voz.

- [~] **Offline-first.** El adaptador conserva negocio, menú, identidad y ventas en IndexedDB y reintenta sincronización. Falta probar extremo a extremo con el negocio, miembro y terminal reales. La caché offline conserva sólo la autorización anteriormente cargada; revocaciones se aplican al reconectar.

- [~] **Control de acceso y superadministración exclusiva.** Las cuentas ordinarias requieren sesión Supabase, membresía activa y huella persistente autorizada para el negocio antes de descargar datos o abrir la caja; usuario y contraseña por sí solos no autorizan un equipo nuevo. El QR del negocio activa la misma huella del navegador y, en equipos ya autorizados, conservar acceso offline y aplicar revocaciones al reconectar. La cuenta `adalberto82.perez@gmail.com`, comprobada mediante `platform_admins` y RLS, puede consultar ventas y configurar negocios globalmente desde cualquier dispositivo; sin embargo, el botón de cobro y la política de inserción en Supabase deben seguir exigiendo que ese dispositivo esté activo para el negocio. La cuenta debe ser la única con autoridad para gestionar permisos/licencias de plataforma, modificar límites y emitir/consultar/revocar autorizaciones. Ocultar acceso global a otras cuentas y reforzar cada comprobación en Supabase/RLS. Sigue pendiente validar con usuarios/dispositivos reales.

- [~] **Invitaciones y altas de usuarios.** Mantener invitación por correo; permitir invitación por WhatsApp ingresando teléfono E.164 y preparando un mensaje con enlace/credenciales temporales para revisión y envío manual; permitir que propietario o gerente creen cuentas sin correo ni WhatsApp con usuario y contraseña temporal. El cajero puede iniciar sesión con correo, teléfono o usuario y debe cambiar contraseña temporal antes de entrar; gerente sólo crea/reinicia cajeros y propietario puede crear gerentes o cajeros. Pendiente validar los tres flujos en el proyecto Supabase y en dispositivos reales.

- [~] **Administración por negocio y datos de ticket.** Mantener las rutas `/superadmin` y `/admin`, el directorio/alta de negocios, menú/productos, usuarios, límites y dispositivos. En el panel del negocio, permitir guardar el teléfono/celular del negocio; mostrarlo en los tickets impresos. Actualizar el alta global para que admita teléfono y guardar sin conexión cuando aplique.

- [~] **Cargo de envío por venta.** Antes de guardar/cerrar una venta, preguntar si se agrega envío; permitir elegir sin envío o exactamente `$10`, `$15`, `$20`, `$25`, `$30` o `$35`. Sumar el cargo al total cobrado, al efectivo recibido/cambio cuando corresponda, persistirlo con la venta offline y sincronizarlo a Supabase. Imprimir el cargo como concepto separado en el ticket. Ventas antiguas sin el campo deben mostrarse con cargo `$0`.

- [~] **Copias de ticket.** Imprimir dos tickets por venta por defecto; permitir configurar desde el panel de administración si se imprime una o dos copias y respetar esa configuración en impresión de venta nueva, reimpresión desde historial y prueba de impresión. El teléfono del negocio y el cargo de envío (si existe) deben aparecer en cada copia.

- [~] **Activación QR y límites.** Token hash de un solo uso, vence en 15 minutos; activación exige cuenta miembro del negocio o superadministrador verificado; estado del equipo se verifica en Postgres. Validar flujo/cupo/revocación con un teléfono real.

- [~] **Licencia comercial.** Se implementan identidad, membresía y activación de dispositivo; no existe suscripción comercial/pago/vencimiento/renovación. Definir y construir esto antes de ofrecer planes de licencia.

- [x] **Supabase/PostgreSQL.** La migración de acceso global superadministrador está aplicada y sus políticas RLS verificadas en el proyecto `app generica antojitos`; registrar/configurar negocios y ver ventas funciona globalmente, pero insertar ventas aún exige dispositivo activo por negocio. La Edge Function `invite-business-member` está desplegada con autorización basada en `is_platform_admin()`.

- [~] **Impresión POS.** Tickets imprimibles; detección BLE progresiva. Envío ESC/POS requiere validar modelo concreto y la impresión física de varias copias requiere validación con hardware real.

- [x] **Render/GitHub.** El commit de acceso global se envió a `origin/main` y `github/main`; Render `antojitos-app` terminó `live` y `https://antojitos-app.onrender.com/api/health` respondió `200`. No se afirma validación física ni prueba E2E en teléfono real.

- [x] **Comprobaciones automatizadas.** `pnpm check`, `pnpm test` (7 pruebas) y `pnpm build` pasaron para esta entrega. Son verificaciones de código, no una prueba E2E con sesión/terminal real ni certificación absoluta de seguridad.
