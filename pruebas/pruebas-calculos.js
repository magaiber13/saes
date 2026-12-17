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

// Caso 8: muestras de la ANH (no se cobran, como la calibración)
const dm = { ...d1, muestras: '2' };
const rm = C.calcular(ge1, dm, pGE);
igual('Muestras ANH se restan del volumen neto', rm.neto, 328.5);
verdad('Muestras ANH cuentan en el límite de salidas', C.validar(ge1, { ...d1, vales: '300', muestras: '60' }, C.calcular(ge1, { ...d1, vales: '300', muestras: '60' }, pGE), pGE).some((e) => /muestras/.test(e)));

// Caso 9: cierre diario con el ejemplo real de P. Financiera DO (03/11/2026)
const prodsC = [{ id: 'diesel', tipo: 'liquido', grupo_deposito: 'diesel' }, { id: 'ge1', tipo: 'liquido', grupo_deposito: 'gasolina' }, { id: 'ge2', tipo: 'liquido', grupo_deposito: 'gasolina' }, { id: 'glp', tipo: 'glp', grupo_deposito: 'glp' }];
const cie = C.calcularCierre({
  productos: prodsC,
  mangueras: [{ producto_id: 'diesel', disp: 'D1', lado: 'A', ini: '1000', fin: '5998.222' }, { producto_id: 'ge1', disp: 'GE1', lado: 'A', ini: '100', fin: '1100' }, { producto_id: 'ge2', disp: 'GE2', lado: 'A', ini: '50', fin: '150' }],
  salidas: { gasolina: { calibracion: '10', muestras: '1', consumo: '5', post_pago: '20', anticipado: '4', instructivo: '0' } },
  precios: { diesel: { nac: 17.95, intl: 17.95, ref: 17.95 }, gasolina: { nac: 6.96, intl: 8.68 } },
  arqueos: [{ producto_id: 'ge1', pos: 100, calculo: { intl: 50 } }, { producto_id: 'ge2', pos: 20.5, calculo: { intl: 0 } }],
  facturado: { diesel: 89718.08, gasolina: 7546.4 },
});
const cd = cie.porGrupo.diesel, cg = cie.porGrupo.gasolina;
igual('Cierre DO: volumen total', cd.total, 4998.222);
igual('Cierre DO: monto L (como P. Financiera)', cd.monto, 89718.08);
igual('Cierre DO: depósito M = ROUNDUP(L,1)', cd.deposito, 89718.1);
igual('Cierre DO: redondeo S = M − L', cd.redondeo, 0.02);
igual('Cierre DO: cuadra con el libro de ventas', cd.difIva, 0);
igual('Cierre GE: suma GE1 + GE2', cg.total, 1100);
igual('Cierre GE: vendido K', cg.vendido, 1060);
igual('Cierre GE: monto L', cg.monto, 7377.6);
igual('Cierre GE: depósito M', cg.deposito, 7377.6);
igual('Cierre GE: diferencial internacional', cg.diferencial, 86);
igual('Cierre GE: POS del día', cg.pos, 120.5);
igual('Cierre GE: efectivo a depositar', cg.efectivo, 7257.1);
igual('Cierre GE: venta para el cuadre IVA = L + post pago (columna U)', cg.ventaIva, 7516.8);
igual('Cierre GE: diferencia con el libro de ventas', cg.difIva, -56.4);
const cie3 = C.calcularCierre({ productos: prodsC, mangueras: [{ producto_id: 'diesel', disp: 'D1', lado: 'A', ini: '0', fin: '100' }], salidas: { diesel: { calibracion: 5, verificacion: 3, empresas: 2 } }, precios: { diesel: { nac: 10 } } });
igual('Cierre: verificación ANH y empresas de servicio se restan como la calibración', cie3.porGrupo.diesel.vendido, 90);
verdad('Cierre: GLP no entra en P. Financiera', !cie.porGrupo.glp);
const vc = C.validarCierre(cie);
verdad('Cierre: sin errores con lecturas completas', vc.errores.length === 0);
verdad('Cierre: avisa la diferencia con el libro de ventas', vc.avisos.length === 1 && /56,40/.test(vc.avisos[0]));
const cie2 = C.calcularCierre({ productos: prodsC, mangueras: [{ producto_id: 'diesel', disp: 'D1', lado: 'A', ini: '1000', fin: '' }], precios: { diesel: { nac: 17.95 } } });
verdad('Cierre: lecturas incompletas impiden cerrar', C.validarCierre(cie2).errores.length > 0);
verdad('Cierre: sin libro de ventas solo avisa', C.validarCierre(cie2).avisos.some((a) => /libro de ventas/.test(a)));

