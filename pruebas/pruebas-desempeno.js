/* Pruebas del puntaje de desempeño. Ejecutar con:  node pruebas/pruebas-desempeno.js */
const S = require('../js/desempeno.js');
const D = S.desempeno;
let ok = 0, fallos = 0;
function igual(nombre, real, esperado) {
  if (typeof esperado === 'number' ? Math.abs(real - esperado) < 0.01 : real === esperado) { ok++; console.log('✓', nombre, '=', real); }
  else { fallos++; console.log('✗', nombre, ': se obtuvo', real, 'y se esperaba', esperado); }
}
function verdad(nombre, cond) { if (cond) { ok++; console.log('✓', nombre); } else { fallos++; console.log('✗', nombre); } }
const cfg = JSON.parse(JSON.stringify(D.DEFAULT_CONFIG));
cfg.variables.advertencias.activa = false; // las pruebas de abajo se escribieron antes de esta variable (ver «Advertencias» al final)
const v = (res, id) => res.variables.find((x) => x.id === id);

// --- puntosLineal
igual('lineal 2,5 entre 0 y 10', D.puntosLineal(2.5, 0, 10), 75);
igual('lineal en la meta buena', D.puntosLineal(0, 0, 10), 100);
igual('lineal peor que la meta mala', D.puntosLineal(15, 0, 10), 0);
igual('lineal días en la meta', D.puntosLineal(1, 1, 30), 100);
igual('lineal 15,5 días', D.puntosLineal(15.5, 1, 30), 50);
igual('lineal mejor que la meta buena', D.puntosLineal(0, 1, 30), 100);

// --- Arqueos de ejemplo: 40 revisados, esperado 1000 c/u, enviados a tiempo
function arqueo(i, extra) {
  return { id: 'a' + i, fecha: '2026-12-01', turno: 'Mañana', estado: 'aprobado', resultado: 'aprobado', esperado: 1000, diferencia: 0,
    enviado_en: '2026-12-01T18:10:00Z', devoluciones: 0, correcciones: 0, ...extra };
}
const base = Array.from({ length: 40 }, (_, i) => arqueo(i));
base[0] = arqueo(0, { estado: 'faltante_pendiente', resultado: 'faltante_pendiente', diferencia: -10 });
base[1] = arqueo(1, { estado: 'incluido_deposito', resultado: 'faltante_pendiente', diferencia: -30 });
base[2] = arqueo(2, { devoluciones: 1 });
base[3] = arqueo(3, { correcciones: 1 });
const borrador = arqueo(99, { estado: 'borrador', resultado: null, diferencia: -500 });
const entrada = { arqueos: [...base, borrador], faltantes: [], memorandums: [], novedades: [], config: cfg, desde: '2026-12-01', hasta: '2026-12-31', hoy: '2026-12-31' };
const r1 = D.calcular(entrada);
igual('faltantes_frec valor (%)', v(r1, 'faltantes_frec').valor, 5);
igual('faltantes_frec puntos', v(r1, 'faltantes_frec').puntos, 50);
igual('faltantes_monto valor (Bs por 10.000)', v(r1, 'faltantes_monto').valor, 10);
igual('faltantes_monto puntos', v(r1, 'faltantes_monto').puntos, 50);
igual('devoluciones valor (%)', v(r1, 'devoluciones').valor, 5);
igual('devoluciones puntos', v(r1, 'devoluciones').puntos, 50);
igual('el borrador no cuenta', r1.revisados, 40);

