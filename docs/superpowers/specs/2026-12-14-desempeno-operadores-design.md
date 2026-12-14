# SAES · Desempeño de operadores — documento de diseño

Fecha: 14/12/2026 · Estado: **borrador para aprobación de Magaiber** · Objetivo 4 del proyecto

## 1. Para qué sirve

Calificar a cada operador con un puntaje para **elegir a quién renovar al terminar el contrato**.
El operador ve solo su propio puntaje; supervisor y administrador ven a todos y el ranking.

Cómo es un buen resultado: al fin de contrato el administrador abre una pantalla, ve el ranking
de mejor a peor con el detalle de por qué cada uno tiene su puntaje, y puede imprimirlo o
exportarlo.

**No se busca:** medir ventas (decidido: dependen del turno, no del operador); calcular multas
en dinero ni descontar del pago; reemplazar al Fiscal de Servicio en la resolución de contratos.

**Sería un fracaso si:** el puntaje castiga a quien trabajó más turnos (más ocasiones de fallar),
si cambiar una meta altera un ranking ya cerrado, o si el operador puede ver datos de otros.

## 2. Reglas decididas por Magaiber

| Tema | Decisión |
|---|---|
| Período | El contrato de cada operador: desde su fecha de inicio hasta la fecha de fin, que es igual para todos (casi siempre 31/12; un contrato modificatorio la extiende para todos). También se ve el puntaje mes a mes. |
| Forma de puntuar | Cada variable se compara contra una **meta fija** (opción A): en la meta "buena" da 100, en la meta "mala" o peor da 0, en medio proporcional. No se compara contra los demás operadores. Además se muestra el ranking. |
| Medida | En **proporciones** (por cada 100 arqueos, por cada Bs 10.000 recibidos), para comparar a quien trabajó 20 turnos con quien trabajó 60. *(propuesta aceptada en la conversación)* |
| Faltantes | Pesan **según el monto** y **según los días que tarda en pagarlos**. |
| Turnos | Mañana 06:00–14:00, Tarde 14:00–22:00, Noche 22:00–06:00. Plazo para enviar el arqueo: 30 minutos después del fin del turno. Horarios y minutos **editables**. |
| Memorándums | Llamada de atención escrita que emite el **administrador**, basada en la sección "faltas y sanciones" del contrato. Texto **personalizable** (aún no hay modelo en papel). |
| Faltas | Tienen niveles; una falta grave resta más que una leve. |
| Asistencia | Faltas al turno y atrasos de entrada se cargan **a mano** (no hay otro registro utilizable hoy). |
| Ventas | **No** se miden. |
| Sobrantes | **Fuera por ahora**; se podrá sumar después como variable. |
| Configuración | Variables, metas, pesos y lista de faltas se editan desde pantalla, sin programar. |

## 3. Variables y pesos iniciales

Valores iniciales propuestos por Claude; Magaiber los ajusta desde la pantalla de configuración.

| # | Grupo (peso) | Variable | Cómo se mide | 100 puntos | 0 puntos |
|---|---|---|---|---|---|
| 1 | Precisión (40%) | Arqueos con faltante | % de arqueos revisados con faltante fuera de la tolerancia | 0 % | 10 % o más |
| 2 | Precisión | Monto faltante | Bs de faltante por cada Bs 10.000 esperados | Bs 0 | Bs 20 o más |
| 3 | Precisión | Arqueos devueltos o corregidos | % de arqueos devueltos al operador o corregidos por el administrador | 0 % | 10 % o más |
| 4 | Puntualidad (20%) | Arqueos fuera de plazo | % de arqueos enviados después del fin del turno + minutos de plazo | 0 % | 30 % o más |
| 5 | Puntualidad | Atrasos y faltas al turno | registros manuales por mes trabajado (una falta al turno cuenta como 3 atrasos) | 0 | 3 o más |
| 6 | Cumplimiento (40%) | Días para pagar faltantes | promedio de días desde el faltante hasta el último pago; si sigue pendiente, cuenta hasta hoy | 1 día o menos | 30 días o más |
| 7 | Cumplimiento | Memorándums | puntos de falta por memorándum: leve = 1, grave = 3 (editables), sumados en el período | 0 | 3 o más |
| — | (alerta) | Faltas graves | No suman puntos: aparece una **alerta roja** junto al nombre en el ranking | | |

Dentro de cada grupo las variables pesan igual al inicio (editable). Puntaje final = suma de
(puntaje de la variable × su peso). Escala 0–100.

**Llamadas de atención que ya existen** (las que nacen de un faltante): no se cuentan aparte en la
variable 7, porque ese faltante ya resta en las variables 1, 2 y 6. *(decisión de Claude; corregible)*

**Sin datos:** si un operador no tiene arqueos en el período, su puntaje sale "sin datos", no 100.
Una variable sin casos (por ejemplo, sin faltantes en la 6) da 100.

## 4. Lo que ve cada uno