// Caso 10: precio vigente por fecha (como LOOKUP de la hoja PRECIOS)
const hist = [{ grupo: 'ge', nac: 3.74, vigente_desde: '2000-01-01' }, { grupo: 'ge', nac: 6.96, vigente_desde: '2026-06-01' }, { grupo: 'diesel', nac: 3.72, vigente_desde: '2000-01-01' }];
igual('Precio GE antes del cambio', C.precioEnFecha(hist, 'ge', '2026-05-31').nac, 3.74);
igual('Precio GE el día del cambio', C.precioEnFecha(hist, 'ge', '2026-06-01').nac, 6.96);
verdad('Sin precio para un grupo sin historial', C.precioEnFecha(hist, 'gnv', '2026-06-01') === null);

// Caso 11: libro de ventas de Hydra (solo fecha, sin hora)
const fila = (fecha, importe, tipo, estado) => { const f = []; f[2] = fecha; f[8] = importe; f[16] = tipo; f[18] = estado; return f; };
const lv = C.resumirLibroVentas([fila('01/11/2026', 200, 1, 'V'), fila('01/11/2026', 100.15, 1, 'V'), fila('01/11/2026', 50, 1, 'A'), fila('01/11/2026', 25763.91, 5, 'V'), fila('02/11/2026', 20.04, 1, 'V'), ['N°', 'x', 'FECHA DE LA FACTURA']]);
igual('Libro de ventas: gasolina del 01/11 (sin anuladas)', lv.dias.find((d) => d.fecha === '2026-11-01' && d.grupo === 'gasolina').importe, 300.15);
igual('Libro de ventas: diésel del 01/11', lv.dias.find((d) => d.fecha === '2026-11-01' && d.grupo === 'diesel').importe, 25763.91);
igual('Libro de ventas: anuladas', lv.anuladas, 1);
igual('Libro de ventas: encabezado ignorado', lv.ignoradas, 1);

// Caso 12: depósito por metters — POS del GLP pasa a gasolina y luego a diésel, sin superar lo vendido (2026-12-11)
{
  const pg = { ...ge1, grupo_deposito: 'gasolina', grupo_precio: 'ge', dispensadores: [{ id: 'GE1', mangueras: ['A'] }] };
  const pd = { ...diesel, grupo_deposito: 'diesel', grupo_precio: 'diesel', dispensadores: [{ id: 'D1', mangueras: ['A'] }] };
  const pl = { ...glp, grupo_deposito: 'glp', grupo_precio: 'glp' };
  const precios = { ge: { nac: 10, intl: 10 }, diesel: { nac: 20, intl: 20 }, glp: { nac: 22.5 } };
  const arq = (producto_id, datos, pos) => ({ fecha: '2026-12-01', turno: 'Mañana', turno_orden: 0, producto_id, datos, pos });
  const lista = [
    arq('ge1', { mangueras: [{ disp: 'GE1', lado: 'A', ini: '0', fin: '10' }] }, 30),        // vende Bs 100, POS 30
    arq('diesel', { mangueras: [{ disp: 'D1', lado: 'A', ini: '0', fin: '10' }] }, 0),      // vende Bs 200
    arq('glp', { glp: { stock: '100', iniLlenas: '10', iniVacias: '90', recep: '0', finLlenas: '0', finVacias: '100' } }, 150), // 10 garrafas = 225, POS 150
  ];
  const ctas = [{ clave: 'l', nombre: 'L', numero: '1', tipo: 'nacional', productos: ['diesel', 'gasolina', 'glp'] }];
  const dep = C.depositoMetters(lista, [pg, pd, pl], ctas, (g) => precios[g]);
  const t = dep.porDia['2026-12-01'];
  igual('Depósito: POS de gasolina = propio + GLP hasta lo vendido', t.gasolina.posFinal, 100);
  igual('Depósito: resto del POS del GLP va a diésel', t.diesel.posFinal, 80);
  igual('Depósito: el GLP no resta su POS', t.glp.posFinal, 0);
  igual('Depósito: a depositar GLP = garrafas × precio', t.glp.aDepositar, 225);
  igual('Depósito: total a depositar = despachado − POS', dep.totalDepositar, 0 + 120 + 225);
  const dep2 = C.depositoMetters(lista, [pg, pd, pl], ctas, (g) => precios[g], { venta: { '2026-12-01|diesel': '250' }, pos: { '2026-12-01|gasolina': '40' } });
  const t2 = dep2.porDia['2026-12-01'];
  igual('Depósito: despachado corregido a mano', t2.diesel.aDepositar, 250 - 80);
  igual('Depósito: POS corregido a mano', t2.gasolina.aDepositar, 60);
  verdad('Depósito: con ajustes queda marcado', dep2.hayAjustes);
  const dep3 = C.depositoMetters([lista[0], { ...lista[2], pos: 500 }], [pg, pd, pl], ctas, (g) => precios[g]);
  igual('Depósito: POS del GLP que no cabe vuelve al GLP', dep3.porDia['2026-12-01'].glp.posFinal, 430);
  verdad('Depósito: avisa POS del GLP mayor que lo vendido', dep3.avisosPos.length === 1);
}

