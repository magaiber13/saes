/* SAES · acceso a datos.
   Dos modos con la misma interfaz:
   - "supabase": base de datos real en la nube (cuando config.js tiene URL y clave pública).
   - "local": modo demostración; guarda todo en este navegador (localStorage). */
(function () {
  const S = window.SAES; const U = S.u; const C = S.calc;
  const CFG = window.SAES_CONFIG || {};
  const AUDITADAS = ['arqueos', 'perfiles', 'precios', 'productos', 'estacion', 'faltantes', 'llamadas_atencion', 'depositos', 'estaciones', 'precios_historial', 'cierres_diarios', 'ventas_facturadas', 'vales', 'contratos', 'contratos_operador', 'faltas_catalogo', 'memorandums', 'asistencia_novedades', 'desempeno_config', 'desempeno_cierres', 'advertencias_tipos', 'advertencias'];
  const SOLO_GESTOR = ['depositos', 'auditoria', 'cierres_diarios', 'ventas_facturadas', 'facturas_ventas', 'vales', 'desempeno_cierres'];
  // Tablas del desempeño: solo el administrador las crea o modifica (migración 2026-12-15)
  const SOLO_ADMIN = ['contratos', 'contratos_operador', 'faltas_catalogo', 'memorandums', 'asistencia_novedades', 'desempeno_config', 'desempeno_cierres', 'advertencias_tipos'];
  const pk = (t) => (t === 'precios' ? 'grupo' : 'id');
  const ahora = () => new Date().toISOString();

  // Filtros comunes: {eq:{c:v}, en:{c:[..]}, desde:{c:v}, hasta:{c:v}, nulo:[c], noNulo:[c], orden:[[c,'desc']], limite}
  function filtrar(filas, q) {
    q = q || {};
    let r = filas;
    for (const [k, v] of Object.entries(q.eq || {})) r = r.filter((f) => f[k] === v);
    for (const [k, v] of Object.entries(q.en || {})) r = r.filter((f) => v.includes(f[k]));
    for (const [k, v] of Object.entries(q.desde || {})) r = r.filter((f) => f[k] != null && f[k] >= v);
    for (const [k, v] of Object.entries(q.hasta || {})) r = r.filter((f) => f[k] != null && f[k] <= v);
    for (const k of q.nulo || []) r = r.filter((f) => f[k] == null);
    if (q.orden) {
      r = r.slice().sort((a, b) => {
        for (const [k, dir] of q.orden) {
          const x = a[k] ?? '', y = b[k] ?? '';
          if (x < y) return dir === 'desc' ? 1 : -1;
          if (x > y) return dir === 'desc' ? -1 : 1;
        }
        return 0;
      });
    }
    if (q.limite) r = r.slice(0, q.limite);
    return r;
  }

  // ================= Reglas (copia en JavaScript de esquema.sql) =================
  const esGestor = (rol) => rol === 'supervisor' || rol === 'administrador';
  const sin = (o, campos) => { const c = { ...o }; campos.forEach((k) => delete c[k]); return JSON.stringify(c, Object.keys(c).sort()); };

  function reglaArqueo(yo, op, antes, nueva) {
    const r = yo && yo.activo ? yo.rol : null;
    if (!r) throw new Error('Usuario no autorizado o desactivado');
    if (op === 'INSERT') {
      nueva.operador_id = yo.id;
      if (!['borrador', 'enviado'].includes(nueva.estado)) throw new Error('Un arqueo nuevo solo puede guardarse como borrador o enviarse');
      if (nueva.estado === 'enviado' && !nueva.enviado_en) nueva.enviado_en = ahora();
      return;
    }
    if (op === 'DELETE') {
      if (antes.estado === 'borrador' && antes.operador_id === yo.id) return;
      throw new Error('Solo se pueden eliminar borradores propios');
    }
    if (nueva.operador_id !== antes.operador_id) throw new Error('No se puede cambiar el operador del arqueo');
    if (antes.operador_id === yo.id && ['borrador', 'enviado'].includes(antes.estado) && ['borrador', 'enviado'].includes(nueva.estado)) {
      if (nueva.estado === 'enviado' && !nueva.enviado_en) nueva.enviado_en = ahora();
      return;
    }
    if (esGestor(r)) {
      if (antes.estado === 'enviado' && nueva.estado === 'en_revision') { nueva.revisor_id = yo.id; nueva.revision_inicio = nueva.revision_inicio || ahora(); return; }
      if (antes.estado === 'en_revision' && ['en_revision', 'enviado', 'aprobado', 'faltante_pendiente'].includes(nueva.estado)) {
        if (nueva.estado === 'aprobado' && S.calc.clasificar(nueva.diferencia) === 'faltante') throw new Error('No se puede aprobar un arqueo con faltante. Regularice o registre el faltante pendiente.');
        if (nueva.estado === 'faltante_pendiente' && S.calc.clasificar(nueva.diferencia) !== 'faltante') throw new Error('El arqueo no tiene faltante fuera de la tolerancia');
        if (['aprobado', 'faltante_pendiente'].includes(nueva.estado)) { nueva.resultado = nueva.estado; nueva.revisado_en = ahora(); }
        return;
      }
      const fijos = ['estado', 'deposito_id', 'updated_at', 'motivo_cambio'];
      if (['aprobado', 'faltante_pendiente'].includes(antes.estado) && nueva.estado === 'incluido_deposito' && nueva.deposito_id) {
        if (sin(nueva, fijos) !== sin(antes, fijos)) throw new Error('Un arqueo revisado no se puede modificar');
        return;
      }
      if (antes.estado === 'incluido_deposito' && nueva.estado === antes.resultado && !nueva.deposito_id) {
        if (sin(nueva, fijos) !== sin(antes, fijos)) throw new Error('Un arqueo revisado no se puede modificar');
        return;
      }
    }
    // Corrección del administrador en un arqueo ya revisado: el arqueo completo (igual que la migración 2026-12-16)
    const revisados = ['aprobado', 'faltante_pendiente'];
    if (r === 'administrador' && revisados.includes(antes.estado) && revisados.includes(nueva.estado) && !antes.deposito_id) {
      if (!/^Corrección del administrador: ./.test(nueva.motivo_cambio || '')) throw new Error('Indica el motivo de la corrección');
      const editables = ['fecha', 'turno', 'turno_orden', 'datos', 'precios', 'calculo', 'esperado', 'efectivo', 'pos', 'diferencia', 'monto_nac', 'diferencial', 'volumen', 'estado', 'resultado', 'updated_at', 'motivo_cambio'];
      if (sin(nueva, editables) !== sin(antes, editables)) throw new Error('El administrador no puede cambiar el operador ni el producto del arqueo');
      const hayFaltante = S.calc.clasificar(nueva.diferencia) === 'faltante';
      if (nueva.estado === 'aprobado' && hayFaltante) throw new Error('Con la corrección hay faltante: el arqueo debe quedar con faltante pendiente');
      if (nueva.estado === 'faltante_pendiente' && !hayFaltante) throw new Error('Con la corrección ya no hay faltante: el arqueo debe quedar aprobado');
      nueva.resultado = nueva.estado;
      return;
    }
    throw new Error('Cambio no permitido: el arqueo está en estado ' + antes.estado);
  }

  // Advertencias (igual que el trigger validar_advertencia de la migración 2026-12-16):
  // el administrador emite y anula con motivo; el operador solo marca «Entendido» en las suyas.
  function reglaAdvertencia(yo, op, antes, nueva) {
    const r = yo && yo.activo ? yo.rol : null;
    if (!r) throw new Error('Usuario no autorizado o desactivado');
    if (op === 'DELETE') throw new Error('No se permite eliminar este registro');
    if (op === 'INSERT') {
      if (r !== 'administrador') throw new Error('Solo el administrador emite advertencias');
      nueva.estado = 'emitida'; nueva.visto_en = null;
      return;
    }
    const fijo = (o, k) => sin(o, [k, 'updated_at', 'motivo_cambio']);
    if (r === 'administrador' && antes.estado === 'emitida' && nueva.estado === 'anulada' && fijo(nueva, 'estado') === fijo(antes, 'estado')) {
      if (!/^Advertencia anulada: ./.test(nueva.motivo_cambio || '')) throw new Error('Indica el motivo de la anulación');
      return;
    }
    if (antes.operador_id === yo.id && !antes.visto_en && nueva.visto_en && fijo(nueva, 'visto_en') === fijo(antes, 'visto_en')) { nueva.visto_en = ahora(); return; }
    throw new Error('Cambio no permitido en la advertencia');
  }

  function reglaEscritura(yo, tabla, op, antes, nueva) {
    const r = yo && yo.activo ? yo.rol : null;
    if (tabla === 'arqueos') return reglaArqueo(yo, op, antes, nueva);
    if (tabla === 'advertencias') return reglaAdvertencia(yo, op, antes, nueva);
    if (tabla === 'auditoria') throw new Error('La auditoría no se puede modificar');
    if (op === 'DELETE') throw new Error('No se permite eliminar este registro');
    const admin = r === 'administrador';
    if (SOLO_ADMIN.includes(tabla)) { if (!admin) throw new Error('Solo el administrador puede modificar ' + tabla.replace('_', ' ')); return; }
    const permitido = {
      estacion: admin, productos: admin, perfiles: admin,
      precios: esGestor(r), faltantes: esGestor(r), depositos: esGestor(r), llamadas_atencion: admin,
      estaciones: admin, precios_historial: esGestor(r), cierres_diarios: esGestor(r), ventas_facturadas: esGestor(r), facturas_ventas: esGestor(r), vales: esGestor(r),
    }[tabla];
    if (!permitido) throw new Error('No tienes permiso para modificar ' + tabla.replace('_', ' '));
  }

  // Contadores de devoluciones y correcciones (igual que el trigger t_zz_contar_arqueo de la migración 2026-12-15)
  function contarArqueo(antes, nueva) {
    const dev = C.n(antes.devoluciones), cor = C.n(antes.correcciones), corRev = C.n(antes.correcciones_revision);
    const revisados = ['aprobado', 'faltante_pendiente'];
    nueva.devoluciones = dev; nueva.correcciones = cor; nueva.correcciones_revision = corRev;
    // Corrección del supervisor por error del operador (migración 2026-12-16b)
    if (antes.estado === 'en_revision' && ['en_revision', 'aprobado', 'faltante_pendiente'].includes(nueva.estado) && /Corrección del supervisor: /.test(nueva.motivo_cambio || '')) nueva.correcciones_revision = corRev + 1;
    if (antes.estado === 'en_revision' && nueva.estado === 'enviado') nueva.devoluciones = dev + 1;
    else if (revisados.includes(antes.estado) && revisados.includes(nueva.estado) && /^Corrección del administrador:/.test(nueva.motivo_cambio || '')) nueva.correcciones = cor + 1;
  }

  function filtroLectura(yo, tabla, filas) {
    if (!yo || !yo.activo) return tabla === 'perfiles' && yo ? filas.filter((f) => f.id === yo.id) : [];
    if (esGestor(yo.rol)) return filas;
    if (['arqueos', 'faltantes'].includes(tabla)) return filas.filter((f) => f.operador_id === yo.id);
    if (tabla === 'llamadas_atencion') return filas.filter((f) => f.operador_id === yo.id && f.estado === 'emitida');
    if (tabla === 'memorandums') return filas.filter((f) => f.operador_id === yo.id && f.estado === 'emitido');
    if (tabla === 'advertencias') return filas.filter((f) => f.operador_id === yo.id && f.estado === 'emitida');
    if (['contratos_operador', 'asistencia_novedades'].includes(tabla)) return filas.filter((f) => f.operador_id === yo.id);
    if (SOLO_GESTOR.includes(tabla)) return [];
    return filas;
  }

  // ================= Modo local (demostración) =================
  function crearLocal() {
    const CLAVE = 'saes_demo_v1', SESION = 'saes_demo_sesion';
    let db = null, yo = null;
    // Las facturas del libro de ventas (miles por mes) van en una clave aparte; si no caben en el navegador quedan solo en memoria
    const CLAVE_FACT = CLAVE + '_facturas';
    let facturasEnMemoria = false;
    const leer = () => {
      try {
        const x = JSON.parse(localStorage.getItem(CLAVE));
        if (!x || x.version !== 1) return null;
        try { x.facturas_ventas = JSON.parse(localStorage.getItem(CLAVE_FACT)) || []; } catch (e) { x.facturas_ventas = []; }
        return x;
      } catch (e) { return null; }
    };
    const guardar = () => {
      const { facturas_ventas: fv, ...resto } = db || {};
      try { localStorage.setItem(CLAVE, JSON.stringify(resto)); } catch (e) { throw new Error('No se pudo guardar en este navegador (espacio lleno o bloqueado).'); }
    };
    const guardarFacturas = () => {
      try { localStorage.setItem(CLAVE_FACT, JSON.stringify(db.facturas_ventas || [])); facturasEnMemoria = false; } catch (e) { localStorage.removeItem(CLAVE_FACT); facturasEnMemoria = true; }
    };

    async function hash(texto) {
      try {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('saes:' + texto));
        return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
      } catch (e) { // navegador sin crypto.subtle: hash simple (solo demostración)
        let h = 5381; for (const ch of 'saes:' + texto) h = ((h << 5) + h + ch.charCodeAt(0)) | 0; return 'h' + h;
      }
    }

    function auditar(tabla, accion, antes, despues) {
      if (!AUDITADAS.includes(tabla)) return;
      const limpiar = (o) => { if (!o) return o; const c = { ...o }; delete c.updated_at; delete c.motivo_cambio; return JSON.stringify(c); };
      if (accion === 'UPDATE' && limpiar(antes) === limpiar(despues)) return;
      const fila = despues || antes;
      db.auditoria.push({
        id: (db.auditoria.length ? Math.max(...db.auditoria.map((a) => a.id)) : 0) + 1,
        fecha: ahora(), usuario_id: yo ? yo.id : null, usuario_nombre: yo ? yo.nombre : 'Sistema',
        accion, tabla, registro_id: String(fila[pk(tabla)]), antes: U.copia(antes) || null, despues: U.copia(despues) || null,
        motivo: despues ? despues.motivo_cambio || null : null,
      });
    }

    const api = {
      modo: 'local',
      perfil: () => yo,
      async iniciar() {
        db = leer();
        if (!db) { db = await S.semillaDemo(hash); guardar(); }
        if (S.completarDemo && S.completarDemo(db)) guardar(); // datos de demostración creados antes de una versión nueva
        const id = sessionStorage.getItem(SESION);
        yo = id ? db.perfiles.find((p) => p.id === id && p.activo) || null : null;
        return yo;
      },
      async iniciarSesion(usuario, clave) {
        const u = String(usuario || '').trim().toLowerCase().split('@')[0];
        const p = db.perfiles.find((x) => x.usuario === u);
        if (!p || db.claves[p.id] !== (await hash(clave))) throw new Error('Usuario o contraseña incorrectos.');
        if (!p.activo) throw new Error('El usuario está desactivado. Consulta al administrador.');
        yo = p; sessionStorage.setItem(SESION, p.id);
        return yo;
      },
      async cerrarSesion() { yo = null; sessionStorage.removeItem(SESION); },
      async cambiarClave(nueva) { db.claves[yo.id] = await hash(nueva); guardar(); },
      async crearUsuario({ usuario, nombre, cargo, rol, clave }) {
        usuario = String(usuario || '').trim().toLowerCase();
        if (db.perfiles.some((p) => p.usuario === usuario)) throw new Error('Ya existe un usuario con ese nombre de usuario.');
        const id = U.uuid();
        await api.insertar('perfiles', { id, usuario, nombre, cargo, rol, activo: true, created_at: ahora(), motivo_cambio: 'Alta de usuario' });
        db.claves[id] = await hash(clave); guardar();
        return id;
      },
      async restablecerClave(id, clave) {
        if (!yo || yo.rol !== 'administrador') throw new Error('Solo el administrador puede restablecer contraseñas');
        db.claves[id] = await hash(clave); guardar();
      },
      async listar(tabla, q) { return U.copia(filtrar(filtroLectura(yo, tabla, db[tabla] || []), q)); },
      async obtener(tabla, id) { return (await api.listar(tabla, { eq: { [pk(tabla)]: id } }))[0] || null; },
      async insertar(tabla, fila) {
        const nueva = { ...U.copia(fila) };
        if (!nueva[pk(tabla)]) nueva[pk(tabla)] = U.uuid();
        nueva.created_at = nueva.created_at || ahora(); nueva.updated_at = ahora();
        if (tabla !== 'perfiles' || (yo && yo.rol === 'administrador')) reglaEscritura(yo, tabla, 'INSERT', null, nueva);
        if (tabla === 'arqueos' && db.arqueos.some((a) => a.operador_id === nueva.operador_id && a.fecha === nueva.fecha && a.turno === nueva.turno && a.producto_id === nueva.producto_id))
          throw new Error('Ya existe un arqueo tuyo para esa fecha, turno y producto.');
        if (['llamadas_atencion', 'depositos', 'memorandums', 'advertencias'].includes(tabla) && db[tabla].some((x) => x.codigo === nueva.codigo)) throw new Error('Código duplicado, intenta de nuevo.');
        db[tabla].push(nueva);
        auditar(tabla, 'INSERT', null, nueva);
        guardar();
        return U.copia(nueva);
      },
      async actualizar(tabla, id, cambios) {
        const i = db[tabla].findIndex((f) => f[pk(tabla)] === id);
        if (i < 0 || !filtroLectura(yo, tabla, [db[tabla][i]]).length) throw new Error('Registro no encontrado.');
        const antes = db[tabla][i];
        const nueva = { ...antes, ...U.copia(cambios), motivo_cambio: cambios.motivo_cambio ?? null, updated_at: ahora() };
        reglaEscritura(yo, tabla, 'UPDATE', antes, nueva);
        if (tabla === 'arqueos') contarArqueo(antes, nueva);
        if (tabla === 'arqueos' && db.arqueos.some((a) => a.id !== id && a.operador_id === nueva.operador_id && a.fecha === nueva.fecha && a.turno === nueva.turno && a.producto_id === nueva.producto_id))
          throw new Error('Ya existe un arqueo tuyo para esa fecha, turno y producto.');
        db[tabla][i] = nueva;
        if (yo && tabla === 'perfiles' && nueva.id === yo.id) yo = nueva;
        auditar(tabla, 'UPDATE', antes, nueva);
        if (tabla === 'precios' && ['nac', 'intl', 'ref'].some((k) => C.n(antes[k]) !== C.n(nueva[k]) || (antes[k] == null) !== (nueva[k] == null))) {
          // Igual que el trigger registrar_precio_historial de la migración 2026-12-07
          const hoy = U.hoy();
          const h = db.precios_historial.find((x) => x.estacion_id === 1 && x.grupo === nueva.grupo && x.vigente_desde === hoy);
          const val = { nac: nueva.nac, intl: nueva.intl ?? null, ref: nueva.ref ?? null, registrado_por: yo ? yo.nombre : 'Sistema', motivo_cambio: nueva.motivo_cambio || null, updated_at: ahora() };
          if (h) { const a2 = { ...h }; Object.assign(h, val); auditar('precios_historial', 'UPDATE', a2, h); }
          else { const f = { id: U.uuid(), estacion_id: 1, grupo: nueva.grupo, vigente_desde: hoy, created_at: ahora(), ...val }; db.precios_historial.push(f); auditar('precios_historial', 'INSERT', null, f); }
        }
        guardar();
        return U.copia(nueva);
      },
      // Inserta o actualiza según las columnas únicas indicadas (ej. ['estacion_id','fecha','grupo'])
      async upsert(tabla, filas, claves) {
        const out = [];
        for (const f of filas) {
          const ex = db[tabla].find((x) => claves.every((k) => String(x[k]) === String(f[k])));
          out.push(ex ? await api.actualizar(tabla, ex.id, f) : await api.insertar(tabla, f));
        }
        return out;
      },
      // Inserta o actualiza muchas filas de una vez, sin auditoría ni devolver filas (facturas del libro de ventas)
      async guardarLote(tabla, filas, claves) {
        reglaEscritura(yo, tabla, 'INSERT', null, {});
        db[tabla] = db[tabla] || [];
        const clave = (x) => claves.map((k) => String(x[k])).join('|');
        const idx = new Map(db[tabla].map((x, i) => [clave(x), i]));
        filas.forEach((f) => {
          const i = idx.get(clave(f));
          if (i !== undefined) db[tabla][i] = { ...db[tabla][i], ...U.copia(f), updated_at: ahora() };
          else { idx.set(clave(f), db[tabla].length); db[tabla].push({ id: U.uuid(), ...U.copia(f), created_at: ahora(), updated_at: ahora() }); }
        });
        if (tabla === 'facturas_ventas') guardarFacturas(); else guardar();
        return { guardadas: filas.length, soloMemoria: tabla === 'facturas_ventas' && facturasEnMemoria };
      },
      async eliminar(tabla, id) {
        const i = db[tabla].findIndex((f) => f[pk(tabla)] === id);
        if (i < 0) throw new Error('Registro no encontrado.');
        const antes = db[tabla][i];
        reglaEscritura(yo, tabla, 'DELETE', antes, null);
        db[tabla].splice(i, 1);
        auditar(tabla, 'DELETE', antes, null);
        guardar();
      },
      async ultimoCierre(producto, fecha, turnoOrden) {
        const lista = filtrar(db.arqueos.filter((a) => a.producto_id === producto && a.estado !== 'borrador' && (a.fecha < fecha || (a.fecha === fecha && a.turno_orden < turnoOrden))),
          { orden: [['fecha', 'desc'], ['turno_orden', 'desc'], ['enviado_en', 'desc']] });
        const a = lista[0];
        // Arqueos del mismo producto que siguen en borrador entre ese cierre y el turno actual (de cualquier operador)
        const antes = (x) => x.fecha < fecha || (x.fecha === fecha && x.turno_orden < turnoOrden);
        const despues = (x) => !a || x.fecha > a.fecha || (x.fecha === a.fecha && x.turno_orden > a.turno_orden);
        const pendientes = db.arqueos.filter((x) => x.producto_id === producto && x.estado === 'borrador' && antes(x) && despues(x))
          .sort((x, y) => (x.fecha + x.turno_orden).localeCompare(y.fecha + y.turno_orden))
          .map((x) => ({ fecha: x.fecha, turno: x.turno, operador_nombre: x.operador_nombre }));
        if (!a) return pendientes.length ? { vacio: true, pendientes } : null;
        return { fecha: a.fecha, turno: a.turno, operador_nombre: a.operador_nombre, mangueras: U.copia(a.datos.mangueras), glp: U.copia(a.datos.glp), fact_siguiente: a.calculo && a.calculo.glp ? a.calculo.glp.factSiguiente : null, pendientes };
      },
      // Igual que la función derivar_faltante de la migración 2026-12-08
      async derivarFaltante(faltanteId, destinoId, monto, motivo) {
        if (!yo || !yo.activo) throw new Error('Usuario no autorizado o desactivado');
        const f = db.faltantes.find((x) => x.id === faltanteId);
        if (!f) throw new Error('Faltante no encontrado');
        if (f.operador_id !== yo.id && !esGestor(yo.rol)) throw new Error('Solo puedes derivar tus propios faltantes');
        if (f.estado !== 'pendiente') throw new Error('Solo se pueden derivar faltantes pendientes');
        monto = C.r2(C.n(monto)); motivo = String(motivo || '').trim();
        const saldo = C.r2(C.n(f.monto) - C.n(f.pagado) - C.n(f.derivado));
        if (!(monto > 0)) throw new Error('El monto a derivar debe ser mayor que cero');
        if (monto > saldo + 0.005) throw new Error('El monto supera el saldo pendiente (' + U.bs(saldo) + ')');
        if (motivo.length < 5) throw new Error('Escribe el motivo de la derivación');
        const d = db.perfiles.find((p) => p.id === destinoId);
        if (!d || !d.activo || d.rol !== 'operador') throw new Error('Elige un operador activo');
        if (d.id === f.operador_id) throw new Error('No se puede derivar al mismo operador');
        const id = U.uuid(), t = ahora();
        const nuevo = {
          id, origen: 'derivacion', derivado_de: f.id, arqueo_id: null, deposito_id: f.deposito_id || null, nota: f.nota || null,
          operador_id: d.id, operador_nombre: d.nombre, fecha: f.fecha, turno: f.turno || null, producto_id: f.producto_id || null,
          monto, pagado: 0, pagos: [], derivado: 0, derivaciones: [], estado: 'pendiente', registrado_por: yo.nombre,
          derivado_desde_nombre: f.operador_nombre, derivado_por_nombre: yo.nombre, motivo_derivacion: motivo, derivado_en: t, estacion_id: f.estacion_id || 1,
          created_at: t, updated_at: t, motivo_cambio: 'Faltante derivado por ' + yo.nombre + ' desde ' + f.operador_nombre + ': ' + motivo,
        };
        db.faltantes.push(nuevo);
        auditar('faltantes', 'INSERT', null, nuevo);
        const i = db.faltantes.indexOf(f);
        const derivado = C.r2(C.n(f.derivado) + monto);
        const act = {
          ...f, derivado, updated_at: t,
          derivaciones: [...(f.derivaciones || []), { fecha: t, monto, a_operador_id: d.id, a_operador: d.nombre, faltante_id: id, motivo, por: yo.nombre }],
          estado: C.r2(C.n(f.monto) - C.n(f.pagado) - derivado) <= 0.005 ? 'derivado' : f.estado,
          motivo_cambio: 'Derivado a ' + d.nombre + ' (' + U.bs(monto) + '): ' + motivo,
        };
        db.faltantes[i] = act;
        auditar('faltantes', 'UPDATE', f, act);
        guardar();
        return id;
      },
      async reiniciarDemo() { localStorage.removeItem(CLAVE); localStorage.removeItem(CLAVE_FACT); sessionStorage.removeItem(SESION); db = null; yo = null; },
    };
    return api;
  }

  // ================= Modo Supabase =================
  function crearSupabase() {
    const crear = (opts) => window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, opts);
    // La sesión se guarda en sessionStorage: se borra al cerrar el navegador (equipos compartidos).
    try { Object.keys(localStorage).filter((k) => /^sb-.*-auth-token$/.test(k)).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* sin acceso */ }
    const sb = crear({ auth: { storage: window.sessionStorage, persistSession: true, autoRefreshToken: true } });
    let yo = null;
    const correo = (u) => { u = String(u || '').trim().toLowerCase(); return u.includes('@') ? u : `${u}@${CFG.DOMINIO_CORREO || 'sistemasaes.com'}`; };
    const err = (e) => { if (!e) return; const m = e.message || String(e); if (/duplicate key.*arqueos/i.test(m)) throw new Error('Ya existe un arqueo tuyo para esa fecha, turno y producto.'); throw new Error(m); };
    async function cargarPerfil(uid) { const { data, error } = await sb.from('perfiles').select('*').eq('id', uid).maybeSingle(); err(error); return data; }

    function consulta(tabla, q) {
      q = q || {};
      let x = sb.from(tabla).select('*');
      for (const [k, v] of Object.entries(q.eq || {})) x = x.eq(k, v);
      for (const [k, v] of Object.entries(q.en || {})) x = x.in(k, v);
      for (const [k, v] of Object.entries(q.desde || {})) x = x.gte(k, v);
      for (const [k, v] of Object.entries(q.hasta || {})) x = x.lte(k, v);
      for (const k of q.nulo || []) x = x.is(k, null);
      for (const [k, dir] of q.orden || []) x = x.order(k, { ascending: dir !== 'desc', nullsFirst: false });
      if (!q.paginar) x = x.limit(q.limite || 5000);
      return x;
    }

    const api = {
      modo: 'supabase',
      perfil: () => yo,
      async iniciar() {
        const { data } = await sb.auth.getSession();
        if (!data.session) return null;
        yo = await cargarPerfil(data.session.user.id);
        if (!yo || !yo.activo) yo = null;
        return yo;
      },
      async iniciarSesion(usuario, clave) {
        const { data, error } = await sb.auth.signInWithPassword({ email: correo(usuario), password: clave });
        if (error) throw new Error('Usuario o contraseña incorrectos.');
        yo = await cargarPerfil(data.user.id);
        if (!yo || !yo.activo) { await sb.auth.signOut(); yo = null; throw new Error('El usuario está desactivado o pendiente de activación. Consulta al administrador.'); }
        return yo;
      },
      async cerrarSesion() { await sb.auth.signOut(); yo = null; },
      async cambiarClave(nueva) { const { error } = await sb.auth.updateUser({ password: nueva }); err(error); },
      async crearUsuario({ usuario, nombre, cargo, rol, clave }) {
        // Cliente temporal para no cerrar la sesión del administrador
        const tmp = crear({ auth: { persistSession: false, autoRefreshToken: false, storageKey: 'saes-alta-temporal' } });
        const { data, error } = await tmp.auth.signUp({ email: correo(usuario), password: clave, options: { data: { usuario: String(usuario).trim().toLowerCase(), nombre } } });
        if (error) throw new Error(/registered/i.test(error.message) ? 'Ya existe un usuario con ese nombre de usuario.' : error.message);
        const id = data.user && data.user.id;
        if (!id) throw new Error('Supabase no devolvió el usuario creado. Revisa que "Confirm email" esté desactivado.');
        await api.actualizar('perfiles', id, { nombre, cargo, rol, activo: true, motivo_cambio: 'Alta de usuario' });
        return id;
      },
      async restablecerClave(id, clave) { const { error } = await sb.rpc('admin_restablecer_clave', { p_usuario: id, p_clave: clave }); err(error); },
      async listar(tabla, q) {
        if (q && q.limite) { const { data, error } = await consulta(tabla, q); err(error); return data || []; }
        // Sin límite pedido: se trae por páginas de 1000 (Supabase corta en "max rows" aunque se pida más)
        let out = [];
        for (let i = 0; i < 50000; i += 1000) {
          let x = consulta(tabla, { ...(q || {}), paginar: true });
          if (!(q && q.orden && q.orden.length)) x = x.order(pk(tabla), { ascending: true });
          const { data, error } = await x.range(i, i + 999);
          err(error);
          out = out.concat(data || []);
          if (!data || data.length < 1000) break;
        }
        return out;
      },
      async obtener(tabla, id) { const { data, error } = await sb.from(tabla).select('*').eq(pk(tabla), id).maybeSingle(); err(error); return data; },
      async insertar(tabla, fila) { const { data, error } = await sb.from(tabla).insert(fila).select().single(); err(error); return data; },
      async actualizar(tabla, id, cambios) {
        const { data, error } = await sb.from(tabla).update({ ...cambios, motivo_cambio: cambios.motivo_cambio ?? null }).eq(pk(tabla), id).select().maybeSingle();
        err(error);
        if (!data) throw new Error('No tienes permiso para modificar este registro o ya no existe.');
        if (yo && tabla === 'perfiles' && id === yo.id) yo = data;
        return data;
      },
      async upsert(tabla, filas, claves) { const { data, error } = await sb.from(tabla).upsert(filas, { onConflict: claves.join(',') }).select(); err(error); return data || []; },
      async eliminar(tabla, id) { const { error } = await sb.from(tabla).delete().eq(pk(tabla), id); err(error); },
      // Inserta o actualiza muchas filas por tandas de 500, sin devolverlas (facturas del libro de ventas)
      async guardarLote(tabla, filas, claves, avance) {
        for (let i = 0; i < filas.length; i += 500) {
          const { error } = await sb.from(tabla).upsert(filas.slice(i, i + 500), { onConflict: claves.join(',') });
          if (error && /facturas_ventas|relation .* does not exist|schema cache/i.test(error.message)) throw new Error('Falta ejecutar en Supabase la migración migracion_2026-12-17_facturas_ventas.sql.');
          err(error);
          if (avance) avance(Math.min(filas.length, i + 500), filas.length);
        }
        return { guardadas: filas.length };
      },
      async derivarFaltante(faltanteId, destinoId, monto, motivo) {
        const { data, error } = await sb.rpc('derivar_faltante', { p_faltante: faltanteId, p_destino: destinoId, p_monto: monto, p_motivo: motivo });
        if (error && /derivar_faltante|function .* does not exist|schema cache/i.test(error.message)) throw new Error('Falta ejecutar en Supabase la migración migracion_2026-12-08_derivar_faltantes.sql.');
        err(error); return data;
      },
      async ultimoCierre(producto, fecha, turnoOrden) {
        const args = { p_producto: producto, p_fecha: fecha, p_turno_orden: turnoOrden };
        const [r1, r2] = await Promise.all([sb.rpc('ultimo_cierre', args), sb.rpc('borradores_previos', args)]);
        err(r1.error); err(r2.error);
        const pendientes = r2.data || [];
        const c = r1.data && r1.data[0] ? r1.data[0] : null;
        if (!c) return pendientes.length ? { vacio: true, pendientes } : null;
        return { ...c, pendientes };
      },
    };
    return api;
  }

  S.reglas = { reglaArqueo, reglaEscritura, filtroLectura };
  S.db = CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && window.supabase ? crearSupabase() : crearLocal();
})();