**Operador — "Mi desempeño"** (menú Arqueos):
```
Mi desempeño · Contrato 2027 (01/03/2027 – 31/12/2027)   [Mes: Todo el contrato ▾]
Puntaje: 86,5 / 100
 Precisión     92  ███████████████████░  (3 de 120 arqueos con faltante · Bs 45 · 1 devuelto)
 Puntualidad   70  ██████████████░░░░░░  (18 de 120 fuera de plazo · 1 atraso)
 Cumplimiento  90  ██████████████████░░  (pagó en 4 días promedio · 0 memorándums)
```
No ve el ranking ni a otros operadores.

**Supervisor y administrador — "Desempeño de operadores"** (menú nuevo "Personal"):
ranking de mejor a peor con puntaje, puntaje por grupo, alerta roja si tiene falta grave, y clic
para ver el detalle mes a mes de cada uno. Exportable a Excel.

**Administrador además:**
- **Contratos:** crea la gestión (nombre, fecha de fin, ampliable con motivo) y la fecha de inicio
  de cada operador.
- **Memorándums:** emitir (elige operador y falta; el texto se llena solo con nombre, fecha, falta
  y sanción; se puede retocar e imprimir). El operador ve los emitidos a su nombre.
- **Atrasos y faltas al turno:** registro manual (operador, fecha, tipo, minutos, nota).
- **Configuración del desempeño:** horarios de turno, minutos de plazo, lista de faltas del
  contrato con nivel, metas y pesos.
- **Cerrar el contrato:** congela el ranking (se guarda tal cual, con las metas usadas). Un
  ranking cerrado no cambia aunque después se editen metas o datos.

## 5. Cómo se construye (enfoque elegido: A)

| Opción | Qué es | Por qué sí / no |
|---|---|---|
| **A (elegida)** | Puntaje calculado en el navegador con los datos que ya existen; la base guarda solo lo nuevo | Funciona en modo demostración, se prueba con `pruebas/`, igual que el resto del SAES |
| B | Calcularlo con funciones SQL en Supabase | No funciona en modo demostración; cada ajuste exige correr SQL |
| C | Proceso automático mensual | Necesita un servidor programado que el SAES no tiene |

**Base de datos (una migración aparte, `supabase/migracion_2026-12-XX_desempeno.sql`; todas las
tablas nuevas con `estacion_id`):**
- `contratos` (gestión: nombre, fecha fin, motivo de ampliación) y `contratos_operador`
  (operador, contrato, fecha de inicio).
- `faltas_catalogo` (texto, nivel leve/grave/multa, puntos, activo) — arranca con las faltas de
  la cláusula 13 del contrato.
- `memorandums` (código, operador, falta, fecha, contenido, estado borrador/emitido, emitido por).
- `asistencia_novedades` (operador, fecha, tipo atraso/falta, minutos, nota).
- `desempeno_config` (horarios, plazo, metas, pesos, plantilla de memorándum) — una fila por estación.
- `desempeno_cierres` (contrato, fecha, resultado congelado en JSON).
- `arqueos`: dos contadores nuevos, `devoluciones` y `correcciones`, que suma el disparador
  existente; la migración los llena con lo que ya está en la auditoría (así el operador ve los
  suyos sin poder leer la auditoría).
- Permisos (RLS): el operador lee solo lo suyo (memorándums emitidos, novedades, su contrato);
  supervisor y administrador leen todo; solo el administrador escribe. Todo queda en la auditoría.

**Programa:** `js/desempeno.js` (el cálculo, sin pantalla, con pruebas en
`pruebas/pruebas-desempeno.js`) y `js/v-desempeno.js` (pantallas). Modo demostración con datos
de ejemplo. Manuales de los 3 roles actualizados.

## 6. Etapas

1. **Esta etapa:** todo lo anterior.
2. **Después:** cuestionario periódico sobre responsabilidades y sanciones, con preguntas
   editables; su nota entra como una variable más del grupo Cumplimiento.
3. **Más adelante, si se decide:** sobrantes como variable.

## 7. Decisiones que tomó Claude (revisar)

- Fecha del turno noche: el arqueo de la noche lleva la fecha del día en que empieza el turno, así
  que su plazo vence a las 06:30 del día siguiente.
- El plazo se mide con la hora del **primer envío**; si después se devuelve y se corrige, cuenta
  como devolución (variable 3), no como atraso.
- "Mes trabajado" en la variable 5 = meses con al menos un arqueo.
- Faltante derivado a otro operador: para quien lo derivó cuenta como pagado el día de la
  derivación; para quien lo recibe, sus días cuentan desde ese día. Los faltantes anulados no cuentan.
- Al cerrar un contrato no se borra nada; el siguiente contrato empieza de cero.
- Menú nuevo "Personal" para todo lo de desempeño, memorándums, asistencia y contratos.
- Proyecto de grado: este módulo es nuevo y probablemente convenga describirlo en el documento.