// Caso 13: depósito editable — faltantes por operador, cuadre y orden de la hoja PA IMPRIMIR (2026-12-14)
{
  const fal = [
    { operador_id: 'c', operador_nombre: 'Carla', estado: 'pendiente', monto: 100, pagado: 20, derivado: 0 },
    { operador_id: 'c', operador_nombre: 'Carla', estado: 'pendiente', monto: 50, pagado: 0, derivado: 0 },
    { operador_id: 'g', operador_nombre: 'German', estado: 'regularizado', monto: 30, pagado: 30, derivado: 0 },
    { operador_id: 'm', operador_nombre: 'Milenka', estado: 'anulado', monto: 40, pagado: 0, derivado: 0 },
    { operador_id: 'l', operador_nombre: 'Leonel', estado: 'pendiente', monto: 10, pagado: 0, derivado: 10 },
    { operador_id: 'a', operador_nombre: 'Ana', estado: 'pendiente', monto: 6, pagado: 0, derivado: 0 },
  ];
  const fo = C.faltantesPorOperador(fal);
  igual('Faltantes por operador: solo pendientes con saldo', fo.length, 2);
  verdad('Faltantes por operador: ordenados por nombre', fo[0].operador === 'Ana' && fo[1].operador === 'Carla');
  igual('Faltantes por operador: saldo acumulado', fo[1].monto, 130);

  const pg = { ...ge1, grupo_deposito: 'gasolina', grupo_precio: 'ge', dispensadores: [{ id: 'GE1', mangueras: ['A'] }] };
  const pd = { ...diesel, grupo_deposito: 'diesel', grupo_precio: 'diesel', dispensadores: [{ id: 'D1', mangueras: ['A'] }] };
  const pl = { ...glp, grupo_deposito: 'glp', grupo_precio: 'glp' };
  const precios = { ge: { nac: 10, intl: 10 }, diesel: { nac: 20, intl: 20 }, glp: { nac: 22.5 } };
  const arq = (producto_id, datos, pos) => ({ fecha: '2026-12-01', turno: 'Mañana', turno_orden: 0, producto_id, datos, pos });
  const lista = [
    arq('ge1', { mangueras: [{ disp: 'GE1', lado: 'A', ini: '0', fin: '10' }] }, 0),     // 100
    arq('diesel', { mangueras: [{ disp: 'D1', lado: 'A', ini: '0', fin: '10' }] }, 0),   // 200
    arq('glp', { glp: { stock: '100', iniLlenas: '10', iniVacias: '90', recep: '0', finLlenas: '0', finVacias: '100' } }, 0), // 225
  ];
  const ctas = [{ clave: 'l', nombre: 'L', numero: '1', tipo: 'nacional', productos: ['gasolina', 'diesel', 'glp'] }];
  const dep = C.depositoMetters(lista, [pg, pd, pl], ctas, (g) => precios[g], { cortes: { 200: '2' }, faltantes: [{ operador: 'Carla', monto: '10' }, { operador: 'X', monto: '' }, { operador: 'Y', monto: '0' }] });
  verdad('Depósito: filas en orden GLP, diésel, gasolina', dep.filas.map((f) => f.g).join() === 'glp,diesel,gasolina');
  igual('Depósito: faltantes vacíos o en 0 no cuentan', dep.faltantesDep.length, 1);
  igual('Depósito: total faltantes', dep.totalFaltantesDep, 10);
  igual('Depósito: cuadre total', dep.cuadre.total, 525);
  igual('Depósito: cuadre = billetes + faltantes − total', dep.cuadre.diferencia, 400 + 10 - 525);
  igual('Depósito: diferencia del depósito usa el cuadre', dep.diferenciaDeposito, -115);
  verdad('Depósito: faltantes y billetes no son ajustes', !dep.hayAjustes);
  const dep2 = C.depositoMetters(lista, [pg, pd, pl], ctas, (g) => precios[g], { pos: { '2026-12-01|gasolina': '5' } });
  verdad('Depósito: fila marcada como ajustada', dep2.filas.find((f) => f.g === 'gasolina').ajustado.pos && !dep2.filas.find((f) => f.g === 'gasolina').ajustado.venta);
  igual('Depósito: sin billetes ni faltantes la diferencia es 0', dep2.diferenciaDeposito, 0);
}

