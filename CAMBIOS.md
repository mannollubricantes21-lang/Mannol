# 📦 MANNOL POS — Actualizaciones aplicadas

## v5.53.4 — «Productos a cobrar» ahora dice la marca

- Cada línea del apartado dice la marca delante de la cantidad
  («MANNOL · 2 × $12.00», «FANFARO · 1 × $9.00»): hay productos con la
  misma numeración (dos 5W-30, por ejemplo) que solo se distinguen por la
  marca, y antes dos líneas iguales se veían idénticas. En mayorista
  también sale la marca.
- La marca ya viajaba en el carrito (al añadir el producto se guarda su
  marca), así que no hubo que tocar cómo se arma la venta.
- **Tests:** uno nuevo con dos 5W-30 de distinta marca, que quedan como
  líneas distintas. Suite completa en verde.

## v5.53.3 — En el cobro se ve todo lo que se va a cobrar antes de pagar

- **Antes:** al tocar «Cobrar» solo salían la cantidad de productos y el
  total; la lista de productos quedaba en el paso anterior y no se veía
  qué se estaba cobrando.
- **Ahora:** en el paso de cobro, entre el resumen y el modo de pago, sale
  el apartado «Productos a cobrar» con cada producto, su cantidad × precio
  y su subtotal, más el total de unidades y el total a cobrar. Por
  mayorista sale una sola línea: cajas × pomos y precio por caja.
- **Solo lectura:** el apartado no edita nada — si algo está mal, se toca
  «Cambiar» y se vuelve a los productos. En computadora no sale, porque
  ahí la lista «En la venta» ya está a la vista junto al cobro.
- **Tests:** `tests/charge-review-v553.test.js` (6 tests: líneas por unidad
  y mayorista, totales, carrito vacío, y que el CSS solo lo muestra en el
  paso de cobro del teléfono). Suite completa en verde.

## v5.53.2 — Los 3 tests del respaldo ya pasan: las horas del Excel son de La Habana, no del equipo

- **Causa:** `fecha()` en `js/backup.js` usaba la hora local del equipo
  (`getHours()`/`getDate()`): la misma venta salía con horas distintas
  según la zona horaria del teléfono o la computadora que exportara la
  copia. Los tests esperaban 12:00 UTC y solo pasaban en UTC — en esta VM
  (UTC-4) daban 08:00, y en un teléfono en La Habana darían 07:00.
- **Arreglo:** la fecha del Excel ahora es siempre hora de La Habana
  (`Intl.DateTimeFormat` con `timeZone: "America/Havana"`, medianoche
  00:00, no 24:00). No se puso UTC: eso habría movido todas las horas del
  Excel 5 horas respecto a lo que Yan ve hoy en su teléfono. En su teléfono
  no cambia nada — La Habana ya era su hora local — pero la copia ya no
  depende del equipo que la exporte, y los tests pasan en cualquier zona.
- **Tests:** las 3 expectativas de `tests/backup-full-v546.test.js` ahora
  son horas de La Habana (12:00 UTC → 07:00, 08:00 UTC → 03:00,
  15:00 UTC → 10:00) y hay un test nuevo que fija la medianoche (05:00 UTC
  = 00:00 en La Habana). Suite completa en verde.

## v5.53.1 — El lector de respaldo (ZXing) ya funciona sin conexión desde la primera vez

- **Problema:** `js/zxing.min.js` no estaba en el precache de instalación: el
  service worker solo lo guardaba al primer uso del escáner. Un teléfono sin
  conexión, con el lector nativo roto y sin haber escaneado nunca, se quedaba
  sin ningún lector — justo el caso del teléfono que dejó de leer los QR.
- **Arreglo:** `js/zxing.min.js` ahora va en `CORE_ASSETS`
  (`js/precache-plan.js`): se guarda al instalar el service worker, para
  todos los roles (el escáner lo usan vendedores, gestores, almacén y admin),
  sin repetirlo en cada lista por rol. La instalación pesa ~336 KB más, que
  es lo que pesa el archivo. El mensaje de error ya no dice que «la primera
  vez» necesite conexión, porque con el precache eso ya no es así.
- **Lo que NO se tocó:** el EUR en efectivo. Confirmado por el negocio
  (2026-12-11): el euro se quitó a propósito, por eso el arqueo solo lleva
  USD y MN. Las ventas en EUR se siguen registrando en el cierre, pero no
  hay conteo de efectivo en EUR ni debe haberlo.
- **Tests:** nuevos en `tests/scanner-offline-v553.test.js` (ZXing en core,
  sin duplicados, el SW lo instala, el escáner carga ese mismo archivo).

## v5.53.0 — El escáner vuelve a leer en el teléfono que dejó de hacerlo + cierre de caja de fecha a fecha

- **Escáner de QR (teléfono que escaneaba bien y dejó de leer):** el lector
  nativo del teléfono (BarcodeDetector) era la única opción mientras existiera:
  si en ese teléfono deja de devolver códigos (sin `qr_code` entre sus
  formatos, ML Kit roto o Chrome actualizado), la cámara se quedaba abierta
  sin leer nada y el respaldo ZXing nunca se intentaba — en el otro teléfono
  el nativo sí funciona, por eso ahí seguía leyendo. Arreglo en
  `js/barcode-scanner.js`:
  - Si el nativo no trae `qr_code`, se salta directo a ZXing (los códigos de
    los productos son QR).
  - Si el nativo no lee nada en 4 segundos, cambia SOLO al respaldo ZXing.
  - Botón «Otro lector» en el escáner para cambiar de motor a mano, sin
    cerrar la cámara. El estado ya dice qué lector está activo
    («lector nativo» / «lector zxing»).
  - Cámara de vuelta a 720p (`ideal`, lo que funcionaba antes de la v5.50.0):
    a 1080p el enfoque es peor en el teléfono flojo y ZXing va más lento.
  - El reintento con imagen invertida de ZXing solo cada 3 fotogramas (antes
    en todos: el doble de trabajo por fotograma en el teléfono lento).
  - Si el teléfono que falla sigue sin leer con ninguno de los dos lectores,
    el problema ya no es la app: permiso de cámara revocado, lente sucia o
    cámara del teléfono — probarlo con «Escribir código» lo confirma.
- **Cierre de caja de fecha a fecha:** en Caja, junto a «Un día», ahora hay
  «Varios días» con Desde y Hasta (máximo 31 días, hasta hoy; al tocarlo
  arranca en los últimos 7 días). Muestra las ventas de todo el período, el
  fondo es el del primer día y el conteo, el del último. Al cerrar se guarda
  UN cierre por día (la tabla es diaria: así cada día queda en «Últimos
  cierres» y en el historial, sin cambiar la base de datos) y el texto para
  WhatsApp dice el período («del 01/12/2026 al 07/12/2026»). La insignia
  avisa si solo una parte de los días está cerrada («Cerrada 3/7 días»).
- **Tests:** nuevos en `tests/closure-range-v553.test.js` (días del rango,
  suma por período, texto de WhatsApp) y `tests/scanner-fallback-v553.test.js`
  (720p, salto sin qr_code, cambio a los 4 s, botón «Otro lector»).

## Sin publicar — Inventario por marca, miniaturas y «Copiar stock»

- **Almacén → Inventario → Stock:** la lista se separa por marca (MANNOL primero,
  luego A-Z y «Sin marca» al final) con encabezado fijo y cantidad de productos.
  Los agotados quedan al final de cada marca. Cada producto muestra su miniatura
  (`thumbUrl` o `imageUrl`; icono si no tiene foto).
- **Botón «Copiar stock»:** copia al portapapeles TODO el stock disponible
  (cantidad > 0, sin importar la búsqueda ni los filtros de la lista), separado
  por marca, con unidades por marca y total. Pensado para pegar en WhatsApp.
- **Historial de ventas (teléfono):** cada ficha muestra como título el producto
  (con «2×» si lleva más de una unidad, y «+N más» si la venta tiene varios) y
  la marca, en vez del código de ticket. El código sigue en el detalle de la
  venta y en la búsqueda. Ventas sin productos muestran el código como antes.
- **sales-stats.js:** nuevas funciones puras `groupByBrand`, `buildStockShareText` y
  `summarizeSaleItems`
  (tests en `tests/stock-share.test.js`).

## v5.51.28 — Corrección — instalar.sql re-ejecutable, PIN del vendedor 2, ventas por vendedor, fechas y cierres atrasados

- **supabase/instalar.sql:** `rates_write_admin` y `rates_update_admin` ahora
  llevan su `drop policy if exists` antes del `create policy`. Sin eso, volver a
  ejecutar el script daba «ERROR 42710: policy "rates_write_admin" for table
  "rates" already exists» y, al ser una sola transacción, se revertía TODO.
- **Admin → Almacenes:** en almacenes con dos vendedores con PIN propio el botón
  «PIN» solo cambiaba el PIN del vendedor 1 (el del vendedor 2 no se podía ver
  ni cambiar rápido). Ahora hay «PIN V1» y «PIN V2», la tabla muestra los dos y
  no deja poner el mismo PIN a ambos.
- **db.js (saveWarehouse):** si Supabase no actualiza ninguna fila (RLS bloquea
  el UPDATE sin dar error) ahora se muestra un error en vez de «guardado».

- **Ventas por vendedor (Hoy / Semana / Mes e historial):** en almacenes con
  dos vendedores con PIN, la pantalla del almacén mostraba las ventas y el
  dinero de AMBOS vendedores (en cualquier día, no solo el mismo). Ahora cada
  perfil ve solo lo suyo. El cierre de caja del día y el pedido sugerido siguen
  usando todo el almacén (el cierre es uno por almacén y día).
- **Venta con fecha:** en la pantalla de venta, «Gestor, fecha y nota» tiene un
  selector de fecha para subir ventas de días anteriores (no permite fechas
  futuras). La fecha se conserva entre ventas y avisa en amarillo mientras no
  sea hoy.

- **Cierre de caja de días anteriores:** en Caja hay «Día de la caja» con un
  selector de fecha (hoy o anterior). Al elegir un día, la caja muestra las
  ventas de ESE día, su fondo y conteo, y el cierre se guarda con esa fecha
  (sin tocar el de hoy). Aviso amarillo mientras no sea hoy; «Hoy» vuelve.

- **Cambiar la fecha de una venta ya subida:** en el detalle de la venta
  (Historial de ventas) hay «Cambiar fecha». Solo cambia la fecha (conserva la
  hora; no toca stock, código ni comisiones). Solo con sesión de cuenta (admin /
  gestor), igual que cancelar. Requiere ejecutar de nuevo `supabase/instalar.sql`
  (función nueva `update_sale_date`).

- **Admin → Operaciones → «Historial de ventas»:** el panel admin no tenía
  historial de ventas. Ahora lista las de TODOS los almacenes (filtro por
  almacén, estado y fechas), con detalle, «Cambiar fecha» y cancelar/reabrir.

- **SQL automático:** nuevo workflow `.github/workflows/supabase-sql.yml`. Cada
  vez que `supabase/instalar.sql` cambia en main, GitHub lo ejecuta en Supabase
  solo (una transacción: si falla, no aplica nada). Requiere el secreto
  `SUPABASE_DB_URL` (instrucciones al inicio del archivo del workflow).

## v5.51.0 — Vuelven las tasas al inicio y el menú ☰ queda limpio (se aclaró el pedido)

- **Aclaración del negocio:** la retirada de la tarjeta «Tasas del día» en
  v5.49.3 fue una mala interpretación del pedido. Lo que había que quitar era
  del **menú ☰** las opciones técnicas, **no** las tasas.
- **Tasas del día RESTAURADAS en el inicio** (views/home.js):
  - Tarjetas USD y EUR en MN (mismo cálculo `getHomeRates` que la cabecera de
    cada almacén) con sus clases originales `.rate-card-usd/.rate-card-eur`.
  - Badge de fuente en cada tarjeta: **real** (elToque/api) o **manual**,
    igual que en el almacén.
  - Chip de frescura junto al título (v5.45.0): «tasa de hace X min», en
    advertencia si pasa de 30 min.
  - El botón «Forzar actualización» sigue debajo de las tasas.
- **Menú ☰ limpio para el personal** — se quitaron las opciones técnicas:
  - «Conexión de datos (Supabase)» (openConexionDialog): la conexión la aporta
    el servidor con js/supabase-config.js; el panel admin sigue teniéndola.
  - «Diagnóstico de equipo (soporte)» (openDiagnosticsDialog).
  - «Rendimiento (velocidad real)» (openTelemetryDialog): las muestras de
    LCP/INP/CLS siguen recogiéndose para el admin (telemetry.js).
  - Quedan: Actualizar tasas · Estado de las tasas · Instalar la app · Tema ·
    Pantalla completa · Forzar actualización.
- **Tests:** nuevos en `tests/home-rates-menu-v551.test.js` (tarjeta de tasas
  restaurada con su CSS, menú sin opciones técnicas, dashboard intacto).
  609 tests en verde.

## v5.50.0 — El lector de venta lee UNA vez y pide la cantidad deseada + lectura más precisa

- **Pedido del negocio:** en la venta, el escáner añadía +1 en CADA lectura
  (`continuous: true`) — un código leído dos veces, o el mismo producto un
  momento de más delante de la cámara, metía unidades de más sin que se notara.
- **Ahora:** el lector de venta lee UNA SOLA VEZ, cierra la cámara y abre el
  diálogo «¿Cuántas unidades?» (`openSaleQtyDialog` en views/sales.js):
  - Stepper grande −/+ y número grande en el centro (se usa con una mano).
  - Botones rápidos 1 · 2 · 3 · 5 · 10 · 12 (`saleQtyChips`): solo los que
    caben en el stock.
  - Total en vivo y tope duro en el stock disponible, descontando lo que ya
    está en la venta («Disponible: 4 · ya en la venta: 10»).
  - Confirmar agrega N de una vez con vibración y aviso «N × Producto
    agregados». Escanear el mismo producto de nuevo reabre el diálogo con el
    stock restante. Escanear sigue disponible tantas veces como se quiera:
    una lectura = un diálogo de cantidad.
- **addProduct (v5.50.0):** acepta `qty` (por defecto 1 — todas las llamadas
  anteriores quedan igual). El tope de stock ahora es
  `(en venta) + qty > stock` ⇒ rechaza; antes solo frenaba de a 1.
- **Calidad de lectura (js/barcode-scanner.js):**
  - Cámara a **1080p** (antes 720p, `ideal` — nunca falla si la cámara no da
    más): códigos más nítidos y lectura a más distancia.
  - **Foco continuo** donde el navegador lo ofrece (Android/Chrome): algunas
    cámaras arrancan con foco único y el código se ve borroso.
  - ZXing: **reintento con la imagen invertida** — códigos claros sobre fondo
    oscuro (etiquetas negras de aceites) ahora salen a la primera; y el tope
    de escala sube de 800 a 1000 px para llegar con más detalle al decodificador.
- **Tests:** nuevos en `tests/sale-scanner-qty-v550.test.js` (clamp del número,
  chips según stock, lectura única, tope de stock con qty>1, mejoras de cámara).
  604 tests en verde. `findProductByCode` sigue en js/sales-stats.js, junto a
  los nuevos helpers puros `clampSaleQty` y `saleQtyChips`.

## v5.49.3 — El lector de códigos ya se puede usar en «Nuevo / Editar producto» + inicio sin tarjeta de tasas

- **Bug del escáner (reportado por el negocio):** al abrir el lector desde el
  formulario de producto se quedaba por DETRÁS del formulario y no dejaba usarlo.
  Motivo real: desde v5.39.4 los modales de la app son `<dialog>` nativos abiertos
  con `showModal()`, que viven en la «top layer» del navegador — un plano que está
  POR ENCIMA de cualquier z-index. El escáner seguía siendo un `<div>` con
  `z-index: 3000`: ningún z-index puede ganarle a la top layer, así que el
  formulario siempre lo tapaba. El mismo bug afectaba al escáner del catálogo de
  venta (se abre dentro de un modal); el de Almacén funcionaba por suerte porque
  no está dentro de un modal.
- **Arreglo:** el escáner (`js/barcode-scanner.js`) es ahora también un
  `<dialog>` nativo y se muestra con `showModal()` — entra en la misma top layer,
  y la última que se abre siempre queda delante del modal que lo llamó (producto,
  catálogo de venta…). Navegadores viejos sin `showModal()` y jsdom (tests) usan
  el mismo fallback con atributo `open` que ya tenía `ui.js`. Escape cierra solo
  el escáner: keydown (como antes) + evento `cancel` del dialog + `close` por si
  el navegador lo cierra nativamente (en los tres casos la cámara se apaga y se
  limpia una sola vez).
- **CSS:** `dialog.scanner-overlay` resetea el estilo UA del dialog
  (`margin/border/padding/max-width/max-height`) y `::backdrop` en negro — sin el
  reset, el `margin: auto` del UA junto con `inset: 0` encogía la caja y el video
  no habría ocupado la pantalla. Mismo patrón que `dialog.modal-overlay`.
- **Inicio:** se quitó la tarjeta «Tasas del día» (pedida por el negocio: esos
  datos no aportan en el inicio). En su lugar queda SOLO el botón
  «Forzar actualización», que recarga la app con la última versión publicada
  (limpia cachés y SW; mismo `data-force-update` que el botón del menú ☰).
  Las tasas no desaparecen del negocio: se ven en la cabecera de cada almacén
  (dashboard) y se sincronizan/consultan desde el menú ☰ («Actualizar tasas del
  día», «Estado de las tasas»).
- **Conversor retirado:** el conversor USD/EUR/MN solo se abría desde esa
  tarjeta (botón «Convertir» o tocando una tasa), así que se retiró con ella
  (`openConverter` y su cableado, más `getRateConfig()/_rateMarkup` que solo
  alimentaban la nota de margen visible para admin en la tarjeta).
- **Tests:** `product-dialog.test.js` ya mockeaba el escáner (sin cambios);
  versión sincronizada en los 4 sitios con `scripts/bump-version.mjs 5.49.3`.

## v5.49.2 — Corrección: «Reiniciar datos» fallaba en tablas uuid

- **Bug:** el borrado usaba `.delete().neq("id", null)`. PostgREST lo envía como
  la cadena `"null"`: en columnas `text` borraba todo por casualidad, pero en
  columnas `uuid` fallaba con `invalid input syntax for type uuid: "null"`
  (primer fallo visible: `card_movements`). Solo `sales`, `commission_payouts`
  y `seller_payouts` tienen `id text`; las otras 9 tablas son uuid.
- **Arreglo:** `.delete().not("id", "is", null)` (`id IS NOT NULL`), válido para
  ambos tipos de id.
- **Tests:** el mock aceptaba `neq()` con cualquier argumento y por eso no lo
  detectó; ahora exige `not("id","is",null)`. Nuevo test del mensaje de fallo parcial.
- **Fallo parcial:** si el borrado se corta a mitad (no hay transacción), el error
  ahora lista qué tablas ya se borraron.
- **Texto:** «esta computadora» → «este dispositivo» (la app se usa en móviles).
- **Tarjetas, trazabilidad:** `card_movements.sale_id` es `text` desde v3, pero el
  cliente lo anulaba (`nullIfNotUuid`), así que ningún movimiento quedaba ligado a su
  venta. Ahora se envía `sale.id`. Si la base es antigua y la columna aún es uuid
  (22P02), reintenta sin el vínculo.
- **Tarjetas, idempotencia:** nuevo índice único `uq_card_movements_sale_once`
  (`sale_id` donde tipo SALE). Un reintento tras perder la respuesta de red ya no
  duplica el saldo de la tarjeta; el 23505 se trata como éxito. Correr `instalar.sql`
  (o solo ese `create unique index`) en Supabase.

## v5.49.0 (2026-11-30) — Nuevo: «Reiniciar datos» en Administración para empezar de cero

> Una opción que el negocio pidió explícitamente: borrar TODAS las ventas,
> comisiones, traspasos y demás datos de operación para empezar un período
> limpio, sin tocar la configuración. Está en **Admin → Configuración →
> Reiniciar datos** y lleva cuatro candados:

- **Copia obligatoria antes de borrar:** el botón grande primero genera y
  DESCARGA un Excel completo (todo el esquema, desde el principio) y solo
  después borra. Si la copia no se puede generar (sin conexión), no borra nada.
- **Confirmación escrita:** hay que marcar los grupos que se borran, escribir
  la palabra BORRAR y aceptar la casilla de irreversible.
- **Grupos separados:** ventas y cierres de caja · comisiones y pagos ·
  tarjetas de cobro (DESmarcado por defecto: borra saldos que los clientes
  deben) · traspasos y movimientos de inventario · reportes de errores y
  telemetría. Cada grupo muestra cuántas filas tiene. El stock ACTUAL,
  productos, usuarios, gestores, almacenes, tasas y ajustes NO se tocan.
- **Orden seguro por claves foráneas:** primero liquidaciones, movimientos y
  cierres; después ventas y tarjetas (probado en tests con un Supabase
  simulado: si una tabla falla, no se toca la siguiente y el error explica
  qué hacer).

- **SQL de una sola vez para bases viejas:** 5 tablas no tenían policy de
  borrado (daily_closures, transfer_requests, stock_movements, web_vitals,
  pin_attempts). Nueva `supabase/reinicio-datos-v549.sql` para pegar una vez
  en bases instaladas antes de esta versión (el panel muestra el SQL para
  copiar con un botón). `instalar.sql` ya lo lleva integrado para bases
  nuevas. Solo el admin borra.
- **La cola offline local también se vacía** tras el borrado (nuevo
  clearQueue en offline-queue.js), para que este equipo no quede con ventas
  pendientes que ya no existen en la base.
- Tests: 16 nuevos en tests/data-reset-v549.test.js (grupos, orden, RLS
  simulado, confirmación). Suite completa: **590 tests en verde (71
  archivos) + ESLint 0 errores**.
- Módulos: js/data-reset.js (lógica) y js/views/data-reset-admin.js (panel),
  con precache por rol admin.

## v5.48.0 (2026-11-30) — Fase 3 del plan: carga diferida de vistas · precache por rol · pruebas para los módulos sin red · rutas legacy con decisión escrita · cierre de la auditoría WCAG

### Cierre de las TRES fases del plan (revisión final, mismo día)

Al releer el plan completo contra el código entregado quedaron dos brechas
de la Fase 1/3, cerradas en esta misma versión:

- **ESLint por fin corre y bloquea en el CI** (tarea 1 de la Fase 1 pedía
  «vitest Y eslint obligatorios»: desde v5.46 solo vitest podía correr —
  eslint 9 estaba declarado pero sin configuración flat no arrancaba).
  Nuevo `eslint.config.js` con reglas de ERROR solo para roturas reales
  (variable indefinida, claves duplicadas, código inalcanzable) y avisos
  para higiene. Pasos nuevos en `tests.yml` y en el job de tests del
  `version-bump.yml`. Estado: 0 errores, 197 avisos de higiene. De paso
  salió un botón muerto del dashboard (un `false ? … : ''` del header).
- **Test para diagnostics** (tarea 13 de la Fase 3 decía «db.js, sales-stats
  y diagnostics»: db.js quedó cubierto en db-offline-v548.test.js y
  sales-stats ya tenía closure-stats/closures-report — faltaba el
  diagnóstico de equipo). Nuevo tests/diagnostics-v548.test.js:
  collectDiagnostics reúne el estado sin explotar y formatReport produce
  texto copiable sin «undefined» ni «NaN».
