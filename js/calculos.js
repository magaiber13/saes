/* SAES · cálculos del arqueo.
   Lógica tomada de los prototipos MSC_Arqueo_Operador_V13 y MSC_REV_Arqueo_SUPERVISOR_V9,
   que se usan en la estación desde hace tres meses. No depende del navegador:
   también se puede ejecutar con Node.js para las pruebas (pruebas/pruebas-calculos.js). */
(function (raiz) {
  const S = (raiz.SAES = raiz.SAES || {});

  S.DENOMS = [200, 100, 50, 20, 10, 5, 2, 1, 0.5, 0.2, 0.1];

  /* Tolerancia de diferencia de caja (Bs). Una diferencia de hasta este monto, faltante o
     sobrante, se considera "cuadrado (diferencia menor)": no genera faltante a cargo del
     operador ni exige justificación, pero queda visible. Máximo Bs 0,10. */
  const TOL_MAX = 0.10;
  let TOL = TOL_MAX;
  function setTolerancia(v) {
    const x = Number(v);
    TOL = v === null || v === undefined || v === '' || !Number.isFinite(x) ? TOL_MAX : Math.min(TOL_MAX, Math.max(0, Math.round(x * 100) / 100));
    return TOL;
  }
  const tolerancia = () => TOL;
  /* cuadrado | tolerancia | sobrante | faltante */
  function clasificar(dif) {
    const v = Number(dif) || 0, a = Math.abs(v);
    if (a < 0.005) return 'cuadrado';
    if (a <= TOL + 0.005) return 'tolerancia';
    return v > 0 ? 'sobrante' : 'faltante';
  }
  const TEXTO_RES = { cuadrado: 'Cuadrado', tolerancia: 'Cuadrado (diferencia menor)', sobrante: 'Sobrante', faltante: 'Faltante' };
  const textoResultado = (res) => TEXTO_RES[res] || res;
  S.ordenTurno = (t) => ({ 'mañana': 0, tarde: 1, noche: 2 })[String(t || '').toLowerCase()] ?? 9;
  S.ESTADOS = {
    borrador: { t: 'Borrador', c: 'gris' },
    enviado: { t: 'Enviado', c: 'azul' },
    en_revision: { t: 'En revisión', c: 'amarillo' },
    aprobado: { t: 'Aprobado', c: 'verde' },
    faltante_pendiente: { t: 'Con faltante pendiente', c: 'rojo' },
    incluido_deposito: { t: 'Incluido en depósito', c: 'morado' },
    pendiente: { t: 'Pendiente', c: 'rojo' },
    regularizado: { t: 'Regularizado', c: 'verde' },
    emitida: { t: 'Emitida', c: 'verde' },
    vigente: { t: 'Vigente', c: 'verde' },
    anulado: { t: 'Anulado', c: 'gris' },
  };
  S.ROLES = { operador: 'Operador', supervisor: 'Supervisor', administrador: 'Administrador' };
  S.GRUPOS_DEPOSITO = { gasolina: 'Gasolina', diesel: 'Diésel', glp: 'GLP', gnv: 'GNV' };

  const vacio = (v) => v === null || v === undefined || String(v).trim() === '';
  const n = (v) => { if (vacio(v)) return 0; const x = Number(String(v).replace(',', '.')); return Number.isFinite(x) ? x : 0; };
  const r2 = (v) => Math.round((Number(v) + Number.EPSILON) * 100) / 100;
  const r3 = (v) => Math.round((Number(v) + Number.EPSILON) * 1000) / 1000;
  const dosDecimales = (v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-7;

  function totalEfectivo(cortes) {
    return r2(S.DENOMS.reduce((s, d) => s + Math.max(0, Math.trunc(n(cortes && cortes[d]))) * d, 0));
  }
  function sumaPos(lista) {
    return (lista || []).reduce((s, v) => s + Math.round(n(v) * 100), 0) / 100;
  }

  /* prod: fila de productos · d: datos del formulario · precio: {nac, intl, ref} */
  function calcular(prod, d, precio) {
    d = d || {}; precio = precio || {};
    const r = {
      tipo: prod.tipo, esperado: 0, montoExacto: 0, ajusteRedondeo: 0,
      totalUnidades: 0, neto: 0, vales: 0, consumo: 0, calibracion: 0, intl: 0,
      montoNac: 0, montoDif: 0, refLitros: 0, refPrecio: 0, refAjuste: 0, diferencial: 0,
      mangueras: [], manguerasInvalidas: false, manguerasIncompletas: false, glp: null,
    };

    if (prod.tipo === 'glp') {
      const g = d.glp || {};
      const stock = vacio(g.stock) ? null : n(g.stock);
      const iniL = n(g.iniLlenas), iniV = n(g.iniVacias), recep = n(g.recep), finL = n(g.finLlenas), finV = n(g.finVacias);
      const enteros = [stock, iniL, iniV, recep, finL, finV].every((v) => v !== null && Number.isInteger(v) && v >= 0);
      const totalIni = iniL + iniV, totalFin = finL + finV;
      const vendCalc = iniL + recep - finL;
      const negativas = vendCalc < 0;
      const vendidas = Math.max(0, vendCalc);
      const factIni = vacio(g.factIni) ? null : Math.trunc(n(g.factIni));
      r.glp = {
        stock, totalIni, totalFin, vendidas, negativas, enteros,
        inventarioValido: enteros && stock > 0 && totalIni === stock && totalFin === stock && !negativas,
        difIni: stock ? totalIni - stock : null,
        difFin: stock ? totalFin - stock : null,
        factIni,
        factUltima: factIni !== null && vendidas > 0 ? factIni + vendidas - 1 : null,
        factSiguiente: factIni !== null ? factIni + vendidas : null,
      };
      r.totalUnidades = r.neto = vendidas;
      r.montoNac = r2(vendidas * n(precio.nac));
      r.montoExacto = r.montoNac;
      r.esperado = r.montoNac; // GLP: precio por garrafa, sin redondeo
    } else {
      let total = 0;
      (d.mangueras || []).forEach((m) => {
        const completa = !vacio(m.ini) && !vacio(m.fin);
        const ini = n(m.ini), fin = n(m.fin);
        const invalida = completa && fin < ini;
        if (invalida) r.manguerasInvalidas = true;
        if (!completa) r.manguerasIncompletas = true;
        const u = completa ? Math.max(0, r3(fin - ini)) : 0;
        r.mangueras.push({ disp: m.disp, lado: m.lado, litros: u, invalida, completa });
        total += u;
      });
      r.totalUnidades = r3(total);
      r.vales = Math.max(0, n(d.vales));
      r.consumo = Math.max(0, n(d.consumo)); // consumo propio de la estación (no se cobra)
      r.calibracion = prod.calibracion ? Math.max(0, n(d.calibracion)) : 0;
      r.intl = Math.max(0, n(d.intl));
      r.neto = r3(Math.max(r.totalUnidades - r.vales - r.consumo - r.calibracion, 0));
      const montoNac = r.neto * n(precio.nac);
      const montoDif = r.intl * (n(precio.intl || precio.nac) - n(precio.nac));
      let refAjuste = 0;
      if (prod.referencial) {
        r.refLitros = Math.max(0, n(d.refLitros));
        r.refPrecio = n(precio.ref || precio.nac);
        refAjuste = r.refLitros * (r.refPrecio - n(precio.nac));
      }
      const exacto = montoNac + montoDif + refAjuste;
      // Regla de la estación: el total a cobrar se redondea hacia arriba a 0,10 Bs
      r.esperado = r2(Math.max(0, Math.ceil(Number(exacto.toFixed(8)) * 10 - 1e-9) / 10));
      r.montoExacto = r2(exacto);
      r.ajusteRedondeo = r2(r.esperado - exacto);
      r.montoNac = r2(montoNac);
      r.montoDif = r2(montoDif);
      r.refAjuste = r2(refAjuste);
    }

    r.diferencial = r2(r.montoDif + r.refAjuste);
    r.ventaNacional = r2(r.esperado - r.diferencial); // lo que va a la cuenta de precio nacional (antes de POS)
    r.efectivo = totalEfectivo(d.cortes);
    r.posDetalleTotal = sumaPos(d.posDetalle);
    r.pos = r2(Math.max(0, n(d.pos)));
    r.recibido = r2(r.efectivo + r.pos);
    r.diferencia = r2(r.recibido - r.esperado);
    r.resultado = clasificar(r.diferencia);
    return r;
  }

  /* Devuelve la lista de errores que impiden enviar el arqueo */
  function validar(prod, d, r, precio) {
    const e = [];
    d = d || {};
    if (!precio || !(n(precio.nac) > 0)) e.push('El precio nacional del producto no es válido.');
    if (prod.tipo === 'glp') {
      const g = r.glp;
      if (g.stock === null || !(g.stock > 0)) e.push('Ingresa el stock total de garrafas.');
      else if (!g.enteros) e.push('Todos los valores de garrafas deben ser números enteros iguales o mayores que cero.');
      else if (g.negativas) e.push('Las garrafas llenas finales no pueden superar las llenas iniciales más las recepcionadas.');
      else if (!g.inventarioValido) e.push('La suma de llenas y vacías debe coincidir con el stock total al inicio y al final del turno.');
    } else {
      if (!(d.mangueras || []).length || r.manguerasIncompletas) e.push('Completa las lecturas inicial y final de todas las mangueras.');
      if (r.manguerasInvalidas) e.push('Ninguna lectura final puede ser menor que su lectura inicial.');
      if (r.vales + r.consumo + r.calibracion > r.totalUnidades + 0.0005) e.push('Los vales, el consumo propio y la calibración juntos no pueden superar el volumen total despachado.');
      if (prod.referencial) {
        if (r.intl + r.refLitros > r.neto + 0.0005) e.push('Los litros a precio internacional y referencial no pueden superar el volumen neto.');
      } else if (r.intl > r.neto + 0.0005) e.push('Los litros a precio internacional no pueden superar el volumen neto vendido.');
    }
    const det = d.posDetalle || [];
    if (det.some((v) => !(n(v) > 0) || !dosDecimales(n(v)))) e.push('Los cobros POS deben ser mayores que cero y con hasta dos decimales.');
    if (det.length && Math.abs(sumaPos(det) - r.pos) > 0.005) e.push('El total POS no coincide con la suma de cobros.');
    if (r.resultado === 'faltante' && !String(d.justificacion || '').trim()) e.push('Hay un faltante: escribe la observación o motivo antes de enviar.');
    return e;
  }

  /* Compara lecturas iniciales con el cierre anterior y devuelve advertencias */
  function compararConCierre(prod, d) {
    const c = d && d.cierreAnterior;
    if (!c) return [];
    const avisos = c.advertencia ? [c.advertencia] : [];
    if (prod.tipo === 'glp') {
      const g = d.glp || {}, cg = c.glp || {};
      if (cg.finLlenas != null && n(g.iniLlenas) !== n(cg.finLlenas)) avisos.push(`Llenas iniciales (${n(g.iniLlenas)}) distintas al cierre anterior (${cg.finLlenas}).`);
      if (cg.finVacias != null && n(g.iniVacias) !== n(cg.finVacias)) avisos.push(`Vacías iniciales (${n(g.iniVacias)}) distintas al cierre anterior (${cg.finVacias}).`);
    } else {
      (d.mangueras || []).forEach((m) => {
        const p = (c.mangueras || []).find((x) => x.disp === m.disp && x.lado === m.lado);
        if (p && !vacio(p.fin) && Math.abs(n(m.ini) - n(p.fin)) > 0.0005) avisos.push(`Manguera ${m.disp}-${m.lado}: inicial ${n(m.ini)} distinta al cierre anterior ${n(p.fin)}.`);
      });
    }
    return avisos;
  }

  /* Consolidación para depósito bancario (lógica del Supervisor V9) */
  /* ajustes (opcional, como en el Supervisor V9):
     { venta: {'AAAA-MM-DD|grupo': monto}, diferencial: {'AAAA-MM-DD|grupo': monto}, cortes: {denom: cantidad} } */
  function consolidar(arqueos, productos, cuentas, ajustes) {
    ajustes = ajustes || {};
    const ajV = ajustes.venta || {}, ajD = ajustes.diferencial || {}, ajC = ajustes.cortes || null;
    const prodPorId = Object.fromEntries(productos.map((p) => [p.id, p]));
    const vacioGrupo = () => ({ arqueos: 0, volumen: 0, ventaNacional: 0, diferencial: 0, esperado: 0, pos: 0, efectivo: 0, diferencia: 0 });
    const porGrupo = {}, porDia = {}, denoms = {}, faltantes = {}, sobrantes = {}, menores = [];
    S.DENOMS.forEach((d) => (denoms[d] = 0));
    arqueos.forEach((a) => {
      const p = prodPorId[a.producto_id] || {};
      const g = p.grupo_deposito || a.producto_id;
      const c = a.calculo || {};
      [porGrupo[g] = porGrupo[g] || vacioGrupo(), ((porDia[a.fecha] = porDia[a.fecha] || {})[g] = porDia[a.fecha][g] || vacioGrupo())].forEach((t) => {
        t.arqueos++;
        t.volumen = r3(t.volumen + n(a.volumen));
        t.ventaNacional = r2(t.ventaNacional + n(c.ventaNacional ?? n(a.esperado) - n(a.diferencial)));
        t.diferencial = r2(t.diferencial + n(a.diferencial));
        t.esperado = r2(t.esperado + n(a.esperado));
        t.pos = r2(t.pos + n(a.pos));
        t.efectivo = r2(t.efectivo + n(a.efectivo));
        t.diferencia = r2(t.diferencia + n(a.diferencia));
      });
      const cortes = (a.datos && a.datos.cortes) || {};
      S.DENOMS.forEach((d) => (denoms[d] += Math.max(0, Math.trunc(n(cortes[d])))));
      const cl = clasificar(a.diferencia);
      if (cl === 'tolerancia') menores.push({ operador: a.operador_nombre, fecha: a.fecha, turno: a.turno, producto: p.nombre || a.producto_id, monto: r2(n(a.diferencia)) });
      if (cl === 'faltante') {
        const f = (faltantes[a.operador_nombre] = faltantes[a.operador_nombre] || { operador: a.operador_nombre, monto: 0, detalle: [] });
        f.monto = r2(f.monto - n(a.diferencia));
        f.detalle.push({ fecha: a.fecha, turno: a.turno, producto: p.nombre || a.producto_id, monto: r2(-n(a.diferencia)) });
      } else if (n(a.diferencia) > 0.005) {
        sobrantes[a.operador_nombre] = r2((sobrantes[a.operador_nombre] || 0) + n(a.diferencia));
      }
    });

    // POS de GLP se descuenta junto con gasolina (como en el Supervisor V9)
    const posParaDeposito = (dia, g) => {
      const t = porDia[dia] || {};
      if (g === 'gasolina') return r2(n(t.gasolina && t.gasolina.pos) + n(t.glp && t.glp.pos));
      if (g === 'glp') return 0;
      return n(t[g] && t[g].pos);
    };
    const dias = Object.keys(porDia).sort();
    const cuentasOut = (cuentas || []).map((cta) => {
      const filas = [];
      dias.forEach((dia) => {
        (cta.productos || []).forEach((g) => {
          const t = porDia[dia][g];
          if (!t) return;
          const k = dia + '|' + g;
          const venta = ajV[k] != null && ajV[k] !== '' ? n(ajV[k]) : t.ventaNacional;
          const dif = ajD[k] != null && ajD[k] !== '' ? n(ajD[k]) : t.diferencial;
          const monto = cta.tipo === 'diferencial' ? dif : Math.max(0, r2(venta - posParaDeposito(dia, g)));
          if (cta.tipo === 'diferencial' && Math.abs(monto) < 0.005) return;
          filas.push({ fecha: dia, grupo: g, monto: r2(monto), ajustado: cta.tipo === 'diferencial' ? dif !== t.diferencial : venta !== t.ventaNacional });
        });
      });
      return { clave: cta.clave, nombre: cta.nombre, numero: cta.numero, tipo: cta.tipo, filas, total: r2(filas.reduce((s, f) => s + f.monto, 0)) };
    }).filter((c) => c.filas.length);

    const denomsCalc = { ...denoms };
    if (ajC) S.DENOMS.forEach((d) => { if (ajC[d] != null && ajC[d] !== '') denoms[d] = Math.max(0, Math.trunc(n(ajC[d]))); });
    const totalDenoms = r2(S.DENOMS.reduce((s, d) => s + denoms[d] * d, 0));
    const total = (k) => r2(Object.values(porGrupo).reduce((s, t) => s + t[k], 0));
    const totalDepositar = r2(cuentasOut.reduce((s, c) => s + c.total, 0));
    const efectivo = total('efectivo');
    return {
      arqueos: arqueos.length,
      porGrupo, porDia, dias,
      denominaciones: S.DENOMS.map((d) => ({ denom: d, cantidad: denoms[d], calculada: denomsCalc[d], importe: r2(denoms[d] * d) })),
      totalDenominaciones: totalDenoms,
      faltantes: Object.values(faltantes).sort((a, b) => b.monto - a.monto),
      totalFaltantes: r2(Object.values(faltantes).reduce((s, f) => s + f.monto, 0)),
      sobrantes: Object.entries(sobrantes).map(([operador, monto]) => ({ operador, monto })),
      totalSobrantes: r2(Object.values(sobrantes).reduce((s, v) => s + v, 0)),
      menores,
      // Faltantes menores (dentro de la tolerancia): no se cobran al operador, la estación los asume
      totalMenoresFaltante: r2(-menores.filter((m) => m.monto < 0).reduce((s, m) => s + m.monto, 0)),
      tolerancia: TOL,
      cuentas: cuentasOut,
      totales: { volumen: total('volumen'), ventaNacional: total('ventaNacional'), diferencial: total('diferencial'), esperado: total('esperado'), pos: total('pos'), efectivo, diferencia: total('diferencia') },
      totalDepositar,
      diferenciaDeposito: r2(totalDenoms - totalDepositar),
      totalDenominacionesCalculado: r2(S.DENOMS.reduce((s, d) => s + denomsCalc[d] * d, 0)),
      hayAjustes: Object.values(ajV).some((v) => v !== '' && v != null) || Object.values(ajD).some((v) => v !== '' && v != null) || S.DENOMS.some((d) => denoms[d] !== denomsCalc[d]),
      ajustes,
    };
  }

  S.calc = { n, r2, r3, vacio, dosDecimales, totalEfectivo, sumaPos, calcular, validar, compararConCierre, consolidar, setTolerancia, tolerancia, clasificar, textoResultado, TOL_MAX };
  if (typeof module !== 'undefined') module.exports = S;
})(typeof window !== 'undefined' ? window : globalThis);