// ===================== Arq. General central: armarDia (automático + correcciones) =====================
{
  const pg = { id: 'ge1', tipo: 'liquido', grupo_deposito: 'gasolina', grupo_precio: 'ge', dispensadores: [{ id: 'GE1', mangueras: ['A'] }] };
  const pd = { id: 'diesel', tipo: 'liquido', grupo_deposito: 'diesel', grupo_precio: 'diesel', dispensadores: [{ id: 'D1', mangueras: ['A'] }] };
  const prodsA = [pg, pd, { id: 'glp', tipo: 'glp', grupo_deposito: 'glp' }];
  const arq = (turno, ini, fin, calc, pos) => ({ producto_id: 'ge1', turno_orden: turno, estado: 'aprobado', pos: pos || 0,
    datos: { mangueras: [{ disp: 'GE1', lado: 'A', ini, fin }] }, calculo: calc || {} });
  const mg = (a) => a.mangueras.find((m) => m.producto_id === 'ge1' && m.disp === 'GE1' && m.lado === 'A');
  verdad('claveManguera arma la clave', C.claveManguera('ge1', 'GE1', 'A', 'fin') === 'm|ge1|GE1|A|fin');
  const a1 = C.armarDia({ fecha: '2026-12-01', productos: prodsA, arqueos: [arq(1, '990', '1250.5')], finalesAnteriores: { 'ge1|GE1|A': 1000 }, correcciones: {} });
  igual('armarDia INICIO = FINAL anterior', mg(a1).ini, 1000);
  igual('armarDia FINAL = final del último arqueo', mg(a1).fin, 1250.5);
  const a2 = C.armarDia({ fecha: '2026-12-01', productos: prodsA, arqueos: [arq(1, '990', '1250.5')], finalesAnteriores: {}, correcciones: {} });
  igual('armarDia sin anterior usa ini del primer arqueo', mg(a2).ini, 990);
  const a3 = C.armarDia({ fecha: '2026-12-01', productos: prodsA, arqueos: [arq(1, '990', '1250.5')], finalesAnteriores: {}, correcciones: { 'm|ge1|GE1|A|fin': { valor: 1260 } } });
  igual('armarDia corrección de FINAL manda', mg(a3).fin, 1260);
  verdad('armarDia marca la celda corregida', mg(a3).corr.fin === true && mg(a3).corr.ini === false && a3.corregidas.includes('m|ge1|GE1|A|fin'));
  igual('armarDia guarda el automático', mg(a3).auto.fin, 1250.5);
  const a4 = C.armarDia({ fecha: '2026-12-01', productos: prodsA, arqueos: [arq(1, '990', '1100', { vales: 20, intl: 5 }, 10), arq(2, '1100', '1250.5', { vales: 10, consumo: 2 }, 5.5)], finalesAnteriores: {}, correcciones: {} });
  igual('armarDia suma prepago de dos turnos', a4.salidas.gasolina.anticipado, 30);
  igual('armarDia suma consumo', a4.salidas.gasolina.consumo, 2);
  igual('armarDia suma litros internacionales', a4.salidas.gasolina.intl, 5);
  igual('armarDia suma POS', a4.pos.gasolina, 15.5);
  igual('armarDia FINAL del turno 2', mg(a4).fin, 1250.5);
  const a5 = C.armarDia({ fecha: '2026-12-01', productos: prodsA, arqueos: [arq(1, '990', '1100', { vales: 20, intl: 5 }, 10)], finalesAnteriores: {}, correcciones: { 's|gasolina|intl': { valor: 7 }, 'pos|gasolina': { valor: 0 } } });
  igual('armarDia corrección de salida', a5.salidas.gasolina.intl, 7);
  igual('armarDia corrección de POS a cero', a5.pos.gasolina, 0);
  igual('armarDia automático de la salida corregida', a5.auto.salidas.gasolina.intl, 5);
  const a6 = C.armarDia({ fecha: '2026-12-02', productos: prodsA, arqueos: [], finalesAnteriores: { 'ge1|GE1|A': 1250.5 }, correcciones: {} });
  igual('armarDia día sin arqueos: INICIO del anterior', mg(a6).ini, 1250.5);
  verdad('armarDia día sin arqueos: FINAL vacío', mg(a6).fin === '');
  verdad('armarDia incluye diésel sin arqueos', a6.mangueras.some((m) => m.producto_id === 'diesel'));
  verdad('armarDia no incluye GLP', !a6.mangueras.some((m) => m.producto_id === 'glp') && !a6.salidas.glp);
  const d2 = C.armarDia({ fecha: '2026-12-02', productos: prodsA, arqueos: [arq(1, '1250.5', '1300')], finalesAnteriores: C.finalesDe(a3), correcciones: {} });
  igual('finalesDe encadena la corrección al día siguiente', mg(d2).ini, 1260);
  const a7 = C.armarDia({ fecha: '2026-12-01', productos: prodsA, arqueos: [arq(1, '990', '1250.5')], finalesAnteriores: {}, correcciones: { 'm|ge1|GE1|A|fin': { valor: '' } } });
  igual('armarDia corrección vacía = automático', mg(a7).fin, 1250.5);
  const a8 = C.armarDia({ fecha: '2026-12-01', productos: prodsA, arqueos: [arq(1, '990', '1250.5')], finalesAnteriores: {}, correcciones: { 'm|ge1|GE1|A|fin': { valor: '1.260,5' } } });
  igual('armarDia corrección con coma decimal y miles', mg(a8).fin, 1260.5);
  const a9 = C.armarDia({ fecha: '2026-12-01', productos: prodsA, arqueos: [{ ...arq(1, '990', '1250.5'), estado: 'borrador' }], finalesAnteriores: {}, correcciones: { 'b|gasolina|numero': { valor: '85230572' } } });
  verdad('armarDia ignora borradores', mg(a9).fin === '');
  verdad('armarDia boleta corregida', a9.boletas.gasolina.numero === '85230572');
}