- Suite tras el cierre: **574 tests en verde (70 archivos) + ESLint 0
  errores**. La versión de la app no cambia (el runtime es idéntico): no
  hay re-estampado de caché para los equipos.

> La Fase 3 completa (rendimiento y deuda técnica) con medición en la mano:
> (1) el teléfono del vendedor YA NO descarga el código de administración al
> arrancar — cada vista se trae su módulo al abrir; (2) el precache se
> recortó y ahora se completa POR ROL al iniciar sesión, con prueba de modo
> avión por vista en la suite; (3) db.js —que «vuela sin red»— por fin tiene
> pruebas, y encontraron un bug real de cobro; (4) las rutas legacy de sync
> tienen decisión escrita por ruta con fecha de caducidad
> (docs/LEGACY-SYNC.md); (5) la auditoría WCAG cierra: protocolo de lector
> de pantalla con acta de ejecución y los Web Vitals acumulados se leen POR
> VERSIÓN en el panel. Suite: 67 archivos / 571 tests en verde (+39).

### 1) Carga diferida de vistas (lazy-load)

- **Dashboard del vendedor**: las 10 vistas de pestaña (ventas, inventario,
  estado del equipo, historial, gestores, comisiones, transferencias,
  catálogo, usuarios, ajustes) pasaron a IMPORT DINÁMICO — cada una trae su
  módulo al abrir. El core estático bajó de ~60 a ~49 módulos: el arranque
  ya no descarga users/settings/managers/etc.
- **El interior del almacén (venta por PIN) sigue ESTÁTICO** a propósito:
  es la pantalla que debe abrir al instante, con o sin conexión.
- **admin.html**: sus paneles externos (ajustes, diálogo de producto,
  venta mayorista, copia de seguridad, errores) también van por import
  dinámico. Los paneles internos de admin.js quedan monolíticos — decisión
  documentada: admin.html solo lo abren 1-2 dispositivos y el precache por
  rol lo cubre; partir admin.js (5.800 líneas) se evaluará aparte.
- Guard de generación en ambos renders: si el usuario cambia de sección
  mientras llega el módulo, el render viejo no pisa el nuevo. Un fallo de
  import avisa a la red de errores y ofrece reintentar.

### 2) Precache por rol (una sola fuente de verdad)

- Nuevo **js/precache-plan.js**: CORE (el grafo estático de app.js +
  admin-app.js, se precachea al instalar) + listas POR ROL (admin, gestor,
  vendedor, warehouse, empleado_pin) con cada vista y sus dependencias
  transitivas. sw.js importa el plan; la app avisa al SW con las vistas del
  rol al arrancar, al iniciar sesión y al montar el dashboard (cubre
  sesiones PIN).
- El precache de instalación pasó de ~100 archivos al casco + core; el rol
  completa lo suyo al entrar. Todo lo no listado se guarda solo la primera
  vez que se usa (el SW rellena la caché en cada fetch, como ya hacía).
- **Modo avión verificado por la suite** (tests/sw-precache.test.js): cada
  módulo alcanzable (imports estáticos Y dinámicos) está en core ∪ alguna
  lista de rol, y cada rol tiene SUS vistas y dependencias en SU lista.

### 3) Pruebas para los módulos que vuelan sin red (db.js) — y un bug real corregido

- Nuevo tests/db-offline-v548.test.js: db.js con Supabase mockeado. Valida
  de extremo a extremo el **modo manual de tasas** (cobra 460+10 aunque
  exista una última del API), los valores de fábrica/en muestra nunca se
  cobran, el fallback manual ya con margen, saveRateConfig guarda
  force_manual y JAMÁS el token junto a la config, y los espejos offline.
- **Bug encontrado y corregido** (getTodayRates, rama «última tasa del
  API»): una base nueva podía quedar con los valores de MUESTRA (305/332)
  guardados como si fueran la última tasa real y cobrar 315 MN por USD —
  la rama de tasa.json filtraba esto desde v5.39, esta otra no. Ahora las
  dos ramas filtran y el test lo vigila.

### 4) Rutas legacy de sincronización: decisión escrita por ruta

- Nuevo **docs/LEGACY-SYNC.md** — la tabla de decisiones que pedía el plan:
  - Migración de la cola vieja (pre-v5.13): SE MANTIENE, caduca el 30/6/2027
    (`LEGACY_IMPORT_UNTIL` — por si un equipo abre la app muy tarde).
  - Subida por fases (bases sin la RPC register_sale): SE MANTIENE con
    caducidad 30/6/2027 (`LEGACY_PHASES_UNTIL`); después la venta queda
    «para revisar» con motivo claro y toca ejecutar instalar.sql.
  - Mensaje del SW «reintentar una venta suelta»: ELIMINADO (la cola entera
    se sube con flush-queue).
  - Alias syncElToqueRates y el espejo localStorage: se mantienen sin plazo,
    documentados. Con lista de qué hacer en julio de 2027.

### 5) Cierre de la auditoría de accesibilidad

- El protocolo de lector de pantalla (docs/protocolo-lector-pantalla.md,
  VoiceOver/TalkBack/NVDA, casos C1–C4) tenía su parte manual abierta: ahora
  tiene **§5 Registro de ejecución** — el acta para que el dueño la firme
  con fecha, equipo y hallazgos. La auditoría registra el estado al cierre.
- Los **Web Vitals acumulados desde v5.40 ya se leen POR VERSIÓN**: el
  panel Admin → Errores suma la tarjeta «Rendimiento de campo» con el p75
  de LCP/INP/CLS agrupado por build (getP75ByBuild) — la comparación
  «antes/después» del lazy-load que pedía el plan, con datos reales de los
  equipos, no de laboratorio. (El p75 global ya estaba en el inicio admin.)

### Pruebas (571 en verde, +39)

- `tests/precache-plan-v548.test.js` (11): lazy en dashboard y admin,
  interior estático, guard, plan sin duplicados, aviso al SW.
- `tests/sw-precache.test.js` (9, reescrito): grafo estático ⊆ core; grafo
  dinámico ⊆ core ∪ roles; modo avión POR ROL.
- `tests/db-offline-v548.test.js` (8): el modo manual y los espejos, con el
  bug de los 315 MN corregido.
- `tests/legacy-sync-v548.test.js` (8): caducidades, documento de decisiones.
- `tests/wcag-vitals-v548.test.js` (6): acta del protocolo y p75 por versión.
- sw.js no precachea ya las vistas una por una (lo hace el plan por rol).

## v5.47.0 (2026-11-30) — Fase 2 del plan: errores que llegan al admin · backup semanal automático · salida para ventas bloqueadas · cola a IndexedDB · tasa manual USD/EUR que SÍ se usa

> Las 4 tareas de la Fase 2 (fiabilidad y recuperación) más el pedido directo
> del negocio: (1) los errores de JavaScript de cada equipo SUBEN a Supabase
> y el admin los ve en un panel nuevo con frecuencia y versión; (2) GitHub
> Actions genera un volcado completo cada domingo y avisa por Telegram en
> éxito y en fallo, con script de restauración incluido; (3) las ventas
> «para revisar» por fin tienen SALIDA desde el modal (reintentar una o
> todas, sin perder la idempotencia); (4) la cola offline deja de depender
> de localStorage (que el navegador puede vaciar) y vive en IndexedDB con
> espejo; (5) Admin → Tasas permite fijar la tasa manual USD y EUR y activar
> «usar ESTAS tasas aunque elToque responda». Suite: 65 archivos / 532 tests
> en verde (35 tests nuevos).

### 0) Tasa manual USD y EUR en Admin → Tasas (pedido del negocio)

- La vista ya tenía los campos «USD/EUR manual» pero SOLO servían de último
  recurso (si elToque nunca había respondido). Ahora hay un interruptor
  **«Usar ESTAS tasas aunque elToque responda (modo manual)»**
  (`rate_config.force_manual`, columna nueva en el SQL).
- Activado: la app cobra con esas tasas (con el margen de siempre aplicado
  por encima, igual que con la del API), y «Guardar» publica las filas al
  instante para que los equipos no esperen su refresco. Desactivado:
  comportamiento de siempre.
- La tarjeta muestra una VISTA PREVIA viva («1 USD = X MN · 1 EUR = Y MN»)
  recalculada al escribir. Los valores de fábrica (320/345) o vacíos se
  guardan como NULL: nunca se cobra con un ejemplo.
- Motor (todo en `js/rate-mode.js`, puro y probado): `getTodayRates`,
  `ensureMnRate`, el refresco por suscripción y `syncRatesFromElToque`
  respetan el modo manual; `tasa.json` deja de tapar la tasa fijada a mano.
- SQL: `alter table public.rate_config add column if not exists force_manual
  ...` + grant por columnas (v5.32 lee la tabla columna a columna). EJECUTAR
  el `instalar.sql` actualizado en Supabase.

### 1) Errores de JavaScript → Supabase (panel Admin → Errores)

- Nuevo: `js/error-report.js` encola los fallos (runtime y promesas) y los
  sube POR LOTES a la tabla nueva `public.error_log` — solo al tener
  conexión, con reintento, y SIN molestar jamás al flujo de venta. Viajan
  versión, hash del build, archivo:línea y un User-Agent corto; los datos
  de venta NO viajan por aquí.
- RLS: insertar puede cualquiera (los errores pasan antes de iniciar
  sesión); leer y borrar SOLO el admin.
- Panel nuevo **Configuración → Errores**: agrupa por mensaje+versión,
  cuenta cuántas veces y en cuántos equipos salió, filtra por versión y
  borra lo viejo (>30 días). Antes: «la app se queda rara» por teléfono;
  ahora el panel dice qué falla y desde cuándo.
- Lo PENDIENTE DE SUBIR nunca se pierde: si el equipo está sin conexión, los
  errores esperan en el equipo (tope 100) y salen al volver.

### 2) Backup semanal automático (Actions → Supabase Storage)

- Nuevo workflow `backup-semanal.yml`: domingos 08:00 UTC (y a demanda).
  Con los MISMOS secretos que la tasa (`SUPABASE_URL` +
  `SUPABASE_SERVICE_ROLE_KEY`) exporta TODAS las tablas, quita los PIN en
  claro y el token de elToque (los pares salt/hash SÍ viajan, para que los
  logins por PIN sobrevivan a una restauración) y sube el JSON con fecha al
  bucket privado «backups» de Supabase + artefacto de Actions (90 días).
- **Aviso de Telegram en ÉXITO y en FALLO**: el admin sabe que la copia
  salió — la «salud de las copias» del plan.
- Restauración ensayable: `node scripts/restaurar-backup.mjs <archivo.json>`
  (upsert idempotente en orden de dependencias; instrucciones de ensayo en
  entorno limpio dentro del propio script).

### 3) Salida para las ventas «para revisar» (desde el modal)

- Antes una venta bloqueada quedaba congelada PARA SIEMPRE: no se subía, no
  aparecía en las listas y su única salida era descartarla.
- Ahora el modal «Ventas en espera» ofrece **Reintentar** por venta y
  **«Reintentar las N bloqueadas»**: limpia el bloqueo y sube enseguida.
  El clientRef NO cambia, así la RPC idempotente evita duplicados aunque la
  venta hubiera llegado a medias al servidor. Copiar detalle y Descartar
  siguen ahí (Descartar ahora es la SEGUNDA opción, no la única).

### 4) Cola offline en IndexedDB (menos dependencia del navegador)

- La cola vive en **memoria + IndexedDB**; localStorage queda de ESPEJO
  (para el modo avión inmediato y las otras pestañas). Por qué: localStorage
  lo puede vaciar el navegador (Safari con poca memoria) y se llena con
  5 MB — IndexedDB no y aguanta mucho más.
- Si localStorage se queda sin espacio, con IndexedDB disponible la venta
  NO se pierde (antes saltaba QuotaExceeded y la venta no se guardaba).
- Arranque: `initQueueStorage()` (app y admin) hidrata desde IndexedDB y
  MEZCLA sin duplicar con lo que quedó en localStorage — la clave vieja
  NUNCA se borra (mitigación del plan). Sin IndexedDB (navegadores viejos)
  todo funciona exactamente igual que siempre.

### Pruebas (532 en verde, +35)

- `tests/manual-rate-v547.test.js`: helpers del modo manual, fábrica≠real,
  margen aplicado, y el cableado (SQL, db.js, interruptor en la UI).
- `tests/offline-sync-v547.test.js`: reintento individual y masivo de
  bloqueadas, clientRef intacto, descarte sigue funcionando.
- `tests/offline-queue-idb-v547.test.js`: hidratación desde IndexedDB,
  mezcla sin duplicar, venta salvada con localStorage lleno, contrato viejo
  preservado sin IndexedDB.
- `tests/error-report-v547.test.js`: cola de subida, lotes de 20, fallo
  conservado para reintentar, RLS de error_log, panel en el menú.
- `tests/backup-semanal-v547.test.js`: secretos fuera del volcado, orden de
  restauración, workflow con cron/artefacto/Telegram, script idempotente.
- `sw.js` precachea los 2 módulos nuevos (el test de precache lo vigila).

## v5.46.0 (2026-11-30) — Fase 1 del plan de mejoras: tests obligatorios en el CI · tasa vigilada también cuando falla · tasas solo admin · adiós al PIN 2025 · backup con el esquema completo

> Las 5 tareas de la Fase 1 del plan (el que cierra los 4 riesgos graves del
> análisis): (1) los 477 tests corren en CADA push y el bump de versión queda
> bloqueado si algo falla; (2) si el workflow de la tasa falla, avisa por
> Telegram aunque la tasa no cambie; (3) la tabla `rates` solo la escribe un
> admin; (4) el PIN de fábrica 2025 desaparece de la base y de la UI; (5) la
> copia de seguridad pasa de 8 a 18 hojas y una base nueva se reconstruye
> entera. Suite: 60 archivos / 497 tests en verde, con 2 archivos nuevos que
> vigilan que nada de esto se deshaga.

### 1) Puerta de calidad en el CI (antes un push roto se desplegaba igual)

- Nuevo `.github/workflows/tests.yml`: `npm ci` + `npx vitest run` en cada
  push (cualquier rama) y en cada PR.
- `version-bump.yml` ahora tiene un job `tests` DELANTE del `stamp`: si un
  test falla, el bump no corre y la versión no se publica. El log muestra qué
  falló.
- Bypass documentado para urgencias: Actions → «Versión y hash de build» →
  Run workflow (manual) salta los tests a propósito (`workflow_dispatch`).

### 2) El workflow de la tasa avisa cuando falla (antes fallaba en silencio)

- `tasa-eltoque.yml` gana un paso `if: failure()` que manda un mensaje a
  Telegram con el enlace al log. Antes el script solo avisaba cuando la tasa
  CAMBIABA: si elToque se caía un sábado, nadie se enteraba hasta ver el chip
  ámbar en la app.
- Si los secretos de Telegram no están configurados, el paso lo registra y
  continúa sin fallar.

### 3) La tabla `rates` solo la escribe un admin (en Supabase)

- `supabase/instalar.sql`: las policies `rates_write_authed` /
  `rates_update_authed` (que dejaban escribir a CUALQUIER usuario activo,
  margen del pago mixto incluido) pasan a `rates_write_admin` /
  `rates_update_admin` con `public.is_admin()`.
- El flujo real no cambia: la sincronización automática escribe con
  service_role (salta RLS) y la tasa manual se fija desde Admin → Tasas. El
  botón «Actualizar tasas del día» del vendedor siempre fue de solo lectura
  (usa el alias legacy sin escritura) — verificado antes de tocar la policy.
- Para bases YA EXISTENTES: sección nueva al final del SQL (idempotente, se
  puede volver a ejecutar) que re-crea las policies. Recordatorio: ejecutar
  el SQL actualizado en Supabase.

### 4) El PIN 2025 deja de existir como valor de fábrica

- SQL: `settings.pin_code` nace SIN default y nullable. En bases nuevas la
  fila global no trae PIN trivial; en las existentes la migración hace
  `drop not null` (los PIN ya guardados NO se tocan, para no dejar a nadie
  fuera). Incluye UPDATE opcional comentado para rotar el global si una base
  sigue con 2025.
- `js/db.js`: `getSettingsAdmin` ya NO simula '2025' cuando el global está
  vacío — el panel muestra el campo vacío y el admin elige uno de verdad.
  (La variante anónima conserva el fallback offline para no romper el modo
  sin conexión.)
- UI: Ajustes ya no anuncia «PIN por defecto: 2025»; el diálogo de almacén
  ya no usa placeholder 2025 y explica que vacío = usa el PIN global; los dos
  diálogos (cambiar PIN y alta/edición de almacén, incluido el del vendedor 2)
  RECHAZAN el PIN 2025 con un aviso claro.

### 5) Copia de seguridad con el esquema completo (8 → 18 hojas)

- Nuevo `listBackupExtras()` en `js/db.js`: usuarios, ajustes (SIN pin_code /
  pin_salt / pin_hash), tasas, config de tasas (SIN api_token), tarjetas
  (con last4, nunca el número completo), movimientos de tarjeta, traspasos,
  solicitudes de traspaso, pagos de gestores y pagos de vendedores. Cada
  tabla falla SOLO: si una no está disponible, su hoja sale con cabecera y
  el resto del backup se genera igual.
- `js/backup.js`: 10 hojas nuevas (Usuarios, Ajustes, Tasas, Config tasas,
  Tarjetas, Movimientos de tarjeta, Traspasos, Solicitudes traspaso, Pagos
  gestores, Pagos vendedores) y el Resumen cuenta el esquema nuevo.
- `js/views/backup-admin.js`: descarga las 18 hojas y el texto del panel lo
  explica. Con esto la restauración en entorno limpio reconstruye usuarios,
  roles, márgenes, traspasos y comisiones — no solo ventas y stock.

### Pruebas (497 en verde)

- Nuevo `tests/backup-full-v546.test.js`: las 18 hojas, el mapeo de cada una,
  ausencia de PIN/token en la copia y compatibilidad hacia atrás (sin datos
  nuevos, hojas con cabecera sola).
- Nuevo `tests/hardening-v546.test.js`: vigila que nadie reintroduzca el
  default '2025', la escritura de tasas sin admin, la puerta de tests del CI
  o el aviso de fallo de la tasa. Lee el SQL y los workflows como texto.
- `tests/backup-v534.test.js` actualizado a la lista de hojas nueva.

## v5.45.0 (2026-11-30) — Soporte: versión y hash en el pie · CI que estampa el build · tasa viva en el cobro · aviso de versión nueva

> Cinco pedidos del usuario en una versión: (1) pie con versión,
> «actualizada hace X min» y «Forzar actualización»; (2) workflow de
> GitHub Actions que sube la versión y estampa el hash del commit en
> sw.js en cada push; (3) resto en MN en el pago mixto calculado SIEMPRE
> con la tasa del día más el recargo +10/+20; (4) indicador de la edad
> de la tasa y aviso al admin si pasa de 30 min; (5) aviso a todos los
> equipos cuando hay versión nueva y alguien sigue en la anterior, sobre
> el estado del equipo que ya existía. Extra propio: «Diagnóstico de
> equipo» (una pantalla con todo lo que soporte necesita). Nuevos módulos:
> `js/build-info.js`, `js/rate-age.js`, `js/diagnostics.js`,
> `js/components/update-notice.js`; tests `tests/rate-age.test.js`,
> `tests/build-info.test.js`, `tests/update-notice.test.js`.

- **Pie con versión, hash y edad** (`js/build-info.js` + `home.js` +
  `dashboard.js`): el menú de inicio y el drawer muestran
  `v5.45.0 (a1b2c3d) · actualizada hace 12 min`. El sello se guarda en
  localStorage al arrancar (`touchBuildInfo()` en `app.js` y
  `admin-app.js`): cuando la versión o el hash cambian, empieza a contar
  de cero. El botón del pie pasa a llamarse **«Forzar actualización»**
  (ya existía como `data-force-update` → borra cachés de app y recarga
  con todo fresco; sin tocar la caché de datos ni la cola de ventas).
- **CI: versión + hash automáticos** (`.github/workflows/version-bump.yml`
  + `scripts/bump-version.mjs --auto`): en cada push a main el workflow
  sube el patch (5.44.0 → 5.44.1 → …) en package.json, js/version.js,
  sw.js y los `?v=` de los CSS, y estampa el hash corto del commit en
  `APP_HASH`/`SW_HASH`. Así sw.js cambia de bytes en CADA push aunque la
  versión no suba, y todos los navegadores detectan el service worker
  nuevo sin editar nada a mano. El commit del bot termina en `[skip ci]`
  (no hay bucle) y `tasa.json`/docs están fuera (`paths-ignore`).
  A mano sigue disponible: `npm run bump -- 5.46.0` y Run workflow con
  patch/minor/major.
- **Resto en MN con la tasa viva** (`sales.js`): la pantalla de ventas
  ahora se suscribe a las tasas (`subscribeRates`). Si el workflow publica
  una tasa nueva mientras se cobra, el resto en MN se recalcula al
  instante con la tasa del día MÁS el recargo elegido (+10/+20, como
  antes). Si el vendedor escribió el MN a mano (`mnTouched`), su número
  manda — pero el hint se repinta para que se vea la tasa nueva. El chip
  junto a «1 USD = X MN» muestra la edad de la tasa.
- **Edad de la tasa + aviso al admin** (`js/rate-age.js`): la tasa se
  publica cada 15 min, así que **más de 30 min sin novedad = sospecha de
  fallo**. El chip es verde ≤ 30 min y ámbar por encima; un vigilante
  (arranca en app y admin) avisa al admin con un toast, máximo 1 vez por
  hora, solo cuando la fila de MN viene de elToque/API (una tasa fijada
  a mano es una decisión, no un fallo). «Estado de las tasas» añade la
  línea «Ciclo automático (15 min)» con el mismo chip.
- **Aviso de versión nueva en todos los equipos** (`update-banner.js` +
  `js/components/update-notice.js` + `team-status.js`): la detección que
  ya existía (SW en espera / version.js remoto) ahora PUBLICA su estado
  (`getUpdateState`/`subscribeUpdateState`, recordado en localStorage).
  Mientras un equipo corra una versión vieja se ve: la pill fija abajo a
  la izquierda «Nueva versión 5.45.1 · este equipo sigue en 5.44.0 ·
  detectada hace 12 min» (app Y admin), el pie del menú/drawer, y la
  tarjeta **«Versión de la app»** en «Estado del equipo» con botón
  «Actualizar ahora» (respeta la venta a medias, igual que siempre).
  Cuando el equipo queda al día, el estado se limpia solo.
- **«Diagnóstico de equipo» (idea propia)** (`js/diagnostics.js`): en el
  menú de inicio y en el drawer, para soporte. Reúne en una pantalla — y
  en un texto copiable para pegar en el chat — la versión/hash/edad del
  build, si hay actualización pendiente, edad y fuente de la tasa,
  conexión, modo demo/producción, estado del service worker, ventas sin
  subir, última subida correcta, último error y si la memoria del
  navegador está llena. Todo local: funciona también sin conexión.

## v5.43.0 (2026-11-29) — Interior del almacén: tasas en la cabecera · botón «Comisión» · monedas resaltadas

> Implementa el diseño elegido por el usuario (propuesta 6 del preview
> `preview-inicio-5-disenos.html`): las tasas del día viven en la misma
> tarjeta del nombre del almacén, la comisión del vendedor pasa de texto
> a botón, y los valores por moneda se resaltan. Suite 448/448.

