# Arq. General D. central — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que la hoja Arq. General D. se arme sola cada día con los arqueos de los operadores, idéntica al Excel, con correcciones por celda que se quedan, y que P. Financiera, VTA. PREC. INT., las demás hojas y Depósitos lean de ella.

**Architecture:** Una función pura `C.armarDia` (calculos.js) mezcla "automático" (arqueos + FINAL del día anterior) con `correcciones` guardadas en `cierres_diarios.datos.correcciones`. `srv.cargarRango` arma todos los días de un rango encadenando INICIO = FINAL anterior; todas las hojas del Consolidado y Depósitos consumen esos días armados. La pantalla escribe una corrección por celda con `srv.corregirCelda`.

**Tech Stack:** HTML/CSS/JS sin compilación, Supabase (o localStorage en demo), xlsx-js-style para exportar. Pruebas: `node pruebas/pruebas-calculos.js`.

**Spec:** `docs/superpowers/specs/2026-12-16-arq-general-central-design.md`

## Global Constraints

- No tocar `js/config.js`. Sin SQL nuevo (la tabla `cierres_diarios` y sus permisos `es_gestor()` ya existen).
- `node pruebas/pruebas-calculos.js` y `node pruebas/pruebas-desempeno.js` deben terminar sin fallos.
- Probar en modo demostración (config vacío) antes de publicar.
- No actualizar manuales (instrucción de Magaiber del 2026-12-10).
- Nombres visibles exactos de las casillas de litros: **Prepago**, **Consumo propio**, **Calibración**, **Precio internacional** (siempre); **Post-pago**, **Muestras ANH**, **Precio referencial** (opcionales). En Arq. General D. en mayúsculas: PREPAGO, CONSUMO PROPIO, CALIBRACIÓN, PRECIO INTERNACIONAL, POST-PAGO, MUESTRAS ANH, PRECIO REFERENCIAL.
- Formato del Excel: lecturas y litros `0,000` (3 decimales, coma, sin miles); montos `#.##0,00`; Arial 14 en lecturas/litros/montos, 12 en la tabla de salidas, 10 en billetes y columnas ATC; anchos A–K `14, 14.29, 18.71, 19.43, 23.29, 25.71, 10.86, 11.86, 14.14, 10.57, 15.57`; alturas de fila del bloque las de la hoja original (fila 1: 18; 3: 20.25; mangueras: 18; parciales: 18.75; totales: 19.5; filas de depósito: 19.5; total final: 21).
- Corrigen administrador y supervisor; el operador nunca ve ni cambia Arq. General D.
- Las correcciones jamás modifican la tabla `arqueos` ni `faltantes`.

## Review Focus

1. Día sin ningún arqueo en medio del mes → bloque completo con INICIO = último FINAL conocido, FINAL vacío, litros 0; no debe romper el día siguiente.
2. Corrección escrita como `"1.234,5"` o con coma decimal → se guarda como número 1234.5; texto vacío = "volver al automático".
3. Operador corrige su arqueo después de que Magaiber corrigió otra celda del mismo día → la celda corregida no cambia y la no corregida sí.
4. Mes que empieza: INICIO del día 1 sale del FINAL del último día del mes anterior.
5. Depósito ya guardado y luego una corrección que sube/baja P. Financiera → depósito intacto; "Falta depositar Bs X" solo cuando sube.

---

### Task 1: `armarDia` — automático + correcciones (calculos.js)

**Files:**
- Modify: `js/calculos.js` (nueva función, exportada en `S.calc`)
- Test: `pruebas/pruebas-calculos.js`

