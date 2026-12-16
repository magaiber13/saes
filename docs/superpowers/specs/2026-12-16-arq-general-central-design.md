# Diseño: Arq. General D. como planilla central de líquidos

Fecha: 2026-12-16 · Pedido por Magaiber · Estación piloto Mariscal Sucre

## Para qué

La hoja **Arq. General D.** del Consolidado de líquidos pasa a ser la planilla central de todo lo que
es gasolina, diésel y GNV. Casi todo el sistema sacará información de ella. Magaiber quiere dejar
de llenarla a mano en Excel: que el SAES la arme sola con los arqueos de los operadores y que él
pueda corregir cualquier cosa, y que sus correcciones se queden.

## Objetivos

1. **Idéntica al Excel** en colores, formatos y tamaños (anchos de columna, alto de filas, fuentes,
   bordes, formato de números). Referencia: hoja `Arq. General  D.` de
   `1-Consolidado ES Mariscal Sucre NOVIEMBRE 2026.xlsm` (bloque de 63 filas por día, columnas A–K).
2. **Datos automáticos por celda:**
   - INICIO de cada manguera = FINAL del día anterior (como la fórmula `C67 = D4`).
   - FINAL = lectura final del último arqueo del operador ese día, de esa manguera.
   - Tabla de salidas por producto con estos nombres. Columnas que vienen siempre: **PREPAGO**,
     **CONSUMO PROPIO**, **CALIBRACIÓN** y **PRECIO INTERNACIONAL** (litros). Columnas opcionales, que
     aparecen cuando haya datos o cuando se agreguen a mano: **POST-PAGO**, **MUESTRAS ANH** y
     **PRECIO REFERENCIAL** (litros). Todas salen de los arqueos de operadores del día, salvo POST-PAGO,
     que también se puede escribir a mano. PRECIO INTERNACIONAL y PRECIO REFERENCIAL alimentan VTA. PREC. INT.
   - **Formulario del arqueo del operador** (casillas de litros): por defecto muestra *Prepago*,
     *Consumo propio*, *Calibración* y *Precio internacional*; con un botón "agregar" aparecen
     *Post-pago*, *Muestras ANH* y *Precio referencial* cuando haya. Post-pago es casilla nueva en el
     arqueo; **descuenta el efectivo que el operador debe entregar, igual que los vales** (decidido por
     Magaiber) y pasa sola a POST-PAGO de Arq. General D. (antes se escribía a mano).
   - POS = suma del POS de los arqueos de operadores del día por producto → columna **MONTO ATC** (I60–I62).
3. **Todo corregible:** cualquier celda de datos se puede sobrescribir. Lo corregido manda sobre lo
   automático y no se pierde cuando cambian los arqueos.
4. **Las correcciones no tocan a los operadores:** el arqueo del operador, sus metters, su diferencia
   y sus faltantes quedan como están.
5. **Por defecto el mes completo** (31 bloques apilados, como el Excel); con selección de un día o un
   rango (Desde/Hasta).
6. **Todas las hojas que dependen de Arq. General D. se actualizan solas** al corregir: P. Financiera
   DO/GE/GNV, VTA. PREC. INT., Salidas y Retornos, CONSOLIDADO, METTERS, ANALITICO, etc.
7. **Depósitos** toma sus montos de las planillas, no de los arqueos de los operadores:
   - nacional, por producto y día = **P. Financiera columna L** (L7–L37 de cada producto) − POS;
   - internacional, por producto y día = **VTA. PREC. INT. columna MONTO A DEPOSITAR** (K = DO, L = GE).

## Lo que no se hace

- No se cambian los cálculos del arqueo del operador, salvo sumar post-pago a lo que se descuenta.
- No se calculan las lecturas de las 0:00 con el libro de ventas (decidido el 2026-12-16: basta el
  final del último turno, él corrige).
- GLP no entra en esta hoja (va en su propia planilla).
- No se rehace el resto de hojas "próximamente" en este trabajo.

## Lo que haría fracasar el cambio aunque funcione

- Que una corrección de Magaiber se pierda o se pise sola.
- Que corregir aquí cambie el arqueo, la diferencia o los faltantes de un operador.
- Que P. Financiera, VTA. PREC. INT. o Depósitos muestren un número distinto al de la hoja central.
- Romper datos existentes (sistema en uso real).

## Restricciones

- HTML/CSS/JS sin compilación + Supabase; modo demostración (localStorage) debe funcionar igual.
- `pruebas/pruebas-calculos.js` debe seguir pasando; agregar pruebas nuevas para la mezcla
  automático + corrección y para el encadenado INICIO = FINAL anterior.
- No tocar `js/config.js`. Si hace falta SQL, archivo aparte `supabase/migracion_AAAA-MM-DD_tema.sql`.
- Manuales: no actualizarlos hasta que Magaiber lo pida (instrucción del 2026-12-10).

## Formas consideradas

- **A. Automático + capa de correcciones (elegida por Magaiber).** Cada día se arma en vivo desde
  los arqueos; lo corregido se guarda aparte, celda por celda, y siempre manda. Si un operador
  corrige su arqueo después, el cambio llega a las celdas no corregidas. Corregir el FINAL del día 5
  mueve solo el INICIO del día 6.
