/* SAES · utilidades generales de la interfaz */
(function () {
  const S = (window.SAES = window.SAES || {});
  const U = (S.u = {});

  U.$ = (sel, root = document) => root.querySelector(sel);
  U.$$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  U.esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  U.bs = (v) => 'Bs ' + Number(v || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  U.num = (v, dec = 2) => Number(v || 0).toLocaleString('es-BO', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  U.entero = (v) => Number(v || 0).toLocaleString('es-BO', { maximumFractionDigits: 0 });

  U.hoy = () => U.iso(new Date());
  U.iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  U.sumarDias = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return U.iso(d); };
  U.diasEntre = (desde, hasta) => { const out = []; let d = desde; let guard = 0; while (d <= hasta && guard++ < 400) { out.push(d); d = U.sumarDias(d, 1); } return out; };
  U.fecha = (iso) => (iso ? String(iso).slice(8, 10) + '/' + String(iso).slice(5, 7) + '/' + String(iso).slice(0, 4) : '');
  U.fechaHora = (ts) => (ts ? new Date(ts).toLocaleString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
  U.fechaLarga = (iso) => { if (!iso) return ''; const d = new Date(String(iso).slice(0, 10) + 'T12:00:00'); return d.toLocaleDateString('es-BO', { day: 'numeric', month: 'long', year: 'numeric' }); };
  U.minutos = (desde, hasta) => { if (!desde || !hasta) return null; const m = (new Date(hasta) - new Date(desde)) / 60000; return m >= 0 && m < 24 * 60 ? m : null; };
  U.durTxt = (m) => (m == null ? '—' : m < 1 ? '< 1 min' : Math.round(m) + ' min');

  U.uuid = () => {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16); });
  };

  U.copia = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));

  // ---------- Avisos ----------
  U.toast = (msg, tipo = 'ok') => {
    let zona = U.$('#toasts');
    if (!zona) { zona = document.createElement('div'); zona.id = 'toasts'; document.body.appendChild(zona); }
    const t = document.createElement('div');
    t.className = 'toast ' + tipo;
    t.setAttribute('role', tipo === 'error' ? 'alert' : 'status');
    t.textContent = msg;
    zona.appendChild(t);
    setTimeout(() => t.classList.add('fuera'), tipo === 'error' ? 6000 : 3500);
    setTimeout(() => t.remove(), tipo === 'error' ? 6600 : 4100);
  };

  // ---------- Diálogos ----------
  // botones: [{texto, valor, clase}] ; devuelve una promesa con el valor del botón (o null)
  U.dialogo = ({ titulo, html, botones, ancho, alAbrir, validar }) =>
    new Promise((resolve) => {
      const d = document.createElement('dialog');
      d.className = 'dialogo' + (ancho ? ' ancho' : '');
      d.innerHTML = `<form method="dialog"><h2>${U.esc(titulo)}</h2><div class="dialogo-cuerpo">${html || ''}</div>
        <div class="dialogo-botones">${(botones || [{ texto: 'Cerrar', valor: null }])
          .map((b, i) => `<button type="${b.valor === null ? 'button' : 'submit'}" data-i="${i}" class="${b.clase || ''}">${U.esc(b.texto)}</button>`)
          .join('')}</div></form>`;
      document.body.appendChild(d);
      let valor = null;
      const bs = botones || [{ texto: 'Cerrar', valor: null }];
      d.querySelectorAll('.dialogo-botones button').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          const b = bs[Number(btn.dataset.i)];
          if (b.valor === null) { d.close(); return; }
          if (validar) {
            const err = validar(b.valor, d);
            if (err) { e.preventDefault(); U.toast(err, 'error'); return; }
          }
          valor = b.valor;
        });
      });
      d.addEventListener('close', () => { resolve(valor === null ? null : { valor, dialogo: d, datos: U.leerFormulario(d) }); setTimeout(() => d.remove(), 50); });
      d.showModal();
      if (alAbrir) alAbrir(d);
      const primero = d.querySelector('input,select,textarea');
      if (primero) primero.focus();
    });

  U.leerFormulario = (root) => {
    const o = {};
    root.querySelectorAll('[name]').forEach((el) => {
      if (el.type === 'checkbox') o[el.name] = el.checked;
      else o[el.name] = el.value;
    });
    return o;
  };

  U.confirmar = async (titulo, texto, textoBoton = 'Confirmar', clase = 'primario') => {
    const r = await U.dialogo({ titulo, html: `<p>${texto}</p>`, botones: [{ texto: 'Cancelar', valor: null }, { texto: textoBoton, valor: true, clase }] });
    return !!r;
  };

  U.pedirTexto = async (titulo, etiqueta, { obligatorio = true, valor = '', ayuda = '', textoBoton = 'Aceptar' } = {}) => {
    const r = await U.dialogo({
      titulo,
      html: `<label class="campo"><span>${U.esc(etiqueta)}</span><textarea name="texto" rows="3">${U.esc(valor)}</textarea></label>${ayuda ? `<p class="ayuda">${ayuda}</p>` : ''}`,
      botones: [{ texto: 'Cancelar', valor: null }, { texto: textoBoton, valor: true, clase: 'primario' }],
      validar: (v, d) => (obligatorio && !d.querySelector('[name=texto]').value.trim() ? 'Este dato es obligatorio.' : null),
    });
    return r ? r.datos.texto.trim() : null;
  };

  // ---------- Etiquetas ----------
  U.estado = (estado) => {
    const e = S.ESTADOS[estado] || { t: estado, c: 'gris' };
    return `<span class="etiqueta ${e.c}">${U.esc(e.t)}</span>`;
  };
  U.difTxt = (d) => {
    const v = Number(d || 0);
    if (Math.abs(v) < 0.005) return `<span class="dif cero">Cuadrado</span>`;
    if (S.calc && S.calc.clasificar(v) === 'tolerancia') return `<span class="dif cero" title="Diferencia dentro de la tolerancia">Cuadrado <small>(${v > 0 ? '+' : '−'}${U.bs(Math.abs(v))})</small></span>`;
    return v > 0 ? `<span class="dif mas">Sobrante ${U.bs(v)}</span>` : `<span class="dif menos">Faltante ${U.bs(-v)}</span>`;
  };

  // ---------- Exportar a Excel ----------
  U.exportarExcel = (archivo, hojas) => {
    if (!window.XLSX) { U.toast('No se encontró la librería de Excel.', 'error'); return; }
    const wb = XLSX.utils.book_new();
    hojas.forEach((h) => {
      const ws = XLSX.utils.aoa_to_sheet(h.filas);
      ws['!cols'] = (h.filas[0] || []).map((_, i) => ({ wch: Math.min(45, Math.max(10, ...h.filas.map((f) => String(f[i] ?? '').length + 2))) }));
      XLSX.utils.book_append_sheet(wb, ws, h.nombre.slice(0, 31));
    });
    XLSX.writeFile(wb, archivo);
  };

  // Tabla HTML simple a partir de columnas
  // En el celular, las tablas de 5 columnas o más (o con apilar: true) se muestran como tarjetas:
  // cada celda lleva su título en data-l. Columna con movil: false se oculta en el celular; ancho: true ocupa toda la tarjeta.
  U.tabla = (cols, filas, { vacio = 'Sin registros.', pie = null, clase = '', apilar = cols.length >= 5 } = {}) => {
    if (!filas.length) return `<div class="vacio">${U.esc(vacio)}</div>`;
    const cls = (c) => [c && c.num ? 'num' : '', c && c.movil === false ? 'oc-movil' : '', c && c.ancho ? 'td-ancho' : ''].filter(Boolean).join(' ');
    return `<div class="tabla-scroll"><table class="tabla ${apilar ? 'apilar' : ''} ${clase}"><thead><tr>${cols.map((c) => `<th class="${c.num ? 'num' : ''}">${U.esc(c.t)}</th>`).join('')}</tr></thead>
      <tbody>${filas.map((f) => `<tr${f._attr ? ' ' + f._attr : ''}>${cols.map((c) => `<td class="${cls(c)}" data-l="${U.esc(c.t)}">${c.f ? c.f(f) : U.esc(f[c.k])}</td>`).join('')}</tr>`).join('')}</tbody>
      ${pie ? `<tfoot><tr>${pie.map((p, i) => `<td class="${cls(cols[i])}" data-l="${i > 0 && p != null && p !== '' && cols[i] ? U.esc(cols[i].t) : ''}">${p ?? ''}</td>`).join('')}</tr></tfoot>` : ''}</table></div>`;
  };

  U.cargando = (cont, texto = 'Cargando…') => { cont.innerHTML = `<div class="cargando"><span class="giro"></span>${U.esc(texto)}</div>`; };
  U.errorEn = (cont, e) => { console.error(e); cont.innerHTML = `<div class="aviso rojo">No se pudo cargar: ${U.esc(e.message || e)}</div>`; };

  // ---------- Campos numéricos: al entrar se selecciona todo ----------
  // Así el operador escribe encima del 0 (o del valor anterior) sin tener que
  // borrarlo, tanto al tocar el campo como al pasar con Enter / Siguiente.
  const esNumerico = (el) => el && el.tagName === 'INPUT' && !el.readOnly && !el.disabled &&
    (el.type === 'number' || el.hasAttribute('data-num') || /^(decimal|numeric)$/.test(el.getAttribute('inputmode') || ''));
  const seleccionarTodo = (el) => {
    try { el.setSelectionRange(0, String(el.value).length); } catch (_) { try { el.select(); } catch (__) { /* sin selección */ } }
  };
  let recienEnfocado = null;
  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (!esNumerico(el) || el.value === '') return;
    recienEnfocado = el;
    const inicial = el.value;
    seleccionarTodo(el);
    // Safari del iPhone coloca el cursor después del foco: se vuelve a seleccionar
    // (solo si todavía no empezó a escribir)
    setTimeout(() => { if (document.activeElement === el && el.value === inicial) seleccionarTodo(el); }, 0);
    el.addEventListener('input', () => { if (recienEnfocado === el) recienEnfocado = null; }, { once: true });
    setTimeout(() => { if (recienEnfocado === el) recienEnfocado = null; }, 600);
  });
  // El toque que dio el foco no debe quitar la selección
  document.addEventListener('mouseup', (e) => {
    if (recienEnfocado && e.target === recienEnfocado) { e.preventDefault(); seleccionarTodo(recienEnfocado); recienEnfocado = null; }
  });
})();