**Interfaces:**
- Produces:
  - `C.claveManguera(producto_id, disp, lado, campo) -> string` → `"m|<pid>|<disp>|<lado>|ini"` o `"...|fin"`.
  - Claves de otras celdas: `"s|<grupo>|<campo>"` (campo ∈ `anticipado, consumo, calibracion, intl, post_pago, muestras, refLitros, instructivo`), `"pos|<grupo>"`, `"otros|<grupo>"`, `"b|<grupo>|<numero|fecha|numero_intl|fecha_intl>"`.
  - `C.armarDia({ fecha, productos, arqueos, finalesAnteriores, correcciones }) -> { mangueras:[{producto_id,disp,lado,ini,fin,auto:{ini,fin},corr:{ini:bool,fin:bool}}], salidas:{grupo:{...campos}}, pos:{grupo}, otros:{grupo|null}, boletas:{grupo:{...}}, auto:{salidas,pos}, corregidas:[clave] }`.
    - `finalesAnteriores`: `{ "<pid>|<disp>|<lado>": fin }` ya mezclado del último día con FINAL.
    - `arqueos`: del día, sin borradores, ordenados por `turno_orden`.
    - FINAL auto = `fin` del último arqueo con lectura de esa manguera; INICIO auto = `finalesAnteriores[k]`, si falta el `ini` del primer arqueo del día, si falta `''`.
    - Salidas auto por grupo = suma de `calculo` de los arqueos: `anticipado ← vales`, `consumo`, `calibracion`, `muestras`, `intl`, `refLitros`, `post_pago`; `pos` = suma de `a.pos`. `instructivo` auto 0. `otros` auto `null` (se calcula en `calcularCierre`).
    - Corrección: `correcciones[clave].valor` (número o texto para boletas) manda sobre auto.
  - `C.finalesDe(armado) -> { "<pid>|<disp>|<lado>": fin }` (solo mangueras con `fin` no vacío).

- [ ] **Step 1: Pruebas que fallan** en `pruebas/pruebas-calculos.js`, bloque `// Arq. General central`:
  - `armarDia INICIO = FINAL anterior`: `finalesAnteriores {'ge1|GE1|A': 1000}`, arqueo con ini 990 fin 1250.5 → `ini === 1000`, `fin === 1250.5`.
  - `armarDia sin anterior usa ini del primer arqueo`: → `ini === 990`.
  - `armarDia corrección de FINAL manda`: `correcciones {'m|ge1|GE1|A|fin': {valor: 1260}}` → `fin === 1260`, `corr.fin === true`, `auto.fin === 1250.5`.
  - `armarDia suma salidas de dos turnos`: vales 20 y 10 → `salidas.gasolina.anticipado === 30`; `pos.gasolina` = suma POS.
  - `armarDia corrección de salida y POS`: `'s|gasolina|intl': {valor: 5}`, `'pos|gasolina': {valor: 0}` → 5 y 0.
  - `armarDia día sin arqueos`: `ini` del anterior, `fin === ''`.
  - `finalesDe encadena con corrección`: día 1 corregido a 1260 → `armarDia` del día 2 con `finalesDe(día1)` da `ini === 1260`.
  - `armarDia corrección vacía = automático`: `{valor: ''}` se ignora.
- [ ] **Step 2:** `node pruebas/pruebas-calculos.js` → fallan las nuevas (función no definida).
- [ ] **Step 3:** Implementar `claveManguera`, `armarDia`, `finalesDe` en `js/calculos.js` y exportarlas en `S.calc`. Recorre `productos` líquidos (`tipo !== 'glp'`, incluidos inactivos que tengan `dispensadores`) para que dispenser 2 de diésel y GNV existan aunque sin arqueos.
- [ ] **Step 4:** `node pruebas/pruebas-calculos.js` → sin fallos.
- [ ] **Step 5: Commit** `git commit -m "Arq. General: armarDia mezcla automático y correcciones"`.

### Task 2: `calcularCierre` usa intl/ref/POS/otros corregibles

**Files:** Modify `js/calculos.js` (`calcularCierre`, `SALIDAS`); Test `pruebas/pruebas-calculos.js`.

**Interfaces:**
- Consumes: salida de `armarDia` (Task 1).
- Produces: `C.calcularCierre({ productos, mangueras, salidas, pos, otros, precios, arqueos, facturado, pagosAnticipados })` — mismos campos de `porGrupo[g]` que hoy, más `otros` (Bs). Reglas:
  - `litrosIntl = salidas[g].intl` y `litrosRef = salidas[g].refLitros` cuando vengan definidos (si no, suma de arqueos como hoy).
  - `pos = pos[g]` cuando venga definido.
  - `otros` = `otros[g]` si viene número, si no `deposito − monto` (fórmula G60 del Excel: F60 − F11 + F36).
  - `intl` y `refLitros` **no** restan del vendido ni entran en MONTO Bs de la tabla de salidas.
