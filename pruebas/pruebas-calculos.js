/* Pruebas de los cálculos del arqueo. Ejecutar con:  node pruebas/pruebas-calculos.js */
const S = require('../js/calculos.js');
const C = S.calc;
let ok = 0, fallos = 0;
function igual(nombre, real, esperado) {
  if (Math.abs(real - esperado) < 0.0001) { ok++; console.log('✓', nombre, '=', real); }
  else { fallos++; console.log('✗', nombre, ': se obtuvo', real, 'y se esperaba', esperado); }
}
function verdad(nombre, cond) { if (cond) { ok++; console.log('✓', nombre); } else { fallos++; console.log('✗', nombre); } }

const ge1 = { id: 'ge1', tipo: 'liquido', calibracion: true, referencial: false, unidad: 'L' };
const diesel = { id: 'diesel', tipo: 'liquido', calibracion: true, referencial: true, unidad: 'L' };
const glp = { id: 'glp', tipo: 'glp' };
const pGE = { nac: 6.96, intl: 8.68 }, pD = { nac: 17.95, intl: 17.95, ref: 17.95 }, pGLP = { nac: 22.5 };

// Caso 1: mismo caso probado en el prototipo Operador V13 (captura op_ge1.png)
const d1 = { mangueras: [{ disp: 'GE1', lado: 'A', ini: '1000', fin: '1250.5' }, { disp: 'GE1', lado: 'B', ini: '2000', fin: '2100' }], vales: '20', calibracion: '0', intl: '30', cortes: { 200: 10, 100: 3, 50: 1 }, pos: '1.90' };
const r1 = C.calcular(ge1, d1, pGE);
igual('GE1 total despachado', r1.totalUnidades, 350.5);
igual('GE1 volumen neto', r1.neto, 330.5);
igual('GE1 monto nacional', r1.montoNac, 2300.28);
igual('GE1 diferencial internacional', r1.montoDif, 51.6);
igual('GE1 total a cobrar (redondeo 0,10 hacia arriba)', r1.esperado, 2351.9);
igual('GE1 efectivo', r1.efectivo, 2350);
igual('GE1 diferencia (cuadrado)', r1.diferencia, 0);
verdad('GE1 resultado cuadrado', r1.resultado === 'cuadrado');
verdad('GE1 sin errores de validación', C.validar(ge1, d1, r1, pGE).length === 0);

// Caso 2: diésel con vales, calibración y precio referencial distinto
const d2 = { mangueras: [{ disp: 'D1', lado: 'A', ini: '100', fin: '250' }, { disp: 'D1', lado: 'B', ini: '50', fin: '100' }], vales: '10', calibracion: '5', intl: '0', refLitros: '20', cortes: { 100: 10 }, pos: '0' };
const r2 = C.calcular(diesel, d2, { nac: 9.8, intl: 9.8, ref: 17.95 });
igual('Diésel neto', r2.neto, 185);
igual('Diésel ajuste referencial', r2.refAjuste, 163);
igual('Diésel esperado', r2.esperado, 1976);
igual('Diésel faltante', r2.diferencia, -976);
verdad('Diésel con faltante exige justificación', C.validar(diesel, d2, r2, pD).some((e) => /faltante/i.test(e)));

// Caso 3: GLP
const d3 = { glp: { stock: 400, iniLlenas: 200, iniVacias: 200, recep: 0, finLlenas: 180, finVacias: 220, factIni: 1500 }, cortes: { 200: 2, 50: 1 }, pos: 0 };
const r3 = C.calcular(glp, d3, pGLP);
igual('GLP vendidas', r3.glp.vendidas, 20);
igual('GLP total (20 × 22,50)', r3.esperado, 450);
igual('GLP siguiente factura', r3.glp.factSiguiente, 1520);
verdad('GLP inventario válido', r3.glp.inventarioValido);

// Caso 4: GLP con llenas finales mayores a las disponibles (defecto corregido del V13)
const d4 = { glp: { stock: 400, iniLlenas: 200, iniVacias: 200, recep: 0, finLlenas: 210, finVacias: 190 } };
const r4 = C.calcular(glp, d4, pGLP);
verdad('GLP inconsistente se detecta', r4.glp.negativas && !r4.glp.inventarioValido);
verdad('GLP inconsistente no se puede enviar', C.validar(glp, d4, r4, pGLP).length > 0);

// Caso 5: lectura final menor que inicial
const d5 = { mangueras: [{ disp: 'GE1', lado: 'A', ini: '500', fin: '400' }, { disp: 'GE1', lado: 'B', ini: '1', fin: '2' }] };
const r5 = C.calcular(ge1, d5, pGE);
verdad('Lectura final < inicial bloquea el envío', C.validar(ge1, d5, r5, pGE).some((e) => /menor/.test(e)));

