# Entregables y estado

- [~] **POS React y fidelidad al POS original.** Conserva UI, productos, búsqueda/categorías, personalización, comanda, pagos, cambio, historial y tickets; falta validar paridad visual completa y captura por voz.

- [~] **Offline-first.** El adaptador conserva negocio, menú, identidad y ventas en IndexedDB y reintenta sincronización. Falta probar extremo a extremo con el negocio, miembro y terminal reales. La caché offline conserva sólo la autorización anteriormente cargada; revocaciones se aplican al reconectar.

- [x] **Control de acceso.** Las rutas de caja requieren sesión Supabase y membresía; la administración requiere rol owner/manager; superadministración requiere `platform_admin`. Se añadió verificación por dispositivo activo y el cobro se bloquea si el teléfono no ha consumido un QR de ese negocio. Sigue pendiente validar con usuarios/dispositivos reales.

- [~] **Superadministración y administración por negocio.** Rutas `/superadmin` y `/admin`, directorio/alta de negocios, menú/productos, usuarios, límites y dispositivos. `adalberto82.perez@gmail.com` ya fue invitado y asignado como primer superadmin; debe aceptar el correo y establecer contraseña para entrar. Falta crear los negocios, cargar la semilla y probar las operaciones.

- [~] **Activación QR y límites.** Token hash de un solo uso, vence en 15 minutos; activación exige cuenta miembro; estado del equipo se verifica en Postgres. Validar flujo/cupo/revocación con un teléfono real.

- [~] **Licencia comercial.** Se implementan identidad, membresía y activación de dispositivo; no existe suscripción comercial/pago/vencimiento/renovación. Definir y construir esto antes de ofrecer planes de licencia.

- [~] **Impresión POS.** Tickets imprimibles; detección BLE progresiva. Envío ESC/POS requiere validar modelo concreto.

- [x] **Supabase/PostgreSQL.** Migraciones de plataforma, atribución y verificación de dispositivos aplicadas; funciones `invite-business-member` y bootstrap desplegadas. El bootstrap de un solo uso añadió el correo del propietario; queda pendiente confirmar aceptación del invite. No hay aún negocio/productos/equipo; para Hamburguesas Chan crear ese nombre y ejecutar `seed-chan.sql` (38 productos).

- [~] **Render/GitHub.** Render `https://antojitos-app.onrender.com`, auto-deploy por `main`, conectado al repo autorizado. El commit previo está activo; las correcciones de autorización/dispositivo necesitan nuevo commit, deploy y verificación HTTP.

- [x] **Comprobaciones.** TypeScript, 7 pruebas y build pasaron tras el cambio de gate previo; repetir tras los últimos ajustes. Estas pruebas no equivalen a una validación E2E ni a auditoría/certificación absoluta de seguridad.