// --- Plazo de envío (hora de Bolivia, −04:00)
igual('límite turno Noche', D.limiteEnvio('2026-12-01', 'Noche', cfg).toISOString(), '2026-12-02T10:30:00.000Z');
igual('límite turno Mañana', D.limiteEnvio('2026-12-01', 'Mañana', cfg).toISOString(), '2026-12-01T18:30:00.000Z');
verdad('turno desconocido sin límite', D.limiteEnvio('2026-12-01', 'Madrugada', cfg) === null);
const noche = (i, env) => arqueo('n' + i, { turno: 'Noche', enviado_en: env });
const rP = D.calcular({ ...entrada, arqueos: [noche(1, '2026-12-02T10:20:00Z'), noche(2, '2026-12-02T10:40:00Z'), arqueo('m', { turno: 'Madrugada', enviado_en: '2026-12-09T00:00:00Z' })] });
igual('Noche 06:20 a tiempo y 06:40 fuera: 50 %', v(rP, 'fuera_plazo').valor, 50);
igual('fuera_plazo puntos con 50 %', v(rP, 'fuera_plazo').puntos, 0);
verdad('turno desconocido no entra al denominador', /de 2 arqueos/.test(v(rP, 'fuera_plazo').detalle));

// --- Días para pagar faltantes
const falt = (extra) => ({ id: 'f', fecha: '2026-12-01', monto: 100, pagado: 0, derivado: 0, pagos: [], derivaciones: [], estado: 'pendiente', origen: 'arqueo', ...extra });
const dias = (faltantes, hoy) => v(D.calcular({ ...entrada, faltantes, hoy: hoy || '2026-12-31' }), 'dias_pago');
igual('pagado en dos partes, último el 11/12', dias([falt({ pagado: 100, estado: 'regularizado', pagos: [{ fecha: '2026-12-05T15:00:00Z', monto: 40 }, { fecha: '2026-12-11T15:00:00Z', monto: 60 }] })]).valor, 10);
igual('derivado completo el 03/12', dias([falt({ derivado: 100, estado: 'derivado', derivaciones: [{ fecha: '2026-12-03T15:00:00Z', monto: 100 }] })]).valor, 2);
igual('recibido por derivación el 03/12 y sin pagar', dias([falt({ origen: 'derivacion', derivado_en: '2026-12-03T15:00:00Z' })], '2026-12-13').valor, 10);
igual('anulado no cuenta (sin faltantes = 100)', dias([falt({ estado: 'anulado' })]).puntos, 100);
igual('sin faltantes = 100', dias([]).puntos, 100);

// --- Asistencia: 1 atraso + 1 falta (= 3) en 2 meses trabajados
const dosMeses = [...base, arqueo('e', { fecha: '2027-01-05' })];
const rA = D.calcular({ ...entrada, arqueos: dosMeses, hasta: '2027-01-31', novedades: [{ fecha: '2026-12-10', tipo: 'atraso', minutos: 15 }, { fecha: '2027-01-03', tipo: 'falta' }] });
igual('meses trabajados', rA.mesesTrabajados, 2);
igual('asistencia valor', v(rA, 'asistencia').valor, 2);
igual('asistencia puntos', v(rA, 'asistencia').puntos, 33.33);

// --- Memorándums
const memo = (nivel, estado) => ({ fecha: '2026-12-10', nivel, estado });
const rM1 = D.calcular({ ...entrada, memorandums: [memo('leve', 'emitido'), memo('grave', 'borrador')] });
igual('leve emitido + grave en borrador = 1 punto', v(rM1, 'memorandums').valor, 1);
verdad('sin alerta si el grave está en borrador', rM1.alertaGrave === false);
const rM2 = D.calcular({ ...entrada, memorandums: [memo('leve', 'emitido'), memo('grave', 'emitido')] });
igual('leve + grave emitidos = 4 puntos de falta', v(rM2, 'memorandums').valor, 4);
igual('memorandums puntos', v(rM2, 'memorandums').puntos, 0);
verdad('alerta roja con grave emitido', rM2.alertaGrave === true);
verdad('memorándum fuera del período no cuenta', D.calcular({ ...entrada, memorandums: [{ ...memo('grave', 'emitido'), fecha: '2026-11-30' }] }).alertaGrave === false);