- **Tasas en la cabecera del almacén** (`dashboard.js` + `mobile-ux.css`):
  bajo el nombre y «En línea» hay dos chips compactos — `USD 440.00 [real]`
  y `EUR 470.00 [manual]` — con el MISMO cálculo que el inicio
  (`getHomeRates`, ahora exportada desde `home.js`). El badge dice «real»
  (esmeralda) cuando la tasa viene de la API/elToque y «manual» (ámbar)
  cuando se fijó a mano; sin tasa muestra «—». Estilos para el tema
  oscuro-color y para el tema sobrio claro/oscuro.
- **Botón «Comisión»** (`warehouse-interior.js`): donde decía
  «gana el vendedor USD … + MN …» (texto plano) ahora hay un botón con
  degradado esmeralda, icono de billetera y chevron — `Comisión USD X + MN Y`
  — que abre la sección Caja (donde está la tarjeta de ganancias del mes).
  Pruebas actualizadas (`warehouse-summary-earnings.test.js`, 4 escenarios
  incl. sin ventas → USD 0.00).
- **Valores por moneda resaltados**: los totales USD/MN/EUR del resumen
  pasan de texto plano a chips con fondo tintado, cifra grande en
  condensada y badge con el número de ventas — tal como pidió el usuario
  («resalta un poco más esos valores de ahí abajo»).
- **Verificado en la app real**: modo demo (Víbora) a 375 px — cabecera con
  chips, botón Comisión y chips de moneda renderizando como el diseño;
  service worker purgado para servir el código nuevo.

## v5.42.1 (2026-11-28) — SQL: «created_at is ambiguous» en consultas-web-vitals

> El usuario ejecutó `supabase/consultas-web-vitals.sql` en el SQL Editor
> y la consulta 6 falló: `ERROR 42702: column reference "created_at" is
> ambiguous`. Corrección de 2 líneas; sin cambios de código. Suite 447/447.

- **La causa:** la consulta 6 (participación del equipo) une
  `public.web_vitals` con `auth.users`, y **las dos tablas tienen
  `created_at`** — el `min(created_at)`/`max(created_at)` sin prefijo no
  sabe de cuál tomar y PostgreSQL rechaza la consulta.
- **El arreglo:** calificado como `min(w.created_at)` / `max(w.created_at)`
  — la fecha de las **muestras** de telemetría, que es lo que queríamos ver
  (no la fecha de creación de la cuenta del usuario).
- **Escaneado el resto:** las consultas 1-5 son de una sola tabla (sin
  ambigüedad posible) y ningún otro `.sql` del proyecto tiene el mismo
  patrón. Verificado además contra la BD real vía REST que `web_vitals`
  existe y responde con todas las columnas que usa el archivo
  (`metric, value, view, build, rating, created_at, user_id`).
- **Para el usuario:** vuelve a copiar en el SQL Editor SOLO la consulta 6
  (o el archivo completo) — ahora ejecuta sin error. Las consultas siguen
  siendo de solo lectura; si ya habías pegado el archivo viejo, reemplázalo.

## v5.42.0 (2026-11-28) — Comisión en USD o MN · gestores separados · detalle de traspasos

> Tres pedidos del usuario en uno: (1) poder poner la comisión del vendedor
> en USD o MN, (2) comisiones de gestores con USD y MN separados, (3) el
> detalle completo del traspaso al tocar la notificación, con descuento y
> suma de stock al confirmar. Cambian `vendor-rule.js`, `admin.js`,
> `commissions.js`, `product-dialog.js`, `db.js`; entran
> `tests/vendor-rule-currency.test.js` y `tests/gestor-commissions-format.test.js`.
> Suite 447/447 (+8). Sin SQL nuevo (la moneda de la regla va dentro del
> jsonb `vendor_sale_rule`; el detalle del traspaso usa tablas existentes).

- **1 · Comisión por venta en USD o MN** (`Admin → Comisiones vendedores`):
  la regla «cuánto gana el vendedor por cada venta» ahora tiene selector de
  **Moneda (USD/MN)** — los 3 montos (venta desde / gana / si es menos) van
  en esa moneda. La comisión viaja con su moneda en los ítems de la venta y
  las ganancias la muestran etiquetada («MN 15.00»). Reglas viejas sin
  moneda guardada siguen en USD: nada cambia hasta que la edites.
  Además, en el producto («Comisión propia del vendedor») el selector
  USD/MN ya arranca en **MN** cuando no hay nada guardado — antes la UI
  mostraba USD pero el cálculo interpretaba MN (mentía).
- **2 · Gestores con USD y MN separados** (`Admin → Comisiones`): fuera los
  símbolos ₱/$ — cada monto con su etiqueta («USD 15.00», «MN 800.00»),
  tarjetas de totales con `USD X + MN Y`, y **fuera el total fundido** que
  convertía MN a USD con la tasa del día en el pie de la tabla. Las
  columnas separadas por moneda ya existían; ahora son legibles y honestas.
- **3 · Traspasos con detalle completo**: la notificación al admin ya
  existía (beep + banner + badge + notificación del sistema, v5.6.0) —
  ahora **«Ver detalle»** abre un modal con TODO: código, estado, producto
  y cantidad, **de dónde se retira → para dónde se entrega** (nombres y
  códigos), quién la pidió, fecha y hora, nota, y el **stock actual del
  producto en origen y destino** (en vivo). Aprobar/Rechazar desde el mismo
  modal. Las tarjetas del panel Transferencias y las filas del dashboard
  también abren el detalle al tocarlas. **El stock ya se movía al aprobar**
  (descuenta del origen y suma al destino vía RPC atómica, v5.5.0) — y
  ahora también funciona en modo demo (antes quedaba congelado).
- **Verificación:** 8 tests nuevos (moneda de la regla: normalización,
  etiquetas, ítems con `vendorSaleCommissionCurrency: "MN"` y lectura en
  ganancias; formato de gestores montando la vista real: etiquetas, sin ₱,
  pie sin conversión); suite 447/447; arranque limpio en navegador con
  labels correctos en vivo («Venta desde MN 700.00 → MN 40.00 …»).

## v5.41.1 (2026-11-28) — Ganancias sin «₱»: montos etiquetados «USD» y «MN», separados

> A pedido del usuario: en los importes de ganancias del vendedor, fuera el
> símbolo ₱ — cada moneda sale con su etiqueta y por separado. Cambian
> `seller-earnings.js` y `version.js`; tests actualizados. Suite 439/439.
> Sin SQL nuevo.

- **Nuevo formato de importes (`moneyPair`/`amountBlock`):**
  «USD 3.00 + MN 1,250.00» — USD primero, cada moneda con su etiqueta
  explícita, sin símbolos ₱/$/€ mezclados.
- **Sin placeholder falso:** comisiones solo en USD muestran «USD 3.00»
  (antes: «₱0.00 + $3.00» — el ₱0.00 era un remanente que confundía).
  Sin ventas ni comisión configurada → «USD 0.00».
- **Afecta en bien:** la línea «gana el vendedor» del resumen del almacén,
  la tarjeta «Lo que llevas ganado» (importe grande, «Hoy:», «Mes pasado:»,
  pendientes «por confirmar» y el detalle por producto), y el panel de
  pagos del admin (usa el mismo `moneyPair`). El RESTO de la app (cobros,
  caja, conversor, ventas por moneda) mantiene sus símbolos ₱/$/€ de
  siempre — solo cambió el contexto de ganancias/comisiones.
- **Verificación:** suite completa 439/439; montaje real en navegador con
  origen limpio muestra «gana el vendedor USD 0.00» (sin ₱). De paso, el
  servidor de verificación local ahora envía `Cache-Control: no-store`
  (`scripts/servidor-dev.py`) para que las comprobaciones en vivo nunca
  mezclen módulos cacheados viejos con código nuevo.

## v5.41.0 (2026-11-28) — El resumen del almacén muestra lo que gana el vendedor (sale el «ticket»)

> A pedido del usuario: fuera el «ticket promedio» de la tarjeta de resumen
> (Hoy/Semana/Mes) del interior del almacén; en su lugar, **lo que va
> ganando el vendedor** en ese período. Cambian `warehouse-interior.js` y
> `version.js`; entra `tests/warehouse-summary-earnings.test.js`.
> Suite 439/439 (+3). Sin SQL nuevo.

- **«gana el vendedor»** reemplaza la línea del ticket en
  `warehouse-interior.js`. Usa el MISMO cálculo que la tarjeta mensual
  (`saleVendorCommission`: comisión por producto, por venta o por caja,
  tal como la configuró el admin), sobre las ventas COMPLETADAS del
  período seleccionado — la misma base que «N ventas» y «M unidades».
  Muestra MN y USD con el formato de la app (`moneyPair`: ₱1,200.00 +
  $3.00). Sin ventas muestra ₱0.00 (antes 0 ÷ 0 protegido).
- **Lo que NO cambia:** el total grande («Vendido hoy/esta semana/este
  mes»), las ventas por moneda, y el «Ticket promedio» de los REPORTES del
  panel admin (eso es otro concepto, para el dueño).
- **Verificación:** 3 tests montando la vista real en jsdom — ganancia
  correcta (₱3.00 + $0.50 de comisiones), exclusiones (PENDIENTE y períodos
  anteriores no cuentan), caso sin ventas; arranque limpio en navegador y
  markup verificado en vivo («gana el vendedor ₱0.00», sin «ticket»).

## v5.40.1 (2026-11-28) — Cierre P2-8 (SC 4.1.2) + consultas de optimización

> Sin SQL nuevo (el de v5.40.0 sigue siendo el único requerido). Cambian
> `index.html` (una línea semántica), `version.js`; entran
> `docs/protocolo-lector-pantalla.md`, `supabase/consultas-web-vitals.sql`
> y `tests/p2-8-toast-live.test.js`. Suite 436/436 (+6).

- **P2-8 automatizado:** `#toast-container` ahora declara
  `role="status"` además de `aria-live="polite"` (semántica de mensaje de
  estado explícita para combos de lector/navegador menos conformes).
  Tests de regresión: el texto del toast entra en la región live y se
  retira solo; el contrato del error global queda fijado —
  `unhandledrejection`/`error` se graban en el anillo **sin toastear**
  (anti-tormenta con red offline; toasts solo para acciones del usuario).
- **Protocolo manual (la parte que no se puede automatizar):**
  `docs/protocolo-lector-pantalla.md` — 6 comprobaciones de ~10 min con
  VoiceOver/TalkBack/NVDA (anuncios esperados incluidos) y tabla de
  registro. Ejecutado y OK → P2-8 cierra como verificado dinámicamente.
- **Sprint de optimización preparado:** `supabase/consultas-web-vitals.sql`
  con 6 consultas de solo lectura sobre `web_vitals` — p75 por métrica,
  por vista, por semana (tendencia antes/después), peores vistas por LCP,
  distribución de calidad y participación del equipo (detecta teléfonos
  que no están reportando). Para cuando acumule 1-2 semanas de datos.

## v5.40.0 (2026-11-28) — Etapa C: telemetría real de velocidad + botón «Instalar la app»

> Requiere SQL: sección **v5.40 · TELEMETRÍA** al final de
> `supabase/instalar.sql` (tabla `web_vitals` + RLS). Ejecutar el archivo
> entero en Supabase → SQL Editor; no borra datos. Cambian `app.js`,
> `home.js`, `sw.js`, `version.js` y entran `js/telemetry.js`,
> `js/pwa-install.js`. Suite 430/430 (+12 tests).

- **Rendimiento (velocidad real) — Etapa C:** la auditoría pidió medir p75
  LCP/INP/CLS de campo (los equipos de los vendedores) ANTES de optimizar
  rendimiento. Nuevo `js/telemetry.js` sin dependencias externas: mide con
  `PerformanceObserver` (LCP, CLS acumulado y la peor interacción como INP),
  solo registra con sesión iniciada — la portada anónima no genera filas —,
  encola en localStorage y sube en lote a `public.web_vitals` al ocultar la
  pantalla o cada 60 s. Si Supabase rechaza, la cola espera al siguiente
  intento. Verificado en navegador real: 4 muestras capturadas en 65 s
  (LCP 60 ms «good» + INP, build 5.40.0).
- **Panel «Rendimiento» (admin):** ítem del menú de home (solo admins) con
  p75 por métrica, objetivo visible (LCP ≤ 2.5 s · INP ≤ 200 ms · CLS ≤ 0.1),
  marca ✓/⚠ por umbral Core Web Vitals, n muestras y fecha de la última.
  Sin datos muestra instrucción honesta en lugar de números vacíos.
- **«Instalar la app»:** nuevo `js/pwa-install.js` — captura
  `beforeinstallprompt` (Chromium/Android), el menú muestra el ítem solo
  cuando aplica (`!standalone && (prompt || iOS)`); en iOS Safari abre
  instrucciones de Compartir → «Añadir a pantalla de inicio». El resultado
  del prompt avisa por toast (instalada / después / navegador).
- **SQL + seguridad:** `web_vitals` con `user_id` completado por la DB
  (`default auth.uid()`), insert solo de autenticados que escriben su propio
  id, lectura solo admin (`public.is_admin()`) e índice `(metric, created_at)`.
- **Verificación:** suite 430/430 + `npm run validate` OK; arranque limpio
  (init done, sin errores), axe home **0 violaciones**,
  `a11y-reports/axe-09-v540-home.json`, guion `scripts/verificar-v540.sh`.

## v5.39.6 (2026-11-28) — Lote B3 de accesibilidad: tokens, foco y búsqueda global nativa

> Sin SQL. Cambian `js/ui.js`, `js/global-search.js`, `js/views/{home,
> warehouse-interior}.js`, `css/mobile-ux.css` y `js/version.js`. Suite
> 418/418 (+6 tests).

- **Búsqueda global en `<dialog>` nativo:** la paleta Ctrl+K era el último
  modal que montaba su propio overlay div con `role="dialog"` a mano.
  Ahora usa `showModal()` de ui.js como todo el sistema desde v5.39.4 —
  trampa de foco, Escape y restauración de foco los hace el navegador.
  `showModal()` gana las opciones `noHeader` (sin título, `aria-label`),
  `align: "top"` (paleta arriba) y `cardStyle` (ancho de la paleta);
  conservando su ✕ dentro del cuerpo. Recorrido verificado: Ctrl+K →
  escribir → Enter navega y cierra, Escape cierra, foco en el input.
- **Tokens a `:root` (B3):** el color ya estaba tokenizado; ahora también
  el espaciado 4/8 (`--space-1…8`) y la tipografía (`--text-xs…2xl`,
  `--leading-tight/normal`) en `css/mobile-ux.css`, con comentario de uso
  para que las vistas nuevas no diverjan. Radios y foco 2 px ya estaban y
  quedan con test de regresión (`tests/b3-ui.test.js`).
- **Estados con texto además de color:** el punto rojo «Caja sin cerrar»
  del interior de almacén ahora lleva `role="img"` + `aria-label` + `title`
  (antes solo el color lo decía visualmente; los toasts ya llevaban
  icono+texto).
- **Tasas de la portada con frescura y salida (lo que muestra la captura):**
  cuando hay tasa real, la tarjeta añade «· hace X» con la edad de la
  lectura; cuando NO la hay («Sin tasa real»), la tarjeta lleva un
  `title` accionable: «Publica tasa.json (secreto ELTOQUE_API_KEY en
  GitHub) o fija la tasa en Admin → Tasas». El estado de la tasa completa
  sigue en Menú → «Estado de las tasas» (v5.39.5).
- **Verificación:** suite 418/418 + `npm run validate` OK; navegador:
  dialog nativo `:modal` con aria-label correcto, resultados al teclear,
  Enter/Escape correctos y axe **0 violaciones** con la paleta abierta
  (`a11y-reports/axe-08-b3-search.json`, guion `scripts/verificar-b3.sh`).

## v5.39.5 (2026-11-28) — Mejoras de operación: credenciales fuera del repo, caché automática y estado de las tasas

> Sin SQL. Cambian `sw.js`, `js/update-banner.js`, `js/version.js`,
> `js/views/home.js` y `js/supabase-config.js` (fuera del índice de git).
> Suite 412/412 (+6 tests).

- **Credenciales fuera del código (#1):** `js/supabase-config.js` (URL +
  clave pública del proyecto real) estaba en el índice de git pese al
  `.gitignore` — se agregó al repo antes de que existiera la exclusión y
  `git add` la seguía comiteando. Ahora: `git rm --cached` + `.gitignore`
  vigente. El archivo sigue funcionando en el servidor donde exista
  (tiene prioridad, como en v5.20.0); un clon fresco sin ese archivo
  configura la conexión desde la app.
- **Conexión desde la app de vuelta:** el asistente retirado (setup.html)
  dejaba a un clon fresco sin forma de configurar Supabase. El menú de la
  portada tiene «Conexión de datos (Supabase)»: muestra el estado real
  (archivo del servidor / config de este equipo / modo demo), guarda URL +
  clave pública SOLO en el localStorage del equipo, valida la URL
  (`https://<proyecto>.supabase.co`) y permite borrarla. Diálogo nativo
  del sistema `<dialog>` de v5.39.4.
