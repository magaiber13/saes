/* SAES · exportación del cierre diario a Excel con fórmulas reales.
   Arma las hojas con la misma lógica de la planilla "Consolidado ES Mariscal Sucre":
   - "Arq. General D.":   un bloque por día, litros = Final − Inicio y monto = ROUND(litros × precio, 2)
   - "P. Financiera DO/GE/GNV": una fila por día desde la fila 7, columnas C a O como en la planilla
                           (K vendido, L monto, M = ROUNDUP(L,1), S = M − L) y el volumen total enlazado al Arq. General
   - "Cuadre IVA":         facturado (libro de ventas de Hydra) − monto financiero − diferencial = 0
   Cada fórmula lleva también su valor calculado, así el archivo se ve bien aunque Excel no recalcule. */
(function () {
  const S = window.SAES; const C = S.calc;
  const SUFIJO = { diesel: 'DO', gasolina: 'GE', gnv: 'GNV' };
  const NOMBRE = { diesel: 'DIESEL OIL', gasolina: 'GASOLINA ESPECIAL', gnv: 'GNV' };
  const F2 = '#,##0.00', F3 = '#,##0.000', FD = 'dd/mm/yyyy';

  const serial = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000; };
  const hojaRef = (nombre) => `'${nombre.replace(/'/g, "''")}'`;

  function Hoja() {
    const ws = {}; let maxR = 0, maxC = 0;
    const put = (r, c, cell) => { ws[XLSX.utils.encode_cell({ r, c })] = cell; maxR = Math.max(maxR, r); maxC = Math.max(maxC, c); };
    return {
      ws,
      txt: (r, c, v) => put(r, c, { t: 's', v: String(v ?? '') }),
      num: (r, c, v, z = F2) => put(r, c, { t: 'n', v: C.n(v), z }),
      fecha: (r, c, iso) => (iso ? put(r, c, { t: 'n', v: serial(iso), z: FD }) : null),
      formula: (r, c, f, v, z = F2) => put(r, c, { t: 'n', f, v: C.n(v), z }),
      dir: (r, c) => XLSX.utils.encode_cell({ r, c }),
      cerrar: (anchos) => { ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } }); if (anchos) ws['!cols'] = anchos.map((w) => ({ wch: w })); return ws; },
    };
  }

  // cierres: [{fecha, datos, calculo, estado}] ordenados por fecha
  S.exportarCierresExcel = (archivo, cierres, productos, estacionNombre) => {
    if (!window.XLSX) { S.u.toast('No se encontró la librería de Excel.', 'error'); return; }
    cierres = cierres.slice().sort((a, b) => a.fecha.localeCompare(b.fecha));
    const prodPorId = Object.fromEntries(productos.map((p) => [p.id, p]));
    const grupos = [];
    cierres.forEach((c) => Object.keys((c.calculo && c.calculo.porGrupo) || {}).forEach((g) => { if (!grupos.includes(g)) grupos.push(g); }));
    const orden = ['diesel', 'gasolina', 'gnv'];
    grupos.sort((a, b) => orden.indexOf(a) - orden.indexOf(b));
    const wb = XLSX.utils.book_new();

    // ---------- Arq. General D. ----------
    const AG = 'Arq. General D.';
    const ag = Hoja();
    const subtotal = {}; // fecha|grupo -> dirección de la celda de litros
    let r = 0;
    ag.txt(r, 0, 'ARQUEO GENERAL DIARIO · ' + (estacionNombre || '')); r += 2;
    cierres.forEach((c) => {
      const precios = (c.datos && c.datos.precios) || {};
      ag.txt(r, 0, 'FECHA'); ag.fecha(r, 1, c.fecha); ag.txt(r, 3, c.estado === 'cerrado' ? 'Cerrado' : 'Borrador'); r++;
      ['Producto', 'Manguera', 'Inicio (0:00)', 'Final (0:00)', 'Litros', 'Precio (Bs)', 'Monto (Bs)'].forEach((t, i) => ag.txt(r, i, t)); r++;
      grupos.forEach((g) => {
        const ms = ((c.datos && c.datos.mangueras) || []).filter((m) => (prodPorId[m.producto_id] || {}).grupo_deposito === g);
        if (!ms.length) return;
        const precio = C.n((precios[g] || {}).nac);
        const r0 = r;
        ms.forEach((m) => {
          const litros = C.r3(C.n(m.fin) - C.n(m.ini));
          ag.txt(r, 0, (prodPorId[m.producto_id] || {}).nombre || m.producto_id);
          ag.txt(r, 1, `${m.disp}-${m.lado}`);
          ag.num(r, 2, m.ini, F3); ag.num(r, 3, m.fin, F3);
          ag.formula(r, 4, `${ag.dir(r, 3)}-${ag.dir(r, 2)}`, litros, F3);
          ag.num(r, 5, precio);
          ag.formula(r, 6, `ROUND(${ag.dir(r, 4)}*${ag.dir(r, 5)},2)`, C.r2(litros * precio));
          r++;
        });
        const tot = (c.calculo.porGrupo[g] || {}).total;
        ag.txt(r, 0, 'Total ' + NOMBRE[g]);
        ag.formula(r, 4, `SUM(${ag.dir(r0, 4)}:${ag.dir(r - 1, 4)})`, tot, F3);
        ag.formula(r, 6, `SUM(${ag.dir(r0, 6)}:${ag.dir(r - 1, 6)})`, ms.reduce((s, m) => s + C.r2(C.r3(C.n(m.fin) - C.n(m.ini)) * C.n((precios[g] || {}).nac)), 0));
        subtotal[c.fecha + '|' + g] = `${hojaRef(AG)}!${ag.dir(r, 4)}`;
        r++;
      });
      r++;
    });
    XLSX.utils.book_append_sheet(wb, ag.cerrar([24, 12, 16, 16, 14, 12, 16]), AG);

    // ---------- P. Financiera por producto ----------
    const fin = {}; // fecha|grupo -> {M, Q} direcciones
    grupos.forEach((g) => {
      const nombre = 'P. Financiera ' + SUFIJO[g];
      const h = Hoja();
      h.txt(0, 2, 'PLANILLA FINANCIERA · ' + NOMBRE[g]);
      h.txt(1, 2, estacionNombre || '');
      const cab = { 2: 'FECHA', 3: 'VOLUMEN TOTAL', 4: 'CALIBRACIÓN', 5: 'MUESTRAS ANH', 6: 'CONSUMO PROPIO', 7: 'POST PAGO', 8: 'PAGO ANTICIPADO', 9: 'INSTRUCTIVO', 10: 'VOLUMEN VENDIDO', 11: 'MONTO', 12: 'MONTO A DEPOSITAR', 13: 'N.º DEPÓSITO', 14: 'FECHA DEPÓSITO', 15: 'PRECIO', 16: 'DIFERENCIAL', 17: 'POS', 18: 'REDONDEO', 19: 'EFECTIVO (M − POS)' };
      Object.entries(cab).forEach(([c, t]) => h.txt(5, Number(c), t));
      let fila = 6;
      const acc = {}; const sumar = (col, v) => (acc[col] = (acc[col] || 0) + C.n(v));
      cierres.forEach((c) => {
        const x = (c.calculo.porGrupo || {})[g];
        if (!x) return;
        const sal = (c.datos.salidas || {})[g] || {};
        const bol = (c.datos.boletas || {})[g] || {};
        const R = fila + 1; // número de fila de Excel
        h.fecha(fila, 2, c.fecha);
        if (subtotal[c.fecha + '|' + g]) h.formula(fila, 3, subtotal[c.fecha + '|' + g], x.total, F3); else h.num(fila, 3, x.total, F3);
        C.SALIDAS.forEach((k, i) => h.num(fila, 4 + i, sal[k], F3));
        h.formula(fila, 10, `ROUND(D${R}-E${R}-F${R}-G${R}-H${R}-I${R}-J${R},3)`, x.vendido, F3);
        h.formula(fila, 11, `ROUND(D${R}*P${R},2)-((E${R}+F${R}+G${R}+H${R}+I${R}+J${R})*P${R})`, x.monto);
        h.formula(fila, 12, `ROUNDUP(L${R},1)`, x.deposito);
        if (bol.numero) h.txt(fila, 13, bol.numero);
        if (bol.fecha) h.fecha(fila, 14, bol.fecha);
        h.num(fila, 15, x.precio);
        h.num(fila, 16, x.diferencial);
        h.num(fila, 17, x.pos);
        h.formula(fila, 18, `M${R}-L${R}`, x.redondeo);
        h.formula(fila, 19, `M${R}-R${R}`, x.efectivo);
        fin[c.fecha + '|' + g] = { M: `${hojaRef(nombre)}!M${R}`, Q: `${hojaRef(nombre)}!Q${R}` };
        [[3, x.total], ...C.SALIDAS.map((k, i) => [4 + i, sal[k]]), [10, x.vendido], [11, x.monto], [12, x.deposito], [16, x.diferencial], [17, x.pos], [18, x.redondeo], [19, x.efectivo]].forEach(([col, v]) => sumar(col, v));
        fila++;
      });
      if (fila > 6) {
        const R = fila + 1;
        h.txt(fila, 2, 'TOTAL');
        [3, 4, 5, 6, 7, 8, 9, 10].forEach((col) => { const L = XLSX.utils.encode_col(col); h.formula(fila, col, `SUM(${L}7:${L}${R - 1})`, C.r3(acc[col] || 0), F3); });
        [11, 12, 16, 17, 18, 19].forEach((col) => { const L = XLSX.utils.encode_col(col); h.formula(fila, col, `SUM(${L}7:${L}${R - 1})`, C.r2(acc[col] || 0)); });
      }
      XLSX.utils.book_append_sheet(wb, h.cerrar([2, 2, 12, 15, 13, 13, 15, 12, 16, 12, 16, 15, 18, 14, 14, 9, 13, 12, 11, 18]), nombre);
    });

    // ---------- Cuadre IVA ----------
    const iv = Hoja();
    iv.txt(0, 0, 'CUADRE DE VENTAS IVA CONTRA PLANILLA FINANCIERA');
    iv.txt(2, 0, 'FECHA');
    grupos.forEach((g, i) => { const c0 = 1 + i * 4; iv.txt(1, c0, NOMBRE[g]); ['Facturado (libro de ventas)', 'Monto financiero', 'Diferencial', 'Diferencia'].forEach((t, j) => iv.txt(2, c0 + j, t)); });
    let fi = 3;
    cierres.forEach((c) => {
      iv.fecha(fi, 0, c.fecha);
      grupos.forEach((g, i) => {
        const x = (c.calculo.porGrupo || {})[g]; const ref = fin[c.fecha + '|' + g];
        if (!x || !ref) return;
        const c0 = 1 + i * 4;
        if (x.facturado != null) iv.num(fi, c0, x.facturado); else iv.txt(fi, c0, 'sin importar');
        iv.formula(fi, c0 + 1, ref.M, x.deposito);
        iv.formula(fi, c0 + 2, ref.Q, x.diferencial);
        if (x.facturado != null) iv.formula(fi, c0 + 3, `ROUND(${iv.dir(fi, c0)}-${iv.dir(fi, c0 + 1)}-${iv.dir(fi, c0 + 2)},2)`, x.difIva);
      });
      fi++;
    });
    XLSX.utils.book_append_sheet(wb, iv.cerrar([12, ...grupos.flatMap(() => [16, 16, 13, 13])]), 'Cuadre IVA');

    XLSX.writeFile(wb, archivo);
  };
})();
