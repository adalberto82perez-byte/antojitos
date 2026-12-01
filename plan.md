# Plan de Antojitos POS

## Objetivo y decisiones aprobadas

Convertir `punto_de_venta_multi_negocio_hamburguesas_chan_pos.html` en una PWA React multi-negocio, conservando como referencia visual y funcional el POS existente. La identidad inicial, los datos y el menú de Hamburguesas Chan se conservarán como negocio semilla/importable, no como valores obligatorios de cada instalación.

- Supabase es el backend elegido para autenticación, configuración multi-negocio y sincronización.
- El dueño administra desde el panel los negocios, los usuarios de caja y la cantidad de dispositivos autorizados por negocio. El valor inicial será un dispositivo por negocio, modificable por el dueño.
- Un QR/URL de activación se crea en línea, se usa para vincular un equipo y no contiene claves administrativas. Cada equipo tiene una identidad persistente local y una autorización revocable cuando vuelva a conectarse.
- Para cuentas ordinarias, comprobar autorización del dispositivo para cada negocio antes de descargar sus datos o mostrar la caja; usuario y contraseña válidos no autorizan un equipo nuevo. Excepción: la cuenta superadministradora verificada por `platform_admins`/RLS puede consultar y configurar todos los negocios desde cualquier dispositivo. Incluso para esa cuenta, crear/sincronizar ventas requiere que el dispositivo esté activado para el negocio; la autorización se exige también en RLS. El flujo QR y el inicio de sesión comparten el identificador persistente del navegador.
- La caja puede seguir operando offline tras completar activación e inicio de sesión al menos una vez en línea y haber cargado los datos del negocio. Sesiones existentes se almacenan localmente de forma persistente; gestión de cuentas, activaciones y permisos requiere conexión. La revocación no puede hacerse efectiva en un equipo desconectado hasta que se reconecte.
- Las ventas se guardan primero en IndexedDB con identificador idempotente local, usuario de caja, dispositivo y negocio; la sincronización se reintenta al recuperar conectividad. El folio visible será resistente a colisiones entre cajas; no dependerá de un contador exclusivamente local.
- No se pondrán llaves privilegiadas de Supabase en el cliente. El acceso de sincronización debe usar Supabase Auth y políticas RLS con aislamiento por negocio. Secretos de servidor se solicitarán/configurarán por un canal protegido.
- El resumen diario usa un día operativo por negocio, configurable con horas locales de inicio y fin (por defecto 17:00–02:00 del día siguiente). El día seleccionado por defecto es el día operativo actual, con filtros de fecha y “Todas las fechas” donde el rol ya permite consultar el historial completo. Las ventas se asignan sólo si su hora local cae dentro del intervalo operativo; “Todas” conserva el historial completo. Los horarios se guardan offline en IndexedDB y en Supabase. La lista de dispositivos permanece oculta a usuarios que no sean superadministradores, y RLS bloquea su lectura.

## Enfoque de implementación