- **CACHE_VERSION automático (#3):** el SW ya no lleva contador manual
  («v74»): es módulo ES e importa `APP_VERSION/APP_BUILD` de
  `js/version.js` (única fuente de verdad) → la caché se llama
  `mannol-pos-<versión>(<build>)` y cada release invalida la anterior sin
  tocar sw.js. El registro usa `type: "module"`. Tests estáticos impiden
  la regresión (no queda «mannol-pos-supabase-vNN» en el archivo).
- **Estado de las tasas (#4):** nueva entrada «Estado de las tasas» en el
  menú: lee `tasa.json` (elToque, publicada al lado de la app, con
  respaldo local) y muestra USD/EUR → MN, hace cuánto se publicó, la
  fuente y un chip de frescura medido: «Al día» ≤48 h,
  «Desactualizada» ≤7 días, «Vencida» más de 7 días, con botón «Releer
  tasa.json». Los colores del chip reusan los pares de contraste AA
  medidos en v5.39.3 (blanco/primary 4.82:1, blanco/danger 4.78:1).
- **Verificación:** suite 412/412 + `npm run validate` OK; en navegador:
  menú con las dos entradas nuevas, ambos diálogos nativos (`:modal`),
  el estado del archivo de config correcto, validación de URL sin recargar,
  Escape y axe **0 violaciones** con el diálogo de conexión abierto
  (`a11y-reports/axe-07-conexion-dialog.json`).

## v5.39.4 (2026-11-28) — Lote B2 de accesibilidad: semántica del flujo de venta

> Sin SQL. Cambian `js/ui.js`, `js/views/{home,sales}.js`, 2 CSS,
> `js/version.js` y `sw.js` (v74). Aplica los hallazgos P0-2 y P1-3 de la
> auditoría UX/WCAG del 28/11/2026 y refina P2-7.

- **Sistema de modales sobre `<dialog>` nativo (P1-3):** `showModal()` en
  `js/ui.js` ahora crea un `<dialog class="modal-overlay">` y lo abre con
  `showModal()`. La trampa de foco, el Escape y la restauración del foco
  al cerrar los maneja el navegador (se eliminaron ~40 líneas de
  trap/ESC manuales). Fallback con `open` + ESC manual para jsdom (tests)
  y navegadores sin `<dialog>`. Beneficia al catálogo de productos,
  confirmDialog y todos los modales del POS; el `:backdrop` y el bottom
  sheet móvil se reposicionan en CSS (`dialog.modal-overlay::backdrop`).
- **Filas de almacén sin interactivos anidados (P0-2):** el contenedor
  `.wh-row` ya no es `role=button`; lleva un `<button class="wh-row-enter">`
  nativo estirado (`position:absolute; inset:0`) con el nombre accesible
  «Entrar al almacén X con PIN», y el enlace de llamar queda encima
  (z-index) como hermano, no como descendiente. Tap en toda la fila y
  Tab en orden natural (entrar → llamar).
- **Foco gestionado en el paso de cobro:** el re-render que muestra el
  paso «Cobrar» destruye el botón Cobrar y el foco se iba al `body`;
  ahora aterriza en `#payment-section` (con `tabindex="-1"`) y al volver
  al carrito el foco regresa al botón Cobrar. Recorrido verificado solo
  con teclado: Cobrar → sección de pago → Tab → «Una moneda» → volver →
  Cobrar.
- **Hallazgos nuevos al auditar con los modales ABIERTOS** (estado que
  las auditorías previas no cubrían): productos agotados ya no usan
  `opacity` en el contenedor (componía el subárbol y dejaba el texto y el
  tag «Agotado» a 3.88:1) — la atenuación vive solo en las fotos; el
  badge del botón Catálogo pierde el tinte blanco 20 % (3.43:1); los
  chips de más vendidos nombran por contenido visible (2.5.3); los tiles
  de tasa de la portada también (el nombre accesible era incompatible con
  el texto dinámico de la tasa); el texto muted dentro de la tarjeta del
  método de pago seleccionado pasa a text-soft; el «Cambiar» del resumen
  usa tinta en vez de verde puro.
- **Corrección del informe:** el «FAB de 24×24 px» era un artefacto de
  medición — el botón real mide 64×64 y `targetsMenores44` da vacío en el
  flujo canónico; P1-4 queda cerrado con el renombre accesible de v5.39.3.
- **Verificación:** axe-core **0 violaciones en 7 estados** (5 pantallas +
  catálogo-modal abierto + paso de cobro), suite 406/406 verde,
  `npm run validate` OK. Se mantienen para B3: tokens de color/espaciado
  completos en `:root`, foco visible 2 px y estados con texto además de
  color.

## v5.39.3 (2026-11-28) — Lote B1 de accesibilidad: contraste AA, targets de 44 px y nombres accesibles

> Sin SQL. Cambian 2 CSS, 2 vistas js/, index/admin.html (cache-bust de CSS),
> `js/version.js` y `sw.js` (v73). Aplica los hallazgos P0-1, P1-4 (nombre),
> P1-5 y P2-6/P2-7 de la auditoría UX/WCAG del 28/11/2026
> (`docs/AUDITORIA-UX-WCAG-2026-11-28.md`).

- **Contraste WCAG 1.4.3 en verde (P0-1):** el tema claro pasa de
  `--primary: oklch(0.55…)` a `0.53` y los acentos usd/cian bajan a
  L 0.52–0.53, de modo que el blanco sobre verde rinde ≥4.6:1 (botones
  `#admin-login-submit`, `.btn` del PIN, FAB). El tema oscuro añade
  `--accent-foreground` (texto oscuro sobre relleno verde claro, el mismo
  patrón que ya usaba `--primary-foreground`) y `.bg-accent`,
  `.btn-accent` y `.badge-accent` dejan el `color: white` hardcoded.
- **Tinta sobre tinte:** `.rates-convert-btn`, `.premium-source-badge`
  (api/manual) y `.wh-row-icon` usan ahora
  `color-mix(45%, var(--text))` — tinta oscura en tema claro y clara en
  oscuro — en vez del color puro del acento, que medía 3.66:1 sobre su
  propio tinte.
- **Etiqueta activa del nav inferior (1.4.3):** la barra inferior móvil es
  siempre oscura; el ítem activo pasa a verde claro `oklch(0.82 0.12 165)`
  con especificidad `.bottom-nav .nav-btn.active` (verde L 0.53 sobre la
  barra oscura no llegaba a 4.5:1).
- **Enlace de admin subrayado (1.4.1):** `.mt-2 a` con subrayado, el
  «volver al POS» ya no se distingue solo por color.
- **Targets de 44 px (2.5.8, estándar fuerte):** chips de periodo `.seg`
  y modos de pago `.tabs-trigger` suben a `min-height: 2.75rem` (medían
  36/37 px).
- **Nombres accesibles coherentes (2.5.3):** el FAB ahora se llama
  «Vender — registrar nueva venta» (empieza por el texto visible), los
  botones del nav pierden el `aria-label` que no coincidía con el badge
  visible, y los tiles de tasa se anuncian «USD/EUR — convertir tasa a MN».
- **Cache-bust:** los `<link>` de CSS llevan `?v=5.39.3` y el Service
  Worker pasa a `v73`, para que ningún cliente quede con el CSS viejo.
- **Verificación:** axe-core 0 violaciones en las 5 pantallas auditadas
  (antes: 8 violaciones / 23 nodos), ningún target bajo 44 px, suite
  406/406 verde y `npm run validate` OK. Quedan para B2: dialog accesible
  del cobro, filas de almacén sin interactivos anidados y FAB de tamaño
  real (el botón enfocable mide 24×24).

## v5.39.2 (2026-11-28) — Etapa A del plan de mejoras: 5 arreglos rápidos

> Sin SQL. Cambian 7 archivos js/, sw.js y 4 tests nuevos. Corresponde a los
> hallazgos 3, 4, 6, 9 y 10 de la revisión de código del 28/11/2026
> (informe «Revisión de código y plan de mejoras v5.39.1»).

- **Código muerto eliminado (hallazgo 3):** fuera `validatePin()` y
  `registerUser()` de `js/auth.js`. La comparación de PIN en claro contra
  `settings.pinCode` (que para lecturas no-admin es siempre el 2025 por
  defecto) era una vía débil sin usos; y `auth.admin.createUser` con la
  clave anon siempre responde 401 (exige service_role). El ingreso por PIN
  sigue solo por la RPC del servidor o el hash cacheado; crear usuarios es
  tarea de la RPC `saveUser`.
- **Red global de errores (hallazgo 4):** `js/error-report.js` nuevo
  instala `window.onerror` + `unhandledrejection` y guarda un anillo de los
  últimos 30 errores en memoria y localStorage (`mannol-error-log-v1`),
  con dedupe de ráfagas. Se instala al inicio en `index` y en el panel
  admin. Además, los dos mensajes de error de `js/app.js` ya interpolan
  `err.message` escapado con `escapeHtml()` (antes iba crudo a `innerHTML`).
- **Cuota llena del espejo avisa (hallazgo 6):** `mirrorSave()` en
  `js/db.js` ya no traga los errores con un `catch {}` vacío: registra la
  fecha del fallo (nuevo `getMirrorStatus()`), avisa por consola y dispara
  el evento `mannol:mirror-quota`; la app muestra un toast de aviso para
  exportar respaldo. Antes, llenarse la cuota dejaba el modo offline
  sirviendo datos viejos sin que nadie se enterara.
- **La tasa sobrevive a las actualizaciones (hallazgo 9):** el respaldo sin
  conexión de `tasa.json` se guarda ahora en `DATA_CACHE`, que `activate`
  conserva entre releases. Antes caía en la caché de versión: justo tras
  actualizar la app, un equipo sin internet perdía la tasa hasta volver a
  tener red.
- **CSV blindado contra fórmulas (hallazgo 10):** `escapeCSV()`
  (`js/csv-export.js`, ahora exportada) neutraliza las celdas que empiezan
  por `= + - @` o tabulador con un apóstrofe inicial (Excel las lee como
  texto). Los números reales con signo (`-5`, `+2.5`) pasan intactos, así
  que los montos no cambian.
- **Tests nuevos:** `csv-formula-guard`, `error-report`, `mirror-quota` y
  `sw-tasa-cache` (verifica por fuente que el respaldo de la tasa vive en
  `DATA_CACHE`). Además `js/error-report.js` entró en el precache del
  service worker y sube `CACHE_VERSION` a v72.
- **Extra descubierto al montar la demo:** el login del panel admin
  (`js/admin-app.js`) tenía el campo como `type="email"` y la validación
  nativa del navegador rechazaba «admin» sin `@` — bloqueaba el inicio de
  sesión por nombre de usuario documentado en v5.20.0 y hacía imposible
  probar el modo demo. Ahora es `type="text"` (con test de regresión
  `admin-login`).

## v5.39.1 (2026-11-28) — El workflow de la tasa ya no pasa en verde sin publicar nada

> Sin SQL. Solo cambia el script de GitHub Actions, la documentación y un test.

- **El problema:** si fallaban la API de elTOQUE, la página pública y Wayback,
  el script salía en silencio con exit 0 y el run mostraba un check verde sin
  haber publicado `tasa.json`. Así fue como la tasa dejó de verse durante
  horas/días sin que nadie lo notara: Actions parecía sano y la app mostraba
  «Sin tasa real» (comportamiento correcto de la v5.39.0 ante falta de tasa).
- **El arreglo:** ahora el run **falla en rojo** con un mensaje accionable:
  - Si falta el secreto → recuerda crearlo como **secret de repositorio**
    (no de environment) con el nombre exacto `ELTOQUE_API_KEY`.
  - Si el token fue rechazado (HTTP 401/403/422) → cómo probarlo a mano con
    curl y cómo renovarlo.
  - Además emite una anotación `::error::` visible en el resumen del run.
- `INSTRUCCIONES-TASA.md` nuevo: cómo verificar de verdad que se publicó
  (`tasa.json` en la raíz / commit del tasa-bot / la URL de Pages), tabla de
  errores comunes, y el aviso de que **el token puesto en Admin → Tasas de la
  app no puede funcionar** (elToque no manda cabeceras CORS; el navegador
  bloquea la llamada — la única vía es GitHub Actions → `tasa.json`).
- **Detección del caso real** (el secreto tenía el token de OTRA app): si lo
  guardado en `ELTOQUE_API_KEY` no tiene forma de JWT de elTOQUE (una línea,
  empieza por `eyJ`, 2 puntos), el mensaje del run lo dice explícitamente y
  sugiere pedir un token de la API de tasas de elTOQUE. Nunca imprime el valor
  del secreto, solo cuántas partes tiene.
- **Blindaje de URL**: si `ELTOQUE_API_URL` (o el panel Admin) guarda
  `api.eltoque.com/…` (no es la API pública, responde tras Cloudflare), el
  script la ignora igual que la app y usa `tasas.eltoque.com/v1/trmi`.

## v5.39.0 (2026-11-27) — La tasa real y el +10/+20 solo se ven en Admin

> Sin SQL.

- Los almacenes ya no pueden cambiar el recargo +10/+20 del pago mixto: los
  botones salieron del cobro. Se cambia solo en Admin → Tasas y todos los
  almacenes usan el valor por defecto que ponga el admin.
- Los almacenes ven únicamente el total («1 USD = 330 MN»), nunca la tasa real
  ni el desglose («320 + 10»): ni en el cobro, ni en el ticket, ni en el
  historial, ni en «Tasas del día» ni en el conversor. El margen solo lo ve el
  admin.
- **La tasa ya no se inventa.** Si no llegaba la tasa real de elTOQUE, la app
  cobraba con el valor de fábrica (320) + margen = 330 MN (con el USD real en
  ~980) y además ese valor falso «tapaba» a tasa.json. Ahora: 320 / 345 / 305 /
  332 nunca se usan como tasa; un fallo de sincronización ya no guarda nada
  inventado; tasa.json manda mientras no haya otra tasa real; y sin tasa real
  se ve «—» / «Sin tasa real» en vez de un número falso.
- Lo que hace falta del lado de GitHub para que llegue la tasa: ver
  INSTRUCCIONES-TASA.md (secreto `ELTOQUE_API_KEY` y «Run workflow»).

## v5.38.0 (2026-11-27) — Pago mixto siempre con tasa de MN

> Sin SQL.

- Si la tabla `rates` estaba vacía y `tasa.json` aún no estaba publicado, el
  cobro se quedaba sin tasa de MN («Sin tasa de MN» / «No hay tasa de cambio
  para MN») y el resto no se calculaba. Ahora, sin MN en la lista, se arma con
  la última tasa de elTOQUE guardada (o la manual de Admin → Tasas) + el
  margen. Nunca con los valores de ejemplo.
- Pago mixto: al escribir USD, el resto en MN = (falta en USD) × (tasa del
  día + recargo +10/+20).

## v5.37.0 (2026-11-27) — Tasa automática con un solo secreto (como TiendaMax)

> Sin SQL. En GitHub basta el secreto `ELTOQUE_API_KEY` (ver INSTRUCCIONES-TASA.md).

- GitHub lee elTOQUE cada 15 min y guarda la tasa en **tasa.json** junto a la
  app (solo hace un cambio cuando la tasa cambia). Cada equipo la lee de ahí
  y le suma el margen de Admin → Tasas. Ya no hacen falta los secretos de
  Supabase (siguen siendo opcionales).
- La tasa se revisa cada 10 min con la app abierta y, sin conexión, se usa
  la última leída. Las tasas de la venta también tienen copia sin conexión.
- `scripts/tasa-eltoque.mjs` acepta la clave nueva de Supabase (sb_secret_…)
  y quita espacios o «Bearer» pegados por error.

## v5.36.0 (2026-11-26) — Pago mixto bien guardado · «Revisar» hasta confirmar el mínimo

> Sin SQL.

- **Pago mixto**: la venta guarda como moneda la que más se cobró (antes, la
  que estaba marcada antes de pasar a mixto, p. ej. «Transf.»). La forma de
  pago y la tarjeta solo cuentan si de verdad hubo transferencia.
- **Venta mayorista → «Revisar»**: el mínimo de cajas sale marcado en
  amarillo; si se guarda sin cambiarlo, pregunta «¿De verdad empieza desde
  1 caja?». Solo al confirmar (o al cambiarlo) se quita «Revisar».

## v5.35.0 (2026-11-26) — Vender sin conexión siempre · Arreglos de la prueba completa

> Sin SQL.

- **Sin conexión el catálogo ya carga siempre.** El catálogo, el stock, las
  marcas, los tipos, los gestores, las tarjetas y la **tasa** se guardan
  también en el propio equipo. Si no hay red (o si la nube tarda, por ejemplo
  con una sesión vencida que intenta renovarse), se usa esa copia al instante
  y se puede vender; la venta queda en espera y sube sola. Antes, en un
  teléfono donde también se había entrado como admin, el catálogo salía vacío
  y sin conexión la tasa caía a la de ejemplo.
- «Volver» en la venta abierta desde Caja o Inventario sacaba de la app:
  ahora vuelve a esa sección (también con el «atrás» del teléfono).
- La barra «Cobrar» tapaba «Gestor y nota» en el móvil.
- Hoy: el desglose por moneda mostraba el total en USD con símbolo de MN/EUR;
  ahora cada moneda en su moneda. Las ventas con pago mixto dicen «Mixto».
- El «+» de los botones salía diminuto; «Iconos pequeños» con letra grande
  se salía de la tarjeta; el aviso «Sin conexión» salía repetido en la venta.
- Admin: Ajustes / GitHub / Tasas ya no se pintan encima de otra sección si
  se cambia rápido; CSV con nombre y fecha correctos (antes «.csv-fecha.csv»
  y con el día siguiente de noche); totales «Pagado / Falta» y botones de
  Productos sin salirse en el móvil; «1 caja» (no «1 cajas»); guardar gestor
  o tasas muestra el error real y no guarda dos veces.

## v5.34.0 (2026-11-26) — Tasa automática por GitHub · Pago a vendedores · Caja sin cerrar · Copia en Excel

> **SQL**: ejecutar `pagos-vendedores-v5.34.sql` (o `instalar.sql`, sección 13).
> **Tasa automática**: ver `INSTRUCCIONES-TASA.md` (secretos de GitHub).

- **Tasa sola, cada 15 min** (GitHub Actions, como en TiendaMax):
  `.github/workflows/tasa-eltoque.yml` + `scripts/tasa-eltoque.mjs`. Lee
  elTOQUE (API; si falla, la página pública o su copia en Wayback), la guarda
  en Supabase con el margen de Admin → Tasas y, si cambió, avisa por Telegram.
- **Pago a vendedores**: en Comisiones vendedores, cada vendedor (también los
  dos del mismo almacén) tiene «Marcar pagado». Si después entran ventas, avisa
  cuánto falta. Totales «Pagado / Falta» abajo; columna «pagado» en el CSV.
- **Caja sin cerrar**: el panel del admin avisa qué almacenes vendieron ayer y
  no hicieron el cierre (con botón a «Cierres de caja»).
- **Copia de seguridad** (Configuración): un Excel con Ventas, Detalle de
  ventas, Productos, Stock, Almacenes, Gestores y Cierres de caja.

## v5.33.0 (2026-11-26) — Paletas de colores en «Apariencia»

- Nuevo grupo **Paleta** en Apariencia: Normal, Arena, Océano, Bosque,
  Lavanda, Coral, Grafito y Alto contraste. Cambian el fondo, las tarjetas,
  las casillas, los bordes, los textos, el resumen de «Hoy» y la barra de
  abajo; funcionan con fondo claro y oscuro.
- «Color» pasa a llamarse **Color de botones** (se combina con la paleta).
- Como el resto de la apariencia: por almacén, y por vendedor si hay dos.

## v5.32.2 (2026-11-26) — Cada vendedor con su apariencia

- En almacenes con **dos vendedores**, la apariencia (color, fondo, letra,
  vista del catálogo) es de **quien entró**: lo que cambia uno no le cambia al
  otro. Al principio los dos parten de la que ya tenía el almacén.
- En «Más» sale «Mi apariencia» y el diálogo dice «Apariencia de Marta».

## v5.32.1 (2026-11-26) — En PC, Hoy / Inventario / Caja muestran solo lo suyo

- En pantallas grandes (PC, desde 1280 px) las tres secciones del almacén
  enseñaban todo junto. Ahora cada una muestra solo lo suyo, igual que en el
  móvil, aprovechando el ancho: Hoy (resumen | aviso y ventas), Inventario
  (lista; debajo «No alcanza para venta por caja» | «Pedido sugerido»),
  Caja (cierre | lo ganado).

## v5.32.0 (2026-11-26) — Seguridad del token · Mejoras de venta por caja

> **SQL**: ejecutar `seguridad-token-v5.32.sql` (o `instalar.sql`, sección 12).

- **Token de elToque protegido**: ya no se puede leer desde la app de los
  almacenes; solo el admin lo ve y lo cambia (Admin → Tasas). Las tasas de
  elToque se actualizan cuando el admin entra o toca «Sincronizar»; los
  almacenes usan la última tasa guardada.
- **Editar un producto ya no cambia su fecha de creación.**
- **Venta mayorista → «Revisar»**: los productos que vienen de la versión
  anterior salen marcados para poner el mínimo real de cajas.
- **Venta por caja**: lo que escribes en «Vendedor gana» se mantiene al cambiar
  la cantidad de cajas.
- **Comisiones de gestores**: cada gestor muestra lo ganado en ventas normales
  y por caja por separado (también en el CSV).
- **Inventario del almacén**: aviso «No alcanza para venta por caja» cuando no
  hay cajas suficientes para el mínimo (cuántas cajas y pomos faltan).
- Limpieza: se quitó el código viejo de la venta mayorista (precio editable,
  comisión por pomo) y el campo «% por caja» del gestor.

## v5.31.0 (2026-11-26) — Comisión propia por producto · Vendedor en venta por caja

> **SQL**: ejecutar `comision-propia-v5.31.sql` (o `instalar.sql`, sección 11).

- **Producto → «Comisión propia del vendedor»** (interruptor): para lo que va
  aparte (cargadores, breakers…). El vendedor gana ese monto fijo por unidad
  (USD o MN) y esos productos **no cuentan** para la regla por venta; el resto
  de la venta sigue con la regla (≥ 25 USD → 1, si no 0.40).
- **Venta mayorista**: campo «Vendedor del almacén gana por esa venta (USD)»
  en cada producto (vacío = regla por venta). Al vender por caja, la casilla
  «Vendedor gana» se puede cambiar.
- En la lista de productos sale la comisión propia (ej. «Vend. 0.5 USD/u»).

## v5.30.0 (2026-11-26) — Nuevo apartado «Venta mayorista» · Sin comisiones por producto

> Sin SQL.

- **Admin → Venta mayorista** (nuevo, en Gestión): un solo lugar para la venta
  por caja. Por cada producto: pomos por caja, **mínimo de cajas**, **precio
  por caja**, **comisión del gestor %** (3 por defecto) y **en qué almacenes**
  se vende por caja (o todos). Muestra el precio por pomo y lo que gana el
  gestor en la venta mínima.
- **Al vender por caja** solo salen los productos de ese almacén, empieza en el
  mínimo de cajas y no deja vender menos. El precio es el configurado. Se ve
  lo que gana el vendedor y el gestor.
- **Formulario de producto**: se quitaron las comisiones y la venta por caja.
  Al editar un producto no se pierde su configuración mayorista.
- **Vendedor**: siempre por venta (≥ 25 USD → 1 USD, si no 0.40), también en
  ventas por caja. Ya no se puede apagar la regla.
- **Gestor**: su % (5) en ventas normales; en ventas por caja, el % del producto.
- Lista de productos: la columna «Comisiones» ahora es «Por caja».

## v5.29.0 (2026-11-25) — Tasa +10/+20 MN fijo · Gestores 5% / 3%

> **SQL**: ejecutar `gestores-tasa-v5.29.sql` (o `instalar.sql` completo, sección 10).

- **Tasa**: el margen sobre la tasa oficial ahora es una suma fija en MN
  (+10 o +20 por USD/EUR), no un 5%. En Admin → Tasas hay botones rápidos
  «+10 MN» y «+20 MN». La pantalla de inicio dice «Incluye +10 MN por USD».
- **Gestores**: cada gestor tiene dos porcentajes: **ventas normales 5%** y
  **ventas por caja (mayoristas) 3%**. Se calcula sobre el total de la venta,
  al registrarla y en los reportes de comisiones. Se edita en Admin → Gestores.
- En la venta por caja se ve el % y el monto del gestor (ya no se escribe a mano).

## v5.28.0 (2026-11-25) — Admin: Configuración a la vista y versión móvil

> Sin SQL.

- **Nueva sección «Configuración»** en el menú del admin:
  - **Ajustes generales**: nombre del negocio, PIN de empleado por defecto y
    sincronización de tasas de elToque (antes no estaba en el admin).
  - **GitHub y fotos** (antes «Almacenamiento», escondido en Sistema): conectar
    el repositorio para guardar las fotos de los productos. Si la app está en
    GitHub Pages, el usuario y el repositorio ya vienen puestos: solo pegar el
    token, «Guardar» y «Probar conexión».
  - **Fin de semana**.
- En el **Dashboard** del admin sale un aviso «Conecta GitHub para las fotos»
  mientras no esté configurado.
- **Admin en el teléfono**: todas las tablas (Comisiones, Ganancia/Inversión,
  Usuarios, Productos, Almacenes, Gestores, Cierres…) se ven como tarjetas, sin
  tener que deslizar de lado; la fila de totales es una tarjeta marcada. El
  título de arriba va en una línea y los formularios de 3 columnas pasan a una.

## v5.27.0 (2026-11-25) — Más simple: una sola navegación y botones en relieve

> Sin SQL. Revisado por tres revisores independientes (uso, botones, «qué sobra»):
> el problema no eran las funciones, sino que cada una salía en 2–4 sitios.
> No se quitó ninguna función: lo que no está a la vista pasó a «Más».

- **Dentro del almacén, una sola barra**: Hoy · Inventario · **Vender** · Caja · Más.
  Se quitaron las pestañas de arriba, el ☰ y los iconos de la barra superior.
- **Cabecera** con el color del almacén: nombre, quién vende y si hay conexión.
- **«Más»**: Historial, ¿Se subieron mis ventas?, Tabla de inventario, Buscar,
  Actualizar datos, Modo oscuro, Apariencia, Pantalla completa, Salir del almacén.
- **Cada cosa en un solo sitio**: Hoy = lo vendido y las ventas del día (con un
  aviso «N productos por pedir → Ver»); Inventario = stock y pedido sugerido;
  Caja = contar y cerrar, y lo que llevas ganado.
- **Caja con un solo botón**: «Cerrar caja de hoy». Ya cerrada, lo principal es
  «Enviar cierre por WhatsApp» (Corregir y Copiar quedan debajo).
- **Venta en dos pasos** (teléfono): 1) productos, 2) «Cobrar →» en su propia
  pantalla, con «Cambiar» para volver. En el catálogo el «+» añade directo
  (el botón de abajo ahora es «Listo»).
- **Botones en relieve** (principal, secundario, texto, peligro): canto duro
  abajo y se hunden al tocar. **Tarjetas también en relieve** (sombra suave y
  borde), con cabecera marcada y cada dato en su casilla, para ver bien dónde
  empieza y termina cada apartado.
- **Cabecera sobria**: fondo claro, el color del almacén solo en la etiqueta
  del código (VIB).
- **Pantalla de venta**: **«Abrir catálogo»** y **«Escanear»** arriba, mitad y
  mitad, en color (escanear el código añade el producto a la venta); debajo
  la búsqueda rápida y los más vendidos (un toque = +1). Los productos se ven al
  abrir el catálogo. «En la venta» queda debajo para cambiar cantidades o quitar.
- **Ver el catálogo como** (Apariencia, al estilo del menú «Ver» de Windows):
  iconos muy grandes, grandes, medianos, pequeños o detalles. Cada opción
  tiene su dibujo y debajo se ve «Así se verá el catálogo» con productos de
  ejemplo. (Lista → Detalles y Tarjetas → Iconos medianos al actualizar.)
- **Mayorista renovado**: el producto se elige en tarjetas (pomos por caja,
  cajas disponibles, «desde $X/caja»), las cajas con − n +, los tramos de
  precio a la vista con el que aplica marcado, «Usar precio del tramo», las
  comisiones plegadas y el total grande. El gestor pasa a «Gestor y nota». Cifras en letra condensada (incluida en la
  app, funciona sin red). Transferencia en ámbar para no confundirla con MN.

## v5.26.0 (2026-11-25) — Comisión por venta y dos vendedores con su PIN

> ⚠️ Ejecuta una vez en Supabase `vendedores-v5.26.sql` (es la sección 9 de
> `instalar.sql`). Sin él, la regla funciona con los valores por defecto,
> pero no se puede cambiar ni activar los dos PIN.

- **El vendedor cobra por VENTA, no por pomo**: desde 25 USD → 1 USD; menos
  de 25 USD → 0.40 USD (aunque la venta lleve 3 o 4 pomos). Se cambia en
  Admin → Comisiones vendedores («Cuánto gana el vendedor por cada venta»).
  Se puede apagar y volver a la comisión de cada producto. Las ventas ya
  hechas guardan lo que valía al venderse.
- **Ventas por caja**: siguen pagando lo de cada tramo del producto. Nuevo: la
  comisión del **gestor** de un tramo puede ser un **porcentaje** («3%»),
  p. ej. desde 10 cajas = 3 % del precio de la caja.
- **Dos vendedores con su PIN** (Admin → Almacenes → «Dos personas, cada una
  con su PIN»): al entrar se elige quién vende («¿Quién va a vender?») y cada
  uno pone su PIN. La venta guarda quién la hizo; cada vendedor ve solo lo
  que lleva ganado, y en Comisiones vendedores salen por separado.
  Se mantiene la opción de dos personas por días (L-V / fin de semana).

## v5.25.0 (2026-11-25) — Apariencia por almacén

