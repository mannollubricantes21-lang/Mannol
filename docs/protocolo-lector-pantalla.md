# Protocolo de verificación con lector de pantalla — P2-8 (SC 4.1.2)

> Auditoría UX-WCAG 2026-11-28, hallazgo P2-8: la verificación **dinámica**
> de anuncios quedó marcada «DYNAMIC TEST REQUIRED». Lo automatizable ya
> está cubierto por tests (v5.40.1): el contenedor declara
> `role="status"` + `aria-live="polite"` en `index.html`, el texto del toast
> entra en esa región y se retira solo, y los rechazos globales se graban en
> el anillo de errores **sin** toastear (contrato anti-tormenta, probado en
> `tests/p2-8-toast-live.test.js`).
>
> Lo que falta es el anuncio **real** con un lector de pantalla corriendo.
> Este protocolo toma ~10 minutos con el teléfono que usa el personal.

## 1. Preparar

- **iPhone/iPad (preferido — así usa la app el personal):** Ajustes →
  Accesibilidad → VoiceOver → activar. Triple clic lateral para apagar/encender
  rápido. Gesto básico: deslizar a la derecha = siguiente elemento.
- **Android:** Ajustes → Accesibilidad → TalkBack → activar.
- **PC (para el panel admin):** NVDA gratis (`nvaccess.org`) + Chrome.

Abrir la app (instalada o en el navegador) con sesión iniciada.

## 2. Recorrido y anuncios esperados

| # | Paso | Anuncio esperado |
|---|------|------------------|
| C1 | Menú → **Actualizar tasas del día** | Se **oye** el toast («Actualizando…» / resultado) sin que el foco salte; VoiceOver lo dice al terminar lo que estaba leyendo (`aria-live=polite`) |
| C2 | Menú de home: deslizar por los ítems | Cada ítem dice su etiqueta y rol: «Estado de las tasas, botón», «Instalar la app, botón»… |
| C3 | Entrar por PIN y hacer una venta corta (Vender → cobrar) | Los pasos se anuncian en orden; el sheet de cobro dice «paso 1 de 2» y el botón activo; al confirmar se oye el toast de éxito |
| C4 | Modo avión + intentar sincronizar | **NO** debe llover de toasts por cada reintento de red (el error se graba en silencio); al reconectar, el aviso de conexión restaurada sí se oye una vez |
| C5 | Con teclado (PC): recorrer el sheet de cobro con Tab | El foco visible (borde 2 px) pasa por cada control en orden lógico y vuelve a «Cobrar» al cerrar |
| C6 | Ctrl+K → escribir «clavo» → Enter | NVDA anuncia el resultado y la navegación; Escape cierra la paleta |

## 3. Registrar

Marcar cada fila **OK** / **NO se anuncia** / **anuncia a medias** + una nota.
Devolverme la tabla (o una foto de la hoja) y:

- Todo OK → cierro P2-8 como verificado en la auditoría (v5.41 doc-only).
- Algo falla → corrijo el ARIA correspondiente y repetimos solo esa fila.

## 4. Por qué C4 es «sin toast» a propósito

Un vendedor sin wifi genera decenas de fallos de red por minuto. Toastear
cada uno sería un martilleo que impide trabajar (y un lector de pantalla
tendría que leerlos todos). El diseño acordado: los fallos globales van al
**anillo de errores** (últimos 30, persistente) y viajan en la **exportación
de backup**; el toast queda para lo que el usuario inició (guardar, instalar,
sincronizar manual). Si en C4 el equipo prefiere «un solo aviso» al caer la
red, es un cambio pequeño y decidible después.

## 5. Registro de ejecución (v5.48.0 — cierre de la auditoría)

La auditoría (docs/AUDITORIA-UX-WCAG-2026-11-28.md) quedó con TODO lo
automatizable cerrado (axe en cero violaciones); esta sección es el acta del
protocolo manual. Ejecutar los 4 casos (C1–C4) con el lector de pantalla del
equipo real y anotar el resultado. UNA fila por intento.

| Fecha | Equipo / lector | Versión | Casos OK | Hallazgos | Quién |
|---|---|---|---|---|---|
| 【fecha】 | 【p. ej. «Android 14 / TalkBack»】 | v5.48.0 | C1 ☐ C2 ☐ C3 ☐ C4 ☐ | 【ninguno / describir】 | 【nombre】 |
| | | | | | |

**Al terminar:**
- Todo OK → marcar P2-8 como verificado en la auditoría y borrar esta nota.
- Algo falla → corregir el ARIA correspondiente y repetir solo esa fila.

> Nota v5.48: el «antes/después» de rendimiento de la Fase 3 (lazy-load +
> precache por rol) se mide en el panel **Admin → Errores → «Rendimiento de
> campo»** — p75 de LCP/INP/CLS agrupado por versión sobre los datos
> acumulados en `web_vitals` desde v5.40.
