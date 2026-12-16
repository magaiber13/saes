/* SAES · Arqueo general diario (cierre del día): lecturas de las 0:00, salidas sin cobro,
   planilla financiera por producto, cuadre con el libro de ventas de Hydra y exportación a Excel.
   Lo usan el supervisor y el administrador. */
(function () {
  const S = window.SAES; const U = S.u; const C = S.calc;
  const V = (S.vistas = S.vistas || {});
  const NOMBRE_SALIDA = { calibracion: 'Calibración', muestras: 'Muestras ANH', consumo: 'Consumo propio', post_pago: 'Post pago', anticipado: 'Pago anticipado / pre-pago', instructivo: 'Instructivo' };
  const nombreGrupo = (g) => S.GRUPOS_DEPOSITO[g] || g;
  const mesDe = (iso) => String(iso).slice(0, 7);
  const tablasListas = async () => { try { await S.db.listar('cierres_diarios', { limite: 1 }); return true; } catch (e) { return false; } };
  const avisoMigracion = '<div class="aviso rojo"><b>Falta preparar la base de datos.</b> Ejecuta en Supabase el archivo <code>supabase/migracion_2026-12-07_cierre_diario.sql</code> (SQL Editor) y vuelve a abrir esta pantalla.</div>';

  // Importa el libro de ventas descargado de Hydra (botón compartido por las dos pantallas)
  async function importarLibro(input) {
    const archivo = input.files[0];
    input.value = '';
    if (!archivo) return false;
    try {
      const res = await S.srv.leerLibroVentas(archivo);
      if (!res.dias.length) { U.toast('El archivo no tiene facturas de gasolina, diésel ni GNV.', 'error'); return false; }
      const fechas = res.dias.map((d) => d.fecha);
      const ok = await U.confirmar('Importar libro de ventas', `<b>${U.esc(archivo.name)}</b><br>${U.entero(res.facturas)} facturas válidas y ${res.anuladas} anuladas${res.pgat ? `, de ellas ${res.pgat} de pago anticipado (PGAT)` : ''}, del ${U.fecha(fechas[0])} al ${U.fecha(fechas[fechas.length - 1])}.<br>Se guardará el total facturado por día y producto. Si esos días ya estaban importados, se reemplazan.`, 'Importar');
      if (!ok) return false;
      await S.srv.guardarLibroVentas(res, archivo.name);
      U.toast(`Libro de ventas importado: ${res.dias.length} días y productos.`);
      return true;
    } catch (e) { U.toast(e.message, 'error'); return false; }
  }

  // =============== Lista de cierres del mes ===============
  V.cierres = async (cont) => {
    if (!(await tablasListas())) { cont.innerHTML = '<h1>Arqueo general diario</h1>' + avisoMigracion; return; }
    const q = S.query();
    const mes = q.mes || mesDe(U.hoy());
    const desde = mes + '-01', hasta = U.sumarDias(U.sumarDias(desde, 32).slice(0, 7) + '-01', -1);
    const hastaVer = hasta < U.hoy() ? hasta : U.hoy();
    const R = await S.srv.cargarRango(desde, hastaVer);
    const dias = U.diasEntre(desde, hastaVer).reverse();
    const filas = dias.map((f) => {
      const d = R.dias[f];
      const v = Object.keys(d.facturado || {}).filter((g) => g !== 'pgat');
      const difs = Object.values(d.calc.porGrupo || {}).filter((x) => x.difIva != null && Math.abs(x.difIva) >= 0.01);
      return { fecha: f, d, v, a: d.arqueos, difs, nCorr: Object.keys(d.correcciones || {}).length, _attr: `data-ir="cierre/${f}" class="clic"` };
    });
    cont.innerHTML = `<div class="titulo-pag"><h1>Arqueo general diario</h1>
        <div class="acciones"><label class="btn">📥 Importar libro de ventas (Hydra)<input type="file" accept=".xlsx,.xls" id="libro" hidden></label>
        <button id="exp">Exportar mes a Excel</button></div></div>
      <form class="filtros tarjeta" id="f-mes"><label class="campo"><span>Mes</span><input type="month" name="mes" value="${mes}"></label><button class="primario">Ver</button>
        <label class="campo"><span>Abrir un día</span><input type="date" name="dia" max="${U.hoy()}"></label><button type="button" id="abrir">Abrir</button></form>
      <p class="ayuda">Cada día se arma solo con los arqueos de los operadores (el INICIO es el FINAL del día anterior). Abre un día para ver o corregir sus hojas.</p>
      <section class="tarjeta">${U.tabla([
        { t: 'Fecha', f: (x) => U.fecha(x.fecha) },
        { t: 'Arqueos', num: 1, f: (x) => x.a.length },
        { t: 'Libro de ventas', f: (x) => (x.v.length ? '<span class="etiqueta verde">Importado</span>' : '<span class="etiqueta gris">Falta</span>') },
        { t: 'Correcciones', f: (x) => (x.nCorr ? `<span class="etiqueta amarillo">${x.nCorr} corregida(s)</span>` : '<span class="etiqueta gris">Automático</span>') },
        { t: 'Monto a depositar', num: 1, f: (x) => (x.a.length || x.nCorr ? U.bs(x.d.calc.totales.deposito) : '—') },
        { t: 'Cuadre con facturas', f: (x) => (!x.a.length ? '—' : x.difs.length ? `<span class="etiqueta rojo">Diferencia ${x.difs.map((d) => nombreGrupo(d.grupo) + ' ' + U.bs(d.difIva)).join(' · ')}</span>` : x.v.length ? '<span class="etiqueta verde">Cuadra</span>' : '—') },
      ], filas, { vacio: 'No hay días en este mes.' })}</section>`;
    S.activarFilasClic(cont);
    U.$('#f-mes', cont).onsubmit = (e) => { e.preventDefault(); S.ir('cierres?mes=' + e.target.mes.value); };
    U.$('#abrir', cont).onclick = () => { const d = U.$('#f-mes', cont).dia.value; if (d) S.ir('cierre/' + d); else U.toast('Elige una fecha.', 'error'); };
    U.$('#libro', cont).onchange = async (e) => { if (await importarLibro(e.target)) S.mostrar(); };
    U.$('#exp', cont).onclick = () => {
      const lista = R.orden.map((f) => R.dias[f]).filter((d) => d.arqueos.length || Object.keys(d.correcciones || {}).length);
      const porFecha = Object.fromEntries(lista.map((d) => [d.fecha, d.arqueos]));
      S.exportarCierresExcel(`SAES_arqueo_general_${mes}.xlsx`, lista.map(S.srv.cierreParaExcel), S.cat.productos, S.cat.estacion.nombre, porFecha);
    };
  };

  // =============== Cierre de un día ===============

  // =============== Cierre de un día (con el formato de la planilla "Arq. General D.") ===============
  const COLS_ARQ = 'ABCDEFGHIJK'.split('');
  const COLS_FIN = 'ABCDEFGHIJKLMNOPQRS'.split('');
  // Celda: v contenido (HTML), k clases, bg relleno, s columnas que ocupa, r clave para pintar, title
  const c = (v, k, o) => ({ v, k, ...(o || {}) });
  // Relleno: 'RRGGBB' sólido o 'RRGGBB,RRGGBB' degradado de izquierda a derecha (como en las planillas)
  const fondo = (bg) => (String(bg).includes(',') ? `linear-gradient(90deg,#${String(bg).split(',').join(',#')})` : '#' + bg);
  function filaXL(cols, alto, celdas) {
    let h = `<tr${alto ? ` style="height:${alto}pt"` : ''}>`; let salto = 0;
    cols.forEach((col) => {
      if (salto > 0) { salto--; return; }
      const x = celdas[col];
      if (!x) { h += '<td></td>'; return; }
      salto = (x.s || 1) - 1;
      h += `<td${x.s > 1 ? ` colspan="${x.s}"` : ''}${x.k ? ` class="${x.k}"` : ''}${x.bg ? ` style="background:${fondo(x.bg)}"` : ''}${x.r ? ` data-r="${x.r}"` : ''}${x.title ? ` title="${U.esc(x.title)}"` : ''}>${x.v ?? ''}</td>`;
    });
    return h + '</tr>';
  }
  const colgroup = (anchos) => `<colgroup>${anchos.map((w) => `<col style="width:${Math.round(w * 7.6 + 5)}px">`).join('')}</colgroup>`;
  const guion = (v, dec) => (Math.abs(Number(v) || 0) < 0.0005 ? '-' : U.num(v, dec));
  S.xl = { c, filaXL, colgroup, guion, fondo };

  /* Arma las hojas de un día (Arq. General D., Salidas y Retornos, P. Financiera, Cuadre IVA) con el formato de la planilla.
     x: {fecha, cierre, datos, arqueos, facturado}. soloLectura: todas las casillas bloqueadas (libro del mes).
     Devuelve { hojas, bloques, calc0, leer(root), pintar(root) }; pintar calcula y escribe los valores dentro de root. */
  function libroDia(x, soloLectura, opts) {
    opts = opts || {};
    const fecha = x.fecha;
    const datos = x.datos;
    const corr = x.correcciones || {};
    datos.boletas = datos.boletas || {}; datos.salidas = datos.salidas || {}; datos.pos = datos.pos || {}; datos.otros = datos.otros || {};
    // Arq. General D. central: no hay "cerrar el día"; admin y supervisor corrigen cualquier celda y lo corregido se queda
    const cerrado = false;
    const editable = !soloLectura && S.srv.esGestor();
    const dis = editable ? '' : 'disabled';
    const roB = dis;
    const P = S.planilla;
    const calc0 = S.srv.calcularCierre(fecha, datos, x.arqueos, x.facturado);
    const bloques = P.bloques(datos.mangueras, S.cat.productos, calc0.grupos);
    // Como el Excel: el diésel siempre muestra DISPENSER No. 2 (en cero si la estación no lo tiene en el catálogo)
    bloques.forEach((bl) => { if (bl.grupo === 'diesel' && bl.disps.length === 1) bl.disps.push({ disp: '—', n: 2, fijo: true, mangueras: [{ etiqueta: 'MANG-1', i: -1, fijo: true }, { etiqueta: 'MANG-2', i: -1, fijo: true }] }); });
    // Como el Excel: lecturas y litros 0,000 (sin miles); montos #.##0,00
    const fmt = (v, dec) => (v === '' || v === null || v === undefined ? '' : dec === 2 ? U.num(v, 2) : Number(v).toFixed(dec).replace('.', ','));
    const esCorr = (k) => !!(corr[k] && !C.vacio(corr[k].valor));
    const tituloC = (k, auto) => { const q = corr[k]; if (!esCorr(k)) return auto || ''; return `Corregido por ${q.por || ''}${q.en ? ' el ' + U.fechaHora(q.en) : ''}. Automático: ${auto || '—'}. Borra la casilla para volver al automático.`; };
    const kc = (k) => (esCorr(k) ? ' corr' : '');
    // Casilla corregible: data-c = clave de la corrección; data-ant = valor que se mostraba
    const inC = (k, v, dec, extra) => `<input class="xl-in" type="text" inputmode="decimal" autocomplete="off" data-c="${k}" data-ant="${vInp(v)}" ${extra || ''} value="${fmt(v, dec)}" ${dis}>`;
    const opcionales = opts.opcionales || [];
    const grupos = bloques.map((b) => b.grupo);
    const corto = P.nombreCorto(S.cat.estacion && S.cat.estacion.nombre);
    const vInp = (v) => U.esc(v === null || v === undefined ? '' : v);
    const prodPorId = Object.fromEntries(S.cat.productos.map((p) => [p.id, p]));
    const arqLiquidos = x.arqueos.filter((a) => grupos.includes((prodPorId[a.producto_id] || {}).grupo_deposito));
    const cortes = P.cortesDelDia(arqLiquidos);
    const boleta = (g) => (datos.boletas[g] = datos.boletas[g] || {});
    const inNum = (attrs, v, d = dis) => `<input class="xl-in" type="text" inputmode="decimal" autocomplete="off" ${attrs} value="${vInp(v)}" ${d}>`;

    // ---------- Hoja "Arq. General D." ----------
    let a = '';
    const A = (alto, celdas) => (a += filaXL(COLS_ARQ, alto, celdas));
    A(18, { C: c('ARQ. GENERAL DIARIO', 'b c s11', { s: 2 }), E: c('FECHA:', 'b d s12'), F: c(U.fecha(fecha), 'b d t s14', { bg: 'FFFF99' }) });
    bloques.forEach((bl, ib) => {
      const F = P.BLOQUE[bl.grupo];
      bl.disps.forEach((d, idx) => {
        const lab = { A: c(F.disp + d.n, 'b', { s: 2, title: 'Dispenser ' + d.disp }) };
        if (ib === 0 && idx === 0) lab.C = c('EE.SS. ' + U.esc(corto), 'c s11', { s: 3 });
        A(16.5, lab);
        if (idx === 0) A(18, { A: c(F.producto, 'b c t s11', { bg: F.cab, s: 2 }), C: c(F.inicio, 'b c t s12', { bg: F.cab }), D: c('FINAL', 'b c t s12', { bg: F.cab }), E: c('LITROS', 'b c t s12', { bg: F.cabLitros }), F: c('MONTO', 'b c t s12', { bg: F.cab }) });
        const color = F.lecturas[idx % F.lecturas.length];
        d.mangueras.forEach((m) => {
          if (m.fijo) { A(18, { A: c(m.etiqueta, 'c t s12', { s: 2 }), C: c('0', 'd t s14', { bg: color }), D: c('0', 'd t s14', { bg: color }), E: c('0,000', 'd t s14'), F: c('0,00', 'd t s14') }); return; }
          const kI = C.claveManguera(m.producto_id, m.disp, m.lado, 'ini'), kF = C.claveManguera(m.producto_id, m.disp, m.lado, 'fin');
          const auto = m.auto || {};
          A(18, {
            A: c(m.etiqueta, 'c t s12', { s: 2, title: `${m.disp}-${m.lado}` }),
            C: c(inC(kI, m.ini, 3, `data-mi="${m.i}" data-mk="ini"`), 't s14 xc' + kc(kI), { bg: color, title: tituloC(kI, C.vacio(auto.ini) ? 'sin lectura' : 'FINAL del día anterior: ' + fmt(auto.ini, 3)) }),
            D: c(inC(kF, m.fin, 3, `data-mi="${m.i}" data-mk="fin"`), 't s14 xc' + kc(kF), { bg: color, title: tituloC(kF, C.vacio(auto.fin) ? 'sin arqueos este día' : 'FINAL del último arqueo del día: ' + fmt(auto.fin, 3)) }),
            E: c('', 'd t s14', { r: `ml-${m.i}` }), F: c('', 'd t s14', { r: `mm-${m.i}` }),
          });
        });
        A(18.75, { D: c(F.parcial + d.n, 'b d s11'), E: c('', 'b d s14 dd', { r: `pl-${bl.grupo}-${idx}` }), F: c('', 'b d s14 dd', { r: `pm-${bl.grupo}-${idx}` }),
          G: idx === bl.disps.length - 1 ? c('DIF. PRECIO INT.', 's9 bl2') : null });
      });
      A(19.5, { D: c(F.total + bl.disps.map((d) => d.n).join('+'), 'b d s12'), E: c('', 'b d s14 dd', { bg: F.totalBg, r: `tl-${bl.grupo}` }),
        F: c('', 'b d s14 dd', { bg: F.totalBg, r: `tm-${bl.grupo}` }), G: c('', 'b c s12 bl2', { r: `dif-${bl.grupo}`, title: 'Diferencial de precio internacional / referencial' }) });
    });
    // Salidas sin cobro
    A(13.5, {});
    const cabS = (t) => c(t, 'b c m s8 md w', { bg: 'FFFFCC' });
    const filaCab = { A: c('PRODUCTO', 'b c m s9 md', { bg: 'FFFFCC' }), F: c('MONTO Bs.', 'b c m s9 md', { bg: 'FFFFCC', title: 'Litros que no se cobran en efectivo × precio (no incluye precio internacional ni referencial)' }) };
    P.SALIDAS_ARQ.forEach((s, i) => (filaCab['BCDE'[i]] = cabS(s.t)));
    const opcCols = P.SALIDAS_OPC.filter((s) => opcionales.includes(s.k));
    opcCols.forEach((s, i) => (filaCab['GHI'[i]] = cabS(s.t)));
    A(30, filaCab);
    const autoSal = ((datos.auto || {}).salidas) || {};
    bloques.forEach((bl) => {
      const F = P.BLOQUE[bl.grupo];
      const sal = (datos.salidas[bl.grupo] = datos.salidas[bl.grupo] || {});
      const referencial = S.cat.productos.some((p) => p.grupo_deposito === bl.grupo && p.referencial);
      const celdaS = (s) => {
        if (s.k === 'refLitros' && !referencial) return c('-', 'c t s12');
        const k = `s|${bl.grupo}|${s.k}`; const au = (autoSal[bl.grupo] || {})[s.k];
        return c(inC(k, sal[s.k] ?? 0, 3, `data-sg="${bl.grupo}" data-sk="${s.k}"`), 't s12 xc' + kc(k), { title: tituloC(k, 'Según arqueos: ' + fmt(au || 0, 3) + ' L') });
      };
      const f = { A: c(F.corto, 't s12', { bg: F.salida }), F: c('', 'b d t s14', { bg: 'B9CDE5', r: `sm-${bl.grupo}` }) };
      P.SALIDAS_ARQ.forEach((s, i) => (f['BCDE'[i]] = celdaS(s)));
      opcCols.forEach((s, i) => (f['GHI'[i]] = celdaS(s)));
      A(18.75, f);
    });
    if (editable && opcCols.length < P.SALIDAS_OPC.length) A(15, { G: c(`<button type="button" class="enlace" data-agregar-col>+ Agregar ${P.SALIDAS_OPC.filter((s) => !opcionales.includes(s.k)).map((s) => ({ post_pago: 'Post-pago', muestras: 'Muestras ANH', refLitros: 'Precio referencial' })[s.k]).join(', ')}</button>`, 's9', { s: 5 }) });
    A(18.75, { D: c('TOTAL VENTA Bs.', 'b d s11', { s: 2 }), F: c('', 'b d md s14', { r: 'tot-venta' }) });
    A(12.75, {});
    A(15.75, { C: c('DIFERENCIA', 'd s12'), D: c('', 'd md s12', { r: 'dif-arq' }), E: c('DIFERENCIA ENTRE EFECTIVO CONTADO Y DEPÓSITOS', 'b s8 w', { s: 2 }) });
    A(15.75, { C: c('ARQUEO PARA DEPOSITO AL BANCO', 'b c s9 bbm', { s: 3 }) });
    A(13.5, { A: c('MONEDA Bs.', 'b c md', { bg: 'FFFF99', s: 3 }), D: c('CORTES Bs.', 'b c md', { bg: 'FFFF99' }), E: c('CANTIDAD Bs.', 'b c md', { bg: 'FFFF99' }), F: c('IMPORTE Bs.', 'b c md', { bg: 'FFFF99' }) });
    S.DENOMS.forEach((d) => A(12.75, { A: c(d >= 10 ? 'BILLETES' : 'MONEDA', 't', { s: 3 }), D: c(U.num(d, 2), 'b d t'), E: c(U.entero(cortes[d]), 'd t'), F: c(U.num(cortes[d] * d, 2), 'd t') }));
    A(18.75, { B: c('TOTAL DE ARQUEO DIARIO POR VENTA DE COMBUSTIBLES EN Bs.', 'b d', { s: 4 }), F: c(U.num(S.DENOMS.reduce((s, d) => s + cortes[d] * d, 0), 2), 'd md s14', { bg: 'FFFF00' }) });
    A(13.7, {});
    // Depósitos: cuentas de la estación (Configuración → Cuentas bancarias para depósitos)
    P.textosCuentas(S.cat.estacion).forEach((t) => A(18, { A: c(U.esc(t), 'b s11 dd', { bg: 'FFFFCC', s: 6 }) }));
    A(30, { A: c('CONCEPTO', 'b c m s10 dd', { bg: 'FFFFCC', s: 3 }), D: c('FECHA DEP.', 'b c m s10 dd', { bg: 'FFFFCC' }), E: c('No. COMPROBANTE', 'b c m s10 dd', { bg: 'FFFFCC' }),
      F: c('TOTAL DEPOSITOS', 'b c m s9 dd', { bg: 'FFFFCC' }), G: c('OTROS INGRESOS', 'b c m s8 w dd', { bg: 'FFFF00', title: 'Redondeo a favor (monto a depositar − monto)' }),
      H: c('FECHA ATC', 'b c m w t cal'), I: c('MONTO ATC', 'b c m w t cal', { title: 'Cobros POS / tarjeta de los arqueos del día' }), J: c('FECHA DEP', 'b c m w t cal'), K: c('MONTO DEP', 'b c m w t cal') });
    bloques.forEach((bl) => {
      const F = P.BLOQUE[bl.grupo]; const bo = boleta(bl.grupo);
      const g = bl.grupo; const pc = calc0.porGrupo[g] || {};
      const kPos = `pos|${g}`, kOtr = `otros|${g}`, kBF = `b|${g}|fecha`, kBN = `b|${g}|numero`;
      A(19.5, { A: c(F.deposito, 'b s11 dd', { s: 3 }),
        D: c(`<input class="xl-in c" type="date" data-c="${kBF}" data-ant="${vInp(bo.fecha)}" data-bg="${g}" data-bk="fecha" value="${vInp(bo.fecha)}" ${roB}>`, 'b c dd xc s11' + kc(kBF)),
        E: c(`<input class="xl-in c" data-c="${kBN}" data-ant="${vInp(bo.numero)}" data-bg="${g}" data-bk="numero" value="${vInp(bo.numero)}" placeholder="${editable ? 'N.º boleta' : ''}" ${roB}>`, 'b c dd xc s11' + kc(kBN)),
        F: c('', 'b d s14 dd', { bg: 'EBF1DE', r: `dep-${g}` }),
        G: c(inC(kOtr, pc.otros, 2, `data-og="${g}"`), 'b d s14 dd xc' + kc(kOtr), { bg: 'FFFF99', title: tituloC(kOtr, 'Redondeo: ' + fmt(pc.redondeo || 0, 2)) }),
        H: c(U.fecha(fecha), 'b c t'),
        I: c(inC(kPos, datos.pos[g] ?? 0, 2, `data-pg="${g}"`), 'b d t xc' + kc(kPos), { title: tituloC(kPos, 'POS de los arqueos: ' + fmt(((datos.auto || {}).pos || {})[g] || 0, 2)) }),
        J: c('', 'b c t', { r: `fd-${g}` }), K: c('', 'b d t', { r: `md-${g}` }) });
    });
    A(21, { F: c('', 'b d s14 dd', { bg: 'FFFF00', r: 'tot-dep' }), I: c('', 'b c s14 dd', { s: 3, r: 'tot-atc' }) });
    const hojaArq = `<table class="xl">${colgroup(P.ANCHOS_ARQ)}<tbody>${a}</tbody></table>`;

    // ---------- Hoja "P. Financiera" (una fila por producto) ----------
    let f = '';
    const Fi = (alto, celdas) => (f += filaXL(COLS_FIN, alto, celdas));
    Fi(25.5, { A: c(U.esc(P.nombreLargo(S.cat.estacion && S.cat.estacion.nombre)), 'b c m s20', { s: 18 }) });
    Fi(15.75, { A: c('PLANILLA CORRESPONDIENTE AL MES DE', 'b d s12', { s: 11 }), L: c(P.mesDe(fecha), 'b s12', { s: 7 }) });
    const sigla = bloques.length === 1 ? P.BLOQUE[bloques[0].grupo].sigla : 'D.O. / G.E.';
    const cabF = {};
    P.cabFinanciera(sigla).forEach((t, i) => (cabF[COLS_FIN[i]] = c(t, 'b i c m w t', { bg: i < 12 ? '93CDDD' : 'B9CDE5' })));
    Fi(84, cabF);
    const NUM3 = ['D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'], NUM2 = ['L', 'M', 'P', 'S'];
    bloques.forEach((bl) => {
      const g = bl.grupo; const F = P.BLOQUE[g]; const bo = boleta(g);
      const fila = { A: c(F.codigo, 't'), B: c(U.esc(corto), 't'), C: c(U.fecha(fecha).replace(/\/(\d{2})(\d{2})$/, '/$2'), 'c t'),
        N: c('', 't', { r: `fin-N-${g}` }), O: c('', 'c t', { r: `fin-O-${g}` }),
        Q: c(`<input class="xl-in" data-c="b|${g}|numero_intl" data-ant="${vInp(bo.numero_intl)}" data-bg="${g}" data-bk="numero_intl" value="${vInp(bo.numero_intl)}" ${roB}>`, 't xc'),
        R: c(`<input class="xl-in c" type="date" data-c="b|${g}|fecha_intl" data-ant="${vInp(bo.fecha_intl)}" data-bg="${g}" data-bk="fecha_intl" value="${vInp(bo.fecha_intl)}" ${roB}>`, 't xc') };
      [...NUM3, ...NUM2].forEach((col) => (fila[col] = c('', 'd t', { r: `fin-${col}-${g}` })));
      fila.J = c(inC(`s|${g}|instructivo`, (datos.salidas[g] || {}).instructivo ?? 0, 3, `data-sg="${g}" data-sk="instructivo"`), 't xc' + kc(`s|${g}|instructivo`), { title: tituloC(`s|${g}|instructivo`, 'Volumen con instructivo escrito de la DNES') });
      Fi(15, fila);
    });
    const tot = { A: c('TOTALES', 'b t', { s: 3, bg: 'D9D9D9' }) };
    [...NUM3, ...NUM2, 'N', 'O', 'Q', 'R'].forEach((col) => (tot[col] = c('', 'b d t', { bg: 'D9D9D9', r: NUM3.includes(col) || NUM2.includes(col) ? `fin-${col}-tot` : undefined })));
    if (bloques.length > 1) Fi(15, tot);
    const hojaFin = `<table class="xl fin">${colgroup(P.ANCHOS_FIN)}<tbody>${f}</tbody></table>`;

    // ---------- Hoja "SALIDAS Y RETORNOS" (fila del día) ----------
    const COLS_SYR = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    let y = '';
    const Y = (alto, celdas) => (y += filaXL(COLS_SYR, alto, celdas));
    const nombreEst = U.esc(P.nombreLargo(S.cat.estacion && S.cat.estacion.nombre).replace('ESTACIÓN', 'ESTACION'));
    Y(15.75, { A: c(nombreEst, 'b c s12 ar', { s: 26 }) });
    Y(15.75, { A: c('CONSUMO PROPIO Y PRUEBAS MANGUERA', 'b c s12 ar', { s: 26 }) });
    Y(15.75, { A: c(P.mesDe(fecha), 'b c s12 ar', { s: 26 }) });
    Y(15.75, { A: c('(Expresado en Litros)', 'b c s12 ar', { s: 26 }) });
    const az = (t, s, bg) => c(t, 'b c m w s7 md bco', { s, bg: bg || '333399' });
    Y(30, { A: az('FECHA', 1), B: az('No. DEL VALE', 1), C: az('PRUEBAS MANGUERA CON RETORNO A TANQUE (Lts.)', 12), P: az('No. DEL VALE', 1), Q: az('DESCRIPCION DE LA ENTREGA', 1), R: az('SALIDA DE COMBUSTIBLE SIN RETORNO (Lts.)', 9, '558ED5') });
    Y(24, { A: az('', 1), B: az('', 1), C: az('CALIBRACION IBMETRO', 3), F: az('VERIFICACION ANH', 3), I: az('EMPRESAS DE SERVICIO', 3), L: az('TOTAL LITROS.', 3), P: az('', 1), Q: az('', 1), R: az('MUESTRAS ANH', 3, '77933C'), U: az('CONSUMO PROPIO YPFB', 3), X: az('TOTAL LITROS.', 3) });
    const f9 = {};
    Object.entries(P.SYR_FILA9).forEach(([col, g]) => (f9[col] = c(P.SYR[g].t, 'b c m s8 md ar', { bg: P.SYR[g].bg })));
    Y(15, f9);
    const fd = { A: c(U.fecha(fecha), 'c m t', { bg: 'FFFFCC' }), B: c('-', 'c t'), P: c('-', 'c t s9'), Q: c('C. PROPIO - P. ANTICIPADO', 't s9') };
    Object.entries(P.SYR).forEach(([g, k]) => {
      const activo = grupos.includes(g);
      const sal = activo ? (datos.salidas[g] = datos.salidas[g] || {}) : {};
      const inp = (key, tit) => { if (!activo) return c('', 'd t'); const k = `s|${g}|${key}`; return c(inC(k, sal[key] ?? 0, 3, `data-sg="${g}" data-sk="${key}"`), 't xc' + kc(k), { bg: 'FFFFFF', title: tituloC(k, tit) }); };
      fd[k.cal] = c('', 'd t', { r: activo ? `syr-cal-${g}` : undefined, title: 'Viene de PRUEBAS MANGUERA del Arq. General D.' });
      fd[k.ver] = inp('verificacion', 'Verificación ANH (con retorno a tanque)');
      fd[k.emp] = inp('empresas', 'Empresas de servicio (con retorno a tanque)');
      fd[k.totR] = c('', 'b d t s8', { bg: 'FFFFCC', r: activo ? `syr-tr-${g}` : undefined });
      fd[k.mue] = inp('muestras', 'Muestras que se lleva la ANH (sin retorno)');
      fd[k.con] = c('', 'd t', { r: activo ? `syr-con-${g}` : undefined, title: 'Viene de CONSUMO PROPIO del Arq. General D.' });
      fd[k.totS] = c('', 'b d t s8', { bg: 'FFFFCC', r: activo ? `syr-ts-${g}` : undefined });
    });
    Y(16.5, fd);
    const hojaSyr = `<table class="xl syr">${colgroup(P.ANCHOS_SYR)}<tbody>${y}</tbody></table>
      <p class="ayuda">Las pruebas de manguera y el consumo propio se escriben en la pestaña Arq. General D. Aquí se anotan la verificación ANH, las empresas de servicio y las muestras de la ANH.</p>`;

    // ---------- Cuadre IVA ----------
    datos.pagos_anticipados = datos.pagos_anticipados || {};
    const pgatLibro = (x.facturado || {}).pgat || {};
    const hojaIva = `<table class="xl">${colgroup([16, 20, 20, 20, 20, 16])}<tbody>
      ${filaXL('ABCDEF'.split(''), 30, { A: c('PRODUCTO', 'b c m md', { bg: 'FFFFCC' }), B: c('FACTURADO SEGÚN LIBRO DE VENTAS (Bs)', 'b c m w md', { bg: 'FFFFCC' }), C: c('VENTA SEGÚN P. FINANCIERA, SIN RESTAR POST PAGO (Bs)', 'b c m w md', { bg: 'FFFFCC' }), D: c('EFECTIVO DEPOSITADO POR PRECIO INTERNACIONAL (Bs)', 'b c m w md', { bg: 'FFFFCC' }), E: c('PAGO ANTICIPADO FACTURADO ESTE DÍA (Bs)', 'b c m w md', { bg: 'FFFFCC', title: 'Si un cliente pagó por adelantado este día, el libro de ventas trae esa factura; anótala aquí para que no salga como diferencia' }), F: c('DIFERENCIA', 'b c m md', { bg: 'FFFFCC' }) })}
      ${bloques.map((bl) => filaXL('ABCDEF'.split(''), 18, { A: c(P.BLOQUE[bl.grupo].corto, 'b t s11', { bg: P.BLOQUE[bl.grupo].salida }), B: c('', 'd t s11', { r: `iva-f-${bl.grupo}` }), C: c('', 'd t s11', { r: `iva-m-${bl.grupo}` }), D: c('', 'd t s11', { r: `iva-p-${bl.grupo}` }), E: c(inNum(`data-c="pa|${bl.grupo}" data-ant="${vInp(datos.pagos_anticipados[bl.grupo] ?? '')}" data-pa="${bl.grupo}" title="${pgatLibro[bl.grupo] != null ? 'Detectado en el libro de ventas (facturas PGAT): ' + U.num(pgatLibro[bl.grupo], 2) + '. Corrígelo solo si hace falta.' : 'Pago anticipado facturado este día (Bs)'}"`, datos.pagos_anticipados[bl.grupo] ?? pgatLibro[bl.grupo] ?? ''), 't xc s11'), F: c('', 'b d t s11', { r: `iva-d-${bl.grupo}` }) })).join('')}
      </tbody></table>
      <p class="ayuda">Diferencia = facturado − venta (total efectivo de P. Financiera más el post pago, que también se factura) − depositado por precio internacional − pago anticipado facturado ese día. Los vales de pre-pago, el consumo propio y las calibraciones no generan factura en Hydra; el pago anticipado sí se factura el día en que el cliente paga, por eso se anota aparte. Debe dar 0.</p>`;

    const $$ = (root, sel) => Array.from(root.querySelectorAll(sel));
    function leer(root) {
      $$(root, '[data-mi]').forEach((el) => { const v = C.numMano(el.value); datos.mangueras[Number(el.dataset.mi)][el.dataset.mk] = el.value.trim() === '' || Number.isNaN(v) ? '' : v; });
      $$(root, '[data-sg]').forEach((el) => ((datos.salidas[el.dataset.sg] = datos.salidas[el.dataset.sg] || {})[el.dataset.sk] = el.value === '' ? 0 : (Number.isNaN(C.numMano(el.value)) ? 0 : C.numMano(el.value))));
      $$(root, '[data-bg]').forEach((el) => (boleta(el.dataset.bg)[el.dataset.bk] = el.value.trim()));
      $$(root, '[data-pg]').forEach((el) => (datos.pos[el.dataset.pg] = C.numMano(el.value)));
      $$(root, '[data-og]').forEach((el) => (datos.otros[el.dataset.og] = el.value.trim() === '' ? null : C.numMano(el.value)));
      $$(root, '[data-pa]').forEach((el) => { datos.pagos_anticipados = datos.pagos_anticipados || {}; if (el.value.trim() === '') delete datos.pagos_anticipados[el.dataset.pa]; else datos.pagos_anticipados[el.dataset.pa] = C.n(el.value); });
      return datos;
    }
    const pon0 = (root, r, txt, cls) => { const el = root.querySelector(`[data-r="${r}"]`); if (!el) return; el.textContent = txt; el.classList.remove('mal', 'bien'); if (cls) el.classList.add(cls); };
    function pintar(root) {
      const pon = (r, txt, cls) => pon0(root, r, txt, cls);
      const r = S.srv.calcularCierre(fecha, leer(root), x.arqueos, x.facturado);
      r.mangueras.forEach((m, i) => {
        pon(`ml-${i}`, m.invalida ? '⚠ Final menor' : m.completa ? U.num(m.litros, 3) : '', m.invalida ? 'mal' : '');
        pon(`mm-${i}`, m.completa ? U.num(m.monto, 2) : '');
      });
      let totVenta = 0, totDep = 0, totPos = 0, totEfe = 0;
      const sumFin = {};
      bloques.forEach((bl) => {
        const g = bl.grupo; const p = r.porGrupo[g]; if (!p) return;
        bl.disps.forEach((d, idx) => {
          const ms = d.mangueras.map((m) => r.mangueras[m.i]).filter(Boolean);
          pon(`pl-${g}-${idx}`, U.num(ms.reduce((s, m) => s + m.litros, 0), 3));
          pon(`pm-${g}-${idx}`, U.num(ms.reduce((s, m) => s + m.monto, 0), 2));
        });
        pon(`tl-${g}`, U.num(p.total, 3)); pon(`tm-${g}`, U.num(C.r2(p.total * p.precio), 2));
        pon(`dif-${g}`, guion(p.diferencial, 2));
        const montoSal = C.r2(p.totalSalidas * p.precio);
        pon(`sm-${g}`, U.num(montoSal, 2));
        const bo = boleta(g);
        pon(`dep-${g}`, U.num(p.deposito, 2));
        pon(`fd-${g}`, bo.fecha ? U.fecha(bo.fecha) : '-'); pon(`md-${g}`, U.num(p.efectivo, 2));
        totVenta += C.r2(p.total * p.precio) - montoSal; totDep += p.deposito; totPos += p.pos; totEfe += p.efectivo;
        const conRetorno = (Number(p.salidas.calibracion) || 0) + (Number(p.salidas.verificacion) || 0) + (Number(p.salidas.empresas) || 0);
        pon(`syr-cal-${g}`, guion(p.salidas.calibracion, 2)); pon(`syr-con-${g}`, guion(p.salidas.consumo, 2));
        pon(`syr-tr-${g}`, guion(conRetorno, 2)); pon(`syr-ts-${g}`, guion((Number(p.salidas.muestras) || 0) + (Number(p.salidas.consumo) || 0), 2));
        const vals = { D: p.total, E: conRetorno, F: p.salidas.muestras, G: p.salidas.consumo, H: p.salidas.post_pago, I: p.salidas.anticipado, J: p.salidas.instructivo, K: p.vendido, L: p.monto, M: p.deposito, P: p.diferencial, S: p.redondeo };
        Object.entries(vals).forEach(([col, v]) => { pon(`fin-${col}-${g}`, guion(v, 'LMPSH'.includes(col) ? 2 : 3)); sumFin[col] = (sumFin[col] || 0) + (Number(v) || 0); });
        pon(`fin-N-${g}`, bo.numero || ''); pon(`fin-O-${g}`, bo.fecha ? U.fecha(bo.fecha) : '-');
        pon(`iva-f-${g}`, p.facturado == null ? 'Sin importar' : U.num(p.facturado, 2)); pon(`iva-m-${g}`, U.num(p.ventaIva, 2)); pon(`iva-p-${g}`, guion(p.diferencial, 2));
        pon(`iva-d-${g}`, p.difIva == null ? '—' : U.num(p.difIva, 2), p.difIva == null ? '' : Math.abs(p.difIva) >= 0.01 ? 'mal' : 'bien');
      });
      Object.entries(sumFin).forEach(([col, v]) => pon(`fin-${col}-tot`, guion(v, 'LMPSH'.includes(col) ? 2 : 3)));
      pon('tot-venta', U.num(totVenta, 2)); pon('tot-dep', U.num(totDep, 2)); pon('tot-atc', U.num(totPos + totEfe, 2));
      const contado = S.DENOMS.reduce((s, d) => s + cortes[d] * d, 0);
      const difArq = C.r2(contado - totEfe);
      pon('dif-arq', U.num(difArq, 2), Math.abs(difArq) >= 0.01 ? 'mal' : 'bien');
      return { r, v: C.validarCierre(r) };
    }
    return { hojas: { arq: hojaArq, syr: hojaSyr, fin: hojaFin, iva: hojaIva }, bloques, calc0, arqLiquidos, leer, pintar, cerrado };
  }
  S.libroDia = libroDia;

  // Guarda la corrección de una casilla (data-c) al salir de ella; luego vuelve a dibujar la pantalla en el mismo lugar
  S.activarCorrecciones = (root) => {
    let pendientes = 0;
    // Redibuja (para encadenar el INICIO del día siguiente y los totales) solo cuando no queda nada guardándose
    // y el usuario no está escribiendo en otra casilla; si lo está, espera a que salga de ella.
    const redibujar = async () => {
      if (pendientes) return;
      const act = document.activeElement;
      if (act && root.contains(act) && act.matches('input[data-c]')) { act.addEventListener('blur', () => setTimeout(redibujar, 60), { once: true }); return; }
      const y = window.scrollY; await S.mostrar(); window.scrollTo(0, y);
    };
    root.addEventListener('change', async (e) => {
      const el = e.target.closest('[data-c]');
      if (!el) return;
      const caja = el.closest('[data-fecha]');
      if (!caja) return;
      pendientes++;
      try {
        await S.srv.corregirCelda(caja.dataset.fecha, el.dataset.c, el.value, el.dataset.ant === '' ? null : el.dataset.ant);
        S.hayCambios = false;
        el.dataset.ant = el.value;
        U.toast(el.value.trim() === '' ? 'Volvió al valor automático.' : 'Corrección guardada.');
      } catch (err) { U.toast(err.message, 'error'); }
      pendientes--;
      redibujar();
    });
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-agregar-col]');
      if (!b) return;
      sessionStorage.setItem('saes_arq_opc', '1');
      const y = window.scrollY; S.mostrar().then(() => window.scrollTo(0, y));
    });
  };
  // Columnas opcionales (POST-PAGO, MUESTRAS ANH, PRECIO REFERENCIAL) que se muestran en un grupo de días
  S.opcionalesArq = (dias) => {
    if (sessionStorage.getItem('saes_arq_opc')) return S.planilla.SALIDAS_OPC.map((s) => s.k);
    return S.planilla.SALIDAS_OPC.map((s) => s.k).filter((k) => dias.some((d) => Object.values((d && d.armado && d.armado.salidas) || {}).some((sal) => C.n(sal[k]) !== 0)));
  };

  // =============== Un día: Arq. General D., Salidas y Retornos, P. Financiera y Cuadre IVA ===============
  V.cierre = async (cont, fecha) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) { S.ir('cierres'); return; }
    if (!(await tablasListas())) { cont.innerHTML = '<h1>Arqueo general diario</h1>' + avisoMigracion; return; }
    const R = await S.srv.cargarRango(fecha, fecha);
    const d = R.dias[fecha];
    const x = { fecha, cierre: d.cierre, datos: d.armado, correcciones: d.correcciones, arqueos: d.arqueos, facturado: d.facturado };
    const L = libroDia(x, false, { opcionales: S.opcionalesArq([d]) });
    const nCorr = Object.keys(d.correcciones || {}).length;
    const pendientesHtml = d.pendientes.length ? `<div class="aviso amarillo"><b>Hay ${d.pendientes.length} arqueo(s) de este día sin revisar.</b> Lo automático puede cambiar cuando se revisen.
      <details><summary>Ver cuáles</summary>${d.pendientes.map((q) => `${U.esc(q.turno)} · ${U.esc(S.srv.nombreProducto(q.producto_id))} · ${U.esc(q.operador_nombre)} (${S.ESTADOS[q.estado].t})`).join('<br>')}</details></div>` : '';
    const fact = Object.entries(d.facturado || {}).filter(([g]) => g !== 'pgat');
    const ventasHtml = fact.length ? `<p class="ayuda">Libro de ventas importado: ${fact.map(([g, v]) => `${nombreGrupo(g)} ${U.bs(v)}`).join(' · ')}.</p>` : '<div class="aviso azul">Todavía no se importó el libro de ventas de este día: el cuadre IVA queda sin comparar.</div>';
    cont.innerHTML = `
      <div class="titulo-pag"><h1>Arqueo general diario · ${U.fecha(fecha)}</h1>
        <div class="acciones"><a class="btn" href="#/cierre/${U.sumarDias(fecha, -1)}">◀ Día anterior</a>${fecha < U.hoy() ? `<a class="btn" href="#/cierre/${U.sumarDias(fecha, 1)}">Día siguiente ▶</a>` : ''}<a class="btn" href="#/consolidado?hoja=arq&mes=${mesDe(fecha)}">Ver el mes</a></div></div>
      <p>${d.arqueos.length} arqueo(s) del día · ${nCorr ? `${nCorr} casilla(s) corregida(s)` : 'todo automático'}</p>
      ${pendientesHtml}${ventasHtml}
      <div class="acciones"><label class="btn">📥 Importar libro de ventas (Hydra)<input type="file" accept=".xlsx,.xls" id="libro" hidden></label><button id="exp-dia">Exportar a Excel</button></div>
      <p class="ayuda">Todo se llena solo con los arqueos de los operadores: el INICIO es el FINAL del día anterior. ${S.srv.esGestor() ? 'Para corregir, escribe en la casilla y sal de ella: se guarda sola y queda marcada con una esquina roja. Borra la casilla para volver al valor automático. Tus correcciones no cambian los arqueos de los operadores.' : ''}</p>
      <div class="libro-xl">
        <div class="pestanas-xl" role="tablist">
          <button type="button" class="activa" data-hoja="arq">Arq. General D.</button><button type="button" data-hoja="syr">Salidas y Retornos</button><button type="button" data-hoja="fin">P. Financiera</button><button type="button" data-hoja="iva">Cuadre IVA</button>
        </div>
        <div data-fecha="${fecha}">
          <div class="hoja-xl" data-hoja-c="arq">${L.hojas.arq}</div>
          <div class="hoja-xl" data-hoja-c="syr" hidden>${L.hojas.syr}</div>
          <div class="hoja-xl" data-hoja-c="fin" hidden>${L.hojas.fin}</div>
          <div class="hoja-xl" data-hoja-c="iva" hidden>${L.hojas.iva}</div>
        </div>
      </div>
      <section class="tarjeta"><div class="aviso amarillo" data-r="avisos" hidden></div></section>`;
    const $$ = (q) => Array.from(cont.querySelectorAll(q));
    $$('.pestanas-xl button').forEach((bt) => (bt.onclick = () => {
      $$('.pestanas-xl button').forEach((o) => o.classList.toggle('activa', o === bt));
      $$('[data-hoja-c]').forEach((h) => (h.hidden = h.dataset.hojaC !== bt.dataset.hoja));
    }));
    const pintar = () => {
      const { v } = L.pintar(cont);
      const av = cont.querySelector('[data-r="avisos"]');
      const lista = [...v.errores, ...v.avisos];
      av.hidden = !lista.length; av.innerHTML = lista.map(U.esc).join('<br>');
      av.parentElement.hidden = !lista.length;
    };
    cont.addEventListener('input', pintar);
    pintar();
    S.activarCorrecciones(cont);
    U.$('#exp-dia', cont).onclick = () => S.exportarCierresExcel(`SAES_arqueo_general_${fecha}.xlsx`, [S.srv.cierreParaExcel(d)], S.cat.productos, S.cat.estacion.nombre, { [fecha]: L.arqLiquidos });
    U.$('#libro', cont).onchange = async (e) => { if (await importarLibro(e.target)) S.mostrar(); };
  };
})();