> Sin SQL nuevo. Se guarda en cada teléfono, por almacén.

- **Botón 🎨 en la cabecera del almacén** (y «Apariencia de …» en el menú):
  - **Color**: MANNOL (verde), Dorado, Azul, Rojo, Violeta, Naranja.
  - **Fondo**: como la app, oscuro o claro.
  - **Tamaño de letra**: pequeña, normal, grande, muy grande (escala toda la app).
  - **Catálogo de ventas**: lista compacta o **tarjetas** estilo tienda.
  - Vista previa al momento; Cancelar deshace, Restablecer vuelve a lo normal.
- **Tarjetas del catálogo**: foto, «Más vendido», «Quedan N» / «Agotado»,
  nombre, marca · viscosidad · litros, precio grande y botón «+ Agregar»
  (cambia a − 1 + al añadir). 2 columnas en el teléfono, 3–4 en PC.
- Al salir del almacén se recupera la apariencia normal de la app.

## v5.24.0 (2026-11-25) — Caja del día: fondo inicial, arqueo y marcas

> ⚠️ Ejecuta una vez en Supabase el SQL de caja (sección 8 de `instalar.sql`,
> también suelto como `caja-v5.24.sql`). Sin él la caja se cierra igual,
> pero el fondo y el conteo no se guardan en la nube.

- **Pestaña Caja en 3 pasos**: 1) **fondo** con el que empieza el día (USD /
  MN / EUR, «Abrir caja»); 2) **ventas de hoy** por moneda y **por marca**;
  3) **contar el efectivo**: «Debería haber» (fondo + lo cobrado en efectivo
  de esa moneda; las transferencias no cuentan) frente a «Hay», con
  **Sobran / Faltan / Cuadra** al momento, y una **nota** para explicar la
  diferencia (p. ej. una venta que no se registró o no se subió).
- Aviso si hay ventas en este equipo sin subir antes de cerrar.
- El resumen por WhatsApp incluye marcas, fondo, conteo y nota.
- Admin → Cierres de caja: columnas **Fondo** y **Arqueo** (sobrante/faltante
  y nota), cajas «Abiertas» sin contar como cierre, y CSV con esos datos.
- Corregido: en el cierre, las ventas cobradas en MN o EUR en una sola moneda
  sumaban el total en USD como si fuera esa moneda.

## v5.23.4 (2026-11-25) — Iniciar sesión ya no se queda en «Entrando…»

- `subscribeAuth` consultaba la sesión y el perfil DENTRO del aviso
  `onAuthStateChange`. supabase-js espera a ese aviso con su candado de sesión
  tomado → la consulta se esperaba a sí misma y el inicio de sesión nunca
  terminaba (en equipos sin sesión guardada). Ahora el trabajo se hace justo
  después (setTimeout), como indica Supabase.
- Test nuevo que reproduce el bloqueo: `tests/auth-deadlock.test.js`.

## v5.23.3 (2026-11-25) — El PIN valida en el servidor (por fin)

- `verifyWarehousePin` llamaba a `s.rpc(...)`, que no existe en el envoltorio
  de Supabase (es `s.client.rpc`). La validación del PIN fallaba SIEMPRE antes
  de llegar al servidor; solo entraban los equipos que guardaban el PIN de
  antes. Era la causa de «no puedo iniciar sesión desde otros dispositivos».
- El envoltorio expone también `rpc()` para que no vuelva a pasar.
- Si la validación falla, el mensaje muestra el motivo real.
- Test nuevo: `tests/pin-rpc.test.js`.

## v5.23.2 (2026-11-25) — El PIN vuelve a validar

- En Supabase, `digest()`, `crypt()` y `gen_salt()` (pgcrypto) están en el
  esquema `extensions`. Las funciones del PIN y de contraseñas solo buscaban
  en `public`, así que `verify_warehouse_pin` fallaba siempre («No se pudo
  validar el PIN»). Ahora usan `search_path = public, extensions`.
  Arreglo corto para una base ya instalada: 4 líneas `alter function …`
  (también incluidas al final de `instalar.sql`).

## v5.23.1 (2026-11-25) — Limpieza del repositorio

- Se eliminan el asistente de configuración (`setup.html`, `js/setup-wizard.js`,
  `css/setup-wizard.css`): la conexión ya va en `js/supabase-config.js`. Los
  avisos que lo enlazaban ahora dicen qué revisar.
- Se eliminan `MEJORAS.md` y `REVIEW.md` (notas antiguas).

## v5.23.0 (2026-11-25) — Base de datos en un solo archivo + venta más clara

> ⚠️ Ejecuta **una vez** `supabase/instalar.sql` entero (Supabase → SQL Editor).
> Sirve para tu base actual: solo añade lo que falta y no borra datos.

- **`supabase/` pasa de 19 archivos a 3**: `instalar.sql` (todo; base nueva o
  existente; se puede repetir), `limpieza.sql` (opcional) y `README.md`. Se
  quitan también los datos de prueba (`seed.sql`): ya no hacen falta. Se borran `schema.sql`, `policies.sql`, `seed.sql`
  y los 15 `migration-*.sql`.
- Probado en PostgreSQL 16 con una copia del entorno de Supabase: base nueva,
  base a medio actualizar y ejecutarlo varias veces seguidas.
- Errores que tenían los SQL anteriores (corregidos dentro de `instalar.sql`):
  `schema.sql` fallaba en una base nueva (`settings` antes que `warehouses`);
  la v3 no creaba `card_movements` (tipo de `sale_id` distinto al de `sales.id`);
  la de marcas usaba `is_admin()` antes de crearla; y los permisos por columna
  de tarjetas caían si faltaba `initial_balance`.
- **Seguridad**: `card_movements` (movimientos de tarjeta) y `stock_transfers`
  (traspasos) no tenían RLS: cualquiera con la clave pública podía leerlas o
  escribirlas. Ahora solo usuarios con cuenta; el acceso por PIN solo puede
  anotar el cobro por transferencia de una venta. Ninguna tabla queda sin RLS.
- Documentación: `INSTALACION_SUPABASE.md` y `MANUAL_SETUP.md` (desactualizados)
  se sustituyen por `supabase/README.md`. El asistente de configuración y el
  admin apuntan a `instalar.sql`.
- **Catálogo de ventas en filas compactas**: miniatura, nombre, precio y stock en
  una fila; botón + grande; − y la cantidad aparecen al añadir. Caben el doble.
- **Venta en pasos**: «1 Productos» (con unidades y total) y «2 Cobro». El gestor
  y la nota quedan plegados en «Gestor y nota (opcional)» y muestran lo elegido.

## v5.22.1 (2026-11-25) — La app ya no se cae en navegadores sin notificaciones

- `push-notify.js` leía `Notification.permission` al cargar: en navegadores sin
  esa función (visores integrados, WebView de Android) la app no arrancaba y
  mostraba «No se pudo cargar la app». Ahora se comprueba antes.

## v5.22.0 (2026-11-25) — Diseño más claro, sin quitar nada

- **Almacén en 3 pestañas** en el teléfono: **Hoy** (resumen, lo ganado, pedido
  sugerido, ventas recientes) · **Inventario** (stock, otros almacenes,
  solicitudes, pedido sugerido; con el número de productos bajos) · **Caja**
  (cierre de caja; un punto avisa si falta cerrar). En PC se ve todo a la vez.
- **Resumen como tarjeta oscura** protagonista: cifras más grandes y colores
  por moneda.
- **Color propio por almacén** (inicio y cabecera del almacén), con su código.
- **Catálogo de ventas en cuadrícula**: tarjetas con foto, botones − / + grandes
  (44 px), «Agotado» / «Quedan N» sobre la foto; tocar la foto añade una unidad.
- **Venta registrada**: confirmación grande ✓ de un segundo (no bloquea) además
  del aviso con «Deshacer».
- La moneda elegida se marca con su propio color; total a cobrar más grande.

## v5.21.0 (2026-11-25) — Mejoras: recargos, traspasos al instante, historial y pedido sugerido

> ⚠️ **Ejecutar una vez** `supabase/migration-v5.21.sql` (después de la v5.20).

- **Recargos del pago mixto desde el admin** (Admin → Tasas → «Pago mixto»):
  qué botones ve el vendedor (+10, +20, +15…) y cuál viene marcado. Sin la
  migración la app sigue funcionando con +10/+20.
- **Solicitudes de traspaso**: tarjeta «Solicitudes por aprobar» en el
  Dashboard del admin y botón **Aprobar** en el aviso que aparece al llegar una
  nueva. Dos toques en el mismo botón (sin ventanas). La tabla se añade al
  tiempo real y, de respaldo, se revisa cada 45 s.
- **Historial**: en el detalle de una venta, **WhatsApp**, **Copiar ticket** y
  **Vender de nuevo** (carga los productos en el carrito con el precio de hoy).
  En pagos mixtos se ve la tasa usada en MN («1 USD = 330 MN · +10»). El acceso
  por PIN ya puede ver el Historial (sin anular ventas) y la barra de abajo
  muestra Historial para todos.
- Corregido: en el detalle, una venta en EUR/MN mostraba el total en USD con
  el símbolo de la otra moneda.
- **Pedido sugerido** en el almacén: lo agotado, bajo mínimo o que se acaba en
  menos de una semana, con la cantidad para ~2 semanas según las ventas de los
  últimos 30 días. Se puede pedir a otro almacén con un toque (cantidad ya
  puesta) o enviar la lista por WhatsApp.

## v5.20.0 (2026-11-25) — Correcciones de uso diario

> ⚠️ **Ejecutar una vez** `supabase/migration-v5.20.sql` en Supabase → SQL Editor
> (permisos de traspasos/cierre para el acceso por PIN + login con usuario).

- **Catálogo de ventas**: los productos agotados van al final (catálogo,
  búsqueda rápida e inventario del almacén).
- **Pago mixto**: al escribir lo que paga en USD (o EUR / transferencia) se
  calcula solo el resto en MN, a la tasa del día **+10 o +20 MN por cada USD**
  (selector «Tasa / +10 / +20», se recuerda por almacén). Si se escribe el MN a
  mano, manda el vendedor; vaciarlo vuelve al cálculo automático.
- **Sin ventana tras registrar la venta**: se quitó el cartel «Copiar / Nueva
  venta». Queda un aviso que no bloquea, con «Deshacer» durante 8 s.
- **Traspasos**: «Solicitar traspaso» fallaba siempre desde el PIN (el id de la
  sesión PIN no es UUID y la tabla solo aceptaba usuarios con cuenta). Además
  «Pedir desde otro almacén» llamaba a una función inexistente.
- **Cierre de caja**: el total en USD no se guardaba (`total_u_s_d`).
- **Volver** (barra del almacén): ahora sale del almacén y vuelve a la lista.
- **Barra de abajo**: «Más» (repetía el menú ☰) pasa a ser **Historial**
  (o **Estado** en el acceso por PIN).
- Se quitó el botón grande «Registrar venta» del centro: el 🛒 de abajo
  siempre está.
- **Ventas**: botón «Volver» arriba, y el botón atrás del teléfono vuelve a
  Inicio en vez de salir de la app.
- **Iniciar sesión en otros equipos**: se puede entrar con usuario o email;
  el email no distingue mayúsculas; la configuración publicada
  (`js/supabase-config.js`) manda sobre una configuración vieja guardada en el
  equipo; si la librería no carga, mensaje claro en vez de «Credenciales
  incorrectas (modo demo)»; se ocultan las credenciales demo.

## v5.19.0 (2026-11-25) — Escribir ya no se corta: el formulario no se redibuja solo

La vista de ventas se redibujaba COMPLETA cada vez que llegaban datos nuevos
(stock actualizado, productos, cola de subida). Si en ese instante estabas
escribiendo la nota, el vuelto o un monto del pago mixto, el campo se recreaba
y se perdía el foco (y el cursor). Es el refactor que estaba en la lista desde
v5.18: el render se divide en paneles y las actualizaciones automáticas ya no
tocan el formulario.

- **Datos en vivo sin redibujar**: las suscripciones (productos, stock, gestores
  y tarjetas, más vendidos, cola de subida) repintan SOLO los fragmentos que
  cambian — insignias del encabezado («En línea», «N por subir»), chips «Más
  vendidos», resultados de la búsqueda rápida, textos de stock del carrito y
  del producto mayorista. La nota, los montos y los inputs del pago no se
  recrean: lo que escribes sigue ahí, con el cursor donde estaba.
- **Búsqueda rápida más ligera**: cada tecla repinta únicamente la lista de
  resultados (antes re-renderizaba toda la venta y había que devolver el foco
  a mano — parche que desaparece).
- **La nota se guarda sola**: el borrador de la venta a medias se guarda
  mientras escribes (con un pequeño descanso), no solo al hacer otra acción.
- Todo lo demás queda igual: carrito, pago mixto, vuelto, teclado de billetes,
  validaciones, deshacer, catálogo. Verificado en navegador: escribir sin perder
  el foco, añadir desde resultados y chips, borrador al escribir, pago mixto con
  «Resto», cancelar con confirmación, pestaña mayorista — sin errores.

## v5.18.1 (2026-11-25) — El ticket ya no se comparte por WhatsApp

A petición del dueño: fuera el envío del ticket por WhatsApp/SMS.

- **Sin «Compartir» en el ticket**: al registrar la venta, el ticket se muestra con su
  texto y los botones «Copiar» (portapapeles) y «Nueva venta». Nada se manda a WhatsApp
  ni SMS; si el cliente lo pide, se pega a mano donde haga falta. La nota bajo el ticket
  ya no menciona WhatsApp.
- El «Compartir» de la tarjeta «Cierre de hoy» del dashboard sigue igual: es del cierre,
  no de la venta.

## v5.18.0 (2026-11-25) — Cobro más rápido y «¿ya se subió mi venta?» en una pantalla

Mejoras de uso diario en el mostrador y de visibilidad del estado del equipo.
Nada de flujo nuevo de venta: mismas pantallas, mismos pasos, menos toques.
Sin migración de base de datos (solo si ya instalaste v5.17, sigue igual de válido).

### En el cobro (Ventas)

- **Teclado rápido de billetes**: bajo «¿Con cuánto paga el cliente?» hay chips con los
  billetes comunes ($5/10/20/50/100, €5/10/20/50, ₱500/1000/2000/5000) y «Exacto» con el
  total convertido a la moneda elegida. Un toque llena el campo completo — se acabó
  teclear cifras en el teléfono.
- **Moneda de cobro por defecto**: la app recuerda la última moneda/método que se usó en
  cada almacén y la próxima venta abre ya preseleccionada (pago mixto incluido). Se guarda
  por almacén en este equipo; cancelar la venta no la cambia.
- **El error se ve en su campo**: si falta la tasa de una moneda o el pago mixto se pasa
  del total, el input concreto queda marcado en rojo (y se limpia solo al corregirlo). Si
  falta elegir la tarjeta de la transferencia, el foco salta al selector.
- **Deshacer con cuenta atrás**: el ticket ahora dice «Deshacer · 10 s» y va contando;
  el botón se deshabilita en cuanto la venta empieza a subirse (antes daba error al tocar).
- **Vibración al añadir** productos (desde chips, catálogo y búsqueda): confirmación
  táctil de que entró a la venta.

### En el catálogo

- **Favoritos del almacén**: al abrir el catálogo sin filtros, la primera fila son los 8
  productos que más se venden en ESE punto (con stock), y debajo «Todos los productos».

### Estado del equipo (nuevo en el menú)

- **Nueva vista «Estado del equipo»**: responde de un vistazo «¿ya se subió mi venta?».
  Muestra si hay conexión o está subiendo, cuándo fue la última subida correcta, el
  último error (con código, motivo y venta) y TODAS las ventas guardadas en este equipo
  agrupadas por almacén, cada una con su estado (en espera / subiendo / error / para
  revisar). Botones «Subir ahora» y «Ver detalle» (la lista clásica con copiar/descartar).
  Está en el menú lateral para todos los roles y en la búsqueda Ctrl+K; se actualiza viva.
  El banner de siempre sigue funcionando; esta vista es el cuadro completo.

### Dashboard

- **Cierre de hoy con un toque**: tarjeta nueva con el total del día por moneda (los
  mismos números del cierre de caja), ventas y unidades, y botón para compartirlo por
  WhatsApp (o copiarlo). Solo aparece si hubo ventas hoy.

### Admin (accesibilidad)

- Los botones de solo ícono de las tablas (desactivar usuario, stock, eliminar producto,
  revelar PIN, añadir/ajustar stock) ahora tienen `aria-label` descriptivo además del
  tooltip: los lectores de pantalla ya no leen «botón» a secas.

### Interno

- `payment-utils.js`: `billPresetsFor()` y `normalizePaymentPreference()` (puras,
  testeadas). `offline-queue.js`: `groupPendingByWarehouse()` (pura; la usan la vista
  nueva y el modal «Ventas en espera»). Nueva vista `js/views/team-status.js` en el
  precache del SW. Cache del SW → v40 (fuerza actualización en los teléfonos).

## v5.17.0 (2026-11-25) — Seguridad del PIN y de las tarjetas, sincronización a prueba de atascos y cobro más rápido

Punto de partida: la revisión externa de v5.15.0 (bugs, seguridad y diseño). Parte de eso ya
estaba en v5.16.0; esta versión cierra el resto, empezando por lo urgente.

**MIGRACIÓN OBLIGATORIA**: ejecutar una vez `supabase/migration-v5.17-seguridad.sql`
(re-ejecutable). Sin ella, el acceso por PIN sigue funcionando por compatibilidad, pero la
fuga de seguridad no queda cerrada. Instalaciones nuevas ya lo llevan todo en
`schema.sql` + `policies.sql`.

### Seguridad (lo más urgente del informe)

- **El PIN se valida en el SERVIDOR.** Antes la app comparaba el PIN contra la columna `pin`
  leída con la clave pública (cualquiera con la anon key obtenía todos los PIN de almacenes y
  el PIN global de Ajustes). Ahora:
  - Nueva RPC `verify_warehouse_pin(código, pin)`: valida en la nube (PIN propio del almacén
    o, si no tiene, el PIN global, igual que hacía la app) y devuelve solo los datos públicos
    del almacén. El PIN en claro nunca sale de la base de datos.
  - Límite de intentos en el SERVIDOR: 5 PIN incorrectos por almacén en 10 minutos → la RPC
    rechaza y dice cuánto esperar. El límite del navegador era localStorage: se saltaba.
  - Para poder entrar SIN conexión, el login correcto guarda un **hash** (SHA-256 con sal) en
    el equipo y la app revalida con WebCrypto. Sin el PIN correcto nadie obtiene el hash.
  - `anon` pierde el permiso de leer `pin`, `pin_code`, `pin_salt` y `pin_hash` (grants por
    columna). El admin sigue viendo/editando los PIN en sus paneles.
- **Tarjetas: solo los últimos 4 dígitos.** Nueva columna `last4` (calculada sola); `anon`
  ya no puede leer el número completo. Las ventas guardan solo los 4 últimos y la migración
  recorta los números completos de las ventas antiguas. El admin conserva el número completo
  para editar la tarjeta; las pantallas de vendedor muestran `···· 4567`.
- **`deduct_sale_stock` ya no se ejecuta desde anon** (cualquiera podía restar stock). Se
  revoca cuando existe `register_sale` (migration-v5.13), que es la RPC que usa la cola.
- **Las ventas insertadas desde anon exigen `warehouse_id`** (antes `with check (true)`).
- Queda documentado (nota en la migración): la LECTURA de ventas/stock por anon es el modo
  offline-first de la app; cerrarla del todo exige sesiones en el servidor (trabajo futuro).

### Sincronización (bugs de la revisión)

- **El movimiento de tarjeta ya no se pierde**: iba dentro de un `catch {}` vacío; ahora se
  reintenta 3 veces y, si sigue fallando, aparece en el error de sincronización del banner.
- **Stock descontado en falso, arreglado**: en la ruta antigua, un fallo que no era de red al
  descontar marcaba el producto como hecho igualmente. Ahora el error sube y se reintenta.
- **Los errores no-red ya no se reintentan para siempre**: tras 10 intentos la venta pasa a
  «para revisar» con el motivo visible (`sync_failed`), en vez de reintentar cada 60 s eternamente.
- **«Deshacer» una venta en espera**: el ticket tras cobrar tiene «Deshacer» mientras la venta
  siga en la cola de este equipo (la retira y devuelve el carrito, la nota y el pago tal
  cual estaban) y el botón principal pasa a «Nueva venta». Si ya se está subiendo, avisa y
  sugiere anularla desde Historial.
- **Actualización sin sustos**: el service worker nuevo ya NO toma el control solo al
  instalar (antes `skipWaiting` + recarga automática podía borrar una venta a medias).
  Espera a que la persona toque «Actualizar» en el banner. El borrador del carrito de v5.16
  queda como segunda red de seguridad.

### Cobro e interfaz

- **Cantidad editable en el carrito**: se toca el número y se escribe la cantidad (con tope
  de stock y aviso «Sin stock suficiente: quedan N»), en vez de dar «+» diez veces.
- **«Stock guardado de hace X min»**: cuando no hay conexión, el banner (y el de Ventas)
  dice la antigüedad de los datos que se ven; el service worker sirve la copia guardada y
  antes eso era invisible. Nuevo módulo `js/data-freshness.js`.
- **Accesibilidad**: `aria-label` en los botones de solo ícono del carrito y del catálogo
  (añadir/quitar unidad), y más separación entre «+», «−» y «quitar» en pantallas táctiles.
- **El drawer del dashboard se cierra con Escape** (pendiente del REVIEW.md).
- **Código muerto eliminado**: `setup-wizard-v5.0.2.js` (55 KB idénticos a `setup-wizard.js`);
  `setup.html` carga directamente el canónico.

### Notas técnicas

- `listWarehouses()` / `getSettings()` / `listCards()` usan listas de columnas seguras (con
  `select *` darían error de permiso tras la migración). Variantes nuevas solo-admin:
  `listWarehousesAdmin()`, `getSettingsAdmin()`, `listCardsAdmin()` y
  `listCardsWithBalances({ includeNumber: true })`.
- El login por PIN guarda `mannol-pin-meta-<código>` (sal, hash y longitud) para el modo sin
  conexión y el auto-envío al completar los dígitos.
- `maskCard()` ahora también formatea valores ya recortados (`···· 4567`).
- Pruebas nuevas: hash/verificación de PIN, frescura de datos, bloqueo por intentos y
  «deshacer» de la cola (se detalla al final de esta sección en el repositorio).

## v5.15.0 (2026-11-23) — Barra flotante en el teléfono y nuevo formulario de producto

- **Barra superior en el teléfono**: en v5.13.2 solo se arregló en PC. En el teléfono y la tableta
  seguía siendo una franja cuadrada pegada a los bordes. Ahora flota separada de los bordes, con
  esquinas redondeadas, borde fino y sombra, igual que en PC y que las tarjetas. Vale para todas
  las pantallas y para los temas claro y oscuro. Con la app instalada en iPhone, la franja de la
  hora queda tapada para que el contenido no asome detrás.
- **Panel admin**: su barra superior también flota, en el teléfono y en PC.
- **Marca: ahora salen todas**. Antes era un campo con sugerencias que solo mostraba las marcas
  que coincidían con lo escrito. Como un producto nuevo empezaba con «MANNOL» puesto, las demás
  marcas añadidas no salían nunca.
  - Todas las marcas (las de Admin → Marcas y las que ya tienen los productos) salen como
    botones: se toca una y queda elegida.
  - «Otra marca» sirve para escribir una nueva. Se guarda bien escrita («fuchs titan» → «Fuchs
    Titan») y se añade sola a la lista de marcas, así que la verán todos.
  - Si la marca ya existe, aunque se escriba distinto («castrol»), avisa y usa la que ya está,
    sin duplicarla.
