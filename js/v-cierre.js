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
      const ok = await U.confirmar('Importar libro de ventas', `<b>${U.esc(archivo.name)}</b><br>${U.entero(res.facturas)} facturas válidas y ${res.anuladas} anuladas, del ${U.fecha(fechas[0])} al ${U.fecha(fechas[fechas.length - 1])}.<br>Se guardará el total facturado por día y producto. Si esos días ya estaban importados, se reemplazan.`, 'Importar');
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
    U.$('#exp', cont).onclick = () => S.exportarCierresExcel(`SAES_arqueo_general_${mes}.xlsx`, cierres, S.cat.productos, S.cat.estacion.nombre);
  };

  // =============== Cierre de un día ===============
  V.cierre = async (cont, fecha) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) { S.ir('cierres'); return; }
    if (!(await tablasListas())) { cont.innerHTML = '<h1>Arqueo general diario</h1>' + avisoMigracion; return; }
    const x = await S.srv.cargarCierre(fecha);
    const datos = x.datos;
    datos.boletas = datos.boletas || {};
    const cerrado = x.cierre && x.cierre.estado === 'cerrado';
    const dis = cerrado ? 'disabled' : '';
    const prodPorId = Object.fromEntries(S.cat.productos.map((p) => [p.id, p]));
    const calc0 = S.srv.calcularCierre(fecha, datos, x.arqueos, x.facturado);
    const grupos = calc0.grupos;
    const vInp = (v) => U.esc(v === null || v === undefined ? '' : v);

    const tablaMangueras = (g) => {
      const ms = datos.mangueras.map((m, i) => ({ ...m, i })).filter((m) => (prodPorId[m.producto_id] || {}).grupo_deposito === g);
      return `<div class="tabla-scroll"><table class="tabla tabla-cierre"><thead><tr><th>Manguera</th><th>Inicio (0:00)</th><th>Final (0:00)</th><th class="num">Litros</th><th class="num">Monto</th></tr></thead><tbody>
        ${ms.map((m) => `<tr><td>${U.esc(m.disp)}-${U.esc(m.lado)}</td>
          <td><input type="number" step="0.001" inputmode="decimal" data-mi="${m.i}" data-mk="ini" value="${vInp(m.ini)}" ${dis}><small class="ayuda">${U.esc(m.origenIni || '')}</small></td>
          <td><input type="number" step="0.001" inputmode="decimal" data-mi="${m.i}" data-mk="fin" value="${vInp(m.fin)}" ${dis}><small class="ayuda">${U.esc(m.origenFin || '')}</small></td>
          <td class="num" data-r="ml-${m.i}"></td><td class="num" data-r="mm-${m.i}"></td></tr>`).join('')}
        </tbody><tfoot><tr><td>Total</td><td></td><td></td><td class="num" data-r="tot-${g}"></td><td></td></tr></tfoot></table></div>`;
    };
    const tablaSalidas = (g) => {
      const sal = (datos.salidas[g] = datos.salidas[g] || {});
      const sug = calc0.porGrupo[g].sugerido;
      return `<div class="fila-campos">${C.SALIDAS.map((k) => `<label class="campo"><span>${NOMBRE_SALIDA[k]} (L)</span>
        <input type="number" step="0.001" min="0" inputmode="decimal" data-sg="${g}" data-sk="${k}" value="${vInp(sal[k] ?? 0)}" ${dis}>
        ${sug[k] !== undefined ? `<small class="ayuda">Según arqueos: ${U.num(sug[k], 3)}</small>` : ''}</label>`).join('')}</div>
        ${sug.vales > 0 ? `<p class="ayuda">Los operadores anotaron ${U.num(sug.vales, 3)} L en «vales / prepago». Repártelos en post pago o pago anticipado según corresponda.</p>` : ''}`;
    };

    const pendientesHtml = x.pendientes.length ? `<div class="aviso amarillo"><b>Hay ${x.pendientes.length} arqueo(s) de este día sin revisar.</b> El POS y las sugerencias pueden cambiar.
      <details><summary>Ver cuáles</summary>${x.pendientes.map((a) => `${U.esc(a.turno)} · ${U.esc(S.srv.nombreProducto(a.producto_id))} · ${U.esc(a.operador_nombre)} (${S.ESTADOS[a.estado].t})`).join('<br>')}</details></div>` : '';
    const ventasHtml = x.ventas.length ? `<p class="ayuda">Libro de ventas importado: ${x.ventas.map((v) => `${nombreGrupo(v.grupo)} ${U.bs(v.importe)} (${v.facturas} facturas)`).join(' · ')}.</p>` : '<div class="aviso azul">Todavía no se importó el libro de ventas de este día. Puedes cerrar igual, pero sin el cuadre con lo facturado.</div>';

    cont.innerHTML = `
      <div class="titulo-pag"><h1>Arqueo general diario · ${U.fecha(fecha)}</h1>
        <div class="acciones"><a class="btn" href="#/cierre/${U.sumarDias(fecha, -1)}">◀ Día anterior</a>${fecha < U.hoy() ? `<a class="btn" href="#/cierre/${U.sumarDias(fecha, 1)}">Día siguiente ▶</a>` : ''}<a class="btn" href="#/cierres?mes=${mesDe(fecha)}">Ver el mes</a></div></div>
      <p>${!x.cierre ? '<span class="etiqueta gris">Sin guardar</span>' : cerrado ? `<span class="etiqueta verde">Cerrado</span> por ${U.esc(x.cierre.cerrado_por_nombre || '')} · ${U.fechaHora(x.cierre.cerrado_en)}` : '<span class="etiqueta amarillo">Borrador</span>'}
        · ${x.arqueos.length} arqueo(s) del día</p>
      ${pendientesHtml}${ventasHtml}
      <div class="acciones"><label class="btn">📥 Importar libro de ventas (Hydra)<input type="file" accept=".xlsx,.xls" id="libro" hidden></label></div>
      ${grupos.map((g) => `<section class="tarjeta"><h2>${U.esc(nombreGrupo(g))} <small>· precio ${U.bs(calc0.porGrupo[g].precio)}</small></h2>
        <h3>Lecturas de las 0:00</h3>${tablaMangueras(g)}
        <h3>Salidas sin cobro (litros)</h3>${tablaSalidas(g)}
        <div data-r="res-${g}"></div>
        <div class="fila-campos"><label class="campo"><span>N.º de depósito (boleta)</span><input data-bg="${g}" data-bk="numero" value="${vInp((datos.boletas[g] || {}).numero)}"></label>
          <label class="campo"><span>Fecha del depósito</span><input type="date" data-bg="${g}" data-bk="fecha" value="${vInp((datos.boletas[g] || {}).fecha)}"></label></div>
      </section>`).join('')}
      <section class="tarjeta"><h2>Resumen del día</h2><div data-r="resumen"></div>
        <div class="aviso amarillo" data-r="avisos" hidden></div><div class="aviso rojo" data-r="errores" hidden></div>
        <label class="campo"><span>Observación</span><textarea rows="2" id="obs">${U.esc((x.cierre && x.cierre.observacion) || '')}</textarea></label>
        <div class="acciones">
          ${cerrado ? '<button id="guardar-boletas" class="primario">Guardar boletas y observación</button><button id="reabrir" class="peligro">Reabrir el día</button>'
                    : '<button id="guardar">Guardar borrador</button><button id="cerrar" class="primario">Cerrar el día</button>'}
          <button id="exp-dia" ${x.cierre ? '' : 'disabled title="Guarda el cierre primero"'}>Exportar a Excel</button>
        </div></section>`;

    const $ = (s) => cont.querySelector(s);
    const $$ = (s) => Array.from(cont.querySelectorAll(s));
    function leer() {
      $$('[data-mi]').forEach((el) => (datos.mangueras[Number(el.dataset.mi)][el.dataset.mk] = el.value));
      $$('[data-sg]').forEach((el) => ((datos.salidas[el.dataset.sg] = datos.salidas[el.dataset.sg] || {})[el.dataset.sk] = el.value === '' ? 0 : C.n(el.value)));
      $$('[data-bg]').forEach((el) => ((datos.boletas[el.dataset.bg] = datos.boletas[el.dataset.bg] || {})[el.dataset.bk] = el.value.trim()));
      return datos;
    }
    function pintar() {
      const r = S.srv.calcularCierre(fecha, leer(), x.arqueos, x.facturado);
      r.mangueras.forEach((m, i) => {
        const l = $(`[data-r="ml-${i}"]`), mo = $(`[data-r="mm-${i}"]`);
        if (l) { l.textContent = m.invalida ? '⚠ Final menor' : m.completa ? U.num(m.litros, 3) : '—'; l.classList.toggle('mal', m.invalida); }
        if (mo) mo.textContent = m.completa ? U.bs(m.monto) : '—';
      });
      r.grupos.forEach((g) => {
        const p = r.porGrupo[g];
        const t = $(`[data-r="tot-${g}"]`); if (t) t.textContent = U.num(p.total, 3);
        const fila = (a, b, cls = '') => `<div class="${cls}"><span>${a}</span><b>${b}</b></div>`;
        $(`[data-r="res-${g}"]`).innerHTML = `<div class="lectura-resumen">
          ${fila('Volumen total', U.num(p.total, 3) + ' L')}
          ${fila('Salidas sin cobro', U.num(p.totalSalidas, 3) + ' L')}
          ${fila('Volumen vendido', U.num(p.vendido, 3) + ' L')}
          ${fila('Monto (vendido × precio)', U.bs(p.monto))}
          ${fila('Monto a depositar <small>(redondeado a 0,10 · ' + U.bs(p.redondeo) + ')</small>', U.bs(p.deposito), 'destacado')}
          ${fila('Diferencial precio internacional / referencial', U.bs(p.diferencial))}
          ${fila('Cobros POS (se restan del efectivo)', U.bs(p.pos))}
          ${fila('Efectivo a depositar', U.bs(p.efectivo))}
          ${p.facturado != null ? fila('Facturado según libro de ventas', U.bs(p.facturado)) + fila('Diferencia (facturado − depósito − diferencial)', U.bs(p.difIva), Math.abs(p.difIva) >= 0.01 ? 'mal' : 'bien') : ''}
        </div>`;
      });
      $('[data-r="resumen"]').innerHTML = U.tabla([
        { t: 'Producto', f: (g) => U.esc(nombreGrupo(g)) },
        { t: 'Vendido (L)', num: 1, f: (g) => U.num(r.porGrupo[g].vendido, 3) },
        { t: 'A depositar', num: 1, f: (g) => U.bs(r.porGrupo[g].deposito) },
        { t: 'Diferencial', num: 1, f: (g) => U.bs(r.porGrupo[g].diferencial) },
        { t: 'POS', num: 1, f: (g) => U.bs(r.porGrupo[g].pos) },
        { t: 'Efectivo', num: 1, f: (g) => U.bs(r.porGrupo[g].efectivo) },
        { t: 'Cuadre', f: (g) => (r.porGrupo[g].difIva == null ? '—' : Math.abs(r.porGrupo[g].difIva) >= 0.01 ? `<span class="etiqueta rojo">${U.bs(r.porGrupo[g].difIva)}</span>` : '<span class="etiqueta verde">Cuadra</span>') },
      ], r.grupos, { pie: ['Total', '', U.bs(r.totales.deposito), U.bs(r.totales.diferencial), U.bs(r.totales.pos), U.bs(r.totales.efectivo), ''] });
      const v = C.validarCierre(r);
      const av = $('[data-r="avisos"]'), er = $('[data-r="errores"]');
      av.hidden = !v.avisos.length; av.innerHTML = v.avisos.map(U.esc).join('<br>');
      er.hidden = cerrado || !v.errores.length; er.innerHTML = '<b>Para cerrar el día falta:</b><br>' + v.errores.map(U.esc).join('<br>');
      return { r, v };
    }
    cont.addEventListener('input', () => { if (!cerrado) S.hayCambios = true; pintar(); });
    pintar();

    const guardar = async (estado, motivo) => {
      try {
        await S.srv.guardarCierre({ fecha, cierre: x.cierre, datos: leer(), arqueos: x.arqueos, facturado: x.facturado, observacion: $('#obs').value.trim(), estado, motivo });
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
    b('exp-dia', () => S.exportarCierresExcel(`SAES_arqueo_general_${fecha}.xlsx`, [x.cierre], S.cat.productos, S.cat.estacion.nombre));
    U.$('#libro', cont).onchange = async (e) => { if (await importarLibro(e.target)) S.mostrar(); };
  };
})();