// ===================== Arq. General central: calcularCierre con intl / POS / otros corregibles =====================
{
  const prodsK = [{ id: 'ge1', tipo: 'liquido', grupo_deposito: 'gasolina' }];
  const base = { productos: prodsK, mangueras: [{ producto_id: 'ge1', disp: 'GE1', lado: 'A', ini: '0', fin: '1000' }], precios: { gasolina: { nac: 6.96, intl: 8.68 } },
    arqueos: [{ producto_id: 'ge1', pos: 20, calculo: { intl: 30 } }] };
  const k1 = C.calcularCierre({ ...base, salidas: { gasolina: { intl: 100 } } });
  igual('calcularCierre intl corregido da el diferencial', k1.porGrupo.gasolina.diferencial, 172);
  igual('calcularCierre intl no resta del vendido', k1.porGrupo.gasolina.vendido, 1000);
  igual('calcularCierre intl no resta del monto', k1.porGrupo.gasolina.monto, 6960);
  const k2 = C.calcularCierre({ ...base, pos: { gasolina: 50 } });
  igual('calcularCierre POS corregido', k2.porGrupo.gasolina.pos, 50);
  const k3 = C.calcularCierre({ ...base, otros: { gasolina: -0.05 } });
  igual('calcularCierre otros ingresos corregido', k3.porGrupo.gasolina.otros, -0.05);
  const k4 = C.calcularCierre({ ...base, otros: { gasolina: null } });
  igual('calcularCierre otros ingresos automático = redondeo', k4.porGrupo.gasolina.otros, k4.porGrupo.gasolina.redondeo);
  const k5 = C.calcularCierre({ ...base, salidas: { gasolina: { post_pago: 10 } } });
  igual('calcularCierre post-pago resta del vendido', k5.porGrupo.gasolina.vendido, 990);
}