1. Migrar la interfaz de HTML imperativo a componentes React reutilizables, conservando la paleta naranja/rojo, tipografías Inter/Plus Jakarta Sans, layout de catálogo y comanda, diseño responsivo, modo oscuro e interacciones táctiles.
2. Implementar dominio del POS para negocio, categorías, productos, variantes, ingredientes, extras, carrito, métodos de pago, cambio, ticket e historial. Preparar un adaptador local persistente con IndexedDB, semilla Hamburguesas Chan y cola de sincronización; evitar que una caída de red bloquee un cobro.
3. Preparar adaptador Supabase/Auth para altas/invitaciones administradas, perfiles/roles, negocios, menús, configuración, ventas y dispositivos. Definir SQL/políticas RLS y operaciones de activación de un solo uso / liberación / cuota de dispositivos. Sin configuración real de Supabase el modo demostración local seguirá siendo usable; la sincronización remota se activa cuando se proporcionen URL, anon key y configuración SQL del proyecto Supabase.
4. Crear flujos para onboarding/login en línea, activación mediante código/QR, usuario de caja, selección de negocio autorizado, panel del dueño, gestión de negocios/menús/productos/usuarios/dispositivos y QR/URL. Hacer explícito si los cambios remotos están pendientes de sincronizar.
5. Convertir los flujos originales de voz, edición de productos, cobro, reimpresión, historial, respaldo JSON e identidad del negocio. La voz se mantiene como mejora con soporte de navegador; no se promete reconocimiento offline, pues depende del navegador/sistema.
6. Implementar PWA con manifiesto e iconos propios, service worker para shell estático y almacenamiento de negocio/ventas en IndexedDB. El service worker no reemplaza la base local ni sincroniza escrituras por sí mismo; la cola local controla reintentos y deduplicación.
7. Configuración de tickets: preferencia de ancho y encabezado/pie, teléfono del negocio, una o dos copias (dos por defecto), impresión web como fallback, y conexión Bluetooth mediante Web Bluetooth donde exista. Web Bluetooth requiere HTTPS y soporte del navegador (comúnmente Chromium); iOS/Safari y algunas impresoras Bluetooth clásicas no exponen BLE a una PWA. Para impresoras no compatibles se usará diálogo del sistema/impresión compartida, o quedará pendiente un puente nativo/servicio del fabricante.

## Ampliación solicitada

- Añadir un control accesible en la caja para aumentar o restablecer la tipografía entre tamaños predefinidos; el tamaño predeterminado debe mejorar la lectura y cada cambio debe persistir por dispositivo en almacenamiento local para operar también sin conexión, sin modificar la escala del layout ni los flujos de venta.
- Administración de usuarios: conservar la invitación por correo; agregar invitación por WhatsApp usando teléfono E.164, enlace `wa.me` con mensaje preparado que el gerente/propietario revisa y envía, cuenta de Auth con clave temporal y cambio obligatorio en el primer acceso; agregar alta sin contacto con usuario y clave temporal generada por el propietario/gerente. Los cajeros inician sesión por correo, teléfono o usuario; gerentes sólo pueden crear/reiniciar cajeros, propietario puede crear gerentes/cajeros. Las claves temporales se muestran sólo tras el alta y no se guardan localmente.
- La gestión de permisos/licencias de plataforma queda restringida a la cuenta de `adalberto82.perez@gmail.com`. Mantener login con Supabase; ocultar la entrada global para otros usuarios y hacer que la autorización de plataforma se verifique en el servidor mediante RLS/función segura, no sólo mediante una condición visual. Sólo esta cuenta puede cambiar el límite de equipos y emitir, consultar o revocar activaciones/licencias; propietarios/gerentes conservan las funciones ordinarias del negocio.
- Añadir `phone` opcional y `ticket_copies` configurable (1 o 2, valor inicial 2) al negocio. El panel local y el panel global deben admitir el número telefónico; mostrarlo en el ticket.
- En el paso de cobro, ofrecer “Sin envío” o un cargo de $10, $15, $20, $25, $30 o $35. Guardar `shipping_fee` por venta; subtotal más envío determina total, pago en efectivo y cambio. Añadir el envío como concepto separado en el ticket. Las ventas anteriores al cambio se interpretan con envío $0.
- Respetar la cantidad de copias en cada impresión nueva, reimpresión y prueba de impresión, conservando la impresión del navegador como fallback y la cola offline existente.
- Implementar los cambios de persistencia con una nueva migración PostgreSQL aditiva y una ampliación del esquema local Dexie compatible con registros previos; ampliar las funciones de lectura, escritura y sincronización de Supabase sin perder ventas pendientes.
- El superadministrador verificado en `platform_admins` puede editar el perfil/configuración y los productos de cualquier negocio desde su administración, además de consultar las ventas globales paginadas y filtradas. Puede corregir líneas (nombre, cantidad y precio), envío y forma/montos de pago; puede cancelar sin borrar el registro y debe indicar motivo. Cada cambio se registra en una bitácora con los estados anterior/nuevo, actor y fecha. El historial del POS distingue ventas canceladas y las excluye de los totales activos y la reimpresión. Estas facultades de consulta/edición no eliminan la regla separada: insertar una venta nueva continúa exigiendo que la cuenta y el dispositivo estén autorizados para ese negocio.

