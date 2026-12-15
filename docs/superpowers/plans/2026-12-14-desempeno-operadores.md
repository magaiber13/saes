# Desempeño de operadores — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Puntaje de desempeño por operador (contrato y mes), con memorándums, novedades de asistencia, contratos y configuración editable, según el diseño aprobado.

**Architecture:** Enfoque A del diseño. El cálculo es una función pura en `js/desempeno.js` (probada con node). La base guarda solo lo nuevo (contratos, faltas, memorándums, novedades, configuración, cierres congelados) más dos contadores en `arqueos`. Las pantallas siguen el patrón de `js/v-gestion.js` y usan `S.db` (modo Supabase o demostración local).

**Tech Stack:** HTML/CSS/JS sin compilación, Supabase (PostgreSQL + RLS), localStorage en demostración, `xlsx-estilos` para Excel, node para pruebas, Postgres 16 local para probar la migración, Playwright para probar en demostración.

**Spec:** `docs/superpowers/specs/2026-12-14-desempeno-operadores-design.md`

## Global Constraints

- Responder y escribir textos de pantalla en español.
- NUNCA modificar, subir ni sobrescribir `js/config.js`.
- No re-ejecutar `esquema.sql`. Cambios de base solo en `supabase/migracion_2026-12-15_desempeno.sql`, que no borra ni cambia datos existentes y se puede ejecutar dos veces sin daño (`if not exists`, `create or replace`, `on conflict do nothing`).
- Toda tabla nueva lleva `estacion_id int not null default 1 references public.estaciones(id)`, `created_at`, `updated_at`, `motivo_cambio`, trigger `t_upd` y trigger `t_auditoria`.
- `node pruebas/pruebas-calculos.js` debe seguir pasando.
- Zona horaria fija de Bolivia: UTC−04:00 (sin horario de verano).
- Valores iniciales (editables): turnos Mañana 06:00–14:00, Tarde 14:00–22:00, Noche 22:00–06:00; plazo 30 min; pesos Precisión 40, Puntualidad 20, Cumplimiento 40; metas: faltantes_frec 0→10 %, faltantes_monto 0→20 Bs por 10.000, devoluciones 0→10 %, fuera_plazo 0→30 %, asistencia 0→3 por mes (falta = 3 atrasos), dias_pago 1→30 días, memorandums 0→3 puntos (leve 1, grave 3).
- El operador solo ve lo suyo; supervisor y administrador leen todo; solo el administrador escribe en las tablas nuevas.
- No copiar al repositorio datos personales del contrato de ejemplo (nombres, CI, montos). Solo el texto genérico de las faltas.
- Actualizar `manuales/manual-<rol>.pdf` de los tres roles.

## Review Focus

1. Operador sin arqueos revisados en el período → "sin datos", nunca 100 ni división por cero.
2. Arqueo del turno Noche enviado a las 06:20 del día siguiente → a tiempo; a las 06:40 → fuera de plazo (fecha = día que empieza).
3. Turno con nombre que no está en la configuración (turno viejo o renombrado) → ese arqueo no cuenta en fuera_plazo, ni a favor ni en contra.
4. Faltante derivado o pagado en partes, o anulado → días contados como dice el diseño; anulados excluidos.
5. Ranking cerrado → no cambia aunque luego se editen metas, pesos o datos.

Los puntos 1 a 4 tienen su prueba en la Task 2; el 5, en la prueba con Playwright de la Task 4.

---

### Task 1: Migración SQL

**Files:**
- Create: `supabase/migracion_2026-12-15_desempeno.sql`
- Test: `pruebas/probar-migracion.sh`

**Interfaces:**
- Produces (tablas, todas con las columnas comunes de Global Constraints):
  - `contratos(id uuid pk, nombre text, fecha_fin date, estado text check in ('vigente','cerrado') default 'vigente')`
  - `contratos_operador(id uuid pk, contrato_id uuid → contratos, operador_id uuid → perfiles, fecha_inicio date, unique(contrato_id, operador_id))`
  - `faltas_catalogo(id uuid pk, texto text, nivel text check in ('leve','grave'), activo bool default true, orden int)`
  - `memorandums(id uuid pk, codigo text unique, operador_id uuid, operador_nombre text, falta_id uuid → faltas_catalogo, falta_texto text, nivel text, fecha date, contenido text, estado text check in ('borrador','emitido') default 'borrador', emitido_por text)`
  - `asistencia_novedades(id uuid pk, operador_id uuid, operador_nombre text, fecha date, tipo text check in ('atraso','falta'), minutos int, nota text)`
  - `desempeno_config(estacion_id int pk, config jsonb not null)` — la fila 1 con el JSON de la tarea 2 (`DEFAULT_CONFIG`).
  - `desempeno_cierres(id uuid pk, contrato_id uuid unique, cerrado_por text, resultado jsonb)`
  - `arqueos.devoluciones int not null default 0`, `arqueos.correcciones int not null default 0`