// ===================== Post-pago en el arqueo del operador (descuenta como los vales) =====================
{
  const dP = { mangueras: [{ disp: 'GE1', lado: 'A', ini: '1000', fin: '1250.5' }, { disp: 'GE1', lado: 'B', ini: '2000', fin: '2100' }], vales: '20', post_pago: '10', calibracion: '0', intl: '30', cortes: { 200: 10, 100: 3, 50: 1 }, pos: '1.90' };
  const rP = C.calcular(ge1, dP, pGE);
  igual('Post-pago descuenta del neto', rP.neto, 320.5);
  igual('Post-pago queda en el resultado', rP.postPago, 10);
  igual('Post-pago baja el total a cobrar', rP.esperado, 2282.3);
  const dX = { ...dP, vales: '300', post_pago: '60' };
  verdad('validar: vales + post-pago no superan el total', C.validar(ge1, dX, C.calcular(ge1, dX, pGE), pGE).some((e) => /post-pago/i.test(e)));
}

// ===================== armarDia: verificación ANH, empresas y pago anticipado facturado corregibles =====================
{
  const pg = { id: 'ge1', tipo: 'liquido', grupo_deposito: 'gasolina', dispensadores: [{ id: 'GE1', mangueras: ['A'] }] };
  const aV = C.armarDia({ fecha: '2026-12-01', productos: [pg], arqueos: [], finalesAnteriores: {}, correcciones: { 's|gasolina|verificacion': { valor: 3 }, 's|gasolina|empresas': { valor: 2 }, 'pa|gasolina': { valor: 150 } } });
  igual('armarDia verificación ANH corregida', aV.salidas.gasolina.verificacion, 3);
  igual('armarDia empresas de servicio corregida', aV.salidas.gasolina.empresas, 2);
  igual('armarDia pago anticipado facturado corregido', aV.pagos_anticipados.gasolina, 150);
  verdad('armarDia sin pago anticipado corregido no lo inventa', C.armarDia({ fecha: '2026-12-01', productos: [pg], arqueos: [], finalesAnteriores: {}, correcciones: {} }).pagos_anticipados.gasolina === undefined);
}

// ===================== P. Financiera sigue a Arq. General D. =====================
{
  const pd = { id: 'diesel', tipo: 'liquido', grupo_deposito: 'diesel', dispensadores: [{ id: 'D1', mangueras: ['A'] }] };
  const arqs = [{ producto_id: 'diesel', turno_orden: 1, estado: 'aprobado', datos: { mangueras: [{ disp: 'D1', lado: 'A', ini: '0', fin: '100' }] }, calculo: {} }];
  const base = (corr) => { const a = C.armarDia({ fecha: '2026-12-01', productos: [pd], arqueos: arqs, finalesAnteriores: {}, correcciones: corr });
    return C.calcularCierre({ productos: [pd], mangueras: a.mangueras, salidas: a.salidas, pos: a.pos, otros: a.otros, precios: { diesel: { nac: 17.95 } }, arqueos: arqs }).porGrupo.diesel.monto; };
  igual('P. Financiera L sube con la corrección del FINAL (+10 L × 17,95)', C.r2(base({ 'm|diesel|D1|A|fin': { valor: 110 } }) - base({})), 179.5);
}