- [ ] **Step 1: Pruebas que fallan:** `calcularCierre intl corregido` (salidas.gasolina.intl 100, precio nac 6.96 intl 8.68 → `diferencial === 172`); `calcularCierre pos corregido` (`pos.gasolina = 50` → `porGrupo.gasolina.pos === 50`); `calcularCierre otros corregido` (`otros.gasolina = -0.05` → `-0.05`); `intl no resta del vendido`.
- [ ] **Step 2:** Correr → fallan.
- [ ] **Step 3:** Ajustar `calcularCierre`.
- [ ] **Step 4:** Correr → todas pasan (incluidas las viejas).
- [ ] **Step 5: Commit** `"Cierre: intl, referencial, POS y otros ingresos corregibles"`.

### Task 3: Post-pago en el arqueo del operador y casillas opcionales

**Files:** Modify `js/calculos.js` (`calcular`, `validar`), `js/formulario.js` (líneas ~105–120); Test `pruebas/pruebas-calculos.js`.

**Interfaces:**
- Produces: `r.postPago` en el resultado de `C.calcular`; `d.post_pago` en `datos` del arqueo. `neto = total − vales − consumo − calibración − muestras − post_pago` (decidido por Magaiber: descuenta el efectivo a entregar).
- [ ] **Step 1: Pruebas que fallan:** `Post-pago descuenta del neto` (caso GE1 de la prueba 1 con `post_pago: '10'` → `neto === 320.5`, `esperado === 2282.3`); `validar: salidas no superan el total incluye post-pago`.
- [ ] **Step 2:** Correr → fallan.
- [ ] **Step 3:** `calcular` y `validar` suman `post_pago` igual que `vales`. En `formulario.js`: casillas siempre visibles **Prepago** (`vales`), **Consumo propio** (`consumo`), **Calibración** (`calibracion`, solo si `prod.calibracion`), **Precio internacional** (`intl`); botón "+ Agregar" que muestra **Post-pago** (`post_pago`), **Muestras ANH** (`muestras`), **Precio referencial** (`refLitros`, solo si `prod.referencial`). Una casilla opcional con valor distinto de 0 aparece abierta al cargar. Texto del neto: "(menos prepago, consumo propio, calibración, muestras y post-pago)".
- [ ] **Step 4:** Correr pruebas → pasan. En demo: nuevo arqueo GE, "+ Agregar" → Post-pago 10 → el total a cobrar baja 10 × precio.
- [ ] **Step 5: Commit** `"Arqueo: post-pago descuenta efectivo; casillas opcionales"`.

### Task 4: Servicios — armar un rango y guardar correcciones

**Files:** Modify `js/servicios.js` (sección "Cierre diario"); Modify `js/datos.js` solo si el modo demo no soporta el filtro usado.

**Interfaces:**
- Consumes: `C.armarDia`, `C.finalesDe`, `C.calcularCierre`.
- Produces:
  - `srv.cargarRango(desde, hasta) -> Promise<{ dias: { [fecha]: { fecha, cierre, armado, arqueos, facturado, precios, calc } }, orden: [fecha] }>`. Trae `arqueos` (sin borradores) desde el último día con datos anterior a `desde` (máximo 40 días atrás) hasta `hasta`, `cierres_diarios` del mismo tramo y `ventas_facturadas` del rango; arma día por día encadenando `finalesDe`.
  - `srv.corregirCelda(fecha, clave, valor) -> Promise<void>`: `valor === '' || valor == null` borra la clave; si no, guarda `{ valor, por: yo().nombre, en: ahora(), anterior }` (`anterior` = valor mostrado antes). Crea la fila del día si no existe (`estado: 'borrador'`). Normaliza números con `C.n` (acepta coma).
  - `srv.cargarCierre(fecha)` pasa a ser `cargarRango(fecha, fecha)` + el día pedido (compatibilidad con pantallas existentes).
  - Compatibilidad: si un cierre viejo tiene `datos.mangueras` con ini/fin y no tiene `datos.correcciones`, los valores que difieren del automático se tratan como correcciones al armar (sin escribir en la base).
  - Se elimina el camino `estado: 'cerrado'` de `guardarCierre` (Task 5 quita el botón).
