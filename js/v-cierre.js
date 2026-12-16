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
    const [cierres, ventas, arqs] = await Promise.all([
      S.db.listar('cierres_diarios', { desde: { fecha: desde }, hasta: { fecha: hasta }, orden: [['fecha', 'asc']] }),
      S.db.listar('ventas_facturadas', { desde: { fecha: desde }, hasta: { fecha: hasta } }),
      S.db.listar('arqueos', { desde: { fecha: desde }, hasta: { fecha: hasta } }),
    ]);
    const dias = U.diasEntre(desde, hasta < U.hoy() ? hasta : U.hoy()).reverse();
    const filas = dias.map((f) => {
      const c = cierres.find((x) => x.fecha === f);
      const v = ventas.filter((x) => x.fecha === f);
      const a = arqs.filter((x) => x.fecha === f);
      const difs = c ? Object.values((c.calculo && c.calculo.porGrupo) || {}).filter((x) => x.difIva != null && Math.abs(x.difIva) >= 0.01) : [];
      return { fecha: f, c, v, a, difs, _attr: `data-ir="cierre/${f}" class="clic"` };
    });
    cont.innerHTML = `<div class="titulo-pag"><h1>Arqueo general diario</h1>
        <div class="acciones"><label class="btn">📥 Importar libro de ventas (Hydra)<input type="file" accept=".xlsx,.xls" id="libro" hidden></label>
        <a class="btn" href="#/consolidado?hoja=arq&mes=${mes}">Ver el mes o un rango como en el Excel</a>
        <button id="exp" ${cierres.length ? '' : 'disabled'}>Exportar mes a Excel</button></div></div>
      <form class="filtros tarjeta" id="f-mes"><label class="campo"><span>Mes</span><input type="month" name="mes" value="${mes}"></label><button class="primario">Ver</button>
        <label class="campo"><span>Abrir un día</span><input type="date" name="dia" max="${U.hoy()}"></label><button type="button" id="abrir">Abrir</button></form>
      <p class="ayuda">Cada día se cierra con las lecturas de las 0:00 y las ventas por fecha de factura. Los arqueos de los operadores siguen siendo por turno.</p>
      <section class="tarjeta">${U.tabla([
        { t: 'Fecha', f: (x) => U.fecha(x.fecha) },
        { t: 'Arqueos', num: 1, f: (x) => x.a.length },
        { t: 'Libro de ventas', f: (x) => (x.v.length ? '<span class="etiqueta verde">Importado</span>' : '<span class="etiqueta gris">Falta</span>') },
        { t: 'Cierre', f: (x) => (!x.c ? '<span class="etiqueta gris">Sin abrir</span>' : x.c.estado === 'cerrado' ? '<span class="etiqueta verde">Cerrado</span>' : '<span class="etiqueta amarillo">Borrador</span>') },
        { t: 'Monto a depositar', num: 1, f: (x) => (x.c ? U.bs(x.c.deposito_total) : '—') },
        { t: 'Cuadre con facturas', f: (x) => (!x.c ? '—' : x.difs.length ? `<span class="etiqueta rojo">Diferencia ${x.difs.map((d) => nombreGrupo(d.grupo) + ' ' + U.bs(d.difIva)).join(' · ')}</span>` : x.v.length ? '<span class="etiqueta verde">Cuadra</span>' : '—') },
      ], filas, { vacio: 'No hay días en este mes.' })}</section>`;
    S.activarFilasClic(cont);
    U.$('#f-mes', cont).onsubmit = (e) => { e.preventDefault(); S.ir('cierres?mes=' + e.target.mes.value); };
    U.$('#abrir', cont).onclick = () => { const d = U.$('#f-mes', cont).dia.value; if (d) S.ir('cierre/' + d); else U.toast('Elige una fecha.', 'error'); };
    U.$('#libro', cont).onchange = async (e) => { if (await importarLibro(e.target)) S.mostrar(); };
    U.$('#exp', cont).onclick = () => {
      const porFecha = {};
      arqs.filter((a) => a.estado !== 'borrador').forEach((a) => (porFecha[a.fecha] = porFecha[a.fecha] || []).push(a));
      S.exportarCierresExcel(`SAES_arqueo_general_${mes}.xlsx`, cierres, S.cat.productos, S.cat.estacion.nombre, porFecha);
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
  function libroDia(x, soloLectura) {
    const fecha = x.fecha;
    const datos = x.datos;
    datos.boletas = datos.boletas || {};
    const cerrado = x.cierre && x.cierre.estado === 'cerrado';
    const dis = cerrado || soloLectura ? 'disabled' : '';
    const roB = soloLectura ? 'disabled' : '';
    const P = S.planilla;
    const calc0 = S.srv.calcularCierre(fecha, datos, x.arqueos, x.facturado);
    const bloques = P.bloques(datos.mangueras, S.cat.productos, calc0.grupos);
    const grupos = bloques.map((b) => b.grupo);
    const corto = P.nombreCorto(S.cat.estacion && S.cat.estacion.nombre);
    const vInp = (v) => U.esc(v === null || v === undefined ? '' : v);
    const prodPorId = Object.fromEntries(S.cat.productos.map((p) => [p.id, p]));
    const arqLiquidos = x.arqueos.filter((a) => grupos.includes((prodPorId[a.producto_id] || {}).grupo_deposito));
    const cortes = P.cortesDelDia(arqLiquidos);
    const boleta = (g) => (datos.boletas[g] = datos.boletas[g] || {});
    // Lecturas con 3 decimales, como en la planilla (24748236.643); el valor guardado no cambia
    const lect3 = (v) => (v === '' || v == null || !isFinite(Number(v)) ? v : Number(v).toFixed(3));
    const inNum = (attrs, v, d = dis) => `<input class="xl-in" type="number" step="0.001" inputmode="decimal" ${attrs} value="${vInp(v)}" ${d}>`;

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
        d.mangueras.forEach((m) => A(18, {
          A: c(m.etiqueta, 'c t s12', { s: 2, title: `${m.disp}-${m.lado}` }),
          C: c(inNum(`data-mi="${m.i}" data-mk="ini" title="${U.esc(m.origenIni || '')}"`, lect3(m.ini)), 't s12 xc', { bg: color }),
          D: c(inNum(`data-mi="${m.i}" data-mk="fin" title="${U.esc(m.origenFin || '')}"`, lect3(m.fin)), 't s12 xc', { bg: color }),
          E: c('', 'd t s14', { r: `ml-${m.i}` }), F: c('', 'd t s14', { r: `mm-${m.i}` }),
        }));
        A(18.75, { D: c(F.parcial + d.n, 'b d s11'), E: c('', 'b d s14 dd', { r: `pl-${bl.grupo}-${idx}` }), F: c('', 'b d s14 dd', { r: `pm-${bl.grupo}-${idx}` }),
          G: idx === bl.disps.length - 1 ? c('DIF. PRECIO INT.', 's9 bl2') : null });
      });
      A(19.5, { D: c(F.total + bl.disps.map((d) => d.n).join('+'), 'b d s12'), E: c('', 'b d s14 dd', { bg: F.totalBg, r: `tl-${bl.grupo}` }),
        F: c('', 'b d s14 dd', { bg: F.totalBg, r: `tm-${bl.grupo}` }), G: c('', 'b c s12 bl2', { r: `dif-${bl.grupo}`, title: 'Diferencial de precio internacional / referencial' }) });
    });
    // Salidas sin cobro
    A(13.5, {});
    const cabS = (t) => c(t, 'b c m s8 md w', { bg: 'FFFFCC' });
    const filaCab = { A: c('PRODUCTO', 'b c m s9 md', { bg: 'FFFFCC' }), F: c('MONTO Bs.', 'b c m s9 md', { bg: 'FFFFCC' }) };
    P.SALIDAS_ARQ.forEach((s, i) => (filaCab['BCDE'[i]] = cabS(s.t)));
    A(30, filaCab);
    bloques.forEach((bl) => {
      const F = P.BLOQUE[bl.grupo];
      const sal = (datos.salidas[bl.grupo] = datos.salidas[bl.grupo] || {});
      const sug = calc0.porGrupo[bl.grupo].sugerido;
      const celdaS = (s) => c(inNum(`min="0" data-sg="${bl.grupo}" data-sk="${s.k}" title="${sug[s.k] !== undefined ? 'Según arqueos: ' + U.num(sug[s.k], 3) + ' L' : ''}"`, sal[s.k] ?? 0), 't s12 xc');
      const f = { A: c(F.corto, 't s12', { bg: F.salida }), F: c('', 'b d t s14', { bg: 'B9CDE5', r: `sm-${bl.grupo}` }) };
      P.SALIDAS_ARQ.forEach((s, i) => (f['BCDE'[i]] = celdaS(s)));
      A(18.75, f);
    });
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
      A(19.5, { A: c(F.deposito, 'b s11 dd', { s: 3 }),
        D: c(`<input class="xl-in c" type="date" data-bg="${bl.grupo}" data-bk="fecha" value="${vInp(bo.fecha)}" ${roB}>`, 'b c dd xc s11'),
        E: c(`<input class="xl-in c" data-bg="${bl.grupo}" data-bk="numero" value="${vInp(bo.numero)}" placeholder="${soloLectura ? '' : 'N.º boleta'}" ${roB}>`, 'b c dd xc s11'),
        F: c('', 'b d s14 dd', { bg: 'EBF1DE', r: `dep-${bl.grupo}` }), G: c('', 'b d s14 dd', { bg: 'FFFF99', r: `red-${bl.grupo}` }),
        H: c(U.fecha(fecha), 'b c t'), I: c('', 'b d t', { r: `pos-${bl.grupo}` }), J: c('', 'b c t', { r: `fd-${bl.grupo}` }), K: c('', 'b d t', { r: `md-${bl.grupo}` }) });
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
        Q: c(`<input class="xl-in" data-bg="${g}" data-bk="numero_intl" value="${vInp(bo.numero_intl)}" ${roB}>`, 't xc'),
        R: c(`<input class="xl-in c" type="date" data-bg="${g}" data-bk="fecha_intl" value="${vInp(bo.fecha_intl)}" ${roB}>`, 't xc') };
      [...NUM3, ...NUM2].forEach((col) => (fila[col] = c('', 'd t', { r: `fin-${col}-${g}` })));
      fila.J = c(inNum(`min="0" data-sg="${g}" data-sk="instructivo" title="Volumen con instructivo escrito de la DNES"`, (datos.salidas[g] || {}).instructivo ?? 0), 't xc');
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
      const inp = (key, tit) => (activo ? c(inNum(`min="0" data-sg="${g}" data-sk="${key}" title="${tit}"`, sal[key] ?? 0), 't xc', { bg: 'FFFFFF' }) : c('', 'd t'));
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
      ${bloques.map((bl) => filaXL('ABCDEF'.split(''), 18, { A: c(P.BLOQUE[bl.grupo].corto, 'b t s11', { bg: P.BLOQUE[bl.grupo].salida }), B: c('', 'd t s11', { r: `iva-f-${bl.grupo}` }), C: c('', 'd t s11', { r: `iva-m-${bl.grupo}` }), D: c('', 'd t s11', { r: `iva-p-${bl.grupo}` }), E: c(inNum(`min="0" data-pa="${bl.grupo}" title="${pgatLibro[bl.grupo] != null ? 'Detectado en el libro de ventas (facturas PGAT): ' + U.num(pgatLibro[bl.grupo], 2) + '. Corrígelo solo si hace falta.' : 'Pago anticipado facturado este día (Bs)'}"`, datos.pagos_anticipados[bl.grupo] ?? pgatLibro[bl.grupo] ?? ''), 't xc s11'), F: c('', 'b d t s11', { r: `iva-d-${bl.grupo}` }) })).join('')}
      </tbody></table>
      <p class="ayuda">Diferencia = facturado − venta (total efectivo de P. Financiera más el post pago, que también se factura) − depositado por precio internacional − pago anticipado facturado ese día. Los vales de pre-pago, el consumo propio y las calibraciones no generan factura en Hydra; el pago anticipado sí se factura el día en que el cliente paga, por eso se anota aparte. Debe dar 0.</p>`;

    const $$ = (root, sel) => Array.from(root.querySelectorAll(sel));
    function leer(root) {
      $$(root, '[data-mi]').forEach((el) => (datos.mangueras[Number(el.dataset.mi)][el.dataset.mk] = el.value));
      $$(root, '[data-sg]').forEach((el) => ((datos.salidas[el.dataset.sg] = datos.salidas[el.dataset.sg] || {})[el.dataset.sk] = el.value === '' ? 0 : C.n(el.value)));
      $$(root, '[data-bg]').forEach((el) => (boleta(el.dataset.bg)[el.dataset.bk] = el.value.trim()));
      $$(root, '[data-pa]').forEach((el) => { datos.pagos_anticipados = datos.pagos_anticipados || {}; const lib = ((x.facturado || {}).pgat || {})[el.dataset.pa]; if (el.value === '' && lib == null) delete datos.pagos_anticipados[el.dataset.pa]; else if (el.value !== '' && lib != null && C.n(el.value) === C.n(lib)) delete datos.pagos_anticipados[el.dataset.pa]; else datos.pagos_anticipados[el.dataset.pa] = el.value === '' ? 0 : C.n(el.value); });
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
        const montoSal = C.r2(P.SALIDAS_ARQ.reduce((t, k) => t + (Number(p.salidas[k.k]) || 0), 0) * p.precio);
        pon(`sm-${g}`, U.num(montoSal, 2));
        const bo = boleta(g);
        pon(`dep-${g}`, U.num(p.deposito, 2)); pon(`red-${g}`, guion(p.redondeo, 2));
        pon(`pos-${g}`, guion(p.pos, 2)); pon(`fd-${g}`, bo.fecha ? U.fecha(bo.fecha) : '-'); pon(`md-${g}`, U.num(p.efectivo, 2));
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

  V.cierre = async (cont, fecha) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) { S.ir('cierres'); return; }
    if (!(await tablasListas())) { cont.innerHTML = '<h1>Arqueo general diario</h1>' + avisoMigracion; return; }
    const x = await S.srv.cargarCierre(fecha);
    const L = libroDia(x, false);
    const { bloques, calc0, arqLiquidos, cerrado } = L;
    const pendientesHtml = x.pendientes.length ? `<div class="aviso amarillo"><b>Hay ${x.pendientes.length} arqueo(s) de este día sin revisar.</b> El POS y las sugerencias pueden cambiar.
      <details><summary>Ver cuáles</summary>${x.pendientes.map((q) => `${U.esc(q.turno)} · ${U.esc(S.srv.nombreProducto(q.producto_id))} · ${U.esc(q.operador_nombre)} (${S.ESTADOS[q.estado].t})`).join('<br>')}</details></div>` : '';
    const ventasHtml = x.ventas.length ? `<p class="ayuda">Libro de ventas importado: ${x.ventas.map((v) => `${nombreGrupo(v.grupo)} ${U.bs(v.importe)} (${v.facturas} facturas${C.n(v.pago_anticipado) ? `, incluye ${U.bs(v.pago_anticipado)} de pago anticipado PGAT` : ''})`).join(' · ')}.</p>` : '<div class="aviso azul">Todavía no se importó el libro de ventas de este día. Puedes cerrar igual, pero sin el cuadre con lo facturado.</div>';
    const sugerencias = bloques.map((bl) => { const s = calc0.porGrupo[bl.grupo].sugerido; const partes = [];
      if (s.calibracion) partes.push(`calibración ${U.num(s.calibracion, 3)}`); if (s.muestras) partes.push(`muestras ANH ${U.num(s.muestras, 3)}`);
      if (s.consumo) partes.push(`consumo propio ${U.num(s.consumo, 3)}`); if (s.vales) partes.push(`vales / prepago ${U.num(s.vales, 3)} (repártelos en post pago o pre pago)`);
      return partes.length ? `${nombreGrupo(bl.grupo)}: ${partes.join(', ')} L` : ''; }).filter(Boolean);

    cont.innerHTML = `
      <div class="titulo-pag"><h1>Arqueo general diario · ${U.fecha(fecha)}</h1>
        <div class="acciones"><a class="btn" href="#/cierre/${U.sumarDias(fecha, -1)}">◀ Día anterior</a>${fecha < U.hoy() ? `<a class="btn" href="#/cierre/${U.sumarDias(fecha, 1)}">Día siguiente ▶</a>` : ''}<a class="btn" href="#/cierres?mes=${mesDe(fecha)}">Ver el mes</a></div></div>
      <p>${!x.cierre ? '<span class="etiqueta gris">Sin guardar</span>' : cerrado ? `<span class="etiqueta verde">Cerrado</span> por ${U.esc(x.cierre.cerrado_por_nombre || '')} · ${U.fechaHora(x.cierre.cerrado_en)}` : '<span class="etiqueta amarillo">Borrador</span>'}
        · ${x.arqueos.length} arqueo(s) del día</p>
      ${pendientesHtml}${ventasHtml}
      <div class="acciones"><label class="btn">📥 Importar libro de ventas (Hydra)<input type="file" accept=".xlsx,.xls" id="libro" hidden></label></div>
      <p class="ayuda">Escribe en las casillas de color las lecturas de las 0:00 de cada manguera y, abajo, las salidas sin cobro en litros. Toca o pasa el mouse sobre una lectura para ver de dónde salió.${sugerencias.length ? '<br>Según los arqueos de los operadores: ' + U.esc(sugerencias.join(' · ')) + '.' : ''}</p>
      <div class="libro-xl">
        <div class="pestanas-xl" role="tablist">
          <button type="button" class="activa" data-hoja="arq">Arq. General D.</button><button type="button" data-hoja="syr">Salidas y Retornos</button><button type="button" data-hoja="fin">P. Financiera</button><button type="button" data-hoja="iva">Cuadre IVA</button>
        </div>
        <div class="hoja-xl" data-hoja-c="arq">${L.hojas.arq}</div>
        <div class="hoja-xl" data-hoja-c="syr" hidden>${L.hojas.syr}</div>
        <div class="hoja-xl" data-hoja-c="fin" hidden>${L.hojas.fin}</div>
        <div class="hoja-xl" data-hoja-c="iva" hidden>${L.hojas.iva}</div>
      </div>
      <section class="tarjeta"><div class="aviso amarillo" data-r="avisos" hidden></div><div class="aviso rojo" data-r="errores" hidden></div>
        <label class="campo"><span>Observación</span><textarea rows="2" id="obs">${U.esc((x.cierre && x.cierre.observacion) || '')}</textarea></label>
        <div class="acciones">
          ${cerrado ? '<button id="guardar-boletas" class="primario">Guardar boletas y observación</button><button id="reabrir" class="peligro">Reabrir el día</button>'
                    : '<button id="guardar">Guardar borrador</button><button id="cerrar" class="primario">Cerrar el día</button>'}
          <button id="exp-dia" ${x.cierre ? '' : 'disabled title="Guarda el cierre primero"'}>Exportar a Excel</button>
        </div></section>`;

    const $ = (s) => cont.querySelector(s);
    const $$ = (s) => Array.from(cont.querySelectorAll(s));
    $$('.pestanas-xl button').forEach((bt) => (bt.onclick = () => {
      $$('.pestanas-xl button').forEach((o) => o.classList.toggle('activa', o === bt));
      $$('[data-hoja-c]').forEach((h) => (h.hidden = h.dataset.hojaC !== bt.dataset.hoja));
    }));
    const pintar = () => {
      const res = L.pintar(cont);
      const v = res.v;
      const av = $('[data-r="avisos"]'), er = $('[data-r="errores"]');
      av.hidden = !v.avisos.length; av.innerHTML = v.avisos.map(U.esc).join('<br>');
      er.hidden = cerrado || !v.errores.length; er.innerHTML = '<b>Para cerrar el día falta:</b><br>' + v.errores.map(U.esc).join('<br>');
      return res;
    };
    cont.addEventListener('input', () => { if (!cerrado) S.hayCambios = true; pintar(); });
    pintar();

    const guardar = async (estado, motivo) => {
      try {
        await S.srv.guardarCierre({ fecha, cierre: x.cierre, datos: L.leer(cont), arqueos: x.arqueos, facturado: x.facturado, observacion: $('#obs').value.trim(), estado, motivo });
        S.hayCambios = false; U.toast(estado === 'cerrado' && !cerrado ? 'Día cerrado.' : 'Cierre guardado.'); S.mostrar();
      } catch (e) { U.toast(e.message, 'error'); }
    };
    const b = (id, fn) => { const el = $('#' + id); if (el) el.onclick = fn; };
    b('guardar', () => guardar('borrador', x.cierre ? 'Cierre diario actualizado' : 'Cierre diario creado'));
    b('cerrar', async () => {
      const { v } = pintar();
      if (v.errores.length) { U.toast('Completa los datos marcados en rojo antes de cerrar.', 'error'); return; }
      if (v.avisos.length && !(await U.confirmar('Cerrar con avisos', v.avisos.map(U.esc).join('<br>') + '<br><br>¿Cerrar el día de todos modos?', 'Cerrar el día'))) return;
      guardar('cerrado', 'Día cerrado');
    });
    b('guardar-boletas', () => guardar('cerrado', 'Boletas de depósito actualizadas'));
    b('reabrir', async () => {
      const motivo = await U.pedirTexto('Reabrir el día', 'Motivo (queda en la auditoría)');
      if (motivo) guardar('borrador', 'Día reabierto: ' + motivo);
    });
    b('exp-dia', () => S.exportarCierresExcel(`SAES_arqueo_general_${fecha}.xlsx`, [x.cierre], S.cat.productos, S.cat.estacion.nombre, { [fecha]: arqLiquidos }));
    U.$('#libro', cont).onchange = async (e) => { if (await importarLibro(e.target)) S.mostrar(); };
  };
})();