// ===================== Depósitos desde P. Financiera (L) y VTA. PREC. INT. (monto a depositar) =====================
{
  const pd = { id: 'diesel', tipo: 'liquido', grupo_deposito: 'diesel', grupo_precio: 'diesel', dispensadores: [{ id: 'D1', mangueras: ['A'] }] };
  const pg = { id: 'ge1', tipo: 'liquido', grupo_deposito: 'gasolina', grupo_precio: 'ge', dispensadores: [{ id: 'GE1', mangueras: ['A'] }] };
  const pn = { id: 'gnv', tipo: 'liquido', grupo_deposito: 'gnv', grupo_precio: 'gnv', dispensadores: [{ id: 'G1', mangueras: ['A'] }] };
  const ctas = [{ clave: 'liq', nombre: 'Líquidos', tipo: 'nacional', productos: ['diesel', 'gasolina', 'gnv'] }, { clave: 'dif', nombre: 'Diferencial', tipo: 'diferencial', productos: ['diesel', 'gasolina', 'gnv'] }];
  const precioDe = () => ({ nac: 17.95 });
  const plan = { '2026-12-14': {
    diesel: { monto: 20380.43, pos: 3075.30, difIntl: 0, difRef: 0, total: 1135.4, vendido: 1135.4 },
    gasolina: { monto: 14526.91, pos: 1955.40, difIntl: 159.96, difRef: 0, total: 2087.2, vendido: 2087.2 },
    gnv: { monto: 0, pos: 0, difIntl: 0, difRef: 0, total: 0, vendido: 0 } } };
  const dp = C.depositoPlanilla(plan, [], [pd, pg, pn], ctas, precioDe, {});
  igual('depositoPlanilla usa P. Financiera L − POS', dp.porDia['2026-12-14'].diesel.aDepositar, 17305.13);
  igual('depositoPlanilla diferencial = VTA. PREC. INT. monto a depositar', dp.porDia['2026-12-14'].gasolina.diferencial, 159.96);
  verdad('depositoPlanilla omite GNV en cero', !dp.porDia['2026-12-14'].gnv);
  igual('depositoPlanilla total a depositar (nacional + diferencial)', dp.totalDepositar, C.r2(17305.13 + 12571.51 + 159.96));
  const dp2 = C.depositoPlanilla(plan, [], [pd, pg, pn], ctas, precioDe, { venta: { '2026-12-14|diesel': 20000 } });
  igual('depositoPlanilla despachado sigue editable', dp2.porDia['2026-12-14'].diesel.aDepositar, 16924.7);
  const s1 = C.saldoPorDepositar([{ fecha: '2026-12-14', grupo: 'diesel', monto: 90 }], [{ fecha: '2026-12-14', grupo: 'diesel', monto: 100 }]);
  verdad('saldoPorDepositar: falta cuando la planilla sube', s1.length === 1 && Math.abs(s1[0].falta - 10) < 0.001 && s1[0].depositado === 90);
  verdad('saldoPorDepositar: nada cuando se depositó de más', C.saldoPorDepositar([{ fecha: '2026-12-14', grupo: 'diesel', monto: 100 }], [{ fecha: '2026-12-14', grupo: 'diesel', monto: 90 }]).length === 0);
  verdad('saldoPorDepositar: suma depósitos complementarios', C.saldoPorDepositar([{ fecha: '2026-12-14', grupo: 'diesel', monto: 90 }, { fecha: '2026-12-14', grupo: 'diesel', monto: 10 }], [{ fecha: '2026-12-14', grupo: 'diesel', monto: 100 }]).length === 0);
}