- **B. Copiar al guardar (como hoy).** Al guardar el día se copian los datos y quedan fijos. Más
  simple, pero los cambios posteriores de los operadores no llegan.

## Cómo se arma un día (regla)

Para cada celda de datos: `valor = corrección guardada ?? valor automático`.

- `FINAL(d)` automático = final del último arqueo no borrador del día d en esa manguera; si no hay
  arqueos ese día, vacío.
- `INICIO(d)` automático = `FINAL(d−1)` ya mezclado (con su corrección si la tiene). Si el día
  anterior no tiene FINAL, se busca hacia atrás el último día con FINAL (también en el mes anterior);
  si no hay ninguno, el inicial del primer arqueo del día.
- FINAL no depende de INICIO, así que no hay cadenas largas de cálculo.
- Fórmulas iguales a la planilla: LITROS = FINAL − INICIO; MONTO = ROUND(LITROS × precio, 2);
  parciales y totales; tabla de salidas; DIFERENCIA = total arqueo − depósitos; OTROS INGRESOS;
  K = depósito − ATC. Precio por fecha desde `precios_historial`.

## Dónde se guardan las correcciones

En `cierres_diarios.datos.correcciones` (ya existe la tabla, una fila por día y estación):

```
correcciones: {
  "manguera|<producto_id>|<disp>|<lado>|fin": { valor, por, en, anterior },
  "salida|diesel|prepago":                    { ... },
  "pos|gasolina":                             { ... },
  "intl|diesel":                              { ... },
  "boleta|diesel|numero":                     { ... },
  ...
}
```

- La fila del día se crea con la primera corrección (upsert por `estacion_id, fecha`).
- Quitar una corrección ("volver al automático") borra la clave.
- `calculo` se sigue guardando como foto para consultas rápidas, pero la pantalla siempre recalcula.
- No hace falta SQL nuevo: la tabla y sus permisos (`es_gestor()`, supervisor y admin) ya existen.
- Cierres guardados con el formato viejo (`datos.mangueras` con ini/fin): al abrirlos, los valores que
  difieran de lo automático se convierten en correcciones. En Supabase hoy no hay cierres cargados.

## Cómo se ve y se usa

- Hoja grande con los bloques del mes, cada bloque una copia fiel del Excel (incluye DISPENSER No. 2
  de diésel y el bloque de GNV aunque estén en cero; desaparece la línea "Sin cierre").
- Se escribe directo en la celda, como en Excel (sin entrar a "Abrir el día"). Al salir de la celda
  se guarda.
- Celda corregida: esquinita de color (como comentario de Excel); al pasar el mouse dice el valor
  automático, quién corrigió y cuándo, con opción "volver al automático".
- Desde/Hasta arriba para ver un día o un rango; por defecto el mes completo.
- Exportar a Excel sigue funcionando con los valores mezclados.

## Depósitos

- La tabla de depósito (PR 16) toma por producto y día: despachado = P. Financiera L; POS = MONTO
  ATC de Arq. General D.; diferencial = VTA. PREC. INT. K/L. Siguen editables como hoy.
- Depósito ya guardado y luego se corrige un día que incluye (decidido por Magaiber): el depósito
  guardado **no cambia** (la plata ya está en el banco). El SAES muestra la diferencia por día y producto:
  - si **falta depositar**, aviso "Falta depositar Bs X" y Magaiber registra **otro depósito** por esa
    diferencia (un depósito nuevo que puede cubrir solo ese saldo);
  - si **se depositó de más** (casi siempre poco), lo ajusta él en **OTROS INGRESOS** de Arq. General D.
    del día que corresponde; por eso OTROS INGRESOS es celda corregible.

## Decisiones tomadas

1. Pueden corregir el administrador y el supervisor; el operador solo ve su arqueo. *(Aprobado por Magaiber.)*
2. Corregir una celda no pide motivo; queda registrado quién, cuándo y el valor anterior. *(Aprobado.)*
3. Se quita "cerrar el día": la hoja siempre está viva y editable, como el Excel. *(Aprobado.)*
4. Depósitos guardados no cambian; falta → otro depósito, de más → OTROS INGRESOS. *(Decidido por Magaiber.)*
5. Columnas de salidas por defecto y opcionales, con los nombres de arriba. *(Pedido por Magaiber.)*

## Para quien lo construya

- Lectura de formato: anchos de columna del Excel A 14 · B 14,29 · C 18,71 · D 19,43 · E 23,29 ·
  F 25,71 · G 10,86 · H 11,86 · I 14,14 · J 10,57 · K 15,57; alturas, fuentes y formatos de número
  se toman de la hoja original (ya hay un volcado en `js/formato-planilla.js`).
- Reutilizar `C.calcularCierre`, `S.libroDia` y `js/v-consolidado.js`; el cambio central es una
  función `armarDia(fecha, arqueos, finalAnterior, correcciones)` en `calculos.js` con pruebas.