- **Formulario de producto rediseñado** (Admin → Productos → Nuevo / Editar):
  - Está en 5 bloques con título: Producto, Precio y stock, Comisiones, Venta por caja y Foto.
  - Al escribir el nombre se eligen solos la marca, la viscosidad y el tipo. Se pueden cambiar.
  - Al poner precio y costo se ve la ganancia por unidad («Ganas 7.00 USD por unidad»), o
    «Pierdes» en rojo si el costo es mayor.
  - La comisión del vendedor va primero, porque es la que suma en «Lo que llevas ganado». Si
    queda en 0, el formulario lo avisa.
  - La venta por caja se enciende con un interruptor. Se ponen los pomos por caja y los precios
    «desde N cajas» en filas, con el total por caja ya calculado. Antes había que escribir esos
    precios a mano en formato de código (JSON).
  - Los números aceptan coma o punto (22,50 o 22.50), y en el teléfono sale el teclado numérico.
  - Cada error sale en rojo debajo de su campo y no se guarda hasta corregirlo. El precio de
    venta ahora es obligatorio (antes se podía guardar un producto a 0).
  - Si se toca fuera del formulario con cambios sin guardar, pregunta antes de cerrarlo.
  - El interruptor «Se puede vender» oculta un producto de la venta sin borrarlo.
- **Arreglos**:
  - Editar un producto lo volvía a activar siempre. Ahora respeta «Se puede vender».
  - Si se cambiaba la foto pegando otro enlace, la lista seguía mostrando la miniatura de la foto
    vieja.
  - Venta por caja: el último precio vale para cualquier cantidad mayor. Antes, pasando el tope
    del último tramo, se volvía al precio de 1 caja. Se aplica al guardar el producto.
- **Pruebas**: 262, de ellas 42 nuevas: la lógica del formulario, el formulario en pantalla
  (marcas, errores, venta por caja, guardado) y que todo lo que carga la app y el admin quede
  guardado para abrir sin conexión.

## v5.14.0 (2026-11-23) — Lo que lleva ganado el vendedor

- **El vendedor ve lo que lleva ganado** en su pantalla (al entrar con el PIN del almacén y
  también si entra con usuario). La tarjeta «Lo que llevas ganado» muestra:
  - lo del mes en curso, lo de hoy y cuántas ventas y productos cuentan;
  - **lo del mes pasado**, para saber cuánto cobrar;
  - «Ver detalle por producto», con de dónde sale cada importe.
- **Cálculo**: monto fijo por cada producto vendido, el que configuras en Productos →
  «Comisión del vendedor (por unidad)», en MN o USD.
  - Cuenta lo que tenía el producto cuando se vendió: si cambias la comisión, vale para las
    ventas nuevas. En mayorista va por caja.
  - Solo cuentan las ventas completadas. Las pendientes salen aparte («por confirmar») y las
    canceladas no cuentan.
  - Las ventas hechas sin conexión cuentan, y la tarjeta avisa que están por subir.
- **Dos vendedores en un almacén** (uno de lunes a viernes y otro sábado y domingo):
  - Se configura en Admin → Almacenes → Editar → «¿Quién vende en este almacén?», con los
    nombres opcionales.
  - Cada venta cuenta para quien trabaja ese día.
  - En la pantalla salen los dos importes, con «Hoy» en el turno del día.
- **Admin → Comisiones vendedores** (antes «Comisiones locales»):
  - Muestra lo de cada almacén y turno por mes, con exportación CSV, y avisa de los productos
    sin comisión de vendedor.
  - Antes calculaba un % de lo vendido por almacén, que no es como se paga a los vendedores.
    El % es de los gestores, se configura en cada gestor y no cambia.
- **Arreglos**:
  - Guardar un almacén desde el admin (crear o editar) fallaba en silencio: el formulario
    mandaba un dato interno que la base de datos rechazaba, y aun así decía «Almacén guardado».
    Ahora guarda y, si algo falla, lo dice. Además, editar ya no manda el almacén al final de
    la lista.
  - Los totales de comisión por venta nunca llegaban a la base de datos, porque el nombre del
    campo se convertía mal. No se perdió nada: cada producto vendido guarda su comisión y de ahí
    se calcula todo. La exportación de ventas del admin también se calcula así.
- **Migración**: ejecutar una vez `supabase/migration-v5.14-vendedores.sql`, que añade 3
  columnas a almacenes y se puede repetir sin problema. Sin ella todo funciona, pero no se puede
  guardar quién vende (el admin lo avisa al guardar).
- **Pruebas**: 220, de ellas 25 nuevas (cálculo, mayorista, meses, turnos, guardado de
  almacenes). También se comprobó contra PostgREST 12, el mismo servidor de Supabase, con 2500
  ventas en un mes.

## v5.13.2 (2026-11-23) — La app en PC: menú fijo y barra superior flotante

En la computadora (pantallas de 1024 px o más) la app se veía mal: el contenido quedaba corrido a
la derecha con una franja vacía de 288 px a la izquierda, la barra superior era un bloque cuadrado
de borde a borde (desalineado con las tarjetas) y no había navegación visible (la barra inferior se
oculta en PC y el menú solo salía al tocar ☰). Causa: el CSS reservaba el sitio de un menú fijo que
la app nunca dibujaba.

- **Menú lateral fijo** a la izquierda, flotante y redondeado, oscuro como el del panel admin:
  logo, usuario, secciones (con la activa marcada), pantalla completa, cerrar sesión y atajos de
  teclado. Respeta los mismos permisos que antes. En portátiles de 768 px de alto se desplaza
  entero, así que ninguna sección queda escondida.
- **Barra superior flotante y redondeada**, alineada exactamente con el contenido; muestra la
  sección actual (Inicio, Ventas, Inventario…) en lugar de repetir el logo, que ya está en el menú.
- **Contenido centrado** con ancho máximo (antes se estiraba de lado a lado).
- **Almacén en 2 columnas** desde 1280 px: Resumen (4 cuadros en una fila) y Registrar venta a
  la izquierda, Cierre de caja a la derecha; debajo Inventario y Ventas recientes.
- **Inicio (elegir almacén)** más ancho, con los almacenes en 2 columnas y la barra flotante
  (antes era la columna del teléfono en medio de la pantalla).
- Fondo sin la banda oscura diagonal que partía la página en dos detrás de las tarjetas (como en el
  móvil desde la v5.11); un brillo verde muy suave.
- Avisos abajo a la derecha (arriba tapaban los botones de la barra). El botón flotante de kiosko
  se oculta cuando está el menú fijo (la misma opción está en el menú).
- **En el teléfono no cambia nada** (comparado píxel a píxel con la versión anterior).
- Pruebas: 195 (6 nuevas del menú en PC: fijo en PC, igual que antes en el móvil, sección activa,
  atajos, cambio PC ↔ móvil).

## v5.13.1 (2026-11-23) — Logo nuevo: gota de aceite + engranaje

- **Logo nuevo**: gota de aceite dorada sobre un engranaje blanco, con el verde de la app. Está en:
  - el ícono del teléfono al instalar la app (Android, iPhone y computadora) y en la pestaña del
    navegador;
  - la cabecera, el inicio, el menú lateral y el panel admin (antes había una gota genérica).
- Íconos preparados para cada sistema:
  - Android: ícono "a sangre" (sin bordes) para que el teléfono lo recorte con su forma (círculo,
    cuadrado redondeado…); antes el de 192 px tenía esquinas transparentes.
  - iPhone: ícono propio de 180 px y opaco; antes usaba uno con esquinas transparentes y salían negras.
  - Favicon de 32 px para la pestaña del navegador; el admin también tiene ícono ahora.
  - En tamaños pequeños el dibujo va más grande para que se distinga.
- El logo queda guardado para verse sin conexión (caché v34).
- Los 3 toques en el logo del inicio siguen abriendo el acceso admin.
- Pruebas: 189 (8 nuevas: tamaños, íconos opacos para Android/iPhone y guardado sin conexión).
- **En teléfonos que ya tienen la app instalada**:
  - Chrome en Android cambia el ícono solo en uno o dos días.
  - En iPhone y en otros navegadores (Yandex, etc.) hay que quitar el ícono de la pantalla de inicio y
    volver a agregarlo.
  - Dentro de la app el logo nuevo sale enseguida.

## v5.13.0 (2026-11-23) — Abrir y vender sin conexión, sin mezclar almacenes

- **La app abre sin internet.** La versión publicada nunca llegaba a instalar su modo sin conexión:
  el service worker se registraba al evento `load` de la página, que ya había pasado cuando cargaba
  `app.js` (verificado en el sitio publicado: 0 registros). Ahora se registra siempre.
  - La librería de Supabase va incluida en la app (`js/supabase-js.min.js`, antes venía de un CDN que
    sin internet fallaba y la app caía en **modo demo con almacenes de prueba**).
  - Sin conexión la app usa los últimos datos reales guardados en el equipo (almacenes, PIN, tasas,
    productos, stock, tipos, marcas, tarjetas, gestores). **Basta abrirla una vez con internet**: en
    segundo plano guarda lo necesario para vender en *cualquier* almacén de ese equipo.
  - El modo demo depende solo de la configuración (sin internet ya no aparecen datos de prueba).
  - Inicio sin conexión: aviso "almacenes guardados en este equipo"; si es la primera vez y no hay
    datos, lo explica con un botón Reintentar.
- **Cada venta se guarda primero en el equipo** (cola propia, ya no dentro del estado general donde
  podía pisarse; sin el tope de 500 que descartaba las más viejas) y se sube sola al volver internet
  (al reconectar, al abrir la app y cada 30 s; reintentos con espera creciente).
  - Ticket inmediato; sin conexión dice "Pendiente de subir" y a qué almacén se subirá.
  - "N por subir" en la venta; "Por subir" en el historial (sin acciones de estado hasta que suba).
  - Aviso con las ventas en espera: las de **este almacén** y, aparte, las de **otros almacenes**
    hechas en el mismo equipo. "Ver" las lista agrupadas por almacén; "Subir ahora".
  - El stock a la vista ya descuenta las ventas pendientes del mismo almacén.
- **Nunca se mezclan almacenes:**
  - Código de venta con el prefijo del almacén y sin repetirse (`VIB-2Q7P30RH`; el anterior `V-12345`
    se repetía cada 100 segundos).
  - Cada venta sube a SU almacén y descuenta SU stock, en una sola transacción en la nube (RPC
    `register_sale`, migración v5.13): o se guarda todo o nada.
  - Sin duplicados aunque la conexión se corte justo al subir (la nube reconoce la venta por su
    referencia única y no la guarda ni descuenta dos veces).
  - Ventas hechas con almacenes/productos de prueba o cuyo almacén ya no existe quedan "para revisar"
    (no se suben a otro almacén); se pueden copiar o descartar desde "Ver".
  - Antes una venta que fallaba a medias se reintentaba sin descontar el stock, y sin la librería
    cargada se daba por subida sin subirse: corregido.
- **Correcciones:**
  - Historial: con más de 50 ventas la vista fallaba (ReferenceError en la paginación).
  - Cancelar una venta completada no devolvía el stock (la función de la BD leía `productId` y las
    ventas guardan `product_id`) — corregido en la migración v5.13.
  - El indicador "Sin conexión" tapaba los botones de la cabecera; ahora cuelga bajo la cabecera y
    se oculta donde ya hay aviso. Textos de aviso con más contraste.
  - Los atajos de teclado respetan los permisos del menú (un PIN ya no abre Historial ni Gestores).
  - Doble toque en "Registrar venta" ya no puede registrar dos veces.
  - Con una hoja abierta (ticket, ventas en espera…) los avisos salen arriba: abajo tapaban el
    final del ticket.
- Pruebas: 181 (antes 139): cola, códigos, subida con nube simulada (respuesta perdida, sin red,
  almacén borrado, dos almacenes), historial. E2E con service worker real: primera visita con
  internet → sin conexión → ventas en dos almacenes → al volver internet cada una en su almacén, una
  sola vez, con el stock correcto. Migración probada en PostgreSQL 17 (dos veces seguidas, rol anon,
  concurrencia).
- **Pasos:** ejecutar `supabase/migration-v5.13-offline-sales.sql` una vez en Supabase → SQL Editor;
  luego abrir la app una vez con internet en cada equipo.

## v5.12.0 (2026-11-23) — Catálogo de venta por tipo y marca

- **Catálogo de venta con filtros de un toque** ("Abrir catálogo" / "Agregar más productos"):
  - Fila **Tipo**: Refrigerante, Líquido de freno, Filtros, Lubricantes, Aditivos y los que se creen
    en el admin. Fila **Marca**: MANNOL, Royal y las que se añadan. Cada chip dice cuántos productos
    hay; se combinan entre sí y con el buscador (p. ej. Royal + Refrigerante).
  - Los contadores se cruzan: al elegir una marca se ve cuántos hay de cada tipo en esa marca (los
    que quedan en 0 se atenúan). Tocar el chip elegido lo quita.
  - Solo aparecen tipos y marcas con productos; la fila de marcas, cuando hay 2 o más.
  - Si una búsqueda no da resultados con los filtros puestos, ofrece "Ver N en todo el catálogo".
  - El buscador ignora tildes y mayúsculas y busca todas las palabras (nombre, marca, código, viscosidad).
  - **En vivo**: lo que el admin cambia aparece en la venta sin recargar.
- **Admin → Categorías** (tipos de producto): botón "Crear las que faltan" para los 5 tipos, cuántos
  productos tiene cada uno, y al eliminar una categoría se elige a qué tipo pasan sus productos. Al
  borrar una subcategoría sus productos pasan a la principal. Ya no dice "guardada" si Supabase la
  rechazó (antes el error se perdía).
- **Admin → Marcas** (nuevo): lista con colores y orden, cuántos productos tiene cada una, "Añadir
  MANNOL y Royal" y "Añadir las marcas de tus productos". Al renombrar una marca se puede cambiar
  también en sus productos. Si falta la tabla en Supabase, explica los 4 pasos y copia el SQL.
- **Admin → Productos → "Tipos y marcas"** (Organizar productos): todos los productos en una lista
  con su tipo y su marca para cambiarlos de una vez; "Sugerir automáticamente" propone el tipo por el
  nombre (filtro, freno/DOT, refrigerante, aditivo, aceite/viscosidad) y la marca. Solo cambia tipo y
  marca (no toca precios ni imágenes). Unifica marcas escritas distinto ("mannol" → "MANNOL").
- Formulario de producto: la marca se elige de la lista (o se escribe una nueva, que se añade sola a
  Marcas; en minúsculas se capitaliza). El tipo muestra su ícono y las subcategorías.
- Filtros por tipo y marca también en Admin → Productos e Inventario (incluyen subcategorías; antes
  "Aceites de motor" no mostraba los productos de "Sintéticos").
- La tabla de productos del admin muestra el nombre actual de la categoría (antes, el guardado en el
  producto, que quedaba viejo al cambiarla).
- **Supabase**: `supabase/migration-v5.12-brands.sql` (una vez, en SQL Editor). Crea la tabla `brands`
  (todos leen, solo el admin escribe), añade MANNOL, Royal y las marcas de los productos, y crea los
  tipos que falten sin tocar las categorías existentes. Probado en PostgreSQL 17 con el esquema real:
  2 ejecuciones seguidas sin duplicar, permisos por rol (PIN lee; vendedor no escribe; admin sí).
- Modo demo (vista previa): categorías, marcas y productos editados en el admin quedan guardados en
  el navegador y la app los ve al instante. Datos demo con los 5 tipos y productos Royal.
- Tests: `tests/catalog-facets.test.js` (14 nuevos · 139 en total).
- Archivos: `js/catalog-facets.js` y `supabase/migration-v5.12-brands.sql` (nuevos) · `js/db.js` ·
  `js/demo-data.js` · `js/supabase.js` · `js/ui.js` · `js/views/` sales, admin, stock, catalog ·
  `css/mobile-ux.css` (§10) · `supabase/README.md` · `sw.js` (v32) · `js/version.js` · `package.json`.

## v5.11.0 (2026-11-23) — Pulido móvil: más relieve, menos peso

- **Textos apretados en una columna (0 en toda la app; antes 3)**:
  - **Admin → Transferencias → Solicitudes del personal**: el nombre del producto salía en 6 líneas
    de ~59 px y los datos en 17. Ahora cada solicitud es una ficha: producto + cantidad + estado
    arriba, origen → destino con el código como etiqueta, "Pedido por…", la nota y
    **Aprobar / Rechazar** como dos botones iguales debajo (en computadora, los botones a la derecha).
  - **Admin → Movimientos**: el aviso "¿Querés mover mercancía…?" (título en 5 líneas de 80 px)
    ahora tiene el texto a lo ancho y el botón "Nueva transferencia" debajo. Faltaba su icono.
- **Más relieve**: tres niveles de superficie en los dos temas (página → tarjeta → lo de adentro).
  Las filas dentro de una tarjeta (saldos de tarjetas, ranking, ventas recientes, solicitudes, filas
  de las tablas-tarjeta) tienen su propio tono, borde y canto de luz; en oscuro, la página es más
  oscura y las tarjetas un poco más claras, con bordes más visibles.
- **Secciones pesadas en el teléfono** (−16 % de alto en las 25 pantallas de largo fijo):
  - **Stock general**: los 4 almacenes en un carrusel que se desliza (antes uno debajo de otro);
    casillas "Solo bajo mínimo / agotados" como botones de 44 px. 3172 → 2061 px.
  - **Inventario** (app) y **Productos/Usuarios/Gestores** (admin): las tarjetas ponen los datos en
    una cuadrícula de 4 columnas según su largo (cortos de a 4, medianos de a 2, largos a lo ancho).
    Inventario 3521 → 2210 px.
  - **Movimientos**: filtros plegables (cerrados en el móvil, con el número de filtros activos).
  - **Dashboard admin**: KPIs compactos, accesos rápidos en una fila que se desliza, gráfica más
    baja; el ranking mostraba "1…" en vez del número; "Evolución" plana → una línea de texto.
  - **Inicio del vendedor**: gráfica de 7 días sin el hueco de debajo, la cifra del centro de la
    dona era ilegible (7 px) y ahora escala; KPIs compactos.
  - Pestañas de Transferencias en una fila deslizable; subtítulo genérico de la barra superior oculto.
- **Historial de ventas y Transferencias (app) en el móvil**: la tabla de 8–9 columnas escondía el
  total, el estado y las acciones fuera de la pantalla. Ahora cada venta es una ficha de 2 líneas
  (código, moneda, estado y total arriba; "Hoy, 14:05 · 3 ítems · gestor · vendedor" abajo) con un
  borde del color del estado; ocupa lo mismo que una fila de la tabla (65 px). Al tocarla se abre el detalle, que ahora trae **Completar /
  Cancelar venta / Reabrir**. En computadora sigue siendo la tabla de siempre.
- Catálogo, Usuarios y Comisiones (app) también como tarjetas en el móvil; Gestores (app): "Ver
  ventas" siempre a la derecha del nombre.
- Gráficas: etiquetas en HTML (antes texto SVG estirado e ilegible), líneas de 1–2 px reales.
- Iconos que faltaban: `info` y `activity` (dejaban un recuadro vacío).
- Tests: 4 nuevos (cuadrícula de las tarjetas y `formatWhen`) · 125 en total.
- Archivos: `css/mobile-ux.css` (§9) · `js/ui.js` · `js/charts.js` · `js/currency.js` ·
  `js/views/` admin, dashboard, sales-history, transfers, managers, catalog, users, commissions,
  warehouse-interior · `tests/pos-features.test.js` · `sw.js` (v31) · `js/version.js` · `package.json`.

## v5.10.0 (2026-11-23) — Escáner de códigos, más vendidos, conversor, cierre por WhatsApp

- **Escáner de códigos de barras con la cámara** (`js/barcode-scanner.js`, nuevo):
  - **Venta**: botón en el buscador → se escanean varios productos seguidos (pitido + vibración,
    contador, linterna si el teléfono la tiene, "Escribir código" si la cámara no está disponible).
  - **Admin → Productos → Nuevo/Editar**: botón en el campo **"SKU / código de barras"** → escanea el
    envase y guarda el código. Avisa si otro producto ya tiene ese código.
  - **Inventario**: buscar un producto escaneándolo.
  - Usa el lector nativo del teléfono (Chrome/Android) y, si no hay, **ZXing** (`js/zxing.min.js`,
    MIT, 336 KB) que solo se descarga la primera vez que se escanea en ese teléfono.
  - El código se busca en el SKU (tolera guiones/espacios y EAN-13 ↔ UPC-A).
- **Más vendidos en la venta**: hasta 6 botones con los productos que más salieron en ese almacén
  (últimos 30 días, con stock). Un toque = +1 unidad; muestra cuántas lleva la venta.
- **Conversor USD / EUR / MN en el inicio**: botón "Convertir" o tocar una tasa. Montos rápidos,
  separador de miles y las mismas tasas del día (con el margen incluido).
- **Cierre de caja por WhatsApp**: "Enviar por WhatsApp" arma el resumen del día (ventas, unidades,
  total, por moneda, más vendidos, quién cerró) y abre WhatsApp para elegir el chat. "Copiar" para
  Telegram/SMS. Muestra exactamente los montos de la tarjeta de cierre.
- **Inventario compacto en el móvil**: las 3 tarjetas de resumen en una fila (de ~700 px a 98 px),
  filtros en 2 filas y productos como tarjetas.
- **Tablas como tarjetas en el móvil** (≤ 640 px): Usuarios, Productos, Almacenes, Gestores y
  Transferencias del admin + Inventario. Cada fila es una tarjeta con etiquetas; en computadora
  siguen siendo tablas. Los reportes siguen deslizándose de lado.
- Otros: `addProduct` ya no añade productos agotados que no estaban en la venta; el icono del botón
  "Compartir" del ticket no se veía (faltaba `zap`); el service worker precarga `sales-stats.js`,
  `pin-utils.js` y `viscosity.js` (faltaban para usar la app sin conexión).
- Tests: `tests/pos-features.test.js` (14 nuevos · 121 en total).
- Archivos: `js/barcode-scanner.js` y `js/zxing.min.js` (nuevos) · `js/ui.js` · `js/currency.js` ·
  `js/sales-stats.js` · `js/app.js` · `js/admin-app.js` · `js/views/home.js` · `js/views/sales.js` ·
  `js/views/warehouse-interior.js` · `js/views/stock.js` · `js/views/admin.js` · `css/mobile-ux.css` §8 ·
  `sw.js` caché v30.

## v5.9.0 (2026-11-23) — PANEL ADMIN con el mismo estilo + tablas legibles en móvil

- **Admin con el estilo de la app**: `admin.html` ahora enlaza `css/mobile-ux.css` (después de su
  `<style>` propio). Fondo, bordes definidos y tarjetas flotantes iguales a la app; barra superior
  blanca translúcida con línea nítida; en escritorio la barra lateral flota separada de los bordes;
  accesos rápidos con relieve.
- **Tablas arregladas en móvil (admin y app)**: la regla anti-desborde de `styles.css` §17
  (`overflow-wrap:anywhere`) dejaba cada celda con ancho de UNA letra → "Producto", "Dirección"…
  se apilaban letra por letra (Productos medía 7256 px de alto, Almacenes 1941 px). Ahora cada fila
  ocupa una línea y la tabla se desliza de lado dentro de su tarjeta, con sombra que avisa que hay
  más columnas. Productos: 7256 → 1351 px; Ganancia: 5928 → 1466 px; Cierres: 3435 → 1245 px.