## Alcance de esta entrega

Construir una primera versión integrada y navegable del POS React/PWA, con la UI y los flujos principales representados en el HTML, persistencia offline local, panel para múltiples negocios y base de datos/configuración preparadas para conectar Supabase. El funcionamiento de una cuenta real, envío efectivo de QR, Auth/invitaciones, sincronización en nube y políticas RLS contra el proyecto real requieren las credenciales y configuración de Supabase del usuario; no deben simularse como conexión exitosa. La consola de administración se protegerá por rol y el negocio semilla no debe exponer ni mezclar datos entre tenants.

## Diseño

### Dirección

Reutilizar la identidad visual del archivo fuente: punto de venta táctil, energético y de alto contraste para operación rápida en mostrador.

- **Principios**: cobrar con pocos toques; lectura a distancia del precio/total; controles táctiles amplios; datos y estados offline siempre visibles.
- **Color**: naranja de marca para acciones principales, rojo suave para alertas, verde para pago/sincronización, fondos neutros claros y superficies azul marino en tema oscuro. Contraste legible en ambientes de caja.
- **Composición**: en escritorio, catálogo a la izquierda y comanda fija a la derecha; en móvil, catálogo a pantalla completa y comanda en cajón inferior. Panel administrativo separado por secciones/tablas y formularios.
- **Motivos**: tarjetas compactas de producto con iconografía de categoría; cápsulas de estado de sincronización y folio; tarjeta de total como foco de cobro.
- **Interacción/animación**: respuesta táctil breve al añadir/cobrar; transiciones cortas en drawers/modales; respetar `prefers-reduced-motion`; estados offline, pendiente y sincronizado diferenciables además del color.
- **Tipografía**: Inter para controles/cuerpo y Plus Jakarta Sans para encabezados y totales; jerarquía breve y números de precio prominentes.
- **Marca/voz**: “Antojitos POS”, ágil, confiable y práctica. CTAs: “Cobrar orden” y “Guardar venta en este equipo”. Microcopy: “Sin conexión: las ventas quedan guardadas aquí” y “Pendientes de sincronizar”.

## Estructura principal del proyecto

- `client/src/pages/` — pantalla de caja, acceso/activación, panel de administración y rutas.
- `client/src/components/` — catálogo, tarjetas de producto, personalización, comanda, cobro, ticket, estado de red y formularios admin.
- `client/src/features/pos/` — estado y reglas de dominio del POS, totales, folios y formato de ticket.
- `client/src/features/admin/` — gestión de negocio, menú, productos, usuarios, dispositivos y configuración de impresora.
- `client/src/lib/offline/` — IndexedDB, repositorios, cola/sync, migración de esquema y UUID idempotentes.
- `client/src/lib/supabase/` — cliente público/Auth, tipos y adaptador de sincronización; sólo claves publicables sujetas a RLS.
- `client/public/` — manifiesto, service worker/iconos y `manus-routes.json`.
- `server/` — endpoints protegidos para acciones que requieren secreto de servidor, verificación de roles y coordinación segura de activación si Supabase no ofrece una función equivalente.
- `supabase/` — SQL de tablas, índices, constraints y políticas RLS a aplicar en el proyecto del usuario.

## Dependencias y límites

Se utilizarán las dependencias React/TypeScript ya presentes y se añadirán sólo las necesarias para PWA, IndexedDB y Supabase, manteniendo el starter del proyecto. La autenticación elegida es Supabase Auth con usuarios administrados por el dueño (no OAuth de Manus como login de cajero). Antes de implementar una conexión real hacen falta URL y anon key del proyecto Supabase y permisos para configurar esquema/RLS; nunca solicitar ni guardar service-role key en el cliente. La impresión Bluetooth se diseñará como capacidad progresiva por API del navegador, no como garantía universal.
