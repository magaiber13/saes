/* SAES · pantallas de arqueos: registrar, detalle/revisión e historial */
(function () {
  const S = window.SAES; const U = S.u; const C = S.calc;
  const V = (S.vistas = S.vistas || {});
  const yo = () => S.db.perfil();

  S.query = () => Object.fromEntries(new URLSearchParams((location.hash.split('?')[1]) || ''));
  const borradorKey = () => 'saes_borrador_' + (yo() ? yo().id : '');

  // =============== Registrar / editar arqueo ===============
  V.arqueoForm = async (cont, id) => {
    let arq = null;
    if (id) {
      arq = await S.db.obtener('arqueos', id);
      if (!arq) throw new Error('Arqueo no encontrado.');
      if (arq.operador_id !== yo().id || !['borrador', 'enviado'].includes(arq.estado)) {
        cont.innerHTML = `<div class="aviso amarillo">Este arqueo ya no se puede editar (estado: ${U.esc(S.ESTADOS[arq.estado].t)}). Las correcciones las realiza el supervisor durante la revisión.</div><a class="btn" href="#/arqueo/${arq.id}">Ver arqueo</a>`;
        return;
      }
    }
    const productos = S.cat.productos.filter((p) => p.activo || (arq && p.id === arq.producto_id));
    let local = null;
    if (!arq) { try { local = JSON.parse(localStorage.getItem(borradorKey())); } catch (e) { local = null; } }
    const turnos = S.cat.estacion.turnos || ['Mañana', 'Tarde', 'Noche'];
    // Copia sin enviar guardada en este equipo: ya no se recupera sola (traía fecha, turno y producto viejos).
    // Se muestra y el operador decide si la continúa o empieza un arqueo nuevo.
    if (local && !(local.meta && local.datos)) local = null;
    if (local) {
      const lm = local.meta;
      const lp = S.srv.producto(lm.producto_id);
      const r = await U.dialogo({
        titulo: 'Arqueo sin terminar en este equipo',
        html: `<p>Hay un arqueo que se empezó y <b>no se envió</b>:</p>
          <p class="copia-datos"><b>${U.esc(U.fecha(lm.fecha))}</b> · Turno <b>${U.esc(lm.turno || '—')}</b> · <b>${U.esc(lp ? lp.nombre : '—')}</b></p>
          <p class="ayuda">Se guardó el ${U.esc(U.fechaHora(local.guardado))}. Si no es tu turno de ahora, elige <b>Empezar uno nuevo</b>.</p>`,
        botones: [{ texto: 'Empezar uno nuevo', valor: 'nuevo' }, { texto: 'Continuar ese arqueo', valor: 'seguir', clase: 'primario' }],
      });
      if (!r || r.valor !== 'seguir') { if (r) localStorage.removeItem(borradorKey()); local = null; }
    }
    // Arqueo nuevo: fecha de hoy; turno y producto vacíos para que el operador los elija siempre.
    const meta = arq ? { fecha: arq.fecha, turno: arq.turno, producto_id: arq.producto_id, reemplaza_a: arq.reemplaza_a || '' } : local ? local.meta : { fecha: U.hoy(), turno: '', producto_id: '', reemplaza_a: '' };
    let inicioRegistro = (arq && arq.inicio_registro) || (local && local.inicio) || new Date().toISOString();

    cont.innerHTML = `
      <div class="titulo-pag"><h1>${arq ? 'Editar arqueo' : 'Nuevo arqueo'}</h1>${arq ? U.estado(arq.estado) : ''}</div>
      ${arq && S.srv.motivoDevolucion(arq) ? `<div class="aviso rojo aviso-fuerte">↩️ <b>El supervisor te devolvió este arqueo.</b> Lo que debes corregir: ${U.esc(S.srv.motivoDevolucion(arq))}</div>` : ''}
      ${arq && arq.estado === 'enviado' ? '<div class="aviso azul">Puedes corregir este arqueo mientras el supervisor no inicie la revisión.</div>' : ''}
      <div class="pasos"><a href="#paso-turno">1 Turno</a><a href="#paso-lecturas">2 Lecturas</a><a href="#paso-cobro">3 Cobro</a><a href="#paso-guardar">4 Guardar</a></div>
      <section class="bloque" id="paso-turno">
        <h3><span class="paso">1</span> Datos del turno</h3>
        <div class="fila-campos">
          <label class="campo"><span>Operador</span><input value="${U.esc(arq ? arq.operador_nombre : yo().nombre)}" readonly></label>
          <label class="campo"><span>Reemplazo de (opcional)</span><input id="f-reemplazo" value="${U.esc(meta.reemplaza_a || '')}" placeholder="Nombre del operador reemplazado"></label>
        </div>
        <div class="fila-campos">
          <label class="campo"><span>Fecha del arqueo</span><input type="date" id="f-fecha" autocomplete="off" value="${U.esc(meta.fecha)}" max="${U.sumarDias(U.hoy(), 1)}"></label>
          <label class="campo"><span>Turno</span><select id="f-turno" autocomplete="off">${meta.turno ? '' : '<option value="" selected>— Elige tu turno —</option>'}${turnos.map((t) => `<option ${t === meta.turno ? 'selected' : ''}>${U.esc(t)}</option>`).join('')}</select></label>
          <label class="campo"><span>Producto / dispensador</span><select id="f-producto" autocomplete="off" ${arq ? 'disabled' : ''}>${meta.producto_id ? '' : '<option value="" selected>— Elige el producto —</option>'}${productos.map((p) => `<option value="${p.id}" ${p.id === meta.producto_id ? 'selected' : ''}>${U.esc(p.nombre)}</option>`).join('')}</select></label>
        </div>
        <div id="aviso-fecha"></div>
        <div class="precio-vigente ayuda" id="precio-vigente"></div>
        <div id="aviso-cierre"></div>
        <div class="ayuda" id="borrador-local"></div>
      </section>
      <div id="form-producto"></div>
      <section class="bloque" id="paso-guardar">
        <h3><span class="paso">4</span> Finalizar arqueo</h3>
        <div class="aviso rojo" id="errores" hidden></div>
        <div class="acciones">
          <button type="button" id="btn-borrador">Guardar borrador</button>
          <button type="button" class="primario" id="btn-enviar">Enviar arqueo al supervisor</button>
          ${arq && arq.estado === 'borrador' ? '<button type="button" class="peligro" id="btn-eliminar">Eliminar borrador</button>' : ''}
        </div>
        <p class="ayuda">Al enviarlo, el supervisor lo podrá revisar. Hasta que inicie la revisión todavía puedes corregirlo.</p>
      </section>
      <div class="resumen-flotante" id="flotante">
        <div><span>Esperado</span><b id="fl-esp">Bs 0,00</b></div><div><span>Recibido</span><b id="fl-rec">Bs 0,00</b></div><div><span id="fl-dif-t">Diferencia</span><b id="fl-dif">Bs 0,00</b></div>
        <a href="#paso-guardar" class="btn pequeño">Ir a guardar</a>
      </div>`;

    let form = null, prod = null, precios = null;
    const $ = (s) => cont.querySelector(s);

    function guardarLocal() {
      if (arq || !form) return;
      try { localStorage.setItem(borradorKey(), JSON.stringify({ meta: leerMeta(), producto: prod.id, datos: form.leerDatos(), precios, inicio: inicioRegistro, guardado: new Date().toISOString() })); } catch (e) { /* sin espacio */ }
      $('#borrador-local').textContent = '💾 Copia guardada en este equipo ' + new Date().toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    }
    const leerMeta = () => ({ fecha: $('#f-fecha').value, turno: $('#f-turno').value, producto_id: $('#f-producto').value, reemplaza_a: $('#f-reemplazo').value.trim() });

    // Aviso si la fecha elegida no es la de hoy (puede ser correcto, p. ej. turno noche registrado de madrugada)
    function revisarFecha() {
      const f = $('#f-fecha').value; const hoy = U.hoy();
      $('#aviso-fecha').innerHTML = f && f !== hoy ? `<div class="aviso amarillo aviso-fuerte">⚠️ La fecha del arqueo (<b>${U.esc(U.fecha(f))}</b>) <b>no es la de hoy</b> (${U.esc(U.fecha(hoy))}). Revisa que sea la correcta.</div>` : '';
    }
    // Resalta los datos del turno que faltan elegir
    function marcarFaltantes() {
      $('#f-turno').classList.toggle('falta-elegir', !$('#f-turno').value);
      $('#f-producto').classList.toggle('falta-elegir', !$('#f-producto').value);
    }

    async function cargarProducto(desdeCambio) {
      marcarFaltantes();
      if (!$('#f-producto').value) {
        prod = null; form = null; $('#precio-vigente').innerHTML = ''; $('#aviso-cierre').innerHTML = '';
        $('#form-producto').innerHTML = productos.length ? '<div class="aviso azul">Elige el <b>turno</b> y el <b>producto</b> para cargar las lecturas.</div>' : '<div class="aviso amarillo">No hay productos activos. El administrador debe activarlos en Configuración.</div>';
        return;
      }
      prod = S.srv.producto($('#f-producto').value);
      if (!prod) { $('#form-producto').innerHTML = '<div class="aviso amarillo">No hay productos activos. El administrador debe activarlos en Configuración.</div>'; return; }
      let datos = null;
      if (arq) { datos = arq.datos; precios = arq.precios; }
      else if (local && local.producto === prod.id && !desdeCambio) { datos = local.datos; precios = local.precios; }
      else { datos = {}; precios = S.srv.precioActual(prod); }
      $('#precio-vigente').innerHTML = prod.tipo === 'glp' ? `Precio usado: <b>${U.bs(precios.nac)}</b> por garrafa` : `Precio usado: nacional <b>${U.bs(precios.nac)}</b> · internacional <b>${U.bs(precios.intl)}</b>${prod.referencial ? ` · referencial <b>${U.bs(precios.ref)}</b>` : ''}`;
      form = S.FormArqueo($('#form-producto'), {
        prod, precios, datos, modo: 'operador',
        alCambiar: (r) => {
          $('#fl-esp').textContent = U.bs(r.esperado); $('#fl-rec').textContent = U.bs(r.recibido);
          $('#fl-dif-t').textContent = C.textoResultado(r.resultado);
          $('#fl-dif').textContent = U.bs(Math.abs(r.diferencia));
          $('#flotante').className = 'resumen-flotante ' + r.resultado;
          if (form) { S.hayCambios = true; guardarLocal(); }
        },
      });
      $('#aviso-cierre').innerHTML = '';
      if (!arq && !form.tieneLecturasIniciales()) await traerCierre();
      else iniAplicadas = form.leerIniciales();
    }

    let iniAplicadas = null; // lecturas iniciales tal como las dejó la carga automática
    async function traerCierre() {
      if (!form || arq) return;
      const m = leerMeta();
      const zona = $('#aviso-cierre');
      if (!m.turno) { zona.innerHTML = '<div class="aviso azul">Elige el <b>turno</b> para traer las lecturas iniciales del turno anterior.</div>'; zona.dataset.fuerte = ''; return; }
      try {
        const c = await S.db.ultimoCierre(prod.id, m.fecha, S.ordenTurno(m.turno));
        const pend = (c && c.pendientes) || [];
        let advertencia = null, html = '';
        if (pend.length) {
          const lista = pend.map((p) => `${U.fecha(p.fecha)} · ${p.turno} · ${p.operador_nombre}`).join('; ');
          advertencia = `Al registrar, el arqueo del turno anterior aún estaba en borrador (${lista}). Las lecturas iniciales se tomaron de un cierre más antiguo.`;
          html = `<div class="aviso rojo aviso-fuerte" role="alert"><b>⚠️ El turno anterior todavía no envió su arqueo</b><br>
            ${pend.map((p) => `${U.fecha(p.fecha)} · ${U.esc(p.turno)} · ${U.esc(p.operador_nombre)}`).join('<br>')}<br>
            Las lecturas iniciales ${c && !c.vacio ? `se tomaron del cierre del <b>${U.fecha(c.fecha)} · ${U.esc(c.turno)}</b>, que es más antiguo, y` : ''} pueden estar mal.
            Pide que ese arqueo se envíe y luego presiona <b>Volver a cargar</b>.
            <div class="acciones"><button type="button" id="btn-recargar-cierre">Volver a cargar datos iniciales</button></div></div>`;
        }
        form.aplicarCierre(c && !c.vacio ? c : null, advertencia);
        iniAplicadas = form.leerIniciales();
        zona.innerHTML = html;
        zona.dataset.fuerte = pend.length ? '1' : '';
        const b = $('#btn-recargar-cierre');
        if (b) b.onclick = async () => { b.disabled = true; await traerCierre(); U.toast($('#aviso-cierre').dataset.fuerte ? 'El turno anterior sigue sin enviar su arqueo.' : 'Datos iniciales actualizados.', $('#aviso-cierre').dataset.fuerte ? 'error' : 'ok'); };
      } catch (e) { console.warn(e); }
    }
    // Al cambiar fecha o turno se vuelven a buscar los datos iniciales
    async function alCambiarTurno() {
      if (!form || arq) return;
      const editadas = form.tieneLecturasIniciales() && form.leerIniciales() !== iniAplicadas;
      if (editadas && !(await U.confirmar('Datos iniciales', 'Cambiaste la fecha o el turno. ¿Reemplazar las lecturas iniciales que escribiste por el cierre anterior a ese turno?', 'Reemplazar'))) return;
      await traerCierre();
      guardarLocal();
    }

    $('#f-producto').onchange = async () => {
      if (form && S.hayCambios && !(await U.confirmar('Cambiar de producto', 'Se perderán los datos escritos para el producto actual. ¿Continuar?', 'Cambiar'))) { $('#f-producto').value = prod ? prod.id : ''; return; }
      local = null; await cargarProducto(true); S.hayCambios = false;
    };
    ['#f-fecha', '#f-turno', '#f-reemplazo'].forEach((s) => $(s).addEventListener('change', () => { S.hayCambios = true; guardarLocal(); }));
    ['#f-fecha', '#f-turno'].forEach((s) => $(s).addEventListener('change', alCambiarTurno));
    $('#f-fecha').addEventListener('change', revisarFecha);
    $('#f-turno').addEventListener('change', marcarFaltantes);

    async function guardar(enviar) {
      const m = leerMeta();
      $('#errores').hidden = true;
      const faltan = [!m.fecha && 'la fecha', !m.turno && 'el turno', (!m.producto_id || !form) && 'el producto'].filter(Boolean);
      if (faltan.length) { marcarFaltantes(); $('#errores').innerHTML = `<b>Falta elegir ${faltan.join(', ')}.</b>`; $('#errores').hidden = false; $('#paso-turno').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      const datos = form.leerDatos();
      if (enviar) {
        const r = form.calcular();
        const errores = C.validar(prod, datos, r, precios);
        if (errores.length) { $('#errores').innerHTML = '<b>No se puede enviar todavía:</b><ul>' + errores.map((x) => `<li>${U.esc(x)}</li>`).join('') + '</ul>'; $('#errores').hidden = false; $('#errores').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
        const res = r.resultado === 'cuadrado' ? 'El arqueo está cuadrado.' : r.resultado === 'tolerancia' ? `El arqueo está cuadrado, con una diferencia menor de ${U.bs(Math.abs(r.diferencia))} (dentro de la tolerancia).` : r.resultado === 'sobrante' ? `Hay un sobrante de ${U.bs(r.diferencia)}.` : `Hay un faltante de ${U.bs(-r.diferencia)}.`;
        const fuerte = !arq && $('#aviso-cierre').dataset.fuerte;
        if (!(await U.confirmar('Enviar arqueo', `<span class="copia-datos">${U.esc(prod.nombre)} · ${U.fecha(m.fecha)} · Turno ${U.esc(m.turno)}</span><br>${m.fecha !== U.hoy() ? '<span class="dif menos">⚠️ La fecha no es la de hoy.</span><br>' : ''}Esperado ${U.bs(r.esperado)} · Recibido ${U.bs(r.recibido)}<br><b>${res}</b>${fuerte ? '<br><br><span class="dif menos">⚠️ El turno anterior todavía no envió su arqueo: tus lecturas iniciales pueden estar mal. El supervisor verá esta advertencia.</span>' : ''}`, fuerte ? 'Enviar de todos modos' : 'Enviar'))) return;
      }
      const btns = [$('#btn-borrador'), $('#btn-enviar')]; btns.forEach((b) => (b.disabled = true));
      try {
        const g = await S.srv.guardarArqueo({ id: arq && arq.id, producto_id: prod.id, fecha: m.fecha, turno: m.turno, reemplaza_a: m.reemplaza_a, datos, precios, enviar, inicio_registro: inicioRegistro });
        S.hayCambios = false;
        if (!arq) localStorage.removeItem(borradorKey());
        U.toast(enviar ? 'Arqueo enviado al supervisor.' : 'Borrador guardado.');
        S.ir('arqueo/' + g.id);
      } catch (e) {
        U.toast(e.message, 'error');
      } finally { btns.forEach((b) => (b.disabled = false)); }
    }
    $('#btn-borrador').onclick = () => guardar(false);
    $('#btn-enviar').onclick = () => guardar(true);
    if ($('#btn-eliminar')) $('#btn-eliminar').onclick = async () => {
      if (!(await U.confirmar('Eliminar borrador', 'El borrador se eliminará definitivamente.', 'Eliminar', 'peligro'))) return;
      try { await S.db.eliminar('arqueos', arq.id); S.hayCambios = false; U.toast('Borrador eliminado.'); S.ir('arqueos'); } catch (e) { U.toast(e.message, 'error'); }
    };
    cont.querySelectorAll('.pasos a, #flotante a').forEach((a) => (a.onclick = (e) => { e.preventDefault(); $(a.getAttribute('href')).scrollIntoView({ behavior: 'smooth', block: 'start' }); }));

    await cargarProducto(false);
    revisarFecha();
    if (local && !arq) $('#borrador-local').textContent = 'Se recuperó la copia del ' + U.fechaHora(local.guardado) + ' guardada en este equipo.';
    S.hayCambios = !!(local && !arq);
  };

  // =============== Detalle y revisión ===============
  function detalleLecturas(a, prod) {
    const d = a.datos || {}; const r = a.calculo || C.calcular(prod, d, a.precios);
    if (prod.tipo === 'glp') {
      const g = d.glp || {}; const rg = r.glp || {};
      return `<dl class="datos col2">
        <dt>Stock total</dt><dd>${U.esc(g.stock)}</dd><dt>Inicial (llenas / vacías)</dt><dd>${U.esc(g.iniLlenas)} / ${U.esc(g.iniVacias)}</dd>
        <dt>Recepcionadas</dt><dd>${U.esc(g.recep || 0)}</dd><dt>Final (llenas / vacías)</dt><dd>${U.esc(g.finLlenas)} / ${U.esc(g.finVacias)}</dd>
        <dt>Garrafas vendidas</dt><dd><b>${U.entero(rg.vendidas)}</b> × ${U.bs(a.precios.nac)}</dd>
        <dt>Facturas</dt><dd>${rg.factIni != null ? `${rg.factIni} a ${rg.factUltima ?? '—'} · siguiente ${rg.factSiguiente}` : 'Sin dato'}</dd></dl>`;
    }
    return `${U.tabla([{ t: 'Dispensador' , k: 'disp' }, { t: 'Manguera', k: 'lado' }, { t: 'Inicial', num: 1, f: (m) => U.num(m.ini, 3) }, { t: 'Final', num: 1, f: (m) => U.num(m.fin, 3) }, { t: prod.unidad, num: 1, f: (m) => U.num(C.r3(C.n(m.fin) - C.n(m.ini)), 3) }], d.mangueras || [])}
      <dl class="datos col2">
        <dt>Total despachado</dt><dd>${U.num(r.totalUnidades, 3)} ${U.esc(prod.unidad)}</dd>
        <dt>Prepago / consumo propio / calibración / muestras ANH</dt><dd>${U.num(r.vales, 3)} / ${U.num(r.consumo || 0, 3)} / ${U.num(r.calibracion, 3)} / ${U.num(r.muestras || 0, 3)}</dd>${C.n(r.postPago) ? `<dt>Post-pago</dt><dd>${U.num(r.postPago, 3)}</dd>` : ''}
        <dt>Volumen neto</dt><dd><b>${U.num(r.neto, 3)} ${U.esc(prod.unidad)}</b></dd>
        <dt>A precio internacional</dt><dd>${U.num(r.intl, 3)}${prod.referencial ? ` · referencial ${U.num(r.refLitros, 3)}` : ''}</dd>
        <dt>Monto nacional</dt><dd>${U.bs(r.montoNac)}</dd><dt>Diferencial</dt><dd>${U.bs(r.diferencial)}</dd>
        <dt>Monto exacto / redondeo</dt><dd>${U.bs(r.montoExacto)} / ${U.bs(r.ajusteRedondeo)}</dd>
        <dt>Precios usados</dt><dd>Nac. ${U.bs(a.precios.nac)}${a.precios.intl ? ' · Intl. ' + U.bs(a.precios.intl) : ''}${prod.referencial && a.precios.ref ? ' · Ref. ' + U.bs(a.precios.ref) : ''}</dd>
      </dl>`;
  }
  function detalleCobro(a) {
    const d = a.datos || {};
    const cortes = S.DENOMS.map((dn) => ({ dn, q: Math.trunc(C.n((d.cortes || {})[dn])) })).filter((x) => x.q > 0);
    return `<div class="dos-col">
      <div>${U.tabla([{ t: 'Corte', f: (x) => 'Bs ' + (x.dn % 1 ? x.dn.toFixed(2) : x.dn) }, { t: 'Cantidad', num: 1, f: (x) => x.q }, { t: 'Importe', num: 1, f: (x) => U.bs(x.q * x.dn) }], cortes, { vacio: 'Sin efectivo registrado.', pie: ['Total', '', U.bs(a.efectivo)] })}</div>
      <div><dl class="datos">
        <dt>POS</dt><dd>${U.bs(a.pos)}${(d.posDetalle || []).length ? ` <small>(${d.posDetalle.length} cobros: ${d.posDetalle.map((v) => U.num(v)).join(' + ')})</small>` : ''}</dd>
        <dt>Total esperado</dt><dd>${U.bs(a.esperado)}</dd><dt>Total recibido</dt><dd>${U.bs(C.r2(C.n(a.efectivo) + C.n(a.pos)))}</dd>
        <dt>Resultado</dt><dd>${U.difTxt(a.diferencia)}</dd></dl></div></div>`;
  }

  V.arqueoDetalle = async (cont, id) => {
    const a = await S.db.obtener('arqueos', id);
    if (!a) throw new Error('Arqueo no encontrado o sin permiso para verlo.');
    const prod = S.srv.producto(a.producto_id) || { nombre: a.producto_id, tipo: 'liquido', unidad: 'L' };
    const gestor = S.srv.esGestor();
    const propio = a.operador_id === yo().id;
    const [auditoria, faltante, advs] = await Promise.all([
      gestor ? S.db.listar('auditoria', { eq: { tabla: 'arqueos', registro_id: a.id }, orden: [['fecha', 'asc']] }) : Promise.resolve([]),
      S.db.listar('faltantes', { eq: { arqueo_id: a.id } }).then((x) => x[0]),
      S.srv.advertencias({ arqueo_id: a.id }).catch(() => []),
    ]);
    const avisos = C.compararConCierre(prod, a.datos);
    const tReg = U.minutos(a.inicio_registro, a.enviado_en), tRev = U.minutos(a.revision_inicio, a.revisado_en);
    const enRevision = gestor && a.estado === 'en_revision';

    cont.innerHTML = `
      <div class="titulo-pag"><h1>${U.esc(prod.nombre)} · ${U.fecha(a.fecha)} · ${U.esc(a.turno)}</h1>${U.estado((a.estado === 'faltante_pendiente' && S.srv.estadoVistaFaltante(faltante)) || a.estado)}</div>
      <section class="tarjeta">
        <dl class="datos col2">
          <dt>Operador</dt><dd>${U.esc(a.operador_nombre)}${a.reemplaza_a ? ` <small>(reemplazo de ${U.esc(a.reemplaza_a)})</small>` : ''}</dd>
          <dt>Enviado</dt><dd>${a.enviado_en ? U.fechaHora(a.enviado_en) : '—'}${tReg != null ? ` <small>(registro: ${U.durTxt(tReg)})</small>` : ''}</dd>
          <dt>Revisor</dt><dd>${U.esc(a.revisor_nombre || '—')}${a.revisado_en ? ' · ' + U.fechaHora(a.revisado_en) : ''}${tRev != null ? ` <small>(revisión: ${U.durTxt(tRev)})</small>` : ''}</dd>
          <dt>Resultado</dt><dd>${U.difTxt(a.diferencia)}</dd>
          ${a.justificacion ? `<dt>Observación del operador</dt><dd>${U.esc(a.justificacion)}</dd>` : ''}
          ${a.datos && a.datos.derivarA && !faltante ? `<dt>Derivación indicada</dt><dd>El operador indica que el faltante es de <b>${U.esc(a.datos.derivarANombre || 'otro operador')}</b>. Motivo: ${U.esc(a.datos.derivarMotivo || '—')}<br><small>Se aplicará al registrar el faltante.</small></dd>` : ''}
          ${a.observacion_supervisor ? `<dt>Observación del supervisor</dt><dd>${U.esc(a.observacion_supervisor)}</dd>` : ''}
          ${faltante ? `<dt>Faltante</dt><dd>${U.bs(faltante.monto)} · pagado ${U.bs(faltante.pagado)}${C.n(faltante.derivado) ? ' · derivado ' + U.bs(faltante.derivado) : ''} ${U.estado(faltante.estado)} <a href="#/faltantes">ver</a>${(faltante.derivaciones || []).map((d) => `<div class="nota-derivacion salida">↦ ${U.bs(d.monto)} derivado a <b>${U.esc(d.a_operador)}</b> por ${U.esc(d.por || '—')}${d.fecha ? ' el ' + U.fecha(String(d.fecha).slice(0, 10)) : ''}<br>Motivo: ${U.esc(d.motivo)}</div>`).join('')}</dd>` : ''}
          ${advs.length ? `<dt>Advertencias</dt><dd>${advs.map((x) => `<a href="#/advertencias?id=${x.id}">${U.esc(x.codigo)}</a> ${U.esc(x.tipo_texto)}${x.estado === 'anulada' ? ' <small>(anulada)</small>' : ''}`).join('<br>')}</dd>` : ''}
          ${a.deposito_id ? `<dt>Depósito</dt><dd><a href="#/deposito/${a.deposito_id}">Ver depósito</a></dd>` : ''}
        </dl>
        ${S.srv.motivoDevolucion(a) ? `<div class="aviso rojo">↩️ <b>Devuelto al operador.</b> Qué debe corregir: ${U.esc(S.srv.motivoDevolucion(a))}</div>` : ''}
        ${avisos.length ? `<div class="aviso amarillo"><b>Lecturas iniciales distintas al cierre anterior:</b><br>${avisos.map(U.esc).join('<br>')}</div>` : ''}
        <div class="acciones no-imprimir" id="acciones"></div>
      </section>
      <div id="zona-revision"></div>
      <div id="zona-lectura">
        <section class="tarjeta"><h2>${prod.tipo === 'glp' ? 'Stock y ventas' : 'Lecturas y ventas'}</h2>${detalleLecturas(a, prod)}</section>
        <section class="tarjeta"><h2>Efectivo y POS</h2>${detalleCobro(a)}</section>
      </div>
      ${gestor ? `<section class="tarjeta"><h2>Historial de cambios</h2>${tablaAuditoria(auditoria)}</section>` : ''}`;

    const acc = U.$('#acciones', cont);
    const boton = (t, cls, fn) => { const b = document.createElement('button'); b.textContent = t; if (cls) b.className = cls; b.onclick = fn; acc.appendChild(b); return b; };
    if (propio && ['borrador', 'enviado'].includes(a.estado)) boton(a.estado === 'borrador' ? 'Continuar borrador' : 'Corregir arqueo', 'primario', () => S.ir('arqueo/editar/' + a.id));
    if (gestor && a.estado === 'enviado') boton('Iniciar revisión', 'primario', async () => {
      try { await S.srv.iniciarRevision(a); U.toast('Revisión iniciada. El operador ya no puede modificar el arqueo.'); S.mostrar(); } catch (e) { U.toast(e.message, 'error'); }
    });
    if (S.srv.esAdmin() && faltante && faltante.estado === 'pendiente') boton('Llamada de atención', '', () => S.ir('faltantes'));
    if (S.srv.esAdmin() && ['aprobado', 'faltante_pendiente'].includes(a.estado) && !a.deposito_id) {
      const b = boton('Corregir arqueo (administrador)', '', () => { b.disabled = true; pintarCorreccion(U.$('#zona-revision', cont), a, prod, faltante, () => (b.disabled = false)); });
    }
    if (S.srv.esAdmin() && a.estado !== 'borrador' && S.emitirAdvertencia) boton('Emitir advertencia', '', () => S.emitirAdvertencia({ arqueo: a }));
    boton('Imprimir', '', () => window.print());

    if (enRevision) pintarRevision(U.$('#zona-revision', cont), a, prod);
  };

  // =============== Corrección del administrador (arqueo ya revisado) ===============
  // El arqueo completo: fecha, turno, lecturas, vales, calibración, internacional, billetes, POS y precios
  // (Magaiber, 2026-12-16). El operador y el producto no cambian.
  function pintarCorreccion(zona, a, prod, faltante, alCerrar) {
    const turnos = (S.cat.estacion.turnos || ['Mañana', 'Tarde', 'Noche']).slice();
    if (!turnos.includes(a.turno)) turnos.push(a.turno);
    const glp = prod.tipo === 'glp';
    const disps = glp ? [] : (prod.dispensadores || []).filter((d) => d.mangueras.length === 2);
    zona.innerHTML = `
      <section class="tarjeta revision" id="correccion-admin">
        <h2>Corregir arqueo (administrador)</h2>
        <p class="ayuda">Para arreglar un arqueo ya revisado: fecha o turno equivocados, lecturas, vales, calibración, litros a precio internacional, billetes, POS o precios. Si cambia la diferencia, el faltante del operador se ajusta solo. El motivo queda en el historial de cambios.</p>
        <div class="fila-campos">
          <label class="campo"><span>Fecha del arqueo</span><input type="date" id="co-fecha" value="${U.esc(a.fecha)}" max="${U.sumarDias(U.hoy(), 1)}"></label>
          <label class="campo"><span>Turno</span><select id="co-turno">${turnos.map((t) => `<option ${t === a.turno ? 'selected' : ''}>${U.esc(t)}</option>`).join('')}</select></label>
        </div>
        ${disps.length ? `<div class="acciones">${disps.map((d) => `<button type="button" class="pequeño" data-intercambiar="${U.esc(d.id)}">Intercambiar lados del dispensador ${U.esc(d.id)} ⇄</button>`).join('')}</div>` : ''}
        <div id="co-form"></div>
        <div id="co-comparar"></div>
        <label class="campo"><span>Motivo de la corrección (obligatorio)</span><textarea id="co-motivo" rows="2" placeholder="Ej: sumó mal los cobros POS; el total real de los vouchers es Bs 1.250,00"></textarea></label>
        <div class="aviso rojo" id="co-error" hidden></div>
        <div class="acciones"><button type="button" id="co-cancelar">Cancelar</button><button type="button" class="primario" id="co-guardar">Guardar corrección</button></div>
      </section>`;
    U.$('#zona-lectura').hidden = true;
    const $ = (s) => zona.querySelector(s);
    const antes = a.calculo || C.calcular(prod, a.datos || {}, a.precios);
    const quien = U.esc(a.operador_nombre);
    const textoPlan = (p) => ({
      crear: `Ahora hay faltante: se registrará un faltante de <b>${U.bs(p.monto)}</b> a ${quien} y el arqueo quedará con faltante pendiente.`,
      reactivar: `Ahora hay faltante: el faltante anulado de ${quien} vuelve a quedar pendiente por <b>${U.bs(p.monto)}</b>.`,
      ajustar: faltante ? `El faltante de ${quien} pasa de ${U.bs(faltante.monto)} a <b>${U.bs(p.monto)}</b>.` : '',
      anular: faltante ? `Ya no hay faltante: el faltante de ${U.bs(faltante.monto)} de ${quien} se anula y el arqueo queda aprobado.` : '',
      bloqueado: p.error ? U.esc(p.error) : '',
      nada: 'La diferencia del arqueo cambia, pero no hay faltante que registrar ni ajustar.',
    })[p.accion];
    let ultimo = null;
    const comparar = (r) => {
      ultimo = r;
      const u = glp ? 'garrafas' : prod.unidad;
      const cant = (x) => (glp ? U.entero((x.glp || {}).vendidas) : U.num(x.neto, 3));
      const recibido = (x) => C.r2(C.n(x.efectivo) + C.n(x.pos));
      const cambiaDif = Math.abs(C.n(r.diferencia) - C.n(a.diferencia)) > 0.005;
      const plan = S.srv.planFaltanteCorreccion(faltante, r.diferencia);
      const el = $('#co-comparar');
      if (el) el.innerHTML = `<table class="tabla"><thead><tr><th></th><th class="num">Antes</th><th class="num">Después</th></tr></thead><tbody>
          <tr><td>Vendido (${U.esc(u)})</td><td class="num">${cant(antes)}</td><td class="num">${cant(r)}</td></tr>
          <tr><td>Esperado</td><td class="num">${U.bs(a.esperado)}</td><td class="num">${U.bs(r.esperado)}</td></tr>
          <tr><td>Efectivo</td><td class="num">${U.bs(a.efectivo)}</td><td class="num">${U.bs(r.efectivo)}</td></tr>
          <tr><td>POS</td><td class="num">${U.bs(a.pos)}</td><td class="num">${U.bs(r.pos)}</td></tr>
          <tr><td>Recibido</td><td class="num">${U.bs(recibido(a))}</td><td class="num">${U.bs(recibido(r))}</td></tr>
          <tr><td>Resultado</td><td class="num">${U.difTxt(a.diferencia)}</td><td class="num">${U.difTxt(r.diferencia)}</td></tr></tbody></table>
        ${cambiaDif || plan.accion !== 'nada' ? `<div class="aviso ${plan.accion === 'bloqueado' ? 'rojo' : 'amarillo'}">⚠️ ${textoPlan(plan)}</div>` : ''}`;
      return plan;
    };
    const form = S.FormArqueo($('#co-form'), { prod, precios: a.precios, datos: a.datos, modo: 'correccion', operadorId: a.operador_id, alCambiar: (r) => comparar(r) });
    form.calcular();
    zona.querySelectorAll('[data-intercambiar]').forEach((b) => (b.onclick = () => {
      const d = disps.find((x) => x.id === b.dataset.intercambiar);
      const [l1, l2] = d.mangueras;
      ['ini', 'fin'].forEach((k) => {
        const e1 = zona.querySelector(`[data-m="${d.id}|${l1}|${k}"]`), e2 = zona.querySelector(`[data-m="${d.id}|${l2}|${k}"]`);
        [e1.value, e2.value] = [e2.value, e1.value];
      });
      form.calcular();
    }));
    $('#co-cancelar').onclick = () => { zona.innerHTML = ''; U.$('#zona-lectura').hidden = false; if (alCerrar) alCerrar(); };
    $('#co-guardar').onclick = async () => {
      const err = $('#co-error'); err.hidden = true;
      const fecha = $('#co-fecha').value, turno = $('#co-turno').value, motivo = $('#co-motivo').value.trim();
      const datos = form.leerDatos(), precios = form.leerPrecios();
      const r = C.calcular(prod, datos, precios);
      const plan = comparar(r);
      const errores = C.validar(prod, { ...datos, justificacion: datos.justificacion || 'corrección' }, r, precios);
      const problemas = [!fecha && 'Indica la fecha.', !motivo && 'Escribe el motivo de la corrección.', ...errores, plan.accion === 'bloqueado' && plan.error].filter(Boolean);
      const cambioDatos = JSON.stringify(datos) !== JSON.stringify(a.datos || {}) || JSON.stringify(precios) !== JSON.stringify(a.precios || {});
      if (fecha === a.fecha && turno === a.turno && !cambioDatos) problemas.push('No cambiaste nada.');
      if (problemas.length) { err.innerHTML = problemas.map(U.esc).join('<br>'); err.hidden = false; return; }
      const cambios = [fecha !== a.fecha && `Fecha: ${U.fecha(a.fecha)} → <b>${U.fecha(fecha)}</b>`, turno !== a.turno && `Turno: ${U.esc(a.turno)} → <b>${U.esc(turno)}</b>`,
        Math.abs(C.n(r.pos) - C.n(a.pos)) > 0.005 && `POS: ${U.bs(a.pos)} → <b>${U.bs(r.pos)}</b>`,
        Math.abs(C.n(r.efectivo) - C.n(a.efectivo)) > 0.005 && `Efectivo: ${U.bs(a.efectivo)} → <b>${U.bs(r.efectivo)}</b>`,
        Math.abs(C.n(r.esperado) - C.n(a.esperado)) > 0.005 && `Esperado: ${U.bs(a.esperado)} → <b>${U.bs(r.esperado)}</b>`,
        `Resultado: ${U.difTxt(a.diferencia)} → <b>${U.difTxt(r.diferencia)}</b>`,
        plan.accion !== 'nada' && textoPlan(plan)].filter(Boolean);
      if (!(await U.confirmar('Guardar corrección', cambios.join('<br>') + '<br><br>Motivo: ' + U.esc(motivo), 'Guardar corrección', 'primario'))) return;
      $('#co-guardar').disabled = true;
      try {
        await S.srv.corregirArqueoAdmin(a, { fecha, turno, datos, precios, motivo });
        U.toast('Arqueo corregido. El cambio quedó en el historial.');
        S.mostrar();
      } catch (e) { err.textContent = e.message; err.hidden = false; $('#co-guardar').disabled = false; }
    };
    zona.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function pintarRevision(zona, a, prod) {
    zona.innerHTML = `
      <section class="tarjeta revision">
        <h2>Revisión del supervisor</h2>
        <p class="ayuda">Cuenta el efectivo y compara con lo declarado. Puedes corregir cualquier dato del arqueo, también la fecha y el turno. Si corriges algo, escribe el motivo: queda en el historial de cambios y, si fue un error del operador, cuenta en su desempeño. Si el operador entrega el faltante en este momento, agrégalo al conteo de efectivo y aprueba.</p>
        <div class="fila-campos">
          <label class="campo"><span>Fecha del arqueo</span><input type="date" id="rev-fecha" value="${U.esc(a.fecha)}" max="${U.sumarDias(U.hoy(), 1)}"></label>
          <label class="campo"><span>Turno</span><select id="rev-turno">${(() => { const ts = (S.cat.estacion.turnos || ['Mañana', 'Tarde', 'Noche']).slice(); if (!ts.includes(a.turno)) ts.push(a.turno); return ts.map((t) => `<option ${t === a.turno ? 'selected' : ''}>${U.esc(t)}</option>`).join(''); })()}</select></label>
        </div>
        <div id="form-revision"></div>
        <label class="campo"><span>Observación del supervisor</span><textarea id="obs-sup" rows="2">${U.esc(a.observacion_supervisor || '')}</textarea></label>
        <div class="resultado-arqueo" id="rev-res"></div>
        <div class="acciones">
          <button id="rev-guardar">Guardar correcciones</button>
          <button id="rev-aprobar" class="primario">Aprobar arqueo</button>
          <button id="rev-faltante" class="peligro">Registrar faltante pendiente</button>
          <button id="rev-devolver">Devolver al operador</button>
        </div>
      </section>
      <button type="button" class="rev-flotante no-imprimir" id="rev-flotante" title="Ir a los botones de la revisión">
        <span><small>Esperado</small><b id="rf-esp"></b></span><span><small id="rf-txt"></small><b id="rf-dif"></b></span><span class="rf-ir">Acciones ↓</span>
      </button>`;
    U.$('#zona-lectura').hidden = true;
    let original = null;
    let ultimo = null;
    const form = S.FormArqueo(U.$('#form-revision', zona), {
      prod, precios: a.precios, datos: a.datos, modo: 'revision', operadorId: a.operador_id,
      alCambiar: (r) => {
        ultimo = r;
        const el = U.$('#rev-res', zona);
        if (!el) return;
        el.className = 'resultado-arqueo ' + r.resultado;
        el.innerHTML = `<div><span>Esperado</span><b>${U.bs(r.esperado)}</b></div><div><span>Recibido</span><b>${U.bs(r.recibido)}</b></div><div class="res-dif"><span>${C.textoResultado(r.resultado)}</span><b>${U.bs(Math.abs(r.diferencia))}</b></div>`;
        const fl = U.$('#rev-flotante', zona);
        if (fl) { fl.className = 'rev-flotante no-imprimir ' + r.resultado; U.$('#rf-esp', fl).textContent = U.bs(r.esperado); U.$('#rf-txt', fl).textContent = C.textoResultado(r.resultado); U.$('#rf-dif', fl).textContent = U.bs(Math.abs(r.diferencia)); }
        const ap = U.$('#rev-aprobar', zona), fa = U.$('#rev-faltante', zona);
        if (ap) { ap.disabled = r.resultado === 'faltante'; ap.title = r.resultado === 'faltante' ? 'Con faltante no se puede aprobar: regulariza o registra el faltante pendiente.' : ''; }
        if (fa) fa.disabled = r.resultado !== 'faltante';
      },
    });
    form.calcular();
    const meta = () => ({ fecha: U.$('#rev-fecha', zona).value, turno: U.$('#rev-turno', zona).value });
    const foto = () => JSON.stringify({ d: form.leerDatos(), p: form.leerPrecios(), m: meta() });
    original = foto();

    const cambio = () => foto() !== original;
    // Motivo de la corrección. Si fue un error del operador, cuenta en su desempeño (Magaiber, 2026-12-16):
    // el motivo lleva «Corrección del supervisor:» y la base suma 1 en arqueos.correcciones_revision.
    async function motivoSiCambio(base) {
      if (!cambio()) return base;
      const r = await U.dialogo({
        titulo: 'Motivo de la corrección',
        html: `<label class="campo"><span>Explica qué corregiste y por qué (queda en la auditoría)</span><textarea name="texto" rows="3"></textarea></label>
          <label class="check"><input type="checkbox" name="error" checked> Fue un error del operador (cuenta en su desempeño)</label>
          <p class="ayuda">Desmárcalo si no fue culpa del operador, por ejemplo si te entregó en este momento el dinero que faltaba o si corriges un precio mal cargado.</p>`,
        botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Aceptar', valor: true, clase: 'primario' }],
        validar: (v, d) => (!d.querySelector('[name=texto]').value.trim() ? 'Escribe el motivo.' : null),
      });
      if (!r) return null;
      const m = r.datos.texto.trim();
      const etiqueta = r.datos.error ? 'Corrección del supervisor: ' : 'Corrección en revisión: ';
      return base ? base + ' · ' + etiqueta + m : etiqueta + m;
    }
    async function ejecutar(accion, base, confirmar) {
      const datos = form.leerDatos(); const precios = form.leerPrecios();
      const r = C.calcular(prod, datos, precios);
      const err = C.validar(prod, { ...datos, justificacion: datos.justificacion || 'revisión' }, r, precios);
      if (accion !== 'guardar' && err.length) { U.toast(err.join(' '), 'error'); return; }
      const { fecha, turno } = meta();
      if (!fecha) { U.toast('Indica la fecha del arqueo.', 'error'); return; }
      if (confirmar && !(await U.confirmar(confirmar.t, confirmar.x(r), confirmar.b, confirmar.c))) return;
      const motivo = await motivoSiCambio(base);
      if (motivo === null) return;
      if (accion === 'guardar' && !motivo) { U.toast('No hay cambios que guardar.'); return; }
      const cambios = { datos, precios, fecha, turno, observacion: U.$('#obs-sup', zona).value.trim(), motivo };
      try {
        if (accion === 'aprobar') await S.srv.aprobar(a, cambios);
        else if (accion === 'faltante') {
          const act = await S.srv.registrarFaltante(a, cambios);
          if (act.errorDerivar) U.toast('Faltante registrado, pero no se pudo derivar: ' + act.errorDerivar + ' Derívalo desde Historial de faltantes.', 'error');
          else U.toast(act.derivadoA ? 'Faltante registrado y derivado a ' + act.derivadoA + '.' : 'Arqueo registrado con faltante pendiente.');
          S.mostrar(); return;
        }
        else await S.srv.guardarRevision(a, cambios);
        U.toast(accion === 'aprobar' ? 'Arqueo aprobado.' : 'Correcciones guardadas.');
        S.mostrar();
      } catch (e) { U.toast(e.message, 'error'); }
    }
    U.$('#rev-flotante', zona).onclick = () => U.$('#rev-res', zona).scrollIntoView({ behavior: 'smooth', block: 'start' });
    U.$('#rev-guardar', zona).onclick = () => ejecutar('guardar', '');
    U.$('#rev-aprobar', zona).onclick = () => ejecutar('aprobar', 'Arqueo aprobado', { t: 'Aprobar arqueo', x: (r) => `Esperado ${U.bs(r.esperado)} · Recibido ${U.bs(r.recibido)}.<br>Una vez aprobado, el arqueo queda bloqueado y no se puede corregir.`, b: 'Aprobar', c: 'primario' });
    U.$('#rev-faltante', zona).onclick = () => ejecutar('faltante', 'Faltante pendiente registrado', { t: 'Registrar faltante pendiente', x: (r) => `El operador no entregó ${U.bs(-r.diferencia)}.<br>El arqueo quedará bloqueado con faltante pendiente y se incluirá en el historial de faltantes.`, b: 'Registrar faltante', c: 'peligro' });
    U.$('#rev-devolver', zona).onclick = async () => {
      if (cambio()) { U.toast('Primero guarda o descarta tus correcciones.', 'error'); return; }
      const m = await U.pedirTexto('Devolver al operador', 'Indica qué debe corregir el operador');
      if (!m) return;
      try { await S.srv.devolver(a, m); U.toast('Arqueo devuelto al operador.'); S.mostrar(); } catch (e) { U.toast(e.message, 'error'); }
    };
  }

  // Tabla de cambios (auditoría) mostrando solo los campos que cambiaron
  const IGNORAR = ['updated_at', 'motivo_cambio', 'calculo', 'created_at', 'revisor_id'];
  function plano(o, pre = '', out = {}) {
    if (o && typeof o === 'object' && !Array.isArray(o)) { for (const k of Object.keys(o)) { if (!pre && IGNORAR.includes(k)) continue; plano(o[k], pre ? pre + '.' + k : k, out); } }
    else if (Array.isArray(o)) { if (o.length && typeof o[0] === 'object') o.forEach((x, i) => plano(x, `${pre}[${i}]`, out)); else out[pre] = o.join(', '); }
    else out[pre] = o;
    return out;
  }
  S.cambiosAuditoria = (fila) => {
    if (fila.accion === 'INSERT') return 'Registro creado';
    if (fila.accion === 'DELETE') return 'Registro eliminado';
    const a = plano(fila.antes || {}), d = plano(fila.despues || {});
    const claves = Array.from(new Set([...Object.keys(a), ...Object.keys(d)])).filter((k) => String(a[k] ?? '') !== String(d[k] ?? ''));
    if (!claves.length) return 'Sin cambios de datos';
    return claves.slice(0, 12).map((k) => `<div><code>${U.esc(k)}</code>: ${U.esc(a[k] ?? '—')} → <b>${U.esc(d[k] ?? '—')}</b></div>`).join('') + (claves.length > 12 ? `<div>… y ${claves.length - 12} campos más</div>` : '');
  };
  function tablaAuditoria(filas) {
    return U.tabla([{ t: 'Fecha', f: (x) => U.fechaHora(x.fecha) }, { t: 'Usuario', k: 'usuario_nombre' }, { t: 'Motivo', k: 'motivo' }, { t: 'Cambios', ancho: 1, f: (x) => `<div class="cambios">${S.cambiosAuditoria(x)}</div>` }], filas, { vacio: 'Sin cambios registrados.', apilar: true });
  }
  S.tablaAuditoria = tablaAuditoria;

  // =============== Historial de arqueos ===============
  V.arqueos = async (cont) => {
    const q = S.query();
    const gestor = S.srv.esGestor();
    const f = { desde: q.desde || U.sumarDias(U.hoy(), -30), hasta: q.hasta || U.hoy(), producto: q.producto || '', estado: q.estado || '', operador: q.operador || '' };
    const ops = gestor ? await S.db.listar('perfiles', { orden: [['nombre', 'asc']] }) : [];
    cont.innerHTML = `
      <div class="titulo-pag"><h1>Historial de arqueos</h1></div>
      <form class="filtros tarjeta" id="filtros">
        <label class="campo"><span>Desde</span><input type="date" name="desde" value="${f.desde}"></label>
        <label class="campo"><span>Hasta</span><input type="date" name="hasta" value="${f.hasta}"></label>
        <label class="campo"><span>Producto</span><select name="producto"><option value="">Todos</option>${S.cat.productos.map((p) => `<option value="${p.id}" ${f.producto === p.id ? 'selected' : ''}>${U.esc(p.nombre)}</option>`).join('')}</select></label>
        <label class="campo"><span>Estado</span><select name="estado"><option value="">Todos</option>${['borrador', 'enviado', 'en_revision', 'aprobado', 'faltante_pendiente', 'incluido_deposito'].map((e) => `<option value="${e}" ${f.estado === e ? 'selected' : ''}>${S.ESTADOS[e].t}</option>`).join('')}</select></label>
        ${gestor ? `<label class="campo"><span>Operador</span><select name="operador"><option value="">Todos</option>${ops.map((o) => `<option value="${o.id}" ${f.operador === o.id ? 'selected' : ''}>${U.esc(o.nombre)}</option>`).join('')}</select></label>` : ''}
        <button class="primario">Buscar</button>
      </form>
      <div id="res"></div>`;
    U.$('#filtros', cont).onsubmit = (e) => { e.preventDefault(); const d = U.leerFormulario(e.target); S.ir('arqueos?' + new URLSearchParams(Object.fromEntries(Object.entries(d).filter(([, v]) => v))).toString()); };
    const filtro = { desde: { fecha: f.desde }, hasta: { fecha: f.hasta }, eq: {}, orden: [['fecha', 'desc'], ['turno_orden', 'desc'], ['producto_id', 'asc']] };
    if (f.producto) filtro.eq.producto_id = f.producto;
    if (f.estado) filtro.eq.estado = f.estado;
    if (f.operador) filtro.eq.operador_id = f.operador;
    const filas = await S.db.listar('arqueos', filtro);
    await S.srv.marcarFaltantesSaldados(filas).catch(() => {});
    const suma = (k) => filas.reduce((s, a) => s + C.n(a[k]), 0);
    const cols = [
      { t: 'Fecha', f: (a) => U.fecha(a.fecha) }, { t: 'Turno', k: 'turno' }, { t: 'Producto', f: (a) => U.esc(S.srv.nombreProducto(a.producto_id)) },
      ...(gestor ? [{ t: 'Operador', k: 'operador_nombre' }] : []),
      { t: 'Esperado', num: 1, f: (a) => U.bs(a.esperado) }, { t: 'Efectivo', num: 1, movil: false, f: (a) => U.bs(a.efectivo) }, { t: 'POS', num: 1, movil: false, f: (a) => U.bs(a.pos) },
      { t: 'Resultado', f: (a) => U.difTxt(a.diferencia) }, { t: 'Estado', f: (a) => U.estado(S.srv.estadoArqueo(a)) },
    ];
    const pie = ['Total ' + filas.length, '', '', ...(gestor ? [''] : []), U.bs(suma('esperado')), U.bs(suma('efectivo')), U.bs(suma('pos')), U.bs(suma('diferencia')), ''];
    U.$('#res', cont).innerHTML = `<div class="acciones derecha"><button id="exp">Exportar a Excel</button></div>` + U.tabla(cols, filas.map((a) => ({ ...a, _attr: `data-ir="arqueo/${a.id}" class="clic"` })), { vacio: 'No hay arqueos con esos filtros.', pie });
    S.activarFilasClic(cont);
    U.$('#exp', cont).onclick = () => U.exportarExcel(`SAES_arqueos_${f.desde}_${f.hasta}.xlsx`, [{
      nombre: 'Arqueos',
      filas: [['Fecha', 'Turno', 'Producto', 'Operador', 'Reemplazo de', 'Volumen', 'Vales', 'Consumo propio', 'Venta nacional', 'Diferencial', 'Esperado', 'Efectivo', 'POS', 'Diferencia', 'Estado', 'Revisor', 'Observación operador', 'Observación supervisor'],
        ...filas.map((a) => [a.fecha, a.turno, S.srv.nombreProducto(a.producto_id), a.operador_nombre, a.reemplaza_a || '', C.n(a.volumen), C.n((a.calculo || {}).vales), C.n((a.calculo || {}).consumo), C.r2(C.n(a.esperado) - C.n(a.diferencial)), C.n(a.diferencial), C.n(a.esperado), C.n(a.efectivo), C.n(a.pos), C.n(a.diferencia), S.ESTADOS[S.srv.estadoArqueo(a)].t, a.revisor_nombre || '', a.justificacion || '', a.observacion_supervisor || ''])],
    }]);
  };
})();
