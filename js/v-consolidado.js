/* SAES · Consolidado de líquidos: el libro del mes con sus hojas en el mismo orden de pestañas que el Excel
   "Consolidado ES Mariscal Sucre". Se elige el mes y la hoja en un desplegable. Todas las hojas salen de
   Arq. General D., armada en vivo con los arqueos de los operadores y las correcciones de admin/supervisor. */
(function () {
  const S = window.SAES; const U = S.u; const C = S.calc;
  const V = (S.vistas = S.vistas || {});
  const mesDe = (iso) => String(iso).slice(0, 7);

  // Hojas visibles del Consolidado, en el orden de las pestañas (sin las ocultas ni las de sustancias controladas).
  // listo: ya se ve en el sistema. paso: en qué paso del plan llega. color: color de la pestaña en el Excel.
  const HOJAS = [
    { id: 'ro', t: 'RO Int.', n: 'Recibo oficial de ventas internacionales', rango: true, color: 'FF0000', listo: true },
    { id: 'ejemplo', t: 'ejemplo', n: 'Recibo oficial de ventas nacionales', rango: true, color: 'FF0000', listo: true },
    { id: 'arq', t: 'Arq. General D.', n: 'Arqueo general diario', rango: true, listo: true },
    { id: 'analitico', t: 'ANALITICO', n: 'Resumen acumulado del mes', rango: true, listo: true },
    { id: 'arqcaja', t: 'ARQ. CAJA', n: 'Arqueo de caja diario', rango: true, listo: true },
    { id: 'vta', t: 'VTA. PREC. INT.', n: 'Cuadro de venta a precio internacional', color: 'FFFF00', listo: true },
    { id: 'postpagos', t: 'POST PAGOS', n: 'Despachos a crédito', listo: true },
    { id: 'hoja1', t: 'Hoja1', n: 'Libro de ventas IVA', paso: 5, d: 'El libro de ventas IVA descargado de Hydra, tal cual.' },
    { id: 'fin-diesel', t: 'P. Financiera DO', n: 'Planilla financiera de diésel oil', color: '1F497D', listo: true },
    { id: 'fin-gasolina', t: 'P. Financiera GE', n: 'Planilla financiera de gasolina especial', color: 'FF0000', listo: true },
    { id: 'fin-gnv', t: 'P. Financiera GNV', n: 'Planilla financiera de GNV', color: '92D050', listo: true },
    { id: 'movdo', t: 'Mov.Diesel', n: 'Movimiento de diésel', color: '002060', paso: 3, d: 'Movimiento del diésel: recepciones de cisternas, ventas, saldo contable, mermas y demasías.' },
    { id: 'mddo', t: 'MD - DO', n: 'Formato YPFB movimiento de diésel', color: '4F81BD', paso: 3, d: 'Formato YPFB «Movimiento de Diésel»: saldo, ingresos, egresos, varillaje, agua, mermas y demasías de cada día.' },
    { id: 'movge', t: 'Mov. Gasolina', n: 'Movimiento de gasolina', color: 'C00000', paso: 3, d: 'Movimiento de la gasolina: recepciones de cisternas, ventas, saldo contable, mermas y demasías.' },
    { id: 'mdge', t: 'MD - GE', n: 'Formato YPFB movimiento de gasolina', color: 'FF0000', paso: 3, d: 'Formato YPFB «Movimiento de Gasolina»: saldo, ingresos, egresos, varillaje, agua, mermas y demasías de cada día.' },
    { id: 'movgnv', t: 'Mov.Gnv', n: 'Movimiento de GNV', color: '92D050', paso: 3, d: 'Movimiento del GNV (en BAR), sin recepciones.' },
    { id: 'consolidado', t: 'CONSOLIDADO', n: 'Resumen de cada día del mes', color: '008000', listo: true },
    { id: 'metters', t: 'METTERS DI-GE-GNV', n: 'Lecturas de medidores, todos los productos', color: 'FFFF00', listo: true },
    { id: 'metter-diesel', t: 'METTER DI', n: 'Lecturas de medidores de diésel', color: '558ED5', listo: true },
    { id: 'metter-gasolina', t: 'METTER GE', n: 'Lecturas de medidores de gasolina', color: 'D99694', listo: true },
    { id: 'metter-gnv', t: 'METTER GNV', n: 'Lecturas de medidores de GNV', color: '92D050', listo: true },
    { id: 'syr', t: 'SALIDAS Y RETORNOS', n: 'Salidas y retornos a tanque', listo: true },
    { id: 'consumo', t: 'CONSUMO PROPIO (TODO)', n: 'Vales de consumo propio', color: '00B050', listo: true },
    { id: 'anticipado', t: 'RESUMEN PAGO ANTICIPADO', n: 'Entregas y saldo del pago anticipado', listo: true },
    { id: 'vales', t: 'VALES - PRE-PAGO', n: 'Vales de pre-pago de clientes', color: '00B050', listo: true },
    { id: 'mpdo', t: 'MOV.PRODUCT. DIESEL', n: 'Detalle del movimiento de diésel', color: 'DCE6F2', paso: 3, d: 'Detalle del movimiento del diésel: ingresos, egresos, variación, saldo final y ventas por máquina y manguera.' },
    { id: 'mpge', t: 'MOV.PRODUCT. GASOLINA', n: 'Detalle del movimiento de gasolina', color: 'F2DCDB', paso: 3, d: 'Detalle del movimiento de la gasolina: ingresos, egresos, variación, saldo final y ventas por máquina y manguera.' },
    { id: 'anhge', t: 'ANH GASOLINA', n: 'Reporte mensual ANH de gasolina', paso: 3, d: 'Reporte mensual para la ANH de la gasolina: saldos, recepciones, ventas y lecturas de totalizadores.' },
    { id: 'anhdo', t: 'ANH DIESEL', n: 'Reporte mensual ANH de diésel', paso: 3, d: 'Reporte mensual para la ANH del diésel: saldos, recepciones, ventas y lecturas de totalizadores.' },
    { id: 'precios', t: 'PRECIOS', n: 'Precios por fecha', listo: true },
  ];
  S.HOJAS_CONSOLIDADO = HOJAS;
  // Hojas como las configuró el administrador (Configuración → Hojas del Consolidado): orden, nombre, descripción y ocultas.
  // Sin configuración: orden y nombres de las pestañas del Excel. conOcultas: incluye las ocultas (para la pantalla de configuración).
  S.hojasMenu = (conOcultas) => {
    const cfg = ((S.cat && S.cat.estacion) || {}).menu_hojas || [];
    const porId = Object.fromEntries(HOJAS.map((h) => [h.id, h]));
    const lista = [];
    cfg.forEach((x) => { const h = x && porId[x.id]; if (h && !lista.some((y) => y.id === h.id)) lista.push({ ...h, t: (x.t || '').trim() || h.t, n: x.n != null ? String(x.n).trim() : h.n, oculta: !!x.oculta, tExcel: h.t, nExcel: h.n }); });
    HOJAS.forEach((h) => { if (!lista.some((y) => y.id === h.id)) lista.push({ ...h, oculta: false, tExcel: h.t, nExcel: h.n }); });
    return conOcultas ? lista : lista.filter((h) => !h.oculta);
  };
  const PASOS = { 2: 'el paso 2 (hojas que se calculan solas)', 3: 'el paso 3 (recepciones, tanques y varillaje)', 4: 'el paso 4 (vales, consumo propio, post pago y pago anticipado)', 5: 'el paso 5 (libro de ventas)' };

  // Colores de la hoja METTERS por producto: cabecera de máquina, cabecera de manguera y lecturas de cada manguera
  const MET = {
    diesel: { maq: 'FFFFFF,558ED5', mang: 'FFFFFF,92D050', lect: ['DBEEF4', 'DCE6F2', 'DBEEF3', 'DCE6F2'], tot: 'FFFFFF,4F81BD', titulo: 'DIESEL' },
    gasolina: { maq: 'FFFFFF,FF0000', mang: 'FFFFFF,FAC090', lect: ['D7E4BD', 'FCD5B5', 'D7E4BC', 'FCD5B4'], tot: 'FFFFFF,C00000', titulo: 'GASOLINA' },
    gnv: { maq: 'FFFF00', mang: 'FFFFFF,E6B9B8', lect: ['9FDFFF', 'E7FCA2', '9FDFFF', 'E7FCA2'], tot: 'E7FCA2', titulo: 'GNV' },
  };
  const ORDEN_TOT = ['gnv', 'diesel', 'gasolina']; // columnas de totales AL, AM, AN

  // Cuadre IVA: apartado propio en la barra lateral (no es una pestaña del Excel); usa los mismos datos del Consolidado
  const HOJA_IVA = { id: 'iva', t: 'Cuadre IVA', n: 'IVA contra financiero, día por día (columnas Y a AN)', listo: true };
  const HOJA_LIBRO = { id: 'libro', t: 'Libro de ventas', n: 'Facturas de Hydra (columnas A a V)', rango: true, listo: true };
  V.cuadreIva = (cont) => V.consolidado(cont, true);
  V.consolidado = async (cont, soloIva) => {
    soloIva = soloIva === true;
    const HOJAS = soloIva ? [HOJA_LIBRO, HOJA_IVA] : S.hojasMenu();
    const base = soloIva ? 'cuadre-iva' : 'consolidado';
    let tablas = true;
    try { await S.db.listar('cierres_diarios', { limite: 1 }); } catch (e) { tablas = false; }
    if (!tablas) { cont.innerHTML = `<h1>${soloIva ? 'Cuadre IVA' : 'Consolidado de líquidos'}</h1><div class="aviso rojo"><b>Falta preparar la base de datos.</b> Ejecuta en Supabase el archivo <code>supabase/migracion_2026-12-07_cierre_diario.sql</code>.</div>`; return; }
    const q = S.query();
    const mes = /^\d{4}-\d{2}$/.test(q.mes || '') ? q.mes : mesDe(U.hoy());
    let hojaId = soloIva ? (q.hoja === 'libro' ? 'libro' : 'iva') : HOJAS.some((h) => h.id === q.hoja) ? q.hoja : (HOJAS.some((h) => h.id === 'arq') ? 'arq' : (HOJAS[0] || {}).id);
    const desde = mes + '-01', hasta = U.sumarDias(U.sumarDias(desde, 32).slice(0, 7) + '-01', -1);
    const [ventas, arqs] = await Promise.all([
      S.db.listar('ventas_facturadas', { desde: { fecha: desde }, hasta: { fecha: hasta } }),
      S.db.listar('arqueos', { desde: { fecha: desde }, hasta: { fecha: hasta } }),
    ]);
    // Vales (tabla nueva de la migración 2026-12-08): si aún no existe, las hojas avisan
    let vales = [], tablaVales = true;
    try { vales = await S.db.listar('vales', { desde: { fecha: desde }, hasta: { fecha: hasta } }); } catch (e) { tablaVales = false; }
    const P = S.planilla; const X = S.xl; const c = X.c;
    const dias = U.diasEntre(desde, hasta);
    // Rango de días para las hojas que en el Excel van una por día (recibos, arqueos, analítico)
    const enMes = (f) => (/^\d{4}-\d{2}-\d{2}$/.test(f || '') && f >= desde && f <= hasta ? f : null);
    let rDesde = enMes(q.desde) || desde, rHasta = enMes(q.hasta) || hasta;
    if (rHasta < rDesde) rHasta = rDesde;
    const diasRango = () => dias.filter((f) => f >= rDesde && f <= rHasta);
    const prodPorId = Object.fromEntries(S.cat.productos.map((p) => [p.id, p]));
    const estNombre = (S.cat.estacion && S.cat.estacion.nombre) || '';
    const corto = P.nombreCorto(estNombre);
    const tituloMes = P.mesDe(desde);

    // Datos de cada día: Arq. General D. armada en vivo (arqueos de los operadores + correcciones), la planilla central
    const R = await S.srv.cargarRango(desde, hasta);
    const dia = {};
    dias.forEach((f) => {
      const d = R.dias[f];
      if (!d || (!d.arqueos.length && !d.cierre)) return; // día sin movimiento: las hojas mensuales lo dejan en blanco
      dia[f] = { fecha: f, cierre: d.cierre, datos: d.armado, correcciones: d.correcciones, arqueos: d.arqueos, facturado: d.facturado, calc: d.calc, precios: d.precios };
    });
    const conCierre = dias.filter((f) => dia[f]);
    // Productos (grupos) que aparecen en el mes; si no hay cierres, los del catálogo
    const gruposMes = [];
    conCierre.forEach((f) => Object.keys(dia[f].calc.porGrupo || {}).forEach((g) => { if (!gruposMes.includes(g)) gruposMes.push(g); }));
    if (!gruposMes.length) S.cat.productos.filter((p) => p.tipo !== 'glp' && p.activo).forEach((p) => { if (!gruposMes.includes(p.grupo_deposito)) gruposMes.push(p.grupo_deposito); });
    gruposMes.sort((a, b) => P.ORDEN.indexOf(a) - P.ORDEN.indexOf(b));
    const fechaCorta = (f) => U.fecha(f).replace(/\/(\d{2})(\d{2})$/, '/$2');
    const num = (v, dec) => X.guion(v, dec);
    const vacioMes = conCierre.length ? '' : `<div class="aviso azul">Todavía no hay arqueos en ${U.esc(tituloMes.toLowerCase())}. Las hojas se llenan solas con los arqueos de los operadores.</div>`;

    // ---------- Arq. General D.: un bloque por día, como las 31 hojas apiladas del Excel (todas, aunque no tengan arqueos) ----------
    function hojaArq(lista, cual) {
      lista = lista || dias; cual = cual || 'arq';
      const opc = S.opcionalesArq(lista.map((f) => R.dias[f]));
      const editable = S.srv.esGestor();
      const partes = lista.map((f) => {
        const d = R.dias[f]; const n = Object.keys(d.correcciones || {}).length;
        return `<div class="dia-xl">${U.fecha(f)} · ${d.arqueos.length ? d.arqueos.length + ' arqueo(s)' : '<span class="etiqueta gris">Sin arqueos</span>'}${n ? ` · <span class="etiqueta amarillo">${n} corregida(s)</span>` : ''}</div><div class="bloque-arq" data-fecha="${f}"></div>`;
      });
      return {
        html: `${cual === 'iva' && editable ? '<div class="acciones"><label class="btn">📥 Importar libro de ventas (Hydra)<input type="file" accept=".xlsx,.xls" id="libro" hidden></label></div>' : ''}<p class="ayuda">${cual === 'iva' ? 'Un cuadro por día: lo facturado según el libro de ventas contra la venta de P. Financiera. Debe dar 0.' : 'Un bloque por día, como en la hoja del Excel. Todo sale solo de los arqueos de los operadores; el INICIO es el FINAL del día anterior.'}${editable ? ' Para corregir, escribe en la casilla y sal de ella: se guarda sola y queda con una esquina roja. Borra la casilla para volver al automático.' : ''}</p>${partes.join('')}`,
        despues: (raiz) => {
          lista.forEach((f) => {
            const d = R.dias[f]; const caja = raiz.querySelector(`[data-fecha="${f}"]`); if (!caja) return;
            const L = S.libroDia({ fecha: f, cierre: d.cierre, datos: U.copia(d.armado), correcciones: d.correcciones, arqueos: d.arqueos, facturado: d.facturado }, !editable, { opcionales: opc });
            caja.innerHTML = L.hojas[cual]; L.pintar(caja);
            caja.addEventListener('input', () => L.pintar(caja));
          });
          if (editable && !raiz.dataset.corr) { raiz.dataset.corr = '1'; S.activarCorrecciones(raiz); }
          const libro = raiz.querySelector('#libro'); if (libro) libro.onchange = async (e) => { if (await S.importarLibro(e.target)) S.mostrar(); };
        },
      };
    }

    // ---------- P. Financiera DO / GE / GNV: una fila por día ----------
    const COLS_FIN = 'ABCDEFGHIJKLMNOPQRS'.split('');
    function hojaFin(g) {
      const F = P.BLOQUE[g];
      let h = '';
      const Fi = (alto, celdas) => (h += X.filaXL(COLS_FIN, alto, celdas));
      Fi(25.5, { A: c(U.esc(P.nombreLargo(estNombre)), 'b c m s20', { s: 19 }) });
      Fi(15.75, { A: c('PLANILLA CORRESPONDIENTE AL MES DE', 'b d s12', { s: 11 }), L: c(tituloMes, 'b s12', { s: 8 }) });
      const cab = {};
      P.cabFinanciera(F.sigla).forEach((t, i) => (cab[COLS_FIN[i]] = c(t, 'b i c m w t', { bg: i < 12 ? '93CDDD' : 'B9CDE5' })));
      Fi(84, cab);
      const NUM3 = ['D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'], NUM2 = ['L', 'M', 'P', 'S'];
      const tot = {};
      dias.forEach((f) => {
        const d = dia[f]; const p = d && d.calc.porGrupo[g];
        const fila = { A: c(F.codigo, 't'), B: c(U.esc(corto), 't'), C: c(fechaCorta(f), 'c t') };
        [...NUM3, ...NUM2, 'N', 'O', 'Q', 'R'].forEach((col) => (fila[col] = c('', 'd t')));
        if (p) {
          const s = p.salidas || {}; const bo = (d.datos.boletas || {})[g] || {};
          const vals = { D: p.total, E: (C.n(s.calibracion) + C.n(s.verificacion) + C.n(s.empresas)), F: s.muestras, G: s.consumo, H: s.post_pago, I: s.anticipado, J: s.instructivo,
            K: p.vendido, L: p.monto, M: p.deposito, P: p.diferencial, S: p.redondeo };
          Object.entries(vals).forEach(([col, v]) => { fila[col] = c(num(v, NUM2.includes(col) || col === 'H' ? 2 : 3), 'd t'); tot[col] = (tot[col] || 0) + C.n(v); });
          fila.N = c(U.esc(bo.numero || ''), 't'); fila.O = c(bo.fecha ? fechaCorta(bo.fecha) : '-', 'c t');
          fila.Q = c(U.esc(bo.numero_intl || ''), 't'); fila.R = c(bo.fecha_intl ? fechaCorta(bo.fecha_intl) : '', 'c t');
        }
        Fi(15, fila);
      });
      const filaTot = { A: c('TOTALES', 'b t', { s: 3, bg: 'D9D9D9' }) };
      [...NUM3, ...NUM2, 'N', 'O', 'Q', 'R'].forEach((col) => (filaTot[col] = c(tot[col] !== undefined ? num(tot[col], NUM2.includes(col) || col === 'H' ? 2 : 3) : '', 'b d t', { bg: 'D9D9D9' })));
      Fi(15, filaTot);
      return { html: vacioMes + `<table class="xl fin">${X.colgroup(P.ANCHOS_FIN)}<tbody>${h}</tbody></table>` };
    }

    // ---------- SALIDAS Y RETORNOS: una fila por día ----------
    function hojaSyr() {
      const COLS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
      let h = '';
      const Y = (alto, celdas) => (h += X.filaXL(COLS, alto, celdas));
      const nombreEst = U.esc(P.nombreLargo(estNombre).replace('ESTACIÓN', 'ESTACION'));
      [nombreEst, 'CONSUMO PROPIO Y PRUEBAS MANGUERA', tituloMes, '(Expresado en Litros)'].forEach((t) => Y(15.75, { A: c(t, 'b c s12 ar', { s: 26 }) }));
      const az = (t, s, bg) => c(t, 'b c m w s7 md bco', { s, bg: bg || '333399' });
      Y(30, { A: az('FECHA', 1), B: az('No. DEL VALE', 1), C: az('PRUEBAS MANGUERA CON RETORNO A TANQUE (Lts.)', 12), P: az('No. DEL VALE', 1), Q: az('DESCRIPCION DE LA ENTREGA', 1), R: az('SALIDA DE COMBUSTIBLE SIN RETORNO (Lts.)', 9, '558ED5') });
      Y(24, { A: az('', 1), B: az('', 1), C: az('CALIBRACION IBMETRO', 3), F: az('VERIFICACION ANH', 3), I: az('EMPRESAS DE SERVICIO', 3), L: az('TOTAL LITROS.', 3), P: az('', 1), Q: az('', 1), R: az('MUESTRAS ANH', 3, '77933C'), U: az('CONSUMO PROPIO YPFB', 3), X: az('TOTAL LITROS.', 3) });
      const f9 = {};
      Object.entries(P.SYR_FILA9).forEach(([col, g]) => (f9[col] = c(P.SYR[g].t, 'b c m s8 md ar', { bg: P.SYR[g].bg })));
      Y(15, f9);
      const tot = {};
      dias.forEach((f) => {
        const d = dia[f];
        const fila = { A: c(U.fecha(f), 'c m t', { bg: 'FFFFCC' }), B: c('-', 'c t'), P: c('-', 'c t s9'), Q: c('C. PROPIO - P. ANTICIPADO', 't s9') };
        Object.entries(P.SYR).forEach(([g, k]) => {
          const p = d && d.calc.porGrupo[g]; const s = (p && p.salidas) || {};
          const v = { cal: s.calibracion, ver: s.verificacion, emp: s.empresas, mue: s.muestras, con: s.consumo };
          v.totR = C.n(v.cal) + C.n(v.ver) + C.n(v.emp); v.totS = C.n(v.mue) + C.n(v.con);
          Object.entries(v).forEach(([kk, val]) => {
            const col = k[kk]; tot[col] = (tot[col] || 0) + C.n(val);
            fila[col] = c(p ? num(val, 2) : '', kk.startsWith('tot') ? 'b d t s8' : 'd t', kk.startsWith('tot') ? { bg: 'FFFFCC' } : undefined);
          });
        });
        Y(16.5, fila);
      });
      const ft = { A: c('TOTAL', 'b c t', { s: 2, bg: 'FFCC00' }) };
      Object.values(P.SYR).forEach((k) => ['cal', 'ver', 'emp', 'totR', 'mue', 'con', 'totS'].forEach((kk) => (ft[k[kk]] = c(num(tot[k[kk]], 2), 'b d t', { bg: 'FFFF00' }))));
      Y(16.5, ft);
      return { html: vacioMes + `<table class="xl syr">${X.colgroup(P.ANCHOS_SYR)}<tbody>${h}</tbody></table>` };
    }

    // ---------- METTERS: lecturas de las 0:00 por máquina y manguera ----------
    // Máquinas y mangueras de cada producto según el catálogo (las mismas que el cierre diario)
    function maquinas(g) {
      const mangs = [];
      S.cat.productos.filter((p) => p.grupo_deposito === g && p.tipo !== 'glp').sort((a, b) => (a.orden || 0) - (b.orden || 0))
        .forEach((p) => (p.dispensadores || []).forEach((d) => (d.mangueras || []).forEach((lado) => mangs.push({ producto_id: p.id, disp: d.id, lado }))));
      // mangueras guardadas en cierres que ya no estén en el catálogo
      conCierre.forEach((f) => dia[f].datos.mangueras.forEach((m) => {
        if ((prodPorId[m.producto_id] || {}).grupo_deposito === g && !mangs.some((x) => x.producto_id === m.producto_id && x.disp === m.disp && x.lado === m.lado)) mangs.push({ producto_id: m.producto_id, disp: m.disp, lado: m.lado });
      }));
      const bl = P.bloques(mangs, S.cat.productos, [g])[0];
      return bl ? bl.disps : [];
    }
    function hojaMetters(grupos, unaSola) {
      const estr = grupos.map((g) => ({ g, maqs: maquinas(g) })).filter((x) => x.maqs.length);
      if (!estr.length) return { html: '<div class="aviso azul">No hay máquinas de este producto en el catálogo.</div>' };
      const cols = ['A'];
      const col = (i) => { let s = ''; i += 1; while (i > 0) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };
      let n = 1;
      const mapa = []; // {g, maq, mang, ci (col inicial)}
      estr.forEach((e) => e.maqs.forEach((d, im) => d.mangueras.forEach((m, ih) => { mapa.push({ g: e.g, im, ih, m, ci: n }); n += 3; })));
      const totCols = (unaSola ? grupos : ORDEN_TOT.filter((g) => estr.some((e) => e.g === g))).map((g) => ({ g, ci: n++ }));
      for (let i = 1; i < n; i++) cols.push(col(i));
      const anchos = [12.3, ...mapa.flatMap(() => [13.9, 13.9, 11.9]), ...totCols.map(() => 13)];
      let h = '';
      const R = (alto, celdas) => (h += X.filaXL(cols, alto, celdas));
      const total = cols.length;
      R(18, { A: c(unaSola ? 'ESTACION DE SERVICIO ' + U.esc(corto) : `ESTACION DE SERVICIO "${U.esc(corto)}"`, 'b c s14', { s: total }) });
      R(18, { A: c('CONTROL DE METERS DE ' + tituloMes, 'b c s14', { s: total }) });
      R(18, { A: c('(Expresado en Litros)', 'b c s14', { s: total }) });
      R(13.5, {});
      // Fila 5: máquinas
      const f5 = { A: c('FECHA', 'b c m w md', { bg: 'FFFFFF,76933C' }) };
      estr.forEach((e) => e.maqs.forEach((d, im) => {
        const ini = mapa.find((x) => x.g === e.g && x.im === im).ci;
        const titulo = `MAQUINA ${im + 1} ${MET[e.g].titulo}${unaSola || e.g === 'gnv' ? '' : ' (WAYNE)'}`;
        f5[cols[ini]] = c(titulo, 'b c m md', { s: d.mangueras.length * 3, bg: MET[e.g].maq, title: 'Dispenser ' + d.disp });
      }));
      totCols.forEach((t) => (f5[cols[t.ci]] = c('TOTAL VOLUMEN ' + MET[t.g].titulo, 'b c m w md', { bg: MET[t.g].tot })));
      R(16, f5);
      const f6 = { A: c('', 'md', { bg: 'FFFFFF,76933C' }) };
      mapa.forEach((x) => (f6[cols[x.ci]] = c(unaSola ? 'MANGUERA ' + (x.ih + 1) : 'MANGUERA ' + x.m.lado, 'b c m md', { s: 3, bg: MET[x.g].mang })));
      totCols.forEach((t) => (f6[cols[t.ci]] = c('', 'md', { bg: MET[t.g].tot })));
      R(16, f6);
      const f7 = { A: c('', 'md', { bg: 'FFFFFF,76933C' }) };
      mapa.forEach((x) => ['Meter Inicial', 'Meter Final', 'Saldo Meter'].forEach((t, k) => (f7[cols[x.ci + k]] = c(t, 'b c m w md', { bg: MET[x.g].mang }))));
      totCols.forEach((t) => (f7[cols[t.ci]] = c('', 'md', { bg: MET[t.g].tot })));
      R(25.5, f7);
      const sumas = {};
      dias.forEach((f) => {
        const d = dia[f];
        const fila = { A: c(U.fecha(f), 't', unaSola ? { bg: 'FFC000' } : undefined) };
        const porG = {};
        mapa.forEach((x, i) => {
          const m = d && d.datos.mangueras.find((y) => y.producto_id === x.m.producto_id && y.disp === x.m.disp && y.lado === x.m.lado);
          const ok = m && !C.vacio(m.ini) && !C.vacio(m.fin);
          const saldo = ok ? Math.max(0, C.r3(C.n(m.fin) - C.n(m.ini))) : 0;
          const color = MET[x.g].lect[x.ih % 2 + (x.im % 2) * 2];
          fila[cols[x.ci]] = c(m && !C.vacio(m.ini) ? U.num(m.ini, 3) : '', 'd t', { bg: color });
          fila[cols[x.ci + 1]] = c(m && !C.vacio(m.fin) ? U.num(m.fin, 3) : '', 'd t', { bg: color });
          fila[cols[x.ci + 2]] = c(d ? U.num(saldo, 3) : '', 'b d t', { bg: 'FFFFCC' });
          sumas[i] = (sumas[i] || 0) + saldo; porG[x.g] = (porG[x.g] || 0) + saldo;
        });
        totCols.forEach((t) => { fila[cols[t.ci]] = c(d ? U.num(porG[t.g] || 0, 2) : '', 'b d t', { bg: 'CCFFFF' }); sumas['t' + t.g] = (sumas['t' + t.g] || 0) + (porG[t.g] || 0); });
        R(14, fila);
      });
      const ft = { A: c('', 't', { bg: 'FFC000' }) };
      mapa.forEach((x, i) => { ft[cols[x.ci]] = c('', 't', { bg: 'FFC000' }); ft[cols[x.ci + 1]] = c('', 't', { bg: 'FFC000' }); ft[cols[x.ci + 2]] = c(U.num(sumas[i] || 0, 2), 'b d t', { bg: 'FFC000' }); });
      totCols.forEach((t) => (ft[cols[t.ci]] = c(U.num(sumas['t' + t.g] || 0, 2), 'b d t', { bg: 'FFC000' })));
      R(15, ft);
      R(13.5, {});
      totCols.slice().sort((a, b) => P.ORDEN.indexOf(a.g) - P.ORDEN.indexOf(b.g)).forEach((t) => {
        R(16.5, { A: c('TOTAL VOLUMEN DE VENTAS ' + MET[t.g].titulo, 'b s12 md', { s: 5, bg: 'CCFFCC' }), F: c(U.num(sumas['t' + t.g] || 0, 2), 'b d s12 md', { s: 2, bg: 'CCFFCC' }) });
        R(13.5, {});
      });
      return { html: vacioMes + `<table class="xl">${X.colgroup(anchos)}<tbody>${h}</tbody></table>
        <p class="ayuda">Lecturas de las 0:00 de cada manguera, tal como se guardaron en el arqueo general de cada día.</p>` };
    }

    // ---------- VTA. PREC. INT.: venta a precio internacional, una fila por día ----------
    function hojaVta() {
      const COLS = 'ABCDEFGHIJKLMNOP'.split('');
      const anchos = [7, 12.29, 38.57, 10.14, 10.14, 11.29, 11.43, 11.57, 11.57, 14.57, 12, 12.29, 13.29, 10.57, 12.43, 24];
      const tabla = (gs, titulo, unidad) => {
        let h = '';
        const R = (alto, celdas) => (h += X.filaXL(COLS, alto, celdas));
        R(20.25, { A: c(U.esc(P.nombreLargo(estNombre).replace('ESTACIÓN', 'ESTACION')), 'b c s14', { s: 16 }) });
        R(18, { A: c(titulo, 'b c m s14', { s: 16 }) });
        R(18, { A: c(tituloMes, 'b c s14', { s: 16 }) });
        R(12.75, {});
        const v = (t, s, extra) => c(t, 'b c m w md', { bg: '92D050', s, ...(extra || {}) });
        const dos = gs.length === 2;
        R(20.25, { A: v('Nº'), B: v('FECHA'), C: v('Nº FACTURA'), D: v(unidad, gs.length), [dos ? 'F' : 'E']: v('PRECIO DIFERENCIAL', gs.length), [dos ? 'H' : 'F']: v('BOLIVIANOS', gs.length),
          J: v('VENTA NETA'), K: v('MONTO A DEPOSITAR', 2), M: v('MONTO DEPOSITADO'), N: v('DIFERENCIA'), O: v('FECHA DE DEPOSITO'), P: v('Nº DE DEPOSITO') });
        const sig = (g) => (g === 'diesel' ? 'DO' : g === 'gasolina' ? 'GE' : 'GNV');
        const f6 = { A: v(''), B: v(''), C: v(''), J: v(''), M: v(''), N: v(''), O: v(''), P: v('') };
        if (dos) { f6.D = v(sig(gs[0])); f6.E = v(sig(gs[1])); f6.F = v(sig(gs[0])); f6.G = v(sig(gs[1])); f6.H = v(sig(gs[0])); f6.I = v(sig(gs[1])); f6.K = v(sig(gs[0])); f6.L = v(sig(gs[1])); }
        else { f6.D = v(sig(gs[0])); f6.E = v(''); f6.F = v(sig(gs[0])); f6.G = v(''); f6.H = v(''); f6.I = v(''); f6.K = v(sig(gs[0]), 2); }
        R(15, f6);
        const tot = { D: 0, E: 0, H: 0, I: 0, J: 0, K: 0, L: 0, M: 0 };
        dias.forEach((f, i) => {
          const d = dia[f];
          const fila = { A: c(i + 1, 'c t'), B: c(U.fecha(f), 'c t', { bg: 'FFFF99' }), C: c('', 'c w t', { bg: 'FFFF99', title: 'Los números de factura llegan con el libro de ventas (paso 5).' }), N: c('-', 'c t') };
          ['D', 'E', 'F', 'G', 'H', 'I', 'K', 'L', 'M', 'O', 'P'].forEach((k) => (fila[k] = c('', 'c t')));
          fila.J = c('', 'c t', { bg: 'FFFF99' }); fila.K.bg = 'FFFF99'; fila.L.bg = 'FFFF99';
          if (d) {
            const deps = [], fechas = [];
            gs.forEach((g, j) => {
              const p = d.calc.porGrupo[g]; if (!p) return;
              const pr = d.precios[g] || {};
              const litros = C.n(p.litrosIntl);
              const dif = litros > 0 && pr.intl ? C.r2(C.n(pr.intl) - C.n(pr.nac)) : 0;
              const bs = C.n(p.difIntl);
              const colL = dos ? 'DE'[j] : 'D', colF = dos ? 'FG'[j] : 'F', colH = dos ? 'HI'[j] : 'H';
              const dep = g === 'gnv' ? C.redondearArriba10(bs) : C.r2(bs);
              fila[colL] = c(num(litros, 2), 'c t'); fila[colF] = c(num(dif, 2), 'c t'); fila[colH] = c(num(bs, 2), 'c t');
              const colK = dos ? 'KL'[j] : 'K'; fila[colK] = c(num(dep, 2), 'c t', { bg: 'FFFF99' });
              tot[colL] += litros; tot[colH] += bs; tot[colK] += dep; tot.J += bs; tot.M += dep;
              const bo = (d.datos.boletas || {})[g] || {};
              if (bo.numero_intl && !deps.includes(bo.numero_intl)) deps.push(bo.numero_intl);
              if (bo.fecha_intl && !fechas.includes(bo.fecha_intl)) fechas.push(bo.fecha_intl);
              fila.J = c(num(C.r2((tot.J - (fila._j || 0)) + (fila._j || 0)), 2), 'c t', { bg: 'FFFF99' });
            });
            const j = gs.reduce((s, g) => s + C.n((d.calc.porGrupo[g] || {}).difIntl), 0);
            const m = gs.reduce((s, g) => { const b = C.n((d.calc.porGrupo[g] || {}).difIntl); return s + (g === 'gnv' ? C.redondearArriba10(b) : C.r2(b)); }, 0);
            fila.J = c(num(j, 2), 'c t', { bg: 'FFFF99' }); fila.M = c(num(m, 2), 'c t'); fila.N = c(num(C.r2(m - j), 2), 'c t');
            fila.O = c(fechas.map(fechaCorta).join(' - '), 'c t'); fila.P = c(U.esc(deps.join(' - ')), 'c t');
          }
          R(15, fila);
        });
        const ft = { A: c('TOTAL', 'b c md', { bg: 'FFFF00' }), B: c('', 'md', { bg: 'FFFF00', s: 2 }) };
        ['D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P'].forEach((k) => (ft[k] = c(tot[k] !== undefined ? U.num(tot[k], 2) : '', 'b d md', { bg: 'FFFF00' })));
        ft.N = c(U.num(C.r2(tot.M - tot.J), 2), 'b d md', { bg: 'FFFF00' });
        R(18, ft);
        return `<table class="xl">${X.colgroup(anchos)}<tbody>${h}</tbody></table>`;
      };
      const liq = gruposMes.filter((g) => g !== 'gnv');
      let html = vacioMes + (liq.length ? tabla(liq, 'CUADRO VENTA A PRECIO INTERNACIONAL', 'LITROS') : '');
      if (gruposMes.includes('gnv')) html += '<br>' + tabla(['gnv'], 'CUADRO VENTA A PRECIO INTERNACIONAL GNV', 'METROS CÚBICOS');
      return { html: html + '<p class="ayuda">Litros a precio internacional según los arqueos de los operadores. Los números de factura (columna C) llegarán con el libro de ventas.</p>' };
    }

    // ---------- Libro de ventas: las facturas de Hydra tal cual (columnas A a V de la planilla "Venta de combustible") ----------
    const CAB_LIBRO = ['N°', 'ESPECIFICACION', 'FECHA DE LA FACTURA', 'N° DE LA FACTURA', 'CODIGO DE AUTORIZACION', 'NIT / CI CLIENTE', 'COMPLEMENTO', 'NOMBRE O RAZON SOCIAL CLIENTE', 'IMPORTE TOTAL DE LA VENTA', 'DESCUENTOS, BONIFICACIONES Y REBAJAS SUJETAS AL IVA', 'IMPORTE BASE PARA DEBITO FISCAL', 'DEBITO FISCAL', 'CODIGO DE CONTROL', 'NUMERO PLACA U OTROS', 'PAIS ORIGEN DE LA PLACA', 'TIPO DE ENVASE EN VENTAS MENORES', 'TIPO DE PRODUCTO', 'AUTORIZACION VENTA', 'ESTADO', 'SUCURSAL', 'ESTACION DE SERVICIO', 'ACL'];
    const ANCHOS_LIBRO = [9.86, 19.29, 14.57, 11.71, 72.57, 17.86, 13, 52.14, 18.71, 19.86, 18, 17.71, 20.43, 23.43, 20.14, 20, 23, 18.86, 12, 10.86, 11.57, 13];
    const POR_PAG = 500;
    let facturasMes = null; // se cargan una vez por mes
    const cargarFacturas = async () => { if (facturasMes === null) facturasMes = (await S.srv.listarFacturas(desde, hasta)) || false; return facturasMes; };
    function botonesLibro(editable) {
      return editable ? `<label class="btn">📥 Importar libro de ventas (Hydra)<input type="file" accept=".xlsx,.xls" id="libro" hidden></label>
        <button type="button" id="pegar-btn">📋 Pegar desde Excel</button>` : '';
    }
    function panelPegar() {
      return `<div class="tarjeta" id="pegar-caja" hidden><p class="ayuda">Copia en tu Excel las columnas A a V del libro de ventas (puede ir con la fila de títulos) y pégalas aquí con Ctrl+V.</p>
        <textarea id="pegar-txt" rows="6" style="width:100%;font-family:monospace;font-size:12px" placeholder="Pega aquí…"></textarea>
        <div class="acciones"><button type="button" class="primario" id="pegar-ok">Guardar lo pegado</button><button type="button" id="pegar-no">Cancelar</button></div></div>`;
    }
    function activarLibro(raiz) {
      const libro = raiz.querySelector('#libro'); if (libro) libro.onchange = async (e) => { if (await S.importarLibro(e.target)) S.mostrar(); };
      const pb = raiz.querySelector('#pegar-btn'); const caja = raiz.querySelector('#pegar-caja');
      if (pb && caja) {
        pb.onclick = () => { caja.hidden = false; raiz.querySelector('#pegar-txt').focus(); };
        raiz.querySelector('#pegar-no').onclick = () => { caja.hidden = true; raiz.querySelector('#pegar-txt').value = ''; };
        raiz.querySelector('#pegar-ok').onclick = async () => { if (await S.pegarLibro(raiz.querySelector('#pegar-txt').value)) S.mostrar(); };
      }
    }
    function hojaLibro() {
      const editable = S.srv.esGestor();
      return {
        html: `<div class="acciones">${botonesLibro(editable)}<input type="search" id="lib-buscar" placeholder="Buscar placa, NIT, nombre o N° de factura" style="min-width:260px"></div>${panelPegar()}
          <p class="ayuda">Las facturas tal cual vienen en el libro de ventas que descargas de Hydra (del día 1 hasta el día que cuadras). Al importar otra vez, las facturas que ya estaban se actualizan y no se duplican. Usa Desde/Hasta para ver solo unos días.</p>
          <div id="lib-cuerpo"><p class="ayuda">Cargando facturas…</p></div>`,
        despues: async (raiz) => {
          activarLibro(raiz);
          const todas = await cargarFacturas();
          const cuerpo = raiz.querySelector('#lib-cuerpo'); if (!cuerpo) return;
          if (todas === false) { cuerpo.innerHTML = '<div class="aviso amarillo"><b>Para guardar y ver las facturas falta preparar la base de datos.</b> Ejecuta en Supabase el archivo <code>supabase/migracion_2026-12-17_facturas_ventas.sql</code>. El Cuadre IVA funciona igual con los totales por día.</div>'; return; }
          let pag = 0;
          const dibujar = () => {
            const txt = raiz.querySelector('#lib-buscar').value.trim().toUpperCase();
            const lista = todas.filter((f) => f.fecha >= rDesde && f.fecha <= rHasta && (!txt || [f.placa, f.nit, f.razon_social, String(f.numero_factura), f.codigo_autorizacion].some((v) => String(v || '').toUpperCase().includes(txt))));
            if (!todas.length) { cuerpo.innerHTML = `<div class="aviso azul">Todavía no hay facturas de ${U.esc(tituloMes.toLowerCase())}. Importa el libro de ventas de Hydra o pégalo desde tu Excel.</div>`; return; }
            const paginas = Math.max(1, Math.ceil(lista.length / POR_PAG)); if (pag >= paginas) pag = paginas - 1;
            const trozo = lista.slice(pag * POR_PAG, (pag + 1) * POR_PAG);
            const cab = `<tr style="height:15pt">${CAB_LIBRO.map((t) => `<td class="b c t cour" style="background:#DCDCDC">${t}</td>`).join('')}</tr>`;
            const filas = trozo.map((fx) => {
              const v = C.filaLibro(fx);
              return `<tr${fx.estado === 'A' ? ' class="anulada"' : ''}>${v.map((x, i) => {
                const num = typeof x === 'number';
                const t = i === 8 || i === 10 || i === 11 ? U.num(x, 2) : x;
                return `<td class="t cg${i === 0 || i === 2 ? ' c' : num ? ' d' : ''}${fx.pago_anticipado && i === 13 ? ' b' : ''}">${U.esc(t)}</td>`;
              }).join('')}</tr>`;
            }).join('');
            const sumI = lista.filter((f) => f.estado !== 'A').reduce((s2, f) => s2 + C.n(f.importe), 0);
            const nav = paginas > 1 ? `<div class="acciones"><button type="button" data-pag="-1" ${pag ? '' : 'disabled'}>◀</button><span>Página ${pag + 1} de ${paginas}</span><button type="button" data-pag="1" ${pag < paginas - 1 ? '' : 'disabled'}>▶</button></div>` : '';
            cuerpo.innerHTML = `<p class="ayuda">${U.entero(lista.length)} factura(s) · importe total de las válidas: Bs ${U.num(sumI, 2)}</p>${nav}
              <div class="tabla-scroll"><table class="xl libro">${X.colgroup(ANCHOS_LIBRO)}<tbody>${cab}${filas}</tbody></table></div>${nav}`;
            cuerpo.querySelectorAll('[data-pag]').forEach((b) => (b.onclick = () => { pag += Number(b.dataset.pag); dibujar(); }));
          };
          let t0 = null;
          raiz.querySelector('#lib-buscar').oninput = () => { clearTimeout(t0); t0 = setTimeout(() => { pag = 0; dibujar(); }, 250); };
          dibujar();
        },
      };
    }

    // ---------- Cuadre IVA: una fila por día, como la planilla "Venta de combustible" (columnas Y a AN) ----------
    // Ayudas a la derecha (diferencial, pago anticipado y diferencia final): en el Excel exportado van ocultas, como él las oculta.
    function modeloIva() {
      const lista = dias.map((f) => { const d = R.dias[f] || {}; return { fecha: f, facturado: d.facturado || {}, porGrupo: (d.calc || {}).porGrupo || {}, datos: d.armado || {} }; });
      const q = C.cuadreIvaMes(lista);
      q.ayudas = ['diesel', 'gasolina']; // en su planilla solo hay do y ge
      q.lista = lista;
      return q;
    }
    S.modeloIva = modeloIva;
    function hojaIva() {
      const q = modeloIva(); const A = q.ayudas;
      const editable = S.srv.esGestor();
      const G3 = C.GRUPOS_IVA; const sig = { diesel: 'do', gasolina: 'ge', gnv: 'gnv' };
      // Y..AH, AI (angosta), AJ-AK diferencial, AL (angosta), AM-AN diferencia final, AO (angosta), AP-AQ pago anticipado
      const anchos = [13, 12.86, 14.29, 13, 12.57, 13, 13, 12.86, 13, 14.86, 3, 11.57, 13, 3, 11.57, 13, 3, 11.57, 13];
      const COLS = anchos.map((_, i) => 'k' + i);
      const k0 = { dif: 11, fin: 14, pa: 17 };
      const R2 = (alto, celdas) => X.filaXL(COLS, alto, celdas);
      const cab = (t, extra) => c(t, 'b c m w t s9', { bg: 'FFFF00', ...(extra || {}) });
      const ayu = (t, title) => c(t, 'c m cg', { title });
      // fila de títulos de las ayudas (en su Excel no tienen título; aquí ayuda a saber qué es cada una)
      const sup = {};
      sup[COLS[k0.dif]] = c('PRECIO DIFERENCIAL', 'c s8 i', { s: A.length });
      sup[COLS[k0.pa]] = c('PAGO ANTICIPADO (PGAT)', 'c s8 i', { s: A.length });
      sup[COLS[k0.fin]] = c('DIFERENCIA FINAL', 'c s8 i', { s: A.length });
      const h1 = { k0: cab('FECHA'), k1: cab('MONTO DIESEL VENTAS IVA'), k2: cab('MONTO GASOLINA VENTAS IVA'), k3: cab('MONTO GNV VENTA IVA'),
        k4: cab('MONTO DO-FINANCIERO'), k5: cab('MONTO GE-FINANCIERO'), k6: cab('MONTO GNV-FINANCIERO'),
        k7: cab('DIFERENCIA DO IVA-FINANCIERO'), k8: cab('DIFERENCIA GE  IVA-FINANCIERO'), k9: cab('DIFERENCIA GNV IVA-FINANCIERO') };
      A.forEach((g, i) => {
        h1[COLS[k0.dif + i]] = ayu(sig[g], 'Venta a precio diferencial del día (VTA. PREC. INT.): precio internacional y referencial.');
        h1[COLS[k0.pa + i]] = ayu(sig[g], 'Pago anticipado facturado ese día (facturas con PGAT en lugar de la placa). Ese día queda sobrefacturado por este monto.');
        h1[COLS[k0.fin + i]] = ayu(sig[g], 'Diferencia − precio diferencial. Debe dar 0 (o el pago anticipado facturado ese día).');
      });
      let h = R2(14, sup) + R2(54, h1);
      const nf = (v) => U.num(v, 2);
      const verdeFin = 'E2EFDA';
      q.filas.forEach((fi, idx) => {
        const d = q.lista[idx];
        const pgatLibro = (d.facturado || {}).pgat || {}; const pa = (d.datos || {}).pagos_anticipados || {};
        const corr = (R.dias[fi.fecha] || {}).correcciones || {};
        const fila = { k0: c(U.fecha(fi.fecha), 'c t s9 izqm') };
        G3.forEach((g, j) => {
          const x = fi.g[g];
          fila['k' + (1 + j)] = x.iva === null ? c(fi.sinImportar ? 'sin importar' : '', 'c t s8 i gris', { title: 'Falta importar el libro de ventas de Hydra de este día' }) : c(nf(x.iva), 'd t s9');
          fila['k' + (4 + j)] = c(nf(x.fin), 'd t s9', { bg: verdeFin });
          fila['k' + (7 + j)] = x.iva === null ? c('', 't s9') : c(nf(x.dif), 'd t s9');
        });
        A.forEach((g, i) => {
          const x = fi.g[g];
          fila[COLS[k0.dif + i]] = c(nf(x.difer), 'd cg');
          const val = pa[g] ?? pgatLibro[g] ?? '';
          const tit = pgatLibro[g] != null ? `Detectado en el libro de ventas (PGAT): ${U.num(pgatLibro[g], 2)}. Corrígelo solo si hace falta.` : 'Pago anticipado facturado este día (Bs)';
          fila[COLS[k0.pa + i]] = editable
            ? c(`<input class="xl-in" type="text" inputmode="decimal" autocomplete="off" data-c="pa|${g}" data-ant="${U.esc(pa[g] ?? '')}" value="${U.esc(val)}" title="${U.esc(tit)}">`, 'xc cg' + (corr[`pa|${g}`] ? ' corr' : ''))
            : c(x.pgat ? nf(x.pgat) : '', 'd cg');
          const mal = x.iva !== null && !x.cuadra;
          fila[COLS[k0.fin + i]] = x.iva === null ? c('', 'cg') : c(nf(x.final), 'd cg' + (mal ? ' mal' : ''), x.pgat && x.cuadra ? { title: 'Es el pago anticipado facturado este día: cuadra.' } : {});
        });
        h += `<tr data-fecha="${fi.fecha}"` + R2(15, fila).slice(3);
      });
      const T = q.tot; const tt = (v) => c(nf(v), 'b d t cal', { bg: '5B9BD5' });
      const ft = { k0: c('', 't s9') };
      G3.forEach((g, j) => { ft['k' + (1 + j)] = tt(T[g].iva); ft['k' + (4 + j)] = tt(T[g].fin); ft['k' + (7 + j)] = tt(T[g].dif); });
      A.forEach((g, i) => { ft[COLS[k0.dif + i]] = c(nf(T[g].difer), 'b d cg'); ft[COLS[k0.pa + i]] = c(nf(T[g].pgat), 'b d cg'); ft[COLS[k0.fin + i]] = c(nf(T[g].final), 'b d cg'); });
      h += R2(15, ft) + R2(12, {});
      const Rs = q.resumen;
      h += R2(15, { k2: c(nf(Rs.facturado), 'b d s9', { bg: 'FFE699' }), k4: c('FINANCIERO', 's9'), k5: c(nf(Rs.financiero), 'd s9') }) + R2(12, {});
      const lin = (t, v, k, bg) => R2(15, { k4: c(t, (k || '') + ' s8', { s: 5, ...(bg ? { bg } : {}) }), k9: c(nf(v), 'd s9 ' + (k || ''), bg ? { bg } : {}) });
      h += lin('MONTO VENDIDO A  PRECIO NACIONAL Bs.', Rs.nacional) + lin('MONTO VENDIDO A PRECIO DIFERENCIAL', Rs.diferencial) + lin('MONTO VENDIDO A PRECIO REFERENCIAL', Rs.referencial)
        + lin('TOTAL A FACTURAR', Rs.totalFacturar, 'b') + lin('CLIENTES PRE PAGO FACTURADO', Rs.prepago) + R2(12, {})
        + lin('FACTURA IVA REAL', Rs.ivaReal) + lin('DIFERENCIA', Rs.diferencia, 'b', '00B0F0');
      const aviso = q.sinImportar ? `<div class="aviso amarillo">${q.sinImportar} día(s) con venta todavía no tienen el libro de ventas importado (dicen «sin importar»).</div>` : '';
      return {
        html: `<div class="acciones">${botonesLibro(editable)}<button type="button" id="exp-iva">Exportar a Excel</button></div>${panelPegar()}${aviso}
          <p class="ayuda">Igual que tu planilla «Venta de combustible»: lo facturado según el libro de ventas contra lo financiero (P. Financiera sin restar el post pago). A la derecha, tus ayudas para cuadrar: precio diferencial, diferencia final (debe dar 0, o el pago anticipado si ese día hubo uno) y el pago anticipado facturado ese día. En rojo, el día que no cuadra. En el Excel exportado van ocultas, como en la planilla que envías.${editable ? ' El pago anticipado se llena solo con las facturas PGAT; para corregirlo escribe en la casilla y sal de ella. Bórrala para volver al automático.' : ''}</p>
          <div class="tabla-scroll"><table class="xl iva">${X.colgroup(anchos)}<tbody>${h}</tbody></table></div>`,
        despues: (raiz) => {
          if (editable && !raiz.dataset.corr) { raiz.dataset.corr = '1'; S.activarCorrecciones(raiz); }
          activarLibro(raiz);
          raiz.querySelector('#exp-iva').onclick = async (e) => {
            e.target.disabled = true;
            try {
              const fx = await cargarFacturas();
              const fac = fx ? fx.slice().sort((a, b) => (a.fecha + String(a.numero_factura).padStart(12, '0')).localeCompare(b.fecha + String(b.numero_factura).padStart(12, '0'))).map(C.filaLibro) : null;
              S.exportarCuadreIva(`Venta de combustible ${estNombre ? 'ES ' + corto + ' ' : ''}${tituloMes}.xlsx`.replace(/\s+/g, ' '), { ...q, facturas: fac }, tituloMes);
            } catch (err) { U.toast(err.message, 'error'); }
            e.target.disabled = false;
          };
        },
      };
    }

    // ---------- PRECIOS: precios vigentes desde cada fecha ----------
    function hojaPrecios() {
      const hist = S.cat.preciosHist || [];
      const grupoPrecio = (g) => { const p = S.cat.productos.find((x) => x.grupo_deposito === g && x.tipo !== 'glp'); return p ? p.grupo_precio : g; };
      const cols3 = [['diesel', 'DIESEL'], ['gasolina', 'GASOLINA'], ['gnv', 'GNV']];
      const fechas = [...new Set(hist.filter((h) => cols3.some(([g]) => grupoPrecio(g) === h.grupo)).map((h) => h.vigente_desde))].sort();
      const COLS = 'ABCDEFG'.split('');
      let h = '';
      const R = (alto, celdas) => (h += X.filaXL(COLS, alto, celdas));
      R(15, { A: c('PRECIOS DE VENTA POR PRODUCTO (Bs./Lt.)', 'b c t', { bg: 'BFBFBF', s: 3 }) });
      R(15, { A: c('Una fila por cada fecha en que cambió algún precio. Los precios se cambian en Administración → Precios.', 's9 t', { s: 7 }) });
      R(12.75, {});
      const cab = (t) => c(t, 'b c m w s8 md', { bg: 'FFFFFF,558ED5' });
      R(30, { A: cab('VIGENTE DESDE'), B: cab('DIESEL'), C: cab('GASOLINA'), D: cab('GNV'), E: cab('DIESEL INTERNAC.'), F: cab('GASOLINA INTERNAC.'), G: cab('GNV INTERNAC.') });
      fechas.forEach((f) => {
        const fila = { A: c(f <= '2000-01-01' ? 'Inicio' : U.fecha(f), 'c t', { bg: 'FFC000' }) };
        cols3.forEach(([g], i) => {
          const pr = C.precioEnFecha(hist, grupoPrecio(g), f);
          fila['BCD'[i]] = c(pr ? U.num(pr.nac, 2) : '', 'd t'); fila['EFG'[i]] = c(pr && pr.intl != null ? U.num(pr.intl, 2) : '', 'd t');
        });
        R(15, fila);
      });
      if (!fechas.length) R(15, { A: c('Sin historial de precios.', 't', { s: 7 }) });
      return { html: `<table class="xl">${X.colgroup([16, 13, 13, 13, 13, 13, 13])}<tbody>${h}</tbody></table>` };
    }

    // ---------- CONSOLIDADO: resumen de cada día del mes ----------
    function hojaConsolidado() {
      const L = (i) => { let s = ''; i += 1; while (i > 0) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };
      const COLS = Array.from({ length: 40 }, (_, i) => L(i)); // A..AN
      const anchos = [13.71, 11, 12.29, 11, 13.43, 12.86, 10, 13.43, 8.86, 9.29, 6.86, 9.57, 10, 5.43, 9.29, 9.71, 5.43, 9.57, 8.71, 5.43, 13, 7.86, 12, 13, 11.57, 13, 9.43, 9.29, 21.57, 23, 14, 11.14, 13.14, 12.14, 18, 14, 12.43, 17.86, 13.43, 16.71];
      const BG = { B: 'DBEEF4', C: 'FFFFCC', D: 'D7E4BD', E: 'DBEEF4', F: 'FFFFCC', G: 'D7E4BD', H: 'FFFF00', I: 'DBEEF4', J: 'FFFFCC', K: 'D7E4BD', L: 'DBEEF4', M: 'FFFFCC', N: 'D7E4BD',
        O: 'D7E4BD', P: 'D7E4BD', Q: 'D7E4BD', R: 'DBEEF4', S: 'FFFFCC', T: 'D7E4BD', U: 'FFFF00', V: 'FFFF00', W: 'FFFF00', Z: 'DCE6F2', AB: 'DCE6F2', AE: 'DCE6F2', AG: 'DCE6F2', AH: 'FFFFCC', AI: 'FFFFCC', AN: 'FFFF00' };
      let h = '';
      const R = (alto, celdas) => (h += X.filaXL(COLS, alto, celdas));
      const az = (t, o) => c(t, 'b c m w s8 dd bco', { bg: '333399', ...(o || {}) });
      R(31.7, { A: c('CONSOLIDADO', 'b c m s14', { s: 23 }), X: c(tituloMes, 'b m s14', { s: 17 }) });
      R(26.25, { A: c('EE°SS°  ' + U.esc(corto), 'b c s16', { s: 40 }) });
      R(29.25, { AJ: c('DIF PRECIO INTERNACIONAL', 'b c m s8 dd', { s: 4, bg: 'FAC090' }), AN: az('SUMA TOTAL DIESEL GASOLINA-GNV') });
      R(24, { A: az('FECHA'), B: az('LITROS', { s: 2 }), D: az('M³'), E: az('BOLIVIANOS', { s: 2 }), G: az(''), H: az('TOTAL'), I: az('PRUEBA DE MANGUERA', { s: 3 }), L: az('CONSUMO PROPIO', { s: 3 }),
        O: az('POST PAGOS', { s: 3 }), R: az('PAGOS ANTICIPADOS', { s: 3, title: 'Pre pagos (vales) y pre pagos con instructivo de la DNES' }), U: az('VENTA NETA LIQUIDOS'), V: az('VENTA NETA GNV'), W: az('TOTAL GENERAL'),
        X: az('No. DEPÓSITO INGRESADO GNV'), Y: az('FECHA DE DEPOSITO GNV'), Z: az('MONTO DE DEPOSITO GNV'), AA: az('FECHA DE ATC GNV'), AB: az('MONTO DE ATC GNV'), AC: az('No. DEPÓSITO GE - DO'),
        AD: az('FECHA DEPOSITO GE - DO'), AE: az('MONTO DE DEPOSITO GE - DO'), AF: az('FECHA DE DEP. ATC'), AG: az('MONTO DEP. ATC'), AH: az('MONTO INGRESADO GNV NAL.'), AI: az('MONTO INGRESADO LÍQUIDOS NAL.'),
        AJ: c('No. DEPÓSITO GNV', 'b c m w s8 dd', { bg: 'E6B9B8' }), AK: c('MONTO INGRESADO GNV', 'b c m w s8 dd', { bg: 'E6B9B8' }), AL: c('No. DEPOSITO INGRESADO', 'b c m w s8 dd', { bg: 'E6B9B8' }),
        AM: c('MONTO INGRESADO', 'b c m w s8 dd', { bg: 'E6B9B8' }), AN: az('') });
      const p5 = { A: az('') };
      [['B', 'C', 'D'], ['E', 'F', 'G'], ['I', 'J', 'K'], ['L', 'M', 'N'], ['O', 'P', 'Q'], ['R', 'S', 'T']].forEach(([a, b, d]) => {
        p5[a] = c('DIESEL', 'b c m s7 md', { bg: 'FFFFFF,4F81BD' }); p5[b] = c('GASOLINA', 'b c m s7 md', { bg: 'FFFFFF,C00000' }); p5[d] = c('GNV', 'b c m s7 md', { bg: 'DCFBA3' });
      });
      ['H', 'U', 'V', 'W', 'X', 'Y', 'Z', 'AA', 'AB', 'AC', 'AD', 'AE', 'AF', 'AG', 'AH', 'AI', 'AN'].forEach((k) => (p5[k] = az('')));
      ['AJ', 'AK', 'AL', 'AM'].forEach((k) => (p5[k] = c('', 'dd', { bg: 'E6B9B8' })));
      R(16.5, p5);
      const NUMS = ['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'Z', 'AB', 'AE', 'AG', 'AH', 'AI', 'AK', 'AM', 'AN'];
      const tot = {}; NUMS.forEach((k) => (tot[k] = 0));
      const sal = { lit: { pr: {}, co: {}, an: {}, po: {} } };
      let facturado = 0, hayFact = false, difRef = 0;
      const COL = { diesel: 0, gasolina: 1, gnv: 2 };
      dias.forEach((f) => {
        const d = dia[f];
        const v = {}; NUMS.forEach((k) => (v[k] = 0));
        const fila = { A: c(U.fecha(f), 'b c t gar', { bg: 'FFFFCC' }) };
        const deps = [], fechasDep = [], depsIntl = [], depsGnv = [], fechasGnv = [];
        if (d) {
          Object.entries(d.calc.porGrupo).forEach(([g, p]) => {
            if (!(g in COL)) return;
            const i = COL[g]; const pr = C.n(p.precio); const s = p.salidas || {};
            const litCon = C.n(s.calibracion) + C.n(s.verificacion) + C.n(s.empresas), litSin = C.n(s.muestras) + C.n(s.consumo), litAnt = C.n(s.anticipado) + C.n(s.instructivo);
            v['BCD'[i]] = C.n(p.total); v['EFG'[i]] = C.r2(C.n(p.total) * pr);
            v['IJK'[i]] = C.r2(litCon * pr); v['LMN'[i]] = C.r2(litSin * pr); v['OPQ'[i]] = C.r2(C.n(s.post_pago) * pr); v['RST'[i]] = C.r2(litAnt * pr);
            [['pr', litCon], ['co', litSin], ['an', litAnt], ['po', C.n(s.post_pago)]].forEach(([k, l]) => (sal.lit[k][g] = (sal.lit[k][g] || 0) + l));
            const bo = (d.datos.boletas || {})[g] || {};
            if (g === 'gnv') {
              v.Z += C.n(p.efectivo); v.AB += C.n(p.pos); v.AK += C.n(p.diferencial);
              if (bo.numero) depsGnv.push(bo.numero); if (bo.fecha) fechasGnv.push(bo.fecha);
            } else {
              v.AE += C.n(p.efectivo); v.AG += C.n(p.pos); v.AM += C.n(p.diferencial);
              if (bo.numero) deps.push(bo.numero); if (bo.fecha && !fechasDep.includes(bo.fecha)) fechasDep.push(bo.fecha);
              if (bo.numero_intl && !depsIntl.includes(bo.numero_intl)) depsIntl.push(bo.numero_intl);
            }
            difRef += C.n(p.difRef);
            if (p.facturado != null) { facturado += C.n(p.facturado); hayFact = true; }
          });
          v.H = v.E + v.F + v.G;
          v.U = v.E + v.F - v.I - v.J - v.L - v.M - v.O - v.P - v.R - v.S;
          v.V = v.G - v.K - v.N - v.Q;
          v.W = v.H - ['I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T'].reduce((s, k) => s + v[k], 0);
          v.AH = v.Z + v.AB; v.AI = v.AE + v.AG; v.AN = v.AH + v.AI + v.AK + v.AM;
        }
        NUMS.forEach((k) => { tot[k] += v[k]; fila[k] = c(d ? num(v[k], 2) : '', 'd t', BG[k] ? { bg: BG[k] } : undefined); });
        fila.I.k += ' azul';
        const txt = (k, t, o) => (fila[k] = c(t, 'c t', o));
        txt('X', d ? U.esc(depsGnv.join('-')) || '-' : ''); txt('Y', d ? fechasGnv.map(U.fecha).join('-') || '-' : ''); txt('AA', d && v.AB ? U.fecha(f) : '');
        txt('AC', U.esc(deps.join('-')), { bg: 'FFFFFF' }); txt('AD', fechasDep.map(U.fecha).join('-'), { bg: 'FFFFFF' });
        txt('AF', d && v.AG ? U.fecha(f) : '', { title: 'Fecha de los cobros con tarjeta (POS) del día' }); txt('AJ', '');
        txt('AL', d ? U.esc(depsIntl.join('-')) || '-' : '', { bg: 'FFFFFF' });
        R(12, fila);
      });
      const ft = { A: c('TOTAL PARC.', 'b t s9', { bg: 'FFC000' }) };
      COLS.slice(1).forEach((k) => (ft[k] = c(NUMS.includes(k) ? num(tot[k], 2) : '', 'b d t', { bg: ['AJ', 'AK', 'AL', 'AM', 'AN'].includes(k) ? 'D9D9D9' : 'FFC000' })));
      R(13.5, ft);
      // Resumen de salidas en litros y Bs (filas 38 a 42)
      const res = [['PRBA MANG.', 'pr', ['I', 'J', 'K']], ['CONS.PROPIO', 'co', ['L', 'M', 'N']], ['PAG ANTICIP.', 'an', ['R', 'S', 'T']], ['POST-PAGO', 'po', ['O', 'P', 'Q']]];
      const neto = { B: tot.B, C: tot.C, D: tot.D, E: tot.E, F: tot.F, G: tot.G, H: tot.H };
      res.forEach(([t, k, cols]) => {
        const l = ['diesel', 'gasolina', 'gnv'].map((g) => sal.lit[k][g] || 0); const b = cols.map((x) => tot[x]);
        ['B', 'C', 'D'].forEach((x, i) => (neto[x] -= l[i])); ['E', 'F', 'G'].forEach((x, i) => (neto[x] -= b[i])); neto.H -= b[0] + b[1] + b[2];
        R(13.5, { A: c(t, 'b t s8'), B: c(num(l[0], 2), 'b d t', { bg: 'C6D9F1' }), C: c(num(l[1], 2), 'b d t', { bg: 'FFFFCC' }), D: c(num(l[2], 2), 'b d t', { bg: 'D7E4BD' }),
          E: c(num(b[0], 2), 'd t', { bg: 'DBEEF4' }), F: c(num(b[1], 2), 'd t', { bg: 'FFFFCC' }), G: c(num(b[2], 2), 'd t', { bg: 'D7E4BD' }), H: c(num(b[0] + b[1] + b[2], 2), 'd t', { bg: 'FFFF00' }) });
      });
      const fNeto = { A: c('TOTAL', 'b md s8', { bg: 'FFFF00' }) };
      ['B', 'C', 'D', 'E', 'F', 'G', 'H'].forEach((k) => (fNeto[k] = c(num(neto[k], 2), 'b d md', { bg: 'FFFF00' })));
      R(13.5, fNeto);
      R(13.5, {});
      R(13.5, { A: c('NOTA.- En las Pruebas de manguera el producto vuelve a retornar a los tanques.', 'b', { s: 12 }) });
      R(13.5, { A: c('ACLARACION:', 'b', { s: 3 }) });
      const H42 = neto.H, H49 = tot.AM + tot.AK, H52 = tot.O + tot.P + tot.Q;
      const dif = hayFact ? C.r2(facturado - H42 - H49 - difRef - 0 - H52) : null;
      const pie = [
        ['Monto Facturado para IVA Bs.- ', hayFact ? U.num(facturado, 2) : 'Sin libro de ventas', 'TOTAL VENTAS PARA IVA', tot.W],
        ['Monto Precio Internacional Bs.-', num(H49, 2), 'DIFERENCIA PRECIO INTERNACIONAL', H49],
        ['Monto Precio Referencial Bs.-', num(difRef, 2), 'PAGO ANTICIPADO', tot.R + tot.S + tot.T],
        ['Monto Facturado Pre-pago Bs.-', '-', 'DEPOSITADO DIFERENCIA PRECIO INTERNACIONAL', tot.AM],
        ['Monto Facturado Post-pago Bs.-', num(H52, 2), 'DEPOSITADO PRECIO NACIONAL', tot.AH + tot.AI],
        ['Diferencia', dif == null ? '—' : U.num(dif, 2), 'SUMA DE IGUALES', null],
      ];
      const iguales = tot.W + H49 + (tot.R + tot.S + tot.T) + tot.AM + tot.AH + tot.AI;
      pie.forEach(([t1, v1, t2, v2], i) => R(15, {
        E: c(t1, i === 5 ? 'b' : '', { s: 3 }), H: c(v1, 'b d' + (i === 5 && dif != null ? (Math.abs(dif) >= 0.01 ? ' mal' : ' bien') : ''), i === 0 ? { title: 'Suma del libro de ventas importado de Hydra' } : undefined),
        AG: c(t2, 's9 t', { s: 6 }), AM: c(v2 == null ? '' : num(v2, 2), 'b d t s9'), AN: c(i === 5 ? num(iguales, 2) : '', 'b d t s9', i === 5 ? { bg: 'D9D9D9' } : undefined),
      }));
      return { html: vacioMes + `<table class="xl conso">${X.colgroup(anchos)}<tbody>${h}</tbody></table>
        <p class="ayuda">Montos en Bs con el precio nacional de cada día. «Pagos anticipados» incluye los pre pagos con instructivo de la DNES. La fecha de ATC es la del día de los cobros con tarjeta. Las columnas de la hoja oculta «Arq. de Caja» no se usan.</p>` };
    }

    // ---------- ANALITICO: analítico de ventas acumulado hasta un día ----------
    function hojaAnalitico(hasta, sinSel) {
      const COLS = 'ABCDEFGH'.split('');
      const ultimo = conCierre.length ? conCierre[conCierre.length - 1] : dias[0];
      const tope = hasta && dias.includes(hasta) ? hasta : ultimo;
      let h = '';
      const R = (alto, celdas) => (h += X.filaXL(COLS, alto, celdas));
      R(20.25, { A: c(U.esc(P.nombreLargo(estNombre)), 'b c s16', { s: 8 }) });
      R(18, { A: c('ANALÍTICO DE VENTAS', 'b c s14', { s: 8 }) });
      R(16.5, { A: c(tituloMes, 'b c s12', { s: 8 }) });
      const ca = (t, k) => c(t, 'b c md' + (k || ''), { bg: 'FFCC00' });
      R(13.5, { A: ca('FECHA', ' m'), B: ca('VOLUMEN '), C: ca('IMPORTE '), D: ca('VOLUMEN '), E: ca('IMPORTE '), F: ca('VOLUMEN '), G: ca('IMPORTE '), H: ca('IMPORTE ') });
      R(13.5, { A: ca(''), B: ca('DIESEL'), C: ca('EN Bs. '), D: ca('GASOLINA'), E: ca('EN Bs. '), F: ca('GNV'), G: ca('EN Bs. '), H: ca('TOTAL') });
      const G3 = ['diesel', 'gasolina', 'gnv'];
      const tot = { vol: [0, 0, 0], bs: [0, 0, 0] };
      const sal = { co: [[0, 0, 0], [0, 0, 0]], an: [[0, 0, 0], [0, 0, 0]], po: [[0, 0, 0], [0, 0, 0]], pr: [[0, 0, 0], [0, 0, 0]] };
      const Y = 'FFFF99';
      dias.forEach((f) => {
        const fila = { A: c(U.fecha(f), 'b c t gar', { bg: 'FFFFCC' }) };
        const d = f <= tope ? dia[f] : null;
        let suma = 0;
        G3.forEach((g, i) => {
          const p = d && d.calc.porGrupo[g];
          const vol = p ? C.n(p.total) : 0, pr = p ? C.n(p.precio) : 0, bs = C.r2(vol * pr);
          fila['BDF'[i]] = c(d ? num(vol, 3) : '-', 'd t', { bg: Y }); fila['CEG'[i]] = c(d ? num(bs, 2) : '-', 'd t', { bg: Y });
          tot.vol[i] += vol; tot.bs[i] += bs; suma += bs;
          if (p) {
            const s = p.salidas || {};
            const l = { co: C.n(s.muestras) + C.n(s.consumo), an: C.n(s.anticipado) + C.n(s.instructivo), po: C.n(s.post_pago), pr: C.n(s.calibracion) + C.n(s.verificacion) + C.n(s.empresas) };
            Object.keys(l).forEach((k) => { sal[k][0][i] += l[k]; sal[k][1][i] += C.r2(l[k] * pr); });
          }
        });
        fila.H = c(d ? num(suma, 2) : '-', 'd t', { bg: Y });
        R(15, fila);
      });
      const fila = (t, vol, bs, k, bg) => {
        const o = { A: c(t, 'b t' + (k || ''), { bg: bg || Y }) };
        G3.forEach((g, i) => { o['BDF'[i]] = c(num(vol[i], 3), 'd t' + (k || ''), { bg: bg || Y }); o['CEG'[i]] = c(num(bs[i], 2), 'd t' + (k || ''), { bg: bg || Y }); });
        o.H = c(num(bs[0] + bs[1] + bs[2], 2), 'd t' + (k || ''), { bg: bg || Y });
        R(15, o);
      };
      fila('TOTAL', tot.vol, tot.bs, ' b md', 'FFCC00');
      R(13.5, {});
      fila('C.PROPIO', sal.co[0], sal.co[1]);
      fila('PAG ANTICIP.', sal.an[0], sal.an[1]);
      fila('POST PAGO', sal.po[0], sal.po[1]);
      const resta = (a, ...bs) => a.map((v, i) => bs.reduce((s, b) => s - b[i], v));
      fila('TOTAL', resta(tot.vol, sal.co[0], sal.an[0], sal.po[0]), resta(tot.bs, sal.co[1], sal.an[1], sal.po[1]), '', 'FFCC00');
      fila('PBA.MANG.', sal.pr[0], sal.pr[1]);
      fila('TOTAL VOL.VT', resta(tot.vol, sal.co[0], sal.an[0], sal.po[0], sal.pr[0]), resta(tot.bs, sal.co[1], sal.an[1], sal.po[1], sal.pr[1]), ' b md', 'FFCC00');
      const opc = dias.map((f) => `<option value="${f}"${f === tope ? ' selected' : ''}>${U.fecha(f)}${dia[f] ? '' : ' (sin cierre)'}</option>`).join('');
      return {
        html: (sinSel ? '' : vacioMes + `<label class="campo campo-dia"><span>Acumulado hasta el día</span><select id="anal-hasta">${opc}</select></label>`) + `
          <table class="xl">${X.colgroup([14.43, 12.14, 14.43, 13.29, 14.43, 14.14, 14.43, 13.29])}<tbody>${h}</tbody></table>
          <p class="ayuda">En el Excel hay una página por día con el acumulado hasta ese día; aquí eliges el día arriba. C.PROPIO incluye las muestras de la ANH y PAG ANTICIP. los pre pagos con instructivo.</p>`,
        despues: (raiz) => { const s = raiz.querySelector('#anal-hasta'); if (s) s.onchange = () => { const r = hojaAnalitico(s.value); raiz.innerHTML = r.html; r.despues(raiz); }; },
      };
    }

    // ---------- ARQ. CAJA: arqueo de caja de un día (billetes y monedas) y ventas acumuladas ----------
    function hojaArqCaja(hasta, sinSel) {
      const COLS = 'ABCDEFGHIJKLMNOPQRST'.split('');
      const ultimo = conCierre.length ? conCierre[conCierre.length - 1] : dias[0];
      const tope = hasta && dias.includes(hasta) ? hasta : ultimo;
      const dT = dia[tope];
      const liq = (g) => g !== 'gnv';
      // Billetes y monedas contados en los arqueos del día, separados en líquidos y GNV
      const cortes = { liq: P.cortesDelDia([]), gnv: P.cortesDelDia([]) };
      if (dT) {
        cortes.liq = P.cortesDelDia(dT.arqueos.filter((a) => liq((prodPorId[a.producto_id] || {}).grupo_deposito) && (prodPorId[a.producto_id] || {}).tipo !== 'glp'));
        cortes.gnv = P.cortesDelDia(dT.arqueos.filter((a) => (prodPorId[a.producto_id] || {}).grupo_deposito === 'gnv'));
      }
      let h = '';
      const R = (alto, celdas) => (h += X.filaXL(COLS, alto, celdas));
      const az = (t, o) => c(t, 'b c m w bco dd', { bg: '333399', ...(o || {}) });
      R(15.75, { A: c(U.esc(P.nombreLargo(estNombre).replace('ESTACIÓN', 'ESTACION')), 'b c s12', { s: 11 }) });
      R(20.25, { A: c('<u><i>ARQUEO DE CAJA</i></u>', 'b c s16', { s: 11 }) });
      R(12.75, { A: c('(EXPRESADO EN BOLIVIANOS)', 'b c', { s: 11 }) });
      R(15.75, { B: c('FECHA:', 'b'), C: c(dT || tope ? U.fecha(tope) : '', 'b gar s11', { bg: 'FFFF00', s: 2 }), I: c('Hrs. 22:00', 'b c') });
      R(13.5, { B: c('VENTAS NACIONALES', 'b c s9 md', { bg: 'FF6600', s: 9 }), L: c('VENTAS INTERNACIONALES', 'b c s9 md bco', { bg: '008000', s: 9 }) });
      R(13.5, { B: c('LÍQUIDOS', 'b c md', { bg: 'FFFFCC', s: 4 }), G: c('GNV', 'b c s9 md', { bg: 'FFFFCC', s: 4 }), L: c('LÍQUIDOS', 'b c md', { bg: 'FFFFCC', s: 4 }), Q: c('GNV', 'b c s9 md', { bg: 'FFFFCC', s: 4 }) });
      const cab = {};
      ['B', 'G', 'L', 'Q'].forEach((k) => { const i = COLS.indexOf(k); ['MONEDA', 'CORTE', 'ARQUEO', 'IMPORTE Bs.'].forEach((t, j) => (cab[COLS[i + j]] = c(t, 'b c t bco', { bg: '333399' }))); });
      R(13.5, cab);
      const bloques = [['B', cortes.liq, true], ['G', cortes.gnv, true], ['L', null, false], ['Q', null, false]];
      const sumas = {};
      const filasCortes = S.DENOMS.map((d) => {
        const o = {};
        bloques.forEach(([k, ct, hay]) => {
          const i = COLS.indexOf(k); const n = hay && ct ? ct[d] || 0 : 0;
          o[COLS[i]] = c(d >= 10 ? 'BILLETES' : 'MONEDA', 't'); o[COLS[i + 1]] = c(U.num(d, 2), 'd t');
          o[COLS[i + 2]] = c(hay ? U.entero(n) : '', 'd t', { bg: 'FFFFFF' }); o[COLS[i + 3]] = c(hay ? U.num(n * d, 2) : '', 'd t');
          sumas[k] = (sumas[k] || 0) + n * d;
        });
        return o;
      });
      // Fila 9: diferencia entre lo contado y lo vendido del día
      const ventaDia = (gs, campo) => (dT ? gs.reduce((s, g) => s + C.n((dT.calc.porGrupo[g] || {})[campo]), 0) : 0);
      const gsLiq = gruposMes.filter(liq), gsGnv = gruposMes.filter((g) => g === 'gnv');
      const efeLiq = ventaDia(gsLiq, 'efectivo'), efeGnv = ventaDia(gsGnv, 'efectivo');
      const difL = C.r2(sumas.B - efeLiq), difG = C.r2(sumas.G - efeGnv);
      R(14, { E: c(dT ? U.num(difL, 2) : '', 'd t' + (dT && Math.abs(difL) >= 0.01 ? ' mal' : ''), { bg: 'FFFFCC', title: 'Contado − efectivo a depositar del día (líquidos)' }),
        J: c(dT && gsGnv.length ? U.num(difG, 2) : '', 'd t', { bg: 'FFFFCC' }) });
      filasCortes.forEach((o) => R(14, o));
      R(14, { B: c('TOTAL VENTA NACIONAL', 'b', { s: 3 }), E: c(U.num(sumas.B, 2), 'b d t', { bg: 'FFFF00' }), G: c('TOTAL VENTA NACIONAL', 'b', { s: 3 }), J: c(U.num(sumas.G, 2), 'b d t', { bg: 'FFFF00' }),
        L: c('TOTAL VENTA INTNAL. LÍQUIDOS', 'b', { s: 3 }), O: c('', 'b d t', { bg: 'FFFF00' }), Q: c('TOTAL VENTA INTNAL. GNV', 'b', { s: 3 }), T: c('', 'b d t', { bg: 'FFFF00' }) });
      R(15.75, { A: c('', 'b c', { s: 11 }) });
      R(32.25, { A: az('No.'), B: az('VENTAS DIARIAS LÍQUIDOS', { s: 2 }), D: az('INGRESO AL BANCO', { s: 2 }), G: az('VENTAS DIARIAS GNV', { s: 2 }), I: az('INGRESO AL BANCO', { s: 2 }),
        L: az('VENTAS DIARIAS (PRECIO INTERNACIONAL LÍQUIDOS)', { s: 2 }), N: az('INGRESO AL BANCO', { s: 2 }), Q: az('VENTAS DIARIAS (PRECIO INTERNACIONAL GNV)', { s: 2 }), S: az('INGRESO AL BANCO', { s: 2 }) });
      const sub = {}; ['D', 'I', 'N', 'S'].forEach((k) => { sub[k] = az('FECHA DE DEPÓSITO', { k: 'b c m w bco dd s8' }); sub[COLS[COLS.indexOf(k) + 1]] = az('MONTO INGRESADO', { k: 'b c m w bco dd s7' }); });
      ['A', 'B', 'G', 'L', 'Q'].forEach((k) => (sub[k] = az('', k === 'A' ? {} : { s: 2 })));
      R(24.75, sub);
      const tot = { C: 0, E: 0, H: 0, J: 0, M: 0, O: 0, R: 0, T: 0 };
      dias.forEach((f, i) => {
        const d = f <= tope ? dia[f] : null;
        const o = { A: c(i + 1, 't'), B: c(U.fecha(f), 'c t'), G: c(U.fecha(f), 'c t'), L: c(U.fecha(f), 'c t'), Q: c(U.fecha(f), 'c t') };
        ['C', 'H', 'M', 'R'].forEach((k) => (o[k] = c('', 'd t', { bg: 'FFFF00' }))); ['E', 'J', 'O', 'T'].forEach((k) => (o[k] = c('', 'd t', { bg: 'FFFFCC' }))); ['D', 'I', 'N', 'S'].forEach((k) => (o[k] = c('', 'c t')));
        if (d) {
          const val = (gs, campo) => gs.reduce((s, g) => s + C.n((d.calc.porGrupo[g] || {})[campo]), 0);
          const fechaDe = (gs, k) => [...new Set(gs.map((g) => ((d.datos.boletas || {})[g] || {})[k]).filter(Boolean))].map(fechaCorta).join(' - ');
          const v = { C: val(gsLiq, 'monto'), E: val(gsLiq, 'efectivo') + val(gsLiq, 'pos'), H: val(gsGnv, 'monto'), J: val(gsGnv, 'efectivo') + val(gsGnv, 'pos'),
            M: val(gsLiq, 'difIntl'), O: val(gsLiq, 'difIntl'), R: val(gsGnv, 'difIntl'), T: gsGnv.reduce((s, g) => s + C.redondearArriba10(C.n((d.calc.porGrupo[g] || {}).difIntl)), 0) };
          Object.entries(v).forEach(([k, x]) => { tot[k] += x; o[k].v = num(x, 2); });
          o.D.v = fechaDe(gsLiq, 'fecha') || '-'; o.I.v = fechaDe(gsGnv, 'fecha') || '-'; o.N.v = fechaDe(gsLiq, 'fecha_intl') || '-'; o.S.v = fechaDe(gsGnv, 'fecha_intl') || '-';
        }
        R(14, o);
      });
      const ft = { A: c('TOTAL', 'b t', { bg: 'FFCC00' }), B: c('', 't', { bg: 'FFCC00' }) };
      Object.keys(tot).forEach((k) => (ft[k] = c(U.num(tot[k], 2), 'b d t', { bg: 'FFCC00' })));
      R(14, ft);
      R(12.75, {});
      const pf = (g, k) => (dT ? C.n((dT.calc.porGrupo[g] || {})[k]) : 0);
      const resumen = [['TOTAL VENTA DIÉSEL OÍL', pf('diesel', 'monto'), pf('diesel', 'difIntl')], ['TOTAL VENTA GASOLINA ESPECIAL', pf('gasolina', 'monto'), pf('gasolina', 'difIntl')], ['TOTAL VENTA GNV', pf('gnv', 'monto'), pf('gnv', 'difIntl')]];
      resumen.forEach(([t, a, b]) => R(14.25, { A: c(t, '', { s: 6 }), J: c(num(a, 2), 'd'), L: c(t, '', { s: 6 }), T: c(num(b, 2), 'd') }));
      R(15, { A: c('TOTAL VENTAS', 'b', { s: 6 }), J: c(U.num(resumen.reduce((s, r) => s + r[1], 0), 2), 'b d bbm'), L: c('TOTAL VENTAS', 'b', { s: 6 }), T: c(U.num(resumen.reduce((s, r) => s + r[2], 0), 2), 'b d bbm') });
      R(12.75, {});
      const difNac = C.r2(tot.E + tot.J - (tot.C + tot.H)), difInt = C.r2(tot.O + tot.T - (tot.M + tot.R));
      R(13.5, { A: c('SUMA TOTAL DE EFECTIVO Y DOC.RESPALDO', '', { s: 9 }), J: c(U.num(tot.E + tot.J, 2), 'b d'), L: c('SUMA TOTAL DE EFECTIVO Y DOC.RESPALDO', '', { s: 8 }), T: c(U.num(tot.O + tot.T, 2), 'b d') });
      R(13.5, { A: c('TOTAL VOLUMEN DE VENTAS DE DIÉSEL OÍL, GASOLINA ESPECIAL Y GNV', '', { s: 9 }), J: c(U.num(tot.C + tot.H, 2), 'b d'), L: c('TOTAL VOLUMEN DE VENTAS DE DIÉSEL OÍL, GASOLINA ESPECIAL Y GNV', '', { s: 8 }), T: c(U.num(tot.M + tot.R, 2), 'b d') });
      R(13.5, { A: c('DIFERENCIA', '', { s: 9 }), J: c(U.num(difNac, 2), 'b d md' + (Math.abs(difNac) >= 0.01 ? ' mal' : '')), L: c('DIFERENCIA', '', { s: 8 }), T: c(U.num(difInt, 2), 'b d md' + (Math.abs(difInt) >= 0.01 ? ' mal' : '')) });
      R(12.75, {});
      R(13.5, { J: c('TOTAL DIFERENCIA', 'b c s9 md', { s: 2 }), L: c(U.num(difNac + difInt, 2), 'b d md') });
      const opc = dias.map((f) => `<option value="${f}"${f === tope ? ' selected' : ''}>${U.fecha(f)}${dia[f] ? '' : ' (sin cierre)'}</option>`).join('');
      return {
        html: (sinSel ? '' : vacioMes + `<label class="campo campo-dia"><span>Arqueo del día</span><select id="caja-dia">${opc}</select></label>`) + `
          <table class="xl">${X.colgroup([4.14, 13.86, 13.86, 13.86, 13.86, 5.71, 13.86, 13.86, 13.86, 13.86, 5.71, 13.86, 13.86, 13.86, 13.86, 5.71, 13.86, 13.86, 13.86, 13.86])}<tbody>${h}</tbody></table>
          <p class="ayuda">Los billetes y monedas son la suma de los arqueos de los operadores de ese día. Los arqueos no separan el efectivo de la venta a precio internacional, así que todo se cuenta en «Ventas nacionales». Abajo van las ventas del mes hasta el día elegido.</p>`,
        despues: (raiz) => { const s = raiz.querySelector('#caja-dia'); if (s) s.onchange = () => { const r = hojaArqCaja(s.value); raiz.innerHTML = r.html; r.despues(raiz); }; },
      };
    }

    // ---------- Recibo oficial (hojas «ejemplo» y «RO Int.»): uno por día ----------
    const UNID = ['', 'UNO', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE', 'DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE', 'DIECISEIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE', 'VEINTE',
      'VEINTIUNO', 'VEINTIDOS', 'VEINTITRES', 'VEINTICUATRO', 'VEINTICINCO', 'VEINTISEIS', 'VEINTISIETE', 'VEINTIOCHO', 'VEINTINUEVE'];
    const DECS = ['', '', '', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
    const CENTS = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'];
    const menosDeMil = (n) => {
      if (n === 100) return 'CIEN';
      const c3 = Math.floor(n / 100), r = n % 100;
      const dd = r < 30 ? UNID[r] : DECS[Math.floor(r / 10)] + (r % 10 ? ' Y ' + UNID[r % 10] : '');
      return [CENTS[c3], dd].filter(Boolean).join(' ');
    };
    const enLetras = (v) => {
      const total = Math.round(Math.abs(C.n(v)) * 100); const ent = Math.floor(total / 100), cen = total % 100;
      const mill = Math.floor(ent / 1e6), miles = Math.floor((ent % 1e6) / 1000), resto = ent % 1000;
      const partes = [];
      if (mill) partes.push(mill === 1 ? 'UN MILLON' : menosDeMil(mill).replace(/UNO$/, 'UN') + ' MILLONES');
      if (miles) partes.push(miles === 1 ? 'MIL' : menosDeMil(miles).replace(/UNO$/, 'UN') + ' MIL');
      if (resto) partes.push(menosDeMil(resto));
      return `${partes.join(' ') || 'CERO'} CON ${String(cen).padStart(2, '0')}/100 BOLIVIANOS`;
    };
    function hojaRecibo(tipo, hasta, sinSel) {
      const ultimo = conCierre.length ? conCierre[conCierre.length - 1] : dias[0];
      const f = hasta && dias.includes(hasta) ? hasta : ultimo;
      const d = dia[f];
      const intl = tipo === 'ro';
      const pg = (g) => (d && d.calc.porGrupo[g]) || null;
      const cuentas = ((S.cat.estacion || {}).cuentas || []).filter((cu) => cu.numero && (intl ? cu.tipo === 'diferencial' : (cu.tipo || 'nacional') !== 'diferencial'));
      const concepto = intl
        ? `Venta Combustibles Líquidos a precio internacional${cuentas.length ? ' a la ' + cuentas.map((cu) => `${cu.nombre} ${cu.numero}`).join(', ') : ''} en favor de Y.P.F.B.`
        : `Venta de combustibles (Gasolina Especial - Diesel Oil - GNV)${cuentas.length ? ', abono realizado a ' + cuentas.map((cu) => `${cu.nombre} ${cu.numero}`).join(', ') : ''}, en favor de Y.P.F.B.`;
      const lineas = [];
      const pr = (g) => C.n(((d && d.precios) || {})[g] && d.precios[g].nac);
      if (!intl) {
        [['gasolina', 'Gasolina Especial', 'Lts.'], ['diesel', 'Diesel Oil', 'Lts.'], ['gnv', 'Gas Natural', 'm3']].forEach(([g, t, u]) => {
          const p = pg(g); const lit = p ? C.n(p.vendido) : 0; const precio = p ? C.n(p.precio) : 0;
          lineas.push({ t, lit, u, precio, bs: C.r2(lit * precio), dep: p ? C.n(p.monto) : 0 });
        });
      } else {
        [['gasolina', 'GE', 'Lts.'], ['diesel', 'DO', 'Lts.'], ['gnv', 'GNV', 'm3']].forEach(([g, t, u]) => {
          const p = pg(g); const pc = d && d.precios[g]; const lit = p ? C.n(p.litrosIntl) : 0;
          const dif = pc && pc.intl ? C.r2(C.n(pc.intl) - C.n(pc.nac)) : 0;
          lineas.push({ t: `Diferencia Precio Internacional (${t})`, lit, u, precio: dif, bs: C.r2(lit * dif), dep: p ? C.n(p.difIntl) : 0 });
        });
      }
      if (!gruposMes.includes('gnv')) lineas.pop();
      const totW = lineas.reduce((s, l) => s + l.bs, 0), totDep = lineas.reduce((s, l) => s + l.dep, 0);
      const desp = (g, et) => {
        const p = pg(g); const s = (p && p.salidas) || {}; const precio = p ? C.n(p.precio) : pr(g);
        const filas = [['Despachos Post Pago', s.post_pago], ['Despachos pago Anticipado', C.n(s.anticipado) + C.n(s.instructivo)], ['Despachos Consumo Propio', s.consumo],
          ['Despachos IBMETRO', s.calibracion], ['Despachos ANH', C.n(s.verificacion) + C.n(s.muestras)], ['Otros Despachos', s.empresas]];
        const tl = filas.reduce((a, x) => a + C.n(x[1]), 0);
        return `<table class="rec-tab"><tr><th>DESPACHOS ${et}</th><th>VOLUMEN</th><th>${U.num(precio, 2)} Bs./Lt.</th></tr>
          ${filas.map(([t, l]) => `<tr><td>${t} (${et})</td><td class="d">${U.entero(C.n(l))}</td><td class="d">${U.num(C.n(l) * precio, 2)}</td></tr>`).join('')}
          <tr class="b"><td class="c">TOTALES</td><td class="d">${U.entero(tl)}</td><td class="d">${U.num(tl * precio, 2)}</td></tr></table>`;
      };
      const opc = dias.map((x) => `<option value="${x}"${x === f ? ' selected' : ''}>${U.fecha(x)}${dia[x] ? '' : ' (sin cierre)'}</option>`).join('');
      const fd = f.split('-');
      const html = (sinSel ? '' : `<label class="campo campo-dia"><span>Recibo del día</span><select id="rec-dia">${opc}</select></label>`) + `
        ${d ? '' : '<div class="aviso azul">Este día no tiene cierre guardado.</div>'}
        <div class="recibo">
          <div class="rec-cab"><div></div><div class="rec-tit">RECIBO OFICIAL</div><div class="rec-cod"><div class="rec-rg">RG-17-A- PG-2-GCIL/DCOM-1</div>
            <table><tr><th>COD</th><th>NUMERO</th></tr><tr><td title="Se anota a mano">&nbsp;</td><td title="Se anota a mano">&nbsp;</td></tr></table></div></div>
          <div class="rec-aviso">NO RECONOCEMOS NINGUN PAGO QUE NO SEA EXTENDIDO EN ESTE FORMULARIO</div>
          <div class="rec-fila"><span>LUGAR: <b>${U.esc(((S.cat.estacion || {}).ciudad || 'SANTA CRUZ').toUpperCase())}</b></span><span>FECHA: <b class="rec-caja">${fd[2]}</b> <b class="rec-caja am">${fd[1]}</b> <b class="rec-caja">${fd[0]}</b></span><span>MONEDA: <b>BOLIVIANOS</b></span></div>
          <div class="rec-fila"><span>RECIBIMOS DE:</span><b class="rec-linea">E°S° ${U.esc(corto)}</b></div>
          <div class="rec-fila"><span>LA SUMA DE: Bs. <b>${U.num(totDep, 2)}</b></span><b class="rec-linea">${enLetras(totDep)}</b></div>
          <div class="rec-fila"><span>EN EFECTIVO/CHEQUE N°: <b class="rec-caja">EFECTIVO</b></span><span>CARGO BANCO: <b>${U.esc(((cuentas[0] || {}).banco) || 'UNION SA')}</b></span></div>
          <div class="rec-concepto"><span>POR CONCEPTO DE:</span><p>${U.esc(concepto)}</p></div>
          <div class="rec-fila"><b>COMERCIALIZACIÓN DE COMBUSTIBLES CORRESPONDIENTE A:</b><b>${U.fecha(f)}</b></div>
          <table class="rec-tab ancho"><tr><th></th><th>Cantidad</th><th></th><th>Precio</th><th></th><th>Importe (Bs.)</th><th>Depositado (Bs.)</th><th>Diferencia</th></tr>
            ${lineas.map((l) => `<tr><td>${U.esc(l.t)}</td><td class="d">${U.num(l.lit, 3)}</td><td>${l.u}</td><td class="d">${U.num(l.precio, 2)}</td><td>Bs./Lt.</td><td class="d b">${U.num(l.bs, 2)}</td><td class="d b">${U.num(l.dep, 2)}</td><td class="d b">${U.num(C.r2(l.dep - l.bs), 2)}</td></tr>`).join('')}
            <tr class="b"><td colspan="5">TOTAL VENTAS AL CONTADO</td><td class="d">${U.num(totW, 2)}</td><td class="d">${U.num(totDep, 2)}</td><td class="d">${U.num(C.r2(totDep - totW), 2)}</td></tr></table>
          ${intl ? '' : `<div class="rec-dos">${desp('gasolina', 'GE')}${desp('diesel', 'DO')}</div>${gruposMes.includes('gnv') ? `<div class="rec-dos">${desp('gnv', 'GNV')}<div></div></div>` : ''}`}
          <div class="rec-pie"><div><b>YACIMIENTOS PETROLIFEROS FISCALES BOLIVIANOS</b><br><br>________________________</div><div>Impresión de dos Recibos Oficiales<br>1 Unidad Distrital Administración y Finanzas Distrito Comercial<br>2 Estación de Servicio<br><br>________________________<br>ADMINISTRADOR E°S° ${U.esc(corto)}</div></div>
        </div>
        <p class="ayuda">${intl ? 'Litros a precio internacional según los arqueos de los operadores; el importe es litros × (precio internacional − nacional).' : 'Litros vendidos al contado (total menos salidas sin cobro) por el precio nacional del día; «Depositado» es el total efectivo de P. Financiera.'} El código y el número del recibo se siguen anotando a mano. El bloque contable (letra blanca en el Excel) no se muestra.</p>`;
      return { html, despues: (raiz) => { const s = raiz.querySelector('#rec-dia'); if (s) s.onchange = () => { const r = hojaRecibo(tipo, s.value); raiz.innerHTML = r.html; r.despues(raiz); }; } };
    }

    // ---------- POST PAGOS: resumen por día (litros y Bs) de lo despachado a crédito ----------
    function hojaPostPagos() {
      const COLS = 'ABCDEFGHIJ'.split('');
      let h = '';
      const R = (alto, celdas) => (h += X.filaXL(COLS, alto, celdas));
      const vd = (t, o) => c(t, 'b c m w s8 t', { bg: '92D050', ...(o || {}) });
      const cab = (t, bg) => c(t, 'b c m w s8 md', { bg });
      R(15, { A: c('POST PAGOS DEL MES (lo que se despachó a crédito y se cobra después)', 'b s12', { s: 10 }) });
      R(12.75, {});
      R(30, { A: cab('FECHA', 'FFFF99'), B: cab('MONTO DIESEL VENTAS IVA', '8EB4E3'), C: cab('MONTO GASOLINA VENTAS IVA', 'D99694'), D: cab('LITROS DO', '8EB4E3'), E: cab('LITROS GE', 'D99694'),
        F: cab('PRECIO DO', '8EB4E3'), G: cab('PRECIO GE', 'D99694') });
      const tot = { bdo: 0, bge: 0, ldo: 0, lge: 0 };
      dias.forEach((f) => {
        const d = dia[f];
        const v = (g) => { const p = d && d.calc.porGrupo[g]; const lit = p ? C.n((p.salidas || {}).post_pago) : 0; const pr = p ? C.n(p.precio) : 0; return { lit, pr, bs: C.r2(lit * pr) }; };
        const D = v('diesel'), G = v('gasolina');
        tot.bdo += D.bs; tot.bge += G.bs; tot.ldo += D.lit; tot.lge += G.lit;
        R(13.5, { A: c(U.fecha(f), 'c t', { bg: 'FFFF99' }), B: c(d ? num(D.bs, 2) : '', 'd t', { bg: 'EEECE1' }), C: c(d ? num(G.bs, 2) : '', 'd t', { bg: 'EEECE1' }),
          D: c(d ? num(D.lit, 2) : '', 'd t', { bg: 'C6D9F1' }), E: c(d ? num(G.lit, 2) : '', 'd t', { bg: 'F2DCDB' }), F: c(d ? U.num(D.pr, 2) : '', 'd t'), G: c(d ? U.num(G.pr, 2) : '', 'd t') });
      });
      R(15, { A: c('TOTAL', 'b c t', { bg: 'FFFF99' }), B: c(num(tot.bdo, 2), 'b d t', { bg: '7F7F7F' }), C: c(num(tot.bge, 2), 'b d t', { bg: '7F7F7F' }), D: c(num(tot.ldo, 2), 'b d t', { bg: '558ED5' }), E: c(num(tot.lge, 2), 'b d t', { bg: '558ED5' }) });
      R(12.75, {});
      R(13.5, { A: c('TOTAL GENERAL DE VENTAS (DO)', 'b t', { s: 3, bg: '92D050' }), D: vd(num(tot.ldo, 3)), E: vd(num(tot.bdo, 2)) });
      R(13.5, { A: c('TOTAL GENERAL DE VENTAS (GE)', 'b t', { s: 3, bg: '92D050' }), D: vd(num(tot.lge, 3)), E: vd(num(tot.bge, 2)) });
      return { html: vacioMes + `<table class="xl">${X.colgroup([12, 14, 14, 12, 12, 10, 10, 4, 4, 4])}<tbody>${h}</tbody></table>
        <p class="ayuda">Los litros son los «Post pagos» que se anotan en el Arqueo general diario de cada día; el monto es litros × precio del día. En su Excel esta hoja también lista cada factura post pago (cliente, institución y N° de factura) tomada del libro de ventas: esa lista se agrega cuando el sistema guarde las facturas una por una.</p>` };
    }

    // ---------- RESUMEN PAGO ANTICIPADO: entregas por día y saldo (DO, GE, GNV lado a lado) ----------
    function hojaAnticipado() {
      const BL = [['diesel', 'DIESEL OIL', 'FFFFFF,4F81BD', 'FFFFFF,558ED5', 'Lts.'], ['gasolina', 'GASOLINA ESPECIAL', 'FFFFFF,FC3210', 'FFFFFF,FC3210', 'Lts.'], ['gnv', 'GNV', 'CCFF99', 'CCFF99', 'm³']];
      const COLS = 'ABCDEFGHIJKLMNOPQRS'.split('');
      const ini = { C: 0, I: 1, O: 2 };
      const colsDe = (k) => { const b = COLS.indexOf(['C', 'I', 'O'][k]); return COLS.slice(b, b + 5); };
      let h = '';
      const R = (alto, celdas) => (h += X.filaXL(COLS, alto, celdas));
      R(20.25, { H: c(U.esc(P.nombreLargo(estNombre).replace('ESTACIÓN', 'ESTACION')), 'b c s16', { s: 6 }) });
      R(18, { H: c('RESUMEN DE ENTREGA DE DIESEL Y GASOLINA', 'b c s14', { s: 6 }) });
      R(18, { H: c('PAGO ANTICIPADO', 'b c s14', { s: 6 }) });
      R(18, { H: c(tituloMes, 'b c s14', { s: 6 }) });
      R(8, {});
      const f6 = { A: c('', 't', { s: 2 }) };
      BL.forEach(([, t, bg], k) => (f6[colsDe(k)[0]] = c(t, 'b c t s12 md', { s: 5, bg })));
      R(16.5, f6);
      const cab = (t, bg) => c(t, 'b c m w s8 dd', { bg });
      const f7 = { A: cab('FECHA', 'FFFFFF,558ED5'), B: cab('INSTRUCTIVO', 'FFFFFF,558ED5') };
      BL.forEach(([, , , bg, u], k) => {
        const [c1, c2, c3, c4, c5] = colsDe(k);
        f7[c1] = cab('PAGO ANTICIPADO Bs.', bg); f7[c2] = cab(`ENTREGA (${u})`, bg); f7[c3] = cab('IMPORTE ENTREGADO Bs.', bg); f7[c4] = cab(`SALDO (${u})`, bg); f7[c5] = cab('IMPORTE SALDO Bs.', bg);
      });
      R(30, f7);
      // Saldo anterior: todavía no se guarda en el sistema (en su Excel se escribe a mano)
      const f9 = { A: c(U.fecha(U.sumarDias(desde, -1)), 'c t', { bg: 'FFC000' }), B: c('', 't') };
      BL.forEach((_, k) => { const [c1, , c3, c4, c5] = colsDe(k); f9[c1] = c('SALDO ANTERIOR', 'b t s9', { s: 2, bg: 'FFC000' }); f9[c3] = c('', 't', { bg: 'FFC000' }); f9[c4] = c('—', 'b d t', { bg: 'FFFF00', title: 'El saldo del mes anterior aún no se carga en el sistema' }); f9[c5] = c('—', 'b d t', { bg: 'FFFF00', title: 'El saldo del mes anterior aún no se carga en el sistema' }); });
      R(13.5, f9);
      const tot = BL.map(() => ({ lit: 0, bs: 0 }));
      const saldo = BL.map(() => 0);
      dias.forEach((f) => {
        const d = dia[f];
        const fila = { A: c(U.fecha(f), 'c t', { bg: 'FFC000' }), B: c('', 't', { bg: 'FFFFFF' }) };
        BL.forEach(([g], k) => {
          const [c1, c2, c3, c4, c5] = colsDe(k);
          const p = d && d.calc.porGrupo[g]; const s = (p && p.salidas) || {};
          const lit = p ? C.n(s.anticipado) + C.n(s.instructivo) : 0; const pr = p ? C.n(p.precio) : 0; const bs = C.r2(lit * pr);
          const pago = d ? C.n(S.srv.pagosAnticipadosDia(d.datos, d.facturado)[g]) : 0;
          tot[k].lit += lit; tot[k].bs += bs; tot[k].pago = (tot[k].pago || 0) + pago; saldo[k] = C.r2(saldo[k] + pago - bs);
          fila[c1] = c(pago ? num(pago, 2) : '', 'd t', { bg: 'FFFFFF' }); fila[c2] = c(p ? num(lit, 2) : '', 'd t', { bg: 'FFFFFF' }); fila[c3] = c(p ? num(bs, 2) : '', 'd t', { bg: 'FFFF99' });
          fila[c4] = c('', 'd t', { bg: 'FFFF99' }); fila[c5] = c(p ? num(saldo[k], 2) : '', 'd t', { bg: 'FFFF99', title: 'Saldo sin el saldo del mes anterior (aún no se carga)' });
        });
        R(13.5, fila);
      });
      const ft = { A: c('TOTAL PARC.', 'b t s9', { s: 2, bg: 'FFFF99' }) };
      BL.forEach((_, k) => { const [c1, c2, c3, c4, c5] = colsDe(k); ft[c1] = c(num(tot[k].pago || 0, 2), 'b d t', { bg: 'C0C0C0' }); ft[c2] = c(num(tot[k].lit, 2), 'b d t', { bg: 'FFC000' }); ft[c3] = c(num(tot[k].bs, 2), 'b d t', { bg: 'C0C0C0' }); ft[c4] = c('', 't', { bg: 'C0C0C0' }); ft[c5] = c('', 't', { bg: 'C0C0C0' }); });
      R(15, ft);
      void ini;
      return { html: vacioMes + `<table class="xl">${X.colgroup([11.43, 15, 11, 12.14, 12.57, 11.43, 12.43, 4.14, 11.43, 11.43, 12.29, 11.43, 12.43, 3.86, 11.43, 11.43, 12.57, 11.43, 12.43])}<tbody>${h}</tbody></table>
        <p class="ayuda">Las entregas son los «Pre pagos» (más instructivo) que se anotan en el Arqueo general diario de cada día, por el precio del día. «Pago anticipado Bs.» es lo que se anota en la pestaña Cuadre IVA del día en que el cliente pagó por adelantado. El saldo del mes anterior todavía no se carga en el sistema, por eso el saldo parte de cero.</p>` };
    }

    // ---------- CONSUMO PROPIO y VALES - PRE-PAGO: un renglón por vale (los carga el supervisor o el administrador) ----------
    const PROD_VALE = { gasolina: 'GE', diesel: 'DO', gnv: 'GNV' };
    const grupoPrecioDe = (g) => { const p = S.cat.productos.find((x) => x.grupo_deposito === g && x.tipo !== 'glp'); return p ? p.grupo_precio : g; };
    const precioVale = (v) => S.srv.precioEn(grupoPrecioDe(v.grupo), v.fecha).nac;
    function hojaVales(tipo) {
      const cons = tipo === 'consumo';
      const lista = vales.filter((v) => v.tipo === tipo && !v.anulado).sort((a, b) => a.fecha.localeCompare(b.fecha) || String(a.numero).localeCompare(String(b.numero), 'es', { numeric: true }));
      const anulados = vales.filter((v) => v.tipo === tipo && v.anulado).length;
      const cols = cons
        ? [['FECHA DE RETIRO', 14.43], ['UNIDAD DE ORIGEN', 14.43], ['CLIENTE', 12.57], ['C.I.', 11.86], ['NOMBRE', 30], ['PLACA', 10.57], ['NUMERO DE VALE', 11.86], ['FACTURA', 13], ['LITROS RETIRADO', 11.57], ['EQUIVALENTE', 12], ['PRODUCTO', 10]]
        : [['FECHA DE RETIRO', 11], ['CLIENTE', 24], ['N° VALES', 24], ['FACTURA', 9], ['(LTS - M3) RETIRADOS', 9], ['IMPORTE (BS)', 10], ['PRODUCTO', 9], ['CONDUCTOR', 16], ['C.I.', 11], ['PLACA', 11]];
      const COLS = cols.map((_, i) => String.fromCharCode(65 + i));
      let h = '';
      const R = (alto, celdas) => (h += X.filaXL(COLS, alto, celdas));
      const titulo = cons ? `REGISTRO VALES CONSUMO PROPIO ${tituloMes}  (E.E.S.S. ${U.esc(corto)})` : `REGISTRO VALES PRE PAGO ${tituloMes} EESS ${U.esc(corto)}`;
      R(19.5, { A: c(titulo, 'b c s14', { s: COLS.length }) });
      const cab = {}; cols.forEach(([t], i) => (cab[COLS[i]] = c(t, 'b c m w s8 md', { bg: '92D050' })));
      R(30, cab);
      const tot = {}; const porCli = {}; const porDia = {};
      lista.forEach((v) => {
        const lit = C.n(v.litros); const bs = C.r2(lit * precioVale(v)); const pr = PROD_VALE[v.grupo] || v.grupo;
        tot[v.grupo] = tot[v.grupo] || { lit: 0, bs: 0 }; tot[v.grupo].lit += lit; tot[v.grupo].bs += bs;
        const kc = v.grupo + '|' + v.cliente; porCli[kc] = porCli[kc] || { g: v.grupo, cli: v.cliente, lit: 0, bs: 0 }; porCli[kc].lit += lit; porCli[kc].bs += bs;
        const kd = v.fecha + '|' + v.grupo; porDia[kd] = (porDia[kd] || 0) + lit;
        const t = (x, k) => c(U.esc(x ?? ''), k || 't', { title: 'Tocar para corregir o anular' });
        const fila = cons
          ? { A: t(U.fecha(v.fecha), 'c t'), B: t(v.unidad), C: t(v.cliente), D: t(v.ci), E: t(v.conductor), F: t(v.placa), G: t(v.numero, 'c t'), H: t(v.factura || 'NO REGISTRA'), I: c(U.num(lit, 2), 'd t'), J: c(U.num(bs, 2), 'c t'), K: t(pr, 'c t') }
          : { A: t(U.fecha(v.fecha), 'c t'), B: t(v.cliente), C: t(v.numero, 'c t'), D: t(v.factura), E: c(U.num(lit, 2), 'd t'), F: c(U.num(bs, 2), 'c t'), G: t(pr, 'c t'), H: t(v.conductor), I: t(v.ci), J: t(v.placa) };
        h += X.filaXL(COLS, 15, fila).replace('<tr', `<tr class="fila-vale" data-vale="${U.esc(v.id)}"`);
      });
      if (!lista.length) R(15, { A: c(`Todavía no hay vales cargados en ${U.esc(tituloMes.toLowerCase())}.`, 't s9', { s: COLS.length }) });
      R(8, {});
      const gs = ['diesel', 'gasolina', 'gnv'].filter((g) => tot[g] || gruposMes.includes(g));
      const [cL, cB] = cons ? ['I', 'J'] : ['E', 'F'];
      gs.forEach((g) => {
        const x = tot[g] || { lit: 0, bs: 0 };
        R(15, { [cons ? 'E' : 'A']: c(`TOTAL GENERAL DE VENTAS (${PROD_VALE[g]})`, 'b t', { s: 4, bg: '92D050' }), [cL]: c(U.num(x.lit, 2), 'b d t', { bg: '92D050' }), [cB]: c(U.num(x.bs, 2), 'b c t', { bg: '92D050' }) });
      });
      // Totales por cliente (como los cuadros de abajo de su Excel)
      const colorDe = { diesel: '#95B3D7', gasolina: '#D99694', gnv: '#CCFF99' };
      const nomDe = { diesel: 'DIESEL (DO)', gasolina: 'GASOLINA (GE)', gnv: 'GNV' };
      const cuadros = gs.filter((g) => tot[g]).map((g) => {
        const filas = Object.values(porCli).filter((x) => x.g === g).sort((a, b) => a.cli.localeCompare(b.cli));
        return `<table class="xl mini-xl"><tr><td class="b t" style="background:${colorDe[g]}">${nomDe[g]}</td><td class="b c t">LITROS</td><td class="b c t">IMPORTE (Bs.)</td></tr>
          ${filas.map((x) => `<tr><td class="t">${U.esc(x.cli)}</td><td class="d t">${U.num(x.lit, 2)}</td><td class="d t">${U.num(x.bs, 2)}</td></tr>`).join('')}
          <tr><td class="b d t">TOTAL</td><td class="b d t" style="background:#92D050">${U.num(tot[g].lit, 2)}</td><td class="b d t" style="background:#92D050">${U.num(tot[g].bs, 2)}</td></tr></table>`;
      }).join('');
      // Control: litros de los vales contra lo anotado en el Arqueo general diario
      const campo = cons ? (s) => C.n(s.consumo) : (s) => C.n(s.anticipado) + C.n(s.instructivo);
      const difs = [];
      dias.forEach((f) => ['diesel', 'gasolina', 'gnv'].forEach((g) => {
        const p = dia[f] && dia[f].calc.porGrupo[g]; const enCierre = p ? campo(p.salidas || {}) : 0; const enVales = porDia[f + '|' + g] || 0;
        if ((p || enVales) && Math.abs(enCierre - enVales) > 0.005) difs.push(`<li>${U.fecha(f)} · ${PROD_VALE[g]}: vales ${U.num(enVales, 2)} L; arqueo general ${dia[f] ? U.num(enCierre, 2) + ' L' : 'sin cierre'}</li>`);
      }));
      const nombreCampo = cons ? '«Consumo propio»' : '«Pre pagos» (más instructivo)';
      const html = `<div class="acciones-hoja"><button class="primario" id="vale-nuevo">+ Agregar vale</button>${anulados ? `<span class="ayuda">${anulados} vale(s) anulado(s) no se muestran.</span>` : ''}</div>
        ${difs.length ? `<div class="aviso amarillo"><b>Los litros de los vales no coinciden con ${nombreCampo} del Arqueo general diario:</b><ul>${difs.join('')}</ul></div>` : ''}
        <table class="xl tabla-vales">${X.colgroup(cols.map((x) => x[1]))}<tbody>${h}</tbody></table>
        <div class="cuadros-vales">${cuadros}</div>
        <p class="ayuda">Cada vale lo cargan el supervisor o el administrador con «Agregar vale». Los vales no generan factura en Hydra, por eso no entran en el cuadre con el libro de ventas. Para corregir o anular un vale, tóquelo en la tabla. El importe es litros × precio del día (hoja PRECIOS).</p>`;
      return { html, despues: (raiz) => {
        const b = raiz.querySelector('#vale-nuevo'); if (b) b.onclick = () => editarVale(tipo, null);
        raiz.querySelectorAll('tr.fila-vale').forEach((tr) => (tr.onclick = () => editarVale(tipo, vales.find((v) => v.id === tr.dataset.vale))));
      } };
    }

    async function editarVale(tipo, v) {
      if (!tablaVales) { U.toast('Falta ejecutar en Supabase el archivo supabase/migracion_2026-12-08_vales.sql', 'error'); return; }
      const cons = tipo === 'consumo';
      const previos = vales.filter((x) => x.tipo === tipo);
      const unicos = (k) => [...new Set(previos.map((x) => x[k]).filter(Boolean))].sort();
      const dl = (id, k) => `<datalist id="${id}">${unicos(k).map((x) => `<option value="${U.esc(x)}">`).join('')}</datalist>`;
      const val = (k) => U.esc(v ? v[k] ?? '' : '');
      const gs = ['diesel', 'gasolina', 'gnv'].filter((g) => gruposMes.includes(g) || (v && v.grupo === g));
      const ultimo = previos[previos.length - 1] || {};
      const html = `<div class="form-grid">
        <label class="campo"><span>Fecha de retiro</span><input type="date" name="fecha" value="${v ? v.fecha : (U.hoy().slice(0, 7) === mes ? U.hoy() : desde)}"></label>
        <label class="campo"><span>Producto</span><select name="grupo">${gs.map((g) => `<option value="${g}"${(v ? v.grupo : ultimo.grupo) === g ? ' selected' : ''}>${PROD_VALE[g]}</option>`).join('')}</select></label>
        ${cons ? `<label class="campo"><span>Unidad de origen</span><input name="unidad" list="dl-unidad" value="${val('unidad')}" placeholder="DCOR, DRSB…">${dl('dl-unidad', 'unidad')}</label>` : ''}
        <label class="campo"><span>Cliente</span><input name="cliente" list="dl-cliente" value="${val('cliente')}" placeholder="${cons ? 'DCSC, DRSB…' : 'Institución'}">${dl('dl-cliente', 'cliente')}</label>
        <label class="campo"><span>N° de vale</span><input name="numero" value="${val('numero')}"></label>
        ${cons ? '' : `<label class="campo"><span>Factura del pago anticipado (opcional)</span><input name="factura" value="${val('factura')}" title="El vale no genera factura en Hydra; aquí va, si se quiere, la factura emitida cuando el cliente pagó por adelantado"></label>`}
        <label class="campo"><span>Litros (m³ si es GNV)</span><input name="litros" type="number" step="0.001" min="0" inputmode="decimal" value="${val('litros')}"></label>
        <label class="campo"><span>C.I. del conductor</span><input name="ci" list="dl-ci" value="${val('ci')}">${dl('dl-ci', 'ci')}</label>
        <label class="campo"><span>Nombre del conductor</span><input name="conductor" list="dl-conductor" value="${val('conductor')}">${dl('dl-conductor', 'conductor')}</label>
        <label class="campo"><span>Placa</span><input name="placa" list="dl-placa" value="${val('placa')}">${dl('dl-placa', 'placa')}</label>
        <label class="campo ancho"><span>Observaciones</span><input name="observaciones" value="${val('observaciones')}"></label>
        </div><p class="ayuda" id="vale-importe"></p>`;
      const botones = [{ texto: 'Cancelar', valor: null }];
      if (v) botones.push({ texto: 'Anular vale', valor: 'anular', clase: 'peligro' });
      botones.push({ texto: v ? 'Guardar cambios' : 'Guardar vale', valor: 'guardar', clase: 'primario' });
      const r = await U.dialogo({
        titulo: (v ? 'Corregir vale' : 'Nuevo vale') + (cons ? ' de consumo propio' : ' pre-pago'), html, botones, ancho: true,
        alAbrir: (d) => {
          const q = (n) => d.querySelector(`[name=${n}]`);
          const imp = () => { const lit = C.n(q('litros').value); const pr = q('fecha').value ? precioVale({ grupo: q('grupo').value, fecha: q('fecha').value }) : 0; d.querySelector('#vale-importe').textContent = lit ? `Importe: ${U.num(lit, 2)} × ${U.num(pr, 2)} = Bs ${U.num(C.r2(lit * pr), 2)} (precio del ${U.fecha(q('fecha').value)})` : ''; };
          ['litros', 'fecha', 'grupo'].forEach((n) => q(n).addEventListener('input', imp)); imp();
          // Al escribir un C.I. ya usado, completa el nombre (y la placa si está vacía)
          q('ci').addEventListener('change', () => { const x = [...previos].reverse().find((p) => p.ci && p.ci === q('ci').value.trim()); if (x) { if (!q('conductor').value) q('conductor').value = x.conductor || ''; if (!q('placa').value) q('placa').value = x.placa || ''; } });
        },
        validar: (valor, d) => {
          if (valor !== 'guardar') return null;
          const q = (n) => d.querySelector(`[name=${n}]`).value.trim();
          if (!q('fecha')) return 'Indica la fecha de retiro.';
          if (!q('cliente')) return 'Indica el cliente.';
          if (!q('numero')) return 'Indica el número de vale.';
          if (!(C.n(q('litros')) > 0)) return 'Los litros deben ser mayores que cero.';
          const dup = vales.find((x) => x.tipo === tipo && !x.anulado && x.id !== (v && v.id) && String(x.numero).trim() === q('numero') && x.cliente === q('cliente'));
          if (dup) return `Ya existe el vale ${q('numero')} de ${q('cliente')} (${U.fecha(dup.fecha)}).`;
          return null;
        },
      });
      if (!r) return;
      try {
        if (r.valor === 'anular') {
          const motivo = await U.pedirTexto('Anular vale ' + v.numero, 'Motivo de la anulación', { textoBoton: 'Anular' });
          if (!motivo) return;
          await S.db.actualizar('vales', v.id, { anulado: true, motivo_cambio: 'Anulado: ' + motivo });
          U.toast('Vale anulado.');
        } else {
          const d = r.datos; const t = (k) => (d[k] || '').trim() || null;
          const fila = { tipo, fecha: d.fecha, cliente: t('cliente'), unidad: cons ? t('unidad') : null, numero: t('numero'), factura: cons ? null : t('factura'), litros: C.n(d.litros), grupo: d.grupo, conductor: t('conductor'), ci: t('ci'), placa: t('placa'), observaciones: t('observaciones') };
          if (v) {
            const motivo = await U.pedirTexto('Corregir vale ' + v.numero, 'Motivo de la corrección', { textoBoton: 'Guardar' });
            if (!motivo) return;
            await S.db.actualizar('vales', v.id, { ...fila, motivo_cambio: motivo });
          } else await S.db.insertar('vales', { ...fila, estacion_id: 1, registrado_por: (S.db.perfil() || {}).nombre || null });
          U.toast('Vale guardado.');
        }
        await V.consolidado(cont, soloIva);
      } catch (e) { U.toast(e.message, 'error'); }
    }

    function hojaPendiente(hj) {
      return { html: `<div class="hoja-pendiente"><h2>${U.esc(hj.t)}</h2><p>${U.esc(hj.d)}</p>
        <p><b>Esta hoja todavía no está en el sistema.</b> Llega en ${PASOS[hj.paso]}. Mientras tanto sigue usándola en tu Excel.</p></div>` };
    }

    // Una página por cada día del rango elegido, como las páginas del Excel
    function porDia(hacer) {
      const lista = diasRango();
      if (!lista.length) return { html: '<div class="aviso azul">Elige un rango de fechas dentro del mes.</div>' };
      return { html: vacioMes + lista.map((f) => `<section class="pagina-dia"><div class="dia-xl">${U.fecha(f)}${dia[f] ? '' : ' · <span class="etiqueta gris">Sin cierre</span>'}</div>${hacer(f).html}</section>`).join('') };
    }
    function armar(id) {
      const hj = HOJAS.find((x) => x.id === id);
      if (!hj.listo) return hojaPendiente(hj);
      if (id === 'arq') return hojaArq(diasRango());
      if (id === 'iva') return hojaIva();
      if (id === 'libro') return hojaLibro();
      if (id.startsWith('fin-')) { const g = id.slice(4); return gruposMes.includes(g) || dias.some((f) => dia[f] && dia[f].calc.porGrupo[g]) ? hojaFin(g) : { html: `<div class="aviso azul">No hay ventas de ${U.esc(P.BLOQUE[g].financiera)} en este mes (el producto no está activo en el catálogo).</div>${hojaFin(g).html}` }; }
      if (id === 'syr') return hojaSyr();
      if (id === 'metters') return hojaMetters(P.ORDEN, false);
      if (id.startsWith('metter-')) return hojaMetters([id.slice(7)], true);
      if (id === 'vta') return hojaVta();
      if (id === 'precios') return hojaPrecios();
      if (id === 'consolidado') return hojaConsolidado();
      if (id === 'analitico') return porDia((f) => hojaAnalitico(f, true));
      if (id === 'arqcaja') return porDia((f) => hojaArqCaja(f, true));
      if (id === 'ejemplo') return porDia((f) => hojaRecibo('nac', f, true));
      if (id === 'ro') return porDia((f) => hojaRecibo('ro', f, true));
      if (id === 'postpagos') return hojaPostPagos();
      if (id === 'anticipado') return hojaAnticipado();
      if (id === 'consumo' || id === 'vales') {
        const r = hojaVales(id === 'consumo' ? 'consumo' : 'prepago');
        if (!tablaVales) r.html = '<div class="aviso amarillo"><b>Para cargar vales falta preparar la base de datos.</b> Ejecute en Supabase el archivo <code>supabase/migracion_2026-12-08_vales.sql</code>.</div>' + r.html;
        return r;
      }
      return hojaPendiente(hj);
    }

    const opciones = HOJAS.map((hj) => `<option value="${hj.id}"${hj.id === hojaId ? ' selected' : ''}>${U.esc(hj.t)}${hj.n ? ' · ' + U.esc(hj.n) : ''}${hj.listo ? '' : ' (próximamente)'}</option>`).join('');
    const pestanas = HOJAS.map((hj) => `<button type="button" data-h="${hj.id}" class="${hj.id === hojaId ? 'activa' : ''}${hj.listo ? '' : ' pend'}"${hj.color ? ` style="--tab:#${hj.color}"` : ''}>${U.esc(hj.t)}</button>`).join('');
    cont.innerHTML = `
      <div class="titulo-pag"><h1>${soloIva ? 'Cuadre IVA' : 'Consolidado de líquidos'} · ${U.esc(tituloMes)}</h1>
        ${soloIva ? '' : `<div class="acciones"><button id="exp" ${conCierre.length ? '' : 'disabled'}>Exportar mes a Excel</button></div>`}</div>
      <form class="filtros tarjeta" id="f-libro">
        <label class="campo"><span>Mes</span><input type="month" name="mes" value="${mes}" max="${mesDe(U.hoy())}"></label>
        <label class="campo campo-hoja"${soloIva ? ' style="display:none"' : ''}><span>Hoja</span><select name="hoja" id="sel-hoja">${opciones}</select></label>
        ${soloIva ? '' : '<button type="button" id="ant" title="Hoja anterior">◀</button><button type="button" id="sig" title="Hoja siguiente">▶</button>'}
        <div class="campo-rango" id="rango"><label class="campo"><span>Desde</span><input type="date" id="r-desde" min="${desde}" max="${hasta}" value="${rDesde}"></label>
          <label class="campo"><span>Hasta</span><input type="date" id="r-hasta" min="${desde}" max="${hasta}" value="${rHasta}"></label></div>
      </form>
      <p class="ayuda">${conCierre.length} de ${dias.length} días con arqueos.${soloIva ? '' : ' Las hojas marcadas «próximamente» llegan en los siguientes pasos.'}</p>
      <div class="libro-xl libro-mes">
        <div class="hoja-xl" id="hoja"></div>
        <div class="pestanas-xl abajo" role="tablist">${pestanas}</div>
      </div>`;

    const $ = (s) => cont.querySelector(s);
    const mostrarHoja = (id) => {
      hojaId = id;
      $('#sel-hoja').value = id;
      cont.querySelectorAll('.pestanas-xl button').forEach((b) => b.classList.toggle('activa', b.dataset.h === id));
      const act = cont.querySelector(`.pestanas-xl button[data-h="${id}"]`); const barra = act && act.parentElement; if (barra) barra.scrollLeft = Math.max(0, act.offsetLeft - barra.clientWidth / 2 + act.offsetWidth / 2);
      const hj = HOJAS.find((h) => h.id === id) || {};
      $('#rango').hidden = !hj.rango;
      const r = armar(id);
      const caja = $('#hoja');
      caja.innerHTML = r.html;
      if (r.despues) r.despues(caja);
      history.replaceState(null, '', `#/${base}?mes=${mes}&hoja=${id}` + (hj.rango && (rDesde !== desde || rHasta !== hasta) ? `&desde=${rDesde}&hasta=${rHasta}` : ''));
      // marca la hoja en el menú lateral y conserva el mes en sus enlaces
      if (soloIva) document.querySelectorAll('.grupo[data-g="iva"] .grupo-items a').forEach((a) => { const h = /hoja=libro/.test(a.getAttribute('href')) ? 'libro' : 'iva'; a.classList.toggle('activo', h === id); a.setAttribute('href', `#/cuadre-iva?hoja=${h}&mes=${mes}`); });
      if (!soloIva) document.querySelectorAll('[data-hoja-menu]').forEach((a) => { a.classList.toggle('activo', a.dataset.hojaMenu === id); a.setAttribute('href', `#/consolidado?hoja=${a.dataset.hojaMenu}&mes=${mes}`); });
    };
    const mover = (paso) => { const i = HOJAS.findIndex((h) => h.id === hojaId); const j = (i + paso + HOJAS.length) % HOJAS.length; mostrarHoja(HOJAS[j].id); };
    $('#sel-hoja').onchange = (e) => mostrarHoja(e.target.value);
    if (!soloIva) { $('#ant').onclick = () => mover(-1); $('#sig').onclick = () => mover(1); }
    cont.querySelectorAll('.pestanas-xl button').forEach((b) => (b.onclick = () => mostrarHoja(b.dataset.h)));
    $('#f-libro').mes.onchange = (e) => { if (e.target.value) S.ir(soloIva ? `cuadre-iva?mes=${e.target.value}&hoja=${hojaId}` : `consolidado?mes=${e.target.value}&hoja=${hojaId}`); };
    $('#f-libro').onsubmit = (e) => e.preventDefault();
    const cambiarRango = () => {
      const a = enMes($('#r-desde').value) || desde, b = enMes($('#r-hasta').value) || hasta;
      rDesde = a; rHasta = b < a ? a : b; $('#r-hasta').value = rHasta;
      mostrarHoja(hojaId);
    };
    $('#r-desde').onchange = cambiarRango; $('#r-hasta').onchange = cambiarRango;
    if (!soloIva) $('#exp').onclick = () => {
      const porFecha = Object.fromEntries(conCierre.map((f) => [f, dia[f].arqueos]));
      S.exportarCierresExcel(`SAES_consolidado_${mes}.xlsx`, conCierre.map((f) => S.srv.cierreParaExcel(R.dias[f])), S.cat.productos, estNombre, porFecha);
    };
    mostrarHoja(hojaId);
  };
})();
