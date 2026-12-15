# Depósitos editables Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que el depósito se haga en una sola tabla prellenada y editable (como la hoja "PA IMPRIMIR"), con billetes, faltantes por operador y cuadre, y que se pueda editar después de guardado.

**Architecture:** El cálculo sigue en `C.depositoMetters` (js/calculos.js), que ahora también arma las filas en el orden de la hoja y el cuadre con faltantes. `js/servicios.js` guarda o actualiza el depósito (todo en `depositos.resumen`). `js/v-gestion.js` tiene un solo formulario para crear y editar.

**Tech Stack:** HTML/CSS/JS sin compilación, Supabase (o localStorage en modo demostración), pruebas con `node pruebas/pruebas-calculos.js`.

**Spec:** `docs/superpowers/specs/2026-12-14-depositos-editables-design.md`

## Global Constraints
- No tocar ni subir `js/config.js`.
- Sin SQL: todo en `depositos.resumen` (jsonb); la política `editar` ya permite update a supervisor/admin.
- Sin redondeo: montos a 2 decimales (`r2`).
- A depositar = despachado − POS final; POS del GLP a gasolina y luego diésel sin negativos (lógica actual, no cambiar).
- Depósitos viejos (modo consolidado, o metters sin `faltantesDep`) se siguen viendo igual.
- Manuales no se tocan. `pruebas/pruebas-calculos.js` debe seguir pasando completo.

## Review Focus
- Editar un depósito no debe marcar sus propios días como "ya están en otro depósito".
- Faltante con monto vacío o 0 no se cuenta ni sale en la hoja del banco.
- Depósito nuevo sin faltantes pendientes en el SAES: la lista queda vacía y el cuadre es billetes − total.
- Al editar, la lista de faltantes guardada (incluidas personas agregadas a mano) se respeta; no se vuelve a traer del SAES.
- Corregir POS o despachado a mano y luego borrar el valor vuelve al calculado (botón ↺ o campo vacío).

---

### Task 1: Cálculo — filas en orden de la hoja, faltantes y cuadre

**Files:** Modify `js/calculos.js`; Test `pruebas/pruebas-calculos.js`

**Interfaces:**
- Produces: `C.faltantesPorOperador(faltantes) -> [{ operador_id, operador, monto }]` (solo estado `pendiente`, saldo = monto − pagado − derivado > 0,005, agrupado por operador_id, ordenado por nombre).
- Produces: `S.ORDEN_DEPOSITO = ['glp', 'diesel', 'gasolina', 'gnv']`.
- Produces en el resultado de `depositoMetters(..., ajustes)`: `filas` (por día y luego `ORDEN_DEPOSITO`: `{ dia, g, t, ajustado: { venta, pos, diferencial } }`), `faltantesDep` (de `ajustes.faltantes`, solo monto > 0, `{ operador, operador_id, monto, manual }`), `totalFaltantesDep`, `cuadre: { total, billetes, faltantes, diferencia }` con diferencia = billetes + faltantes − total. `diferenciaDeposito` = `cuadre.diferencia` cuando hay billetes o faltantes.

- [ ] Step 1: pruebas que fallan (Caso 13): `faltantesPorOperador` con dos faltantes pendientes del mismo operador (100 y 50, pagado 20) → `[{monto:130}]`; ignora `regularizado`/`anulado`/saldo 0. `depositoMetters` con `ajustes.faltantes=[{operador:'Carla',monto:'10'},{operador:'X',monto:''}]` y `cortes` → `faltantesDep.length===1`, `cuadre.diferencia === billetes + 10 − total`. Orden de `filas`: GLP antes que diésel antes que gasolina en el mismo día.
- [ ] Step 2: `node pruebas/pruebas-calculos.js` → falla Caso 13.
- [ ] Step 3: implementar en `js/calculos.js` y exportar en `S.calc`.
- [ ] Step 4: `node pruebas/pruebas-calculos.js` → "0 con error".
- [ ] Step 5: commit.

### Task 2: Servicio — guardar o actualizar el depósito

**Files:** Modify `js/servicios.js`

**Interfaces:**
- Consumes: Task 1.
- Produces: `srv.datosDepositoMetters(desde, hasta, excluirId?)` además devuelve `faltantesPendientes` (= `C.faltantesPorOperador` de la tabla `faltantes`); los días del depósito `excluirId` no cuentan como ocupados.
- Produces: `srv.guardarDepositoMetters({ dep, desde, hasta, observacion, ajustes, motivo }) -> depósito`. Sin `dep`: crea (como `crearDepositoMetters`, que pasa a llamar a esta). Con `dep`: `motivo` obligatorio, actualiza `resumen`, `total_depositar`, `efectivo` (billetes), `faltantes` (totalFaltantesDep), `observacion`, `motivo_cambio = 'Depósito editado: ' + motivo`. `resumen.faltantesDep` se guarda; `resumen.ajustes.faltantes` también.

- [ ] Step 1: implementar; `node pruebas/pruebas-calculos.js` sigue pasando. Commit.

### Task 3: Pantalla — formulario único editable (nuevo y editar)

**Files:** Modify `js/v-gestion.js`, `js/app.js` (ruta `^deposito\/(.+)\/editar$` → `depositoEditar`, antes de la ruta del detalle), `css/` (estilo celda ajustada amarilla si no existe).

**Interfaces:**
- Consumes: Tasks 1–2.
- Produces: `V.depositoNuevo(cont)` y `V.depositoEditar(cont, id)` usando `formularioDeposito(zona, { desde, hasta, dep })`.

Contenido del formulario (spec §1–5): cuadre arriba (Total a depositar · Billetes · Faltantes · Diferencia con color verde/rojo/morado); tabla única de `filas` con inputs con valor (Despachado, POS, Diferencial — este solo si el producto está en una cuenta diferencial), celda amarilla + "calculado: X" + ↺ cuando difiere; billetes visibles; faltantes: filas editables (nombre solo lectura si vienen del SAES, editable si manual), quitar, "Agregar persona"; observación; botón Crear/Guardar cambios. Un input cuyo valor es igual al calculado no cuenta como ajuste. Al editar se piden motivo siempre; al crear, solo si hay ajustes.

- [ ] Step 1: implementar y quitar el `<details id="ajustes">` viejo.
- [ ] Step 2: detalle `V.deposito`: botón "Editar" si `estado==='vigente' && resumen.modo==='metters'`; `htmlMetters` muestra faltantes y cuadre si existen.
- [ ] Step 3: commit.

### Task 4: Hoja del banco y Excel

**Files:** Modify `js/v-gestion.js`

- [ ] Step 1: `imprimirHojaBanco` usa `res.faltantesDep` si existe (antes que `faltantesRegistro`/`faltantes`); muestra DIFERENCIA si hay billetes.
- [ ] Step 2: Excel modo metters agrega hoja "Faltantes" (Operador, Monto, total) y "Cuadre" en Resumen. Commit.

### Task 5: Verificación en modo demostración y PR

- [ ] Step 1: `node pruebas/pruebas-calculos.js` → 0 con error.
- [ ] Step 2: Playwright con `js/config.js` vacío: crear depósito, corregir un POS, agregar persona, guardar, editar con motivo, abrir hoja del banco; capturas a `/mnt/project-files/depositos/`.
- [ ] Step 3: push a `claude/project-thread-5e03js` y PR con atribución.
