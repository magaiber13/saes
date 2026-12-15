# Depósitos editables, como la hoja "PA IMPRIMIR" (diseño corto)

Fecha: 2026-12-14 · Pedido por Magaiber · Hilo "Mejorar el apartado de depósitos"

## Por qué
Magaiber no pudo hacer el depósito del 01–13/12 en el SAES y volvió a su Excel (ARQ. OPERADORES 2026, hoja
"PA IMPRIMIR"). Motivos que dio: no podía editar a mano los montos a depositar; los operadores anotan mal el POS
y salen centavos de diferencia; el diferencial no cuadraba; no sabía si los faltantes entran en el depósito.
Quiere que la sección sea simple y que todo lo editable sea editable.

## Reglas del negocio (dichas por Magaiber)
- Cadena: arqueos de operadores → metters de Arq. General D. → P. Financiera → monto a depositar.
  GLP: garrafas vendidas de los arqueos de GLP × precio. (Es lo que ya calcula `C.depositoMetters`).
- A depositar (por día y producto) = despachado de P. Financiera − POS total de ese producto ese día.
  El POS del GLP pasa a gasolina y luego a diésel, sin dejar ningún monto en negativo (ya implementado, PR 14).
- Sin redondeo (2 decimales), como su hoja.
- Se deposita SIEMPRE el total completo. Si el efectivo contado no alcanza, la diferencia la explican los
  faltantes acumulados de cada operador (en su hoja: agua, magaiber, carla, milenka, german, motobomba, leonel).

## Enfoques considerados
- **A (elegido por Magaiber):** una sola tabla como "PA IMPRIMIR", prellenada y editable en cada celda;
  billetes + lista de faltantes por operador; el depósito guardado se puede seguir editando.
- B: dejar la pantalla actual y solo permitir editar después de crear. Descartado: sigue siendo compleja.
- C: depósito 100 % manual. Descartado: pierde el cálculo y obliga a copiar cada número.

## Diseño
1. **Tabla única "Venta por día y producto"** (reemplaza la tabla de solo lectura + el desplegable oculto de
   "Ajustes manuales"). Orden como su hoja: por día, GLP, diésel, gasolina (GNV si hay). Columnas:
   Fecha · Producto · Vendido (L o garrafas) · Despachado (Bs) ✏️ · POS ✏️ · A depositar · Diferencial ✏️.
   Cada ✏️ es un campo con el valor calculado ya escrito. Si se cambia, la celda queda amarilla y debajo se ve
   "calculado: X" y un botón ↺ para volver al valor del sistema. A depositar se recalcula al instante.
2. **Billetes** (cantidad por corte) siempre visibles, no en un desplegable.
3. **Faltantes de operadores**: lista prellenada con el saldo pendiente de cada operador según el SAES
   (faltantes en estado pendiente, monto − pagado, agrupados por operador). Monto editable, filas quitables,
   botón "Agregar persona" (nombre + monto libre). Es solo para el cuadre y la hoja del banco: NO cambia los
   faltantes de los operadores.
4. **Cuadre** visible arriba: Total a depositar · Billetes contados · Faltantes · Diferencia
   (billetes + faltantes − total). Verde si es 0, rojo si falta, morado si sobra. Se puede guardar igual.
5. **Guardar y editar después**: el depósito vigente tiene botón "Editar". Abre la misma tabla con los valores
   guardados. Al guardar cambios se pide el motivo (queda en la auditoría, como hoy).
6. Hoja para el banco y exportar a Excel: usan los valores editados; la hoja del banco muestra los faltantes por
   operador (ya existe esa sección).
7. Depósitos viejos (modo consolidado o metters sin faltantes) se siguen viendo igual; "Editar" solo en los de
   modo metters.

## Decisiones mías (Magaiber puede corregirlas)
- Al editar un depósito guardado se vuelve a calcular desde los arqueos actuales y se aplican encima los valores
  que se corrigieron a mano; si un arqueo se corrigió después, se nota en "calculado". 
- Post pagos y pagos anticipados (que P. Financiera resta y los arqueos no tienen) se corrigen escribiendo el
  despachado a mano; no se agrega columna nueva.
- Sin cambios de base de datos: todo se guarda en `depositos.resumen` (jsonb). La política "editar" ya permite
  actualizar a supervisor y administrador. No hay SQL que correr.
- Manuales: no se tocan (Magaiber pidió dejarlos por ahora, 2026-12-10).

## Fuera de alcance
- Fondo de cobertura de faltantes y marcar faltantes como cubiertos por el depósito.
- Planilla de GLP "detalle de ventas" y cierre diario en el SAES.
