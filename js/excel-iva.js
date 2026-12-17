/* SAES · exportación del Cuadre IVA a Excel con el formato de la planilla "Venta de combustible" de Magaiber:
   - Si vienen las facturas del libro de ventas (q.facturas), van en las columnas A a V tal cual y el cuadre en Y a AN,
     con IVA = SUMIFS sobre el libro, como en su planilla. Si no, el cuadre empieza en la columna A con los totales por día.
   - FECHA | IVA DO/GE/GNV | FINANCIERO DO/GE/GNV | DIFERENCIA DO/GE/GNV, fila de totales y el resumen de abajo.
   - Ayudas (AJ-AK precio diferencial, AM-AN diferencia final y AP-AQ pago anticipado) en columnas OCULTAS, como él las oculta al enviarla.
   Cada fórmula lleva su valor calculado, así el archivo se ve bien aunque Excel no recalcule. */
(function () {
  const S = window.SAES; const C = S.calc;
  const NF2 = '#,##0.00', NFD = 'dd/mm/yyyy;@';
  const COD = { diesel: '5', gasolina: '1', gnv: '6' };
  const CAB_LIBRO = ['N°', 'ESPECIFICACION', 'FECHA DE LA FACTURA', 'N° DE LA FACTURA', 'CODIGO DE AUTORIZACION', 'NIT / CI CLIENTE', 'COMPLEMENTO', 'NOMBRE O RAZON SOCIAL CLIENTE', 'IMPORTE TOTAL DE LA VENTA', 'DESCUENTOS, BONIFICACIONES Y REBAJAS SUJETAS AL IVA', 'IMPORTE BASE PARA DEBITO FISCAL', 'DEBITO FISCAL', 'CODIGO DE CONTROL', 'NUMERO PLACA U OTROS', 'PAIS ORIGEN DE LA PLACA', 'TIPO DE ENVASE EN VENTAS MENORES', 'TIPO DE PRODUCTO', 'AUTORIZACION VENTA', 'ESTADO', 'SUCURSAL', 'ESTACION DE SERVICIO', 'ACL'];
  const ANCHOS_LIBRO = [9.86, 19.29, 14.57, 11.71, 72.57, 17.86, 13, 52.14, 18.71, 19.86, 18, 17.71, 20.43, 23.43, 20.14, 20, 23, 18.86, 12, 10.86, 11.57, 13];

  // q: modelo de C.cuadreIvaMes (+ ayudas, y facturas opcional: filas de 22 columnas como el libro de Hydra)
  S.exportarCuadreIva = (archivo, q, tituloMes) => {
    const h = S.xlsHoja('Arial');
    const fac = Array.isArray(q.facturas) && q.facturas.length ? q.facturas : null;
    const A = q.ayudas || ['diesel', 'gasolina'];
    const G3 = C.GRUPOS_IVA;
    const L = (c) => XLSX.utils.encode_col(c);
    const o = fac ? 24 : 0; // columna Y si va el libro
    const anchos = [];
    if (fac) {
      CAB_LIBRO.forEach((t, i) => h.celda(0, i, t, 'b c m w t', { fuente: 'Courier New', bg: 'DCDCDC' }));
      fac.forEach((f, r) => CAB_LIBRO.forEach((_, i) => {
        let v = f[i];
        if (i === 16) v = Number(COD[C.grupoLibro ? C.grupoLibro(v) : ''] || v) || v; // tipo de producto como número (1, 5, 6)
        const num = [0, 1, 3, 8, 9, 10, 11, 12, 16].includes(i) && v !== '' && v != null && !Number.isNaN(Number(v));
        h.celda(r + 1, i, num ? Number(v) : v == null ? '' : String(v), 't', { fuente: 'Century Gothic', sz: 11, nf: i === 8 ? '0.00;[Red]0.00' : undefined });
      }));
      anchos.push(...ANCHOS_LIBRO, 9, 9);
    }
    const ult = fac ? fac.length + 1 : 0;
    // Y..AH cuadre, AI angosta, AJ-AK diferencial, AL angosta, AM-AN diferencia final, AO angosta, AP-AQ pago anticipado (PGAT)
    const k = { fecha: o, iva: o + 1, fin: o + 4, dif: o + 7, ayDif: o + 11, ayFin: o + 14, ayPa: o + 17 };
    anchos.push(13, 12.86, 14.29, 13, 12.57, 13, 13, 12.86, 13, 14.86, 3, 11.57, 13, 3, 11.57, 13, 3, 11.57, 13);
    const ocultas = []; for (let c = o + 10; c <= o + 18; c++) ocultas.push(c);
    const CG = { fuente: 'Century Gothic', sz: 11 };

    // Encabezado (fila 1)
    h.alto(0, 54);
    const cab = (c, t) => h.celda(0, c, t, 'b c m w t s9', { bg: 'FFFF00' });
    cab(k.fecha, 'FECHA');
    ['MONTO DIESEL VENTAS IVA', 'MONTO GASOLINA VENTAS IVA', 'MONTO GNV VENTA IVA'].forEach((t, j) => cab(k.iva + j, t));
    ['MONTO DO-FINANCIERO', 'MONTO GE-FINANCIERO', 'MONTO GNV-FINANCIERO'].forEach((t, j) => cab(k.fin + j, t));
    ['DIFERENCIA DO IVA-FINANCIERO', 'DIFERENCIA GE  IVA-FINANCIERO', 'DIFERENCIA GNV IVA-FINANCIERO'].forEach((t, j) => cab(k.dif + j, t));
    const sig = { diesel: 'do', gasolina: 'ge' };
    A.forEach((g, i) => [k.ayDif, k.ayFin].forEach((c0) => h.celda(0, c0 + i, sig[g], 'c', CG)));
    A.forEach((g, i) => h.celda(0, k.ayPa + i, 'pago ant. ' + sig[g], 'c', CG));

    // 31 filas de días (Y2:Y32) como su planilla; los días que el mes no tiene quedan en blanco con las fórmulas
    for (let idx = 0; idx < 31; idx++) {
      const fi = q.filas[idx] || null;
      const r = 1 + idx; const rx = r + 1;
      h.celda(r, k.fecha, fi ? { fecha: fi.fecha } : '', 't s9', { nf: NFD });
      G3.forEach((g, j) => {
        const x = fi ? fi.g[g] : { iva: 0, fin: 0, dif: 0 };
        const cI = L(k.iva + j), cF = L(k.fin + j);
        if (fac) h.celda(r, k.iva + j, { f: `SUMIFS($I$2:$I$${ult},$Q$2:$Q$${ult},"${COD[g]}",$C$2:$C$${ult},${L(k.fecha)}${rx})`, v: x.iva || 0 }, 't s9', { nf: NF2 });
        else h.celda(r, k.iva + j, x.iva === null ? '' : x.iva, 't s9', { nf: NF2 });
        h.celda(r, k.fin + j, fi ? x.fin : '', 't s9', { nf: NF2, bg: 'E2EFDA' });
        // DO sin redondear y GE/GNV con ROUND, igual que su planilla
        h.celda(r, k.dif + j, { f: j === 0 ? `+${cI}${rx}-${cF}${rx}` : `ROUND((+${cI}${rx}-${cF}${rx}),2)`, v: x.dif }, 't s9', { nf: NF2 });
      });
      A.forEach((g, i) => {
        const x = fi ? fi.g[g] : { difer: 0, final: 0, pgat: 0 }; const j = G3.indexOf(g);
        h.celda(r, k.ayDif + i, fi ? x.difer : '', '', CG);
        h.celda(r, k.ayFin + i, { f: `${L(k.dif + j)}${rx}-${L(k.ayDif + i)}${rx}`, v: x.final }, '', { ...CG, nf: NF2 });
        h.celda(r, k.ayPa + i, fi && x.pgat ? x.pgat : '', '', { ...CG, nf: NF2 });
      });
    }

    // Totales (fila 33)
    const rt = 32; const rtx = 33;
    const suma = (c, v, k2, o2) => h.celda(rt, c, { f: `SUM(${L(c)}2:${L(c)}32)`, v }, k2, o2);
    h.celda(rt, k.fecha, '', 't');
    const AZUL = { fuente: 'Calibri', bg: '5B9BD5', nf: NF2 };
    G3.forEach((g, j) => {
      suma(k.iva + j, q.tot[g].iva, 'b t', AZUL); suma(k.fin + j, q.tot[g].fin, 'b t', AZUL);
      if (j === 1) h.celda(rt, k.dif + j, { f: `ROUND((+${L(k.iva + j)}${rtx}-${L(k.fin + j)}${rtx}),2)`, v: q.tot[g].dif }, 'b t', AZUL);
      else suma(k.dif + j, q.tot[g].dif, 'b t', AZUL);
    });
    A.forEach((g, i) => { suma(k.ayDif + i, q.tot[g].difer, '', CG); suma(k.ayFin + i, q.tot[g].final, '', { ...CG, nf: NF2 }); suma(k.ayPa + i, q.tot[g].pgat, '', { ...CG, nf: NF2 }); });

    // Resumen: AA35 total IVA, AC35 FINANCIERO, AC37:AH44 como su planilla
    const Rs = q.resumen; const cRes = k.dif + 2; const cLab = k.fin;
    const fIva = G3.map((_, j) => `${L(k.iva + j)}${rtx}`).join('+'), fFin = G3.map((_, j) => `${L(k.fin + j)}${rtx}`).join('+');
    const cTot = h.celda(34, k.iva + 1, { f: fIva, v: Rs.facturado }, 'b s9', { bg: 'FFE699', nf: NF2 });
    h.celda(34, cLab, 'FINANCIERO', 's9'); h.celda(34, cLab + 1, { f: fFin, v: Rs.financiero }, 's9', { nf: NF2 });
    const lin = (r, t, valor, k2, bg) => { h.celda(r, cLab, t, `${k2 || ''} s8`, bg ? { bg } : {}); if (bg) for (let c = cLab + 1; c < cRes; c++) h.celda(r, c, '', '', { bg }); return h.celda(r, cRes, valor, `${k2 || ''} s9`, { nf: NF2, ...(bg ? { bg } : {}) }); };
    const cNac = lin(36, 'MONTO VENDIDO A  PRECIO NACIONAL Bs.', { f: '+' + fFin, v: Rs.nacional });
    const cDif = lin(37, 'MONTO VENDIDO A PRECIO DIFERENCIAL', Rs.diferencial);
    const cRef = lin(38, 'MONTO VENDIDO A PRECIO REFERENCIAL', Rs.referencial);
    const cFac = lin(39, 'TOTAL A FACTURAR', { f: `${cNac}+${cDif}+${cRef}`, v: Rs.totalFacturar }, 'b');
    const cPre = lin(40, 'CLIENTES PRE PAGO FACTURADO', Rs.prepago ? Rs.prepago : '');
    const cReal = lin(42, 'FACTURA IVA REAL', { f: cTot, v: Rs.ivaReal });
    lin(43, 'DIFERENCIA', { f: `${cReal}-${cPre}-${cFac}`, v: Rs.diferencia }, 'b', '00B0F0');

    const ws = h.cerrar(anchos, ocultas);
    ws['!views'] = [{ zoomScale: 85 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Hoja1');
    XLSX.writeFile(wb, archivo, { cellStyles: true });
  };
})();
