/* SAES · datos iniciales del modo demostración (solo se usan sin Supabase) */
(function () {
  const S = window.SAES; const U = S.u; const C = S.calc;

  const ESTACION = {
    id: 1, nombre: 'Estación de Servicio Mariscal Sucre', ciudad: 'Puerto Suárez', direccion: '', telefono: '', correo: '',
    turnos: ['Mañana', 'Tarde', 'Noche'],
    tolerancia: 0.10,
    cuentas: [
      { clave: 'liquidos', nombre: 'CTA. ESP. LIQUIDOS DCSC', numero: '1-14353887', tipo: 'nacional', productos: ['diesel', 'gasolina', 'glp'] },
      { clave: 'gnv', nombre: 'CTA. ESP. GNV', numero: '1-14353936', tipo: 'nacional', productos: ['gnv'] },
      { clave: 'diferencial', nombre: 'CTA. ESP. DIFERENCIAL', numero: '1-14353986', tipo: 'diferencial', productos: ['diesel', 'gasolina'] },
    ],
  };
  const PRODUCTOS = [
    { id: 'ge1', nombre: 'GE1 — Gasolina especial', tipo: 'liquido', grupo_precio: 'ge', grupo_deposito: 'gasolina', unidad: 'L', calibracion: true, referencial: false, dispensadores: [{ id: 'GE1', mangueras: ['A', 'B'] }], color: '#e2574c', orden: 1, activo: true },
    { id: 'ge2', nombre: 'GE2 — Gasolina especial', tipo: 'liquido', grupo_precio: 'ge', grupo_deposito: 'gasolina', unidad: 'L', calibracion: true, referencial: false, dispensadores: [{ id: 'GE2', mangueras: ['A', 'B'] }], color: '#e2574c', orden: 2, activo: true },
    { id: 'diesel', nombre: 'Diésel Oil', tipo: 'liquido', grupo_precio: 'diesel', grupo_deposito: 'diesel', unidad: 'L', calibracion: true, referencial: true, dispensadores: [{ id: 'D1', mangueras: ['A', 'B'] }], color: '#d99a1e', orden: 3, activo: true },
    { id: 'gnv', nombre: 'GNV', tipo: 'liquido', grupo_precio: 'gnv', grupo_deposito: 'gnv', unidad: 'm³', calibracion: false, referencial: false, dispensadores: [{ id: 'GNV1', mangueras: ['A', 'B'] }, { id: 'GNV2', mangueras: ['A', 'B'] }], color: '#2f8fc4', orden: 4, activo: false },
    { id: 'glp', nombre: 'GLP — Garrafas de 10 kg', tipo: 'glp', grupo_precio: 'glp', grupo_deposito: 'glp', unidad: 'garrafas', calibracion: false, referencial: false, dispensadores: [], color: '#8a5cc7', orden: 5, activo: true },
  ];
  const PRECIOS = [
    { grupo: 'ge', nombre: 'Gasolina especial', nac: 6.96, intl: 8.68, ref: null },
    { grupo: 'diesel', nombre: 'Diésel Oil', nac: 17.95, intl: 17.95, ref: 17.95 },
    { grupo: 'gnv', nombre: 'GNV', nac: 2.73, intl: 2.92, ref: null },
    { grupo: 'glp', nombre: 'GLP (garrafa 10 kg)', nac: 22.5, intl: null, ref: null },
  ];
  const USUARIOS = [
    { usuario: 'admin', clave: 'admin123', nombre: 'Administrador (demo)', cargo: 'Administrador de la estación', rol: 'administrador' },
    { usuario: 'supervisor', clave: 'super123', nombre: 'Supervisor (demo)', cargo: 'Supervisor de turno', rol: 'supervisor' },
    { usuario: 'operador1', clave: 'op1234', nombre: 'Operador Uno (demo)', cargo: 'Operador de despacho', rol: 'operador' },
    { usuario: 'operador2', clave: 'op1234', nombre: 'Operador Dos (demo)', cargo: 'Operador de despacho', rol: 'operador' },
  ];

  // Reparte un monto en billetes y monedas
  function cortesPara(monto) {
    const c = {}; let resto = Math.round(monto * 100);
    S.DENOMS.forEach((d) => { const v = Math.round(d * 100); c[d] = Math.floor(resto / v); resto -= c[d] * v; });
    return c;
  }

  S.semillaDemo = async function (hash) {
    const ahora = new Date().toISOString();
    const db = { version: 1, estacion: [{ ...ESTACION, updated_at: ahora }], productos: PRODUCTOS.map((p) => ({ ...p, updated_at: ahora })), precios: PRECIOS.map((p) => ({ ...p, updated_at: ahora })), perfiles: [], claves: {}, arqueos: [], faltantes: [], llamadas_atencion: [], depositos: [], auditoria: [] };
    for (const u of USUARIOS) {
      const id = U.uuid();
      db.perfiles.push({ id, usuario: u.usuario, nombre: u.nombre, cargo: u.cargo, rol: u.rol, activo: true, created_at: ahora, updated_at: ahora });
      db.claves[id] = await hash(u.clave);
    }
    const op = db.perfiles.filter((p) => p.rol === 'operador');
    const sup = db.perfiles.find((p) => p.rol === 'supervisor');
    const precioDe = (p) => { const x = PRECIOS.find((q) => q.grupo === p.grupo_precio); return { nac: x.nac, intl: x.intl, ref: x.ref }; };

    // Arqueos de ejemplo de los tres días anteriores
    let semilla = 7; const azar = (a, b) => { semilla = (semilla * 9301 + 49297) % 233280; return a + (semilla / 233280) * (b - a); };
    const lecturas = { GE1: { A: 152340.2, B: 98712.6 }, GE2: { A: 201455.9, B: 175002.3 }, D1: { A: 512330.4, B: 488120.7 } };
    const glp = { stock: 400, llenas: 180, vacias: 220, fact: 15201 };
    const hoy = U.hoy();
    for (let dia = 3; dia >= 1; dia--) {
      const fecha = U.sumarDias(hoy, -dia);
      ['Mañana', 'Tarde'].forEach((turno, ti) => {
        PRODUCTOS.filter((p) => p.activo).forEach((p, pi) => {
          const o = op[(pi + ti + dia) % op.length];
          const precio = precioDe(p);
          const d = { cortes: {}, pos: 0, posDetalle: [], justificacion: '' };
          if (p.tipo === 'glp') {
            const recep = ti === 0 && dia === 2 ? 60 : 0;
            const vend = Math.round(azar(12, 30));
            d.glp = { stock: glp.stock, iniLlenas: glp.llenas, iniVacias: glp.vacias, recep, finLlenas: glp.llenas + recep - vend, finVacias: glp.vacias - recep + vend, factIni: glp.fact };
            glp.llenas = d.glp.finLlenas; glp.vacias = d.glp.finVacias; glp.fact += vend;
          } else {
            d.mangueras = [];
            p.dispensadores.forEach((disp) => disp.mangueras.forEach((lado) => {
              const ini = lecturas[disp.id][lado];
              const fin = Math.round((ini + azar(120, 420)) * 10) / 10;
              lecturas[disp.id][lado] = fin;
              d.mangueras.push({ disp: disp.id, lado, ini: String(ini), fin: String(fin) });
            }));
            d.vales = String(Math.round(azar(0, 40)));
            d.calibracion = '0';
            d.intl = String(Math.round(azar(0, 60)));
            if (p.referencial) d.refLitros = '0';
          }
          let r = C.calcular(p, d, precio);
          const pos = Math.round(r.esperado * azar(0.05, 0.2) * 10) / 10;
          d.pos = pos.toFixed(2); d.posDetalle = [];
          // Un faltante de ejemplo
          const faltante = dia === 2 && ti === 1 && p.id === 'ge1' ? 50 : 0;
          d.cortes = cortesPara(Math.max(0, r.esperado - pos - faltante));
          if (faltante) d.justificacion = 'Error en el cambio entregado a un cliente.';
          r = C.calcular(p, d, precio);
          const enviado = new Date(fecha + 'T' + (ti === 0 ? '14:05' : '22:10') + ':00');
          const inicio = new Date(enviado.getTime() - azar(18, 32) * 60000);
          const revisado = dia >= 2;
          const estado = !revisado ? 'enviado' : faltante ? 'faltante_pendiente' : 'aprobado';
          const revIni = new Date(enviado.getTime() + azar(30, 120) * 60000);
          const a = {
            id: U.uuid(), operador_id: o.id, operador_nombre: o.nombre, reemplaza_a: null, fecha, turno, turno_orden: S.ordenTurno(turno), producto_id: p.id,
            estado, resultado: revisado ? estado : null, precios: precio, datos: d, calculo: r,
            esperado: r.esperado, efectivo: r.efectivo, pos: r.pos, diferencia: r.diferencia, monto_nac: r.montoNac, diferencial: r.diferencial, volumen: r.neto,
            justificacion: d.justificacion, observacion_supervisor: faltante ? 'El operador no entregó el faltante en la revisión.' : null,
            inicio_registro: inicio.toISOString(), enviado_en: enviado.toISOString(),
            revisor_id: revisado ? sup.id : null, revisor_nombre: revisado ? sup.nombre : null,
            revision_inicio: revisado ? revIni.toISOString() : null, revisado_en: revisado ? new Date(revIni.getTime() + azar(12, 25) * 60000).toISOString() : null,
            deposito_id: null, created_at: inicio.toISOString(), updated_at: enviado.toISOString(),
          };
          db.arqueos.push(a);
          if (estado === 'faltante_pendiente') {
            db.faltantes.push({ id: U.uuid(), arqueo_id: a.id, operador_id: o.id, operador_nombre: o.nombre, fecha, turno, producto_id: p.id, monto: C.r2(-r.diferencia), pagado: 0, pagos: [], estado: 'pendiente', registrado_por: sup.nombre, created_at: a.revisado_en, updated_at: a.revisado_en });
          }
        });
      });
    }
    return db;
  };
  S.USUARIOS_DEMO = USUARIOS;

  // Faltas de la cláusula de faltas y sanciones del contrato (texto genérico, editable por el administrador)
  const FALTAS = [
    ['No usar ropa de trabajo ni equipos de protección personal', 'leve'],
    ['No atender ni tratar adecuadamente al cliente según el Protocolo de Atención al Cliente', 'leve'],
    ['Faltar el respeto a personal de YPFB o compañeros, o incumplir instrucciones superiores', 'leve'],
    ['Faltante de efectivo en su arqueo diario', 'grave'],
    ['Venta de combustibles sin emisión de factura', 'grave'],
    ['Cargar a vehículos sin B-SISA', 'grave'],
    ['Venta mayor a lo permitido (120 L, o 50 L en frontera o zona de riesgo) sin autorización', 'grave'],
    ['Transgredir las normas de cero alcohol y drogas', 'grave'],
    ['Tres llamadas de atención por faltas leves', 'grave'],
    ['Abandono de funciones en horario de trabajo', 'grave'],
    ['Cobros o movimientos irregulares en las actividades asignadas', 'grave'],
  ];

  // Tablas agregadas en la migración 2026-12-07 (estaciones, historial de precios, cierre diario, libro de ventas).
  // También completa los datos de demostración guardados con una versión anterior. Devuelve true si cambió algo.
  const TIPOS_ADVERTENCIA = ['Sumó mal los cobros POS', 'Lecturas (metters) mal escritas', 'Lados A/B de la manguera al revés', 'Fecha o turno equivocado en el arqueo',
    'Conteo de billetes mal hecho', 'Vales, calibración o consumo propio mal registrados', 'Litros a precio internacional mal registrados', 'Arqueo enviado tarde'];
  S.completarDemo = function (db) {
    let cambio = false;
    const ahora = new Date().toISOString();
    if (!db.estaciones) { const e = (db.estacion || [])[0] || ESTACION; db.estaciones = [{ id: 1, nombre: e.nombre, ciudad: e.ciudad, codigo: null, activa: true, created_at: ahora, updated_at: ahora }]; cambio = true; }
    if (!db.precios_historial) {
      db.precios_historial = (db.precios || []).map((p) => ({ id: U.uuid(), estacion_id: 1, grupo: p.grupo, nac: p.nac, intl: p.intl ?? null, ref: p.ref ?? null, vigente_desde: '2000-01-01', registrado_por: 'Sistema', motivo_cambio: 'Precio vigente al iniciar el historial', created_at: ahora, updated_at: ahora }));
      cambio = true;
    }
    if (!db.cierres_diarios) { db.cierres_diarios = []; cambio = true; }
    if (!db.ventas_facturadas) { db.ventas_facturadas = []; cambio = true; }
    if (!db.facturas_ventas) db.facturas_ventas = [];
    if (!db.vales) { db.vales = []; cambio = true; }
    // Desempeño de operadores (migración 2026-12-15)
    for (const t of ['contratos', 'contratos_operador', 'memorandums', 'asistencia_novedades', 'desempeno_cierres']) if (!db[t]) { db[t] = []; cambio = true; }
    if (!db.faltas_catalogo) {
      db.faltas_catalogo = FALTAS.map(([texto, nivel], i) => ({ id: U.uuid(), estacion_id: 1, texto, nivel, activo: true, orden: i + 1, created_at: ahora, updated_at: ahora }));
      cambio = true;
    }
    // Advertencias (migración 2026-12-16)
    if (!db.advertencias) { db.advertencias = []; cambio = true; }
    if (!db.advertencias_tipos) {
      db.advertencias_tipos = TIPOS_ADVERTENCIA.map((texto, i) => ({ id: U.uuid(), estacion_id: 1, texto, activo: true, orden: i + 1, created_at: ahora, updated_at: ahora }));
      cambio = true;
    }
    if (!db.desempeno_config) { db.desempeno_config = [{ id: 1, estacion_id: 1, config: U.copia(S.desempeno.DEFAULT_CONFIG), created_at: ahora, updated_at: ahora }]; cambio = true; }
    if (!db.contratos.length) {
      // Contrato de ejemplo con los operadores de demostración, desde hace dos meses
      const c = { id: U.uuid(), estacion_id: 1, nombre: 'Contrato ' + U.hoy().slice(0, 4), fecha_fin: U.hoy().slice(0, 4) + '-12-31', estado: 'vigente', created_at: ahora, updated_at: ahora };
      db.contratos.push(c);
      const inicio = U.sumarDias(U.hoy(), -60);
      (db.perfiles || []).filter((p) => p.rol === 'operador').forEach((p) => db.contratos_operador.push({ id: U.uuid(), estacion_id: 1, contrato_id: c.id, operador_id: p.id, fecha_inicio: inicio, created_at: ahora, updated_at: ahora }));
      cambio = true;
    }
    (db.arqueos || []).forEach((a) => { if (a.devoluciones == null) { a.devoluciones = 0; a.correcciones = 0; cambio = true; } });
    (db.arqueos || []).forEach((a) => { if (a.correcciones_revision == null) { a.correcciones_revision = 0; cambio = true; } });
    return cambio;
  };
})();
