/* SAES · advertencias a operadores por errores de trabajo (migración 2026-12-16).
   Solo el administrador las emite (Magaiber, 2026-12-16). Pueden ir ligadas a un arqueo.
   El operador ve las suyas y marca «Entendido»; cuentan en su desempeño. */
(function () {
  const S = window.SAES; const U = S.u;
  const V = (S.vistas = S.vistas || {});
  const yo = () => S.db.perfil();
  const etiqueta = (t, c) => `<span class="etiqueta ${c}">${U.esc(t)}</span>`;
  const OTRO = '__otro__';

  // Diálogo para emitir una advertencia; con arqueo, el operador queda fijo y la advertencia ligada a ese arqueo
  S.emitirAdvertencia = async ({ arqueo, operadorId } = {}) => {
    const [perfiles, tipos] = await Promise.all([S.db.listar('perfiles', { orden: [['nombre', 'asc']] }), S.srv.tiposAdvertencia()]);
    const ops = perfiles.filter((p) => p.activo && p.rol === 'operador');
    const fijo = arqueo ? arqueo.operador_id : operadorId || '';
    if (fijo && !ops.some((o) => o.id === fijo)) { const p = perfiles.find((x) => x.id === fijo); if (p) ops.push(p); }
    const activos = tipos.filter((t) => t.activo);
    const r = await U.dialogo({
      titulo: 'Emitir advertencia', ancho: true,
      html: `${arqueo ? `<p class="ayuda">Ligada al arqueo de <b>${U.esc(S.srv.nombreProducto(arqueo.producto_id))}</b> del ${U.fecha(arqueo.fecha)} · ${U.esc(arqueo.turno)}.</p>` : ''}
        <div class="fila-campos"><label class="campo"><span>Operador</span><select name="op" ${arqueo ? 'disabled' : ''}><option value="">Elegir…</option>${ops.map((o) => `<option value="${o.id}" ${o.id === fijo ? 'selected' : ''}>${U.esc(o.nombre)}</option>`).join('')}</select></label>
        <label class="campo"><span>Fecha</span><input type="date" name="fecha" value="${U.hoy()}"></label></div>
        <label class="campo"><span>Error</span><select name="tipo"><option value="">Elegir…</option>${activos.map((t) => `<option value="${t.id}">${U.esc(t.texto)}</option>`).join('')}<option value="${OTRO}">Otro (escribirlo)…</option></select></label>
        <div data-otro hidden><label class="campo"><span>¿Cuál fue el error?</span><input name="nuevo" placeholder="Ej: no anotó la recepción de garrafas"></label>
          <label class="check"><input type="checkbox" name="agregar" checked> Agregarlo a la lista para usarlo otra vez</label></div>
        <label class="campo"><span>Detalle (lo que verá el operador)</span><textarea name="detalle" rows="4" placeholder="Ej: sumó Bs 1.350 de POS y los vouchers suman Bs 1.250. Revise la suma antes de enviar."></textarea></label>
        <p class="ayuda">El operador la verá al entrar al sistema y podrá marcar «Entendido». Cuenta en su desempeño.</p>`,
      botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Emitir advertencia', valor: true, clase: 'primario' }],
      alAbrir: (d) => {
        const sel = d.querySelector('[name=tipo]');
        sel.addEventListener('change', () => { d.querySelector('[data-otro]').hidden = sel.value !== OTRO; if (sel.value === OTRO) d.querySelector('[name=nuevo]').focus(); });
      },
      validar: (v, d) => {
        const q = (n) => d.querySelector(`[name=${n}]`).value.trim();
        if (!q('op')) return 'Elige el operador.';
        if (!q('fecha')) return 'Indica la fecha.';
        if (!q('tipo')) return 'Elige el error.';
        if (q('tipo') === OTRO && !q('nuevo')) return 'Escribe cuál fue el error.';
        return null;
      },
    });
    if (!r) return null;
    const d = r.datos;
    try {
      const adv = await S.srv.emitirAdvertencia({
        operador: ops.find((o) => o.id === (arqueo ? fijo : d.op)), arqueo, fecha: d.fecha, detalle: d.detalle,
        tipo: d.tipo !== OTRO ? tipos.find((t) => t.id === d.tipo) : null, tipoNuevo: d.tipo === OTRO ? d.nuevo : '', agregarALista: d.tipo === OTRO && d.agregar,
      });
      U.toast(`Advertencia ${adv.codigo} emitida a ${adv.operador_nombre}.`);
      S.mostrar();
      return adv;
    } catch (e) { U.toast(e.message, 'error'); return null; }
  };

  V.advertencias = async (cont) => {
    const admin = S.srv.esAdmin(), gestor = S.srv.esGestor();
    const q = S.query();
    let filas, tipos = [];
    try {
      [filas, tipos] = await Promise.all([S.srv.advertencias(gestor ? (q.op ? { operador_id: q.op } : {}) : { operador_id: yo().id }), admin ? S.srv.tiposAdvertencia() : []]);
    } catch (e) {
      cont.innerHTML = '<div class="titulo-pag"><h1>Advertencias</h1></div><div class="aviso amarillo">Las advertencias todavía no están activadas en la base de datos (falta la migración 2026-12-16).</div>';
      return;
    }
    const ops = gestor ? (await S.db.listar('perfiles', { orden: [['nombre', 'asc']] })).filter((p) => p.rol === 'operador' && (p.activo || p.id === q.op)).map((p) => [p.id, p.nombre]) : [];
    const vista = (f) => (f.estado === 'anulada' ? etiqueta('Anulada', 'gris') : f.visto_en ? `<span title="Marcó «Entendido» el ${U.esc(U.fechaHora(f.visto_en))}">✓ ${U.esc(U.fechaHora(f.visto_en))}</span>` : etiqueta('Sin leer', 'amarillo'));
    const sinLeer = filas.filter((f) => f.estado === 'emitida' && !f.visto_en);
    cont.innerHTML = `<div class="titulo-pag"><h1>${gestor ? 'Advertencias' : 'Mis advertencias'}</h1>${admin ? '<button class="primario" id="nueva">Nueva advertencia</button>' : ''}</div>
      <p class="ayuda">${gestor ? 'Avisos escritos del administrador por errores de trabajo (por ejemplo, sumar mal el POS). No son memorándums: no son faltas del contrato, pero cuentan en el desempeño.' : 'Avisos del administrador sobre errores en tu trabajo. Léelos y marca «Entendido». Cuentan en tu desempeño.'}</p>
      ${gestor ? `<form class="filtros tarjeta no-imprimir" id="f-op"><label class="campo"><span>Operador</span><select name="op"><option value="">Todos</option>${ops.map(([id, n]) => `<option value="${id}" ${q.op === id ? 'selected' : ''}>${U.esc(n)}</option>`).join('')}</select></label><button class="primario">Ver</button></form>` : ''}
      ${!gestor && sinLeer.length ? `<div class="aviso amarillo">Tienes ${sinLeer.length === 1 ? 'una advertencia sin leer' : sinLeer.length + ' advertencias sin leer'}.</div>` : ''}
      <section class="tarjeta">${U.tabla([
        { t: 'Código', k: 'codigo' }, { t: 'Fecha', f: (f) => U.fecha(f.fecha) }, ...(gestor ? [{ t: 'Operador', k: 'operador_nombre' }] : []),
        { t: 'Error', f: (f) => `<b>${U.esc(f.tipo_texto)}</b>${f.detalle ? `<br><small>${U.esc(f.detalle).replace(/\n/g, '<br>')}</small>` : ''}` },
        { t: 'Arqueo', f: (f) => (f.arqueo_id ? `<a href="#/arqueo/${f.arqueo_id}">Ver</a>` : '—'), movil: false },
        { t: 'Emitió', k: 'emitido_por', movil: false },
        { t: 'Entendido', f: (f) => (!gestor && f.estado === 'emitida' && !f.visto_en ? `<button class="primario pequeño" data-entendido="${f.id}">Entendido</button>` : vista(f)) },
        ...(admin ? [{ t: '', f: (f) => (f.estado === 'emitida' ? `<button class="pequeño" data-anular="${f.id}">Anular</button>` : '') }] : []),
      ], filas.map((f) => ({ ...f, _attr: q.id === f.id ? 'class="resaltada"' : '' })), { vacio: gestor ? 'No hay advertencias.' : 'No tienes advertencias.' })}</section>
      ${admin ? `<section class="tarjeta"><h2>Lista de errores</h2><p class="ayuda">Los que se eligen al emitir una advertencia. Desactiva los que ya no uses (no se borran).</p>
        ${U.tabla([{ t: 'Error', k: 'texto' }, { t: 'Activo', f: (t) => (t.activo ? 'Sí' : 'No') }, { t: '', f: (t) => `<button type="button" class="pequeño" data-tipo="${t.id}">Editar</button>` }], tipos, { vacio: 'La lista está vacía.' })}
        <div class="acciones"><button type="button" id="nuevo-tipo">Agregar error a la lista</button></div></section>` : ''}`;
    const f = U.$('#f-op', cont);
    if (f) f.onsubmit = (e) => { e.preventDefault(); const d = U.leerFormulario(f); S.ir('advertencias' + (d.op ? '?op=' + d.op : '')); };
    const nb = U.$('#nueva', cont); if (nb) nb.onclick = () => S.emitirAdvertencia({ operadorId: q.op });
    const editarTipo = async (t) => {
      const r = await U.dialogo({ titulo: t ? 'Editar error' : 'Agregar error a la lista', html: `<label class="campo"><span>Error</span><input name="texto" value="${U.esc(t ? t.texto : '')}"></label>
        <div class="fila-campos"><label class="campo"><span>Orden</span><input type="number" name="orden" value="${t ? t.orden : tipos.length + 1}"></label><label class="check"><input type="checkbox" name="activo" ${!t || t.activo ? 'checked' : ''}> Activo</label></div>`,
        botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Guardar', valor: true, clase: 'primario' }],
        validar: (v, d) => (!d.querySelector('[name=texto]').value.trim() ? 'Escribe el error.' : null) });
      if (!r) return;
      try { await S.srv.guardarTipoAdvertencia({ id: t && t.id, texto: r.datos.texto, orden: r.datos.orden, activo: r.datos.activo }); U.toast('Lista actualizada.'); S.mostrar(); } catch (e) { U.toast(e.message, 'error'); }
    };
    const nt = U.$('#nuevo-tipo', cont); if (nt) nt.onclick = () => editarTipo(null);
    cont.addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tipo) editarTipo(tipos.find((t) => t.id === b.dataset.tipo));
      else if (b.dataset.entendido) {
        b.disabled = true;
        try { await S.srv.entendidoAdvertencia(filas.find((x) => x.id === b.dataset.entendido)); U.toast('Gracias. Quedó registrado que la leíste.'); S.mostrar(); } catch (err) { b.disabled = false; U.toast(err.message, 'error'); }
      } else if (b.dataset.anular) {
        const adv = filas.find((x) => x.id === b.dataset.anular);
        const m = await U.pedirTexto('Anular ' + adv.codigo, 'Motivo de la anulación', { ayuda: 'El operador ya no la verá y deja de contar en su desempeño. Queda en la auditoría.', textoBoton: 'Anular' });
        if (!m) return;
        try { await S.srv.anularAdvertencia(adv, m); U.toast('Advertencia anulada.'); S.mostrar(); } catch (err) { U.toast(err.message, 'error'); }
      }
    });
  };
})();