- RLS: `leer` para gestor todo; operador: `memorandums` donde `operador_id = auth.uid() and estado='emitido'`, `asistencia_novedades` y `contratos_operador` donde `operador_id = auth.uid()`, `contratos`, `faltas_catalogo`, `desempeno_config` para cualquier rol activo; `desempeno_cierres` solo gestor. Insert/update: `mi_rol() = 'administrador'`. Sin delete.

- [ ] **Step 1:** Escribir `pruebas/probar-migracion.sh`: crea una base temporal en el Postgres 16 local, crea el esquema `auth` mínimo (`auth.users`, `auth.uid()` que lee `current_setting('test.uid')`), y aplica en orden `esquema.sql` y todas las `migracion_*.sql`, terminando con la nueva **dos veces**. Luego verifica con `psql -v ON_ERROR_STOP=1`:
  - existen las 7 tablas y las 2 columnas;
  - `faltas_catalogo` tiene 3 leves y 8 graves (texto genérico de la cláusula 13);
  - backfill: un arqueo con 2 filas de auditoría `motivo like 'Devuelto al operador:%'` y 1 `like 'Corrección del administrador:%'` queda con `devoluciones=2, correcciones=1`;
  - al pasar un arqueo `en_revision → enviado` como gestor, `devoluciones` sube en 1; una corrección del administrador sube `correcciones` en 1.
- [ ] **Step 2:** Correr `bash pruebas/probar-migracion.sh` → falla (archivo de migración no existe).
- [ ] **Step 3:** Escribir la migración. Contadores: trigger `before update` llamado `t_zz_contar_arqueo` (el nombre lo hace correr **después** de `t_validar_arqueo`): `old.estado='en_revision' and new.estado='enviado'` → `devoluciones+1`; `new.motivo_cambio like 'Corrección del administrador:%' and old.estado in ('aprobado','faltante_pendiente')` → `correcciones+1`. Backfill desde `auditoria` (tabla='arqueos') con un `update ... from (select registro_id, count(*) ...)` **solo cuando ambos contadores estén en 0** (para que correrla dos veces no duplique). Encabezado de comentarios igual al de las migraciones previas (qué hace, que no borra datos, cómo ejecutarla).
- [ ] **Step 4:** `bash pruebas/probar-migracion.sh` → "OK" y código 0.
- [ ] **Step 5:** Commit `Migración desempeño: contratos, faltas, memorándums, asistencia, configuración y contadores`.

### Task 2: Cálculo del puntaje (`js/desempeno.js`)

**Files:**
- Create: `js/desempeno.js`
- Test: `pruebas/pruebas-desempeno.js` (mismo estilo que `pruebas-calculos.js`: `igual`, `verdad`, exit 1 si falla)

**Interfaces:**
- Consumes: `S.calc.r2` de `js/calculos.js`.
- Produces `S.desempeno` (y `module.exports` para node):
  - `DEFAULT_CONFIG` — `{ turnos:[{nombre,inicio:'HH:MM',fin:'HH:MM'}], plazo_min, grupos:{precision,puntualidad,cumplimiento}, variables:{ <id>:{grupo, peso, bueno, malo, activa} }, falta_equivale:3, puntos_nivel:{leve:1,grave:3}, plantilla_memorandum:string }`. Ids de variables: `faltantes_frec`, `faltantes_monto`, `devoluciones`, `fuera_plazo`, `asistencia`, `dias_pago`, `memorandums`. Valores: los de Global Constraints. Peso de cada variable dentro de su grupo: 1.
  - `puntosLineal(valor:number, bueno:number, malo:number) -> number` — 100 en `bueno` o mejor, 0 en `malo` o peor, lineal en medio, redondeo 2 decimales.
  - `limiteEnvio(fecha:'YYYY-MM-DD', turno:string, config) -> Date|null` — fin del turno + plazo, en −04:00; si `fin <= inicio` el fin es al día siguiente; `null` si el turno no está en la config.
  - `calcular({ arqueos, faltantes, memorandums, novedades, config, desde, hasta, hoy }) -> { sinDatos:bool, puntaje:number|null, grupos:{precision,puntualidad,cumplimiento}, variables:[{id, valor, puntos, detalle:string}], alertaGrave:bool, mesesTrabajados:int }` — recibe ya filtrados los datos de **un** operador. Reglas exactas de cada variable: sección 3 y 7 del diseño. Revisado = `estado in ('aprobado','faltante_pendiente','incluido_deposito')`; con faltante = `resultado === 'faltante_pendiente'`; monto = suma de `-diferencia` de esos / suma de `esperado` de revisados × 10.000; memorándums solo `estado==='emitido'`; alerta = algún memorándum emitido de nivel grave en el período.
  - `porMes(entrada, desde, hasta) -> [{mes:'YYYY-MM', resultado}]`.
  - `ranking(filas:[{operador, resultado}]) -> filas` ordenadas por puntaje desc, `sinDatos` al final.
  - `periodoContrato(contrato, asignacion, hoy) -> {desde, hasta}` — `desde = asignacion.fecha_inicio`, `hasta = min(contrato.fecha_fin, hoy)`.
  - `llenarPlantilla(plantilla, {nombre, cargo, fecha, falta, nivel, sancion, codigo}) -> string` — reemplaza `{nombre}`, `{cargo}`, …; las llaves desconocidas quedan como están.

