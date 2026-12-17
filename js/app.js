/* SAES · aplicación: rutas, menú, inicio público, ingreso, panel y cuenta */
(function () {
  const S = window.SAES; const U = S.u;
  const V = (S.vistas = S.vistas || {});
  const yo = () => S.db.perfil();

  // Menú lateral por grupos que se despliegan (estilo del menú de Hydra)
  const TODOS = ['operador', 'supervisor', 'administrador'], GEST = ['supervisor', 'administrador'], ADM = ['administrador'];
  const MENU = [
    { ruta: 'panel', t: 'Inicio', roles: TODOS, i: 'inicio' },
    { g: 'arqueos', t: 'Arqueos', i: 'arqueos', items: [
      { ruta: 'arqueo/nuevo', t: 'Nuevo arqueo', roles: TODOS, i: 'mas' },
      { ruta: 'arqueos', t: 'Historial de arqueos', roles: TODOS, i: 'lista' },
      { ruta: 'faltantes', t: 'Historial de faltantes', roles: TODOS, i: 'alerta' },
      { ruta: 'llamadas', t: 'Llamadas de atención', roles: TODOS, i: 'sobre' },
      { ruta: 'advertencias', t: 'Mis advertencias', roles: ['operador'], i: 'alerta' },
      { ruta: 'desempeno', t: 'Mi desempeño', roles: ['operador'], i: 'estrella' },
      { ruta: 'memorandums', t: 'Memorándums', roles: ['operador'], i: 'sobre' },
    ] },
    { g: 'personal', t: 'Personal', i: 'usuarios', items: [
      { ruta: 'desempeno/ranking', t: 'Desempeño de operadores', roles: GEST, i: 'estrella' },
      { ruta: 'advertencias', t: 'Advertencias', roles: GEST, i: 'alerta' },
      { ruta: 'memorandums', t: 'Memorándums', roles: GEST, i: 'sobre' },
      { ruta: 'asistencia', t: 'Atrasos y faltas al turno', roles: GEST, i: 'reloj' },
      { ruta: 'contratos', t: 'Contratos', roles: ADM, i: 'libro' },
      { ruta: 'desempeno/config', t: 'Metas y pesos', roles: ADM, i: 'engranaje' },
    ] },
    { g: 'liquidos', t: 'Consolidado de líquidos', i: 'hoja', items: [
      // + una opción por cada pestaña del Consolidado (S.HOJAS_CONSOLIDADO, en v-consolidado.js)
    ] },
    { g: 'iva', t: 'Cuadre IVA', i: 'tabla', items: [
      // dos apartados como la planilla "Venta de combustible": columnas A a V y columnas Y a AN
      { ruta: 'cuadre-iva?hoja=libro', ivaHoja: 'libro', t: 'Libro de ventas', sub: 'Facturas de Hydra (columnas A a V)', roles: GEST, i: 'lista' },
      { ruta: 'cuadre-iva?hoja=iva', ivaHoja: 'iva', t: 'Cuadre IVA', sub: 'IVA contra financiero, día por día', roles: GEST, i: 'tabla' },
    ] },
    { g: 'depositos', t: 'Depósitos y reportes', i: 'banco', items: [
      { ruta: 'depositos', t: 'Depósitos', roles: GEST, i: 'banco' },
      { ruta: 'reportes', t: 'Reportes', roles: GEST, i: 'grafico' },
    ] },
    { g: 'admin', t: 'Administración', i: 'monitor', items: [
      { ruta: 'precios', t: 'Precios', roles: GEST, i: 'precio' },
      { ruta: 'usuarios', t: 'Usuarios', roles: ADM, i: 'usuarios' },
      { ruta: 'auditoria', t: 'Auditoría', roles: ADM, i: 'lupa' },
      { ruta: 'configuracion', t: 'Configuración', roles: ADM, i: 'engranaje' },
    ] },
    { ruta: 'cuenta', t: 'Mi cuenta', roles: TODOS, i: 'usuario' },
  ];
  const P_nombre = (n) => String(n || '').replace(/^\s*estaci[oó]n de servicio\s*/i, 'E.S. ').toUpperCase();
  // Íconos de línea (SVG) para el menú
  const ICO = {
    inicio: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
    arqueos: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M6 9v.01M18 15v.01"/>',
    mas: '<path d="M12 5v14M5 12h14"/>', lista: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    alerta: '<path d="M12 3l10 18H2z"/><path d="M12 10v4M12 17v.01"/>', sobre: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    hoja: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>', tabla: '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M3 10h18M10 4v16"/>',
    banco: '<path d="M3 10l9-6 9 6"/><path d="M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18"/>', grafico: '<path d="M4 20V10M10 20V4M16 20v-7M3 20h18"/>',
    monitor: '<rect x="3" y="4" width="18" height="12" rx="1"/><path d="M8 20h8M12 16v4"/>', precio: '<path d="M20 12l-8 8-9-9V3h8z"/><path d="M7.5 7.5h.01"/>',
    usuarios: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 4a3 3 0 010 6M21 20c0-2.6-1.6-4.8-4-5.6"/>',
    lupa: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5"/>', engranaje: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
    usuario: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>', libro: '<path d="M4 4h10a4 4 0 014 4v12H8a4 4 0 01-4-4z"/><path d="M8 4v12"/>',
    flecha: '<path d="M15 6l-6 6 6 6"/>',
    estrella: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/>', reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  };
  const ico = (n) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[n] || ''}</svg>`;

  const RUTAS = [
    { re: /^$|^inicio$/, v: 'inicio', publico: true },
    { re: /^ingresar$/, v: 'ingresar', publico: true },
    { re: /^panel$/, v: 'panel' },
    { re: /^arqueo\/nuevo$/, v: 'arqueoForm' },
    { re: /^arqueo\/editar\/(.+)$/, v: 'arqueoForm' },
    { re: /^arqueo\/(.+)$/, v: 'arqueoDetalle' },
    { re: /^arqueos$/, v: 'arqueos' },
    { re: /^faltantes$/, v: 'faltantes' },
    { re: /^llamadas$/, v: 'llamadas' },
    { re: /^llamada\/(.+)$/, v: 'llamada' },
    { re: /^depositos$/, v: 'depositos', roles: ['supervisor', 'administrador'] },
    { re: /^deposito\/nuevo$/, v: 'depositoNuevo', roles: ['supervisor', 'administrador'] },
    { re: /^deposito\/(.+)\/editar$/, v: 'depositoEditar', roles: ['supervisor', 'administrador'] },
    { re: /^deposito\/(.+)$/, v: 'deposito', roles: ['supervisor', 'administrador'] },
    { re: /^cierres$/, v: 'cierres', roles: ['supervisor', 'administrador'] },
    { re: /^consolidado$/, v: 'consolidado', roles: ['supervisor', 'administrador'] },
    { re: /^cuadre-iva$/, v: 'cuadreIva', roles: ['supervisor', 'administrador'] },
    { re: /^cierre\/(.+)$/, v: 'cierre', roles: ['supervisor', 'administrador'] },
    { re: /^reportes$/, v: 'reportes', roles: ['supervisor', 'administrador'] },
    { re: /^precios$/, v: 'precios', roles: ['supervisor', 'administrador'] },
    { re: /^usuarios$/, v: 'usuarios', roles: ['administrador'] },
    { re: /^auditoria$/, v: 'auditoria', roles: ['administrador'] },
    { re: /^configuracion$/, v: 'configuracion', roles: ['administrador'] },
    { re: /^desempeno$/, v: 'miDesempeno' },
    { re: /^desempeno\/ranking$/, v: 'desempenoRanking', roles: ['supervisor', 'administrador'] },
    { re: /^desempeno\/operador\/(.+)$/, v: 'desempenoOperador', roles: ['supervisor', 'administrador'] },
    { re: /^desempeno\/config$/, v: 'desempenoConfig', roles: ['administrador'] },
    { re: /^advertencias$/, v: 'advertencias' },
    { re: /^memorandums$/, v: 'memorandums' },
    { re: /^memorandum\/(.+)$/, v: 'memorandum' },
    { re: /^asistencia$/, v: 'asistencia' },
    { re: /^contratos$/, v: 'contratos', roles: ['administrador'] },
    { re: /^cuenta$/, v: 'cuenta' },
  ];

  S.ir = (ruta) => { if (location.hash === '#/' + ruta) S.mostrar(); else location.hash = '#/' + ruta; };
  S.hayCambios = false;

  S.mostrar = async function () {
    const ruta = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('?')[0];
    const def = RUTAS.find((r) => r.re.test(ruta));
    const app = U.$('#app');
    if (!def) { S.ir(yo() ? 'panel' : 'inicio'); return; }
    if (!def.publico && !yo()) { S.ir('ingresar'); return; }
    if (def.publico && yo() && def.v === 'ingresar') { S.ir('panel'); return; }
    if (def.roles && !def.roles.includes(yo().rol)) { S.ir('panel'); return; }
    const params = ruta.match(def.re).slice(1);
    if (def.publico) {
      document.body.classList.add('publico');
      app.innerHTML = '';
      V[def.v](app, ...params);
      return;
    }
    document.body.classList.remove('publico');
    pintarMarco(ruta);
    const cont = U.$('#contenido');
    U.cargando(cont);
    window.scrollTo(0, 0);
    try { await V[def.v](cont, ...params); }
    catch (e) { U.errorEn(cont, e); }
  };

  function pintarMarco(ruta) {
    const p = yo();
    const activo = (m) => m.act || ruta === m.ruta || (m.ruta === 'arqueos' && /^arqueo\/(?!nuevo)/.test(ruta)) || (m.ruta === 'depositos' && /^deposito\//.test(ruta)) || (m.ruta === 'llamadas' && /^llamada\//.test(ruta)) || (m.ruta === 'memorandums' && /^memorandum\//.test(ruta)) || (m.ruta === 'desempeno/ranking' && /^desempeno\/operador\//.test(ruta));
    const abiertos = (() => { try { return JSON.parse(localStorage.getItem('saes_menu') || '{}'); } catch (e) { return {}; } })();
    const enlace = (m) => `<a href="#/${m.ruta}" class="${activo(m) ? 'activo' : ''}${m.pend ? ' pend' : ''}"${m.hoja ? ` data-hoja-menu="${m.hoja}"` : ''}>${ico(m.i)}<span>${U.esc(m.t)}${m.sub ? `<small class="sub">${U.esc(m.sub)}</small>` : ''}</span></a>`;
    // Pestañas del Consolidado de líquidos dentro de su grupo, en el orden del Excel
    const hojaAct = ruta === 'consolidado' ? (S.query().hoja || 'arq') : null;
    const mesAct = ruta === 'consolidado' && S.query().mes ? '&mes=' + S.query().mes : '';
    const ivaAct = ruta === 'cuadre-iva' ? (S.query().hoja === 'libro' ? 'libro' : 'iva') : null;
    const itemsDe = (m) => (m.g === 'iva' ? m.items.map((x) => ({ ...x, act: ivaAct === x.ivaHoja })) : m.g !== 'liquidos' ? m.items : [...m.items, ...(S.hojasMenu ? S.hojasMenu() : S.HOJAS_CONSOLIDADO || []).map((h) => ({
      ruta: `consolidado?hoja=${h.id}${mesAct}`, hoja: h.id, t: h.t, sub: h.n, roles: GEST, i: h.listo ? 'hoja' : 'lista', pend: !h.listo, act: hojaAct === h.id }))]);
    const menu = MENU.map((m) => {
      if (!m.g) return m.roles.includes(p.rol) ? enlace(m) : '';
      const hijos = itemsDe(m).filter((x) => x.roles.includes(p.rol));
      if (!hijos.length) return '';
      const tieneActivo = hijos.some(activo);
      const abierto = tieneActivo || abiertos[m.g];
      return `<div class="grupo${abierto ? ' abierto' : ''}${tieneActivo ? ' con-activo' : ''}" data-g="${m.g}">
        <button type="button" class="grupo-cab" aria-expanded="${abierto ? 'true' : 'false'}">${ico(m.i)}<span>${U.esc(m.t)}</span><svg class="flecha" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO.flecha}</svg></button>
        <div class="grupo-items">${hijos.map(enlace).join('')}</div></div>`;
    }).join('');
    const est = S.cat.estacion || {};
    U.$('#app').innerHTML = `
      ${S.db.modo === 'local' ? '<div class="banda-demo">Modo demostración: los datos se guardan solo en este navegador. <a href="LEEME.html" target="_blank">Cómo conectar la base de datos</a></div>' : ''}
      <div class="marco${localStorage.getItem('saes_menu_cerrado') === '1' ? ' menu-cerrado' : ''}" id="marco">
        <nav class="lateral" id="lateral" aria-label="Menú principal">
          <a href="#/panel" class="lat-logo"><img src="img/logo.jpg" alt="SAES"></a>
          <div class="lat-estacion"><small>Estación de Servicio</small><b>${U.esc(P_nombre(est.nombre))}</b><small>${U.esc((est.ciudad || '').toUpperCase())}</small></div>
          <div class="lat-menu">${menu}</div>
          <a href="manuales/manual-${p.rol}.pdf" target="_blank" rel="noopener" class="enlace-manual">${ico('libro')}<span>Manual de usuario</span></a>
        </nav>
        <div class="lat-fondo" id="lat-fondo"></div>
        <div class="cuerpo">
          <header class="barra">
            <button class="menu-btn" aria-label="Mostrar u ocultar el menú" id="btn-menu">☰</button>
            <span class="estacion-nombre">${U.esc(est.nombre || '')}</span>
            <span class="usuario"><b>${U.esc(p.nombre)}</b><small>${U.esc(S.ROLES[p.rol])}</small></span>
            <button class="salir" id="btn-salir">Salir</button>
          </header>
          <main id="contenido" tabindex="-1"></main>
        </div>
      </div>
      <button type="button" class="bcb-fab no-imprimir" id="bcb-fab" title="Verificar billete Serie B">💵 <span>Verificar billete</span></button>`;
    U.$('#bcb-fab').onclick = () => S.abrirVerificador();
    const movil = () => window.matchMedia('(max-width: 860px)').matches;
    U.$('#btn-menu').onclick = () => {
      if (movil()) { U.$('#lateral').classList.toggle('abierto'); U.$('#lat-fondo').classList.toggle('visible'); return; }
      const cerrado = U.$('#marco').classList.toggle('menu-cerrado');
      localStorage.setItem('saes_menu_cerrado', cerrado ? '1' : '0');
    };
    U.$('#lat-fondo').onclick = () => { U.$('#lateral').classList.remove('abierto'); U.$('#lat-fondo').classList.remove('visible'); };
    U.$('#lateral').onclick = (e) => {
      const cab = e.target.closest('.grupo-cab');
      if (cab) {
        const g = cab.parentElement; const ab = g.classList.toggle('abierto');
        cab.setAttribute('aria-expanded', ab ? 'true' : 'false');
        abiertos[g.dataset.g] = ab; localStorage.setItem('saes_menu', JSON.stringify(abiertos));
        return;
      }
      if (e.target.closest('a')) { U.$('#lateral').classList.remove('abierto'); U.$('#lat-fondo').classList.remove('visible'); }
    };
    U.$('#btn-salir').onclick = async () => { if (S.hayCambios && !(await U.confirmar('Salir', 'Tienes cambios sin guardar. ¿Salir de todos modos?', 'Salir'))) return; S.hayCambios = false; await S.db.cerrarSesion(); S.ir('inicio'); };
  }

  // ---------------- Inicio público ----------------
  V.inicio = (app) => {
    const ico = (d) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
    const I = {
      registro: ico('<path d="M9 3h6l1 2h3v16H5V5h3z"/><path d="M9 12h6M9 16h4"/>'),
      combustible: ico('<path d="M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16"/><path d="M3 21h13M6 8h7"/><path d="M15 10h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V8l-3-3"/>'),
      efectivo: ico('<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>'),
      faltantes: ico('<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>'),
      banco: ico('<path d="M3 10 12 4l9 6"/><path d="M5 10v8M9 10v8M15 10v8M19 10v8M3 21h18"/>'),
      auditoria: ico('<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>'),
      billete: ico('<rect x="2" y="6" width="20" height="12" rx="2"/><path d="m8 12 2.5 2.5L16 9"/>'),
      reporte: ico('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
    };
    const funciones = [
      ['registro', 'Registro de arqueos', 'Lecturas por manguera, vales, consumo propio, calibración, precio internacional y GLP por garrafas. Las lecturas iniciales se cargan solas del turno anterior.'],
      ['combustible', 'Control por combustible', 'Gasolina, diésel y GLP con el precio vigente guardado en cada arqueo y redondeo automático a 0,10 Bs.'],
      ['efectivo', 'Revisión del efectivo', 'El supervisor cuenta, corrige con motivo, aprueba o registra el faltante pendiente.'],
      ['faltantes', 'Faltantes y llamadas de atención', 'Historial de faltantes por operador, pagos parciales y memorándum imprimible.'],
      ['banco', 'Depósitos bancarios', 'Consolidación de uno o varios días, cuentas por producto, billetes por corte y hoja para el banco en Excel.'],
      ['auditoria', 'Auditoría', 'Cada cambio guarda quién, cuándo, qué cambió y por qué.'],
      ['billete', 'Verificador de billetes Serie B', 'Consulta los rangos observados por el BCB antes de recibir un billete de Bs 10, 20 o 50.'],
      ['reporte', 'Reportes', 'Ventas, faltantes y tiempos de registro y revisión por período, listos para exportar.'],
    ];
    app.innerHTML = `
      <header class="pub-barra"><img src="img/logo.jpg" alt="SAES · Sistema de Arqueos para Estaciones de Servicio"><nav><a href="#como">Cómo funciona</a><a href="#funciones">Funciones</a><a href="#contacto">Contacto</a><a href="#/ingresar" class="btn primario">Ingresar</a></nav></header>
      <section class="pub-hero">
        <div class="pub-hero-in">
          <div class="pub-hero-txt">
            <span class="pub-chip">Sistema de Arqueos para Estaciones de Servicio</span>
            <h1>Arqueos de caja claros, rápidos y controlados</h1>
            <p>SAES digitaliza el arqueo de cada turno en estaciones de servicio: lecturas de dispensadores, efectivo por corte, cobros POS, revisión del supervisor y depósitos al banco.</p>
            <p class="pub-cta"><a href="#/ingresar" class="btn primario grande">Ingresar al sistema</a> <a href="#como" class="btn grande">Ver cómo funciona</a></p>
          </div>
          <div class="pub-mock" aria-hidden="true">
            <div class="pub-mock-cab"><b>Arqueo · GE1 Gasolina especial</b><span>Turno tarde</span></div>
            <div class="pub-mock-fila"><span>Total despachado</span><b>350,500 L</b></div>
            <div class="pub-mock-fila"><span>Vales y consumo propio</span><b>20,000 L</b></div>
            <div class="pub-mock-fila"><span>Total a cobrar</span><b>Bs 2.351,90</b></div>
            <div class="pub-mock-fila"><span>Efectivo + POS</span><b>Bs 2.351,90</b></div>
            <div class="pub-mock-ok">✓ Cuadrado</div>
            <div class="pub-mock-pasos"><span class="hecho">Enviado</span><span class="hecho">Revisado</span><span>Depositado</span></div>
          </div>
        </div>
      </section>
      <section class="pub-cifras">
        <div><b>53 → 27 min</b><span>tiempo de registro de un arqueo</span></div>
        <div><b>32 → 20 min</b><span>tiempo de revisión del supervisor</span></div>
        <div><b>100 %</b><span>de los cambios quedan en la auditoría</span></div>
        <div><b>3 roles</b><span>operador, supervisor y administrador</span></div>
        <p class="pub-nota">Tiempos medidos en la estación: arqueo en papel frente a arqueo digital.</p>
      </section>
      <section class="pub-seccion" id="como"><h2>Cómo funciona</h2>
        <ol class="pub-pasos">
          <li><span>1</span><h3>El operador registra</h3><p>Al cerrar su turno escribe las lecturas finales, cuenta el efectivo por corte y suma los cobros POS. El sistema calcula el total y la diferencia al instante.</p></li>
          <li><span>2</span><h3>El supervisor revisa</h3><p>Vuelve a contar, corrige con motivo si hace falta y aprueba el arqueo o registra el faltante del operador.</p></li>
          <li><span>3</span><h3>Se prepara el depósito</h3><p>Los arqueos revisados se consolidan por día y por cuenta bancaria, con los billetes a llevar y la hoja para el banco.</p></li>
        </ol>
      </section>
      <section class="pub-seccion" id="funciones"><h2>Funciones</h2><div class="pub-grid">
        ${funciones.map(([i, t, d]) => `<div><span class="pub-ico">${I[i]}</span><h3>${t}</h3><p>${d}</p></div>`).join('')}
      </div></section>
      <section class="pub-seccion"><h2>Para cada rol</h2><div class="pub-roles">
        <div><h3>Operador</h3><ul><li>Registra su arqueo desde el celular o la computadora.</li><li>Ve su historial y sus faltantes pendientes.</li><li>Puede corregir hasta que empiece la revisión.</li></ul></div>
        <div><h3>Supervisor</h3><ul><li>Revisa y aprueba los arqueos del turno.</li><li>Registra faltantes, pagos y llamadas de atención.</li><li>Prepara los depósitos bancarios.</li></ul></div>
        <div><h3>Administrador</h3><ul><li>Gestiona usuarios y precios vigentes.</li><li>Consulta reportes y la auditoría completa.</li><li>Configura productos, turnos y cuentas.</li></ul></div>
      </div></section>
      <section class="pub-seccion" id="beneficios"><h2>Beneficios</h2><div class="pub-beneficios">
        <div><b>Menos errores</b><span>El sistema calcula ventas, redondeo y diferencias.</span></div>
        <div><b>Faltantes a tiempo</b><span>Se detectan al cerrar el turno, no días después.</span></div>
        <div><b>Todo queda registrado</b><span>Cada revisión y corrección tiene responsable y motivo.</span></div>
        <div><b>Cierres más rápidos</b><span>Menos papel y menos tiempo en registro y revisión.</span></div>
      </div></section>
      <section class="pub-seccion pub-contacto" id="contacto"><div>
        <h2>Contacto</h2>
        <p>¿Otra estación de servicio quiere usar SAES? Escríbenos.</p>
        <p class="ayuda">${S.cat.estacion && S.cat.estacion.correo ? 'Correo: ' + U.esc(S.cat.estacion.correo) : 'El correo y teléfono de contacto se configuran en Configuración.'}${S.cat.estacion && S.cat.estacion.telefono ? ' · Teléfono / WhatsApp: ' + U.esc(S.cat.estacion.telefono) : ''}</p></div>
        <form class="pub-form" id="form-contacto">
          <label class="campo"><span>Nombre</span><input name="nombre" required></label>
          <label class="campo"><span>Estación</span><input name="estacion"></label>
          <label class="campo"><span>Mensaje</span><textarea name="mensaje" rows="3" required></textarea></label>
          <button class="primario">Preparar correo</button>
        </form>
      </section>
      <footer class="pub-pie"><img src="img/icono.png" alt=""> SAES · Sistema de Arqueos para Estaciones de Servicio · ${new Date().getFullYear()}</footer>`;
    U.$('#form-contacto').onsubmit = (e) => {
      e.preventDefault();
      const d = U.leerFormulario(e.target);
      const para = (S.cat.estacion && S.cat.estacion.correo) || '';
      location.href = `mailto:${para}?subject=${encodeURIComponent('Consulta SAES - ' + (d.estacion || d.nombre))}&body=${encodeURIComponent(d.mensaje + '\n\n' + d.nombre)}`;
    };
    U.$$('.pub-barra a[href^="#"]:not([href^="#/"]), .pub-hero a[href="#como"]').forEach((a) => a.onclick = (e) => { e.preventDefault(); U.$(a.getAttribute('href')).scrollIntoView({ behavior: 'smooth' }); });
  };

  // ---------------- Ingreso ----------------
  V.ingresar = (app) => {
    const demo = S.db.modo === 'local';
    app.innerHTML = `
      <div class="ingreso">
        <form class="tarjeta ingreso-caja" id="form-ingreso">
          <a href="#/inicio"><img src="img/logo.jpg" alt="SAES" class="ingreso-logo"></a>
          <h1>Ingresar</h1>
          <label class="campo"><span>Usuario</span><input name="usuario" autocomplete="username" autocapitalize="none" required></label>
          <label class="campo"><span>Contraseña</span><input name="clave" type="password" autocomplete="current-password" required></label>
          <button class="primario grande" type="submit">Ingresar</button>
          <p class="ayuda" id="ingreso-msg" role="alert"></p>
          ${demo ? `<div class="aviso azul"><b>Modo demostración.</b> Usuarios de prueba:<br>${S.USUARIOS_DEMO.map((u) => `<button type="button" class="enlace" data-u="${u.usuario}" data-c="${u.clave}">${u.usuario} / ${u.clave}</button> (${S.ROLES[u.rol]})`).join('<br>')}
            <br><button type="button" class="enlace" id="reiniciar-demo">Reiniciar datos de demostración</button></div>` : ''}
        </form>
      </div>`;
    const f = U.$('#form-ingreso');
    f.onsubmit = async (e) => {
      e.preventDefault();
      const d = U.leerFormulario(f);
      const btn = f.querySelector('button[type=submit]'); btn.disabled = true;
      try { await S.db.iniciarSesion(d.usuario, d.clave); await S.srv.cargarCatalogos(); S.ir('panel'); }
      catch (err) { U.$('#ingreso-msg').textContent = err.message; }
      finally { btn.disabled = false; }
    };
    U.$$('[data-u]', f).forEach((b) => (b.onclick = () => { f.usuario.value = b.dataset.u; f.clave.value = b.dataset.c; }));
    const rd = U.$('#reiniciar-demo');
    if (rd) rd.onclick = async () => { if (await U.confirmar('Reiniciar demostración', 'Se borrarán todos los datos de prueba de este navegador y se cargarán de nuevo los ejemplos.', 'Reiniciar', 'peligro')) { await S.db.reiniciarDemo(); location.reload(); } };
  };

  // ---------------- Panel ----------------
  V.panel = async (cont) => {
    const p = yo();
    const gestor = S.srv.esGestor();
    const hoy = U.hoy();
    const [arqs, falts, advs] = await Promise.all([
      S.db.listar('arqueos', { desde: { fecha: U.sumarDias(hoy, -30) }, orden: [['fecha', 'desc'], ['turno_orden', 'desc']] }),
      S.db.listar('faltantes', { eq: { estado: 'pendiente' } }),
      gestor ? Promise.resolve([]) : S.srv.advertencias({ operador_id: p.id }).catch(() => []),
    ]);
    await S.srv.marcarFaltantesSaldados(arqs).catch(() => {});
    const cuenta = (e) => arqs.filter((a) => a.estado === e).length;
    const montoFalt = falts.reduce((s, f) => s + S.srv.saldoFaltante(f), 0);
    const fila = (a) => ({ ...a, _attr: `data-ir="arqueo/${a.id}" class="clic"` });
    const cols = [
      { t: 'Fecha', f: (a) => U.fecha(a.fecha) }, { t: 'Turno', k: 'turno' }, { t: 'Producto', f: (a) => U.esc(S.srv.nombreProducto(a.producto_id)) },
      ...(gestor ? [{ t: 'Operador', k: 'operador_nombre' }] : []),
      { t: 'Resultado', f: (a) => U.difTxt(a.diferencia) }, { t: 'Estado', f: (a) => U.estado(S.srv.estadoArqueo(a)) },
    ];
    if (gestor) {
      const porRevisar = arqs.filter((a) => ['enviado', 'en_revision'].includes(a.estado));
      // Días con arqueos enviados que todavía no entran en ningún depósito vigente
      const deps = await S.db.listar('depositos', { eq: { estado: 'vigente' } }).catch(() => []);
      const cubiertos = new Set();
      deps.forEach((d) => ((d.resumen && d.resumen.dias) || []).forEach((dia) => { if (d.resumen.modo === 'metters') cubiertos.add(dia); }));
      const porDia = {};
      arqs.filter((a) => a.estado !== 'borrador' && a.fecha < hoy).forEach((a) => (porDia[a.fecha] = porDia[a.fecha] || []).push(a));
      const sinDeposito = Object.keys(porDia).filter((dia) => !cubiertos.has(dia) && porDia[dia].some((a) => !a.deposito_id));
      cont.innerHTML = `
        <h1>Hola, ${U.esc(p.nombre)}</h1>
        <div class="kpis">
          <a class="kpi azul" href="#/arqueos?estado=enviado"><span>Por revisar</span><b>${cuenta('enviado')}</b></a>
          <a class="kpi amarillo" href="#/arqueos?estado=en_revision"><span>En revisión</span><b>${cuenta('en_revision')}</b></a>
          <a class="kpi rojo" href="#/faltantes"><span>Faltantes pendientes</span><b>${falts.length}</b><small>${U.bs(montoFalt)}</small></a>
          <a class="kpi verde" href="#/depositos"><span>Días sin depósito</span><b>${sinDeposito.length}</b></a>
        </div>
        <section class="tarjeta"><h2>Arqueos para revisar</h2>${U.tabla(cols, porRevisar.map(fila), { vacio: 'No hay arqueos pendientes de revisión.' })}</section>
        <section class="tarjeta"><h2>Últimos arqueos</h2>${U.tabla(cols, arqs.slice(0, 10).map(fila), { vacio: 'Todavía no hay arqueos.' })}</section>`;
    } else {
      const mios = arqs.slice(0, 10);
      cont.innerHTML = `
        <h1>Hola, ${U.esc(p.nombre)}</h1>
        <a href="#/arqueo/nuevo" class="btn primario grande bloque-btn">＋ Nuevo arqueo</a>
        <div class="kpis">
          <div class="kpi gris"><span>Borradores</span><b>${cuenta('borrador')}</b></div>
          <div class="kpi azul"><span>Enviados (puedes corregir)</span><b>${cuenta('enviado')}</b></div>
          <a class="kpi rojo" href="#/faltantes"><span>Mis faltantes pendientes</span><b>${falts.length}</b><small>${U.bs(montoFalt)}</small></a>
        </div>
        ${arqs.filter((a) => S.srv.motivoDevolucion(a)).map((a) => `<a class="aviso-devuelto" href="#/arqueo/editar/${a.id}">↩️ El supervisor te devolvió el arqueo de <b>${U.esc(S.srv.nombreProducto(a.producto_id))}</b> del ${U.fecha(a.fecha)} · ${U.esc(a.turno)}. Corrige: <i>${U.esc(S.srv.motivoDevolucion(a))}</i>. Toca aquí para corregirlo y volver a enviarlo.</a>`).join('')}
        ${(() => { const n = advs.filter((x) => x.estado === 'emitida' && !x.visto_en).length; return n ? `<a class="aviso-advertencia" href="#/advertencias">⚠️ Tienes ${n === 1 ? 'una advertencia nueva' : n + ' advertencias nuevas'} del administrador. Toca aquí para leer${n === 1 ? 'la' : 'las'} y marcar «Entendido».</a>` : ''; })()}
        ${(() => { const r = falts.filter((f) => f.origen === 'derivacion'); return r.length ? `<a class="aviso-derivado" href="#/faltantes">Te derivaron ${r.length === 1 ? 'una deuda' : r.length + ' deudas'} de otro operador (${U.bs(r.reduce((s, f) => s + S.srv.saldoFaltante(f), 0))}). Toca aquí para ver quién y por qué.</a>` : ''; })()}
        <section class="tarjeta"><h2>Mis últimos arqueos</h2>${U.tabla(cols, mios.map(fila), { vacio: 'Todavía no registraste arqueos.' })}</section>`;
    }
    S.activarFilasClic(cont);
  };

  S.activarFilasClic = (cont) => {
    cont.addEventListener('click', (e) => {
      const tr = e.target.closest('[data-ir]');
      if (tr && !e.target.closest('button,a,input')) S.ir(tr.dataset.ir);
    });
  };

  // ---------------- Mi cuenta ----------------
  V.cuenta = (cont) => {
    const p = yo();
    cont.innerHTML = `
      <h1>Mi cuenta</h1>
      <section class="tarjeta"><dl class="datos">
        <dt>Nombre</dt><dd>${U.esc(p.nombre)}</dd><dt>Usuario</dt><dd>${U.esc(p.usuario)}</dd>
        <dt>Cargo</dt><dd>${U.esc(p.cargo || '')}</dd><dt>Rol</dt><dd>${U.esc(S.ROLES[p.rol])}</dd></dl></section>
      <form class="tarjeta" id="form-clave"><h2>Cambiar contraseña</h2>
        <label class="campo"><span>Nueva contraseña (mínimo 6 caracteres)</span><input type="password" name="c1" minlength="6" required autocomplete="new-password"></label>
        <label class="campo"><span>Repite la nueva contraseña</span><input type="password" name="c2" minlength="6" required autocomplete="new-password"></label>
        <button class="primario">Guardar contraseña</button></form>`;
    U.$('#form-clave').onsubmit = async (e) => {
      e.preventDefault();
      const d = U.leerFormulario(e.target);
      if (d.c1 !== d.c2) { U.toast('Las contraseñas no coinciden.', 'error'); return; }
      try { await S.db.cambiarClave(d.c1); e.target.reset(); U.toast('Contraseña actualizada.'); } catch (err) { U.toast(err.message, 'error'); }
    };
  };

  // ---------------- Arranque ----------------
  window.addEventListener('hashchange', async (e) => {
    if (S.hayCambios && !S._saltarAviso) {
      const volver = e.oldURL.split('#')[1] || '';
      S._saltarAviso = true; history.replaceState(null, '', '#' + volver); S._saltarAviso = false;
      if (!(await U.confirmar('Cambios sin guardar', 'Tienes un arqueo con cambios sin guardar. Se conserva una copia en este equipo, pero no se envió. ¿Salir de esta pantalla?', 'Salir'))) return;
      S.hayCambios = false;
      location.hash = e.newURL.split('#')[1] || '';
      return;
    }
    S.mostrar();
  });
  window.addEventListener('beforeunload', (e) => { if (S.hayCambios) { e.preventDefault(); e.returnValue = ''; } });

  S.arrancar = async () => {
    const app = U.$('#app');
    U.cargando(app, 'Iniciando SAES…');
    try {
      await S.db.iniciar();
      if (yo() || S.db.modo === 'local') await S.srv.cargarCatalogos();
    } catch (e) { U.errorEn(app, e); return; }
    S.mostrar();
  };
})();
