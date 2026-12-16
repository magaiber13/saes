/* SAES · Desempeño de operadores: cálculo del puntaje (sin pantallas).
   Diseño: docs/superpowers/specs/2026-12-14-desempeno-operadores-design.md
   Todas las fechas se interpretan en hora de Bolivia (UTC−04:00, sin horario de verano). */
(function (root) {
  const S = (root.SAES = root.SAES || {});
  const OFFSET = '-04:00';
  const r2 = (x) => Math.round((Number(x) || 0) * 100) / 100;
  const n = (x) => Number(x) || 0;

  const DEFAULT_CONFIG = {
    turnos: [
      { nombre: 'Mañana', inicio: '06:00', fin: '14:00' },
      { nombre: 'Tarde', inicio: '14:00', fin: '22:00' },
      { nombre: 'Noche', inicio: '22:00', fin: '06:00' },
    ],
    plazo_min: 30,
    grupos: { precision: 40, puntualidad: 20, cumplimiento: 40 },
    variables: {
      faltantes_frec: { grupo: 'precision', peso: 1, bueno: 0, malo: 10, activa: true },
      faltantes_monto: { grupo: 'precision', peso: 1, bueno: 0, malo: 20, activa: true },
      devoluciones: { grupo: 'precision', peso: 1, bueno: 0, malo: 10, activa: true },
      advertencias: { grupo: 'precision', peso: 1, bueno: 0, malo: 5, activa: true },
      fuera_plazo: { grupo: 'puntualidad', peso: 1, bueno: 0, malo: 30, activa: true },
      asistencia: { grupo: 'puntualidad', peso: 1, bueno: 0, malo: 3, activa: true },
      dias_pago: { grupo: 'cumplimiento', peso: 1, bueno: 1, malo: 30, activa: true },
      memorandums: { grupo: 'cumplimiento', peso: 1, bueno: 0, malo: 3, activa: true },
    },
    falta_equivale: 3,
    puntos_nivel: { leve: 1, grave: 3 },
    plantilla_memorandum: 'MEMORÁNDUM {codigo}\n\nFecha: {fecha}\nA: {nombre} — {cargo}\nDe: Administración de la Estación de Servicio\n\nPor medio del presente se le comunica que incurrió en la siguiente falta establecida en la cláusula de faltas y sanciones de su contrato:\n\n{falta} (falta {nivel}).\n\nSanción: {sancion}\n\nSe le recomienda cumplir estrictamente sus obligaciones contractuales. La reincidencia será considerada en su evaluación de desempeño.\n\n\n_________________________\nAdministrador',
  };

  // Textos para las pantallas
  const GRUPOS = { precision: 'Precisión', puntualidad: 'Puntualidad', cumplimiento: 'Cumplimiento' };
  const VARIABLES = {
    faltantes_frec: { t: 'Arqueos con faltante', u: '% de los arqueos' },
    faltantes_monto: { t: 'Monto faltante', u: 'Bs por cada Bs 10.000' },
    devoluciones: { t: 'Arqueos devueltos o corregidos', u: '% de los arqueos' },
    advertencias: { t: 'Advertencias por errores', u: 'advertencias' },
    fuera_plazo: { t: 'Arqueos enviados fuera de plazo', u: '% de los arqueos' },
    asistencia: { t: 'Atrasos y faltas al turno', u: 'por mes trabajado' },
    dias_pago: { t: 'Días para pagar faltantes', u: 'días en promedio' },
    memorandums: { t: 'Memorándums', u: 'puntos de falta' },
  };
  const REVISADOS = ['aprobado', 'faltante_pendiente', 'incluido_deposito'];

  /* 100 en la meta «bueno» o mejor, 0 en la meta «malo» o peor, lineal en medio */
  function puntosLineal(valor, bueno, malo) {
    bueno = n(bueno); malo = n(malo); valor = n(valor);
    if (bueno === malo) return valor <= bueno ? 100 : 0;
    const p = (100 * (malo - valor)) / (malo - bueno);
    return r2(Math.max(0, Math.min(100, p)));
  }

  // Fecha local (YYYY-MM-DD) de un instante ISO, en hora de Bolivia
  const fechaLocal = (iso) => new Date(new Date(iso).getTime() - 4 * 3600000).toISOString().slice(0, 10);
  const sumarDias = (f, d) => new Date(Date.parse(f + 'T00:00:00Z') + d * 86400000).toISOString().slice(0, 10);
  const diasEntre = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
  const enRango = (f, desde, hasta) => !!f && f >= desde && f <= hasta;

  /* Fin del turno + minutos de plazo. Si el fin es menor o igual al inicio, el turno termina al día siguiente. */
  function limiteEnvio(fecha, turno, config) {
    const t = ((config || DEFAULT_CONFIG).turnos || []).find((x) => x.nombre === turno);
    if (!t || !fecha) return null;
    const dia = t.fin <= t.inicio ? sumarDias(fecha, 1) : fecha;
    return new Date(Date.parse(`${dia}T${t.fin}:00${OFFSET}`) + n((config || DEFAULT_CONFIG).plazo_min) * 60000);
  }

  /* Fecha (local) en que el faltante quedó cubierto: pagos y derivaciones en orden hasta llegar al monto */
  function fechaCubierto(f) {
    const ev = [...(f.pagos || []), ...(f.derivaciones || [])].filter((e) => e && e.fecha).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
    let acum = 0;
    for (const e of ev) { acum += n(e.monto); if (acum >= n(f.monto) - 0.005) return fechaLocal(e.fecha); }
    return null;
  }

  /* Calcula el desempeño de UN operador con sus datos ya filtrados */
  function calcular({ arqueos = [], faltantes = [], memorandums = [], advertencias = [], novedades = [], config, desde, hasta, hoy }) {
    const cfg = config || DEFAULT_CONFIG;
    const hoyF = hoy || new Date().toISOString().slice(0, 10);
    const revisados = arqueos.filter((a) => REVISADOS.includes(a.estado) && enRango(a.fecha, desde, hasta));
    const N = revisados.length;
    const variables = [];
    const meses = new Set(revisados.map((a) => a.fecha.slice(0, 7)));
    const res = { sinDatos: N === 0, puntaje: null, grupos: {}, variables, alertaGrave: false, revisados: N, mesesTrabajados: meses.size };

    const conFaltante = revisados.filter((a) => a.resultado === 'faltante_pendiente');
    const montoFalt = conFaltante.reduce((s, a) => s + Math.max(0, -n(a.diferencia)), 0);
    const esperado = revisados.reduce((s, a) => s + n(a.esperado), 0);
    // Devuelto al operador, corregido por el supervisor en la revisión (error del operador) o corregido por el administrador
    const devueltos = revisados.filter((a) => n(a.devoluciones) > 0 || n(a.correcciones) > 0 || n(a.correcciones_revision) > 0).length;
    const conPlazo = revisados.map((a) => ({ a, lim: limiteEnvio(a.fecha, a.turno, cfg) })).filter((x) => x.lim && x.a.enviado_en);
    const tarde = conPlazo.filter((x) => new Date(x.a.enviado_en) > x.lim).length;
    const nov = novedades.filter((x) => enRango(x.fecha, desde, hasta));
    const atrasos = nov.filter((x) => x.tipo === 'atraso').length, faltas = nov.filter((x) => x.tipo === 'falta').length;
    const memos = memorandums.filter((m) => m.estado === 'emitido' && enRango(m.fecha, desde, hasta));
    res.alertaGrave = memos.some((m) => m.nivel === 'grave');
    const advs = advertencias.filter((x) => x.estado === 'emitida' && enRango(x.fecha, desde, hasta));
    const ptsMemo = memos.reduce((s, m) => s + n((cfg.puntos_nivel || {})[m.nivel]), 0);
    const diasPago = faltantes
      .filter((f) => f.estado !== 'anulado')
      .map((f) => ({ f, ini: f.origen === 'derivacion' && f.derivado_en ? fechaLocal(f.derivado_en) : f.fecha }))
      .filter((x) => enRango(x.ini, desde, hasta))
      .map((x) => Math.max(0, diasEntre(x.ini, fechaCubierto(x.f) || hoyF)));

    const pct = (a, b) => (b ? (100 * a) / b : 0);
    const valores = {
      faltantes_frec: [pct(conFaltante.length, N), `${conFaltante.length} de ${N} arqueos con faltante`],
      faltantes_monto: [esperado ? (montoFalt / esperado) * 10000 : 0, `Bs ${r2(montoFalt).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} de faltante`],
      devoluciones: [pct(devueltos, N), `${devueltos} de ${N} arqueos devueltos o corregidos`],
      advertencias: [advs.length, `${advs.length} advertencia(s) emitida(s)`],
      fuera_plazo: [pct(tarde, conPlazo.length), `${tarde} de ${conPlazo.length} arqueos fuera de plazo`],
      asistencia: [meses.size ? (atrasos + faltas * n(cfg.falta_equivale)) / meses.size : 0, `${atrasos} atraso(s) y ${faltas} falta(s) en ${meses.size} mes(es)`],
      dias_pago: diasPago.length ? [diasPago.reduce((s, d) => s + d, 0) / diasPago.length, `${diasPago.length} faltante(s)`] : [null, 'Sin faltantes'],
      memorandums: [ptsMemo, `${memos.length} memorándum(s) emitido(s)`],
    };

    const sumas = {};
    for (const [id, vc] of Object.entries(cfg.variables || {})) {
      if (!vc || !vc.activa || !valores[id]) continue;
      const [valor, detalle] = valores[id];
      const puntos = valor === null ? 100 : puntosLineal(valor, vc.bueno, vc.malo);
      variables.push({ id, grupo: vc.grupo, valor: valor === null ? null : r2(valor), puntos, detalle });
      const g = (sumas[vc.grupo] = sumas[vc.grupo] || { p: 0, w: 0 });
      g.p += puntos * n(vc.peso); g.w += n(vc.peso);
    }
    for (const [g, s] of Object.entries(sumas)) if (s.w > 0) res.grupos[g] = r2(s.p / s.w);
    if (!res.sinDatos) res.puntaje = combinar(res.grupos, cfg.grupos);
    return res;
  }

  /* Puntaje final: promedio de los grupos ponderado por su peso (solo grupos con variables activas) */
  function combinar(grupos, pesos) {
    let p = 0, w = 0;
    for (const [g, val] of Object.entries(grupos || {})) { const k = n((pesos || {})[g]); p += val * k; w += k; }
    return w ? r2(p / w) : null;
  }

  /* Un resultado por mes del período */
  function porMes(entrada, desde, hasta) {
    const out = [];
    let m = desde.slice(0, 7);
    while (m <= hasta.slice(0, 7)) {
      const ini = m + '-01' > desde ? m + '-01' : desde;
      const [y, mm] = m.split('-').map(Number);
      const finMes = new Date(Date.UTC(y, mm, 0)).toISOString().slice(0, 10);
      out.push({ mes: m, resultado: calcular({ ...entrada, desde: ini, hasta: finMes < hasta ? finMes : hasta }) });
      m = new Date(Date.UTC(y, mm, 1)).toISOString().slice(0, 7);
    }
    return out;
  }

  /* De mejor a peor; los «sin datos» al final */
  function ranking(filas) {
    return [...filas].sort((a, b) => {
      const pa = a.resultado.sinDatos ? -1 : n(a.resultado.puntaje), pb = b.resultado.sinDatos ? -1 : n(b.resultado.puntaje);
      return pb - pa;
    });
  }

  function periodoContrato(contrato, asignacion, hoy) {
    const h = hoy || new Date().toISOString().slice(0, 10);
    return { desde: asignacion.fecha_inicio, hasta: contrato.fecha_fin < h ? contrato.fecha_fin : h };
  }

  function llenarPlantilla(plantilla, datos) {
    return String(plantilla || '').replace(/\{(\w+)\}/g, (m, k) => (datos && datos[k] != null ? String(datos[k]) : m));
  }

  S.desempeno = { DEFAULT_CONFIG, GRUPOS, VARIABLES, puntosLineal, limiteEnvio, calcular, combinar, porMes, ranking, periodoContrato, llenarPlantilla, fechaLocal };
  if (typeof module !== 'undefined') module.exports = S;
})(typeof window !== 'undefined' ? window : globalThis);