- **Admin táctil**: botones de 44 px en móvil (213 → 63 por debajo de 44 px en las 17 secciones),
  textos ≥ 11 px (55 → 17), KPIs en 2×2, aviso de comisiones con el botón en su propia línea,
  respeto de la muesca del iPhone (`viewport-fit=cover`).
- **Mini-gráficas del dashboard** (`js/charts.js`): el relleno usaba "x,y" donde solo va la x
  (`L97.00,17.04,30`, path inválido + 6 errores en consola). Corregido; además los puntos ya no se
  deforman en óvalos y la línea tiene grosor uniforme.
- `admin.html` · `css/mobile-ux.css` §7 · `js/charts.js` · `js/views/admin.js` (clase del aviso) ·
  `sw.js` caché v29.

## v5.8.1 (2026-11-23) — DISEÑO: líneas más definidas y tarjetas flotantes

- **Tarjetas flotantes**: sombra en capas (contacto + ambiente + caída larga y suave) en
  resumen, cierre de caja, inventario, ventas recientes, tasas, PIN y panel de venta.
  El fondo de la página baja un punto (gris azulado muy suave) para que las tarjetas
  blancas se despeguen. Las tarjetas dentro de otra tarjeta quedan planas, con borde,
  para no apilar sombras.
- **Líneas más definidas**: bordes y divisores con más contraste (`--border` 0.90 → 0.85,
  `--border-strong` 0.80 → 0.72); campos de texto con borde propio más marcado; pestañas
  activas con contorno.
- **Almacenes del inicio**: cada uno es su propia tarjeta flotante (antes una lista unida);
  al tocar, la tarjeta "baja" hacia la página (y en escritorio sube al pasar el ratón).
- **Header** blanco translúcido con línea inferior nítida (el del almacén tenía el fondo fijado
  en línea en `dashboard.js` y no respondía al CSS).
- **Teclas del PIN** con canto inferior, como botones físicos.
- **Modo oscuro**: fondo más profundo, bordes al 15 % y fondo "soft" distinto del de la tarjeta
  (antes KPIs y teclas se confundían con su tarjeta).
- `css/mobile-ux.css` §6 · `js/views/dashboard.js` · `sw.js` caché v28.

## v5.8.0 (2026-11-23) — DISEÑO: experiencia móvil (navegación, cobro, PIN, inicio)

> Medido en un teléfono de 390×844 (modo demo), mismo recorrido antes/después.

### 1. Barra inferior fija + botón de venta siempre a mano (BUG de raíz)
- **Qué pasaba**: la regla `[aria-label] { position: relative; }` (bloque «Tooltip» de
  `styles.css`) tenía la misma especificidad que `.bottom-nav` y `.fab` pero venía después,
  así que les quitaba el `position: fixed`. Resultado: Inicio / Ventas / Inventario / Más y el
  botón del carrito aparecían **al final de la página** (y=1766 px en una pantalla de 844 px).
  Ningún tooltip dependía de esa regla → eliminada.
- El header «sticky» tampoco se quedaba arriba: `.mobile-shell` tenía `overflow-x: hidden`,
  que lo convierte en contenedor de scroll y anula el sticky → `overflow-x: clip`.
- Barra con safe-area del iPhone, pestaña activa con «pill», FAB acoplado al centro; el FAB se
  oculta en Ventas (ya estás vendiendo). Al cambiar de sección se vuelve arriba.
- El botón flotante de «modo kiosko» tapaba la pestaña Inicio y en iPhone no funciona
  (Safari no tiene Fullscreen API) → pasa al menú lateral («Pantalla completa»), solo si el
  navegador lo soporta. Los atajos de teclado del menú se ocultan en pantallas táctiles.
- Toasts abajo y a todo el ancho (arriba tapaban el header).

### 2. Ventas: total y «Cobrar» siempre visibles
- Barra de cobro fija sobre la navegación (`#checkout-bar`): unidades, líneas, total y botón
  **Cobrar** que baja a la sección de pago. Se oculta sola cuando el botón real
  «Registrar venta» ya está a la vista (IntersectionObserver). Antes había que hacer ~480 px
  de scroll a ciegas para ver el total.
- Modales como **hoja inferior** en móvil (catálogo, menús, ticket): alcanzables con el pulgar.
  En táctil ya no se enfoca automáticamente el buscador (abría el teclado y tapaba el catálogo).
- Nombres de producto en 2 líneas (antes «MANNOL Ene…» no distinguía 5W-30 de 10W-40).
- Etiquetas cortas «Por unidad / Mayorista · caja» (partían en 2 líneas) y «TRANSF.» (se salía
  de la tarjeta).

### 3. Inicio compacto
- Sin el hero duplicado (logo + «MANNOL» ya están en el header) y con un solo aviso de margen.
- Almacenes como **lista táctil**: toda la fila entra (antes tarjeta de ~190 px + botón
  repetido), botón **Llamar** (`tel:`) que no dispara el PIN. Los 4 almacenes caben en la
  primera pantalla (antes 2).
- Sin la banda oscura diagonal en móvil: al ser `position: fixed` cortaba las tarjetas en
  diagonal (mitad blanca / mitad gris) y bajaba el contraste de los títulos.
- El botón ☰ del inicio no hacía nada (emitía `open-drawer` sin listener) → abre un menú
  (actualizar tasas, tema, pantalla completa, asistente) con la versión de la app.

### 4. PIN con teclado numérico propio
- Teclado 3×4 de 60 px, puntos de progreso, **envío automático** al completar los dígitos del
  PIN del almacén, vibración + «shake» al fallar. En táctil no se abre el teclado del sistema.
  Con teclado físico se sigue pudiendo escribir (input oculto accesible). Misma lógica de
  validación y límite de intentos (`pin-rate-limit.js`).
- El candado ahora se centra (faltaba la utilidad `.mx-auto`); «Volver» con área de 44 px.

### 5. Tacto y legibilidad
- Objetivos táctiles ≥ 44 px en pantallas táctiles (header, steppers, filas de stock, tabs);
  controles compactos (Hoy/Semana/Mes, filtro «bajo») con área ampliada invisible.
- Campos de texto a 16 px en táctil: iPhone ya no hace zoom al tocar buscar / vuelto / nota.
- Textos mínimos de 11 px (había badges de 8–10 px con estilo inline).

### Técnico
- `css/mobile-ux.css` (nuevo, cargado después de `styles.css`): toda la capa móvil agrupada
  por idea; solo tokens del tema (claro/oscuro).
- `css/styles.css`: eliminada la regla `[aria-label] { position: relative; }`.
- `js/views/home.js` (hero, tasas, lista de almacenes, menú), `js/views/pin-login.js`
  (teclado), `js/views/sales.js` (barra de cobro), `js/views/dashboard.js` (vista activa,
  pantalla completa en el menú), `js/ui.js` (foco de modales en táctil).
- `sw.js` caché v27 (+ `css/mobile-ux.css`). Sin migración SQL. Sin cambios en datos/lógica.

## v5.7.0 (2026-11-23) — DISEÑO: rediseño del interior del almacén

> Preview comparativo con capturas antes/después: `preview-rediseno.html` (en la carpeta de descargas).

### Qué cambió en la vista del almacén (empleado)
- **Hero de identidad**: tarjeta con gradiente esmeralda, chip del código, nombre grande y
  dirección/teléfono en una línea de metadatos (antes: texto suelto en dos líneas grises).
- **Resumen rediseñado**: el selector Hoy/Semana/Mes ahora es un segmented control DENTRO del
  card (una fila menos); KPIs en grid 2×2 — Ventas, **Total USD** (siempre visible, antes solo
  con movimiento), Unidades y **Ticket promedio** (nuevo); detalle por moneda como chips de
  color con punto del acento; estado vacío con icono y guía ("Toca Registrar venta").
- **Inventario con estados visibles**: barra de color izquierda (verde ok / ámbar bajo /
  rojo agotado), cantidad en pill del color del estado, mínimo de referencia («mín 5»),
  marca solo si es distinta de MANNOL (menos ruido) y nombre atenuado en agotados.
  La lista sube su límite de alto (18→22rem) para ver más productos de un golpe.
- **CTA «Registrar venta»** con gradiente y sombra propia; **«Cerrar caja de hoy»** se pone
  verde cuando hay ventas pendientes de cerrar.
- **Cierre de caja compacto**: stats en una fila con divisores (menos cajas dentro de cajas).
- **Ventas recientes** con borde izquierdo del color de la moneda.
- Todo con tokens del tema: respeta claro/oscuro sin duplicar estilos. Constantes sin uso
  del resumen viejo eliminadas.

### Técnico
- `css/styles.css`: nuevas clases `wh-hero`, `wh-chip`, `wh-meta`, `seg/seg-on`, `kpi-grid`,
  `kpi-cell`, `curr-chip`, `cta-sale`, `stat-row/cell`, `stock-row(.low/.out)`, `qty-pill`.
- `js/views/warehouse-interior.js`: template del dashboard/inventario reorganizado (mismos
  handlers y flujos; sin cambios de lógica de datos).
- 107 tests OK. `sw.js` caché v26. Sin migración SQL.

## v5.6.1 (2026-11-23) — FIX: PIN del almacén (incorrecto siempre + demora)

### Qué pasaba
- **"PIN incorrecto" aunque el PIN fuera correcto**: si el almacén no tenía su propio PIN y
  el row de `settings` en Supabase tenía `pinCode` en null/vacío, el valor null pisaba el
  default `2025` → el PIN esperado quedaba `null` y **ningún** PIN entraba. Además, si el PIN
  llegó a guardarse como número (columna numérica en Supabase), `"2611" !== 2611` fallaba.
- **Demora al entrar**: cada intento de PIN hacía un `await getSettings()` (viaje de red a
  Supabase) aunque el almacén ya tuviera su propio PIN. Igual en toda la app: settings y
  warehouses se re-consultaban en cada navegación.

### Arreglos
- `js/pin-utils.js` (nuevo, puro y testeado): `normalizePin`, `resolveExpectedPin`,
  `pinMatches` — comparación segura string/número y con trim de espacios.
- El login PIN ya **no consulta settings si el almacén tiene su propio PIN** (validación local,
  instantánea). El mensaje "PIN incorrecto" solo aparece cuando de verdad no coincide; si el
  almacén no tiene PIN configurado, avisa dónde configurarlo en vez de decir "incorrecto".
- **Caché TTL**: `getSettings` 60s y `listWarehouses` 30s (se invalidan al guardar) — la app
  entera deja de re-consultar Supabase en cada pantalla; el arranque en frío del plan gratis
  se siente una sola vez.
- 12 tests nuevos (107 total). `sw.js` caché v25. Sin migración SQL.

## v5.6.0 (2026-11-23) — Notificaciones en vivo + reportes de cierres

> Sin migración SQL nueva — usa las tablas de v5.5 (`transfer_requests`, `daily_closures`).
> Si vienes de v5.4 o anterior, ejecuta primero `migration-v5.5-transfers-closures.sql`.

### 🔔 Notificaciones en vivo de solicitudes
- **El admin se entera al momento**: suscripción en tiempo real (Supabase Realtime sobre
  `transfer_requests`). Cuando el personal envía una solicitud llega, sin recargar:
  beep corto (WebAudio, sin archivos), toast, banner destacado arriba del contenido con
  botón **Ver** (salta a Transferencias → Solicitudes) y el badge rojo de la sidebar se
  actualiza al instante.
- **Notification API**: si el navegador lo permite, además llega una notificación del sistema
  (con `tag` para no duplicar). Botón **"🔔 Activar notificaciones"** en la sidebar cuando el
  permiso aún no se otorgó ni se denegó.
- No notifica lo ya existente: solo solicitudes nuevas desde que abriste el panel.
- En demo el flujo completo es probabable: localStorage emite el evento `mannol-demo-requests-changed`.

### 📊 Reporte de cierres comparativo (admin → Cierres de caja)
- **Chips de período**: Esta semana (arranca lunes) / Este mes / Últimos 30 días.
- **Resumen del período**: total recaudado (+ promedio/día), ventas, unidades, cierres
  registrados y ticket promedio.
- **Comparativa por almacén** con barras (total USD) y promedio diario por local.
- **Top productos del período** agregados entre todos los cierres (máx 8).
- **Tabla por almacén** con cierres/ventas/unidades/total/prom-día/ticket-promedio y
  **export CSV del reporte** (`reporte-cierres-week|month|30d.csv`).

### 🧱 Técnico
- `sales-stats.js`: `reportPeriodRange` + `aggregateClosuresReport` + `dateKeyToMs` (puras, testeadas).
- `db.js`: `subscribeTransferRequests` (Realtime en producción, evento demo en localStorage);
  los writes demo emiten el evento para que la suscripción reaccione en vivo.
- `js/version.js` → 5.6.0 · `sw.js` CACHE v24 · 8 tests nuevos (95 total).

## v5.5.0 (2026-11-21) — FLUJO DE NEGOCIO: solicitudes de traspaso y cierre de caja

> ⚠️ **Requiere migración SQL (una vez)**: ejecutar `supabase/migration-v5.5-transfers-closures.sql`
> en Supabase → SQL Editor. Crea 2 tablas (`transfer_requests`, `daily_closures`) con RLS e índices.
> Sin la migración la app sigue funcionando; los dos flujos nuevos solo operan tras ejecutarla.

### 📦 Solicitudes de traspaso (personal ↔ admin)
- **El empleado pide mercancía**: en el interior del almacén, tab "Otros almacenes" → botón
  **Solicitar traspaso** por producto (elige almacén origen con disponibilidad, cantidad y nota).
- **"Mis solicitudes"** al pie del inventario: últimas 5 con estado (PENDIENTE / APROBADA / RECHAZADA).
- **El admin resuelve en Transferencias → "Solicitudes del personal"**: Aprobar mueve el stock
  (TRANSFERENCIA_SALIDA del origen + TRANSFERENCIA_ENTRADA al destino, con auditoría), Rechazar no
  toca stock. El badge rojo de la sidebar ahora suma transferencias + solicitudes pendientes.
- Regla anti-duplicados: índice único en BD — máx 1 solicitud PENDIENTE por (origen, destino, producto).
- Máquina de estados cerrada: PENDIENTE → {APROBADA, RECHAZADA, CANCELADA}; los finales no reabren.

### 💰 Cierre de caja diario
- **Interior del almacén → tarjeta "Cierre de caja"**: ventas/unidades/total del DÍA + desglose por
  moneda (siempre hoy, independiente del período elegido en el resumen).
- **"Cerrar caja de hoy"** guarda el snapshot; si ya había uno se actualiza con confirmación.
- **"Últimos cierres"** (7) plegable con fecha, ventas y responsable.
- **Admin → Sistema → "Cierres de caja"**: todos los almacenes con resumen por local, filtro,
  detalle por moneda y export CSV (columnas listas para Excel).

### 🧱 Técnico
- `js/sales-stats.js` nuevo: lógica pura compartida (stats de cierre + validación/máquina de estados
  de solicitudes) — testeada.
- Migración `migration-v5.5-transfers-closures.sql` + `schema.sql` actualizado para instalaciones nuevas.
- RLS por tabla: empleados escriben solicitudes y cierres; solo admins las resuelven.
- Demo: solicitudes y cierres persisten en localStorage (con seeds) para probar el flujo completo
  sin Supabase.
- `js/version.js` → 5.5.0 · `sw.js` CACHE v23 · 14 tests nuevos (87 total).

## v5.4.0 (2026-11-21) — UX: vender más rápido y panel más cómodo

### ⚡ POS (app del vendedor)
- **Búsqueda rápida inline**: en "Registrar venta" un buscador filtra productos al escribir y
  añade con un toque (Enter añade el primero). Ya no hace falta abrir el catálogo modal para
  la venta típica de 1-2 productos.
- **Calculadora de vuelto**: bajo el total, "¿Con cuánto paga el cliente?" — calcula el vuelto
  en la moneda seleccionada (efectivo, una sola moneda) o cuánto falta.
- **Ticket compartible**: al registrar la venta (online, offline o en cola) se abre un modal con
  el ticket y botones Compartir (Web Share → WhatsApp/SMS) y Copiar.
- **Comisiones solo para admins**: la línea "Comisión gestor/vendedor" de cada item del carrito
  ya solo la ve el admin — al vendedor le muestra el carrito limpio.

### 🏪 App del vendedor / interior de almacén
- **Resumen sin tiles en cero**: las KPIs muestran solo las monedas con actividad; las que están
  en 0 se resumen en una línea ("Sin movimiento: EUR · Transf.") en vez de ocupar media pantalla.
- **Badges de stock clicables**: "2 bajo" / "1 agotado" ahora FILTRAN la lista al tocarlos
  (segundo toque quita el filtro); lista vacía con CTA "Limpiar filtros".
- **Header sin código duplicado**: "Empleado · VIB · VIB" → "Empleado · Víbora".

### 🏠 Home y navegación
- **Hero compacto**: el bloque de marca ocupa una línea y las tasas/almacenes quedan visibles
  al abrir la app.
- **Banner de configuración descartable**: "No volver a mostrar" guarda la preferencia por
  dispositivo (el asistente sigue disponible en setup.html).
- **Abrir en el último destino**: la app recuerda la última vista del admin (dashboard, PIN o
  home) y reabre ahí al volver; los demás roles siguen entrando a su dashboard.

### 🖥️ Panel admin
- **Accesos rápidos compactos**: las 3 filas de tarjetas grandes se convirtieron en chips en
  una sola banda — las KPIs y gráficos quedan en la primera pantalla.
- **Tabla de Productos más densa**: la columna Marca se fusionó en el nombre y las comisiones
  G/V son un solo chip — más ancho para lo importante.
- **Sparklines con tooltip**: al pasar el mouse/dedo sobre la micro-tendencia de cada KPI se ve
  la fecha y el valor del día.
- **Export CSV en Productos y Usuarios** (además del de ventas/movimientos que ya existía):
  exporta lo filtrado, con las columnas listas para Excel.

### 🧰 Pulidos
- Targets táctiles ≥44px en botones de icono para pantallas táctiles (`pointer: coarse`).
- Búsqueda del historial ahora también cubre la **nota** y los **nombres de productos** de cada venta.

### Notas
- Sin cambios de esquema ni migración SQL en esta versión.
- `js/version.js` → 5.4.0 · `sw.js` CACHE v22 · `package.json` 5.4.0.

## v5.3.0 (2026-11-21) — MEJORAS: performance, filtros, imágenes más livianas y robustez offline

### ⚡ Performance (dashboard y consultas)
- **Dashboard ya no trae TODAS las ventas históricas**: `listSales({})` → `listSales({ from: ... })` y
  db.js filtra `created_at` EN LA BASE DE DATOS (índice `created_at`) con `.gte()/.lte()` en vez de
  traer todo y filtrar en el cliente. Con miles de ventas el panel vuelve a ser rápido.
- **Movimientos de stock**: buscador de texto (producto, usuario, nota, motivo) + **paginación**
  (50 por página con Anterior/Siguiente; las stats se calculan sobre todo el filtrado, no la página).
- `listStockMovements` acepta `from/to` en la query (server-side).

### 🖼️ Imágenes (GitHub + WebP + miniaturas)
- **Miniatura 200px automática**: al subir una imagen se generan DOS archivos WebP — la principal
  (máx 1200px) y `{nombre}-thumb.webp` (máx 200px) — en GitHub (Contents API), Supabase Storage o
  data URL según la config. Nuevo campo `products.thumb_url`.
- **La tabla de Productos ahora muestra la miniatura** de cada producto (antes texto solamente).
- Nuevo `supabase/migration-v5.3-improvements.sql` (ejecutar en SQL Editor) + `schema.sql` actualizado
  para instalaciones nuevas. Al cambiar/borrar imagen se limpia también la miniatura huérfana.

### 🎛️ Panel admin más cómodo
- **Filtros en las tablas**: Productos (buscar por nombre/marca/SKU + categoría + estado activo/inactivo),
  Usuarios (buscar + rol), Movimientos (texto libre). Los filtros restauran el foco tras re-render.
- **Precios en lote**: botón "Precios en lote" en Productos — cambia el precio de todos los productos
  filtrados a la vez (% / monto fijo / precio exacto) con vista previa y confirmación.
- **Sparklines en las KPI cards** del dashboard (Ingresos/Ventas/Unidades: micro-tendencia de `N` días,
  nuevo helper `sparkline()` en charts.js).
- **Exportar CSV del período** junto a los botones 7d/30d/90d/1 año.
- **Paleta de comandos Ctrl+K adaptada al admin**: secciones reales del panel + acciones rápidas
  (precios en lote, comparar almacenes, tema, refrescar). `global-search.js` ahora acepta
  `navItems`/`extraActions`; admin.js expone `window.__adminNavigateTo`.
- **Alertas de stock bajo al abrir el admin** (1 vez por día): toast + notificación push con los
  productos en el mínimo (`notifyLowStock` en push-notify.js).

### 📲 PWA — actualizaciones visibles
- **Banner "Nueva versión disponible"** (`js/update-banner.js`): cuando sw.js trae cambios, el
  usuario ve el banner con botón «Actualizar» (SKIP_WAITING + recarga) en vez de esperar.
  admin.html ahora TAMBIÉN registra el service worker aunque se abra directo.
- sw.js: caché v21 + handler de mensajes SKIP_WAITING.

### 🛡️ Robustez (requiere ejecutar el SQL nuevo)
- **Descuento de stock atómico al sincronizar ventas offline**: nueva RPC `deduct_sale_stock` —
  solo descuenta si hay stock suficiente, así dos puestos que vendieron lo mismo sin internet
  **ya no dejan el inventario en negativo**. Los items sin stock vuelven en `shortages` y la app
  avisa "venta sincronizada con revisión". Fallback automático al desconto clásico si la RPC no
  está instalada (instalaciones viejas siguen funcionando).
- **Auditoría de PIN**: cada intento fallido queda en la nueva tabla `pin_attempts` (best-effort,
  no bloquea nada si falla) — detección de accesos no autorizados.

### ✨ Pulido
- **Focus trap completo en modales** (Tab cicla dentro, foco restaurado al cerrar) — ui.js.
- **Copys unificados** al español neutro: eliminados los restos de voseo ("Tenés", "Seleccioná",
  "Conectá", "Volvé", "Hacé", "¿No sos administrador?"...) para la audiencia cubana.

### 🧪 Tests
- Nuevo `tests/sale-commissions.test.js` (6): helper puro `sumCartCommissions()` extraído del
  checkout retail de sales.js — el cálculo de comisiones ahora está testeado.
- Nuevo `tests/weekend-rule.test.js` (9): regla de fin de semana (`shouldRedirectWeekend` +
  `resolveEffectiveWarehouse`) — redirección, auditoría, fallbacks y días hábiles.
- Suite completa: **8 archivos, 73 tests OK**.

### ⚠️ PASO MANUAL (una vez): ejecutar `supabase/migration-v5.3-improvements.sql` en Supabase → SQL Editor.
- Añade `products.thumb_url`, la RPC `deduct_sale_stock` y la tabla `pin_attempts` (idempotente).
- Sin ejecutarlo, la app sigue funcionando (miniaturas fallan silenciosamente y el desconto usa el método clásico).

### Versiones
- sw.js: caché v21. package.json 5.3.0. js/version.js 5.3.0.

