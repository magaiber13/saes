/* SAES · exportación del arqueo general diario a Excel con el formato y las fórmulas de la planilla
   "Consolidado ES Mariscal Sucre" (colores, bordes, anchos, fuentes y formatos de número copiados de ella):
   - "Arq. General D.":  un bloque por día como en la planilla: dispenser → mangueras (INICIO, FINAL, LITROS, MONTO),
                         parciales, total por producto, salidas sin cobro, arqueo de billetes y depósitos.
   - "P. Financiera DO/GE/GNV": encabezados de la fila 6 y una fila por día desde la fila 7 (columnas A a S),
                         con K, L, M y S como fórmulas y el volumen total enlazado al Arq. General.
   - "Cuadre IVA":       facturado (libro de ventas de Hydra) − venta sin restar post pago (columna U «Cuadre IVA») − precio internacional = 0.
   Cada fórmula lleva su valor calculado, así el archivo se ve bien aunque Excel no recalcule.
   Usa la librería xlsx-js-style (SheetJS con estilos). */
(function () {
  const S = window.SAES; const C = S.calc;
  const NEGRO = { rgb: '000000' };
  const NF2 = '#,##0.00', NF3 = '0.000', NFD = 'dd/mm/yyyy;@';
  const NF_FIN3 = '_(* #,##0.000_);_(* \\(#,##0.000\\);_(* "-"??_);_(@_)';
  const NF_FIN2 = '_(* #,##0.00_);_(* \\(#,##0.00\\);_(* "-"??_);_(@_)';
  const NF_NUM = '_(* ###0_);_(* \\(###0\\);_(* "-"??_);_(@_)';

  const serial = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000; };
  const hojaRef = (nombre) => `'${nombre.replace(/'/g, "''")}'`;
  const col = (c) => XLSX.utils.encode_col(c);
  const L2C = (letra) => XLSX.utils.decode_col(letra);

  /* Estilo a partir de claves cortas (las mismas de la pantalla):
     b negrita, i cursiva, c centro, d derecha, m medio, w ajustar texto, t borde fino, md borde medio, dd borde doble,
     bl2 borde izquierdo doble, bbm borde inferior medio, s<n> tamaño */
  function estilo(k, o) {
    o = o || {};
    const ks = String(k || '').split(/\s+/).filter(Boolean);
    const tiene = (x) => ks.includes(x);
    const tam = ks.find((x) => /^s\d+$/.test(x));
    const st = { font: { name: o.fuente || 'Arial', sz: tam ? Number(tam.slice(1)) : (o.sz || 10), bold: tiene('b'), italic: tiene('i'), color: NEGRO } };
    const al = {};
    if (tiene('c')) al.horizontal = 'center'; if (tiene('d')) al.horizontal = 'right'; if (tiene('izq')) al.horizontal = 'left';
    if (tiene('m')) al.vertical = 'center'; if (tiene('w')) al.wrapText = true;
    if (Object.keys(al).length) st.alignment = al;
    const lado = (style) => ({ style, color: NEGRO });
    let bd = null;
    if (tiene('t')) bd = 'thin'; if (tiene('md')) bd = 'medium'; if (tiene('dd')) bd = 'double';
    if (bd) st.border = { top: lado(bd), bottom: lado(bd), left: lado(bd), right: lado(bd) };
    if (tiene('bl2')) st.border = { ...(st.border || {}), left: lado('double') };
    if (tiene('bbm')) st.border = { ...(st.border || {}), bottom: lado('medium') };
    if (o.bg) st.fill = { patternType: 'solid', fgColor: { rgb: o.bg } };
    if (o.nf) st.numFmt = o.nf;
    return st;
  }

  S.xlsHoja = (fuente) => Hoja(fuente);
  function Hoja(fuente) {
    const ws = {}; let maxR = 0, maxC = 0; const merges = [], altos = [];
    const dir = (r, c) => XLSX.utils.encode_cell({ r, c });
    // celda(r, c, valor, k, opciones): valor puede ser texto, número, {f, v} fórmula o {fecha}
    const celda = (r, c, valor, k, o) => {
      o = o || {};
      const st = estilo(k, { fuente, ...o });
      let cell;
      if (valor && typeof valor === 'object' && 'f' in valor) cell = typeof valor.v === 'string' ? { t: 's', f: valor.f, v: valor.v } : { t: 'n', f: valor.f, v: C.n(valor.v) };
      else if (valor && typeof valor === 'object' && 'fecha' in valor) cell = valor.fecha ? { t: 'n', v: serial(valor.fecha) } : { t: 's', v: '-' };
      else if (typeof valor === 'number') cell = { t: 'n', v: valor };
      else if (valor === null || valor === undefined || valor === '') cell = { t: 's', v: '' };
      else cell = { t: 's', v: String(valor) };
      if (o.nf) cell.z = o.nf;
      cell.s = st;
      ws[dir(r, c)] = cell; maxR = Math.max(maxR, r); maxC = Math.max(maxC, c);
      const span = o.s || 1;
      if (span > 1) {
        merges.push({ s: { r, c }, e: { r, c: c + span - 1 } });
        for (let i = 1; i < span; i++) { ws[dir(r, c + i)] = { t: 's', v: '', s: st }; maxC = Math.max(maxC, c + i); }
      }
      return dir(r, c);
    };
    return {
      ws, dir, celda,
      alto: (r, pt) => { altos[r] = { hpt: pt }; maxR = Math.max(maxR, r); },
      cerrar: (anchos, ocultas) => {
        ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: Math.max(maxC, anchos.length - 1) } });
        ws['!cols'] = anchos.map((w, i) => ({ wch: w, hidden: (ocultas || []).includes(i) || undefined }));
        ws['!rows'] = altos;
        if (merges.length) ws['!merges'] = merges;
        return ws;
      },
    };
  }

  // cierres: [{fecha, datos, calculo, estado}]; arqueosPorFecha: {fecha: [arqueos]} para el arqueo de billetes
  S.exportarCierresExcel = (archivo, cierres, productos, estacionNombre, arqueosPorFecha) => {
    const estacion = S.cat && S.cat.estacion;
    if (!window.XLSX) { S.u.toast('No se encontró la librería de Excel.', 'error'); return; }
    const P = S.planilla;
    cierres = cierres.filter(Boolean).slice().sort((a, b) => a.fecha.localeCompare(b.fecha));
    const corto = P.nombreCorto(estacionNombre);
    const prodPorId = Object.fromEntries(productos.map((p) => [p.id, p]));
    const grupos = [];
    cierres.forEach((c) => Object.keys((c.calculo && c.calculo.porGrupo) || {}).forEach((g) => { if (!grupos.includes(g)) grupos.push(g); }));
    grupos.sort((a, b) => P.ORDEN.indexOf(a) - P.ORDEN.indexOf(b));
    const wb = XLSX.utils.book_new();
    const AG = 'Arq. General D.';
    const nombreFin = (g) => 'P. Financiera ' + P.BLOQUE[g].codigo;
    // Filas de P. Financiera por día y producto (se conocen antes de escribir, para enlazar entre hojas)
    const filaFin = {};
    grupos.forEach((g) => { let r = 7; cierres.forEach((c) => { if ((c.calculo.porGrupo || {})[g]) filaFin[c.fecha + '|' + g] = r++; }); });
    const refAG = {}; // fecha|grupo -> {total, fechaDep, comprobante}

    // ---------- Arq. General D. ----------
    const ag = Hoja('Arial');
    let r = 0;
    cierres.forEach((cz) => {
      const datos = cz.datos || {}; const calc = cz.calculo || {}; const pg = calc.porGrupo || {};
      const bloques = P.bloques(datos.mangueras || [], productos, Object.keys(pg));
      const precios = datos.precios || {};
      const R = (fila) => fila + 1;
      ag.alto(r, 18);
      ag.celda(r, 0, 'YPFB', 'b c s14', { bg: 'FFFFFF', s: 2 }); ag.celda(r, 2, 'ARQ. GENERAL DIARIO', 'b c s11', { bg: 'FFFFFF', s: 2 });
      ag.celda(r, 4, 'FECHA:', 'b d s12', { bg: 'FFFFFF' }); ag.celda(r, 5, { fecha: cz.fecha }, 'b t s14', { bg: 'FFFF99', nf: NFD });
      r++;
      const totales = {}; const salidasF = {};
      // Litros que restan de la venta (todas las salidas sin cobro; no el precio internacional/referencial)
      const sal4 = (g) => C.n((pg[g] || {}).totalSalidas);
      bloques.forEach((bl, ib) => {
        const F = P.BLOQUE[bl.grupo]; const g = bl.grupo;
        const precio = C.n((precios[g] || {}).nac);
        let filaPrecio = null; const parciales = [];
        bl.disps.forEach((d, idx) => {
          ag.alto(r, ib === 0 && idx === 0 ? 14.25 : 16.5);
          ag.celda(r, 0, F.disp + d.n, 'b izq', { bg: 'FFFFFF', s: 2 });
          if (ib === 0 && idx === 0) ag.celda(r, 2, 'EE.SS. ' + corto, 'c s11', { bg: 'FFFFFF', s: 3 });
          r++;
          if (idx === 0) {
            ag.alto(r, 18);
            ag.celda(r, 0, F.producto, 'b c t s11', { bg: F.cab, s: 2 });
            ag.celda(r, 2, F.inicio, 'b c t s12', { bg: F.cab }); ag.celda(r, 3, 'FINAL', 'b c t s12', { bg: F.cab });
            ag.celda(r, 4, 'LITROS', 'b c t s12', { bg: F.cabLitros }); ag.celda(r, 5, 'MONTO', 'b c t s12', { bg: F.cab });
            ag.celda(r, 11, precio, '', { nf: NF2 }); // precio del día (columna L oculta, como "ejemplo!Q" en la planilla)
            filaPrecio = R(r); r++;
          }
          const color = F.lecturas[idx % F.lecturas.length];
          const r0 = r;
          d.mangueras.forEach((m) => {
            const litros = C.r3(C.n(m.fin) - C.n(m.ini));
            ag.alto(r, 18);
            ag.celda(r, 0, m.etiqueta, 'c t s12', { s: 2 });
            ag.celda(r, 2, C.n(m.ini), 'd t s14', { bg: color, nf: NF3 }); ag.celda(r, 3, C.n(m.fin), 'd t s14', { bg: color, nf: NF3 });
            ag.celda(r, 4, { f: `D${R(r)}-C${R(r)}`, v: litros }, 'd t s14', { bg: 'FFFFFF', nf: NF3 });
            ag.celda(r, 5, { f: `ROUND((E${R(r)}*$L$${filaPrecio}),2)`, v: C.r2(litros * precio) }, 'd t s14', { bg: 'FFFFFF', nf: NF2 });
            r++;
          });
          const lit = C.r3(d.mangueras.reduce((s, m) => s + C.r3(C.n(m.fin) - C.n(m.ini)), 0));
          const mon = C.r2(d.mangueras.reduce((s, m) => s + C.r2(C.r3(C.n(m.fin) - C.n(m.ini)) * precio), 0));
          ag.alto(r, 18.75);
          ag.celda(r, 3, F.parcial + d.n, 'b d s11');
          ag.celda(r, 4, { f: `SUM(E${R(r0)}:E${R(r - 1)})`, v: lit }, 'b d s14 dd', { nf: NF3 });
          ag.celda(r, 5, { f: `SUM(F${R(r0)}:F${R(r - 1)})`, v: mon }, 'b d s14 dd', { nf: NF2 });
          if (idx === bl.disps.length - 1) ag.celda(r, 6, 'DIF. PRECIO INT.', 's9 bl2');
          parciales.push(R(r)); r++;
        });
        const x = pg[g] || {};
        ag.alto(r, 19.5);
        ag.celda(r, 3, F.total + bl.disps.map((d) => d.n).join('+'), 'b d s12');
        ag.celda(r, 4, { f: parciales.map((p) => 'E' + p).join('+'), v: x.total }, 'b d s14 dd', { bg: F.totalBg, nf: NF3 });
        ag.celda(r, 5, { f: `ROUND((E${R(r)}*$L$${filaPrecio}),2)`, v: C.r2(C.n(x.total) * precio) }, 'b d s14 dd', { bg: F.totalBg, nf: NF2 });
        ag.celda(r, 6, C.n(x.diferencial), 'b c s12 bl2', { nf: NF2 });
        totales[g] = { fila: R(r), precio: filaPrecio };
        refAG[cz.fecha + '|' + g] = { total: `${hojaRef(AG)}!E${R(r)}` };
        r++;
      });
      // Salidas sin cobro
      ag.alto(r, 13.5); r++;
      ag.alto(r, 30);
      ag.celda(r, 0, 'PRODUCTO', 'b c m s9 md', { bg: 'FFFFCC' });
      P.SALIDAS_ARQ.forEach((s, i) => ag.celda(r, 1 + i, s.t, 'b c m s8 md w', { bg: 'FFFFCC' }));
      ag.celda(r, 5, 'MONTO Bs.', 'b c m s9 md', { bg: 'FFFFCC' });
      r++;
      bloques.forEach((bl) => {
        const g = bl.grupo; const F = P.BLOQUE[g]; const sal = ((datos.salidas || {})[g]) || {}; const x = pg[g] || {};
        ag.alto(r, 18.75);
        ag.celda(r, 0, F.corto, 't s12', { bg: F.salida });
        P.SALIDAS_ARQ.forEach((s, i) => ag.celda(r, 1 + i, C.n(sal[s.k]), 't s12', { bg: 'FFFFFF', nf: NF2 }));
        const otrasSal = C.r3(sal4(g) - C.n(sal.anticipado) - C.n(sal.consumo) - C.n(sal.calibracion)); // post-pago, muestras, verificación, empresas, instructivo
        ag.celda(r, 5, { f: `ROUND(((B${R(r)}+C${R(r)}+D${R(r)}${otrasSal ? '+' + otrasSal : ''})*$L$${totales[g].precio}),2)`, v: C.r2(sal4(g) * C.n(x.precio)) }, 'b d t s14', { bg: 'B9CDE5', nf: NF2 });
        salidasF[g] = R(r);
        refAG[cz.fecha + '|' + g] = { ...refAG[cz.fecha + '|' + g], pruebas: `${hojaRef(AG)}!D${R(r)}`, consumo: `${hojaRef(AG)}!C${R(r)}` };
        r++;
      });
      ag.alto(r, 18.75);
      ag.celda(r, 3, 'TOTAL VENTA Bs.', 'b d s11', { s: 2 });
      const fTot = bloques.map((bl) => `F${totales[bl.grupo].fila}`).join('+') + bloques.map((bl) => `-F${salidasF[bl.grupo]}`).join('');
      ag.celda(r, 5, { f: fTot, v: bloques.reduce((s, bl) => s + C.r2(C.n(pg[bl.grupo].total) * C.n(pg[bl.grupo].precio)) - C.r2(sal4(bl.grupo) * C.n(pg[bl.grupo].precio)), 0) }, 'b d md s14', { nf: NF2 });
      r++;
      ag.alto(r, 12.75); r++;
      // Arqueo de billetes
      const filaDif = r; r++;
      ag.alto(r, 15.75); ag.celda(r, 2, 'ARQUEO PARA DEPOSITO AL BANCO', 'b c s9 bbm', { bg: 'FFFFFF', s: 3 }); r++;
      ag.alto(r, 13.5);
      ag.celda(r, 0, 'MONEDA Bs.', 'b c md', { bg: 'FFFF99', s: 3 }); ag.celda(r, 3, 'CORTES Bs.', 'b c md', { bg: 'FFFF99' });
      ag.celda(r, 4, 'CANTIDAD Bs.', 'b c md', { bg: 'FFFF99' }); ag.celda(r, 5, 'IMPORTE Bs.', 'b c md', { bg: 'FFFF99' });
      r++;
      const cortes = P.cortesDelDia(((arqueosPorFecha || {})[cz.fecha] || []).filter((a) => pg[(prodPorId[a.producto_id] || {}).grupo_deposito]));
      const c0 = r;
      S.DENOMS.forEach((d) => {
        ag.alto(r, 12.75);
        ag.celda(r, 0, d >= 10 ? 'BILLETES' : 'MONEDA', 't', { bg: 'FFFFFF', s: 3 });
        ag.celda(r, 3, d, 'b t', { bg: 'FFFFFF', nf: NF2 }); ag.celda(r, 4, cortes[d], 't', { bg: 'FFFFFF', nf: '#,##0' });
        ag.celda(r, 5, { f: `E${R(r)}*D${R(r)}`, v: C.r2(cortes[d] * d) }, 't', { bg: 'FFFFFF', nf: NF2 });
        r++;
      });
      const contado = C.r2(S.DENOMS.reduce((s, d) => s + cortes[d] * d, 0));
      ag.alto(r, 18.75);
      ag.celda(r, 1, 'TOTAL DE ARQUEO DIARIO POR VENTA DE COMBUSTIBLES EN Bs.', 'b d', { bg: 'FFFFFF', s: 4 });
      ag.celda(r, 5, { f: `SUM(F${R(c0)}:F${R(r - 1)})`, v: contado }, 'd md s14', { bg: 'FFFF00', nf: NF2 });
      const filaContado = R(r);
      r++;
      ag.alto(r, 13.7); r++;
      // Depósitos: cuentas de la estación
      P.textosCuentas(estacion).forEach((t) => { ag.alto(r, 18); ag.celda(r, 0, t, 'b s11 dd', { bg: 'FFFFCC', s: 6 }); r++; });
      ag.alto(r, 30);
      ag.celda(r, 0, 'CONCEPTO', 'b c m dd', { bg: 'FFFFCC', s: 3 }); ag.celda(r, 3, 'FECHA DEP.', 'b c m dd', { bg: 'FFFFCC' });
      ag.celda(r, 4, 'No. COMPROBANTE', 'b c m dd', { bg: 'FFFFCC' }); ag.celda(r, 5, 'TOTAL DEPOSITOS', 'b c m s9 dd', { bg: 'FFFFCC' });
      ag.celda(r, 6, 'OTROS INGRESOS', 'b c m s8 w dd', { bg: 'FFFF00' });
      ['FECHA ATC', 'MONTO ATC', 'FECHA DEP', 'MONTO DEP'].forEach((t, i) => ag.celda(r, 7 + i, t, 'b c m w t', { fuente: 'Calibri' }));
      r++;
      const d0 = r;
      bloques.forEach((bl) => {
        const g = bl.grupo; const F = P.BLOQUE[g]; const x = pg[g] || {}; const bo = ((datos.boletas || {})[g]) || {};
        const nf = nombreFin(g); const rf = filaFin[cz.fecha + '|' + g];
        ag.alto(r, 19.5);
        ag.celda(r, 0, F.deposito, 'b s11 dd', { bg: 'FFFFFF', s: 3 });
        ag.celda(r, 3, { fecha: bo.fecha }, 'b c m s11 dd', { bg: 'FFFFFF', nf: NFD });
        ag.celda(r, 4, bo.numero ? (/^\d+$/.test(bo.numero) ? Number(bo.numero) : bo.numero) : '-', 'b c m s11 dd', { bg: 'FFFFFF' });
        ag.celda(r, 5, { f: `${hojaRef(nf)}!M${rf}`, v: x.deposito }, 'b d s14 dd', { bg: 'EBF1DE', nf: NF2 });
        // OTROS INGRESOS: el redondeo (fórmula) salvo que se haya corregido a mano en Arq. General D.
        ag.celda(r, 6, Math.abs(C.n(x.otros) - C.n(x.redondeo)) > 0.004 ? C.n(x.otros) : { f: `${hojaRef(nf)}!S${rf}`, v: x.redondeo }, 'b d s14 dd', { bg: 'FFFF99', nf: NF2 });
        ag.celda(r, 7, { fecha: cz.fecha }, 'b c m t', { nf: 'dd/mm/yy;@' });
        ag.celda(r, 8, C.n(x.pos), 'b m t', { nf: NF2 });
        ag.celda(r, 9, { f: `IF(D${R(r)}>0,D${R(r)},"-")`, v: bo.fecha ? serial(bo.fecha) : '-' }, 'b c m t', { nf: 'dd/mm/yy;@' });
        ag.celda(r, 10, { f: `F${R(r)}-I${R(r)}`, v: x.efectivo }, 'b m t', { nf: NF2 });
        refAG[cz.fecha + '|' + g] = { ...refAG[cz.fecha + '|' + g], fechaDep: `${hojaRef(AG)}!D${R(r)}`, comprobante: `${hojaRef(AG)}!E${R(r)}`, bo };
        r++;
      });
      const totDep = C.r2(bloques.reduce((s, bl) => s + C.n(pg[bl.grupo].deposito), 0));
      const totEfe = C.r2(bloques.reduce((s, bl) => s + C.n(pg[bl.grupo].efectivo), 0));
      ag.alto(r, 21);
      ag.celda(r, 5, { f: `SUM(F${R(d0)}:F${R(r - 1)})`, v: totDep }, 'b d s14 dd', { bg: 'FFFF00', nf: NF2 });
      ag.celda(r, 8, { f: `SUM(I${R(d0)}:I${R(r - 1)})+SUM(K${R(d0)}:K${R(r - 1)})`, v: totDep }, 'b c s14 dd', { nf: NF2, s: 3 });
      r++;
      // Diferencia entre lo contado y lo que se deposita en efectivo
      ag.alto(filaDif, 15.75);
      ag.celda(filaDif, 2, 'DIFERENCIA', 'd s12', { bg: 'FFFFFF' });
      ag.celda(filaDif, 3, { f: `F${filaContado}-SUM(K${R(d0)}:K${R(d0 + bloques.length - 1)})`, v: C.r2(contado - totEfe) }, 'md s12', { bg: 'FFFFFF', nf: NF2 });
      ag.celda(filaDif, 4, 'DIFERENCIA ENTRE EFECTIVO CONTADO Y DEPÓSITOS', 'b m s8', { bg: 'FFFFFF', s: 2 });
      r++;
    });
    const wsAG = ag.cerrar([...P.ANCHOS_ARQ, 5], [11]);
    wsAG['!margins'] = { left: 0.56, right: 0.24, top: 0.75, bottom: 0.35, header: 0.5, footer: 0.2 };
    XLSX.utils.book_append_sheet(wb, wsAG, AG);

    // ---------- SALIDAS Y RETORNOS ----------
    const SYR = 'SALIDAS Y RETORNOS';
    const refSyr = {};
    const sy = Hoja('Garamond');
    ['ESTACION DE SERVICIO ' + corto, 'CONSUMO PROPIO Y PRUEBAS MANGUERA', cierres.length ? P.mesDe(cierres[0].fecha) : '', '(Expresado en Litros)'].forEach((t, i) => { sy.alto(i, 15.75); sy.celda(i, 0, t, 'b c s12', { fuente: 'Arial', s: 26 }); });
    const az = (r0, c0, t, span, bg) => sy.celda(r0, c0, t, 'b c m w s7 md', { s: span, bg: bg || '333399' });
    const blanco = (r0, c0) => { const k = sy.dir(r0, c0); sy.ws[k].s.font.color = { rgb: 'FFFFFF' }; };
    sy.alto(5, 30);
    [[0, 'FECHA', 1], [1, 'No. DEL VALE', 1], [2, 'PRUEBAS MANGUERA CON RETORNO A TANQUE (Lts.)', 12], [15, 'No. DEL VALE', 1], [16, 'DESCRIPCION DE LA ENTREGA ', 1], [17, 'SALIDA DE COMBUSTIBLE SIN RETORNO (Lts.)', 9, '558ED5']]
      .forEach(([c0, t, sp, bg]) => { az(5, c0, t, sp, bg); for (let i = 0; i < sp; i++) blanco(5, c0 + i); });
    sy.alto(6, 24);
    [[0, '', 1], [1, '', 1], [2, 'CALIBRACION IBMETRO', 3], [5, 'VERIFICACION ANH', 3], [8, 'EMPRESAS DE SERVICIO', 3], [11, 'TOTAL LITROS.', 3], [15, '', 1], [16, '', 1], [17, 'MUESTRAS ANH', 3, '77933C'], [20, 'CONSUMO PROPIO YPFB', 3], [23, 'TOTAL LITROS.', 3]]
      .forEach(([c0, t, sp, bg]) => { az(6, c0, t, sp, bg); for (let i = 0; i < sp; i++) blanco(6, c0 + i); });
    sy.alto(7, 15);
    Object.entries(P.SYR_FILA9).forEach(([cl, g]) => sy.celda(7, L2C(cl), P.SYR[g].t, 'b c m s8 md', { fuente: 'Arial', bg: P.SYR[g].bg }));
    let fy = 8;
    const accY = {};
    cierres.forEach((cz) => {
      const pg = (cz.calculo && cz.calculo.porGrupo) || {};
      const R = fy + 1;
      sy.alto(fy, 13.5);
      sy.celda(fy, 0, { fecha: cz.fecha }, 'c m t w', { bg: 'FFFFCC', nf: NFD });
      sy.celda(fy, 1, '-', 'c t'); sy.celda(fy, 14, '', ''); sy.celda(fy, 15, '-', 'c m t', { sz: 9 }); sy.celda(fy, 16, 'C. PROPIO - P. ANTICIPADO', 't', { sz: 9 });
      Object.entries(P.SYR).forEach(([g, k]) => {
        const sal = ((cz.datos.salidas || {})[g]) || {}; const ref = refAG[cz.fecha + '|' + g] || {}; const activo = !!pg[g];
        const v = (key) => (activo ? C.n(sal[key]) : 0);
        const put = (cl, val, k2, o) => { sy.celda(fy, L2C(cl), val, k2 || 'd t', { nf: NF2, ...(o || {}) }); accY[cl] = (accY[cl] || 0) + C.n(typeof val === 'object' ? val.v : val); };
        put(k.cal, ref.pruebas ? { f: ref.pruebas, v: v('calibracion') } : v('calibracion'));
        put(k.ver, v('verificacion')); put(k.emp, v('empresas'));
        put(k.totR, { f: `SUM(${k.cal}${R}+${k.ver}${R}+${k.emp}${R})`, v: v('calibracion') + v('verificacion') + v('empresas') }, 'b d t', { sz: 8, bg: 'FFFFCC' });
        put(k.mue, v('muestras'), 'd t', { fuente: 'Calibri', sz: 9 });
        put(k.con, ref.consumo ? { f: ref.consumo, v: v('consumo') } : v('consumo'), 'd t', { fuente: 'Calibri', sz: 9 });
        put(k.totS, { f: `SUM(${k.mue}${R}+${k.con}${R})`, v: v('muestras') + v('consumo') }, 'b d t', { sz: 8, bg: 'FFFFCC' });
        refSyr[cz.fecha + '|' + g] = { conRetorno: `${hojaRef(SYR)}!${k.totR}${R}`, muestras: `${hojaRef(SYR)}!${k.mue}${R}`, consumo: `${hojaRef(SYR)}!${k.con}${R}` };
      });
      fy++;
    });
    if (fy > 8) {
      sy.alto(fy, 16.5);
      sy.celda(fy, 0, 'TOTALES', 'b c md', { bg: 'FFCC00', s: 2 });
      Object.keys(P.SYR_FILA9).forEach((cl) => sy.celda(fy, L2C(cl), { f: `SUM(${cl}9:${cl}${fy})`, v: C.r2(accY[cl] || 0) }, 'b d md s12', { bg: ['L', 'M', 'N', 'X', 'Y', 'Z'].includes(cl) ? 'FFFF00' : 'FFCC00', nf: NF2 }));
    }
    const wsY = sy.cerrar(P.ANCHOS_SYR);
    wsY['!margins'] = { left: 0.25, right: 0.28, top: 1.378, bottom: 0.748, header: 0.315, footer: 0.315 };
    XLSX.utils.book_append_sheet(wb, wsY, SYR);

    // ---------- P. Financiera por producto ----------
    grupos.forEach((g) => {
      const F = P.BLOQUE[g]; const nombre = nombreFin(g);
      const h = Hoja('Cambria');
      h.alto(1, 25.5); h.celda(1, 0, P.nombreLargo(estacionNombre), 'b c m s20 w', { s: 18 });
      h.alto(2, 15.75); h.celda(2, 0, 'PLANILLA CORRESPONDIENTE AL MES DE', 'b d m s12', { s: 11 });
      h.celda(2, 11, cierres.length ? P.mesDe(cierres[0].fecha) : '', 'b m s12', { nf: '@' });
      h.alto(3, 15.75); h.celda(3, 0, F.financiera, 'b c s12', { s: 18 });
      h.alto(5, 84);
      P.cabFinanciera(F.sigla).forEach((t, i) => h.celda(5, i, t, 'b i c m w t', { bg: i < 12 ? '93CDDD' : 'B9CDE5' }));
      h.celda(5, 20, 'Cuadre IVA', 'c m w');
      let fila = 6;
      const acc = {}; const sumar = (c, v) => (acc[c] = (acc[c] || 0) + C.n(v));
      cierres.forEach((cz) => {
        const x = (cz.calculo.porGrupo || {})[g]; if (!x) return;
        const sal = ((cz.datos.salidas || {})[g]) || {}; const ref = refAG[cz.fecha + '|' + g] || {}; const bo = ref.bo || {};
        const R = fila + 1;
        const num3 = (c, v, f) => { h.celda(fila, c, f ? { f, v } : C.n(v), 't', { nf: NF_FIN3 }); sumar(c, v); };
        const num2 = (c, v, f) => { h.celda(fila, c, f ? { f, v } : C.n(v), 't', { nf: NF_FIN2 }); sumar(c, v); };
        h.celda(fila, 0, F.codigo, 't'); h.celda(fila, 1, corto, 't');
        h.celda(fila, 2, { fecha: cz.fecha }, 'c t', { nf: 'dd/mm/yy;@' });
        num3(3, x.total, ref.total);
        const ry = refSyr[cz.fecha + '|' + g] || {};
        const conRet = C.n(sal.calibracion) + C.n(sal.verificacion) + C.n(sal.empresas);
        num3(4, conRet, ry.conRetorno); num3(5, C.n(sal.muestras), ry.muestras); num3(6, C.n(sal.consumo), ry.consumo);
        h.celda(fila, 7, C.n(sal.post_pago), 't', { nf: NF_FIN2 }); sumar(7, sal.post_pago);
        num3(8, sal.anticipado); num3(9, sal.instructivo);
        num3(10, x.vendido, `ROUND((+D${R}-E${R}-F${R}-G${R}-H${R}-I${R}-J${R}),3)`);
        num2(11, x.monto, `(ROUND((+D${R}*T${R}),2))-((E${R}+F${R}+G${R}+H${R}+I${R}+J${R})*T${R})`);
        num2(12, x.deposito, `ROUNDUP((L${R}),1)`);
        if (ref.comprobante) h.celda(fila, 13, { f: ref.comprobante, v: bo.numero ? (/^\d+$/.test(bo.numero) ? Number(bo.numero) : bo.numero) : '-' }, 'izq t', { nf: NF_NUM });
        else h.celda(fila, 13, bo.numero || '', 'izq t', { nf: NF_NUM });
        if (ref.fechaDep) h.celda(fila, 14, { f: `IF(${ref.fechaDep}>0,${ref.fechaDep},"-")`, v: bo.fecha ? serial(bo.fecha) : '-' }, 'c t', { nf: NFD });
        else h.celda(fila, 14, { fecha: bo.fecha }, 'c t', { nf: NFD });
        num2(15, x.diferencial);
        h.celda(fila, 16, bo.numero_intl ? (/^\d+$/.test(bo.numero_intl) ? Number(bo.numero_intl) : bo.numero_intl) : '-', 'c t', { sz: 9, nf: '0' });
        h.celda(fila, 17, { f: `IF(P${R}>0,${bo.fecha_intl ? serial(bo.fecha_intl) : `O${R}`},"-")`, v: C.n(x.diferencial) > 0 ? serial(bo.fecha_intl || bo.fecha || cz.fecha) : '-' }, 'c t', { sz: 9, nf: 'dd/mm/yy;@' });
        num2(18, x.redondeo, `+M${R}-L${R}`);
        h.celda(fila, 19, C.n(x.precio), '', { nf: '0.00' }); // precio del día (columna T oculta)
        h.celda(fila, 20, { f: `(ROUND((+D${R}*T${R}),2))-((E${R}+F${R}+G${R}+I${R}+J${R})*T${R})`, v: C.r2(C.n(x.total) * C.n(x.precio)) - (C.n(x.totalSalidas) - C.n(sal.post_pago)) * C.n(x.precio) }, '', { nf: '0.00' });
        fila++;
      });
      if (fila > 6) {
        const R = fila + 1;
        h.alto(fila, 15);
        h.celda(fila, 0, 'TOTALES', 'b izq t', { s: 2 }); h.celda(fila, 2, '', 'b t');
        for (let c = 3; c <= 18; c++) {
          if ([13, 14, 16, 17].includes(c)) { h.celda(fila, c, '', 'b t', { bg: 'D9D9D9' }); continue; }
          h.celda(fila, c, { f: `SUM(${col(c)}7:${col(c)}${R - 1})`, v: [3, 4, 5, 6, 8, 9, 10].includes(c) ? C.r3(acc[c] || 0) : C.r2(acc[c] || 0) }, 'b t', { bg: 'D9D9D9', nf: NF_FIN2 });
        }
      }
      const ws = h.cerrar([...P.ANCHOS_FIN, 3.71, 11.43], [19, 20]);
      ws['!margins'] = { left: 0.315, right: 0.315, top: 1.378, bottom: 0.748, header: 0.315, footer: 0.315 };
      XLSX.utils.book_append_sheet(wb, ws, nombre);
    });

    // ---------- Cuadre IVA ----------
    const iv = Hoja('Arial');
    iv.alto(0, 18); iv.celda(0, 0, 'CUADRE DE VENTAS IVA CONTRA PLANILLA FINANCIERA', 'b s12', { s: 1 + grupos.length * 5 });
    iv.alto(2, 45);
    iv.celda(1, 0, '', ''); iv.celda(2, 0, 'FECHA', 'b c m md', { bg: 'FFFFCC' });
    grupos.forEach((g, i) => {
      const c0 = 1 + i * 5;
      iv.celda(1, c0, P.BLOQUE[g].financiera, 'b c md', { bg: P.BLOQUE[g].salida, s: 5 });
      ['FACTURADO SEGÚN LIBRO DE VENTAS (Bs)', 'VENTA SIN RESTAR POST PAGO (Bs)', 'PRECIO INTERNACIONAL (Bs)', 'PAGO ANTICIPADO FACTURADO (Bs)', 'DIFERENCIA'].forEach((t, j) => iv.celda(2, c0 + j, t, 'b c m w md', { bg: 'FFFFCC' }));
    });
    let fi = 3;
    cierres.forEach((cz) => {
      iv.celda(fi, 0, { fecha: cz.fecha }, 'c t', { nf: NFD });
      grupos.forEach((g, i) => {
        const x = (cz.calculo.porGrupo || {})[g]; const rf = filaFin[cz.fecha + '|' + g]; const c0 = 1 + i * 5;
        if (!x || !rf) { for (let j = 0; j < 5; j++) iv.celda(fi, c0 + j, '', 't'); return; }
        const nf = hojaRef(nombreFin(g));
        if (x.facturado != null) iv.celda(fi, c0, C.n(x.facturado), 't', { nf: NF2 }); else iv.celda(fi, c0, 'sin importar', 'c t');
        iv.celda(fi, c0 + 1, { f: `${nf}!U${rf}`, v: x.ventaIva }, 't', { nf: NF2 });
        iv.celda(fi, c0 + 2, { f: `${nf}!P${rf}`, v: x.diferencial }, 't', { nf: NF2 });
        iv.celda(fi, c0 + 3, C.n(x.pagoAnt), 't', { nf: NF2 });
        if (x.facturado != null) {
          const ok = Math.abs(C.n(x.difIva)) < 0.01;
          iv.celda(fi, c0 + 4, { f: `ROUND(${iv.dir(fi, c0)}-${iv.dir(fi, c0 + 1)}-${iv.dir(fi, c0 + 2)}-${iv.dir(fi, c0 + 3)},2)`, v: x.difIva }, 'b t', { nf: NF2, bg: ok ? 'C6EFCE' : 'FFC7CE' });
        } else iv.celda(fi, c0 + 4, '', 't');
      });
      fi++;
    });
    XLSX.utils.book_append_sheet(wb, iv.cerrar([12, ...grupos.flatMap(() => [16, 16, 14, 14, 13])]), 'Cuadre IVA');

    XLSX.writeFile(wb, archivo, { cellStyles: true });
  };
})();
