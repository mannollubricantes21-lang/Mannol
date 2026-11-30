# Rutas legacy de sincronización — decisión explícita por ruta (v5.48.0)

> Fase 3 del plan de mejoras: «limpieza de los caminos antiguos de
> sincronización, con una decisión explícita y escrita sobre cada ruta
> legacy: o se exige la migración y se borra, o se mantiene con fecha de
> caducidad». Este archivo ES esa decisión escrita. Revisar en **julio de
> 2027**: en esa fecha caducan las dos rutas con plazo.

| # | Ruta legacy | Qué es | Decisión | Caduca | Dónde vive |
|---|---|---|---|---|---|
| 1 | Cola dentro del estado general (`almacen-pos-state-v1` → `offlineQueue`) | Las versiones anteriores a v5.13 guardaban las ventas pendientes dentro del estado general; al cargar, `store.js` las migra a la cola propia (`importLegacyQueue`) | **SE MANTIENE CON CADUCIDAD**: un equipo puede no haber abierto la app desde v5.13 y tener ventas ahí; al abrirla se migran igual. Después del plazo ya no importa nada (la clave vieja no se borra: solo queda sin efecto) | **30/6/2027** (`LEGACY_IMPORT_UNTIL` en js/offline-queue.js) | js/offline-queue.js · llamada desde js/store.js |
| 2 | Subida por FASES (`uploadLegacy`: guardar → descontar stock, sin RPC) | Para bases que nunca ejecutaron la migración v5.13 (RPC `register_sale` atómica e idempotente, publicada en agosto de 2025) | **SE MANTIENE CON CADUCIDAD**: hasta el plazo la base sigue vendiendo por fases (con aviso en consola la primera vez). Después la venta NO se sube: queda «para revisar» con motivo claro y el admin debe ejecutar `supabase/instalar.sql`. No se borra antes para no romper ventas de bases rezagadas | **30/6/2027** (`LEGACY_PHASES_UNTIL` en js/offline-sync.js) | js/offline-sync.js · elegida en `uploadOne` cuando `registerSaleRemote` responde `RPC_MISSING` |
| 3 | Mensaje del SW `retry-sync-sale` | El SW antiguo pedía «reintentar UNA venta» con un mecanismo anterior a la cola única | **ELIMINADA** en v5.48.0: el SW solo necesita `flush-queue` / `retry-sync` (la cola entera se sube, con orden y un solo proceso). El handler muerto se quitó de js/app.js | — (borrada) | estaba en js/app.js |
| 4 | Alias `syncElToqueRates` (nombre antiguo de la sincronización de tasas) | Renombre de v5.35: `syncElToqueRates` llama a `syncRatesFromElToque` y lo consume la vista home | **SE MANTIENE SIN PLAZO** (decisión de coste/beneficio: renombrar tocaría home.js y sus tests sin beneficio medible). Se re-evalúa si se toca ese archivo | — | js/db.js · usado por js/views/home.js |
| 5 | Clave `mannol-offline-queue-v2` en localStorage con la cola en IndexedDB (v5.47) | Desde v5.47 la cola vive en memoria + IndexedDB; localStorage quedó de espejo | **SE MANTIENE SIN PLAZO**: es el espejo que usa el arranque antes de hidratar y el modo avión inmediato. Nunca se borra hasta validar (mitigación del plan) | — | js/offline-queue.js |

## Qué hacer en julio de 2027

1. Confirmar en la base (SQL Editor) que `register_sale` existe:
   `select proname from pg_proc where proname = 'register_sale';`
2. Si algún equipo aún registra el aviso «método por fases», ejecutar
   `supabase/instalar.sql` completo (idempotente) y refrescar la app.
3. Borrar las constantes `LEGACY_IMPORT_UNTIL` y `LEGACY_PHASES_UNTIL`,
   los avisos que las usan y las ramas que guardan, y actualizar este
   archivo: las rutas pasan de «mantenidas con caducidad» a «eliminadas».