- [ ] **Step 1:** En demo (consola del navegador): `await S.srv.corregirCelda('2026-12-13','m|ge1|GE1|A|fin', 152900)` y `await S.srv.cargarRango('2026-12-13','2026-12-14')` → el día 14 trae `ini` 152900 en esa manguera.
- [ ] **Step 2:** `corregirCelda(..., '')` → vuelve el automático.
- [ ] **Step 3: Commit** `"Servicios: cargarRango y corregirCelda"`.

### Task 5: Pantalla Arq. General D. idéntica al Excel y editable en la hoja

**Files:** Modify `js/v-consolidado.js` (`hojaArq`), `js/v-cierre.js` (`libroDia`: bloque Arq. General), `js/formato-planilla.js` (`SALIDAS_ARQ`, formatos), `css` de `.xl` (archivo de estilos actual de la planilla), `js/app.js` (ruta `#/cierre/:fecha`).

**Interfaces:**
- Consumes: `srv.cargarRango`, `srv.corregirCelda`, claves de Task 1.
- Produces: `P.SALIDAS_ARQ = [{k:'anticipado',t:'PREPAGO'},{k:'consumo',t:'CONSUMO PROPIO'},{k:'calibracion',t:'CALIBRACIÓN'},{k:'intl',t:'PRECIO INTERNACIONAL'}]`, `P.SALIDAS_OPC = [{k:'post_pago',t:'POST-PAGO'},{k:'muestras',t:'MUESTRAS ANH'},{k:'refLitros',t:'PRECIO REFERENCIAL'}]`.
- Reglas de pantalla:
  - Por defecto Desde = día 1 y Hasta = último día del mes; todos los días muestran el bloque completo (no más "Sin cierre"/"Abrir el día").
  - Siempre DISPENSER No. 2 de diésel y bloque GNV aunque estén en cero (como el Excel).
  - Columnas opcionales aparecen en todo el rango si algún día tiene valor ≠ 0, o tras "+ Agregar columna" (solo admin/supervisor).
  - MONTO Bs. = (PREPAGO + CONSUMO PROPIO + CALIBRACIÓN + POST-PAGO + MUESTRAS ANH) × precio; PRECIO INTERNACIONAL/REFERENCIAL no entran.
  - Celdas editables: INICIO, FINAL, cada salida, MONTO ATC (POS), OTROS INGRESOS, N.º comprobante, fecha dep. Se guarda al salir de la celda (`change`) con `corregirCelda`; luego se repinta ese día y el siguiente (INICIO encadenado).
  - Celda corregida: triángulo rojo en la esquina superior derecha (clase `.corr`); `title` = "Automático: X · Corregido por N el dd/mm hh:mm"; clic derecho o botón ↺ = "Volver al automático".
  - Quitar el botón "Cerrar el día" y los mensajes de cierre; `#/cierre/:fecha` redirige a `#/consolidado?hoja=arq&desde=F&hasta=F`.
  - Formatos y tamaños de Global Constraints.
- [ ] **Step 1:** En demo, abrir Consolidado → Arq. General D.: se ven todos los días del mes con bloque completo, diésel dispenser 2 y GNV en cero. Captura `arq-general/arq-general-identica.png` (deviceScaleFactor 2) junto a una captura de la hoja Excel del mismo día para comparar.
- [ ] **Step 2:** Corregir FINAL de un día → esquinita roja, el INICIO del día siguiente cambia, recargar la página y la corrección sigue.
- [ ] **Step 3:** ↺ en esa celda → vuelve el valor del arqueo.
- [ ] **Step 4:** Entrar como operador demo → no ve el Consolidado ni puede llamar `corregirCelda` (el permiso `es_gestor()` lo impide en Supabase).
- [ ] **Step 5: Commit** `"Arq. General D.: idéntica al Excel, editable por celda, sin cierre de día"`.

### Task 6: Hojas dependientes y exportación leen los días armados

**Files:** Modify `js/v-consolidado.js` (P. Financiera, VTA. PREC. INT., SyR, CONSOLIDADO, METTERS, ANALITICO, ARQ. CAJA), `js/excel-cierre.js`.