// ===================== Revisión final: casos que fallaban =====================
{
  const pd = { id: 'diesel', tipo: 'liquido', grupo_deposito: 'diesel', grupo_precio: 'diesel', dispensadores: [{ id: 'D1', mangueras: ['A'] }] };
  const ctas = [{ clave: 'liq', nombre: 'Líquidos', tipo: 'nacional', productos: ['diesel'] }, { clave: 'dif', nombre: 'Dif', tipo: 'diferencial', productos: ['diesel'] }];
  let error = null, r = null;
  try { r = C.depositoPlanilla({ '2026-12-14': { diesel: { monto: 0, pos: 0, difIntl: 0, difRef: 0, total: 0, vendido: 0, arqueos: 0 } } }, [], [pd], ctas, () => ({ nac: 17.95 }), {}); } catch (e) { error = e; }
  verdad('depositoPlanilla no se cae con un día corregido sin movimiento', !error && r && r.totalDepositar === 0);
  verdad('numMano rechaza texto que no es número', Number.isNaN(C.numMano('12a')));
  igual('numMano acepta miles con puntos sin coma', C.numMano('1.260.345'), 1260345);
  igual('numMano acepta un punto decimal', C.numMano('513614.5'), 513614.5);
  igual('numMano acepta coma decimal con miles', C.numMano('1.234,5'), 1234.5);
  const sD = C.saldoPorDepositar([{ fecha: '2026-12-14', grupo: 'diesel', monto: 50 }], [{ fecha: '2026-12-14', grupo: 'diesel', monto: 60 }]);
  igual('saldoPorDepositar también sirve para el diferencial', sD[0].falta, 10);
  const comp = C.depositoPlanilla({ '2026-12-14': { diesel: { monto: 0, pos: 0, difIntl: 0, difRef: 10.03, total: 0, vendido: 0, arqueos: 1 } } }, [], [pd], ctas, () => ({ nac: 17.95 }), {});
  igual('depósito por la diferencia lleva el faltante del diferencial', comp.porDia['2026-12-14'].diesel.diferencial, 10.03);
}

// ===================== Cuadre IVA del mes (planilla "Venta de combustible", noviembre 2026) =====================
{
  const dias = [
    { fecha: '2026-11-01', facturado: { diesel: 25763.91, gasolina: 57762.19 }, porGrupo: { diesel: { ventaIva: 25763.91 }, gasolina: { ventaIva: 57171.8, difIntl: 590.39, diferencial: 590.39 } } },
    { fecha: '2026-11-30', facturado: { diesel: 45581.29, gasolina: 100 }, porGrupo: { diesel: { ventaIva: 45581.2944 }, gasolina: { ventaIva: 100 } } },
    { fecha: '2026-11-15', facturado: { gasolina: 1100 }, porGrupo: { gasolina: { ventaIva: 600, pagoAnt: 500 } } },
    { fecha: '2026-11-16', facturado: {}, porGrupo: { gasolina: { ventaIva: 300 } } },
  ];
  const q = C.cuadreIvaMes(dias);
  igual('Cuadre IVA: diferencia GE del 01/11 (IVA − financiero)', q.filas[0].g.gasolina.dif, 590.39);
  igual('Cuadre IVA: diferencia final GE del 01/11 (menos diferencial) da 0', q.filas[0].g.gasolina.final, 0);
  igual('Cuadre IVA: DO del 30/11 redondeado a 2 decimales da 0', q.filas[1].g.diesel.final, 0);
  igual('Cuadre IVA: día con pago anticipado queda sobrefacturado por ese monto', q.filas[2].g.gasolina.final, 500);
  verdad('Cuadre IVA: ese día igual cuadra (la diferencia es el pago anticipado)', q.filas[2].g.gasolina.cuadra && q.filas[0].g.gasolina.cuadra);
  verdad('Cuadre IVA: día con venta y sin libro importado se marca', q.filas[3].sinImportar && q.sinImportar === 1 && q.filas[3].g.gasolina.iva === null);
  igual('Cuadre IVA: resumen clientes pre pago facturado', q.resumen.prepago, 500);
  igual('Cuadre IVA: resumen total a facturar', q.resumen.totalFacturar, C.r2(25763.91 + 57171.8 + 45581.29 + 100 + 600 + 300 + 590.39));
  igual('Cuadre IVA: resumen diferencia (IVA real − pre pago − total a facturar)', q.resumen.diferencia, -300);
}

console.log(`\n${ok} pruebas correctas, ${fallos} con error.`);
process.exit(fallos ? 1 : 0);