// --- Sin datos
const rV = D.calcular({ ...entrada, arqueos: [borrador] });
verdad('sin arqueos revisados = sin datos', rV.sinDatos === true && rV.puntaje === null);

// --- Puntaje final y variables desactivadas
igual('combinar grupos 80/50/100 con 40/20/40', D.combinar({ precision: 80, puntualidad: 50, cumplimiento: 100 }, cfg.grupos), 82);
const cfg2 = JSON.parse(JSON.stringify(cfg)); cfg2.variables.devoluciones.activa = false;
const r2 = D.calcular({ ...entrada, config: cfg2 });
igual('precisión sin devoluciones = promedio de 50 y 50', r2.grupos.precision, 50);
verdad('variable desactivada no aparece', !v(r2, 'devoluciones'));
igual('puntaje de r1 (precisión 50, puntualidad 100, cumplimiento 100)', r1.puntaje, 80);

// --- Corrección del supervisor en la revisión (2026-12-16) cuenta como arqueo corregido
const conSup = base.map((x, i) => (i === 5 ? { ...x, correcciones_revision: 1 } : x));
igual('corrección del supervisor suma un arqueo corregido', v(D.calcular({ ...entrada, arqueos: [...conSup, borrador] }), 'devoluciones').valor, 7.5);

// --- Advertencias (2026-12-16): cuentan las emitidas del período; 0 = 100 puntos, 5 = 0 puntos
const cfgA = JSON.parse(JSON.stringify(D.DEFAULT_CONFIG));
const adv = (estado, fecha) => ({ estado, fecha: fecha || '2026-12-05' });
const rAd = D.calcular({ ...entrada, config: cfgA, advertencias: [adv('emitida'), adv('emitida'), adv('anulada'), adv('emitida', '2026-11-30')] });
igual('advertencias: solo las emitidas del período', v(rAd, 'advertencias').valor, 2);
igual('advertencias: 2 de 5 = 60 puntos', v(rAd, 'advertencias').puntos, 60);
verdad('advertencias en el grupo precisión', v(rAd, 'advertencias').grupo === 'precision');
igual('sin advertencias = 100 puntos', v(D.calcular({ ...entrada, config: cfgA }), 'advertencias').puntos, 100);
verdad('config guardada sin la variable no la calcula', !D.calcular({ ...entrada, config: { ...cfgA, variables: { ...cfgA.variables, advertencias: undefined } }, advertencias: [adv('emitida')] }).variables.some((x) => x.id === 'advertencias'));

// --- Ranking, período y plantilla
const rk = D.ranking([{ operador: 'A', resultado: { sinDatos: true, puntaje: null } }, { operador: 'B', resultado: { puntaje: 70 } }, { operador: 'C', resultado: { puntaje: 90 } }]);
igual('ranking primero el mejor', rk[0].operador, 'C');
igual('ranking sin datos al final', rk[2].operador, 'A');
const per = D.periodoContrato({ fecha_fin: '2027-12-31' }, { fecha_inicio: '2027-03-01' }, '2027-06-15');
verdad('período del contrato hasta hoy', per.desde === '2027-03-01' && per.hasta === '2027-06-15');
const per2 = D.periodoContrato({ fecha_fin: '2027-12-31' }, { fecha_inicio: '2027-03-01' }, '2028-01-10');
igual('período cerrado termina en la fecha de fin', per2.hasta, '2027-12-31');
igual('plantilla', D.llenarPlantilla('Sr(a). {nombre} — {x}', { nombre: 'Ana' }), 'Sr(a). Ana — {x}');
const meses = D.porMes({ ...entrada, arqueos: dosMeses, hasta: '2027-01-31' }, '2026-12-01', '2027-01-31');
verdad('porMes da diciembre y enero', meses.length === 2 && meses[0].mes === '2026-12' && meses[1].mes === '2027-01');

console.log(`\n${ok} pruebas correctas, ${fallos} con error.`);
process.exit(fallos ? 1 : 0);
