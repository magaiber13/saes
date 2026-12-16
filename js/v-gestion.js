/* SAES · pantallas de gestión: faltantes, llamadas de atención, depósitos,
   reportes, precios, usuarios, auditoría y configuración */
(function () {
  const S = window.SAES; const U = S.u; const C = S.calc;
  const V = (S.vistas = S.vistas || {});
  const yo = () => S.db.perfil();
  const NP = (id) => S.srv.nombreProducto(id);

  // =============== Faltantes ===============
  V.faltantes = async (cont) => {
    const q = S.query();
    const gestor = S.srv.esGestor(), admin = S.srv.esAdmin();
    const yoId = yo().id;
    const estado = q.estado ?? 'pendiente';
    const filtro = { orden: [['fecha', 'desc']] };
    if (estado) filtro.eq = { estado };
    const [filas, llamadas, perfiles] = await Promise.all([S.db.listar('faltantes', filtro), S.db.listar('llamadas_atencion'), S.db.listar('perfiles', { orden: [['nombre', 'asc']] })]);
    const operadores = perfiles.filter((p) => p.activo && p.rol === 'operador');
    // Derivación indicada por el operador en su arqueo: se muestra a su nombre (la aplicó el supervisor al registrar el faltante)
    filas.forEach((f) => { const m = /^Indicado por (.+?) en su arqueo: ([\s\S]*)$/.exec(f.motivo_derivacion || ''); if (f.origen === 'derivacion' && m) { f.derivado_por_nombre = m[1]; f.motivo_derivacion = m[2] + ' (indicado en su arqueo)'; } });
    const llamadaDe = (f) => llamadas.find((l) => l.faltante_id === f.id);
    const saldo = (f) => S.srv.saldoFaltante(f);
    const puedeDerivar = (f) => f.estado === 'pendiente' && saldo(f) > 0.005 && (gestor || f.operador_id === yoId);
    const recibidas = filas.filter((f) => f.origen === 'derivacion' && f.operador_id === yoId && f.estado === 'pendiente');
    const porOp = {};
    filas.forEach((f) => { if (f.estado === 'anulado') return; const o = (porOp[f.operador_nombre] = porOp[f.operador_nombre] || { n: 0, monto: 0, saldo: 0, id: f.operador_id }); o.n++; o.monto += C.n(f.monto) - C.n(f.derivado); o.saldo += saldo(f); });
    const detalle = (f) => {
      let h = f.producto_id ? U.esc(NP(f.producto_id)) : '<i>Registrado en depósito</i>';
      if (f.nota) h += `<br><small>${U.esc(f.nota)}</small>`;
      if (f.origen === 'derivacion') h += `<div class="nota-derivacion">↪ Derivado por <b>${U.esc(f.derivado_por_nombre || '—')}</b>${f.derivado_desde_nombre && f.derivado_desde_nombre !== f.derivado_por_nombre ? ` (era de ${U.esc(f.derivado_desde_nombre)})` : ''}${f.derivado_en ? ' el ' + U.fecha(String(f.derivado_en).slice(0, 10)) : ''}<br>Motivo: ${U.esc(f.motivo_derivacion || '—')}</div>`;
      (f.derivaciones || []).forEach((d) => { h += `<div class="nota-derivacion salida">↦ ${U.bs(d.monto)} derivado a <b>${U.esc(d.a_operador)}</b> por ${U.esc(d.por || '—')}<br>Motivo: ${U.esc(d.motivo)}</div>`; });
      return h;
    };
    const textoDeriv = (f) => [f.origen === 'derivacion' ? `Derivado por ${f.derivado_por_nombre || ''} desde ${f.derivado_desde_nombre || ''}: ${f.motivo_derivacion || ''}` : '', ...(f.derivaciones || []).map((d) => `${C.n(d.monto).toFixed(2)} a ${d.a_operador}: ${d.motivo}`)].filter(Boolean).join(' | ');
    cont.innerHTML = `
      <div class="titulo-pag"><h1>Historial de faltantes</h1></div>
      ${recibidas.length ? `<section class="tarjeta aviso-derivado"><h2>Te derivaron ${recibidas.length === 1 ? 'una deuda' : recibidas.length + ' deudas'}</h2>${recibidas.map((f) => `<p><b>${U.bs(saldo(f))}</b> · turno del ${U.fecha(f.fecha)}${f.turno ? ' (' + U.esc(f.turno) + ')' : ''}${f.producto_id ? ' · ' + U.esc(NP(f.producto_id)) : ''}<br>Derivada por <b>${U.esc(f.derivado_por_nombre || '—')}</b>${f.derivado_desde_nombre && f.derivado_desde_nombre !== f.derivado_por_nombre ? ` (era de ${U.esc(f.derivado_desde_nombre)})` : ''}. Motivo: “${U.esc(f.motivo_derivacion || '—')}”</p>`).join('')}<p class="ayuda">Si no te corresponde, habla con tu supervisor o derívala al operador que corresponde con el botón “Derivar”.</p></section>` : ''}
      <div class="segmentado">${[['pendiente', 'Pendientes'], ['regularizado', 'Regularizados'], ['derivado', 'Derivados'], ['', 'Todos']].map(([v, t]) => `<a class="${estado === v ? 'activo' : ''}" href="#/faltantes?estado=${v}">${t}</a>`).join('')}</div>
      ${gestor ? `<section class="tarjeta"><h2>Resumen por operador</h2>${U.tabla([{ t: 'Operador', k: 'op' }, { t: 'Faltantes', num: 1, k: 'n' }, { t: 'Monto a su cargo', num: 1, f: (x) => U.bs(x.monto) }, { t: 'Saldo pendiente', num: 1, f: (x) => U.bs(x.saldo) }, { t: '', f: (x) => (x.saldo > 0.005 ? `<button class="pequeño" data-acumulado="${U.esc(x.id)}">Pago acumulado</button>` : '') }], Object.entries(porOp).map(([op, x]) => ({ op, ...x })).sort((a, b) => b.saldo - a.saldo), { vacio: 'Sin faltantes.' })}</section>` : ''}
      <section class="tarjeta"><div class="acciones derecha"><button id="exp">Exportar a Excel</button></div>
      ${U.tabla([
        { t: 'Fecha', f: (f) => U.fecha(f.fecha) }, { t: 'Turno', f: (f) => U.esc(f.turno || '—') }, { t: 'Producto / detalle', f: detalle }, { t: 'Operador', k: 'operador_nombre' },
        { t: 'Monto', num: 1, f: (f) => U.bs(f.monto) }, { t: 'Pagado', num: 1, f: (f) => U.bs(f.pagado) }, { t: 'Derivado', num: 1, f: (f) => (C.n(f.derivado) ? U.bs(f.derivado) : '—') }, { t: 'Saldo', num: 1, f: (f) => U.bs(saldo(f)) },
        { t: 'Estado', f: (f) => U.estado(f.estado) },
        { t: 'Llamada', f: (f) => { const l = llamadaDe(f); return l ? `<a href="#/llamada/${l.id}">${U.esc(l.codigo)}</a>` : '—'; } },
        { t: '', f: (f) => `${f.arqueo_id ? `<a href="#/arqueo/${f.arqueo_id}" class="btn pequeño">Arqueo</a>` : gestor && f.deposito_id ? `<a href="#/deposito/${f.deposito_id}" class="btn pequeño">Depósito</a>` : ''}${puedeDerivar(f) ? ` <button class="pequeño" data-derivar="${f.id}">Derivar</button>` : ''}${gestor && f.estado === 'pendiente' && saldo(f) > 0.005 ? ` <button class="pequeño" data-pago="${f.id}">Registrar pago</button>` : ''}${admin && !llamadaDe(f) && f.estado === 'pendiente' ? ` <button class="pequeño" data-llamada="${f.id}">Llamada de atención</button>` : ''}` },
      ], filas, { vacio: 'No hay faltantes en esta lista.', pie: ['Total', '', '', '', U.bs(filas.reduce((s, f) => s + C.n(f.monto), 0)), U.bs(filas.reduce((s, f) => s + C.n(f.pagado), 0)), U.bs(filas.reduce((s, f) => s + C.n(f.derivado), 0)), U.bs(filas.reduce((s, f) => s + saldo(f), 0)), '', '', ''] })}
      </section>`;
    cont.onclick = async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.id === 'exp') return U.exportarExcel('SAES_faltantes.xlsx', [{ nombre: 'Faltantes', filas: [['Fecha', 'Turno', 'Producto', 'Operador', 'Monto', 'Pagado', 'Derivado', 'Saldo', 'Estado', 'Llamada', 'Derivaciones'], ...filas.map((f) => [f.fecha, f.turno || '', f.producto_id ? NP(f.producto_id) : 'Registrado en depósito', f.operador_nombre, C.n(f.monto), C.n(f.pagado), C.n(f.derivado), saldo(f), S.ESTADOS[f.estado].t, (llamadaDe(f) || {}).codigo || '', textoDeriv(f)])] }]);
      if (b.dataset.acumulado) {
        const pend = S.srv.ordenarParaPago(await S.db.listar('faltantes', { eq: { operador_id: b.dataset.acumulado, estado: 'pendiente' } }));
        if (!pend.length) return U.toast('Ese operador no tiene faltantes pendientes.', 'error');
        const total = C.r2(pend.reduce((s, f) => s + saldo(f), 0));
        const r = await U.dialogo({ titulo: 'Registrar pago acumulado', html: `<p><b>${U.esc(pend[0].operador_nombre)}</b> · ${pend.length} faltante${pend.length === 1 ? '' : 's'} pendiente${pend.length === 1 ? '' : 's'} · saldo total ${U.bs(total)}</p>
          <label class="campo"><span>Monto entregado (Bs)</span><input type="text" name="monto" inputmode="decimal" autocomplete="off" value="${total.toFixed(2)}"></label>
          <label class="campo"><span>Nota</span><input name="nota" placeholder="Ej: pago acumulado entregado al supervisor"></label>
          <p class="ayuda">El monto se reparte pagando primero los faltantes más antiguos. Si alcanza para todos, quedan regularizados.</p>`, botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Registrar pago', valor: true, clase: 'primario' }] });
        if (!r) return;
        try {
          const res = await S.srv.registrarPagoAcumulado(pend, String(r.datos.monto).replace(',', '.'), r.datos.nota);
          U.toast(`Pago de ${U.bs(res.monto)} registrado en ${res.pagados} faltante${res.pagados === 1 ? '' : 's'}${res.regularizados ? ` (${res.regularizados} regularizado${res.regularizados === 1 ? '' : 's'})` : ''}.`);
          S.mostrar();
        } catch (err) { U.toast(err.message, 'error'); S.mostrar(); }
        return;
      }
      const f = filas.find((x) => x.id === (b.dataset.pago || b.dataset.llamada || b.dataset.derivar));
      if (!f) return;
      if (b.dataset.derivar) {
        const s = saldo(f);
        const otros = operadores.filter((p) => p.id !== f.operador_id);
        if (!otros.length) return U.toast('No hay otros operadores activos.', 'error');
        const r = await U.dialogo({ titulo: 'Derivar faltante a otro operador', html: `<p>${U.esc(f.operador_nombre)} · ${U.fecha(f.fecha)}${f.turno ? ' · ' + U.esc(f.turno) : ''} · saldo ${U.bs(s)}</p>
          <label class="campo"><span>Operador que debe pagarlo</span><select name="destino"><option value="">— Elige —</option>${otros.map((p) => `<option value="${p.id}">${U.esc(p.nombre)}</option>`).join('')}</select></label>
          <label class="campo"><span>Monto a derivar (Bs)</span><input type="number" name="monto" inputmode="decimal" step="0.01" min="0.01" max="${s.toFixed(2)}" value="${s.toFixed(2)}"></label>
          <label class="campo"><span>Motivo (obligatorio)</span><textarea name="motivo" rows="3" placeholder="Ej: el faltante es del turno de Juan, él cobró la venta de la manguera 2"></textarea></label>
          <p class="ayuda">El otro operador verá quién le derivó la deuda y el motivo. Queda registrado en la auditoría.</p>`, botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Derivar', valor: true, clase: 'primario' }] });
        if (!r) return;
        if (!r.datos.destino) return U.toast('Elige el operador que debe pagar el faltante.', 'error');
        if (String(r.datos.motivo || '').trim().length < 5) return U.toast('Escribe el motivo de la derivación.', 'error');
        try { await S.srv.derivarFaltante(f, r.datos.destino, r.datos.monto, r.datos.motivo); U.toast('Faltante derivado.'); S.mostrar(); } catch (err) { U.toast(err.message, 'error'); }
      } else if (b.dataset.pago) {
        const sp = saldo(f);
        const r = await U.dialogo({ titulo: 'Registrar pago del faltante', html: `<p>${U.esc(f.operador_nombre)} · ${U.fecha(f.fecha)} · saldo ${U.bs(sp)}</p><label class="campo"><span>Monto entregado (Bs)</span><input type="number" name="monto" step="0.01" min="0.01" value="${sp.toFixed(2)}"></label><label class="campo"><span>Nota</span><input name="nota" placeholder="Ej: entregó en efectivo al supervisor"></label>`, botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Registrar pago', valor: true, clase: 'primario' }] });
        if (!r) return;
        try { await S.srv.registrarPago(f, r.datos.monto, r.datos.nota); U.toast('Pago registrado.'); S.mostrar(); } catch (err) { U.toast(err.message, 'error'); }
      } else {
        try { const l = await S.srv.crearLlamada(f); U.toast('Llamada de atención creada. Revisa y completa el texto.'); S.ir('llamada/' + l.id); } catch (err) { U.toast(err.message, 'error'); }
      }
    };
  };

  // =============== Llamadas de atención ===============
  V.llamadas = async (cont) => {
    const filas = await S.db.listar('llamadas_atencion', { orden: [['created_at', 'desc']] });
    cont.innerHTML = `<div class="titulo-pag"><h1>Llamadas de atención</h1></div>
      ${S.srv.esAdmin() ? '<p class="ayuda">Se crean desde el Historial de faltantes con el botón “Llamada de atención”.</p>' : ''}
      <section class="tarjeta">${U.tabla([{ t: 'Código', k: 'codigo' }, { t: 'Fecha de emisión', f: (l) => U.fecha(l.fecha_emision) }, { t: 'Operador', k: 'operador_nombre' }, { t: 'Estado', f: (l) => U.estado(l.estado) }],
        filas.map((l) => ({ ...l, _attr: `data-ir="llamada/${l.id}" class="clic"` })), { vacio: 'No hay llamadas de atención.' })}</section>`;
    S.activarFilasClic(cont);
  };

  V.llamada = async (cont, id) => {
    const l = await S.db.obtener('llamadas_atencion', id);
    if (!l) throw new Error('Llamada de atención no encontrada.');
    const [f, a] = await Promise.all([S.db.obtener('faltantes', l.faltante_id), S.db.obtener('arqueos', l.arqueo_id)]);
    const admin = S.srv.esAdmin();
    const c = l.contenido || {};
    const est = S.cat.estacion;
    const campo = (k, t, filas = 3) => admin ? `<label class="campo"><span>${t}</span><textarea name="${k}" rows="${filas}">${U.esc(c[k] || '')}</textarea></label>` : '';
    cont.innerHTML = `
      <div class="titulo-pag no-imprimir"><h1>Llamada de atención ${U.esc(l.codigo)}</h1>${U.estado(l.estado)}</div>
      ${admin ? `<form class="tarjeta no-imprimir" id="form-llamada">
        <p class="ayuda">Los datos del arqueo no se pueden editar. Puedes ajustar el texto del memorándum antes de imprimirlo; cada cambio queda en la auditoría.</p>
        <div class="fila-campos"><label class="campo"><span>Fecha de emisión</span><input type="date" name="fecha_emision" value="${l.fecha_emision}"></label>
        <label class="campo"><span>Cargo del operador</span><input name="operador_cargo" value="${U.esc(l.operador_cargo || '')}"></label>
        <label class="campo"><span>Fecha límite de regularización</span><input type="date" name="fecha_limite" value="${U.esc(c.fecha_limite || '')}"></label></div>
        ${campo('hechos', 'Descripción objetiva de los hechos', 4)}${campo('descargo', 'Explicación o descargo del operador')}${campo('instrucciones', 'Instrucciones o compromiso de regularización')}
        ${campo('resolucion', 'Resolución final del administrador')}${campo('observaciones', 'Observaciones', 2)}
        <div class="acciones"><button class="primario" type="submit">Guardar</button>${l.estado === 'borrador' ? '<button type="button" id="emitir">Marcar como emitida</button>' : ''}<button type="button" onclick="window.print()">Imprimir</button></div>
      </form>` : '<div class="acciones no-imprimir"><button onclick="window.print()">Imprimir</button></div>'}
      <article class="memo hoja">
        <header><img src="img/logo.jpg" alt=""><div><b>${U.esc(est.nombre)}</b><br>${U.esc(est.ciudad || '')}</div></header>
        <h2>MEMORÁNDUM DE LLAMADA DE ATENCIÓN<br><small>${U.esc(l.codigo)}</small></h2>
        <table class="memo-datos"><tr><td>Lugar y fecha:</td><td>${U.esc(c.lugar || est.ciudad || '')}, ${U.fechaLarga(l.fecha_emision)}</td></tr>
          <tr><td>A:</td><td>${U.esc(l.operador_nombre)} — ${U.esc(l.operador_cargo || '')}</td></tr>
          <tr><td>De:</td><td>Administración — ${U.esc(est.nombre)}</td></tr>
          <tr><td>Ref.:</td><td>Faltante de efectivo en arqueo de caja</td></tr></table>
        <table class="memo-datos"><tr><td>${f && !f.arqueo_id ? 'Fecha:' : 'Fecha del arqueo:'}</td><td>${U.fecha(f ? f.fecha : a && a.fecha)}</td><td>Turno:</td><td>${U.esc((f && f.turno) || '—')}</td></tr>
          <tr><td>Producto:</td><td>${f && f.producto_id ? U.esc(NP(f.producto_id)) : '—'}</td><td>Monto del faltante:</td><td><b>${U.bs(f ? f.monto : 0)}</b></td></tr></table>
        <h3>Hechos</h3><p>${U.esc(c.hechos || '')}</p>
        <h3>Descargo del operador</h3><p>${U.esc(c.descargo || '—')}</p>
        <h3>Instrucciones y compromiso de regularización</h3><p>${U.esc(c.instrucciones || '')}${c.fecha_limite ? `<br><b>Fecha límite:</b> ${U.fechaLarga(c.fecha_limite)}` : ''}</p>
        <h3>Resolución</h3><p>${U.esc(c.resolucion || '—')}</p>
        ${c.observaciones ? `<h3>Observaciones</h3><p>${U.esc(c.observaciones)}</p>` : ''}
        <p class="memo-nota">El presente memorándum se emite conforme al reglamento interno y las políticas laborales de la empresa.</p>
        <div class="firmas"><div>Administrador<br>${U.esc(l.emitido_por || '')}</div><div>Recibí conforme<br>${U.esc(l.operador_nombre)}</div></div>
      </article>`;
    const form = U.$('#form-llamada', cont);
    const guardar = async (extra = {}) => {
      const d = U.leerFormulario(form);
      const contenido = { ...c, hechos: d.hechos, descargo: d.descargo, instrucciones: d.instrucciones, resolucion: d.resolucion, observaciones: d.observaciones, fecha_limite: d.fecha_limite };
      await S.db.actualizar('llamadas_atencion', l.id, { fecha_emision: d.fecha_emision, operador_cargo: d.operador_cargo, contenido, motivo_cambio: extra.estado ? 'Llamada de atención emitida' : 'Texto del memorándum editado', ...extra });
    };
    if (form) {
      form.onsubmit = async (e) => { e.preventDefault(); try { await guardar(); U.toast('Guardado.'); S.mostrar(); } catch (err) { U.toast(err.message, 'error'); } };
      const em = U.$('#emitir', cont);
      if (em) em.onclick = async () => { if (!(await U.confirmar('Emitir llamada de atención', 'El operador podrá verla en el sistema. Podrás seguir editando el texto antes de imprimir.', 'Emitir'))) return; try { await guardar({ estado: 'emitida' }); U.toast('Llamada emitida.'); S.mostrar(); } catch (err) { U.toast(err.message, 'error'); } };
    }
  };

  // =============== Depósitos ===============
  V.depositos = async (cont) => {
    const filas = await S.db.listar('depositos', { orden: [['created_at', 'desc']] });
    cont.innerHTML = `<div class="titulo-pag"><h1>Depósitos bancarios</h1><a class="btn primario" href="#/deposito/nuevo">＋ Nuevo depósito</a></div>
      <section class="tarjeta">${U.tabla([{ t: 'Código', k: 'codigo' }, { t: 'Período', f: (d) => U.fecha(d.desde) + (d.hasta !== d.desde ? ' al ' + U.fecha(d.hasta) : '') }, { t: 'Arqueos', num: 1, f: (d) => (d.arqueo_ids || []).length }, { t: 'Total a depositar', num: 1, f: (d) => U.bs(d.total_depositar) }, { t: 'Efectivo contado', num: 1, f: (d) => U.bs(d.efectivo) }, { t: 'Faltantes', num: 1, f: (d) => U.bs(d.faltantes) }, { t: 'Estado', f: (d) => U.estado(d.estado) }, { t: 'Creado por', k: 'creado_por_nombre' }],
        filas.map((d) => ({ ...d, _attr: `data-ir="deposito/${d.id}" class="clic"` })), { vacio: 'Todavía no hay depósitos.' })}</section>`;
    S.activarFilasClic(cont);
    // Aviso: días ya depositados cuya planilla subió después (corrección de Arq. General D.) en los últimos 45 días
    try {
      const desde = U.sumarDias(U.hoy(), -45), hasta = U.hoy();
      const info = await S.srv.datosDepositoMetters(desde, hasta);
      if (info.saldos.length) {
        const d1 = info.saldos.map((x) => x.fecha).sort()[0], d2 = info.saldos.map((x) => x.fecha).sort().pop();
        const total = info.saldos.reduce((t, x) => t + x.falta, 0);
        cont.querySelector('.titulo-pag').insertAdjacentHTML('afterend', `<div class="aviso amarillo"><b>Falta depositar ${U.bs(total)}</b> de días que ya tienen depósito, porque se corrigió Arq. General D. después (${info.saldos.map((x) => U.fecha(x.fecha) + ' ' + U.esc(S.GRUPOS_DEPOSITO[x.grupo] || x.grupo) + (x.cuenta === 'diferencial' ? ' (precio internacional)' : '') + ' ' + U.bs(x.falta)).join(' · ')}).
          <div class="acciones"><a class="btn primario" href="#/deposito/nuevo?desde=${d1}&hasta=${d2}&comp=1">Hacer depósito por la diferencia</a></div></div>`);
      }
    } catch (e) { /* el aviso es opcional */ }
  };

  function htmlConcilia(res, conc) {
    const t = { cubre: ['verde', '✅ Los faltantes cubren exactamente la diferencia del depósito'], falta: ['rojo', '⚠️ Aún falta cubrir ' + U.bs(-conc.restante)], sobra: ['morado', '🟣 Cubre de más por ' + U.bs(conc.restante)] }[conc.estado];
    return `<div class="concilia ${t[0]}">
      <div><span>Diferencia del depósito (efectivo para el banco − total a depositar)</span><b>${U.bs(res.diferenciaDeposito)}</b></div>
      <div><span>Faltantes registrados</span><b>${U.bs(conc.total)}</b></div>
      ${conc.menores > 0.005 ? `<div><span>Faltantes menores dentro de la tolerancia (no se cobran al operador)</span><b>${U.bs(conc.menores)}</b></div>` : ''}
      <div class="fin"><span>${t[1]}</span><b>${U.bs(conc.restante)}</b></div>
      ${res.totalSobrantes > 0.005 ? `<p class="ayuda">Incluye sobrantes de arqueos por ${U.bs(res.totalSobrantes)} (${res.sobrantes.map((s) => U.esc(s.operador) + ' ' + U.bs(s.monto)).join(' · ')}).</p>` : ''}</div>`;
  }
  S.htmlConciliaFaltantes = htmlConcilia;

  function htmlFaltantesRegistro(res) {
    const filas = (res.faltantesRegistro || []).filter((f) => !f.quitado && C.n(f.monto) > 0);
    const conc = S.srv.conciliarFaltantes(res, res.faltantesRegistro);
    return U.tabla([{ t: 'Operador', k: 'operador' }, { t: 'Detalle', f: (f) => f.origen === 'arqueo' ? `${U.fecha(f.fecha)} · ${U.esc(f.detalle)}` : `<i>Agregado a mano</i>${f.nota ? ' · ' + U.esc(f.nota) : ''}` }, { t: 'Monto', num: 1, f: (f) => U.bs(f.monto) + (f.origen === 'arqueo' && Math.abs(C.n(f.monto) - C.n(f.calculado)) > 0.005 ? ' <span class="etiqueta amarillo">corregido</span>' : '') }],
      filas, { vacio: 'Sin faltantes registrados.', pie: filas.length ? ['Total faltantes', '', U.bs(conc.total)] : null }) + htmlConcilia(res, conc);
  }

  function htmlConsolidado(res, opciones = {}) {
    const grupos = Object.entries(res.porGrupo);
    return `
      <div class="kpis">
        <div class="kpi azul"><span>Total ventas (esperado)</span><b>${U.bs(res.totales.esperado)}</b></div>
        <div class="kpi gris"><span>Cobros POS</span><b>${U.bs(res.totales.pos)}</b></div>
        <div class="kpi verde"><span>Total a depositar</span><b>${U.bs(res.totalDepositar)}</b></div>
        <div class="kpi ${res.diferenciaDeposito < -0.005 ? 'rojo' : 'gris'}"><span>Efectivo para el banco</span><b>${U.bs(res.totalDenominaciones)}</b><small>Diferencia ${U.bs(res.diferenciaDeposito)}</small></div>
      </div>
      ${res.hayAjustes ? `<div class="aviso amarillo"><b>Depósito con ajustes manuales.</b> Efectivo según arqueos ${U.bs(res.totalDenominacionesCalculado ?? res.totalDenominaciones)} · efectivo para el banco ${U.bs(res.totalDenominaciones)}.${res.motivoAjustes ? ' Motivo: ' + U.esc(res.motivoAjustes) : ''}</div>` : ''}
      <h3>Ventas por producto</h3>
      ${U.tabla([{ t: 'Producto', f: (x) => S.GRUPOS_DEPOSITO[x[0]] || x[0] }, { t: 'Arqueos', num: 1, f: (x) => x[1].arqueos }, { t: 'Volumen', num: 1, f: (x) => U.num(x[1].volumen, x[0] === 'glp' ? 0 : 3) }, { t: 'Venta nacional', num: 1, f: (x) => U.bs(x[1].ventaNacional) }, { t: 'Diferencial', num: 1, f: (x) => U.bs(x[1].diferencial) }, { t: 'Total esperado', num: 1, f: (x) => U.bs(x[1].esperado) }, { t: 'POS', num: 1, f: (x) => U.bs(x[1].pos) }, { t: 'Efectivo', num: 1, f: (x) => U.bs(x[1].efectivo) }, { t: 'Diferencia', num: 1, f: (x) => U.bs(x[1].diferencia) }],
        grupos, { pie: ['Total', res.arqueos, '', U.bs(res.totales.ventaNacional), U.bs(res.totales.diferencial), U.bs(res.totales.esperado), U.bs(res.totales.pos), U.bs(res.totales.efectivo), U.bs(res.totales.diferencia)] })}
      <h3>Cuentas bancarias</h3>
      <div class="cuentas">${res.cuentas.map((c) => `<div class="cuenta"><h4>${U.esc(c.nombre)} <small>N.º ${U.esc(c.numero)}</small></h4>
        ${U.tabla([{ t: 'N.º', f: (f) => f._n }, { t: 'Fecha', f: (f) => U.fecha(f.fecha) }, { t: 'Producto', f: (f) => S.GRUPOS_DEPOSITO[f.grupo] || f.grupo }, { t: 'Monto', num: 1, f: (f) => U.bs(f.monto) + (f.ajustado ? ' <span class="etiqueta amarillo">ajustado</span>' : '') }], c.filas.map((f, i) => ({ ...f, _n: i + 1 })), { pie: ['', '', 'Total cuenta', U.bs(c.total)] })}</div>`).join('')}</div>
      <div class="dos-col">
        <div><h3>Efectivo por corte</h3>${U.tabla([{ t: 'Corte', f: (d) => 'Bs ' + (d.denom % 1 ? d.denom.toFixed(2) : d.denom) }, { t: 'Cantidad', num: 1, f: (d) => U.entero(d.cantidad) }, { t: 'Importe', num: 1, f: (d) => U.bs(d.importe) }], res.denominaciones.filter((d) => d.cantidad), { pie: ['Total', '', U.bs(res.totalDenominaciones)] })}</div>
        <div>${opciones.sinFaltantes ? '' : `<h3>Faltantes por operador</h3>${res.faltantesRegistro ? htmlFaltantesRegistro(res) : U.tabla([{ t: 'Operador', k: 'operador' }, { t: 'Detalle', f: (f) => f.detalle.map((d) => `${U.fecha(d.fecha)} ${U.esc(d.turno)} ${U.esc(d.producto)}: ${U.bs(d.monto)}`).join('<br>') }, { t: 'Monto', num: 1, f: (f) => U.bs(f.monto) }], res.faltantes, { vacio: 'Sin faltantes en el período.', pie: res.faltantes.length ? ['Total faltante', '', U.bs(res.totalFaltantes)] : null })}
        ${res.sobrantes.length ? `<p class="ayuda">Sobrantes: ${res.sobrantes.map((s) => `${U.esc(s.operador)} ${U.bs(s.monto)}`).join(' · ')} (total ${U.bs(res.totalSobrantes)})</p>` : ''}`}</div>
      </div>`;
  }

  // Resumen de un depósito por metters (pantalla y detalle)
  function htmlMetters(res) {
    const G = (g) => S.GRUPOS_DEPOSITO[g] || g;
    const vol = (t) => (t.glp ? U.entero(t.garrafas) + ' garrafas' : U.num(t.neto, 3));
    const filasDia = [];
    res.dias.forEach((dia) => Object.entries(res.porDia[dia]).forEach(([g, t]) => filasDia.push({ dia, g, t })));
    // Depósitos guardados antes del 2026-12-11 no tienen despachado/POS final: se usa lo de entonces
    const venta = (t) => (t.venta != null ? t.venta : t.nacional);
    const posF = (t) => (t.posFinal != null ? t.posFinal : t.pos);
    const aDep = (t) => (t.aDepositar != null ? t.aDepositar : Math.max(0, C.r2(t.nacional - t.pos)));
    const notaPos = (t) => (t.glp && C.n(t.posPropio) > 0.005 && posF(t) < C.n(t.posPropio) - 0.005 ? `<br><small>cobrado ${U.bs(t.posPropio)}, pasó a otro producto</small>`
      : !t.glp && C.n(t.posGlp) > 0.005 ? `<br><small>incl. ${U.bs(t.posGlp)} del GLP</small>` : '');
    const tv = res.totales.venta != null ? res.totales.venta : res.totales.nacional;
    const tp = res.totales.posFinal != null ? res.totales.posFinal : res.totales.pos;
    const ta = res.totales.aDepositar != null ? res.totales.aDepositar : Math.max(0, C.r2(res.totales.nacional - res.totales.pos));
    return `
      <div class="kpis">
        <div class="kpi azul"><span>Despachado (precio nacional)</span><b>${U.bs(tv)}</b></div>
        <div class="kpi azul"><span>Precio internacional (diferencial)</span><b>${U.bs(res.totales.diferencial)}</b></div>
        <div class="kpi gris"><span>Cobros POS</span><b>${U.bs(tp)}</b></div>
        <div class="kpi verde"><span>Total a depositar</span><b>${U.bs(res.totalDepositar)}</b></div>
      </div>
      ${res.hayAjustes ? `<div class="aviso amarillo"><b>Depósito con ajustes manuales.</b>${res.motivoAjustes ? ' Motivo: ' + U.esc(res.motivoAjustes) : ''}</div>` : ''}
      ${(res.avisos || []).length ? `<div class="aviso amarillo"><b>Revise estos metters:</b> la lectura inicial y final del día no coincide con la suma de los turnos (falta un arqueo o una lectura no sigue a la anterior). Se usó la lectura inicial y final del día.<ul>${res.avisos.map((a) => `<li>${U.fecha(a.fecha)} · ${U.esc(a.producto)} ${U.esc(a.manguera)}: metters ${U.num(a.metters, 3)} L · suma de turnos ${U.num(a.turnos, 3)} L</li>`).join('')}</ul></div>` : ''}
      ${(res.avisosPos || []).length ? `<div class="aviso amarillo"><b>POS del GLP mayor que lo vendido:</b> ${res.avisosPos.map((a) => `${U.fecha(a.fecha)}: ${U.bs(a.monto)} no cupieron en gasolina ni diésel y se quedaron en el GLP`).join(' · ')}. Revíselo en los ajustes.</div>` : ''}
      <h3>Venta por día y producto</h3>
      <div class="tabla-scroll">${U.tabla([
        { t: 'Fecha', f: (x) => U.fecha(x.dia) }, { t: 'Producto', f: (x) => G(x.g) },
        { t: 'Litros (metters)', num: 1, f: (x) => (x.t.glp ? '—' : U.num(x.t.litros, 3)) },
        { t: 'Sin cobro', num: 1, f: (x) => (x.t.glp ? '—' : U.num(x.t.litros - x.t.neto, 3)) },
        { t: 'Vendido', num: 1, f: (x) => vol(x.t) }, { t: 'Precio', num: 1, f: (x) => U.bs(x.t.precioNac) },
        { t: 'Despachado (Bs)', num: 1, f: (x) => U.bs(venta(x.t)) }, { t: 'Diferencial', num: 1, f: (x) => U.bs(x.t.diferencial) }, { t: 'POS', num: 1, f: (x) => U.bs(posF(x.t)) + notaPos(x.t) },
        { t: 'A depositar', num: 1, f: (x) => '<b>' + U.bs(aDep(x.t)) + '</b>' },
      ], filasDia, { pie: ['Total', '', '', '', '', '', U.bs(tv), U.bs(res.totales.diferencial), U.bs(tp), U.bs(ta)] })}</div>
      <p class="ayuda">Salidas sin cobro: vales, consumo propio, calibración y muestras anotadas en los arqueos. Despachado = vendido × precio nacional. Monto a depositar = despachado − POS de ese producto y día. El POS cobrado en GLP se pasa a gasolina (y si no alcanza, a diésel) sin superar lo vendido. Diferencial = litros vendidos a precio internacional × (precio internacional − precio nacional).</p>
      <h3>Cuentas bancarias</h3>
      <div class="cuentas">${res.cuentas.map((c) => `<div class="cuenta"><h4>${U.esc(c.nombre)} <small>N.º ${U.esc(c.numero)}</small></h4>
        ${U.tabla([{ t: 'N.º', f: (f) => f._n }, { t: 'Fecha', f: (f) => U.fecha(f.fecha) }, { t: 'Producto', f: (f) => G(f.grupo) }, { t: 'Monto', num: 1, f: (f) => U.bs(f.monto) + (f.ajustado ? ' <span class="etiqueta amarillo">ajustado</span>' : '') }], c.filas.map((f, i) => ({ ...f, _n: i + 1 })), { pie: ['', '', 'Total cuenta', U.bs(c.total)] })}</div>`).join('') || '<p class="ayuda">Ninguna cuenta configurada recibe estos productos (Configuración → Cuentas).</p>'}</div>
      ${res.faltantesDep ? `<h3>Cuadre</h3>${htmlCuadre(res)}
        <div class="dos-col"><div><h3>Billetes que lleva al banco</h3>${U.tabla([{ t: 'Corte', f: (d) => 'Bs ' + (d.denom % 1 ? d.denom.toFixed(2) : d.denom) }, { t: 'Cantidad', num: 1, f: (d) => U.entero(d.cantidad) }, { t: 'Importe', num: 1, f: (d) => U.bs(d.importe) }], res.denominaciones.filter((d) => d.cantidad), { vacio: 'Sin billetes anotados.', pie: ['Total', '', U.bs(res.totalDenominaciones)] })}</div>
        <div><h3>Faltantes de operadores</h3>${U.tabla([{ t: 'Persona', f: (f) => U.esc(f.operador) + (f.manual ? ' <span class="etiqueta gris">agregado a mano</span>' : '') }, { t: 'Monto', num: 1, f: (f) => U.bs(f.monto) }], res.faltantesDep, { vacio: 'Sin faltantes.', pie: res.faltantesDep.length ? ['Total', U.bs(res.totalFaltantesDep)] : null })}</div></div>`
      : res.totalDenominaciones > 0 ? `<h3>Billetes que lleva al banco</h3>${U.tabla([{ t: 'Corte', f: (d) => 'Bs ' + (d.denom % 1 ? d.denom.toFixed(2) : d.denom) }, { t: 'Cantidad', num: 1, f: (d) => U.entero(d.cantidad) }, { t: 'Importe', num: 1, f: (d) => U.bs(d.importe) }], res.denominaciones.filter((d) => d.cantidad), { pie: ['Total', '', U.bs(res.totalDenominaciones)] })}
        <p class="ayuda">Diferencia con el total a depositar: <b>${U.bs(res.diferenciaDeposito)}</b></p>` : ''}`;
  }

  // Cuadre del depósito: billetes + faltantes de operadores = total a depositar (Magaiber deposita siempre el total)
  function htmlCuadre(res) {
    const c = res.cuadre || { total: res.totalDepositar, billetes: res.totalDenominaciones, faltantes: 0, diferencia: res.diferenciaDeposito };
    const sinDatos = c.billetes <= 0.005 && c.faltantes <= 0.005;
    const col = sinDatos ? 'gris' : Math.abs(c.diferencia) < 0.005 ? 'verde' : c.diferencia < 0 ? 'rojo' : 'morado';
    const txt = sinDatos ? 'Anote los billetes para ver el cuadre' : Math.abs(c.diferencia) < 0.005 ? '✅ Cuadra' : c.diferencia < 0 ? '⚠️ Falta cubrir' : '🟣 Sobra';
    return `<div class="kpis cuadre-dep">
      <div class="kpi verde"><span>Total a depositar</span><b>${U.bs(c.total)}</b></div>
      <div class="kpi gris"><span>Billetes contados</span><b>${U.bs(c.billetes)}</b></div>
      <div class="kpi amarillo"><span>Faltantes de operadores</span><b>${U.bs(c.faltantes)}</b></div>
      <div class="kpi ${col === 'morado' ? 'azul' : col}"><span>Diferencia (billetes + faltantes − total)</span><b class="${col === 'morado' ? 'txt-morado' : ''}">${U.bs(c.diferencia)}</b><small>${txt}</small></div>
    </div>`;
  }
  S.htmlCuadreDeposito = htmlCuadre;

  function htmlCuentasDep(res) {
    const G = (g) => S.GRUPOS_DEPOSITO[g] || g;
    return `${(res.avisos || []).length ? `<div class="aviso amarillo"><b>Revise estos metters:</b> la lectura inicial y final del día no coincide con la suma de los turnos. Se usó la lectura inicial y final del día.<ul>${res.avisos.map((a) => `<li>${U.fecha(a.fecha)} · ${U.esc(a.producto)} ${U.esc(a.manguera)}: metters ${U.num(a.metters, 3)} L · suma de turnos ${U.num(a.turnos, 3)} L</li>`).join('')}</ul></div>` : ''}
      ${(res.avisosPos || []).length ? `<div class="aviso amarillo"><b>POS del GLP mayor que lo vendido:</b> ${res.avisosPos.map((a) => `${U.fecha(a.fecha)}: ${U.bs(a.monto)} no cupieron en gasolina ni diésel y se quedaron en el GLP`).join(' · ')}.</div>` : ''}
      <h3>Cuentas bancarias</h3>
      <div class="cuentas">${res.cuentas.map((c) => `<div class="cuenta"><h4>${U.esc(c.nombre)} <small>N.º ${U.esc(c.numero)}</small></h4>
        ${U.tabla([{ t: 'N.º', f: (f) => f._n }, { t: 'Fecha', f: (f) => U.fecha(f.fecha) }, { t: 'Producto', f: (f) => G(f.grupo) }, { t: 'Monto', num: 1, f: (f) => U.bs(f.monto) + (f.ajustado ? ' <span class="etiqueta amarillo">corregido</span>' : '') }], c.filas.map((f, i) => ({ ...f, _n: i + 1 })), { pie: ['', '', 'Total cuenta', U.bs(c.total)] })}</div>`).join('') || '<p class="ayuda">Ninguna cuenta configurada recibe estos productos (Configuración → Cuentas).</p>'}</div>`;
  }

  /* Formulario único del depósito (nuevo y editar), como la hoja PA IMPRIMIR: una tabla prellenada donde cada
     monto se puede corregir ahí mismo, billetes, faltantes por operador y cuadre. (Magaiber, 2026-12-14) */
  async function formularioDeposito(zona, { desde, hasta, dep = null, complementario = false }) {
    const info = await S.srv.datosDepositoMetters(desde, hasta, dep ? dep.id : null);
    const ctas = S.cat.estacion.cuentas || [];
    const G = (g) => S.GRUPOS_DEPOSITO[g] || g;
    // Líquidos desde P. Financiera (L − POS) y VTA. PREC. INT.; GLP de los arqueos. Depósito por la diferencia: solo los saldos.
    const comp = complementario || !!(dep && dep.resumen && dep.resumen.complementario);
    const planComp = dep && dep.resumen && dep.resumen.planillaComp ? dep.resumen.planillaComp : info.planillaComp;
    const calc = (aj) => (comp ? C.depositoPlanilla(planComp, [], S.cat.productos, ctas, S.srv.precioDeposito, aj)
      : C.depositoPlanilla(info.planilla, info.usados, S.cat.productos, ctas, S.srv.precioDeposito, aj));
    if (comp) { info.ocupados = {}; info.viejos = []; info.borradores = []; info.sinRevisar = 0; info.diasSinArqueos = []; info.usados = Object.keys(planComp).length ? [{}] : []; }
    const guard = dep ? U.copia((dep.resumen && dep.resumen.ajustes) || {}) : {};
    // Editar un depósito guardado no cambia sus montos solo porque la planilla cambió (la plata ya está en el banco):
    // se parte de lo guardado; con ↺ se puede volver al valor actual de la planilla. Lo que falte va en un depósito por la diferencia.
    if (dep && !(dep.resumen && dep.resumen.complementario)) {
      ['venta', 'pos', 'diferencial'].forEach((k) => (guard[k] = guard[k] || {}));
      ((dep.resumen && dep.resumen.filas) || []).forEach((f) => {
        if (!f.t || f.t.glp) return;
        const k = f.dia + '|' + f.g;
        if (guard.venta[k] == null || guard.venta[k] === '') guard.venta[k] = f.t.venta;
        if (guard.pos[k] == null || guard.pos[k] === '') guard.pos[k] = f.t.posFinal;
        if ((guard.diferencial[k] == null || guard.diferencial[k] === '') && C.n(f.t.diferencial) > 0.005) guard.diferencial[k] = f.t.diferencial;
      });
    }
    const base = calc({ venta: guard.venta, diferencial: guard.diferencial, pos: guard.pos });
    const enNacional = (g) => ctas.some((c) => c.tipo !== 'diferencial' && (c.productos || []).includes(g));
    const enDiferencial = (g) => ctas.some((c) => c.tipo === 'diferencial' && (c.productos || []).includes(g));
    // Depósito nuevo, o guardado antes de tener lista de faltantes: se trae el saldo pendiente del SAES
    let faltantes = dep && Array.isArray(guard.faltantes) ? guard.faltantes
      : dep && dep.resumen && Array.isArray(dep.resumen.faltantesDep) ? dep.resumen.faltantesDep
        : info.faltantesPendientes.map((f) => ({ operador_id: f.operador_id, operador: f.operador, monto: f.monto }));
    faltantes = faltantes.map((f) => ({ operador_id: f.operador_id || null, operador: f.operador || '', monto: f.monto }));
    const ocup = Object.keys(info.ocupados);
    const inp = (tipo, f, valor) => `<div class="celda-edit"><input type="number" step="0.01" min="0" data-aj="${tipo}" data-k="${f.dia}|${f.g}" value="${C.r2(valor).toFixed(2)}"${f.ajustado[tipo] ? ' data-tocado="1"' : ''}><button type="button" class="pequeño volver" data-volver="${tipo}|${f.dia}|${f.g}" title="Volver al valor calculado">↺</button><small data-calc="${tipo}|${f.dia}|${f.g}"></small></div>`;
    const saldoHtml = !comp && info.saldos.length ? `<div class="aviso amarillo"><b>Falta depositar ${U.bs(info.saldos.reduce((t, x) => t + x.falta, 0))}</b> porque se corrigió Arq. General D. después de depositar: ${info.saldos.map((x) => `${U.fecha(x.fecha)} ${U.esc(G(x.grupo))}${x.cuenta === 'diferencial' ? ' (precio internacional)' : ''} ${U.bs(x.falta)} (depositado ${U.bs(x.depositado)}, planilla ${U.bs(x.planilla)})`).join(' · ')}.
        <div class="acciones"><a class="btn primario" href="#/deposito/nuevo?desde=${desde}&hasta=${hasta}&comp=1">Hacer depósito por la diferencia</a></div></div>` : '';
    zona.innerHTML = `
      ${comp ? '<div class="aviso azul"><b>Depósito por la diferencia.</b> Solo lo que falta depositar de días que ya tienen depósito, después de corregir Arq. General D. Si se depositó de más, se ajusta en OTROS INGRESOS de Arq. General D.</div>' : ''}
      ${saldoHtml}
      ${ocup.length ? `<div class="aviso rojo"><b>Estos días ya están en otro depósito:</b> ${ocup.map((d) => `${U.fecha(d)} (${U.esc(info.ocupados[d])})`).join(', ')}. Elija otro rango o anule ese depósito.</div>` : ''}
      ${info.viejos.length ? `<div class="aviso amarillo">Hay arqueos de estos días en depósitos hechos con el sistema anterior: ${info.viejos.map((v) => `<b>${U.esc(v.codigo)}</b> (${v.dias.map(U.fecha).join(', ')})`).join(' · ')}. Si guarda este depósito, esos días se depositarían dos veces.</div>` : ''}
      ${info.borradores.length ? `<div class="aviso amarillo"><b>${info.borradores.length} arqueo(s) siguen en borrador</b> y no se cuentan: ${info.borradores.map((a) => `<a href="#/arqueo/${a.id}">${U.fecha(a.fecha)} ${U.esc(a.turno)} ${U.esc(NP(a.producto_id))} (${U.esc(a.operador_nombre)})</a>`).join(', ')}.</div>` : ''}
      ${info.sinRevisar ? `<div class="aviso azul">${info.sinRevisar} arqueo(s) aún no están revisados; igual se cuentan.</div>` : ''}
      ${info.diasSinArqueos.length && info.usados.length ? `<div class="aviso azul">Días sin arqueos en el rango: ${info.diasSinArqueos.map(U.fecha).join(', ')}.</div>` : ''}
      ${info.usados.length ? `
      <section class="tarjeta"><div id="cuadre"></div></section>
      <section class="tarjeta">
        <h2>Venta por día y producto</h2>
        <p class="ayuda">Gasolina, diésel y GNV vienen de la planilla: despachado = P. Financiera columna L, POS = MONTO ATC de Arq. General D. y diferencial = VTA. PREC. INT. (monto a depositar). El GLP sale de sus arqueos. Si hace falta, escriba el monto correcto ahí mismo: queda en amarillo y con ↺ vuelve al calculado. A depositar = despachado − POS (el POS del GLP pasa a gasolina y luego a diésel).</p>
        <div class="tabla-scroll"><table class="tabla tabla-deposito"><thead><tr><th>Fecha</th><th>Producto</th><th class="num">Vendido</th><th class="num">Despachado (Bs)</th><th class="num">POS</th><th class="num">A depositar</th><th class="num">Diferencial</th></tr></thead><tbody>
        ${base.filas.map((f) => `<tr><td>${U.fecha(f.dia)}</td><td>${G(f.g)}</td>
          <td class="num">${f.t.glp ? U.entero(f.t.garrafas) + ' garrafas' : U.num(f.t.neto, 3) + ' L'}</td>
          <td class="num">${enNacional(f.g) ? inp('venta', f, f.t.venta) : '—'}</td>
          <td class="num">${enNacional(f.g) ? inp('pos', f, f.t.posFinal) : '—'}</td>
          <td class="num"><b data-adep="${f.dia}|${f.g}">${enNacional(f.g) ? U.bs(f.t.aDepositar) : '—'}</b></td>
          <td class="num">${enDiferencial(f.g) && (f.t.diferencial > 0.005 || f.ajustado.diferencial) ? inp('diferencial', f, f.ajustado.diferencial ? guard.diferencial[f.dia + '|' + f.g] : f.t.diferencial) : '—'}</td></tr>`).join('')}
        </tbody><tfoot><tr><td colspan="3">Total</td><td class="num" id="t-venta"></td><td class="num" id="t-pos"></td><td class="num" id="t-adep"></td><td class="num" id="t-dif"></td></tr></tfoot></table></div>
      </section>
      <div class="dos-col">
        <section class="tarjeta"><h2>Billetes que lleva al banco</h2>
          <div class="grilla-cortes">${base.denominaciones.map((d) => `<label class="corte-item"><span>Bs ${d.denom % 1 ? d.denom.toFixed(2) : d.denom}</span><input type="number" min="0" step="1" data-corte="${d.denom}" placeholder="0" value="${guard.cortes && guard.cortes[d.denom] != null && guard.cortes[d.denom] !== '' ? U.esc(guard.cortes[d.denom]) : ''}"></label>`).join('')}</div>
        </section>
        <section class="tarjeta"><h2>Faltantes de operadores</h2>
          <p class="ayuda">Saldo pendiente de cada operador según el SAES. Corrija el monto, quite a quien no corresponda o agregue a alguien. Solo sirve para el cuadre y la hoja del banco: no cambia los faltantes de los operadores.</p>
          <div id="falt"></div>
          <div class="acciones"><button type="button" id="falt-agregar">＋ Agregar persona</button></div>
        </section>
      </div>
      <section class="tarjeta" id="cuentas-dep"></section>
      <section class="tarjeta">
        <label class="campo"><span>Observación (opcional)</span><input id="obs" value="${dep ? U.esc(dep.observacion || '') : ''}"></label>
        <div class="acciones"><button class="primario" id="guardar" ${ocup.length ? 'disabled' : ''}>${dep ? 'Guardar cambios' : 'Crear depósito'}</button>${dep ? `<a class="btn" href="#/deposito/${dep.id}">Cancelar</a>` : ''}</div></section>` : '<div class="vacio">No hay arqueos enviados en ese período.</div>'}`;
    if (!info.usados.length) return;

    const pintarFaltantes = () => {
      U.$('#falt', zona).innerHTML = faltantes.length ? `<table class="tabla tabla-falt"><tbody>${faltantes.map((f, i) => `<tr>
        <td>${f.operador_id ? U.esc(f.operador) : `<input data-fal-nombre="${i}" placeholder="Nombre" value="${U.esc(f.operador)}">`}</td>
        <td class="num"><input type="number" step="0.01" min="0" data-fal-monto="${i}" value="${f.monto === '' || f.monto == null ? '' : C.r2(C.n(f.monto)).toFixed(2)}"></td>
        <td><button type="button" class="pequeño" data-fal-quitar="${i}" title="Quitar">✕</button></td></tr>`).join('')}</tbody></table>` : '<p class="ayuda">Sin faltantes en la lista.</p>';
    };
    const leerFaltantes = () => {
      U.$$('[data-fal-nombre]', zona).forEach((el) => (faltantes[+el.dataset.falNombre].operador = el.value));
      U.$$('[data-fal-monto]', zona).forEach((el) => (faltantes[+el.dataset.falMonto].monto = el.value));
    };
    const leerAjustes = () => {
      leerFaltantes();
      const aj = { venta: {}, pos: {}, diferencial: {}, cortes: {}, faltantes: faltantes.map((f) => ({ ...f })) };
      U.$$('[data-corte]', zona).forEach((el) => { if (el.value !== '') aj.cortes[el.dataset.corte] = el.value; });
      // Solo cuenta como corrección lo que el usuario tocó y es distinto del calculado.
      // El POS calculado depende del despachado (tope del POS del GLP): primero despachado y diferencial.
      ['venta', 'diferencial'].forEach((tipo) => U.$$(`[data-aj="${tipo}"][data-tocado]`, zona).forEach((el) => { if (el.value !== '') aj[tipo][el.dataset.k] = el.value; }));
      const previo = calc({ venta: aj.venta, diferencial: aj.diferencial });
      U.$$('[data-aj="pos"][data-tocado]', zona).forEach((el) => { if (el.value !== '') aj.pos[el.dataset.k] = el.value; });
      // quita las "correcciones" iguales al valor calculado
      const igual = (a, b) => Math.abs(C.n(a) - C.n(b)) < 0.005;
      previo.filas.forEach((f) => {
        const k = f.dia + '|' + f.g;
        if (k in aj.venta && igual(aj.venta[k], f.t.nacional)) delete aj.venta[k];
        if (k in aj.diferencial && igual(aj.diferencial[k], f.t.diferencial)) delete aj.diferencial[k];
        if (k in aj.pos && igual(aj.pos[k], f.t.posCalculado)) delete aj.pos[k];
      });
      return aj;
    };
    let res = base;
    const pintar = () => {
      res = calc(leerAjustes());
      U.$('#cuadre', zona).innerHTML = htmlCuadre(res) + (res.hayAjustes ? '<p class="ayuda"><span class="etiqueta amarillo">corregido a mano</span> Hay montos corregidos; al guardar se pedirá el motivo.</p>' : '');
      res.filas.forEach((f) => {
        const k = f.dia + '|' + f.g;
        const calcDe = { venta: f.t.nacional, pos: f.t.posCalculado, diferencial: f.t.diferencial };
        ['venta', 'pos', 'diferencial'].forEach((tipo) => {
          const el = zona.querySelector(`[data-aj="${tipo}"][data-k="${k}"]`);
          if (!el) return;
          if (!el.dataset.tocado && document.activeElement !== el) el.value = C.r2(calcDe[tipo]).toFixed(2);
          const ajustado = f.ajustado[tipo];
          el.closest('.celda-edit').classList.toggle('ajustado', ajustado);
          const sm = zona.querySelector(`[data-calc="${tipo}|${k}"]`);
          if (sm) sm.textContent = ajustado ? 'calculado ' + U.num(calcDe[tipo]) : '';
        });
        const ad = zona.querySelector(`[data-adep="${k}"]`); if (ad && ad.textContent !== '—') ad.textContent = U.bs(f.t.aDepositar);
      });
      const difTot = res.cuentas.filter((c) => c.tipo === 'diferencial').reduce((s, c) => s + c.total, 0);
      U.$('#t-venta', zona).textContent = U.bs(res.totales.venta); U.$('#t-pos', zona).textContent = U.bs(res.totales.posFinal);
      U.$('#t-adep', zona).textContent = U.bs(res.totales.aDepositar); U.$('#t-dif', zona).textContent = U.bs(difTot);
      U.$('#cuentas-dep', zona).innerHTML = htmlCuentasDep(res);
    };
    zona.addEventListener('input', (e) => {
      if (e.target.dataset.aj) { if (e.target.value === '') delete e.target.dataset.tocado; else e.target.dataset.tocado = '1'; }
      if (e.target.dataset.aj || e.target.dataset.corte != null || e.target.dataset.falMonto != null || e.target.dataset.falNombre != null) pintar();
    });
    zona.addEventListener('change', (e) => { if (e.target.dataset.aj && e.target.value === '') pintar(); });
    zona.addEventListener('click', (e) => {
      const v = e.target.closest('[data-volver]');
      if (v) { const [tipo, dia, g] = v.dataset.volver.split('|'); const el = zona.querySelector(`[data-aj="${tipo}"][data-k="${dia}|${g}"]`); if (el) { delete el.dataset.tocado; el.value = ''; } pintar(); return; }
      const q = e.target.closest('[data-fal-quitar]');
      if (q) { leerFaltantes(); faltantes.splice(+q.dataset.falQuitar, 1); pintarFaltantes(); pintar(); }
    });
    U.$('#falt-agregar', zona).onclick = () => { leerFaltantes(); faltantes.push({ operador_id: null, operador: '', monto: '' }); pintarFaltantes(); const ins = U.$$('[data-fal-nombre]', zona); if (ins.length) ins[ins.length - 1].focus(); };
    pintarFaltantes();
    pintar();
    const b = U.$('#guardar', zona);
    b.onclick = async () => {
      const aj = leerAjustes(); if (comp) aj.complementario = true; res = calc(aj);
      if (aj.faltantes.some((f) => !f.operador_id && C.n(f.monto) > 0.005 && !String(f.operador || '').trim())) { U.toast('Escriba el nombre de la persona del faltante agregado.', 'error'); return; }
      let motivo = '';
      if (dep || res.hayAjustes) {
        motivo = await U.pedirTexto(dep ? 'Motivo de los cambios' : 'Motivo de las correcciones', dep ? 'Explique qué corrige en este depósito (queda en la auditoría)' : 'Explique por qué corrige los montos calculados (queda en la auditoría)', { ayuda: 'Ej: POS mal anotado por el operador; monto según P. Financiera.' });
        if (!motivo) return;
      }
      if (!dep && !(await U.confirmar('Crear depósito', `${comp ? 'Depósito por la diferencia, d' : 'D'}el ${U.fecha(desde)} al ${U.fecha(hasta)}${comp ? '' : `, con ${info.usados.length} arqueos`}. Total a depositar ${U.bs(res.totalDepositar)}.${res.hayAjustes ? '<br><b>Con montos corregidos a mano.</b>' : ''}`, 'Crear depósito'))) return;
      b.disabled = true;
      try {
        const d = await S.srv.guardarDepositoMetters({ dep, desde, hasta, observacion: U.$('#obs', zona).value.trim(), ajustes: aj, motivo });
        U.toast(dep ? 'Depósito ' + d.codigo + ' actualizado.' : 'Depósito ' + d.codigo + ' creado.'); S.ir('deposito/' + d.id);
      } catch (e) { U.toast(e.message, 'error'); b.disabled = false; }
    };
  }

  V.depositoNuevo = async (cont) => {
    const q = S.query();
    const desde = q.desde || U.sumarDias(U.hoy(), -1), hasta = q.hasta || desde;
    cont.innerHTML = `<div class="titulo-pag"><h1>Nuevo depósito</h1></div>
      <form class="filtros tarjeta" id="f-rango">
        <label class="campo"><span>Desde</span><input type="date" name="desde" value="${desde}"></label>
        <label class="campo"><span>Hasta</span><input type="date" name="hasta" value="${hasta}"></label>
        <button class="primario">Calcular</button>
        <p class="ayuda">Gasolina, diésel y GNV salen de P. Financiera (columna L) menos el POS, y el diferencial de VTA. PREC. INT.; el GLP de las garrafas vendidas. Todo se puede corregir a mano.</p>
      </form><div id="res"></div>`;
    U.$('#f-rango', cont).onsubmit = (e) => { e.preventDefault(); const d = U.leerFormulario(e.target); if (d.desde > d.hasta) { U.toast('La fecha inicial es posterior a la final.', 'error'); return; } S.ir(`deposito/nuevo?desde=${d.desde}&hasta=${d.hasta}`); };
    if (!q.desde) return;
    await formularioDeposito(U.$('#res', cont), { desde, hasta, complementario: q.comp === '1' });
  };

  V.depositoEditar = async (cont, id) => {
    const d = await S.db.obtener('depositos', id);
    if (!d) throw new Error('Depósito no encontrado.');
    if (d.estado !== 'vigente' || !d.resumen || d.resumen.modo !== 'metters') {
      cont.innerHTML = `<div class="aviso amarillo">Este depósito no se puede editar (está anulado o se hizo con el sistema anterior).</div><a class="btn" href="#/deposito/${d.id}">Volver</a>`;
      return;
    }
    cont.innerHTML = `<div class="titulo-pag"><h1>Editar depósito ${U.esc(d.codigo)}</h1></div>
      <p class="ayuda">Del ${U.fecha(d.desde)} al ${U.fecha(d.hasta)}. Los montos se vuelven a calcular con los arqueos de hoy y encima se aplican sus correcciones guardadas.</p><div id="res"></div>`;
    await formularioDeposito(U.$('#res', cont), { desde: d.desde, hasta: d.hasta, dep: d });
  };

  // ----- Hoja para el banco: mismo formato que la del Supervisor V9 (solo lo que necesita el banco) -----
  S.HOJA_BANCO = {
    origen: 'Venta de combustible gasolina, diésel y GLP a la población de Pto. Suárez y Quijarro',
    destino: 'Envío de remesa oficina YPFB, Distrito Comercial Oriente',
  };
  function imprimirHojaBanco(d) {
    const res = d.resumen || {};
    const est = S.cat.estacion || {};
    const estacion = (res.estacion || est.nombre || 'EESS').toUpperCase();
    const fecha = U.fecha(String(d.created_at || U.hoy()).slice(0, 10));
    const bs = (v) => U.bs(v);
    const denomTxt = (v) => (v % 1 !== 0 ? Number(v).toFixed(2).replace('.', ',') : String(v));
    const cortes = (res.denominaciones || []).filter((x) => x.cantidad || x.importe)
      .map((x) => `<tr><td>Bs ${denomTxt(x.denom)}</td><td class="c">×</td><td class="n">${x.cantidad}</td><td class="c">=</td><td class="n">${bs(x.importe)}</td></tr>`).join('');
    // faltantes por operador (los registrados en el depósito)
    const porOp = {};
    const filasF = res.faltantesDep ? res.faltantesDep.map((f) => ({ operador: f.operador, monto: C.n(f.monto) }))
      : res.faltantesRegistro ? res.faltantesRegistro.filter((f) => !f.quitado && C.n(f.monto) > 0).map((f) => ({ operador: f.operador, monto: C.n(f.monto) }))
      : (res.faltantes || []).map((f) => ({ operador: f.operador, monto: C.n(f.monto) }));
    filasF.forEach((f) => { porOp[f.operador] = C.r2((porOp[f.operador] || 0) + f.monto); });
    const falt = Object.entries(porOp);
    // movimientos por cuenta: primero por producto y luego por día, como en el V9
    const cuentas = (res.cuentas || []).map((c) => {
      const cfg = (est.cuentas || []).find((x) => x.clave === c.clave) || {};
      const orden = cfg.productos || [...new Set(c.filas.map((f) => f.grupo))];
      const filas = [...c.filas].sort((a, b) => (orden.indexOf(a.grupo) - orden.indexOf(b.grupo)) || String(a.fecha).localeCompare(String(b.fecha)));
      return { ...c, movimientos: filas.map((f) => C.n(f.monto)).filter((v) => Math.abs(v) >= 0.005) };
    }).filter((c) => c.movimientos.length);
    // Como la hoja PA IMPRIMIR: DIFERENCIA = billetes − total; los faltantes por operador la explican
    const dif = res.cuadre ? C.r2(res.cuadre.billetes - res.cuadre.total) : C.n(res.diferenciaDeposito);
    const sinCubrir = res.cuadre && res.faltantesDep && res.faltantesDep.length ? C.n(res.cuadre.diferencia) : null;
    const colorDif = Math.abs(dif) < 0.005 ? '#2e7d46' : dif < 0 ? '#c62828' : '#7b3fb8';
    const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Hoja para el banco ${U.esc(d.codigo || '')}</title>
    <style>
      @page{size:A4 portrait;margin:8mm} *{box-sizing:border-box}
      html,body{margin:0;padding:0;background:#fff;color:#111;font-family:Arial,sans-serif}
      body{padding:8mm;font-size:10px;line-height:1.12}
      .hoja{width:100%;max-width:100mm;margin:0 auto}
      .cab{text-align:center;border-bottom:1.5px solid #222;padding-bottom:2mm;margin-bottom:2mm}
      h1{font-size:14px;margin:0} .meta{font-size:9px;color:#333;margin-top:1mm}
      h2{font-size:11px;margin:0 0 1.5mm;text-transform:uppercase;border-bottom:1px solid #777;padding-bottom:.8mm}
      h3{font-size:9.5px;margin:1.5mm 0 .8mm}
      .sec,.cta{break-inside:avoid;page-break-inside:avoid}
      table{width:100%;border-collapse:collapse;margin:0 0 1mm}
      td{padding:.65mm 1mm;border-bottom:.4px solid #ddd;font-size:8.5px}
      .n{text-align:right;white-space:nowrap} .c{text-align:center;width:12px}
      .tot,.dif{border:1px solid #777;padding:1.5mm;font-size:10px;font-weight:700;margin-top:1mm}
      .dif{color:${colorDif}}
      .cta{margin:4mm 0;border-top:1px solid #777;padding-top:2mm;text-align:center}
      .cta .est{font-size:9px} .cta h3{font-size:10px;margin:1mm 0} .cta .num{font-weight:700;font-size:11px;margin-bottom:1mm}
      .cta table{width:58%;margin:0 auto} .cta td:first-child{width:30%;text-align:center}
      .pie{margin-top:2.5mm;padding-top:1.5mm;border-top:1px solid #888;font-size:7.5px;line-height:1.2}
      .btn{margin-bottom:3mm;padding:7px 14px;font-size:12px}
      @media print{body{padding:0}.btn{display:none}}
    </style></head><body>
      <button class="btn" onclick="window.print()">🖨️ Imprimir</button>
      <div class="hoja">
        <div class="cab"><h1>${U.esc(estacion)}</h1><div class="meta">${fecha}</div></div>
        <div class="sec"><h2>Corte de billetes</h2><table>${cortes || '<tr><td>Sin cortes registrados</td></tr>'}</table>
          <div class="tot">TOTAL EFECTIVO: ${bs(res.totalDenominaciones)}</div>${res.modo === 'metters' && !(res.totalDenominaciones > 0) ? '' : `<div class="dif">DIFERENCIA: ${bs(dif)}</div>`}</div>
        ${falt.length ? `<div class="sec"><h3>Faltantes por operador</h3><table>${falt.map(([o, m]) => `<tr><td>${U.esc(o)}</td><td class="n">${bs(m)}</td></tr>`).join('')}</table>${sinCubrir != null && Math.abs(sinCubrir) >= 0.005 && res.totalDenominaciones > 0 ? `<div class="dif">${sinCubrir < 0 ? 'SIN CUBRIR' : 'SOBRA'}: ${bs(sinCubrir)}</div>` : ''}</div>` : ''}
        <div class="sec"><h2>Depósitos a cuenta</h2>
          ${cuentas.map((c) => `<div class="cta"><div class="est">${U.esc(estacion)}</div><h3>${U.esc(c.nombre)}</h3><div class="num">${U.esc(c.numero)}</div>
            <table>${c.movimientos.map((v, i) => `<tr><td class="c">${i + 1}</td><td class="n">${bs(v)}</td></tr>`).join('')}</table></div>`).join('') || '<div>Sin depósitos calculados.</div>'}
          <div class="tot">TOTAL A DEPOSITAR: ${bs(res.totalDepositar)}</div></div>
        <div class="pie"><b>ORIGEN:</b> ${U.esc(S.HOJA_BANCO.origen)} · <b>DESTINO:</b> ${U.esc(S.HOJA_BANCO.destino)}${est.telefono ? ` · <b>Nro. Cell:</b> ${U.esc(est.telefono)}` : ''}</div>
      </div></body></html>`;
    const w = window.open('', '_blank');
    if (!w) { U.toast('El navegador bloqueó la ventana. Permite ventanas emergentes para este sitio e inténtalo de nuevo.', 'error'); return; }
    w.document.write(html); w.document.close();
  }
  S.imprimirHojaBanco = imprimirHojaBanco;

  V.deposito = async (cont, id) => {
    const d = await S.db.obtener('depositos', id);
    if (!d) throw new Error('Depósito no encontrado.');
    const res = d.resumen;
    cont.innerHTML = `
      <div class="titulo-pag"><h1>Depósito ${U.esc(d.codigo)}</h1>${U.estado(d.estado)}</div>
      <section class="tarjeta hoja">
        <div class="solo-imprimir encabezado-impresion"><img src="img/logo.jpg" alt=""><div><b>${U.esc(res.estacion || S.cat.estacion.nombre)}</b><br>Hoja de depósito ${U.esc(d.codigo)}</div></div>
        <dl class="datos col2"><dt>Período</dt><dd>${U.fecha(d.desde)} al ${U.fecha(d.hasta)}</dd><dt>Creado</dt><dd>${U.fechaHora(d.created_at)} · ${U.esc(d.creado_por_nombre || '')}</dd>${d.observacion ? `<dt>Observación</dt><dd>${U.esc(d.observacion)}</dd>` : ''}</dl>
        ${res.modo === 'metters' ? htmlMetters(res) : htmlConsolidado(res)}
        <div class="firmas solo-imprimir"><div>Elaborado por<br>${U.esc(d.creado_por_nombre || '')}</div><div>Recibido por</div></div>
      </section>
      <div class="acciones no-imprimir"><button class="primario" id="hoja-banco">🏦 Imprimir hoja para el banco</button><button onclick="window.print()">Imprimir detalle completo</button><button id="exp">Exportar a Excel</button>${d.estado === 'vigente' && res.modo === 'metters' ? `<a class="btn" href="#/deposito/${d.id}/editar">✏️ Editar</a>` : ''}${d.estado === 'vigente' ? '<button class="peligro" id="anular">Anular depósito</button>' : ''}</div>`;
    U.$('#hoja-banco', cont).onclick = () => imprimirHojaBanco(d);
    U.$('#exp', cont).onclick = () => {
      if (res.modo === 'metters') {
        const G = (g) => S.GRUPOS_DEPOSITO[g] || g;
        U.exportarExcel(`SAES_${d.codigo}.xlsx`, [
          { nombre: 'Resumen', filas: [['Depósito', d.codigo], ['Estación', res.estacion || ''], ['Desde', d.desde], ['Hasta', d.hasta], ['Cálculo', 'Por metters'], [], ['Venta a precio nacional', res.totales.nacional], ['Diferencial (precio internacional)', res.totales.diferencial], ['POS', res.totales.pos], ['Total a depositar', res.totalDepositar], ['Billetes para el banco', res.totalDenominaciones], ['Ajustes manuales', res.hayAjustes ? (res.motivoAjustes || 'Sí') : 'No']] },
          res.filas
            ? { nombre: 'Por día', filas: [['Fecha', 'Producto', 'Arqueos', 'Litros por metters', 'Vendido (L o garrafas)', 'Precio', 'Despachado calculado', 'Despachado', 'POS', 'A depositar', 'Diferencial', 'Corregido a mano'], ...res.filas.map((f) => { const aD = (res.ajustes && res.ajustes.diferencial) || {}; const k = f.dia + '|' + f.g; return [f.dia, G(f.g), f.t.arqueos, f.t.glp ? '' : f.t.litros, f.t.glp ? f.t.garrafas : f.t.neto, f.t.precioNac, f.t.nacional, f.t.venta, f.t.posFinal, f.t.aDepositar, f.ajustado.diferencial ? C.n(aD[k]) : f.t.diferencial, f.ajustado.venta || f.ajustado.pos || f.ajustado.diferencial ? 'Sí' : '']; })] }
            : { nombre: 'Por día', filas: [['Fecha', 'Producto', 'Arqueos', 'Litros por metters', 'Vendido (L o garrafas)', 'Precio', 'Precio nacional', 'Diferencial', 'POS'], ...res.dias.flatMap((dia) => Object.entries(res.porDia[dia]).map(([g, t]) => [dia, G(g), t.arqueos, t.glp ? '' : t.litros, t.glp ? t.garrafas : t.neto, t.precioNac, t.nacional, t.diferencial, t.pos]))] },
          { nombre: 'Hoja banco', filas: [['Cuenta', 'Número', 'N.º', 'Fecha', 'Producto', 'Monto'], ...res.cuentas.flatMap((c) => [...c.filas.map((f, i) => [c.nombre, c.numero, i + 1, f.fecha, G(f.grupo), f.monto]), [c.nombre, c.numero, '', '', 'Total cuenta', c.total], []])] },
          { nombre: 'Cortes', filas: [['Corte', 'Cantidad', 'Importe'], ...res.denominaciones.map((x) => [x.denom, x.cantidad, x.importe]), ['Total', '', res.totalDenominaciones]] },
          ...(res.faltantesDep ? [{ nombre: 'Faltantes', filas: [['Persona', 'Monto', 'Agregado a mano'], ...res.faltantesDep.map((f) => [f.operador, f.monto, f.manual ? 'Sí' : 'No']), ['Total', res.totalFaltantesDep], [], ['Total a depositar', res.cuadre.total], ['Billetes contados', res.cuadre.billetes], ['Faltantes', res.cuadre.faltantes], ['Diferencia (billetes + faltantes − total)', res.cuadre.diferencia]] }] : []),
        ]);
        return;
      }
      const hojas = [
        { nombre: 'Resumen', filas: [['Depósito', d.codigo], ['Estación', res.estacion || ''], ['Desde', d.desde], ['Hasta', d.hasta], [], ['Total ventas (esperado)', res.totales.esperado], ['POS', res.totales.pos], ['Total a depositar', res.totalDepositar], ['Efectivo según arqueos', res.totales.efectivo], ['Efectivo para el banco', res.totalDenominaciones], ['Ajustes manuales', res.hayAjustes ? (res.motivoAjustes || 'Sí') : 'No'], ['Diferencia (faltantes/sobrantes)', res.diferenciaDeposito], ['Total faltantes', res.totalFaltantes]] },
        { nombre: 'Por producto', filas: [['Producto', 'Arqueos', 'Volumen', 'Venta nacional', 'Diferencial', 'Esperado', 'POS', 'Efectivo', 'Diferencia'], ...Object.entries(res.porGrupo).map(([g, t]) => [S.GRUPOS_DEPOSITO[g] || g, t.arqueos, t.volumen, t.ventaNacional, t.diferencial, t.esperado, t.pos, t.efectivo, t.diferencia])] },
        { nombre: 'Hoja banco', filas: [['Cuenta', 'Número', 'N.º', 'Fecha', 'Producto', 'Monto'], ...res.cuentas.flatMap((c) => [...c.filas.map((f, i) => [c.nombre, c.numero, i + 1, f.fecha, S.GRUPOS_DEPOSITO[f.grupo] || f.grupo, f.monto]), [c.nombre, c.numero, '', '', 'Total cuenta', c.total], []])] },
        { nombre: 'Cortes', filas: [['Corte', 'Cantidad', 'Importe'], ...res.denominaciones.map((x) => [x.denom, x.cantidad, x.importe]), ['Total', '', res.totalDenominaciones]] },
        { nombre: 'Faltantes', filas: res.faltantesRegistro
          ? [['Operador', 'Origen', 'Fecha', 'Detalle', 'Monto calculado', 'Monto registrado', 'Incluido'], ...res.faltantesRegistro.map((f) => [f.operador, f.origen === 'arqueo' ? 'Arqueo' : 'A mano', f.fecha || '', f.origen === 'arqueo' ? f.detalle : f.nota || '', f.origen === 'arqueo' ? C.n(f.calculado) : '', C.n(f.monto), f.quitado ? 'No' : 'Sí']), [], ['Diferencia del depósito', '', '', '', '', res.diferenciaDeposito], ['Total faltantes', '', '', '', '', res.totalFaltantesRegistro], ['Restante', '', '', '', '', res.restanteFaltantes]]
          : [['Operador', 'Fecha', 'Turno', 'Producto', 'Monto'], ...res.faltantes.flatMap((f) => f.detalle.map((x) => [f.operador, x.fecha, x.turno, x.producto, x.monto]))] },
      ];
      U.exportarExcel(`SAES_${d.codigo}.xlsx`, hojas);
    };
    const an = U.$('#anular', cont);
    if (an) an.onclick = async () => {
      const m = await U.pedirTexto('Anular depósito', 'Motivo de la anulación', { ayuda: res.modo === 'metters' ? 'Esos días quedan libres para hacer otro depósito.' : 'Los arqueos vuelven a estar disponibles para otro depósito. Los faltantes agregados a mano en este depósito se mantienen en el Historial de faltantes.' });
      if (!m) return;
      try { await S.srv.anularDeposito(d, m); U.toast('Depósito anulado.'); S.mostrar(); } catch (e) { U.toast(e.message, 'error'); }
    };
  };

  // =============== Reportes ===============
  V.reportes = async (cont) => {
    const q = S.query();
    const desde = q.desde || U.sumarDias(U.hoy(), -30), hasta = q.hasta || U.hoy();
    const arqs = (await S.db.listar('arqueos', { desde: { fecha: desde }, hasta: { fecha: hasta }, orden: [['fecha', 'asc'], ['turno_orden', 'asc']] })).filter((a) => a.estado !== 'borrador');
    const revisados = arqs.filter((a) => ['aprobado', 'faltante_pendiente', 'incluido_deposito'].includes(a.estado));
    const prom = (lista) => { const v = lista.filter((x) => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
    const tReg = prom(arqs.map((a) => U.minutos(a.inicio_registro, a.enviado_en)));
    const tRev = prom(revisados.map((a) => U.minutos(a.revision_inicio, a.revisado_en)));
    const cl = (a) => C.clasificar(a.diferencia);
    const cuadrados = arqs.filter((a) => ['cuadrado', 'tolerancia'].includes(cl(a))).length;
    const menores = arqs.filter((a) => cl(a) === 'tolerancia');
    const falt = arqs.filter((a) => cl(a) === 'faltante'), sobr = arqs.filter((a) => cl(a) === 'sobrante');
    const sum = (l, k) => C.r2(l.reduce((s, a) => s + C.n(a[k]), 0));
    const res = C.consolidar(arqs, S.cat.productos, S.cat.estacion.cuentas);
    const porOp = {};
    arqs.forEach((a) => { const o = (porOp[a.operador_nombre] = porOp[a.operador_nombre] || { arqueos: 0, cuadrados: 0, esperado: 0, faltantes: 0, nFalt: 0, sobrantes: 0, tiempos: [] }); o.arqueos++; if (['cuadrado', 'tolerancia'].includes(cl(a))) o.cuadrados++; o.esperado += C.n(a.esperado); if (cl(a) === 'faltante') { o.faltantes -= C.n(a.diferencia); o.nFalt++; } if (a.diferencia > 0.005) o.sobrantes += C.n(a.diferencia); o.tiempos.push(U.minutos(a.inicio_registro, a.enviado_en)); });
    const porEstado = {}; arqs.forEach((a) => (porEstado[a.estado] = (porEstado[a.estado] || 0) + 1));
    const max = Math.max(1, ...res.dias.map((d) => Object.values(res.porDia[d]).reduce((s, t) => s + t.esperado, 0)));
    cont.innerHTML = `
      <div class="titulo-pag"><h1>Reportes</h1></div>
      <form class="filtros tarjeta" id="f-rango"><label class="campo"><span>Desde</span><input type="date" name="desde" value="${desde}"></label><label class="campo"><span>Hasta</span><input type="date" name="hasta" value="${hasta}"></label><button class="primario">Ver</button><button type="button" id="exp">Exportar a Excel</button></form>
      <div class="kpis">
        <div class="kpi azul"><span>Arqueos enviados</span><b>${arqs.length}</b><small>${revisados.length} revisados</small></div>
        <div class="kpi verde"><span>Arqueos cuadrados</span><b>${arqs.length ? Math.round((cuadrados / arqs.length) * 100) : 0}%</b><small>${cuadrados} de ${arqs.length}${menores.length ? ` · ${menores.length} con diferencia menor (neto ${U.bs(sum(menores, 'diferencia'))})` : ''}</small></div>
        <div class="kpi rojo"><span>Faltantes</span><b>${U.bs(-sum(falt, 'diferencia'))}</b><small>${falt.length} arqueos</small></div>
        <div class="kpi gris"><span>Sobrantes</span><b>${U.bs(sum(sobr, 'diferencia'))}</b><small>${sobr.length} arqueos</small></div>
        <div class="kpi azul"><span>Tiempo medio de registro</span><b>${U.durTxt(tReg)}</b><small>desde abrir el formulario hasta enviar</small></div>
        <div class="kpi amarillo"><span>Tiempo medio de revisión</span><b>${U.durTxt(tRev)}</b><small>desde iniciar hasta aprobar</small></div>
      </div>
      <section class="tarjeta"><h2>Ventas por día</h2><div class="barras">${res.dias.map((d) => { const t = Object.values(res.porDia[d]).reduce((s, x) => s + x.esperado, 0); return `<div class="barra-fila"><span>${U.fecha(d).slice(0, 5)}</span><div class="barra-graf"><i style="width:${(t / max) * 100}%"></i></div><b>${U.bs(t)}</b></div>`; }).join('') || '<div class="vacio">Sin datos.</div>'}</div></section>
      <section class="tarjeta"><h2>Ventas por producto</h2>${U.tabla([{ t: 'Producto', f: (x) => S.GRUPOS_DEPOSITO[x[0]] || x[0] }, { t: 'Arqueos', num: 1, f: (x) => x[1].arqueos }, { t: 'Volumen', num: 1, f: (x) => U.num(x[1].volumen, x[0] === 'glp' ? 0 : 3) }, { t: 'Venta nacional', num: 1, f: (x) => U.bs(x[1].ventaNacional) }, { t: 'Diferencial', num: 1, f: (x) => U.bs(x[1].diferencial) }, { t: 'Total', num: 1, f: (x) => U.bs(x[1].esperado) }, { t: 'POS', num: 1, f: (x) => U.bs(x[1].pos) }], Object.entries(res.porGrupo), { pie: ['Total', arqs.length, '', U.bs(res.totales.ventaNacional), U.bs(res.totales.diferencial), U.bs(res.totales.esperado), U.bs(res.totales.pos)] })}</section>
      <section class="tarjeta"><h2>Por operador</h2>${U.tabla([{ t: 'Operador', k: 'op' }, { t: 'Arqueos', num: 1, k: 'arqueos' }, { t: 'Cuadrados', num: 1, f: (o) => `${o.cuadrados} (${Math.round((o.cuadrados / o.arqueos) * 100)}%)` }, { t: 'Ventas', num: 1, f: (o) => U.bs(o.esperado) }, { t: 'Faltantes', num: 1, f: (o) => `${U.bs(o.faltantes)} (${o.nFalt})` }, { t: 'Sobrantes', num: 1, f: (o) => U.bs(o.sobrantes) }, { t: 'Tiempo medio', num: 1, f: (o) => U.durTxt(prom(o.tiempos)) }], Object.entries(porOp).map(([op, o]) => ({ op, ...o })), { vacio: 'Sin datos.' })}</section>
      <section class="tarjeta"><h2>Arqueos por estado</h2>${U.tabla([{ t: 'Estado', f: (x) => U.estado(x[0]) }, { t: 'Cantidad', num: 1, f: (x) => x[1] }], Object.entries(porEstado))}</section>`;
    U.$('#f-rango', cont).onsubmit = (e) => { e.preventDefault(); const d = U.leerFormulario(e.target); S.ir(`reportes?desde=${d.desde}&hasta=${d.hasta}`); };
    U.$('#exp', cont).onclick = () => U.exportarExcel(`SAES_reporte_${desde}_${hasta}.xlsx`, [
      { nombre: 'Indicadores', filas: [['Indicador', 'Valor'], ['Desde', desde], ['Hasta', hasta], ['Arqueos enviados', arqs.length], ['Arqueos revisados', revisados.length], ['Arqueos cuadrados (incluye diferencias menores)', cuadrados], ['Arqueos con diferencia menor', menores.length], ['Neto de diferencias menores', sum(menores, 'diferencia')], ['Tolerancia (Bs)', C.tolerancia()], ['% cuadrados', arqs.length ? C.r2((cuadrados / arqs.length) * 100) : 0], ['Arqueos con faltante', falt.length], ['Monto faltante', -sum(falt, 'diferencia')], ['Arqueos con sobrante', sobr.length], ['Monto sobrante', sum(sobr, 'diferencia')], ['Tiempo medio de registro (min)', tReg == null ? '' : C.r2(tReg)], ['Tiempo medio de revisión (min)', tRev == null ? '' : C.r2(tRev)]] },
      { nombre: 'Por producto', filas: [['Producto', 'Arqueos', 'Volumen', 'Venta nacional', 'Diferencial', 'Total', 'POS', 'Efectivo', 'Diferencia'], ...Object.entries(res.porGrupo).map(([g, t]) => [S.GRUPOS_DEPOSITO[g] || g, t.arqueos, t.volumen, t.ventaNacional, t.diferencial, t.esperado, t.pos, t.efectivo, t.diferencia])] },
      { nombre: 'Por operador', filas: [['Operador', 'Arqueos', 'Cuadrados', 'Ventas', 'Faltantes', 'N.º faltantes', 'Sobrantes', 'Tiempo medio registro (min)'], ...Object.entries(porOp).map(([op, o]) => [op, o.arqueos, o.cuadrados, C.r2(o.esperado), C.r2(o.faltantes), o.nFalt, C.r2(o.sobrantes), prom(o.tiempos) == null ? '' : C.r2(prom(o.tiempos))])] },
      { nombre: 'Detalle', filas: [['Fecha', 'Turno', 'Producto', 'Operador', 'Esperado', 'Efectivo', 'POS', 'Diferencia', 'Estado', 'Min. registro', 'Min. revisión'], ...arqs.map((a) => [a.fecha, a.turno, NP(a.producto_id), a.operador_nombre, C.n(a.esperado), C.n(a.efectivo), C.n(a.pos), C.n(a.diferencia), S.ESTADOS[a.estado].t, U.minutos(a.inicio_registro, a.enviado_en) == null ? '' : C.r2(U.minutos(a.inicio_registro, a.enviado_en)), U.minutos(a.revision_inicio, a.revisado_en) == null ? '' : C.r2(U.minutos(a.revision_inicio, a.revisado_en))])] },
    ]);
  };

  // =============== Precios ===============
  V.precios = async (cont) => {
    const [precios, hist] = await Promise.all([S.db.listar('precios'), S.db.listar('auditoria', { eq: { tabla: 'precios' }, orden: [['fecha', 'desc']], limite: 100 })]);
    cont.innerHTML = `<div class="titulo-pag"><h1>Precios de combustibles</h1></div>
      <form class="tarjeta" id="f-precios"><p class="ayuda">Los cambios se aplican de inmediato a los arqueos nuevos. Cada arqueo conserva el precio con el que fue creado.</p>
      <div class="tabla-scroll"><table class="tabla"><thead><tr><th>Producto</th><th>Nacional (Bs)</th><th>Internacional (Bs)</th><th>Referencial (Bs)</th></tr></thead><tbody>
      ${precios.map((p) => `<tr><td>${U.esc(p.nombre)}</td>${['nac', 'intl', 'ref'].map((k) => `<td>${!(k === 'nac' || (k === 'intl' && p.grupo !== 'glp') || (k === 'ref' && p.grupo === 'diesel')) ? '—' : `<input type="number" step="0.01" min="0.01" data-g="${p.grupo}" data-k="${k}" value="${p[k] ?? ''}">`}</td>`).join('')}</tr>`).join('')}
      </tbody></table></div><div class="acciones"><button class="primario">Guardar precios</button></div></form>
      <section class="tarjeta"><h2>Precios por fecha</h2>
        <p class="ayuda">Igual que la hoja PRECIOS de la planilla: cada fila rige desde su fecha hasta el siguiente cambio. El arqueo general diario usa el precio vigente en su fecha. Cada cambio de la tabla de arriba agrega una fila con la fecha de hoy; aquí puedes cargar cambios pasados.</p>
        ${S.db.modo !== 'local' && !(S.cat.preciosHist || []).length ? '<div class="aviso amarillo">El historial de precios se activa al ejecutar en Supabase el archivo <code>supabase/migracion_2026-12-07_cierre_diario.sql</code>.</div>' : U.tabla([{ t: 'Producto', f: (h) => U.esc((precios.find((p) => p.grupo === h.grupo) || {}).nombre || h.grupo) }, { t: 'Vigente desde', f: (h) => (h.vigente_desde <= '2000-01-01' ? 'Inicio del historial' : U.fecha(h.vigente_desde)) }, { t: 'Nacional', num: 1, f: (h) => U.bs(h.nac) }, { t: 'Internacional', num: 1, f: (h) => (h.intl == null ? '—' : U.bs(h.intl)) }, { t: 'Referencial', num: 1, f: (h) => (h.ref == null ? '—' : U.bs(h.ref)) }, { t: 'Registrado por', k: 'registrado_por' }, { t: 'Motivo', k: 'motivo_cambio' }],
          (S.cat.preciosHist || []).slice().sort((a, b) => b.vigente_desde.localeCompare(a.vigente_desde) || a.grupo.localeCompare(b.grupo)), { vacio: 'Sin historial.' })}
        <form class="fila-campos" id="f-hist"><label class="campo"><span>Producto</span><select name="grupo">${precios.map((p) => `<option value="${p.grupo}">${U.esc(p.nombre)}</option>`).join('')}</select></label>
          <label class="campo"><span>Vigente desde</span><input type="date" name="vigente_desde" max="${U.hoy()}" required></label>
          <label class="campo"><span>Nacional (Bs)</span><input type="number" step="0.01" min="0.01" name="nac" required></label>
          <label class="campo"><span>Internacional (Bs)</span><input type="number" step="0.01" min="0.01" name="intl"></label>
          <label class="campo"><span>Referencial (Bs)</span><input type="number" step="0.01" min="0.01" name="ref"></label>
          <button class="primario">Agregar precio con fecha</button></form></section>
      <section class="tarjeta"><h2>Historial de cambios de precio</h2>${U.tabla([{ t: 'Fecha', f: (x) => U.fechaHora(x.fecha) }, { t: 'Usuario', k: 'usuario_nombre' }, { t: 'Producto', f: (x) => U.esc((x.despues || x.antes || {}).nombre) }, { t: 'Cambio', f: (x) => S.cambiosAuditoria(x) }, { t: 'Motivo', k: 'motivo' }], hist, { vacio: 'Sin cambios registrados.' })}</section>`;
    U.$('#f-precios', cont).onsubmit = async (e) => {
      e.preventDefault();
      const cambios = {};
      for (const inp of U.$$('[data-g]', e.target)) {
        const v = inp.value === '' ? null : C.n(inp.value);
        if (inp.dataset.k === 'nac' && !(v > 0)) { U.toast('El precio nacional debe ser mayor que cero.', 'error'); inp.focus(); return; }
        if (v != null && (!(v > 0) || !C.dosDecimales(v))) { U.toast('Usa precios positivos con hasta dos decimales.', 'error'); inp.focus(); return; }
        const p = precios.find((x) => x.grupo === inp.dataset.g);
        if (C.n(p[inp.dataset.k]) !== C.n(v) || (p[inp.dataset.k] == null) !== (v == null)) (cambios[p.grupo] = cambios[p.grupo] || {})[inp.dataset.k] = v;
      }
      if (!Object.keys(cambios).length) { U.toast('No hay cambios.'); return; }
      const motivo = await U.pedirTexto('Motivo del cambio de precio', 'Ej: D.S. N.º … / instrucción de la empresa');
      if (!motivo) return;
      try { for (const [g, c] of Object.entries(cambios)) await S.db.actualizar('precios', g, { ...c, motivo_cambio: motivo }); await S.srv.cargarCatalogos(); U.toast('Precios actualizados.'); S.mostrar(); }
      catch (err) { U.toast(err.message, 'error'); }
    };
    U.$('#f-hist', cont).onsubmit = async (e) => {
      e.preventDefault();
      const d = U.leerFormulario(e.target);
      const motivo = await U.pedirTexto('Motivo del precio con fecha', 'Ej: D.S. N.º … / dato de la hoja PRECIOS de la planilla');
      if (!motivo) return;
      try { await S.srv.agregarPrecioHistorial({ ...d, motivo }); U.toast('Precio agregado al historial.'); S.mostrar(); }
      catch (err) { U.toast(err.message, 'error'); }
    };
  };

  // =============== Usuarios ===============
  V.usuarios = async (cont) => {
    const filas = await S.db.listar('perfiles', { orden: [['activo', 'desc'], ['nombre', 'asc']] });
    cont.innerHTML = `<div class="titulo-pag"><h1>Usuarios</h1><button class="primario" id="nuevo">＋ Nuevo usuario</button></div>
      <section class="tarjeta">${U.tabla([{ t: 'Nombre', k: 'nombre' }, { t: 'Usuario', k: 'usuario' }, { t: 'Cargo', k: 'cargo' }, { t: 'Rol', f: (u) => S.ROLES[u.rol] }, { t: 'Estado', f: (u) => (u.activo ? '<span class="etiqueta verde">Activo</span>' : '<span class="etiqueta gris">Inactivo</span>') },
        { t: '', f: (u) => `<button class="pequeño" data-editar="${u.id}">Editar</button> <button class="pequeño" data-clave="${u.id}">Restablecer contraseña</button>` }], filas)}</section>`;
    const formU = (u = {}) => `
      <label class="campo"><span>Nombre completo</span><input name="nombre" value="${U.esc(u.nombre || '')}" required></label>
      ${u.id ? '' : `<label class="campo"><span>Usuario (para ingresar, sin espacios)</span><input name="usuario" autocapitalize="none" required></label>`}
      <label class="campo"><span>Cargo</span><input name="cargo" value="${U.esc(u.cargo || 'Operador de despacho')}"></label>
      <label class="campo"><span>Rol</span><select name="rol">${Object.entries(S.ROLES).map(([k, t]) => `<option value="${k}" ${u.rol === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      ${u.id ? `<label class="check"><input type="checkbox" name="activo" ${u.activo ? 'checked' : ''} ${u.id === yo().id ? 'disabled' : ''}> Usuario activo</label>` : `<label class="campo"><span>Contraseña inicial (mínimo 6 caracteres)</span><input name="clave" type="text" minlength="6" required></label>`}`;
    U.$('#nuevo', cont).onclick = async () => {
      const r = await U.dialogo({ titulo: 'Nuevo usuario', html: formU(), botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Crear usuario', valor: true, clase: 'primario' }],
        validar: (v, d) => { const x = U.leerFormulario(d); if (!x.nombre.trim()) return 'Escribe el nombre.'; if (!/^[a-z0-9._-]+$/.test(x.usuario.trim().toLowerCase())) return 'El usuario solo puede tener letras minúsculas, números, punto, guion o guion bajo.'; if (x.clave.length < 6) return 'La contraseña debe tener al menos 6 caracteres.'; return null; } });
      if (!r) return;
      try { await S.db.crearUsuario({ ...r.datos, usuario: r.datos.usuario.trim().toLowerCase(), nombre: r.datos.nombre.trim() }); U.toast('Usuario creado. Entrégale su usuario y contraseña.'); S.mostrar(); } catch (e) { U.toast(e.message, 'error'); }
    };
    cont.onclick = async (e) => {
      const b = e.target.closest('button[data-editar],button[data-clave]'); if (!b) return;
      const u = filas.find((x) => x.id === (b.dataset.editar || b.dataset.clave));
      if (b.dataset.editar) {
        const r = await U.dialogo({ titulo: 'Editar usuario', html: formU(u), botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Guardar', valor: true, clase: 'primario' }] });
        if (!r) return;
        const cambios = { nombre: r.datos.nombre.trim(), cargo: r.datos.cargo, rol: r.datos.rol, activo: u.id === yo().id ? true : r.datos.activo };
        if (u.id === yo().id && cambios.rol !== 'administrador' && !(await U.confirmar('Quitar tu rol de administrador', 'Perderás el acceso a esta pantalla. ¿Continuar?', 'Continuar', 'peligro'))) return;
        try { await S.db.actualizar('perfiles', u.id, { ...cambios, motivo_cambio: 'Usuario editado por el administrador' }); U.toast('Usuario actualizado.'); S.mostrar(); } catch (err) { U.toast(err.message, 'error'); }
      } else {
        const r = await U.dialogo({ titulo: 'Restablecer contraseña', html: `<p>${U.esc(u.nombre)} (${U.esc(u.usuario)})</p><label class="campo"><span>Nueva contraseña (mínimo 6 caracteres)</span><input name="clave" minlength="6"></label>`, botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Guardar', valor: true, clase: 'primario' }], validar: (v, d) => (d.querySelector('[name=clave]').value.length < 6 ? 'Mínimo 6 caracteres.' : null) });
        if (!r) return;
        try { await S.db.restablecerClave(u.id, r.datos.clave); U.toast('Contraseña restablecida.'); } catch (err) { U.toast(err.message, 'error'); }
      }
    };
  };

  // =============== Auditoría ===============
  const TABLAS = { arqueos: 'Arqueos', faltantes: 'Faltantes', llamadas_atencion: 'Llamadas de atención', depositos: 'Depósitos', precios: 'Precios', precios_historial: 'Historial de precios', cierres_diarios: 'Arqueo general diario', ventas_facturadas: 'Libro de ventas', vales: 'Vales', perfiles: 'Usuarios', productos: 'Productos', estacion: 'Estación', estaciones: 'Estaciones' };
  V.auditoria = async (cont) => {
    const q = S.query();
    const desde = q.desde || U.sumarDias(U.hoy(), -7), hasta = q.hasta || U.hoy();
    const filtro = { desde: { fecha: desde + 'T00:00:00' }, hasta: { fecha: hasta + 'T23:59:59.999' }, orden: [['fecha', 'desc']], limite: 500 };
    if (q.tabla) filtro.eq = { tabla: q.tabla };
    let filas = await S.db.listar('auditoria', filtro);
    // En Supabase las fechas llegan con zona horaria; el filtro por día es aproximado
    cont.innerHTML = `<div class="titulo-pag"><h1>Auditoría</h1></div>
      <form class="filtros tarjeta" id="f-aud"><label class="campo"><span>Desde</span><input type="date" name="desde" value="${desde}"></label><label class="campo"><span>Hasta</span><input type="date" name="hasta" value="${hasta}"></label>
      <label class="campo"><span>Tabla</span><select name="tabla"><option value="">Todas</option>${Object.entries(TABLAS).map(([k, t]) => `<option value="${k}" ${q.tabla === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label><button class="primario">Buscar</button><button type="button" id="exp">Exportar a Excel</button></form>
      <section class="tarjeta">${U.tabla([{ t: 'Fecha', f: (x) => U.fechaHora(x.fecha) }, { t: 'Usuario', k: 'usuario_nombre' }, { t: 'Acción', f: (x) => ({ INSERT: 'Creación', UPDATE: 'Modificación', DELETE: 'Eliminación' })[x.accion] }, { t: 'Tabla', f: (x) => TABLAS[x.tabla] || x.tabla }, { t: 'Registro', f: (x) => x.tabla === 'arqueos' && x.accion !== 'DELETE' ? `<a href="#/arqueo/${x.registro_id}">ver</a>` : U.esc(String(x.registro_id).slice(0, 8)) }, { t: 'Motivo', k: 'motivo' }, { t: 'Cambios', f: (x) => `<div class="cambios">${S.cambiosAuditoria(x)}</div>` }], filas, { vacio: 'Sin registros en ese período.' })}
      ${filas.length === 500 ? '<p class="ayuda">Se muestran los 500 registros más recientes. Acota el rango de fechas.</p>' : ''}</section>`;
    U.$('#f-aud', cont).onsubmit = (e) => { e.preventDefault(); const d = U.leerFormulario(e.target); S.ir('auditoria?' + new URLSearchParams(Object.fromEntries(Object.entries(d).filter(([, v]) => v)))); };
    U.$('#exp', cont).onclick = () => U.exportarExcel(`SAES_auditoria_${desde}_${hasta}.xlsx`, [{ nombre: 'Auditoría', filas: [['Fecha', 'Usuario', 'Acción', 'Tabla', 'Registro', 'Motivo', 'Antes', 'Después'], ...filas.map((x) => [U.fechaHora(x.fecha), x.usuario_nombre, x.accion, x.tabla, x.registro_id, x.motivo || '', JSON.stringify(x.antes || '').slice(0, 32000), JSON.stringify(x.despues || '').slice(0, 32000)])] }]);
  };

  // =============== Configuración ===============
  V.configuracion = async (cont) => {
    const est = S.cat.estacion;
    const productos = await S.db.listar('productos', { orden: [['orden', 'asc']] });
    cont.innerHTML = `<div class="titulo-pag"><h1>Configuración</h1></div>
      <form class="tarjeta" id="f-est"><h2>Estación de servicio</h2>
        <div class="fila-campos"><label class="campo"><span>Nombre</span><input name="nombre" value="${U.esc(est.nombre)}" required></label><label class="campo"><span>Ciudad</span><input name="ciudad" value="${U.esc(est.ciudad || '')}"></label></div>
        <div class="fila-campos"><label class="campo"><span>Dirección</span><input name="direccion" value="${U.esc(est.direccion || '')}"></label><label class="campo"><span>Teléfono / WhatsApp</span><input name="telefono" value="${U.esc(est.telefono || '')}"></label><label class="campo"><span>Correo de contacto</span><input type="email" name="correo" value="${U.esc(est.correo || '')}"></label></div>
        <label class="campo"><span>Turnos (separados por coma, en orden)</span><input name="turnos" value="${U.esc((est.turnos || []).join(', '))}"></label>
        <label class="campo"><span>Tolerancia de diferencia de caja (Bs, máximo 0,10)</span><input type="number" name="tolerancia" min="0" max="0.10" step="0.01" value="${C.tolerancia().toFixed(2)}"></label>
        <p class="ayuda">Una diferencia de hasta este monto, faltante o sobrante, se muestra como «Cuadrado (diferencia menor)»: no genera faltante a cargo del operador ni pide justificación. Los sobrantes igual entran al depósito.</p>
        <h3>Cuentas bancarias para depósitos</h3>
        <div id="cuentas">${(est.cuentas || []).map((c, i) => `<div class="fila-campos cuenta-cfg" data-i="${i}">
          <label class="campo"><span>Banco</span><input data-c="banco" value="${U.esc(c.banco || '')}" placeholder="Ej.: BANCO UNION S.A."></label><label class="campo"><span>Nombre</span><input data-c="nombre" value="${U.esc(c.nombre)}"></label><label class="campo"><span>Número</span><input data-c="numero" value="${U.esc(c.numero)}"></label>
          <label class="campo"><span>Tipo</span><select data-c="tipo"><option value="nacional" ${c.tipo === 'nacional' ? 'selected' : ''}>Precio nacional (venta − POS)</option><option value="diferencial" ${c.tipo === 'diferencial' ? 'selected' : ''}>Diferencial (venta internacional)</option></select></label>
          <label class="campo"><span>Productos</span><input data-c="productos" value="${U.esc((c.productos || []).join(', '))}" title="gasolina, diesel, glp, gnv"></label></div>`).join('')}</div>
        <p class="ayuda">Productos posibles: gasolina, diesel, glp, gnv.</p>
        <div class="acciones"><button class="primario">Guardar datos de la estación</button></div></form>
      <section class="tarjeta" id="cfg-hojas"><h2>Hojas del Consolidado de líquidos</h2>
        <p class="ayuda">Cambia el nombre, la descripción y el orden de las hojas del menú «Consolidado de líquidos», u oculta las que no se usen. Vale para todos los usuarios. Con ▲ y ▼ se mueve una hoja; «Volver al Excel» deja el orden y los nombres de las pestañas del archivo Consolidado.</p>
        <div id="lista-hojas"></div>
        <div class="acciones"><button type="button" id="hojas-excel">Volver al Excel</button><button type="button" class="primario" id="hojas-guardar">Guardar menú</button></div></section>
      <section class="tarjeta"><h2>Productos</h2><p class="ayuda">GNV está registrado pero desactivado hasta contar con la licencia de la ANH.</p>
        ${U.tabla([{ t: 'Producto', k: 'nombre' }, { t: 'Dispensadores', f: (p) => (p.dispensadores || []).map((d) => `${d.id} (${d.mangueras.join('/')})`).join(', ') || '—' }, { t: 'Activo', f: (p) => `<label class="check"><input type="checkbox" data-prod="${p.id}" ${p.activo ? 'checked' : ''}> ${p.activo ? 'Sí' : 'No'}</label>` }], productos)}</section>
      ${S.db.modo === 'local' ? `<section class="tarjeta"><h2>Modo demostración</h2><p>Los datos están solo en este navegador. Para usar el sistema en la estación, conecta Supabase siguiendo la guía <a href="LEEME.html" target="_blank">LEEME</a>.</p><button class="peligro" id="reiniciar">Reiniciar datos de demostración</button></section>` : ''}`;
    U.$('#f-est', cont).onsubmit = async (e) => {
      e.preventDefault();
      const d = U.leerFormulario(e.target);
      const turnos = d.turnos.split(',').map((t) => t.trim()).filter(Boolean);
      if (!turnos.length) { U.toast('Indica al menos un turno.', 'error'); return; }
      const tol = Number(String(d.tolerancia).replace(',', '.'));
      if (!Number.isFinite(tol) || tol < 0 || tol > C.TOL_MAX + 1e-9) { U.toast('La tolerancia debe estar entre Bs 0,00 y Bs 0,10.', 'error'); return; }
      const cuentas = U.$$('.cuenta-cfg', cont).map((row) => { const c = { ...(est.cuentas[Number(row.dataset.i)] || {}) }; U.$$('[data-c]', row).forEach((el) => (c[el.dataset.c] = el.dataset.c === 'productos' ? el.value.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean) : el.value.trim())); return c; });
      try { await S.db.actualizar('estacion', 1, { nombre: d.nombre.trim(), ciudad: d.ciudad.trim(), direccion: d.direccion.trim(), telefono: d.telefono.trim(), correo: d.correo.trim(), turnos, cuentas, tolerancia: Math.round(tol * 100) / 100, motivo_cambio: 'Configuración de la estación' }); await S.srv.cargarCatalogos(); U.toast('Datos guardados.'); S.mostrar(); }
      catch (err) { U.toast(err.message, 'error'); }
    };
    cont.addEventListener('change', async (e) => {
      if (!e.target.dataset.prod) return;
      const activo = e.target.checked;
      try { await S.db.actualizar('productos', e.target.dataset.prod, { activo, motivo_cambio: (activo ? 'Producto activado' : 'Producto desactivado') }); await S.srv.cargarCatalogos(); U.toast('Producto actualizado.'); S.mostrar(); }
      catch (err) { e.target.checked = !activo; U.toast(err.message, 'error'); }
    });
    // ---- Hojas del Consolidado: orden, nombre, descripción y ocultas ----
    let hojas = S.hojasMenu ? S.hojasMenu(true).map((h) => ({ id: h.id, t: h.t, n: h.n || '', oculta: h.oculta, tExcel: h.tExcel, nExcel: h.nExcel || '', listo: h.listo })) : [];
    const pintarHojas = () => {
      U.$('#lista-hojas', cont).innerHTML = `<table class="tabla tabla-hojas"><thead><tr><th>Orden</th><th>Nombre en el menú</th><th>Descripción</th><th>Mostrar</th></tr></thead><tbody>
        ${hojas.map((h, i) => `<tr data-i="${i}"${h.oculta ? ' class="oculta"' : ''}>
          <td class="orden"><button type="button" data-mov="-1" ${i ? '' : 'disabled'} title="Subir">▲</button><button type="button" data-mov="1" ${i < hojas.length - 1 ? '' : 'disabled'} title="Bajar">▼</button></td>
          <td><input data-k="t" value="${U.esc(h.t)}" placeholder="${U.esc(h.tExcel)}" maxlength="60"><small class="ayuda">En el Excel: ${U.esc(h.tExcel)}${h.listo ? '' : ' · próximamente'}</small></td>
          <td><input data-k="n" value="${U.esc(h.n)}" placeholder="${U.esc(h.nExcel)}" maxlength="80"></td>
          <td><label class="check"><input type="checkbox" data-k="oculta" ${h.oculta ? '' : 'checked'}> Sí</label></td></tr>`).join('')}</tbody></table>`;
    };
    const leerHojas = () => U.$$('#lista-hojas tr[data-i]', cont).forEach((tr) => {
      const h = hojas[Number(tr.dataset.i)];
      h.t = tr.querySelector('[data-k=t]').value; h.n = tr.querySelector('[data-k=n]').value; h.oculta = !tr.querySelector('[data-k=oculta]').checked;
    });
    if (hojas.length) {
      pintarHojas();
      U.$('#lista-hojas', cont).addEventListener('click', (e) => {
        const b = e.target.closest('[data-mov]'); if (!b) return;
        leerHojas();
        const i = Number(b.closest('tr').dataset.i), j = i + Number(b.dataset.mov);
        if (j < 0 || j >= hojas.length) return;
        [hojas[i], hojas[j]] = [hojas[j], hojas[i]]; pintarHojas();
      });
      U.$('#hojas-excel', cont).onclick = () => { const base = S.HOJAS_CONSOLIDADO; hojas = base.map((h) => ({ id: h.id, t: h.t, n: h.n || '', oculta: false, tExcel: h.t, nExcel: h.n || '', listo: h.listo })); pintarHojas(); U.toast('Orden y nombres del Excel. Pulsa «Guardar menú» para aplicarlo.'); };
      U.$('#hojas-guardar', cont).onclick = async () => {
        leerHojas();
        if (!hojas.some((h) => !h.oculta)) { U.toast('Deja al menos una hoja visible.', 'error'); return; }
        const vacia = hojas.find((h) => !h.t.trim()); if (vacia) { U.toast(`Escribe un nombre para la hoja «${vacia.tExcel}».`, 'error'); return; }
        const igualExcel = hojas.every((h, i) => h.id === S.HOJAS_CONSOLIDADO[i].id && h.t.trim() === h.tExcel && h.n.trim() === h.nExcel && !h.oculta);
        const menu_hojas = igualExcel ? [] : hojas.map((h) => ({ id: h.id, t: h.t.trim(), n: h.n.trim(), oculta: !!h.oculta }));
        try { await S.db.actualizar('estacion', 1, { menu_hojas, motivo_cambio: 'Hojas del Consolidado: orden y nombres' }); await S.srv.cargarCatalogos(); U.toast('Menú guardado.'); S.mostrar(); }
        catch (err) { U.toast(/menu_hojas/.test(err.message) ? 'Falta ejecutar en Supabase el archivo supabase/migracion_2026-12-10_menu_hojas.sql' : err.message, 'error'); }
      };
    }
    const rd = U.$('#reiniciar', cont);
    if (rd) rd.onclick = async () => { if (await U.confirmar('Reiniciar demostración', 'Se borrarán todos los datos de prueba de este navegador.', 'Reiniciar', 'peligro')) { await S.db.reiniciarDemo(); location.hash = '#/ingresar'; location.reload(); } };
  };
})();
