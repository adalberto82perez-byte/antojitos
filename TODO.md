# Entregables y estado

- [~] **POS React y fidelidad al POS original.** Conservar la UI de referencia del HTML, iconos/imágenes y productos precargados de Hamburguesas Chan con nombres y precios; incluir búsqueda/categorías, personalización, comanda, pagos, cambio, historial y tickets. Caja React y PWA implementadas con menú precargado y pruebas/build correctos; falta validar paridad visual total y captura por voz.

- [~] **Offline-first.** Tras iniciar sesión y cargar snapshot con internet, guardar negocio, menú, identidad y ventas en IndexedDB y reintentar sincronización al reconectar. El adaptador y cola de sincronización idempotente existen, pero no se ha probado en vivo con un usuario, un negocio con membresía y un equipo activado. Las revocaciones offline se aplican al reconectar.

- [x] **Autenticación y roles.** Login Supabase, gate de sesiones, caché de identidad offline, login global y controles por membresía. El despliegue publicado todavía puede estar sirviendo versión anterior hasta el commit/deploy de estos cambios. El primer superadmin aún no se puede asignar: `adalberto82.perez@gmail.com` no existe en `auth.users`; crear la cuenta y ejecutar `supabase/bootstrap-superadmin.sql`.

- [~] **Panel superadministrador y panel del negocio.** Rutas `/superadmin` y `/admin`; alta/listado de negocios, edición de perfil/menú, usuarios e invitaciones por rol, dispositivos y límite. La función de invitación está desplegada con JWT. Falta bootstrap del admin, cargar negocio/semilla y validar cada flujo con cuentas reales.

- [~] **QR y restricción por equipo.** Enlace `/activate`, hash de token de un uso y caducidad de 15 minutos; activación exige sesión miembro. Migración remota limita inserciones de venta a miembro y equipo activo. No hay ejecución end-to-end aún; probar autorización, cupo/revocación y rechazo de ventas de un equipo no autorizado antes de afirmar cumplimiento operativo completo.

- [~] **Licencia comercial.** La aplicación controla sesión, membresía/rol y dispositivo; no implementa todavía suscripción comercial, pago, vencimiento ni renovación. El límite de dispositivos no debe presentarse como licencia. Definir y desarrollar el modelo comercial de licencia antes de vender accesos.

- [~] **Impresión POS.** Tickets imprimibles y detección BLE progresiva; envío ESC/POS no garantizado, depende del modelo y protocolo de impresora y requiere validación física.

- [x] **Backend Supabase/PostgreSQL.** Proyecto `teeukvazcblktkoyahti`, migración de superadmins y política de ventas aplicada; Edge Function `invite-business-member` desplegada con JWT. No hay todavía filas de negocio, membresía, menú ni equipos. Cargar `seed-chan.sql` sólo después de crear el negocio exacto “Hamburguesas Chan”.

- [~] **Render y GitHub.** Servicio `antojitos-app` en `https://antojitos-app.onrender.com`, vinculado al repo autorizado y auto-deploy por `main`. El HTTP actual respondió 200 en `/api/health`, pero `/manus-routes.json` aún reflejó versión anterior. Sincronizar cambios, esperar el deploy y volver a verificar rutas/salud.

- [x] **Comprobaciones locales.** `pnpm check`, `pnpm test` (7 pruebas) y `pnpm build` pasan. No es certificación de ausencia absoluta de malware ni prueba E2E de Supabase. El deploy anterior aún no se ha verificado con la revisión que contiene las últimas correcciones.