**Interfaces:**
- Consumes: `srv.cargarRango(primerDíaMes, últimoDíaMes)`; `dias[f].calc.porGrupo[g]` y `dias[f].armado`.
- Produces: `dia[f]` en v-consolidado proviene siempre de `cargarRango` (ya no solo de cierres guardados). P. Financiera col. I = `salidas.anticipado`, col. H = `salidas.post_pago`, col. F = `salidas.muestras`; VTA. PREC. INT. litros DO/GE = `salidas.intl` del día.
- [ ] **Step 1:** Prueba en `pruebas/pruebas-calculos.js`: `P. Financiera L sigue la corrección` — `armarDia` con FINAL corregido +10 L de diésel a 17.95 → `calcularCierre(...).porGrupo.diesel.monto` sube 179.50.
- [ ] **Step 2:** Correr → pasa (con Tasks 1–2 hechas).
- [ ] **Step 3:** Conectar las hojas; en demo corregir un FINAL y comprobar que P. Financiera (D, K, L, M), VTA. PREC. INT., CONSOLIDADO y el Excel exportado muestran el valor nuevo.
- [ ] **Step 4: Commit** `"Consolidado: todas las hojas leen Arq. General D. armada"`.

### Task 7: Depósitos desde P. Financiera y VTA. PREC. INT.

**Files:** Modify `js/calculos.js` (nueva `depositoPlanilla`), `js/servicios.js` (línea ~343), `js/v-gestion.js` (línea ~278); Test `pruebas/pruebas-calculos.js`.

**Interfaces:**
- Consumes: `srv.cargarRango`, arqueos GLP del rango (GLP sigue como hoy: garrafas × precio − POS GLP, POS GLP repartido a gasolina y luego diésel).
- Produces: `C.depositoPlanilla(diasArmados, arqueosGlp, productos, cuentas, precioDe, ajustes)` con la **misma forma de salida que `depositoMetters`** (la pantalla y la hoja del banco no cambian). Por día y grupo líquido: despachado = `porGrupo[g].monto` (P. Financiera L); POS = `porGrupo[g].pos` (MONTO ATC, con corrección); a depositar = despachado − POS; diferencial = `porGrupo[g].diferencial` (VTA. PREC. INT. monto a depositar). `ajustes` editables como hoy.
  - `C.saldoPorDepositar(depositosGuardados, filasPlanilla) -> [{ fecha, grupo, planilla, depositado, falta }]` con `falta > 0.005` solo cuando la planilla supera lo depositado.
- Reglas: depósito guardado nunca cambia. En Depósitos, aviso "Falta depositar Bs X (día, producto)" con botón "Hacer depósito por la diferencia" que crea un depósito nuevo solo por esos saldos (esos días ya no se bloquean para este caso). Si sobra, no se hace nada aquí (Magaiber lo ajusta en OTROS INGRESOS).
- [ ] **Step 1: Pruebas que fallan:** `depositoPlanilla usa L − POS` (monto 20380.43, pos 3075.30 → a depositar 17305.13); `depositoPlanilla diferencial de VTA`; `saldoPorDepositar falta solo si sube` (planilla 100, depositado 90 → falta 10; planilla 90, depositado 100 → sin fila).
- [ ] **Step 2:** Correr → fallan.
- [ ] **Step 3:** Implementar y reemplazar `depositoMetters` en `servicios.js` y `v-gestion.js` para líquidos; `depositoMetters` se conserva para depósitos viejos.
- [ ] **Step 4:** Correr pruebas → pasan. En demo: depósito del rango; luego corregir un FINAL hacia arriba → aviso "Falta depositar"; botón crea el depósito complementario.
- [ ] **Step 5: Commit** `"Depósitos: montos de P. Financiera y VTA. PREC. INT.; depósito por diferencia"`.

### Task 8: Cierre

- [ ] Correr `node pruebas/pruebas-calculos.js` y `node pruebas/pruebas-desempeno.js` → sin fallos.
- [ ] Capturas en `/mnt/project-files/arq-general/`.
- [ ] Anotar en memoria `documento-grado-pendientes.md`: Arq. General D. central, sin cierre de día, post-pago del operador, depósitos desde planillas.
- [ ] Abrir PR con: archivos cambiados, "sin SQL", cómo probar en demo.