## 🆕 Archivos nuevos añadidos (v5.0.0)

| # | Archivo | Tamaño | Descripción |
|---|---------|--------|-------------|
| 1 | `setup.html` | 3 KB | Página standalone del asistente de configuración de Supabase |
| 2 | `js/setup-wizard.js` | 54 KB | Lógica del wizard: 7 pasos guiados, copiar SQL, test de conexión en vivo, generación dinámica del SQL del admin, validación de credenciales, descarga de `supabase-config.js` |
| 3 | `css/setup-wizard.css` | 16 KB | Estilos del wizard (mismo sistema de diseño OKLCH esmeralda + dark mode, responsive móvil) |

## ✏️ Archivos modificados (v5.0.0)

| # | Archivo | Líneas | Cambio |
|---|---------|--------|--------|
| 1 | `js/supabase.js` | +104 | Soporte de configuración desde `localStorage` (clave `mannol-supabase-config-v1`) además del archivo. Nuevas funciones exportadas: `getStoredSupabaseConfig()`, `saveStoredSupabaseConfig()`, `clearStoredSupabaseConfig()`, `SUPABASE_CONFIG_STORAGE_KEY`. localStorage toma **precedencia** sobre el archivo (intención más reciente del usuario). |
| 2 | `js/views/home.js` | +44 | Importa `isSupabaseConfiguredAsync` y muestra banner verde "Conecta MANNOL con Supabase" cuando no está configurado, con botón directo al wizard. |
| 3 | `index.html` | +6 | Enlace al wizard (`setup.html`) en la pantalla de error de bootstrap. |

## 🐛 Fix en v5.0.1 — Aceptar nuevo formato de API key de Supabase

Supabase cambió recientemente el formato de las API keys en proyectos nuevos. Antes todas las anon keys eran JWTs empezando con `eyJ...`, pero los proyectos creados después de ~2024 usan el nuevo formato `sb_publish_...`.

| # | Archivo | Cambio |
|---|---------|--------|
| 1 | `js/setup-wizard.js` | `isValidAnonKey()` ahora acepta ambos formatos (`sb_publish_` y `eyJ`). Nueva función `isSecretKey()` detecta si alguien pega `sb_secret_` por error y muestra warning rojo. Actualizado el placeholder, hint y mensaje de error del paso 5. |

**Causa:** El usuario con un proyecto nuevo de Supabase no podía pasar la validación porque su anon key empezaba con `sb_publish_` en lugar de `eyJ`.

## 🧹 Archivos no tocados

Todos los demás archivos del repo se mantienen idénticos al upstream (`main`):
- `js/db.js`, `js/auth.js`, `js/image-upload.js`, `js/app.js`, `js/admin-app.js`
- `js/views/*.js` (14 vistas: home, dashboard, sales, stock, etc.)
- `supabase/*.sql` (schema, policies, seed, lifecycle-cleanup)
- `admin.html`, `css/styles.css`, `sw.js`, `manifest.webmanifest`, etc.

## ✅ Tests realizados

Probado con navegador headless (agent-browser):
- ✅ Wizard carga sin errores en consola
- ✅ Navegación entre los 7 pasos funciona
- ✅ Las 3 pestañas SQL cargan contenido (schema: 16,078 chars, policies: 23,489 chars, seed: 10,845 chars)
- ✅ Botón Copy funciona en cada pestaña
- ✅ El SQL del admin se actualiza dinámicamente al pegar el UUID
- ✅ Validación de credenciales: alerta roja para inválidas, verde para válidas
- ✅ Guardar credenciales las persiste en `localStorage`
- ✅ Auto-avanza al siguiente paso tras guardar
- ✅ Banner aparece/desaparece correctamente en home según estado
- ✅ Modo dark funciona
- ✅ Responsive móvil (390×844) funciona
- ✅ La app sigue funcionando en modo demo cuando no hay configuración

12 capturas de verificación disponibles en `/home/z/my-project/download/`:
- `wizard-step1-welcome.png` … `wizard-step7-done.png` (7 pasos del wizard)
- `wizard-step1-dark.png` (modo dark)
- `wizard-mobile-iphone.png`, `wizard-mobile-sql.png` (responsive móvil)
- `app-home-banner-shown.png` (banner en home sin configurar)
- `app-home-after-config.png` (home con Supabase configurado, sin banner)

---

# 🚀 v5.1.0 — Mejoras de usabilidad + imágenes en GitHub

## 🐛 Fixes

### 1. Agregar un producto se quedaba cargando y no guardaba (CRÍTICO)
**Causa raíz (2 bugs combinados):**
- El diálogo "Nuevo producto" del **Catálogo** no enviaba el campo `brand`
  (es `NOT NULL` en la BD → el INSERT fallaba con error de constraint).
- El diálogo de **Productos del admin** enviaba campos legacy
  (`commission`, `commissionCurrency`) que **no existen** en la tabla
  `products` → error PGRST204 de PostgREST.
- `saveProduct()` **tragaba** ambos errores en silencio: la UI mostraba
  "Producto guardado" pero nada se guardaba.

**Solución:**
| Archivo | Cambio |
|---|---|
| `js/db.js` | `saveProduct()` ahora sanitiza el payload contra la lista real de columnas (`PRODUCT_COLUMNS`), completa `brand` con "MANNOL" si falta, y **lanza el error real** en vez de tragárselo. |
| `js/views/catalog.js` | Campo "Marca" en el diálogo (default MANNOL), botón con estado "Guardando…", y el error real se muestra en un toast. |
| `js/views/admin.js` | Quitados los campos legacy del payload; botón con estado de guardado; errores visibles. |

### 2. Confirmar transferencias fallaba (bug oculto encontrado)
El constraint de `stock_movements.reason` no incluía los motivos
`TRANSFERENCIA_SALIDA` / `TRANSFERENCIA_ENTRADA`, así que al confirmar
una transferencia el INSERT de auditoría fallaba y el stock no se movía.

**→ Ejecutar `supabase/migration-v4-transfer-reasons.sql` en el SQL Editor
de Supabase (es idempotente, se puede correr varias veces).**
También corregido en `schema.sql` para instalaciones nuevas.

## ✨ Mejoras

### 3. Gestor que refirió = desplegable con nombres (Registrar venta)
Antes había que escribir la SIGLA a mano (CM, AR…). Ahora es un
`<select>` con todos los gestores activos: "Nombre (SIGLA)", opción
"— Sin gestor —", y debajo muestra teléfono/código del gestor elegido.
Aplica a ventas retail y mayorista. Archivo: `js/views/sales.js`.

### 4. Nueva sección "Stock general" en el Admin
Admin → Gestión → **Stock general**:
- 4 tarjetas globales: unidades totales, con stock, bajo mínimo, agotados.
- **Stock separado por almacén (local)**: una tarjeta por almacén con su
  listado de productos y cantidades.
- **Matriz producto × almacén**: filas = productos, columnas = cada local,
  con Total, mínimo y estado (OK / Bajo / Agotado).
- Filtros: búsqueda, por almacén, "solo bajo mínimo/agotados", "solo agotados".
- Exportar CSV.
Archivo: `js/views/admin.js` (`mountStockPanel`).

### 5. Transferencias multi-producto desde Movimientos
Admin → Movimientos → "Nueva transferencia": ahora elegís **almacén origen
y destino** y aparece un **desplegable/lista con TODOS los productos** con el
stock disponible en el origen, donde podés **escribir la cantidad a mover de
cada uno** (0 = no mover). Valida que no muevas más del stock disponible y
crea las transferencias en lote (cada producto = una transferencia
pendiente en el panel Transferencias). Archivo: `js/views/admin.js`.

### 6. Imágenes de productos guardadas en GitHub 🆕
Las imágenes son lo que más pesa y agotaban el free tier de Supabase (1 GB).
Ahora las imágenes se suben **a tu repo de GitHub** vía la API de Contents y
se sirven desde `raw.githubusercontent.com` (o el CDN que configures).

- **Nuevo archivo:** `js/github-storage.js` (subida/borrado/test de conexión).
- **Nuevo panel:** Admin → Sistema → **Almacenamiento**: configuras owner,
  repo, rama, carpeta y token (fine-grained con permiso *Contents: Read and
  write*). El token se guarda solo en el dispositivo (localStorage), nunca
  se sube al repo. Guía paso a paso incluida en el panel.
- **Prioridad de subida:** GitHub → (si falla) Supabase → (modo demo) dataURL.
  Nunca se pierde una imagen.
- Al reemplazar/borrar un producto, la imagen anterior se intenta borrar
  del repo automáticamente.
- Archivo de ejemplo: `js/github-config.example.js` (opcional, para
  preconfigurar owner/repo sin token).

### 7. Alineación, tipografía y anti-desborde (CSS)
Bloque de fixes al final de `css/styles.css`:
- Tablas: textos con corte limpio, celdas numéricas alineadas y con
  números tabulares; sin carteles fuera de lugar.
- Badges con elipsis, títulos con `overflow-wrap`, hijos de flex/grid con
  `min-width:0` (fix clásico de desborde), selects/inputs dentro de su
  columna, toasts y modales adaptados a pantallas angostas,
  nav del admin con elipsis, imágenes acotadas a su contenedor.

## 🔄 Otros cambios
- `sw.js`: `CACHE_VERSION` → `mannol-pos-supabase-v9` (fuerza refresco de
  la PWA) + nuevos archivos en la precache.
- `js/types.js`: etiquetas de los motivos de transferencia.
- `package.json`: versión 5.1.0.

## 📋 Pasos posteriores a la subida
1. Subir todos los archivos del zip al repo (reemplazando los existentes).
2. **Supabase → SQL Editor → ejecutar `supabase/migration-v4-transfer-reasons.sql`.**
3. En la app: Admin → Sistema → **Almacenamiento** → configurar GitHub
   (owner `mannollubricantes21-lang`, repo `Mannol`, rama `main`,
   carpeta `product-images`) + token fine-grained con
   *Contents: Read and write* → "Probar conexión".
4. Cerrar y reabrir la app dos veces para que el Service Worker
   actualice la caché (o limpiar datos del navegador).

## v5.1.1 (2026-09-11)
- FIX: el pie del menú decía "MANNOL Supabase v4" (etiqueta antigua hardcodeada que confundía al verificar la versión). Ahora usa js/version.js (única fuente de verdad): "MANNOL POS v5.1.1 · build 2026-09-11".
- sw.js: cache v10 (fuerza actualización de clientes al publicar).
- Añadido INSTALACION_SUPABASE.md: guía paso a paso para saber qué SQL ejecutar en Supabase según el estado de tu BD.

## v5.1.2 (2026-09-11)
- FIX CRÍTICO: spinner infinito en el panel de Productos del admin al añadir/editar un producto (el producto SÍ se guardaba, pero la lista no se volvía a renderizar). Causa: se llamaba a mountProductsPanel(content) sin el parámetro `gen`, por lo que el guard `gen !== tabGeneration` abortaba el render. Corregido en 16 llamadas (Usuarios, Productos, Categorías, Almacenes, Gestores, Tarjetas) + guard defensivo `gen = gen ?? tabGeneration` en cada panel.
- NUEVO: Entrada / ajuste de stock por almacén. Nuevo diálogo desde Admin → Stock (botón "Entrada de stock" y botón "Ajustar" por producto) y desde Admin → Productos (icono de cajas por producto). Elige producto + almacén, muestra el stock actual, chips rápidos (+1/+6/+12/+24, -1), motivo y nota. Usa la RPC atómica adjust_stock y registra auditoría en stock_movements.
- db.js: adjustStock ahora propaga el error real (antes lo tragaba en silencio).
- sw.js: caché v11.

## v5.1.3 (2026-09-11 / build 2026-09-12)
- FIX: tab "Otros almacenes" (interior de almacén) mostraba "Cargando..." eterno. Ahora distingue cargando / error / vacío, muestra explicación de permisos por almacén y botón Reintentar.
- Stock panel (admin): aviso amarillo si no hay ninguna fila de stock visible (permisos RLS por almacén / rol del usuario).
- CSS v5.1.3: bloque anti-desborde extra en admin (badges, tablas, KPIs, toasts, grid).
- sw.js: caché v12.

## v5.1.9 (2026-09-12) — FIX 22P02: el id "pin-..." rompía la subida de ventas

### Cómo se encontró (gracias al banner de errores de v5.1.8)
El banner mostró el error real: `[22P02] invalid input syntax for type uuid: "pin-1789088327857"`.
Las sesiones por PIN generan ids de usuario `pin-<timestamp>` (js/views/pin-login.js).
Ese valor viajaba a `sales.user_id`, que en la BD es columna **uuid** → Postgres
rechazaba la venta. Lo mismo rompía en silencio:
- `adjust_stock(p_user_id uuid)` → **el stock de las ventas nunca se descontaba**.
- `card_movements.user_id` / `card_movements.sale_id` (sale_id es uuid y sale.id es "S-...").
- `update_sale_status(p_user_id uuid)` al cancelar.

### FIX APP — sanitizado de UUIDs en TODAS las escrituras (db.js)
- Nuevos `isUuid()` / `nullIfNotUuid()` exportados.
- `sanitizeSaleRow`: las 6 columnas uuid de `sales` (warehouse_id, user_id,
  manager_id, card_id, original_warehouse_id, weekend_warehouse_id) ahora
  descartan valores no-uuid → la venta sube con esos campos en null y el
  nombre del usuario (text) se conserva. Las ventas atascadas suben solas.
- `adjustStock` / `updateSaleStatus`: parámetros uuid sanitizados → el stock
  vuelve a descontarse aunque el usuario sea PIN.
- `recordCardMovementForSale`: sale_id y user_id sanitizados.
- `sanitizeSettingsRow`: weekend_warehouse_id sintético descartado.
- tests/sale-row.test.js: +6 casos uuid (incluye el caso real "pin-1789088327857").
  Verificación end-to-end contra la BD real: fila con id "S-..." y sin user_id → **201 Created**.
- sw.js: caché v19. package.json 5.1.9.

## v5.1.8 (2026-09-12) — El banner muestra el error real de sincronización

### Diagnóstico confirmado (probes REST contra la BD real)
- El SQL v5.1.7 SÍ se ejecutó bien: las 5 columnas existen y la verificación
  "VENTAS EN LA NUBE 0" es normal (el editor SQL solo muestra el último resultado).
- INSERT y UPSERT anónimos a `sales` devuelven **201 Created** — la base de datos
  ya acepta ventas sin problema. NO hace falta ejecutar más SQL.
- Si las ventas siguen "pendientes", el dispositivo está ejecutando **JavaScript
  viejo desde la caché del Service Worker**. Solución: actualizar la página 2 veces
  (o limpiar datos del sitio) y verificar el pie del menú: "MANNOL POS v5.1.8".

### FIX APP — transparencia total en el banner de pendientes
- `offline-sync.js`: nuevo `getLastSyncError()` — guarda código + mensaje real del
  último fallo de subida (ej. `[PGRST204] Could not find the 'X' column...`).
- `sync-banner.js`: si hay ventas pendientes y el último intento falló, el banner
  muestra el error exacto en rojo y, si es un error de columnas/permisos
  (PGRST*/42501), añade el aviso amarillo "Actualiza esta página 2 veces".
- Así cualquier fallo futuro se puede reportar con una simple captura del banner.
- sw.js: caché v18. package.json 5.1.8.

## v5.1.7 (2026-09-12) — FIX DEFINITIVO: ventas pendientes (faltaban columnas en la BD)

### Por qué seguía fallando tras el SQL v5.1.6
Dos causas encadenadas, confirmadas con probes REST contra la BD real:

1. **Faltaban columnas en la BD** (la migración v2 de "fin de semana" nunca se ejecutó):
   `sales.weekend_redirect`, `sales.original_warehouse_id`, `sales.weekend_warehouse_id`,
   `settings.weekend_warehouse_id`, `settings.weekend_redirect_enabled`.
   Cada venta fallaba con `PGRST204: Could not find the 'weekend_redirect' column of 'sales'`.
2. **La app enviaba campos fantasma**: las ventas encoladas llevan `_syncAttempts` →
   se convertía en `_sync_attempts` (columna inexistente) → **cada reintento fallaba
   aunque todo lo demás estuviera bien**. También `settings` enviaba
   `weekend_warehouse_name` (caché solo-app).

### FIX SQL — NUEVO `supabase/migration-v5.1.7-sales-weekend.sql`
- Añade las 5 columnas faltantes (idempotente, no toca datos) + 2 índices.
- **Hay que ejecutarlo en Supabase → SQL Editor** (Paso B, script 4).
- Al ejecutarlo, las ventas atascadas en la cola suben solas en <1 min.

### FIX APP — blindaje anti columnas fantasma (db.js)
- Nuevo `sanitizeSaleRow()` (whitelist `SALE_COLUMNS`): descarta cualquier campo
  que no sea columna real de `sales` (ej. `_sync_attempts`) antes de guardar.
  Ya no puede volver a pasar el error PGRST204 en ventas, venga de la UI o de la cola offline.
- Nuevo `sanitizeSettingsRow()` (whitelist `SETTINGS_COLUMNS`): el guardado de
  configuración ya no falla por `weekend_warehouse_name`.
- `schema.sql`: instalaciones nuevas ya incluyen las columnas de fin de semana.
- tests/sale-row.test.js: 5 tests. sw.js: caché v17. package.json 5.1.7.

## v5.1.6 (2026-09-12) — FIX: las ventas ya no se quedan "pendientes" + viscosidad automática

### 1) Ventas pendientes que nunca se subían (FIX CRÍTICO, requiere SQL)
- SÍNTOMA: al registrar una venta desde un acceso por PIN, quedaba en la cola ("1 venta(s) pendiente(s)") para siempre y el admin nunca la veía.
- CAUSA RAÍZ confirmada contra la BD real: el PIN no crea sesión de Supabase (rol `anon`) y las políticas RLS de `sales` solo permitían INSERT/SELECT a `authenticated`. Cada intento fallaba con `42501 new row violates row-level security policy for table "sales"`.
- FIX (SQL): NUEVO `supabase/migration-v5.1.6-sales-pin.sql` con 2 políticas:
  - `sales_insert_pin` — permite registrar ventas desde sesiones PIN.
  - `sales_read_pin` — permite ver las ventas (dashboard del vendedor, historial) y evita duplicados en la resincronización.
- Editar/cancelar sigue por la RPC `update_sale_status` (security definer), que ya funcionaba con PIN.
- `policies.sql` incluye ambas políticas para instalaciones nuevas.
- ⚠️ ** Hay que ejecutar el SQL en Supabase (SQL Editor) — la app sola no basta.**

### 2) Productos: la viscosidad se rellena sola desde el nombre
- El nombre ya trae la viscosidad ("MANNOL 5W-30 Longlife") — ya no hay que escribirla dos veces.
- NUEVO `js/viscosity.js`: detecta 5W-30 / 10W40 / 15W/40 / SAE 30 / ISO VG 46 / ATF / DOT 4 dentro del nombre.
- Admin → Nuevo/Editar producto: al escribir el nombre, el campo Viscosidad se rellena automáticamente (editable, nunca pisa un valor escrito a mano). El campo sigue siendo opcional.
- tests/viscosity.test.js: 15 tests.
- sw.js: caché v16. package.json 5.1.6.

## v5.1.5 (2026-09-12) — NUEVO: añadir stock a cada almacén por separado (Admin → Stock)
- La sección "Stock por almacén (local)" ahora tiene entrada directa por local:
  - Botón **+** en la cabecera de cada tarjeta de almacén → abre el diálogo de entrada con ESE almacén ya preseleccionado.
  - Botón **+** junto a cada producto dentro de la tarjeta → ajusta ESE producto en ESE local (producto y almacén preseleccionados).
  - Si el local está vacío: mensaje "Sin stock en este local todavía" + botón "Añadir el primero".
- Texto de ayuda bajo el título de la sección explicando los nuevos botones.
- El diálogo sigue siendo el mismo (stock actual en vivo, chips rápidos, motivo, nota, RPC atómica adjust_stock con auditoría).
- sw.js: caché v15. package.json 5.1.5.

## v5.1.4 (2026-09-12) — FIX: el index rebotaba al admin y no dejaba entrar por PIN
- CAUSA: `app.js` redirigía automáticamente index → admin.html siempre que hubiera una sesión de admin guardada en el dispositivo (`localStorage`), y además `subscribeAuth` restauraba el admin en cada carga aunque el dispositivo estuviera en sesión PIN. El dueño no podía abrir la app de almacenes ni verificar el stock como empleado.
- FIX: eliminada la redirección automática. El index vuelve a ser el hub de entrada:
  - El admin aterriza en el home (tasas + almacenes + PIN) con un nuevo botón **"Abrir panel admin"** (solo visible con rol admin).
  - El admin puede entrar por PIN al interior de sus almacenes como antes.
  - La sesión PIN ya no es sobrescrita por la sesión de Supabase al recargar.
  - El resto de roles (gestor/vendedor) mantienen el comportamiento original (dashboard al abrir).
- `admin.html` sigue funcionando igual (acceso directo o desde el botón del home).
- sw.js: caché v14. package.json 5.1.4.

## v5.1.3b (2026-09-12) — FIX DE BASE DE DATOS: stock invisible para accesos por PIN
- CAUSA RAÍZ confirmada con la BD real: el acceso por PIN de almacén no crea sesión de Supabase (rol `anon`) y las políticas RLS de `stock` solo permitían lectura a `authenticated`. El interior del almacén veía SIEMPRE 0 filas (stock añadido invisible + "Otros almacenes" vacío/cargando).
- NUEVO `supabase/migration-v5.1.3-pin-stock.sql`: política `stock_read_pin` (lectura anon de stock, solo lectura; escribir sigue exigiendo admin/gestor) + verificaciones automáticas + secciones opcionales (movimientos por PIN, asignar almacenes al usuario yandriel).
- `policies.sql`: incluye la misma política para instalaciones nuevas.
- `INSTALACION_SUPABASE.md`: nuevo apartado "añadí stock y NO aparece / Otros almacenes carga eterno" con diagnóstico.
- sw.js: caché v13. Sin cambios funcionales en la app (el fix es 100% SQL).

## v5.16.0 — Cobro más seguro (2026-11-24)
- **Pago en varias monedas validado:** ya no se puede registrar si no cuadra con el total. Línea en vivo «Falta / Sobra / Pago completo» y botón «Resto» por moneda; el botón de registrar se deshabilita (con el motivo) hasta que cuadra.
- **Montos en su moneda:** `paidMN`/`paidEUR` se guardan en pesos/euros y `payments[].amountUSD` / `exchangeRate` llevan la conversión con la tasa del día (antes el total en USD se guardaba como MN/EUR). Sin tasa de cambio no se vende en esa moneda (USD siempre funciona).
- **Vuelto** calculado en la moneda elegida (antes comparaba contra el total en USD).
- **Errores visibles:** `handleRegister` captura excepciones y avisa; el botón muestra «Registrando…».
- **Stock** de menudeo se recomprueba al registrar. **Tarjeta obligatoria** si hay pago por transferencia.
- **Borrador del carrito** por almacén (12 h): sobrevive a recargas y actualizaciones.
- Gestores y tarjetas se reintentan si fallan al cargar.
- Nuevo `js/payment-utils.js` (+ tests) añadido a la precarga del service worker; `CACHE_VERSION` v38.
- **Pendiente (no incluido):** endurecer RLS de Supabase (PIN, `sales`, `cards` legibles por `anon`) — ver documento de revisión.
