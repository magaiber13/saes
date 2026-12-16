/* SAES · formulario del arqueo (lecturas, GLP, POS, efectivo).
   Interfaz basada en el prototipo Operador V13. Se usa para registrar (operador)
   y para corregir durante la revisión (supervisor). */
(function () {
  const S = window.SAES; const U = S.u; const C = S.calc;

  const BCB_SERIE_B = {
    10: [[77100001, 77550000], [78000001, 78450000], [78900001, 96350000], [96350001, 96500000], [96800001, 97250000], [98150001, 98600000], [104900001, 105350000], [105350001, 105800000], [106700001, 107150000], [107600001, 108050000], [108050001, 108500000], [109400001, 109850000]],
    20: [[87280145, 91646549], [96650001, 97100000], [99800001, 100250000], [100250001, 100700000], [109250001, 109700000], [110600001, 111050000], [111050001, 111500000], [111950001, 112400000], [112400001, 112850000], [112850001, 113300000], [114200001, 114650000], [114650001, 115100000], [115100001, 115550000], [118700001, 119150000], [119150001, 119600000], [120500001, 120950000]],
    50: [[67250001, 67700000], [69050001, 69500000], [69500001, 69950000], [69950001, 70400000], [70400001, 70850000], [70850001, 71300000], [76310012, 85139995], [86400001, 86850000], [90900001, 91350000], [91800001, 92250000]],
  };
  S.verificarSerieB = (corte, serie) => {
    const limpio = String(serie || '').replace(/\D/g, '');
    if (limpio.length !== 9) return { ok: null, texto: 'Serie incompleta: la Serie B debe tener exactamente 9 dígitos, incluidos los ceros iniciales. No se puede verificar este billete.' };
    const n = Number(limpio);
    const obs = (BCB_SERIE_B[corte] || []).some(([a, b]) => n >= a && n <= b);
    return obs ? { ok: false, texto: 'BILLETE OBSERVADO — no válido según los rangos publicados por el BCB. No lo recibas.' } : { ok: true, texto: 'Billete bien: la serie no está en los rangos observados por el BCB.' };
  };

  // Verificador de billetes Serie B en ventana propia (como en el Supervisor V9)
  S.abrirVerificador = () => {
    let d = document.getElementById('bcb-dialogo');
    if (!d) {
      d = document.createElement('dialog');
      d.id = 'bcb-dialogo'; d.className = 'dialogo bcb-panel';
      d.setAttribute('aria-labelledby', 'bcb-titulo');
      d.innerHTML = `<div class="bcb-cabeza"><h2 id="bcb-titulo">Verificador de billetes Serie B</h2><button type="button" class="pequeño" data-bcb-cerrar>✕ Cerrar</button></div>
        <p class="ayuda">Consulta local de rangos de Serie B publicados por el BCB. Comprueba también el billete físico.</p>
        <div class="bcb-grilla">
          <div><span class="bcb-etq">Corte del billete</span><div class="bcb-cortes">${[10, 20, 50].map((c) => `<button type="button" class="bcb-corte" data-bcb="${c}">Bs ${c}</button>`).join('')}</div></div>
          <div><label class="bcb-etq" for="bcb-serie">Número de serie</label>
            <div class="bcb-fila"><input type="text" inputmode="numeric" autocomplete="off" id="bcb-serie" maxlength="9" placeholder="Ej: 077100001"><button type="button" class="primario" data-bcb-verificar>Verificar</button></div>
            <div class="bcb-largo" id="bcb-largo">Escribe los 9 dígitos, incluidos los ceros iniciales.</div>
          </div>
        </div>
        <div class="bcb-res" id="bcb-res"><span class="bcb-ico">💵</span><div><b>Selecciona el corte e ingresa la serie.</b></div></div>
        <div class="bcb-pie"><a href="https://www.bcb.gob.bo/?q=node/238714" target="_blank" rel="noopener">Verificar en BCB ↗</a><button type="button" data-bcb-otro>Revisar otro billete</button></div>`;
      document.body.appendChild(d);
      let corte = null;
      const inp = d.querySelector('#bcb-serie'), res = d.querySelector('#bcb-res'), largo = d.querySelector('#bcb-largo');
      const ICO = { bien: '✓', mal: '✕', alerta: '!' };
      const poner = (t, c, nota) => { res.className = 'bcb-res' + (c ? ' ' + c : ''); res.innerHTML = `<span class="bcb-ico" aria-hidden="true">${ICO[c] || '💵'}</span><div><b>${U.esc(t)}</b>${nota ? `<small>${U.esc(nota)}</small>` : ''}</div>`; };
      const contar = () => { const n = inp.value.length; largo.textContent = n < 9 ? `${n}/9 dígitos · faltan ${9 - n} dígito(s) para completar la serie.` : '9/9 dígitos · listo para verificar.'; largo.classList.toggle('listo', n === 9); };
      const verificar = () => {
        if (!corte) { poner('Selecciona primero el corte: Bs 10, Bs 20 o Bs 50.', 'alerta'); return; }
        const r = S.verificarSerieB(corte, inp.value);
        if (r.ok === null) poner('Serie incompleta', 'alerta', `Escribiste ${inp.value.length} de 9 dígitos. Escribe la serie completa, incluidos los ceros iniciales.`);
        else if (r.ok) poner(r.texto, 'bien', 'Revisa también las medidas de seguridad del billete físico.');
        else poner(r.texto, 'mal', `Bs ${corte} · serie ${inp.value}`);
      };
      inp.addEventListener('input', () => { inp.value = inp.value.replace(/\D/g, '').slice(0, 9); contar(); });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); verificar(); } });
      d.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (e.target === d) { d.close(); return; }
        if (!b) return;
        if (b.dataset.bcb) { corte = Number(b.dataset.bcb); d.querySelectorAll('[data-bcb]').forEach((x) => x.classList.toggle('activo', x === b)); inp.focus(); }
        else if (b.hasAttribute('data-bcb-verificar')) verificar();
        else if (b.hasAttribute('data-bcb-cerrar')) d.close();
        else if (b.hasAttribute('data-bcb-otro')) { inp.value = ''; contar(); poner('Selecciona el corte e ingresa el número de serie.'); inp.focus(); }
      });
    }
    d.showModal();
    setTimeout(() => d.querySelector('#bcb-serie').focus(), 50);
  };

  const val = (v) => (v === null || v === undefined ? '' : U.esc(v));
  const denomTxt = (d) => (d % 1 ? d.toFixed(2) : String(d));

  S.FormArqueo = function (cont, { prod, precios, datos, modo = 'operador', operadorId, alCambiar }) {
    datos = U.copia(datos) || {};
    precios = { ...precios };
    const liquido = prod.tipo !== 'glp';
    const unidadPal = prod.unidad === 'L' ? 'Litros' : prod.unidad;
    datos.cortes = datos.cortes || {};
    datos.posDetalle = datos.posDetalle || [];
    let modoPos = !datos.posDetalle.length && C.n(datos.pos) > 0 ? 'total' : 'suma'; // por defecto "Sumar cobros"; "total" solo si se guardó así

    if (liquido && !(datos.mangueras && datos.mangueras.length)) {
      datos.mangueras = [];
      (prod.dispensadores || []).forEach((d) => d.mangueras.forEach((l) => datos.mangueras.push({ disp: d.id, lado: l, ini: '', fin: '' })));
    }

    const preciosHtml = modo === 'revision' || modo === 'correccion' ? `
      <section class="bloque">
        <h3>Precios usados en este arqueo</h3>
        <p class="ayuda">Se guardaron al crear el arqueo. Cámbialos solo si el precio registrado era incorrecto; el cambio queda en la auditoría.</p>
        <div class="fila-campos">
          <label class="campo"><span>Nacional (Bs)</span><input type="text" data-num autocomplete="off" enterkeyhint="next" step="0.01" min="0.01" inputmode="decimal" data-p="nac" value="${val(precios.nac)}"></label>
          ${liquido ? `<label class="campo"><span>Internacional (Bs)</span><input type="text" data-num autocomplete="off" enterkeyhint="next" step="0.01" min="0.01" inputmode="decimal" data-p="intl" value="${val(precios.intl)}"></label>` : ''}
          ${prod.referencial ? `<label class="campo"><span>Referencial (Bs)</span><input type="text" data-num autocomplete="off" enterkeyhint="next" step="0.01" min="0.01" inputmode="decimal" data-p="ref" value="${val(precios.ref)}"></label>` : ''}
        </div>
      </section>` : '';

    // Casillas de litros: Prepago, Consumo propio, Calibración y Precio internacional siempre;
    // Post-pago, Muestras ANH y Precio referencial solo cuando hay (botón "+ Agregar") — pedido de Magaiber, 2026-12-16
    const OPC = ['post_pago', 'muestras', 'refLitros'];
    const campoLitros = (k, titulo, ayuda, opcional) => {
      const oculto = opcional && C.n(datos[k]) === 0;
      return `<label class="campo${opcional ? ' opc' : ''}" ${oculto ? 'hidden' : ''}><span>${titulo}</span><input type="text" data-num autocomplete="off" enterkeyhint="next" step="0.001" min="0" inputmode="decimal" data-k="${k}" value="${val(datos[k] ?? 0)}" title="${ayuda}"></label>`;
    };
    const lecturasHtml = liquido ? `
      ${(prod.dispensadores || []).map((d) => `
        <div class="dispensador"><div class="dispensador-titulo">Dispensador ${U.esc(d.id)}</div>
          <div class="mangueras">${d.mangueras.map((l) => { const m = datos.mangueras.find((x) => x.disp === d.id && x.lado === l) || {}; return `
            <div class="manguera">
              <div class="manguera-titulo">Manguera ${U.esc(l)}</div>
              <div class="fila-campos">
                <label class="campo"><span>Lectura inicial</span><input type="text" data-num autocomplete="off" enterkeyhint="next" step="0.001" inputmode="decimal" data-m="${d.id}|${l}|ini" value="${val(m.ini)}"></label>
                <label class="campo"><span>Lectura final</span><input type="text" data-num autocomplete="off" enterkeyhint="next" step="0.001" inputmode="decimal" data-m="${d.id}|${l}|fin" value="${val(m.fin)}"></label>
              </div>
              <div class="manguera-res" data-r="m-${d.id}-${l}">0,000 ${U.esc(prod.unidad)}</div>
            </div>`; }).join('')}</div>
        </div>`).join('')}
      <div class="fila-campos">
        ${campoLitros('vales', 'Prepago', 'Litros despachados con vales de prepago')}
        ${campoLitros('consumo', 'Consumo propio', 'Vales de consumo propio de la estación')}
        ${prod.calibracion ? campoLitros('calibracion', 'Calibración', 'Litros de calibración / pruebas de manguera') : ''}
        ${campoLitros('intl', 'Precio internacional', 'Litros vendidos a precio internacional')}
        ${campoLitros('post_pago', 'Post-pago', 'Litros despachados a post-pago (no se cobran en efectivo)', true)}
        ${campoLitros('muestras', 'Muestras ANH', 'Muestras que se lleva la ANH para control de calidad', true)}
        ${prod.referencial ? campoLitros('refLitros', 'Precio referencial', 'Litros vendidos a precio referencial', true) : ''}
      </div>
      <button type="button" class="enlace" data-agregar-opc ${OPC.every((k) => C.n(datos[k]) !== 0 || (k === 'refLitros' && !prod.referencial)) ? 'hidden' : ''}>+ Agregar post-pago, muestras ANH${prod.referencial ? ' o precio referencial' : ''}</button>
      <div class="lectura-resumen">
        <div><span>Total despachado</span><b data-r="total"></b></div>
        <div><span>Volumen neto ${prod.calibracion ? '(menos prepago, consumo propio, calibración, muestras y post-pago)' : '(menos prepago, consumo propio, muestras y post-pago)'}</span><b data-r="neto"></b></div>
        <div><span>Monto a precio nacional</span><b data-r="nac"></b></div>
        <div><span>Diferencial precio internacional</span><b data-r="dif"></b></div>
        ${prod.referencial ? '<div><span>Diferencial precio referencial</span><b data-r="ref"></b></div>' : ''}
        <div class="destacado"><span>Total a cobrar <small data-r="exacto"></small></span><b data-r="esperado"></b></div>
      </div>` : `
      <div class="fila-campos">
        <label class="campo destacado-glp"><span>Stock total de garrafas</span><input type="text" data-num autocomplete="off" enterkeyhint="next" min="1" step="1" inputmode="numeric" data-g="stock" value="${val(datos.glp && datos.glp.stock)}" placeholder="Ej: 400"></label>
      </div>
      <div class="sub-bloque"><h4>Saldo inicial</h4><div class="fila-campos">
        <label class="campo"><span>Llenas</span><input type="text" data-num autocomplete="off" enterkeyhint="next" min="0" step="1" inputmode="numeric" data-g="iniLlenas" value="${val(datos.glp ? datos.glp.iniLlenas : 0)}"></label>
        <label class="campo"><span>Vacías</span><input type="text" data-num autocomplete="off" enterkeyhint="next" min="0" step="1" inputmode="numeric" data-g="iniVacias" value="${val(datos.glp ? datos.glp.iniVacias : 0)}"></label>
      </div><div class="estado-stock" data-r="stock-ini"></div></div>
      <div class="fila-campos"><label class="campo"><span>Garrafas llenas recepcionadas</span><input type="text" data-num autocomplete="off" enterkeyhint="next" min="0" step="1" inputmode="numeric" data-g="recep" value="${val(datos.glp ? datos.glp.recep : 0)}"></label></div>
      <div class="sub-bloque"><h4>Saldo final</h4><div class="fila-campos">
        <label class="campo"><span>Llenas</span><input type="text" data-num autocomplete="off" enterkeyhint="next" min="0" step="1" inputmode="numeric" data-g="finLlenas" value="${val(datos.glp ? datos.glp.finLlenas : 0)}"></label>
        <label class="campo"><span>Vacías</span><input type="text" data-num autocomplete="off" enterkeyhint="next" min="0" step="1" inputmode="numeric" data-g="finVacias" value="${val(datos.glp ? datos.glp.finVacias : 0)}"></label>
      </div><div class="estado-stock" data-r="stock-fin"></div></div>
      <div class="lectura-resumen">
        <div><span>Garrafas vendidas</span><b data-r="vendidas"></b></div>
        <div class="destacado"><span>Total a cobrar <small data-r="glp-formula"></small></span><b data-r="esperado"></b></div>
      </div>
      <div class="sub-bloque"><h4>Control de facturas</h4><div class="fila-campos">
        <label class="campo"><span>N.º de factura inicial</span><input type="text" data-num autocomplete="off" enterkeyhint="next" min="1" step="1" inputmode="numeric" data-g="factIni" value="${val(datos.glp && datos.glp.factIni)}"></label>
        <label class="campo"><span>Factura final</span><input type="text" readonly data-r="fact-ultima"></label>
        <label class="campo"><span>Siguiente factura</span><input type="text" readonly data-r="fact-sig"></label>
      </div></div>`;

    cont.innerHTML = `
      ${preciosHtml}
      <section class="bloque" id="paso-lecturas">
        <h3><span class="paso">2</span> ${liquido ? 'Lecturas del producto' : 'Stock y ventas de garrafas'}</h3>
        <div class="origen-lecturas ayuda" data-r="origen"></div>
        ${lecturasHtml}
      </section>
      <section class="bloque" id="paso-cobro">
        <h3><span class="paso">3</span> Conteo y medios de cobro</h3>
        <div class="acciones"><button type="button" class="bcb-abrir" data-bcb-abrir>💵 Verificar billete Serie B</button></div>
        <div class="sub-bloque">
          <h4>Pago con tarjeta / POS</h4>
          <div class="segmentado"><button type="button" data-posmodo="total">Ya tengo el total</button><button type="button" data-posmodo="suma">Sumar cobros</button></div>
          <label class="campo"><span>Ventas cobradas por POS (Bs)</span><input type="text" data-num autocomplete="off" enterkeyhint="next" step="0.01" min="0" inputmode="decimal" data-k="pos" value="${val(datos.pos ?? 0)}"></label>
          <div data-pos-suma hidden>
            <div class="fila-campos"><label class="campo"><span>Nuevo cobro (Bs)</span><input type="text" data-num autocomplete="off" enterkeyhint="next" step="0.01" min="0.01" inputmode="decimal" data-pos-nuevo placeholder="0,00"></label><button type="button" data-pos-agregar>Agregar</button></div>
            <div class="lista-pos" data-pos-lista></div>
          </div>
        </div>
        <div class="sub-bloque">
          <h4>Conteo de efectivo</h4>
          <div class="grilla-cortes">${S.DENOMS.map((d) => `
            <label class="corte-item"><span>Bs ${denomTxt(d)}</span><input type="text" data-num autocomplete="off" enterkeyhint="next" min="0" step="1" inputmode="numeric" data-c="${d}" value="${val(datos.cortes[d] ?? 0)}" aria-label="Cantidad de Bs ${denomTxt(d)}"><small data-r="c-${d}">Bs 0,00</small></label>`).join('')}
          </div>
          <div class="total-efectivo"><span>Total en efectivo</span><b data-r="efectivo"></b></div>
        </div>
        <div class="resultado-arqueo" data-r="resultado-caja">
          <div><span>Total esperado</span><b data-r="esperado2"></b></div>
          <div><span>Total recibido</span><b data-r="recibido"></b></div>
          <div class="res-dif"><span data-r="res-texto">Resultado</span><b data-r="diferencia"></b></div>
        </div>
        <div class="aviso rojo" data-r="aviso-faltante" hidden><b>Faltante:</b> escribe el motivo antes de enviar.</div>
        <label class="campo"><span>Observación del operador / motivo del faltante</span><textarea rows="2" data-k="justificacion" ${modo === 'revision' ? '' : ''}>${val(datos.justificacion)}</textarea></label>
        <div class="bloque-derivar" data-r="bloque-derivar" hidden>
          <label class="campo"><span>¿El faltante corresponde a otro operador?</span><select data-k="derivarA"><option value="">No, el faltante es mío</option>${datos.derivarA ? `<option value="${val(datos.derivarA)}" selected>${val(datos.derivarANombre || 'Operador elegido')}</option>` : ''}</select></label>
          <div data-r="derivar-detalle" hidden>
            <label class="campo"><span>Motivo de la derivación (obligatorio)</span><textarea rows="2" data-k="derivarMotivo" placeholder="Ej: la venta de la manguera 2 la cobró Juan">${val(datos.derivarMotivo)}</textarea></label>
            <p class="ayuda">Cuando el supervisor registre el faltante, pasará directo a ese operador con este motivo. Él verá quién se lo derivó y por qué.</p>
          </div>
        </div>
        <div class="aviso amarillo" data-r="avisos-cierre" hidden></div>
      </section>`;

    const $ = (s) => cont.querySelector(s);
    const $$ = (s) => Array.from(cont.querySelectorAll(s));

    // Operadores a los que se puede derivar el faltante (activos, menos el dueño del arqueo)
    const dueño = operadorId || (S.db.perfil() || {}).id;
    S.db.listar('perfiles', { orden: [['nombre', 'asc']] }).then((ps) => {
      const sel = $('[data-k="derivarA"]'); if (!sel) return;
      const actual = sel.value;
      const ops = ps.filter((p) => p.activo && p.rol === 'operador' && p.id !== dueño);
      sel.innerHTML = '<option value="">No, el faltante es mío</option>' + ops.map((p) => `<option value="${val(p.id)}">${val(p.nombre)}</option>`).join('')
        + (actual && !ops.some((p) => p.id === actual) ? `<option value="${val(actual)}">${val(datos.derivarANombre || 'Operador elegido')}</option>` : '');
      sel.value = actual;
    }).catch(() => { /* sin lista: se deja solo "No" */ });

    function pintarPos() {
      $$('[data-posmodo]').forEach((b) => b.classList.toggle('activo', b.dataset.posmodo === modoPos));
      $('[data-pos-suma]').hidden = modoPos !== 'suma';
      const inp = $('[data-k=pos]');
      inp.readOnly = modoPos === 'suma';
      if (modoPos === 'suma') {
        $('[data-pos-lista]').innerHTML = datos.posDetalle.length
          ? datos.posDetalle.map((v, i) => `<div class="pos-item"><span>Cobro ${i + 1}</span><b>${U.bs(v)}</b><button type="button" class="enlace" data-pos-quitar="${i}">Quitar</button></div>`).join('')
          : '<div class="ayuda">Aún no agregaste cobros.</div>';
        inp.value = C.sumaPos(datos.posDetalle).toFixed(2);
      }
    }

    // Valor de un campo: en los numéricos la coma decimal (teclado del iPhone en
    // español) se guarda como punto, igual que antes con los campos de tipo número.
    const vc = (el) => (el.hasAttribute('data-num') ? el.value.replace(',', '.') : el.value);
    function leer() {
      const d = { ...datos };
      $$('[data-k]').forEach((el) => (d[el.dataset.k] = vc(el)));
      if (liquido) {
        const vm = (sel, def) => { const el = $(sel); return el ? vc(el) : def; };
        d.mangueras = datos.mangueras.map((m) => ({ ...m, ini: vm(`[data-m="${m.disp}|${m.lado}|ini"]`, m.ini), fin: vm(`[data-m="${m.disp}|${m.lado}|fin"]`, m.fin) }));
      } else {
        d.glp = {};
        $$('[data-g]').forEach((el) => (d.glp[el.dataset.g] = vc(el)));
      }
      d.cortes = {};
      $$('[data-c]').forEach((el) => (d.cortes[el.dataset.c] = Math.max(0, Math.trunc(C.n(el.value)))));
      d.posDetalle = modoPos === 'suma' ? datos.posDetalle.slice() : [];
      const sd = $('[data-k="derivarA"]');
      d.derivarANombre = d.derivarA && sd && sd.selectedOptions[0] ? sd.selectedOptions[0].textContent : '';
      if (!d.derivarA) { d.derivarA = ''; d.derivarMotivo = ''; d.derivarANombre = ''; }
      return d;
    }
    function leerPrecios() {
      const p = { ...precios };
      $$('[data-p]').forEach((el) => (p[el.dataset.p] = el.value === '' ? null : C.r2(C.n(vc(el)))));
      return p;
    }

    function recalcular() {
      const d = leer(); const p = leerPrecios();
      const r = C.calcular(prod, d, p);
      const set = (k, t) => { const el = $(`[data-r="${k}"]`); if (el) { if ('value' in el && el.tagName === 'INPUT') el.value = t; else el.textContent = t; } };
      if (liquido) {
        r.mangueras.forEach((m) => { const el = $(`[data-r="m-${m.disp}-${m.lado}"]`); if (el) { el.textContent = (m.invalida ? '⚠ Final menor que inicial' : U.num(m.litros, 3) + ' ' + prod.unidad); el.classList.toggle('mal', m.invalida); } });
        set('total', U.num(r.totalUnidades, 3) + ' ' + prod.unidad);
        set('neto', U.num(r.neto, 3) + ' ' + prod.unidad);
        set('nac', U.bs(r.montoNac));
        set('dif', U.bs(r.montoDif));
        set('ref', U.bs(r.refAjuste));
        set('exacto', `(exacto ${U.bs(r.montoExacto)} · redondeo ${U.bs(r.ajusteRedondeo)})`);
      } else {
        const g = r.glp;
        const est = (k, total, dif) => {
          const el = $(`[data-r="${k}"]`);
          el.className = 'estado-stock' + (g.stock ? (dif === 0 ? ' bien' : ' mal') : '');
          el.textContent = `Total: ${total}` + (!g.stock ? ' · ingresa el stock total' : dif === 0 ? ' · ✓ stock correcto' : dif < 0 ? ` · ⚠ faltan ${-dif}` : ` · ⚠ sobran ${dif}`);
        };
        est('stock-ini', g.totalIni, g.difIni);
        est('stock-fin', g.totalFin, g.difFin);
        set('vendidas', U.entero(g.vendidas) + (g.negativas ? ' ⚠ llenas finales superan las disponibles' : ''));
        set('glp-formula', `(${g.vendidas} × ${U.bs(p.nac)})`);
        set('fact-ultima', g.factUltima ?? '');
        set('fact-sig', g.factSiguiente ?? '');
      }
      set('esperado', U.bs(r.esperado));
      set('esperado2', U.bs(r.esperado));
      S.DENOMS.forEach((dn) => { const el = $(`[data-r="c-${dn}"]`); const q = Math.max(0, Math.trunc(C.n(d.cortes[dn]))); el.textContent = U.bs(q * dn); el.classList.toggle('con-valor', q > 0); });
      set('efectivo', U.bs(r.efectivo));
      set('recibido', U.bs(r.recibido));
      set('res-texto', r.resultado === 'cuadrado' ? 'Arqueo cuadrado' : r.resultado === 'tolerancia' ? 'Cuadrado (diferencia menor)' : r.resultado === 'sobrante' ? 'Sobrante' : 'Faltante');
      set('diferencia', U.bs(Math.abs(r.diferencia)));
      $('[data-r="resultado-caja"]').className = 'resultado-arqueo ' + r.resultado;
      $('[data-r="aviso-faltante"]').hidden = modo === 'correccion' || !(r.resultado === 'faltante' && !String(d.justificacion || '').trim());
      $('[data-r="bloque-derivar"]').hidden = r.resultado !== 'faltante' || modo === 'correccion'; // en la corrección del admin el faltante se ajusta solo
      $('[data-r="derivar-detalle"]').hidden = !(r.resultado === 'faltante' && d.derivarA);
      const avisos = C.compararConCierre(prod, d);
      const av = $('[data-r="avisos-cierre"]');
      av.hidden = !avisos.length;
      av.innerHTML = avisos.length ? '<b>Las lecturas iniciales no coinciden con el cierre anterior:</b><br>' + avisos.map(U.esc).join('<br>') : '';
      if (alCambiar) alCambiar(r, d);
      return r;
    }

    // ----- Eventos -----
    cont.addEventListener('input', (e) => {
      if (e.target.matches('[data-num]')) limpiarNumero(e.target);
      if (e.target.matches('[data-pos-nuevo]')) return;
      recalcular();
    });
    cont.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || !cont.contains(b)) return;
      if (b.hasAttribute('data-agregar-opc')) { $$('.campo.opc').forEach((el) => (el.hidden = false)); b.hidden = true; const f = $('.campo.opc input'); if (f) f.focus(); return; }
      if (b.dataset.posmodo) {
        if (b.dataset.posmodo === 'total' && datos.posDetalle.length) { datos.posDetalle = []; }
        if (b.dataset.posmodo === 'suma' && !datos.posDetalle.length && C.n($('[data-k=pos]').value) > 0) datos.posDetalle = [C.r2(C.n($('[data-k=pos]').value))];
        modoPos = b.dataset.posmodo; pintarPos(); recalcular();
        if (modoPos === 'suma') $('[data-pos-nuevo]').focus();
      } else if (b.hasAttribute('data-pos-agregar')) agregarPos();
      else if (b.dataset.posQuitar !== undefined) { datos.posDetalle.splice(Number(b.dataset.posQuitar), 1); pintarPos(); recalcular(); }
      else if (b.hasAttribute('data-bcb-abrir')) S.abrirVerificador();
    });
    cont.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      if (e.target.matches('[data-pos-nuevo]')) { e.preventDefault(); agregarPos(); return; }
      // Enter / "Siguiente" del teclado del celular: pasa al siguiente campo numérico
      if (e.target.matches('[data-num]')) { e.preventDefault(); siguienteCampo(e.target); }
    });
    // Deja solo dígitos y, en los campos con decimales, una sola coma o punto.
    function limpiarNumero(el) {
      const dec = el.getAttribute('inputmode') === 'decimal';
      const v = String(el.value);
      let limpio = v.replace(dec ? /[^\d.,]/g : /\D/g, '');
      if (dec) { const i = limpio.search(/[.,]/); if (i >= 0) limpio = limpio.slice(0, i + 1) + limpio.slice(i + 1).replace(/[.,]/g, ''); }
      if (limpio !== v) el.value = limpio;
    }
    function siguienteCampo(el) {
      const lista = $$('[data-num]').filter((x) => !x.readOnly && !x.disabled && x.offsetParent !== null && !x.matches('[data-pos-nuevo]'));
      const sig = lista[lista.indexOf(el) + 1];
      if (sig) sig.focus(); else el.blur();
    }
    function agregarPos() {
      const inp = $('[data-pos-nuevo]'); const v = C.n(inp.value);
      if (!(v > 0) || !C.dosDecimales(v)) { U.toast('Escribe un importe mayor que cero con hasta dos decimales.', 'error'); inp.focus(); return; }
      datos.posDetalle.unshift(C.r2(v)); inp.value = ''; pintarPos(); recalcular(); inp.focus();
    }

    function leerIniciales() {
      return JSON.stringify(liquido ? $$('[data-m$="|ini"]').map((el) => el.value) : ['stock', 'iniLlenas', 'iniVacias', 'factIni'].map((k) => ($(`[data-g="${k}"]`) || {}).value));
    }
    function limpiarIniciales() {
      if (liquido) $$('[data-m$="|ini"]').forEach((el) => (el.value = ''));
      else ['stock', 'iniLlenas', 'iniVacias', 'factIni'].forEach((k) => { const el = $(`[data-g="${k}"]`); if (el) el.value = ''; });
    }
    // c = cierre anterior (o null); advertencia = texto si el turno anterior no está completo
    function aplicarCierre(c, advertencia) {
      if (!c) { limpiarIniciales(); datos.cierreAnterior = null; mostrarOrigen(); recalcular(); return false; }
      if (liquido) {
        limpiarIniciales();
        let aplicado = false;
        (c.mangueras || []).forEach((m) => {
          const el = $(`[data-m="${m.disp}|${m.lado}|ini"]`);
          if (el && m.fin !== '' && m.fin != null) { el.value = m.fin; aplicado = true; }
        });
        if (!aplicado) return false;
      } else {
        if (!c.glp) return false;
        const g = c.glp;
        const setG = (k, v) => { const el = $(`[data-g="${k}"]`); if (el && v !== undefined && v !== null && v !== '') el.value = v; };
        setG('stock', g.stock); setG('iniLlenas', g.finLlenas); setG('iniVacias', g.finVacias); setG('factIni', c.fact_siguiente);
      }
      datos.cierreAnterior = { fecha: c.fecha, turno: c.turno, operador: c.operador_nombre, mangueras: c.mangueras || null, glp: c.glp || null, advertencia: advertencia || null };
      mostrarOrigen();
      recalcular();
      return true;
    }
    function mostrarOrigen() {
      const c = datos.cierreAnterior;
      if (modo === 'correccion') { $('[data-r="origen"]').textContent = ''; return; }
      $('[data-r="origen"]').textContent = c ? `Lecturas iniciales tomadas del cierre del ${U.fecha(c.fecha)} · ${c.turno} · ${c.operador}.` : 'Sin cierre anterior registrado para este producto: escribe las lecturas iniciales.';
    }

    mostrarOrigen();
    pintarPos();
    const r0 = recalcular();
    return {
      leerDatos: leer,
      leerPrecios,
      calcular: recalcular,
      aplicarCierre,
      leerIniciales,
      tieneLecturasIniciales: () => (liquido ? $$('[data-m$="|ini"]').some((el) => el.value !== '') : !!($('[data-g=stock]') || {}).value),
      primero: r0,
    };
  };
})();