- [ ] **Step 1:** Escribir las pruebas (valores exactos):
  - `puntosLineal(2.5, 0, 10) = 75`; `(0,0,10)=100`; `(15,0,10)=0`; `dias_pago`: `(1,1,30)=100`, `(15.5,1,30)=50`.
  - 40 arqueos revisados, 2 con faltante (diferencias −10 y −30), esperado total 40.000 → `faltantes_frec` valor 5, puntos 50; `faltantes_monto` valor 10, puntos 50.
  - 1 de 40 con `devoluciones=1` y otro con `correcciones=1` → valor 5 %, puntos 50.
  - `limiteEnvio('2026-12-01','Noche',DEFAULT_CONFIG)` = `2026-12-02T10:30:00Z`; envío `…T10:20Z` a tiempo, `…T10:40Z` fuera. Turno `'Madrugada'` → `null` y no entra al denominador.
  - Faltante del 01/12 pagado en dos partes, último pago el 11/12 → 10 días; derivado completo el 03/12 → 2 días para quien deriva; recibido por derivación el 03/12 sin pagar con `hoy='2026-12-13'` → 10 días; anulado → no cuenta; sin faltantes → 100.
  - 1 atraso + 1 falta en 2 meses trabajados → valor 2, puntos 33,33.
  - 1 memorándum leve emitido + 1 grave en borrador → valor 1, `alertaGrave=false`; con el grave emitido → valor 4, puntos 0, `alertaGrave=true`.
  - Sin arqueos revisados → `sinDatos=true`, `puntaje=null`.
  - Puntaje final con grupos 80/50/100 y pesos 40/20/40 → 82; variable con `activa:false` no cuenta en su grupo.
  - `ranking` pone `sinDatos` al final; `llenarPlantilla('Sr(a). {nombre} — {x}', {nombre:'Ana'}) = 'Sr(a). Ana — {x}'`.
- [ ] **Step 2:** `node pruebas/pruebas-desempeno.js` → falla (módulo no existe).
- [ ] **Step 3:** Implementar `js/desempeno.js` con la forma de `calculos.js` (IIFE sobre `window`/`globalThis`, `module.exports`). `require('./calculos.js')` solo si corre en node.
- [ ] **Step 4:** `node pruebas/pruebas-desempeno.js` y `node pruebas/pruebas-calculos.js` → ambos "0 con error".
- [ ] **Step 5:** Commit `Desempeño: cálculo del puntaje con pruebas`.

### Task 3: Datos y servicios (Supabase y demostración)

**Files:**
- Modify: `js/datos.js` (permisos y filtros de las tablas nuevas; contadores en `reglaArqueo` del modo local igual que el trigger)
- Modify: `js/semilla.js` (crear tablas nuevas vacías, fila de config con `DEFAULT_CONFIG`, faltas de la cláusula 13, y un contrato de ejemplo "Contrato 2026" con los operadores de demostración)
- Modify: `js/servicios.js`
- Modify: `index.html` (cargar `js/desempeno.js` después de `calculos.js`)

