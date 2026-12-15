/* SAES · pantallas del desempeño de operadores: mi desempeño, ranking, memorándums,
   atrasos y faltas, contratos y configuración del desempeño */
(function () {
  const S = window.SAES; const U = S.u; const C = S.calc;
  const V = (S.vistas = S.vistas || {});
  const D = () => S.desempeno;
  const yo = () => S.db.perfil();
  const pts = (x) => (x == null ? '—' : U.num(x, 1));
  const etiqueta = (t, c) => `<span class="etiqueta ${c}">${U.esc(t)}</span>`;
  const ALERTA = '<span class="etiqueta rojo" title="Tiene un memorándum por falta grave en el período">🔴 Falta grave</span>';
  const color = (p) => (p == null ? 'gris' : p >= 80 ? 'verde' : p >= 60 ? 'amarillo' : 'rojo');
  const mesTxt = (m) => { const [y, mm] = m.split('-'); return ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][Number(mm) - 1] + ' ' + y; };
  const operadoresActivos = async () => (await S.db.listar('perfiles', { orden: [['nombre', 'asc']] })).filter((p) => p.activo && p.rol === 'operador');
  const accion = async (fn, ok) => { try { await fn(); if (ok) U.toast(ok); S.mostrar(); } catch (e) { U.toast(e.message, 'error'); } };

  // Contrato elegido (?c=) o el más reciente
  async function elegirContrato(q) {
    const lista = await S.srv.contratos();
    return { lista, c: lista.find((x) => x.id === q.c) || lista.find((x) => x.estado === 'vigente') || lista[0] || null };
  }
  const selectorContrato = (lista, c, mes, meses, ruta) => `<form class="filtros tarjeta no-imprimir" id="f-contrato">
      <label class="campo"><span>Contrato</span><select name="c">${lista.map((x) => `<option value="${x.id}" ${c && x.id === c.id ? 'selected' : ''}>${U.esc(x.nombre)}${x.estado === 'cerrado' ? ' (cerrado)' : ''}</option>`).join('')}</select></label>
      <label class="campo"><span>Período</span><select name="mes"><option value="">Todo el contrato</option>${meses.map((m) => `<option value="${m}" ${m === mes ? 'selected' : ''}>${mesTxt(m)}</option>`).join('')}</select></label>
      <button class="primario">Ver</button></form>`;
  const activarSelector = (cont, ruta) => { const f = U.$('#f-contrato', cont); if (f) f.onsubmit = (e) => { e.preventDefault(); const d = U.leerFormulario(f); S.ir(`${ruta}?c=${d.c}${d.mes ? '&mes=' + d.mes : ''}`); }; };
  const mesesDe = (desde, hasta) => { const out = []; if (!desde || !hasta) return out; let m = desde.slice(0, 7); while (m <= hasta.slice(0, 7)) { out.push(m); const [y, mm] = m.split('-').map(Number); m = new Date(Date.UTC(y, mm, 1)).toISOString().slice(0, 7); } return out; };

  // Tarjeta con el puntaje y las barras por grupo y variable
  function detalleHtml(res) {
    if (res.sinDatos) return '<div class="aviso azul">Todavía no hay arqueos revisados en este período, así que no hay puntaje.</div>';
    const grupos = Object.keys(D().GRUPOS).filter((g) => res.grupos[g] != null);
    return `<div class="kpis"><div class="kpi ${color(res.puntaje) === 'verde' ? 'verde' : color(res.puntaje) === 'rojo' ? 'rojo' : 'amarillo'}"><span>Puntaje</span><b>${pts(res.puntaje)} / 100</b><small>${res.revisados} arqueos revisados${res.alertaGrave ? ' · ' + ALERTA : ''}</small></div></div>
      ${grupos.map((g) => `<section class="tarjeta"><h2>${D().GRUPOS[g]} <small>${pts(res.grupos[g])}</small></h2>
        <div class="barras">${res.variables.filter((v) => v.grupo === g).map((v) => `<div class="barra-fila des-fila"><span>${U.esc(D().VARIABLES[v.id].t)}</span>
          <div class="barra-graf des-${color(v.puntos)}"><i style="width:${v.puntos}%"></i></div><b>${pts(v.puntos)}</b>
          <small class="ayuda">${U.esc(v.detalle)}${v.valor != null ? ` · ${U.num(v.valor, 2)} ${U.esc(D().VARIABLES[v.id].u)}` : ''}</small></div>`).join('')}</div></section>`).join('')}`;
  }
  const tablaMeses = (meses) => U.tabla([{ t: 'Mes', f: (m) => mesTxt(m.mes) }, { t: 'Puntaje', num: 1, f: (m) => (m.resultado.sinDatos ? 'sin datos' : pts(m.resultado.puntaje)) },
    ...Object.entries(D().GRUPOS).map(([g, t]) => ({ t, num: 1, f: (m) => (m.resultado.sinDatos ? '—' : pts(m.resultado.grupos[g])) })), { t: 'Alerta', f: (m) => (m.resultado.alertaGrave ? ALERTA : '') }], meses, { vacio: 'Sin meses en el período.' });

  // =============== Mi desempeño (operador) ===============
  V.miDesempeno = async (cont) => {
    if (S.srv.esGestor()) { S.ir('desempeno/ranking'); return; }
    const q = S.query();
    const { lista, c } = await elegirContrato(q);
    if (!c) { cont.innerHTML = '<div class="titulo-pag"><h1>Mi desempeño</h1></div><div class="aviso azul">Todavía no hay un contrato cargado. El administrador debe registrarlo.</div>'; return; }
    const r = await S.srv.desempenoOperador(yo().id, c, { mes: q.mes });
    if (!r) { cont.innerHTML = `<div class="titulo-pag"><h1>Mi desempeño</h1></div>${selectorContrato(lista, c, '', [])}<div class="aviso azul">No figuras en el contrato «${U.esc(c.nombre)}». Consulta al administrador.</div>`; activarSelector(cont, 'desempeno'); return; }
    cont.innerHTML = `<div class="titulo-pag"><h1>Mi desempeño</h1></div>
      <p class="ayuda">${U.esc(c.nombre)}: del ${U.fecha(r.inicio)} al ${U.fecha(c.fecha_fin)}. Se muestra hasta el ${U.fecha(r.periodo.hasta)}. Cada parte vale de 0 a 100 según las metas que fija la administración.</p>
      ${selectorContrato(lista, c, q.mes || '', r.meses.map((m) => m.mes), 'desempeno')}
      ${detalleHtml(r.resultado)}
      <section class="tarjeta"><h2>Mes a mes</h2>${tablaMeses(r.meses)}</section>`;
    activarSelector(cont, 'desempeno');
  };

  // =============== Ranking (supervisor y administrador) ===============
  V.desempenoRanking = async (cont) => {
    const q = S.query();
    const { lista, c } = await elegirContrato(q);
    const admin = S.srv.esAdmin();
    if (!c) { cont.innerHTML = `<div class="titulo-pag"><h1>Desempeño de operadores</h1></div><div class="aviso azul">No hay contratos cargados.${admin ? ' Créalo en <a href="#/contratos">Contratos</a>.' : ''}</div>`; return; }
    const rk = await S.srv.rankingContrato(c, { mes: q.mes });
    const meses = mesesDe(rk.filas.reduce((m, f) => (!m || f.inicio < m ? f.inicio : m), null), c.fecha_fin < U.hoy() ? c.fecha_fin : U.hoy());
    cont.innerHTML = `<div class="titulo-pag"><h1>Desempeño de operadores</h1>${c.estado === 'cerrado' ? etiqueta('Contrato cerrado', 'gris') : ''}</div>
      ${selectorContrato(lista, c, q.mes || '', meses, 'desempeno/ranking')}
      ${rk.congelado ? `<div class="aviso azul">Ranking congelado el ${U.fechaHora(rk.cierre.resultado.fecha)} por ${U.esc(rk.cierre.cerrado_por || '')}. No cambia aunque se editen las metas o los datos.</div>` : ''}
      <section class="tarjeta">${U.tabla([{ t: 'N.º', f: (f) => f._n }, { t: 'Operador', f: (f) => `${U.esc(f.operador.nombre)} ${f.resultado.alertaGrave ? ALERTA : ''}` },
        { t: 'Puntaje', num: 1, f: (f) => (f.resultado.sinDatos ? 'sin datos' : `<b>${pts(f.resultado.puntaje)}</b>`) },
        ...Object.entries(D().GRUPOS).map(([g, t]) => ({ t, num: 1, f: (f) => (f.resultado.sinDatos ? '—' : pts(f.resultado.grupos[g])) })),
        { t: 'Desde', f: (f) => U.fecha(f.inicio), movil: false }],
        rk.filas.map((f, i) => ({ ...f, _n: i + 1, _attr: `data-ir="desempeno/operador/${f.operador.id}?c=${c.id}" class="clic"` })), { vacio: 'Ningún operador asignado a este contrato.' })}
        <div class="acciones no-imprimir"><button id="exp">Exportar a Excel</button><button onclick="window.print()">Imprimir</button>${admin ? '<a class="btn" href="#/contratos">Contratos</a><a class="btn" href="#/desempeno/config">Metas y pesos</a>' : ''}</div></section>`;
    S.activarFilasClic(cont);
    activarSelector(cont, 'desempeno/ranking');
    U.$('#exp', cont).onclick = () => {
      const cfg = rk.config;
      const vars = Object.keys(D().VARIABLES).filter((id) => cfg.variables[id] && cfg.variables[id].activa);
      const hojas = [{ nombre: 'Ranking', filas: [['N.º', 'Operador', 'Puntaje', ...Object.values(D().GRUPOS), 'Falta grave', 'Desde', 'Hasta'],
        ...rk.filas.map((f, i) => [i + 1, f.operador.nombre, f.resultado.sinDatos ? 'sin datos' : f.resultado.puntaje, ...Object.keys(D().GRUPOS).map((g) => f.resultado.grupos[g] ?? ''), f.resultado.alertaGrave ? 'Sí' : '', f.periodo ? f.periodo.desde : f.inicio, f.periodo ? f.periodo.hasta : ''])] }];
      hojas.push({ nombre: 'Detalle por variable', filas: [['Operador', ...vars.flatMap((id) => [D().VARIABLES[id].t + ' (valor)', D().VARIABLES[id].t + ' (puntos)'])],
        ...rk.filas.map((f) => [f.operador.nombre, ...vars.flatMap((id) => { const v = (f.resultado.variables || []).find((x) => x.id === id); return v ? [v.valor ?? '', v.puntos] : ['', '']; })])] });
      hojas.push({ nombre: 'Metas y pesos', filas: [['Variable', 'Grupo', 'Peso del grupo (%)', 'Peso en el grupo', '100 puntos con', '0 puntos con'],
        ...vars.map((id) => { const v = cfg.variables[id]; return [D().VARIABLES[id].t, D().GRUPOS[v.grupo], cfg.grupos[v.grupo], v.peso, v.bueno, v.malo]; })] });
      U.exportarExcel(`SAES_desempeno_${c.nombre.replace(/\s+/g, '_')}${q.mes ? '_' + q.mes : ''}.xlsx`, hojas);
    };
  };

  // =============== Detalle de un operador (supervisor y administrador) ===============
  V.desempenoOperador = async (cont, id) => {
    const q = S.query();
    const { lista, c } = await elegirContrato(q);
    if (!c) throw new Error('No hay contratos cargados.');
    const [r, p] = await Promise.all([S.srv.desempenoOperador(id, c, { mes: q.mes }), S.db.obtener('perfiles', id)]);
    if (!r) throw new Error('El operador no figura en este contrato.');
    cont.innerHTML = `<div class="titulo-pag"><h1>${U.esc(p ? p.nombre : 'Operador')}</h1><a class="btn no-imprimir" href="#/desempeno/ranking?c=${c.id}">← Ranking</a></div>
      <p class="ayuda">${U.esc(c.nombre)}: desde el ${U.fecha(r.inicio)}. Cálculo con las metas actuales (el ranking cerrado guarda las de ese momento).</p>
      ${selectorContrato(lista, c, q.mes || '', r.meses.map((m) => m.mes), 'desempeno/operador/' + id)}
      ${detalleHtml(r.resultado)}
      <section class="tarjeta"><h2>Mes a mes</h2>${tablaMeses(r.meses)}</section>`;
    activarSelector(cont, 'desempeno/operador/' + id);
  };

  // =============== Memorándums ===============
  V.memorandums = async (cont) => {
    const admin = S.srv.esAdmin();
    const filas = await S.srv.memorandums(S.srv.esGestor() ? null : yo().id);
    cont.innerHTML = `<div class="titulo-pag"><h1>Memorándums</h1>${admin ? '<button class="primario" id="nuevo">Nuevo memorándum</button>' : ''}</div>
      <p class="ayuda">Llamadas de atención escritas por faltas del contrato. ${S.srv.esGestor() ? 'Las faltas graves aparecen con alerta roja en el ranking.' : 'Aquí ves los emitidos a tu nombre.'}</p>
      <section class="tarjeta">${U.tabla([{ t: 'Código', k: 'codigo' }, { t: 'Fecha', f: (m) => U.fecha(m.fecha) }, { t: 'Operador', k: 'operador_nombre' }, { t: 'Falta', k: 'falta_texto' },
        { t: 'Nivel', f: (m) => etiqueta(m.nivel === 'grave' ? 'Grave' : 'Leve', m.nivel === 'grave' ? 'rojo' : 'amarillo') }, { t: 'Estado', f: (m) => etiqueta(m.estado === 'emitido' ? 'Emitido' : 'Borrador', m.estado === 'emitido' ? 'verde' : 'gris') }],
        filas.map((m) => ({ ...m, _attr: `data-ir="memorandum/${m.id}" class="clic"` })), { vacio: 'No hay memorándums.' })}</section>`;
    S.activarFilasClic(cont);
    const b = U.$('#nuevo', cont);
    if (b) b.onclick = () => editarMemorandum(null);
  };

  async function editarMemorandum(m) {
    const [ops, faltas, cfg] = await Promise.all([operadoresActivos(), S.srv.faltas(), S.srv.desempenoConfig()]);
    const activas = faltas.filter((f) => f.activo || (m && f.id === m.falta_id));
    const r = await U.dialogo({
      titulo: m ? 'Editar memorándum ' + m.codigo : 'Nuevo memorándum', ancho: true,
      html: `<div class="fila-campos"><label class="campo"><span>Operador</span><select name="op"><option value="">Elegir…</option>${ops.map((o) => `<option value="${o.id}" ${m && m.operador_id === o.id ? 'selected' : ''}>${U.esc(o.nombre)}</option>`).join('')}</select></label>
        <label class="campo"><span>Fecha</span><input type="date" name="fecha" value="${m ? m.fecha : U.hoy()}"></label></div>
        <label class="campo"><span>Falta del contrato</span><select name="falta"><option value="">Elegir…</option>${['leve', 'grave'].map((n) => `<optgroup label="Faltas ${n}s">${activas.filter((f) => f.nivel === n).map((f) => `<option value="${f.id}" ${m && m.falta_id === f.id ? 'selected' : ''}>${U.esc(f.texto)}</option>`).join('')}</optgroup>`).join('')}</select></label>
        <label class="campo"><span>Texto del memorándum (se llena solo; puedes retocarlo)</span><textarea name="contenido" rows="14">${U.esc(m ? m.contenido : '')}</textarea></label>`,
      botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Guardar borrador', valor: true, clase: 'primario' }],
      validar: (v, d) => (!d.querySelector('[name=op]').value ? 'Elige el operador.' : !d.querySelector('[name=falta]').value ? 'Elige la falta.' : null),
      alAbrir: (d) => {
        const llenar = () => {
          const o = ops.find((x) => x.id === d.querySelector('[name=op]').value), f = faltas.find((x) => x.id === d.querySelector('[name=falta]').value);
          if (o && f) d.querySelector('[name=contenido]').value = S.srv.textoMemorandum(cfg, { codigo: m && m.codigo, operador: o, falta: f, fecha: d.querySelector('[name=fecha]').value });
        };
        ['op', 'falta', 'fecha'].forEach((k) => d.querySelector(`[name=${k}]`).addEventListener('change', llenar));
      },
    });
    if (!r) return;
    accion(async () => {
      const g = await S.srv.guardarMemorandum({ id: m && m.id, operador: ops.find((x) => x.id === r.datos.op), falta: faltas.find((x) => x.id === r.datos.falta), fecha: r.datos.fecha, contenido: r.datos.contenido });
      if (!m && g) S.ir('memorandum/' + g.id);
    }, 'Memorándum guardado.');
  }

  V.memorandum = async (cont, id) => {
    const m = await S.db.obtener('memorandums', id);
    if (!m) throw new Error('Memorándum no encontrado.');
    const admin = S.srv.esAdmin(), est = S.cat.estacion;
    cont.innerHTML = `<div class="titulo-pag no-imprimir"><h1>Memorándum ${U.esc(m.codigo)}</h1>${etiqueta(m.estado === 'emitido' ? 'Emitido' : 'Borrador', m.estado === 'emitido' ? 'verde' : 'gris')}</div>
      <div class="acciones no-imprimir">${admin && m.estado === 'borrador' ? '<button id="editar">Editar</button><button class="primario" id="emitir">Emitir</button>' : ''}<button onclick="window.print()">Imprimir</button><a class="btn" href="#/memorandums">← Memorándums</a></div>
      <article class="memo hoja"><header><img src="img/logo.jpg" alt=""><div><b>${U.esc(est.nombre)}</b><br>${U.esc(est.ciudad || '')}</div></header>
        <div class="memo-texto">${U.esc(m.contenido).replace(/\n/g, '<br>')}</div>
        <div class="firmas"><div>Administrador<br>${U.esc(m.emitido_por || '')}</div><div>Recibí conforme<br>${U.esc(m.operador_nombre)}</div></div></article>`;
    const e = U.$('#editar', cont); if (e) e.onclick = () => editarMemorandum(m);
    const em = U.$('#emitir', cont);
    if (em) em.onclick = async () => { if (await U.confirmar('Emitir memorándum', `El operador lo verá en el sistema y contará en su desempeño${m.nivel === 'grave' ? ' con <b>alerta roja por falta grave</b>' : ''}. Después ya no se puede editar.`, 'Emitir')) accion(() => S.srv.emitirMemorandum(m), 'Memorándum emitido.'); };
  };

  // =============== Atrasos y faltas al turno ===============
  V.asistencia = async (cont) => {
    const admin = S.srv.esAdmin();
    const filas = await S.srv.novedades(S.srv.esGestor() ? null : yo().id);
    cont.innerHTML = `<div class="titulo-pag"><h1>Atrasos y faltas al turno</h1>${admin ? '<button class="primario" id="nuevo">Registrar</button>' : ''}</div>
      <p class="ayuda">Se cargan a mano. En el desempeño, una falta al turno cuenta como ${U.esc(String((await S.srv.desempenoConfig()).falta_equivale))} atrasos.</p>
      <section class="tarjeta">${U.tabla([{ t: 'Fecha', f: (x) => U.fecha(x.fecha) }, { t: 'Operador', k: 'operador_nombre' }, { t: 'Tipo', f: (x) => (x.tipo === 'falta' ? etiqueta('Falta al turno', 'rojo') : etiqueta('Atraso', 'amarillo')) },
        { t: 'Minutos', num: 1, f: (x) => (x.minutos == null ? '—' : x.minutos) }, { t: 'Nota', k: 'nota' }, { t: 'Registró', k: 'registrado_por', movil: false }], filas, { vacio: 'Sin registros.' })}</section>`;
    const b = U.$('#nuevo', cont);
    if (b) b.onclick = async () => {
      const ops = await operadoresActivos();
      const r = await U.dialogo({
        titulo: 'Registrar atraso o falta',
        html: `<label class="campo"><span>Operador</span><select name="op"><option value="">Elegir…</option>${ops.map((o) => `<option value="${o.id}">${U.esc(o.nombre)}</option>`).join('')}</select></label>
          <div class="fila-campos"><label class="campo"><span>Fecha</span><input type="date" name="fecha" value="${U.hoy()}"></label>
          <label class="campo"><span>Tipo</span><select name="tipo"><option value="atraso">Atraso de entrada</option><option value="falta">Falta al turno</option></select></label>
          <label class="campo"><span>Minutos de atraso</span><input type="number" name="minutos" min="0" step="1"></label></div>
          <label class="campo"><span>Nota</span><input name="nota"></label>`,
        botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Registrar', valor: true, clase: 'primario' }],
        validar: (v, d) => (!d.querySelector('[name=op]').value ? 'Elige el operador.' : null),
      });
      if (r) accion(() => S.srv.registrarNovedad({ operador: ops.find((o) => o.id === r.datos.op), fecha: r.datos.fecha, tipo: r.datos.tipo, minutos: r.datos.minutos, nota: r.datos.nota.trim() }), 'Registrado.');
    };
  };

  // =============== Contratos (administrador) ===============
  V.contratos = async (cont) => {
    const [lista, asigs, ops, todos] = await Promise.all([S.srv.contratos(), S.srv.asignaciones(), operadoresActivos(), S.db.listar('perfiles')]);
    const nombre = (id) => (todos.find((p) => p.id === id) || {}).nombre || '?';
    cont.innerHTML = `<div class="titulo-pag"><h1>Contratos</h1><button class="primario" id="nuevo">Nuevo contrato</button></div>
      <p class="ayuda">Todos los operadores de un contrato terminan en la misma fecha; cada uno tiene su fecha de inicio. Si hay un contrato modificatorio, amplía la fecha de fin. Al terminar, «Cerrar contrato» congela el ranking.</p>
      ${lista.map((c) => { const as = asigs.filter((a) => a.contrato_id === c.id); return `<section class="tarjeta"><h2>${U.esc(c.nombre)} ${c.estado === 'cerrado' ? etiqueta('Cerrado', 'gris') : etiqueta('Vigente', 'verde')}</h2>
        <p>Fecha de fin: <b>${U.fecha(c.fecha_fin)}</b></p>
        ${U.tabla([{ t: 'Operador', f: (a) => U.esc(nombre(a.operador_id)) }, { t: 'Fecha de inicio', f: (a) => U.fecha(a.fecha_inicio) }], as, { vacio: 'Sin operadores asignados.' })}
        ${c.estado === 'vigente' ? `<div class="acciones"><button data-asig="${c.id}">Agregar operador o cambiar inicio</button><button data-fin="${c.id}">Cambiar fecha de fin</button><a class="btn" href="#/desempeno/ranking?c=${c.id}">Ver ranking</a><button class="peligro" data-cerrar="${c.id}">Cerrar contrato</button></div>` : `<div class="acciones"><a class="btn" href="#/desempeno/ranking?c=${c.id}">Ver ranking congelado</a></div>`}</section>`; }).join('') || '<div class="vacio">Todavía no hay contratos.</div>'}`;
    const buscar = (id) => lista.find((c) => c.id === id);
    U.$('#nuevo', cont).onclick = async () => {
      const r = await U.dialogo({ titulo: 'Nuevo contrato', html: `<label class="campo"><span>Nombre</span><input name="nombre" value="Contrato ${new Date().getFullYear() + 1}"></label><label class="campo"><span>Fecha de fin (igual para todos)</span><input type="date" name="fin" value="${new Date().getFullYear() + 1}-12-31"></label>`,
        botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Crear', valor: true, clase: 'primario' }] });
      if (r) accion(() => S.srv.guardarContrato({ nombre: r.datos.nombre, fecha_fin: r.datos.fin }), 'Contrato creado.');
    };
    cont.addEventListener('click', async (e) => {
      const t = e.target;
      if (t.dataset.asig) {
        const r = await U.dialogo({ titulo: 'Operador en el contrato', html: `<label class="campo"><span>Operador</span><select name="op">${ops.map((o) => `<option value="${o.id}">${U.esc(o.nombre)}</option>`).join('')}</select></label><label class="campo"><span>Fecha de inicio</span><input type="date" name="inicio" value="${U.hoy()}"></label>`,
          botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Guardar', valor: true, clase: 'primario' }] });
        if (r) accion(() => S.srv.asignarOperador(t.dataset.asig, r.datos.op, r.datos.inicio), 'Guardado.');
      } else if (t.dataset.fin) {
        const c = buscar(t.dataset.fin);
        const r = await U.dialogo({ titulo: 'Cambiar fecha de fin', html: `<label class="campo"><span>Nueva fecha de fin</span><input type="date" name="fin" value="${c.fecha_fin}"></label><label class="campo"><span>Motivo (por ejemplo, contrato modificatorio)</span><input name="motivo"></label>`,
          botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Guardar', valor: true, clase: 'primario' }], validar: (v, d) => (!d.querySelector('[name=motivo]').value.trim() ? 'Escribe el motivo.' : null) });
        if (r) accion(() => S.srv.guardarContrato({ id: c.id, nombre: c.nombre, fecha_fin: r.datos.fin }, r.datos.motivo), 'Fecha de fin actualizada.');
      } else if (t.dataset.cerrar) {
        const c = buscar(t.dataset.cerrar);
        const m = await U.pedirTexto('Cerrar ' + c.nombre, 'Motivo del cierre', { ayuda: 'Se guarda el ranking tal como está hoy, con las metas y pesos actuales. Después ya no cambia.', textoBoton: 'Cerrar contrato' });
        if (m) accion(() => S.srv.cerrarContrato(c, m), 'Contrato cerrado y ranking congelado.');
      }
    });
  };

  // =============== Configuración del desempeño (administrador) ===============
  V.desempenoConfig = async (cont) => {
    const [cfg, faltas] = await Promise.all([S.srv.desempenoConfig(), S.srv.faltas()]);
    const num = (name, val, extra = '') => `<input type="number" step="any" name="${name}" value="${U.esc(String(val ?? ''))}" ${extra}>`;
    cont.innerHTML = `<div class="titulo-pag"><h1>Metas y pesos del desempeño</h1></div>
      <form class="tarjeta" id="f-cfg">
        <h2>Horario de los turnos</h2><p class="ayuda">Si el fin es menor que el inicio (turno noche), el turno termina al día siguiente. El arqueo del turno noche lleva la fecha del día en que empieza.</p>
        ${cfg.turnos.map((t, i) => `<div class="fila-campos"><label class="campo"><span>Turno</span><input name="t_nombre_${i}" value="${U.esc(t.nombre)}"></label><label class="campo"><span>Inicio</span><input type="time" name="t_ini_${i}" value="${t.inicio}"></label><label class="campo"><span>Fin</span><input type="time" name="t_fin_${i}" value="${t.fin}"></label></div>`).join('')}
        <label class="campo"><span>Minutos de plazo para enviar el arqueo después del fin del turno</span>${num('plazo_min', cfg.plazo_min, 'min="0"')}</label>
        <h2>Peso de cada grupo (%)</h2><div class="fila-campos">${Object.entries(D().GRUPOS).map(([g, t]) => `<label class="campo"><span>${t}</span>${num('g_' + g, cfg.grupos[g], 'min="0"')}</label>`).join('')}</div>
        <h2>Metas de cada variable</h2><p class="ayuda">«100 puntos con» es la meta buena y «0 puntos con» la mala; en medio el puntaje es proporcional. El peso reparte el grupo entre sus variables.</p>
        ${Object.entries(D().VARIABLES).map(([id, v]) => { const c = cfg.variables[id]; return `<div class="fila-campos"><label class="campo"><span><b>${U.esc(v.t)}</b> (${U.esc(v.u)}) · ${D().GRUPOS[c.grupo]}</span><label class="check"><input type="checkbox" name="v_act_${id}" ${c.activa ? 'checked' : ''}> Se usa</label></label>
          <label class="campo"><span>100 puntos con</span>${num('v_bueno_' + id, c.bueno)}</label><label class="campo"><span>0 puntos con</span>${num('v_malo_' + id, c.malo)}</label><label class="campo"><span>Peso en el grupo</span>${num('v_peso_' + id, c.peso, 'min="0"')}</label></div>`; }).join('')}
        <div class="fila-campos"><label class="campo"><span>Una falta al turno equivale a … atrasos</span>${num('falta_equivale', cfg.falta_equivale, 'min="0"')}</label>
          <label class="campo"><span>Puntos de falta por memorándum leve</span>${num('p_leve', cfg.puntos_nivel.leve, 'min="0"')}</label><label class="campo"><span>… y por memorándum grave</span>${num('p_grave', cfg.puntos_nivel.grave, 'min="0"')}</label></div>
        <h2>Texto modelo del memorándum</h2><p class="ayuda">Se reemplazan: {codigo} {fecha} {nombre} {cargo} {falta} {nivel} {sancion}.</p>
        <textarea name="plantilla" rows="14">${U.esc(cfg.plantilla_memorandum)}</textarea>
        <div class="acciones"><button class="primario">Guardar metas y pesos</button><button type="button" id="restaurar">Volver a los valores iniciales</button></div></form>
      <section class="tarjeta"><h2>Faltas del contrato</h2><p class="ayuda">Las que se eligen al emitir un memorándum. Desactiva las que ya no apliquen (no se borran).</p>
        ${U.tabla([{ t: 'Falta', k: 'texto' }, { t: 'Nivel', f: (f) => etiqueta(f.nivel === 'grave' ? 'Grave' : 'Leve', f.nivel === 'grave' ? 'rojo' : 'amarillo') }, { t: 'Activa', f: (f) => (f.activo ? 'Sí' : 'No') }, { t: '', f: (f) => `<button type="button" data-falta="${f.id}">Editar</button>` }], faltas)}
        <div class="acciones"><button type="button" id="nueva-falta">Agregar falta</button></div></section>`;
    const leer = (d) => {
      const c = U.copia(cfg);
      c.turnos = cfg.turnos.map((t, i) => ({ nombre: d['t_nombre_' + i].trim(), inicio: d['t_ini_' + i], fin: d['t_fin_' + i] })).filter((t) => t.nombre);
      c.plazo_min = C.n(d.plazo_min);
      Object.keys(D().GRUPOS).forEach((g) => (c.grupos[g] = C.n(d['g_' + g])));
      Object.keys(D().VARIABLES).forEach((id) => Object.assign(c.variables[id], { activa: !!d['v_act_' + id], bueno: C.n(d['v_bueno_' + id]), malo: C.n(d['v_malo_' + id]), peso: C.n(d['v_peso_' + id]) }));
      c.falta_equivale = C.n(d.falta_equivale);
      c.puntos_nivel = { leve: C.n(d.p_leve), grave: C.n(d.p_grave) };
      c.plantilla_memorandum = d.plantilla;
      const err = Object.entries(c.variables).find(([, v]) => v.activa && v.bueno === v.malo);
      if (err) throw new Error(`En «${D().VARIABLES[err[0]].t}» las dos metas no pueden ser iguales.`);
      if (!Object.values(c.grupos).some((x) => x > 0)) throw new Error('Al menos un grupo debe tener peso.');
      return c;
    };
    U.$('#f-cfg', cont).onsubmit = async (e) => {
      e.preventDefault();
      let c; try { c = leer(U.leerFormulario(e.target)); } catch (err) { U.toast(err.message, 'error'); return; }
      const m = await U.pedirTexto('Guardar metas y pesos', 'Motivo del cambio', { ayuda: 'Los rankings de contratos ya cerrados no cambian.' });
      if (m) accion(() => S.srv.guardarDesempenoConfig(c, m), 'Metas y pesos guardados.');
    };
    U.$('#restaurar', cont).onclick = async () => { const m = await U.pedirTexto('Volver a los valores iniciales', 'Motivo'); if (m) accion(() => S.srv.guardarDesempenoConfig(U.copia(D().DEFAULT_CONFIG), m), 'Valores iniciales restaurados.'); };
    const editarFalta = async (f) => {
      const r = await U.dialogo({ titulo: f ? 'Editar falta' : 'Agregar falta', html: `<label class="campo"><span>Falta</span><textarea name="texto" rows="3">${U.esc(f ? f.texto : '')}</textarea></label>
        <div class="fila-campos"><label class="campo"><span>Nivel</span><select name="nivel"><option value="leve" ${f && f.nivel === 'leve' ? 'selected' : ''}>Leve</option><option value="grave" ${f && f.nivel === 'grave' ? 'selected' : ''}>Grave</option></select></label>
        <label class="campo"><span>Orden</span><input type="number" name="orden" value="${f ? f.orden : faltas.length + 1}"></label><label class="check"><input type="checkbox" name="activo" ${!f || f.activo ? 'checked' : ''}> Activa</label></div>`,
        botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Guardar', valor: true, clase: 'primario' }] });
      if (r) accion(() => S.srv.guardarFalta({ id: f && f.id, texto: r.datos.texto, nivel: r.datos.nivel, orden: r.datos.orden, activo: r.datos.activo }), 'Falta guardada.');
    };
    U.$('#nueva-falta', cont).onclick = () => editarFalta(null);
    cont.addEventListener('click', (e) => { const id = e.target.dataset.falta; if (id) editarFalta(faltas.find((f) => f.id === id)); });
  };
})();