// Caso 6: consolidación para depósito
const arq = (producto_id, fecha, operador, r, cortes) => ({ producto_id, fecha, turno: 'Mañana', operador_nombre: operador, calculo: r, esperado: r.esperado, efectivo: r.efectivo, pos: r.pos, diferencia: r.diferencia, diferencial: r.diferencial, volumen: r.neto, datos: { cortes } });
const prods = [{ id: 'ge1', grupo_deposito: 'gasolina', nombre: 'GE1' }, { id: 'diesel', grupo_deposito: 'diesel', nombre: 'Diésel' }, { id: 'glp', grupo_deposito: 'glp', nombre: 'GLP' }];
const cuentas = [{ clave: 'liq', nombre: 'Líquidos', numero: '1', tipo: 'nacional', productos: ['diesel', 'gasolina', 'glp'] }, { clave: 'dif', nombre: 'Diferencial', numero: '2', tipo: 'diferencial', productos: ['diesel', 'gasolina'] }];
const cons = C.consolidar([arq('ge1', '2026-11-28', 'A', r1, d1.cortes), arq('diesel', '2026-11-28', 'B', r2, d2.cortes), arq('glp', '2026-11-28', 'A', r3, d3.cortes)], prods, cuentas);
igual('Depósito: total esperado', cons.totales.esperado, 2351.9 + 1976 + 450);
igual('Depósito: total cuenta diferencial', cons.cuentas.find((c) => c.clave === 'dif').total, 51.6 + 163);
igual('Depósito: efectivo − total a depositar = suma de diferencias', cons.diferenciaDeposito, cons.totales.diferencia);
igual('Depósito: faltante del operador B', cons.faltantes[0].monto, 976);
igual('Depósito: efectivo por cortes', cons.totalDenominaciones, cons.totales.efectivo);

// Caso 7: ajustes manuales del supervisor (como en el Supervisor V9)
const aj = C.consolidar([arq('ge1', '2026-11-28', 'A', r1, d1.cortes), arq('glp', '2026-11-28', 'A', r3, d3.cortes)], prods, cuentas,
  { venta: { '2026-11-28|gasolina': '2400' }, diferencial: { '2026-11-28|gasolina': '50' }, cortes: { 200: 13 } });
const filaGas = aj.cuentas.find((c) => c.clave === 'liq').filas.find((f) => f.grupo === 'gasolina');
igual('Ajuste: cuenta nacional gasolina = venta corregida − POS (gasolina + GLP)', filaGas.monto, 2400 - 1.9 - 0);
verdad('Ajuste: fila marcada como ajustada', filaGas.ajustado === true);
igual('Ajuste: diferencial corregido', aj.cuentas.find((c) => c.clave === 'dif').total, 50);
igual('Ajuste: billetes corregidos', aj.totalDenominaciones, 13 * 200 + 300 + 50 + 50);
verdad('Ajuste: se informa que hay ajustes', aj.hayAjustes);

// Consumo propio: se descuenta del volumen como los vales y no se cobra
const dc = { mangueras: [{ disp: 'GE1', lado: 'A', ini: '0', fin: '100' }], vales: '10', consumo: '15', calibracion: '5', intl: '0', cortes: {}, pos: '0' };
const rc = C.calcular(ge1, dc, pGE);
igual('Consumo propio: volumen neto', rc.neto, 70);
igual('Consumo propio: total a cobrar', rc.esperado, 487.2);
const dc2 = { ...dc, consumo: '90' };
verdad('Consumo propio: no puede superar lo despachado', C.validar(ge1, dc2, C.calcular(ge1, dc2, pGE), pGE).some((e) => e.includes('consumo propio')));

// Tolerancia de diferencia de caja (máximo Bs 0,10)
verdad('Tolerancia por defecto Bs 0,10', C.tolerancia() === 0.10);
verdad('Diferencia 0 es cuadrado', C.clasificar(0) === 'cuadrado');
verdad('Faltante de Bs 0,10 queda dentro de la tolerancia', C.clasificar(-0.10) === 'tolerancia');
verdad('Sobrante de Bs 0,10 queda dentro de la tolerancia', C.clasificar(0.10) === 'tolerancia');
verdad('Faltante de Bs 0,20 es faltante', C.clasificar(-0.20) === 'faltante');
verdad('Sobrante de Bs 0,20 es sobrante', C.clasificar(0.20) === 'sobrante');
const dt = { ...d1, pos: '1.80' };
const rt = C.calcular(ge1, dt, pGE);
igual('Arqueo con Bs 0,10 menos: diferencia', rt.diferencia, -0.1);
verdad('Arqueo con Bs 0,10 menos: resultado dentro de la tolerancia', rt.resultado === 'tolerancia');
verdad('Arqueo con Bs 0,10 menos: no pide justificación', C.validar(ge1, dt, rt, pGE).length === 0);
const ct = C.consolidar([arq('ge1', '2026-11-28', 'A', rt, dt.cortes)], prods, cuentas);
verdad('Depósito: la diferencia menor no se cobra como faltante', ct.faltantes.length === 0);
igual('Depósito: faltante menor asumido por la estación', ct.totalMenoresFaltante, 0.1);
verdad('No se puede fijar una tolerancia mayor a Bs 0,10', C.setTolerancia(0.5) === 0.10);
C.setTolerancia(0);
verdad('Con tolerancia 0, Bs 0,10 menos es faltante', C.clasificar(-0.10) === 'faltante');
C.setTolerancia(0.10);

console.log(`\n${ok} pruebas correctas, ${fallos} con error.`);
process.exit(fallos ? 1 : 0);
