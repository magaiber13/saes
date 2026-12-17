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
    faltante_pagado: { t: 'Faltante pagado', c: 'verde' },
    faltante_derivado: { t: 'Faltante derivado', c: 'morado' },
    pendiente: { t: 'Pendiente', c: 'rojo' },
    regularizado: { t: 'Regularizado', c: 'verde' },
    derivado: { t: 'Derivado', c: 'morado' },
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
      totalUnidades: 0, neto: 0, vales: 0, postPago: 0, consumo: 0, calibracion: 0, muestras: 0, intl: 0,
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
      r.postPago = Math.max(0, n(d.post_pago)); // post-pago: se despacha sin cobrar en efectivo (decidido 2026-12-16)
      r.consumo = Math.max(0, n(d.consumo)); // consumo propio de la estación (no se cobra)
      r.calibracion = prod.calibracion ? Math.max(0, n(d.calibracion)) : 0;
      r.muestras = Math.max(0, n(d.muestras)); // muestras que se lleva la ANH (control de calidad): no se cobran
      r.intl = Math.max(0, n(d.intl));
      r.neto = r3(Math.max(r.totalUnidades - r.vales - r.postPago - r.consumo - r.calibracion - r.muestras, 0));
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
      if (r.vales + n(r.postPago) + r.consumo + r.calibracion + r.muestras > r.totalUnidades + 0.0005) e.push('El prepago, el post-pago, el consumo propio, la calibración y las muestras juntos no pueden superar el volumen total despachado.');
      if (prod.referencial) {
        if (r.intl + r.refLitros > r.neto + 0.0005) e.push('Los litros a precio internacional y referencial no pueden superar el volumen neto.');
      } else if (r.intl > r.neto + 0.0005) e.push('Los litros a precio internacional no pueden superar el volumen neto vendido.');
    }
    const det = d.posDetalle || [];
    if (det.some((v) => !(n(v) > 0) || !dosDecimales(n(v)))) e.push('Los cobros POS deben ser mayores que cero y con hasta dos decimales.');
    if (det.length && Math.abs(sumaPos(det) - r.pos) > 0.005) e.push('El total POS no coincide con la suma de cobros.');
    if (r.resultado === 'faltante' && !String(d.justificacion || '').trim()) e.push('Hay un faltante: escribe la observación o motivo antes de enviar.');
    if (r.resultado === 'faltante' && d.derivarA && String(d.derivarMotivo || '').trim().length < 5) e.push('Elegiste derivar el faltante a otro operador: escribe el motivo de la derivación.');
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


  /* ===================== Arq. General D. central (2026-12-16) =====================
     Cada día se arma en vivo: INICIO = FINAL del día anterior, FINAL / salidas / POS = arqueos de los operadores.
     Las correcciones de admin/supervisor (cierres_diarios.datos.correcciones) mandan sobre lo automático, celda por celda. */
  const claveManguera = (pid, disp, lado, campo) => `m|${pid}|${disp}|${lado}|${campo}`;
  const SALIDAS_DIA = ['anticipado', 'consumo', 'calibracion', 'intl', 'post_pago', 'muestras', 'refLitros', 'instructivo', 'verificacion', 'empresas'];
  // Número escrito a mano: acepta "1.260,5", "1260,5", "1260.5" y "1.260.345" (miles). Si no es un número devuelve NaN.
  const numMano = (v) => {
    if (typeof v === 'number') return v;
    let t = String(v).trim().replace(/\s/g, '');
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    else if ((t.match(/\./g) || []).length > 1) t = t.replace(/\./g, '');
    if (!/^-?\d+(\.\d+)?$/.test(t)) return NaN;
    return Number(t);
  };
  const corrDe = (corr, k) => { const c = (corr || {})[k]; return c && !vacio(c.valor) ? c : null; };

  function armarDia(e) {
    const corr = e.correcciones || {};
    const ant = e.finalesAnteriores || {};
    const arqs = (e.arqueos || []).filter((a) => a.estado !== 'borrador').slice().sort((x, y) => n(x.turno_orden) - n(y.turno_orden));
    const prods = (e.productos || []).filter((p) => p.tipo !== 'glp');
    const corregidas = [];
    const usar = (k, auto, esNum = true) => { const c = corrDe(corr, k); if (!c) return auto; const v = esNum ? numMano(c.valor) : String(c.valor); if (esNum && Number.isNaN(v)) return auto; corregidas.push(k); return v; };
    const mangueras = [];
    const salidasAuto = {}, posAuto = {};
    prods.forEach((p) => {
      const g = p.grupo_deposito;
      if (!salidasAuto[g]) { salidasAuto[g] = Object.fromEntries(SALIDAS_DIA.map((k) => [k, 0])); posAuto[g] = 0; }
      const deProd = arqs.filter((a) => a.producto_id === p.id);
      deProd.forEach((a) => {
        const c = a.calculo || {};
        const s = salidasAuto[g];
        s.anticipado = r3(s.anticipado + n(c.vales)); s.consumo = r3(s.consumo + n(c.consumo)); s.calibracion = r3(s.calibracion + n(c.calibracion));
        s.intl = r3(s.intl + n(c.intl)); s.post_pago = r3(s.post_pago + n(c.postPago)); s.muestras = r3(s.muestras + n(c.muestras)); s.refLitros = r3(s.refLitros + n(c.refLitros));
        posAuto[g] = r2(posAuto[g] + n(a.pos));
      });
      (p.dispensadores || []).forEach((d) => (d.mangueras || []).forEach((lado) => {
        const lect = (a) => ((a.datos && a.datos.mangueras) || []).find((x) => x.disp === d.id && x.lado === lado);
        const primero = deProd.find((a) => lect(a) && !vacio(lect(a).ini));
        const ultimo = deProd.slice().reverse().find((a) => lect(a) && !vacio(lect(a).fin));
        const kAnt = `${p.id}|${d.id}|${lado}`;
        const autoIni = !vacio(ant[kAnt]) ? n(ant[kAnt]) : primero ? n(lect(primero).ini) : '';
        const autoFin = ultimo ? n(lect(ultimo).fin) : '';
        const kI = claveManguera(p.id, d.id, lado, 'ini'), kF = claveManguera(p.id, d.id, lado, 'fin');
        mangueras.push({ producto_id: p.id, disp: d.id, lado, ini: usar(kI, autoIni), fin: usar(kF, autoFin),
          auto: { ini: autoIni, fin: autoFin }, corr: { ini: !!corrDe(corr, kI), fin: !!corrDe(corr, kF) } });
      }));
    });
    const salidas = {}, pos = {}, otros = {}, boletas = {}, pagos_anticipados = {};
    Object.keys(salidasAuto).forEach((g) => {
      salidas[g] = Object.fromEntries(SALIDAS_DIA.map((k) => [k, usar(`s|${g}|${k}`, salidasAuto[g][k])]));
      pos[g] = usar(`pos|${g}`, posAuto[g]);
      otros[g] = usar(`otros|${g}`, null);
      boletas[g] = {};
      if (corrDe(corr, `pa|${g}`)) pagos_anticipados[g] = usar(`pa|${g}`, 0);
      ['numero', 'fecha', 'numero_intl', 'fecha_intl'].forEach((k) => { const c = corrDe(corr, `b|${g}|${k}`); if (c) { boletas[g][k] = String(c.valor); corregidas.push(`b|${g}|${k}`); } });
    });
    return { fecha: e.fecha, mangueras, salidas, pos, otros, boletas, pagos_anticipados, auto: { salidas: salidasAuto, pos: posAuto }, corregidas };
  }
  // FINAL ya mezclado de cada manguera, para encadenar el INICIO del día siguiente
  function finalesDe(armado) {
    const out = {};
    ((armado && armado.mangueras) || []).forEach((m) => { if (!vacio(m.fin)) out[`${m.producto_id}|${m.disp}|${m.lado}`] = n(m.fin); });
    return out;
  }

  /* ===================== Cierre diario (Arq. General D. + P. Financiera) =====================
     Replica las fórmulas de la planilla "Consolidado ES Mariscal Sucre":
     - Arq. General D.:  litros = final − inicial ;  monto = ROUND(litros × precio, 2)
     - P. Financiera:    K vendido = ROUND(total − calibración − muestras − consumo − post pago − anticipado − instructivo, 3)
                         L monto   = ROUND(total × precio, 2) − (salidas × precio)
                         M depósito = ROUNDUP(L, 1)  (una sola vez por día y producto)   S = M − L
     - VTA. PREC. INT.:  diferencial = litros internacional × (precio internacional − nacional) (+ referencial en diésel)
     - Cuadre IVA:       facturado del día − M − diferencial − pago anticipado facturado ese día = 0
     El día contable es la fecha de factura: las lecturas de las 0:00 las corrige el supervisor/administrador
     y el sistema avisa con el monto de la diferencia frente al libro de ventas. */
  // calibracion = pruebas manguera / calibración IBMETRO; verificacion = verificación ANH y empresas = empresas de servicio
  // (las tres con retorno a tanque, hoja SALIDAS Y RETORNOS); muestras = muestras ANH sin retorno
  const SALIDAS = ['calibracion', 'verificacion', 'empresas', 'muestras', 'consumo', 'post_pago', 'anticipado', 'instructivo'];
  const redondearArriba10 = (v) => r2(Math.ceil(Number(Number(v).toFixed(8)) * 10 - 1e-9) / 10);

  /* entrada: { productos, mangueras:[{producto_id,disp,lado,ini,fin}], salidas:{grupo:{...}},
               precios:{grupo_deposito:{nac,intl,ref}}, arqueos:[...del día], facturado:{grupo: importe} } */
  function calcularCierre(entrada) {
    const e = entrada || {};
    const prods = (e.productos || []).filter((p) => p.tipo !== 'glp');
    const prodPorId = Object.fromEntries(prods.map((p) => [p.id, p]));
    const grupos = [];
    prods.forEach((p) => { if (!grupos.includes(p.grupo_deposito)) grupos.push(p.grupo_deposito); });
    const mangueras = (e.mangueras || []).filter((m) => prodPorId[m.producto_id]).map((m) => {
      const p = prodPorId[m.producto_id];
      const precio = n(((e.precios || {})[p.grupo_deposito] || {}).nac);
      const completa = !vacio(m.ini) && !vacio(m.fin);
      const litros = completa ? r3(n(m.fin) - n(m.ini)) : 0;
      return { ...m, grupo: p.grupo_deposito, completa, invalida: completa && litros < 0, litros, monto: r2(litros * precio) };
    });
    const porGrupo = {};
    grupos.forEach((g) => {
      const pr = (e.precios || {})[g] || {};
      const nac = n(pr.nac);
      const sal = (e.salidas || {})[g] || {};
      const ms = mangueras.filter((m) => m.grupo === g);
      const total = r3(ms.reduce((s, m) => s + m.litros, 0));
      const salidas = {}; SALIDAS.forEach((k) => (salidas[k] = Math.max(0, n(sal[k]))));
      const totalSalidas = r3(SALIDAS.reduce((s, k) => s + salidas[k], 0));
      const vendido = r3(total - totalSalidas);
      const montoL = r2(total * nac) - totalSalidas * nac;
      const deposito = redondearArriba10(montoL);
      const arqs = (e.arqueos || []).filter((a) => prodPorId[a.producto_id] && prodPorId[a.producto_id].grupo_deposito === g);
      const suma = (f) => r3(arqs.reduce((s, a) => s + n(f(a.calculo || {})), 0));
      // Litros a precio internacional / referencial: los de Arq. General D. (con corrección) si vienen; si no, los de los arqueos
      const litrosIntl = sal.intl !== undefined && !vacio(sal.intl) ? r3(n(sal.intl)) : suma((c) => c.intl);
      const litrosRef = sal.refLitros !== undefined && !vacio(sal.refLitros) ? r3(n(sal.refLitros)) : suma((c) => c.refLitros);
      const difIntl = pr.intl ? r2(litrosIntl * (n(pr.intl) - nac)) : 0;
      const difRef = pr.ref ? r2(litrosRef * (n(pr.ref) - nac)) : 0;
      const diferencial = r2(difIntl + difRef);
      const posDia = (e.pos || {})[g];
      const pos = posDia !== undefined && !vacio(posDia) ? r2(n(posDia)) : r2(arqs.reduce((s, a) => s + n(a.pos), 0));
      const otrosDia = (e.otros || {})[g];
      const fact = (e.facturado || {})[g];
      // Pago anticipado cobrado (y facturado) ese día: el libro de ventas lo trae, pero no es venta de combustible del día
      const pagoAnt = r2(Math.max(0, n((e.pagosAnticipados || {})[g])));
      const hayFact = fact !== undefined && fact !== null && fact !== '';
      porGrupo[g] = {
        grupo: g, precio: nac, total, salidas, totalSalidas, vendido,
        monto: r2(montoL), deposito, redondeo: r2(deposito - montoL),
        // OTROS INGRESOS (col. G del Excel): el redondeo, salvo que se haya corregido a mano
        otros: otrosDia !== undefined && otrosDia !== null && !vacio(otrosDia) ? r2(n(otrosDia)) : r2(deposito - montoL),
        litrosIntl, litrosRef, difIntl, difRef, diferencial, pos, efectivo: r2(deposito - pos),
        sugerido: { calibracion: suma((c) => c.calibracion), muestras: suma((c) => c.muestras), consumo: suma((c) => c.consumo), vales: suma((c) => c.vales) },
        arqueos: arqs.length,
        facturado: hayFact ? r2(n(fact)) : null,
        // Cuadre IVA como la columna U de P. Financiera: venta sin restar el post pago (el post pago sí se factura)
        ventaIva: r2(montoL + salidas.post_pago * nac),
        pagoAnt,
        difIva: hayFact ? r2(n(fact) - r2(montoL + salidas.post_pago * nac) - diferencial - pagoAnt) : null,
        manguerasInvalidas: ms.some((m) => m.invalida), manguerasIncompletas: ms.some((m) => !m.completa),
        salidasExcedidas: totalSalidas > total + 0.0005,
      };
    });
    const t = (k) => r2(grupos.reduce((s, g) => s + porGrupo[g][k], 0));
    return { mangueras, porGrupo, grupos, totales: { deposito: t('deposito'), diferencial: t('diferencial'), pos: t('pos'), efectivo: t('efectivo') } };
  }

  /* Errores que impiden cerrar el día y avisos que solo se muestran */
  const NOMBRE_GRUPO = { gasolina: 'Gasolina', diesel: 'Diésel', gnv: 'GNV' };
  function validarCierre(res) {
    const errores = [], avisos = [];
    res.grupos.forEach((grupo) => {
      const x = res.porGrupo[grupo];
      const g = NOMBRE_GRUPO[grupo] || grupo;
      if (x.manguerasIncompletas) errores.push(`${g}: completa las lecturas de las 0:00 de todas las mangueras.`);
      if (x.manguerasInvalidas) errores.push(`${g}: una lectura final es menor que la inicial.`);
      if (x.salidasExcedidas) errores.push(`${g}: las salidas sin cobro superan el volumen total.`);
      if (!(x.precio > 0)) errores.push(`${g}: no hay precio nacional para esta fecha.`);
      if (x.difIva === null) avisos.push(`${g}: falta importar el libro de ventas de este día; no se puede comparar con lo facturado.`);
      else if (Math.abs(x.difIva) >= 0.01) avisos.push(`${g}: diferencia con el libro de ventas de ${x.difIva > 0 ? '+' : '−'}Bs ${Math.abs(x.difIva).toFixed(2).replace('.', ',')} (facturado ${x.facturado.toFixed(2)} − venta ${x.ventaIva.toFixed(2)} − diferencial ${x.diferencial.toFixed(2)}${x.pagoAnt ? ' − pago anticipado ' + x.pagoAnt.toFixed(2) : ''}). Revisa las lecturas de las 0:00, las salidas y si ese día hubo un pago anticipado facturado (se anota en la pestaña Cuadre IVA).`);
    });
    return { errores, avisos };
  }

  /* Precio vigente en una fecha según el historial (como LOOKUP(fecha, PRECIOS!A:A, col) de la planilla) */
  function precioEnFecha(historial, grupo, fecha) {
    const filas = (historial || []).filter((h) => h.grupo === grupo && String(h.vigente_desde) <= String(fecha))
      .sort((a, b) => String(b.vigente_desde).localeCompare(String(a.vigente_desde)) || String(b.created_at || '').localeCompare(String(a.created_at || '')));
    return filas[0] || null;
  }

  /* Lee las filas del libro de ventas exportado de Hydra (Hoja1) y suma el importe por fecha y producto.
     Columnas: C fecha (dd/mm/aaaa), I importe total, Q tipo de producto (1 gasolina, 5 diésel, 6 GNV), S estado (V válida, A anulada) */
  const TIPO_PRODUCTO = { 1: 'gasolina', 5: 'diesel', 6: 'gnv' };
  // Hydra trae el tipo de producto como código (1, 5, 6) o como texto («GASOLINA ESPECIAL», «DIESEL OIL», «GNV»…)
  const grupoLibro = (v) => {
    const t = String(v ?? '').trim().toUpperCase();
    if (/^\d+(\.0+)?$/.test(t)) return TIPO_PRODUCTO[Math.trunc(Number(t))] || null;
    if (/GASOLINA/.test(t)) return 'gasolina';
    if (/DIESEL|DIÉSEL/.test(t)) return 'diesel';
    if (/GNV|GAS NATURAL/.test(t)) return 'gnv';
    return null;
  };
  // Facturas una por una (columnas A a V del libro de Hydra) para guardarlas y mostrarlas en Cuadre IVA → Libro de ventas
  function facturasDeLibro(filas) {
    const fechaIso = (v) => {
      if (v instanceof Date) return v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0');
      const m = String(v || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
      return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
    };
    const txt = (v) => (v === null || v === undefined ? '' : String(v).trim());
    const num = (v) => { if (typeof v === 'number') return v; const x = numMano(txt(v)); return Number.isNaN(x) ? 0 : x; };
    const out = [];
    (filas || []).forEach((f) => {
      const fecha = fechaIso(f[2]);
      const nf = Math.trunc(num(f[3]));
      if (!fecha || !nf) return;
      const g = grupoLibro(f[16]);
      out.push({ fecha, nro: Math.trunc(num(f[0])) || null, especificacion: txt(f[1]), numero_factura: nf, codigo_autorizacion: txt(f[4]), nit: txt(f[5]), complemento: txt(f[6]), razon_social: txt(f[7]),
        importe: r2(num(f[8])), descuentos: r2(num(f[9])), base_debito: r2(num(f[10])), debito_fiscal: r2(num(f[11])), codigo_control: txt(f[12]), placa: txt(f[13]), pais_placa: txt(f[14]), tipo_envase: txt(f[15]),
        tipo_producto: txt(f[16]), grupo: g, autorizacion_venta: txt(f[17]), estado: txt(f[18]).toUpperCase(), sucursal: txt(f[19]), estacion_servicio: txt(f[20]), acl: txt(f[21]),
        pago_anticipado: f.some((v) => typeof v === 'string' && /\bPGAT\s*-?\s*\d+/i.test(v)) });
    });
    return out;
  }
  // Una factura guardada vuelve a las 22 columnas del libro (para la pantalla y el Excel)
  const COLS_FACTURA = ['nro', 'especificacion', 'fecha', 'numero_factura', 'codigo_autorizacion', 'nit', 'complemento', 'razon_social', 'importe', 'descuentos', 'base_debito', 'debito_fiscal', 'codigo_control', 'placa', 'pais_placa', 'tipo_envase', 'tipo_producto', 'autorizacion_venta', 'estado', 'sucursal', 'estacion_servicio', 'acl'];
  function filaLibro(fx) {
    return COLS_FACTURA.map((k) => {
      const v = fx[k];
      if (k === 'fecha') return String(v || '').replace(/^(\d{4})-(\d{2})-(\d{2}).*/, '$3/$2/$1');
      if (['nro', 'numero_factura', 'importe', 'descuentos', 'base_debito', 'debito_fiscal'].includes(k)) return v === null || v === undefined || v === '' ? '' : Number(v);
      if (['especificacion', 'codigo_control', 'tipo_producto'].includes(k) && /^-?\d+(\.\d+)?$/.test(String(v || ''))) return Number(v);
      return v ?? '';
    });
  }

  function resumirLibroVentas(filas) {
    const res = {}; let facturas = 0, anuladas = 0, ignoradas = 0, pgat = 0;
    const fechaIso = (v) => {
      if (v instanceof Date) return v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0');
      const m = String(v || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
      return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
    };
    (filas || []).forEach((f) => {
      const fecha = fechaIso(f[2]);
      const grupo = grupoLibro(f[16]);
      if (!fecha || !grupo) { ignoradas++; return; }
      const k = fecha + '|' + grupo;
      const x = (res[k] = res[k] || { fecha, grupo, importe: 0, facturas: 0, anuladas: 0, pago_anticipado: 0, pgat: 0 });
      if (String(f[18] || '').trim().toUpperCase() === 'A') { x.anuladas++; anuladas++; return; }
      x.importe = r2(x.importe + n(f[8])); x.facturas++; facturas++;
      // Factura de pago anticipado: lleva «PGAT» y números en lugar de la placa
      if (f.some((v) => typeof v === 'string' && /\bPGAT\s*-?\s*\d+/i.test(v))) { x.pago_anticipado = r2(x.pago_anticipado + n(f[8])); x.pgat++; pgat++; }
    });
    return { dias: Object.values(res).sort((a, b) => (a.fecha + a.grupo).localeCompare(b.fecha + b.grupo)), facturas, anuladas, ignoradas, pgat };
  }


  /* Orden de los productos en la tabla del depósito, como la hoja PA IMPRIMIR de Magaiber */
  const ORDEN_DEPOSITO = ['glp', 'diesel', 'gasolina', 'gnv'];
  S.ORDEN_DEPOSITO = ORDEN_DEPOSITO;

  /* Saldo pendiente de faltantes por operador (para el cuadre del depósito): solo estado 'pendiente',
     saldo = monto − pagado − derivado, agrupado por operador y ordenado por nombre. */
  function faltantesPorOperador(faltantes) {
    const por = {};
    (faltantes || []).forEach((f) => {
      if (f.estado !== 'pendiente') return;
      const saldo = r2(n(f.monto) - n(f.pagado) - n(f.derivado));
      if (saldo <= 0.005) return;
      const k = f.operador_id || f.operador_nombre || '?';
      const x = (por[k] = por[k] || { operador_id: f.operador_id || null, operador: f.operador_nombre || '', monto: 0 });
      x.monto = r2(x.monto + saldo);
    });
    return Object.values(por).sort((a, b) => a.operador.localeCompare(b.operador, 'es'));
  }

  /* ===================== Depósito por metters (pedido de Magaiber, 2026-12-10) =====================
     El monto sale de los metters inicial y final de cada día (estén o no revisados los arqueos),
     (litros − vales − consumo − calibración − muestras) × precio nacional, sin redondeo, menos el POS de
     ese producto y día = monto a depositar. Diferencial: litros a precio internacional del día × (precio
     internacional − precio nacional), a su cuenta. GLP: garrafas vendidas × precio del GLP − su POS.
     precioDe(grupo_precio, fecha) → {nac, intl, ref}
     ajustes: { venta: {'AAAA-MM-DD|grupo': monto despachado}, pos: {...}, diferencial: {...}, cortes: {denom: cantidad}, ordenPosGlp: ['gasolina','diesel'] } */
  function depositoMetters(arqueos, productos, cuentas, precioDe, ajustes, planilla) {
    ajustes = ajustes || {};
    const ajV = ajustes.venta || {}, ajD = ajustes.diferencial || {}, ajC = ajustes.cortes || {}, ajP = ajustes.pos || {};
    const prodPorId = Object.fromEntries(productos.map((p) => [p.id, p]));
    const nuevo = () => ({ arqueos: 0, turnos: [], litros: 0, vales: 0, consumo: 0, calibracion: 0, muestras: 0, neto: 0, intl: 0, refLitros: 0,
      garrafas: 0, precioNac: 0, montoExacto: 0, nacional: 0, redondeo: 0, diferencial: 0, pos: 0, glp: false });
    const porDiaProd = {};
    arqueos.forEach((a) => {
      const p = prodPorId[a.producto_id];
      if (!p) return;
      const d = (porDiaProd[a.fecha] = porDiaProd[a.fecha] || {});
      (d[p.id] = d[p.id] || []).push(a);
    });
    // Con planilla (Arq. General D. central, 2026-12-16): los líquidos salen de P. Financiera y VTA. PREC. INT.; aquí solo el GLP
    const glpIds = new Set(productos.filter((p) => p.tipo === 'glp').map((p) => p.id));
    if (planilla) Object.keys(porDiaProd).forEach((dia) => Object.keys(porDiaProd[dia]).forEach((pid) => { if (!glpIds.has(pid)) delete porDiaProd[dia][pid]; }));
    const dias = [...new Set([...Object.keys(porDiaProd), ...Object.keys(planilla || {})])].sort();
    const porDia = {}, avisos = [];
    dias.forEach((dia) => { porDiaProd[dia] = porDiaProd[dia] || {}; porDia[dia] = {}; });
    dias.forEach((dia) => {
      Object.keys(porDiaProd[dia]).forEach((pid) => {
        const p = prodPorId[pid];
        const g = p.grupo_deposito || p.id;
        const precio = precioDe(p.grupo_precio, dia) || {};
        const nac = n(precio.nac);
        const lista = porDiaProd[dia][pid].slice().sort((x, y) => n(x.turno_orden) - n(y.turno_orden));
        const t = ((porDia[dia] = porDia[dia] || {})[g] = porDia[dia][g] || nuevo());
        let difExacto = 0, montoProd = 0;
        if (p.tipo === 'glp') {
          t.glp = true;
          lista.forEach((a) => {
            const r = calcular(p, a.datos || {}, precio);
            t.arqueos++; t.turnos.push(a.turno);
            t.garrafas += n(r.glp && r.glp.vendidas);
            t.pos = r2(t.pos + n(a.pos));
            montoProd += n(r.glp && r.glp.vendidas) * nac;
          });
          t.precioNac = nac;
        } else {
          const mang = {};
          let ded = 0, intl = 0, refL = 0;
          lista.forEach((a) => {
            const r = calcular(p, a.datos || {}, precio);
            t.arqueos++; t.turnos.push(a.turno);
            t.vales = r3(t.vales + r.vales); t.consumo = r3(t.consumo + r.consumo);
            t.calibracion = r3(t.calibracion + r.calibracion); t.muestras = r3(t.muestras + r.muestras);
            ded += r.vales + r.consumo + r.calibracion + r.muestras;
            intl += r.intl; refL += r.refLitros;
            t.pos = r2(t.pos + n(a.pos));
            ((a.datos && a.datos.mangueras) || []).forEach((m) => {
              const k = (m.disp || '') + '|' + (m.lado || '');
              const h = (mang[k] = mang[k] || { disp: m.disp, lado: m.lado, ini: null, fin: null, suma: 0 });
              if (!vacio(m.ini) && h.ini === null) h.ini = n(m.ini);
              if (!vacio(m.fin)) h.fin = n(m.fin);
              if (!vacio(m.ini) && !vacio(m.fin)) h.suma += Math.max(0, n(m.fin) - n(m.ini));
            });
          });
          let litros = 0;
          Object.values(mang).forEach((h) => {
            const l = h.ini !== null && h.fin !== null ? Math.max(0, r3(h.fin - h.ini)) : 0;
            litros += l;
            if (Math.abs(l - r3(h.suma)) > 0.0005) avisos.push({ fecha: dia, producto: p.nombre || pid, manguera: `${h.disp || ''} ${h.lado || ''}`.trim(), metters: r3(l), turnos: r3(h.suma) });
          });
          litros = r3(litros);
          const neto = r3(Math.max(0, litros - ded));
          t.litros = r3(t.litros + litros); t.neto = r3(t.neto + neto);
          t.intl = r3(t.intl + intl); t.refLitros = r3(t.refLitros + refL);
          t.precioNac = nac;
          montoProd = neto * nac;
          difExacto = intl * (n(precio.intl == null ? nac : precio.intl) - nac);
          if (p.referencial) difExacto += refL * (n(precio.ref == null ? nac : precio.ref) - nac);
        }
        t.montoExacto = r2(t.montoExacto + montoProd);
        t.diferencial = r2(t.diferencial + difExacto);
      });
      Object.entries((planilla || {})[dia] || {}).forEach(([g, x]) => {
        if (!(n(x.total) || n(x.monto) || n(x.pos) || n(x.difIntl) || n(x.difRef) || n(x.arqueos))) return; // producto sin movimiento (GNV en cero)
        const t = ((porDia[dia] = porDia[dia] || {})[g] = nuevo());
        t.arqueos = n(x.arqueos); t.litros = r3(n(x.total)); t.neto = r3(n(x.vendido));
        t.precioNac = n(x.precio);
        t.montoExacto = r2(n(x.monto)); // P. Financiera columna L
        t.pos = r2(n(x.pos)); // MONTO ATC de Arq. General D.
        t.diferencial = r2((g === 'gnv' ? redondearArriba10(n(x.difIntl)) : r2(n(x.difIntl))) + r2(n(x.difRef))); // VTA. PREC. INT. monto a depositar
      });
      Object.values(porDia[dia] || {}).forEach((t) => {
        // Sin redondeo (Magaiber, 2026-12-10)
        t.nacional = r2(t.montoExacto);
        t.redondeo = r2(t.nacional - t.montoExacto);
      });
    });

    // POS (Magaiber, 2026-12-11): el POS cobrado en GLP no se resta del GLP; pasa a gasolina y, si no
    // alcanza lo vendido en gasolina ese día, a diésel (sin superar lo vendido de cada uno).
    // Despachado (venta a precio nacional) y POS se pueden corregir a mano por día y producto.
    const usado = (o, k) => o[k] != null && o[k] !== '';
    const ordenPosGlp = (ajustes.ordenPosGlp && ajustes.ordenPosGlp.length) ? ajustes.ordenPosGlp : ['gasolina', 'diesel'];
    const avisosPos = [];
    dias.forEach((dia) => {
      const grupos = porDia[dia];
      Object.entries(grupos).forEach(([g, t]) => {
        const k = dia + '|' + g;
        t.venta = usado(ajV, k) ? r2(n(ajV[k])) : t.nacional;
        t.posPropio = t.pos; t.posGlp = 0;
        t.posCalculado = t.glp ? 0 : t.pos;
      });
      let resto = r2(Object.values(grupos).filter((t) => t.glp).reduce((s, t) => s + n(t.posPropio), 0));
      ordenPosGlp.forEach((g) => {
        const t = grupos[g];
        if (!t || t.glp || resto <= 0.005) return;
        const x = r2(Math.min(resto, Math.max(0, t.venta - t.posCalculado)));
        t.posGlp = x; t.posCalculado = r2(t.posCalculado + x); resto = r2(resto - x);
      });
      if (resto > 0.005) {
        // No alcanzó lo vendido en gasolina/diésel: el saldo vuelve al GLP y se avisa
        const tg = Object.values(grupos).find((t) => t.glp);
        if (tg) tg.posCalculado = r2(tg.posCalculado + resto);
        avisosPos.push({ fecha: dia, monto: resto });
      }
      Object.entries(grupos).forEach(([g, t]) => {
        const k = dia + '|' + g;
        t.posFinal = usado(ajP, k) ? r2(n(ajP[k])) : t.posCalculado;
        t.aDepositar = Math.max(0, r2(t.venta - t.posFinal));
      });
    });
    const cuentasOut = (cuentas || []).map((cta) => {
      const filas = [];
      dias.forEach((dia) => {
        (cta.productos || []).forEach((g) => {
          const t = porDia[dia][g];
          if (!t) return;
          const k = dia + '|' + g;
          const dif = usado(ajD, k) ? n(ajD[k]) : t.diferencial;
          const monto = cta.tipo === 'diferencial' ? dif : t.aDepositar;
          if (cta.tipo === 'diferencial' && Math.abs(monto) < 0.005) return;
          filas.push({ fecha: dia, grupo: g, monto: r2(monto), ajustado: cta.tipo === 'diferencial' ? usado(ajD, k) : (usado(ajV, k) || usado(ajP, k)) });
        });
      });
      return { clave: cta.clave, nombre: cta.nombre, numero: cta.numero, tipo: cta.tipo, filas, total: r2(filas.reduce((s, f) => s + f.monto, 0)) };
    }).filter((c) => c.filas.length);

    const porGrupo = {};
    dias.forEach((dia) => Object.entries(porDia[dia]).forEach(([g, t]) => {
      const x = (porGrupo[g] = porGrupo[g] || { arqueos: 0, litros: 0, neto: 0, garrafas: 0, nacional: 0, venta: 0, diferencial: 0, pos: 0, posFinal: 0, aDepositar: 0, glp: t.glp });
      x.arqueos += t.arqueos; x.litros = r3(x.litros + t.litros); x.neto = r3(x.neto + t.neto); x.garrafas += t.garrafas;
      x.nacional = r2(x.nacional + t.nacional); x.diferencial = r2(x.diferencial + t.diferencial); x.pos = r2(x.pos + t.pos);
      x.venta = r2(x.venta + t.venta); x.posFinal = r2(x.posFinal + t.posFinal); x.aDepositar = r2(x.aDepositar + t.aDepositar);
    }));
    const denominaciones = S.DENOMS.map((d) => {
      const c = usado(ajC, d) ? Math.max(0, Math.trunc(n(ajC[d]))) : 0;
      return { denom: d, cantidad: c, importe: r2(c * d) };
    });
    const totalDenoms = r2(denominaciones.reduce((s, d) => s + d.importe, 0));
    const tot = (k) => r2(Object.values(porGrupo).reduce((s, x) => s + x[k], 0));
    const totalDepositar = r2(cuentasOut.reduce((s, c) => s + c.total, 0));
    // Filas en el orden de la hoja PA IMPRIMIR: por día y luego GLP, diésel, gasolina, GNV (2026-12-14)
    const pos = (g) => { const i = ORDEN_DEPOSITO.indexOf(g); return i < 0 ? 99 : i; };
    const filas = [];
    dias.forEach((dia) => Object.keys(porDia[dia]).sort((a, b) => pos(a) - pos(b) || a.localeCompare(b)).forEach((g) => {
      const k = dia + '|' + g;
      filas.push({ dia, g, t: porDia[dia][g], ajustado: { venta: usado(ajV, k), pos: usado(ajP, k), diferencial: usado(ajD, k) } });
    }));
    // Faltantes acumulados por operador que explican la diferencia (Magaiber deposita siempre el total completo)
    const faltantesDep = (Array.isArray(ajustes.faltantes) ? ajustes.faltantes : [])
      .map((f) => ({ operador: String(f.operador || '').trim(), operador_id: f.operador_id || null, monto: r2(n(f.monto)), manual: !f.operador_id }))
      .filter((f) => f.monto > 0.005);
    const totalFaltantesDep = r2(faltantesDep.reduce((s, f) => s + f.monto, 0));
    const cuadre = { total: totalDepositar, billetes: totalDenoms, faltantes: totalFaltantesDep, diferencia: r2(totalDenoms + totalFaltantesDep - totalDepositar) };
    return {
      modo: 'metters',
      arqueos: arqueos.length, dias, porDia, porGrupo, avisos,
      cuentas: cuentasOut,
      totales: { nacional: tot('nacional'), venta: tot('venta'), diferencial: tot('diferencial'), pos: tot('pos'), posFinal: tot('posFinal'), aDepositar: tot('aDepositar') },
      avisosPos, ordenPosGlp,
      totalDepositar,
      denominaciones, totalDenominaciones: totalDenoms,
      diferenciaDeposito: totalDenoms > 0 || totalFaltantesDep > 0 ? cuadre.diferencia : 0,
      filas, faltantesDep, totalFaltantesDep, cuadre,
      hayAjustes: [ajV, ajD, ajP].some((o) => Object.keys(o).some((k) => usado(o, k))),
      ajustes,
    };
  }


  // Depósito desde las planillas: planilla = { fecha: { grupo: { monto (P. Financiera L), pos (ATC), difIntl, difRef, total, vendido, arqueos, precio } } }
  // arqueos: los del rango (solo se usan los de GLP). Misma salida que depositoMetters, con modo 'planilla'.
  function depositoPlanilla(planilla, arqueos, productos, cuentas, precioDe, ajustes) {
    const r = depositoMetters(arqueos || [], productos, cuentas, precioDe, ajustes, planilla || {});
    r.modo = 'metters'; r.origen = 'planilla';
    return r;
  }
  // Lo que falta depositar por día y producto: planilla actual − lo ya depositado (suma de depósitos vigentes y complementarios).
  // Solo cuando falta (si se depositó de más, Magaiber lo ajusta en OTROS INGRESOS de Arq. General D.).
  function saldoPorDepositar(guardadas, actuales) {
    const dep = {};
    (guardadas || []).forEach((x) => { const k = x.fecha + '|' + x.grupo; dep[k] = r2((dep[k] || 0) + n(x.monto)); });
    return (actuales || []).map((x) => {
      const k = x.fecha + '|' + x.grupo;
      const depositado = dep[k] || 0;
      return { fecha: x.fecha, grupo: x.grupo, planilla: r2(n(x.monto)), depositado, falta: r2(n(x.monto) - depositado), conDeposito: k in dep };
    }).filter((x) => x.conDeposito && x.falta > 0.005);
  }

  /* Cuadre IVA del mes, como la planilla "Venta de combustible" de Magaiber (columnas Y a AN):
     IVA = facturado según el libro de ventas; FINANCIERO = P. Financiera sin restar post pago (col. U);
     DIFERENCIA = ROUND(IVA − FINANCIERO, 2); ayudas: diferencial (precio internacional + referencial), diferencia final =
     DIFERENCIA − diferencial (debe dar 0, o el pago anticipado facturado ese día: PGAT, que va en otra columna).
     dias: [{ fecha, facturado: { grupo: importe | null }, porGrupo: { grupo: { ventaIva, difIntl, difRef, diferencial, pagoAnt } } }] */
  const GRUPOS_IVA = ['diesel', 'gasolina', 'gnv'];
  function cuadreIvaMes(dias) {
    const tot = {}; GRUPOS_IVA.forEach((g) => (tot[g] = { iva: 0, fin: 0, dif: 0, difer: 0, intl: 0, ref: 0, pgat: 0, final: 0 }));
    let sinImportar = 0;
    const filas = (dias || []).map((d) => {
      const fila = { fecha: d.fecha, g: {} };
      let algunoImportado = false, algoVendido = false;
      GRUPOS_IVA.forEach((g) => {
        const p = (d.porGrupo || {})[g] || {};
        const f = (d.facturado || {})[g];
        const iva = f === undefined || f === null || f === '' ? null : r2(n(f));
        const fin = r2(n(p.ventaIva));
        const difer = r2(n(p.diferencial)), pgat = r2(n(p.pagoAnt));
        const dif = r2((iva || 0) - fin);
        // como su columna AM/AN: DIFERENCIA − diferencial; el día de un pago anticipado queda sobrefacturado por ese monto (cuadra igual)
        const final = r2(dif - difer);
        const cuadra = Math.abs(r2(final - pgat)) < 0.01;
        if (iva !== null) algunoImportado = true;
        if (fin || difer) algoVendido = true;
        fila.g[g] = { iva, fin, dif, difer, intl: r2(n(p.difIntl)), ref: r2(n(p.difRef)), pgat, final, cuadra };
        const t = tot[g];
        t.iva = r2(t.iva + (iva || 0)); t.fin = r2(t.fin + fin); t.dif = r2(t.dif + dif); t.difer = r2(t.difer + difer);
        t.intl = r2(t.intl + fila.g[g].intl); t.ref = r2(t.ref + fila.g[g].ref); t.pgat = r2(t.pgat + pgat); t.final = r2(t.final + final);
      });
      fila.importado = algunoImportado;
      fila.sinImportar = !algunoImportado && algoVendido;
      if (fila.sinImportar) sinImportar++;
      return fila;
    });
    const suma = (k) => r2(GRUPOS_IVA.reduce((s, g) => s + tot[g][k], 0));
    const nacional = suma('fin'), diferencial = suma('intl'), referencial = suma('ref');
    const totalFacturar = r2(nacional + diferencial + referencial);
    const prepago = suma('pgat'), ivaReal = suma('iva');
    return { filas, tot, sinImportar,
      resumen: { facturado: ivaReal, financiero: nacional, nacional, diferencial, referencial, totalFacturar, prepago, ivaReal, diferencia: r2(ivaReal - prepago - totalFacturar) } };
  }

  S.calc = { cuadreIvaMes, GRUPOS_IVA, facturasDeLibro, filaLibro, COLS_FACTURA, grupoLibro, depositoPlanilla, saldoPorDepositar, claveManguera, armarDia, finalesDe, numMano, SALIDAS_DIA, n, r2, r3, vacio, dosDecimales, totalEfectivo, sumaPos, calcular, validar, compararConCierre, consolidar, depositoMetters, faltantesPorOperador, setTolerancia, tolerancia, clasificar, textoResultado, TOL_MAX,
    SALIDAS, calcularCierre, validarCierre, precioEnFecha, resumirLibroVentas, redondearArriba10 };
  if (typeof module !== 'undefined') module.exports = S;
})(typeof window !== 'undefined' ? window : globalThis);