**Interfaces:**
- Consumes: `S.desempeno.*` (Task 2).
- Produces en `S.srv`:
  - `desempenoConfig() -> config` (si no hay fila, `DEFAULT_CONFIG`); `guardarDesempenoConfig(config, motivo)` (solo admin).
  - `contratos()`, `guardarContrato({id?, nombre, fecha_fin}, motivo)`, `asignarOperador(contratoId, operadorId, fechaInicio)`.
  - `faltas()`, `guardarFalta({id?, texto, nivel, activo, orden})`.
  - `memorandums({operadorId?})`, `guardarMemorandum({...})`, `emitirMemorandum(id)` — código `MEM-AAAA-NNN` correlativo por año.
  - `novedades({operadorId?})`, `registrarNovedad({operador_id, fecha, tipo, minutos, nota})`.
  - `desempenoOperador(operadorId, {contratoId, mes?}) -> resultado` y `rankingContrato(contratoId, mes?) -> filas` (cargan datos con `S.db.listar` y llaman a `S.desempeno.calcular`).
  - `cerrarContrato(contratoId, motivo)` — guarda `desempeno_cierres` con `{config, filas}` y pone el contrato en `cerrado`; si ya hay cierre, `rankingContrato` devuelve el congelado.

- [ ] **Step 1:** Implementar. En modo local, `filtroLectura` replica la RLS de la Task 1 y `reglaEscritura` permite escribir las tablas nuevas solo al administrador; `devolver` y la corrección del administrador suben los contadores dentro de `reglaArqueo` (no en servicios, para no contar doble con Supabase).
- [ ] **Step 2:** `node pruebas/pruebas-calculos.js` y `node pruebas/pruebas-desempeno.js` siguen pasando. (Los servicios se prueban de punta a punta en la Task 4.)
- [ ] **Step 3:** Commit `Desempeño: tablas en demostración y servicios`.

### Task 4: Pantallas

**Files:**
- Create: `js/v-desempeno.js`
- Modify: `js/app.js` (grupo de menú nuevo `{ g:'personal', t:'Personal' }` y rutas), `index.html`, `css/estilos.css` (barras de grupo y alerta roja)

**Interfaces:**
- Consumes: `S.srv.*` de Task 3.
- Rutas y quién las ve:
  - `desempeno` "Mi desempeño" — operador (en el grupo Arqueos): puntaje, tres barras con detalle (texto del diseño sección 4), selector "Todo el contrato / mes".
  - `desempeno/ranking` "Desempeño de operadores" — gestor: tabla ordenada, alerta roja 🔴 "Falta grave", clic → `desempeno/operador/<id>` con detalle mes a mes. Botón "Exportar a Excel" (una hoja ranking + una hoja por operador con su detalle, con `xlsx-estilos` como `excel-cierre.js`).
  - `memorandums` — admin crea/edita/emite e imprime (texto de `llenarPlantilla`); operador ve los suyos emitidos (en el grupo Arqueos, junto a Llamadas de atención).
  - `asistencia` — admin registra; gestor lista.
  - `contratos` — admin: crear, ampliar fecha fin (motivo obligatorio), asignar fecha de inicio por operador, "Cerrar contrato" con confirmación.
  - `desempeno/config` — admin: horarios, plazo, pesos de grupo, metas por variable (activar/desactivar), puntos por nivel, lista de faltas, plantilla del memorándum.

- [ ] **Step 1:** Implementar cada pantalla siguiendo las de `v-gestion.js` (tablas, `U.toast`, `U.confirmar`, `U.pedirTexto` para motivos).
- [ ] **Step 2:** Probar en demostración con Playwright (abrir `index.html` por `file://` interceptando `js/config.js` vacío, como en las pruebas anteriores): entrar como operador, ver "Mi desempeño" sin ver el ranking ni la ruta `desempeno/ranking` (redirige al panel); como administrador, crear contrato, emitir memorándum grave y ver la alerta roja, cerrar el contrato, cambiar una meta y comprobar que el ranking cerrado no cambia; vista de celular 390 px sin desbordes. Capturas a `/mnt/project-files/desempeno/`.
- [ ] **Step 3:** Commit `Desempeño: pantallas del operador, ranking, memorándums, asistencia, contratos y configuración`.

### Task 5: Manuales, verificación final y PR

**Files:**
- Modify: `manuales/manual-operador.pdf`, `manuales/manual-supervisor.pdf`, `manuales/manual-administrador.pdf` (agregar páginas, mismo método que la vez anterior: reportlab + pypdf, Liberation Serif 12)

- [ ] **Step 1:** Agregar al final de cada manual la sección "Desempeño" de su rol, con una captura.
- [ ] **Step 2:** Correr `node pruebas/pruebas-calculos.js`, `node pruebas/pruebas-desempeno.js`, `bash pruebas/probar-migracion.sh` → todo OK. Confirmar `git diff --stat main` sin `js/config.js`.
- [ ] **Step 3:** Commit, push a `claude/project-thread-gxghe3` y abrir PR con: archivos cambiados, SQL a correr (`supabase/migracion_2026-12-15_desempeno.sql`, antes de publicar) y cómo probarlo en demostración.
