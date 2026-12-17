/* SAES · operaciones del negocio (flujo del arqueo, faltantes, llamadas, depósitos) */
(function () {
  const S = window.SAES; const U = S.u; const C = S.calc;
  const db = () => S.db;
  const yo = () => S.db.perfil();
  const ahora = () => new Date().toISOString();

  const srv = (S.srv = {});
  S.cat = { productos: [], precios: {}, estacion: null };

  srv.cargarCatalogos = async () => {
    const [productos, precios, est, hist] = await Promise.all([
      db().listar('productos', { orden: [['orden', 'asc']] }),
      db().listar('precios'),
      db().listar('estacion'),
      // Si la migración 2026-12-07 aún no se ejecutó, el historial no existe: se sigue con el precio actual
      db().listar('precios_historial', { orden: [['vigente_desde', 'asc']] }).catch(() => []),
    ]);
    S.cat.preciosHist = hist;
    S.cat.productos = productos;
    S.cat.precios = Object.fromEntries(precios.map((p) => [p.grupo, p]));
    S.cat.estacion = est[0] || { nombre: 'Estación de servicio', turnos: ['Mañana', 'Tarde', 'Noche'], cuentas: [] };
    C.setTolerancia(S.cat.estacion.tolerancia);
  };
  srv.producto = (id) => S.cat.productos.find((p) => p.id === id);
  srv.nombreProducto = (id) => (srv.producto(id) || {}).nombre || id;
  srv.precioActual = (prod) => { const p = S.cat.precios[prod.grupo_precio] || {}; return { nac: C.n(p.nac), intl: p.intl == null ? null : C.n(p.intl), ref: p.ref == null ? null : C.n(p.ref) }; };
  srv.esGestor = () => ['supervisor', 'administrador'].includes((yo() || {}).rol);
  srv.esAdmin = () => (yo() || {}).rol === 'administrador';

  // Columnas calculadas que se guardan con cada arqueo
  srv.columnasCalculo = (prod, datos, precios) => {
    const r = C.calcular(prod, datos, precios);
    return { calculo: r, esperado: r.esperado, efectivo: r.efectivo, pos: r.pos, diferencia: r.diferencia, monto_nac: r.montoNac, diferencial: r.diferencial, volumen: r.neto };
  };

  // Guarda (crea o actualiza) un arqueo del operador
  srv.guardarArqueo = async ({ id, producto_id, fecha, turno, reemplaza_a, datos, precios, enviar, inicio_registro }) => {
    const prod = srv.producto(producto_id);
    if (!prod) throw new Error('Selecciona un producto.');
    if (!fecha) throw new Error('Indica la fecha del arqueo.');
    if (!turno) throw new Error('Indica el turno.');
    const cols = srv.columnasCalculo(prod, datos, precios);
    if (enviar) {
      const errores = C.validar(prod, datos, cols.calculo, precios);
      if (errores.length) { const e = new Error(errores.join('\n')); e.lista = errores; throw e; }
    }
    const fila = {
      fecha, turno, turno_orden: S.ordenTurno(turno), producto_id, reemplaza_a: reemplaza_a || null,
      precios, datos, ...cols, justificacion: datos.justificacion || null,
      estado: enviar ? 'enviado' : 'borrador',
    };
    if (id) {
      return db().actualizar('arqueos', id, { ...fila, motivo_cambio: enviar ? 'Arqueo enviado por el operador' : 'Borrador actualizado' });
    }
    return db().insertar('arqueos', {
      ...fila, operador_id: yo().id, operador_nombre: yo().nombre, inicio_registro: inicio_registro || ahora(),
      motivo_cambio: enviar ? 'Arqueo enviado por el operador' : 'Borrador creado',
    });
  };

  srv.iniciarRevision = (a) => db().actualizar('arqueos', a.id, { estado: 'en_revision', revisor_id: yo().id, revisor_nombre: yo().nombre, revision_inicio: ahora(), motivo_cambio: 'Inicio de revisión' });

  // Correcciones del supervisor durante la revisión (quedan en auditoría con su motivo)
  // También la fecha y el turno (Magaiber, 2026-12-16)
  srv.guardarRevision = async (a, { datos, precios, fecha, turno, observacion, motivo, estado }) => {
    const prod = srv.producto(a.producto_id);
    const cols = srv.columnasCalculo(prod, datos, precios);
    fecha = fecha || a.fecha; turno = turno || a.turno;
    try {
      return await db().actualizar('arqueos', a.id, {
        datos, precios, ...cols, fecha, turno, turno_orden: S.ordenTurno(turno), observacion_supervisor: observacion || null, estado: estado || 'en_revision',
        revisor_id: yo().id, revisor_nombre: yo().nombre, motivo_cambio: motivo,
      });
    } catch (e) {
      if (/duplicate|unique|Ya existe/i.test(e.message)) throw new Error(`${a.operador_nombre} ya tiene otro arqueo de ${prod.nombre} el ${U.fecha(fecha)} turno ${turno}.`);
      throw e;
    }
  };

  srv.aprobar = (a, cambios) => srv.guardarRevision(a, { ...cambios, estado: 'aprobado' });

  srv.registrarFaltante = async (a, cambios) => {
    const act = await srv.guardarRevision(a, { ...cambios, estado: 'faltante_pendiente' });
    const f = await db().insertar('faltantes', {
      arqueo_id: act.id, operador_id: act.operador_id, operador_nombre: act.operador_nombre, fecha: act.fecha, turno: act.turno,
      producto_id: act.producto_id, monto: C.r2(-act.diferencia), pagado: 0, pagos: [], estado: 'pendiente', registrado_por: yo().nombre,
      motivo_cambio: 'Faltante registrado en la revisión',
    });
    // Derivación indicada en el arqueo: el faltante pasa directo al operador elegido
    const dv = act.datos || {};
    if (dv.derivarA && dv.derivarA !== act.operador_id) {
      try {
        await db().derivarFaltante(f.id, dv.derivarA, f.monto, `Indicado por ${act.operador_nombre} en su arqueo: ${String(dv.derivarMotivo || '').trim()}`);
        act.derivadoA = dv.derivarANombre || 'otro operador';
      } catch (e) { act.errorDerivar = e.message; }
    }
    return act;
  };

  // Corrección del administrador en un arqueo ya revisado (Magaiber, 2026-12-11; arqueo completo desde 2026-12-16):
  // fecha, turno, lecturas, vales, calibración, internacional, billetes, POS y precios. Los montos se recalculan.
  // Si cambia la diferencia, el arqueo pasa a aprobado / con faltante pendiente y su faltante se ajusta, crea o anula.
  srv.planFaltanteCorreccion = (faltante, diferencia) => {
    const nuevo = C.clasificar(diferencia) === 'faltante' ? C.r2(-diferencia) : 0;
    if (!faltante) return nuevo > 0 ? { accion: 'crear', monto: nuevo } : { accion: 'nada' };
    if (faltante.estado === 'anulado') return nuevo > 0 ? { accion: 'reactivar', monto: nuevo } : { accion: 'nada' };
    const usado = C.r2(C.n(faltante.pagado) + C.n(faltante.derivado));
    if (Math.abs(nuevo - C.n(faltante.monto)) < 0.005) return { accion: 'nada' };
    if (nuevo + 0.005 < usado) {
      return { accion: 'bloqueado', monto: nuevo, error: `El faltante de ${faltante.operador_nombre} ya tiene ${U.bs(usado)} pagados o derivados, más que el nuevo faltante (${U.bs(nuevo)}). Arregla primero los pagos o derivaciones.` };
    }
    if (nuevo === 0) return { accion: 'anular', monto: 0 };
    return { accion: 'ajustar', monto: nuevo };
  };
  srv.corregirArqueoAdmin = async (a, { fecha, turno, datos, precios, motivo }) => {
    if (!srv.esAdmin()) throw new Error('Solo el administrador puede corregir un arqueo revisado.');
    if (!['aprobado', 'faltante_pendiente'].includes(a.estado) || a.deposito_id) throw new Error('Solo se corrigen arqueos aprobados o con faltante pendiente que no estén en un depósito.');
    motivo = String(motivo || '').trim();
    if (!motivo) throw new Error('Indica el motivo de la corrección.');
    if (!fecha || !turno) throw new Error('Indica la fecha y el turno.');
    const prod = srv.producto(a.producto_id);
    if (!prod) throw new Error('Producto no encontrado.');
    const deps = await db().listar('depositos', { eq: { estado: 'vigente' } });
    const ocupado = (dia) => deps.find((d) => d.resumen && d.resumen.modo === 'metters' && (d.resumen.dias || []).includes(dia));
    for (const dia of [...new Set([a.fecha, fecha])]) {
      const d = ocupado(dia);
      if (d) throw new Error(`El ${U.fecha(dia)} ya está en el depósito ${d.codigo}. Anúlalo primero para corregir este arqueo.`);
    }
    precios = precios || a.precios;
    const cols = srv.columnasCalculo(prod, datos, precios);
    const faltante = (await db().listar('faltantes', { eq: { arqueo_id: a.id } }))[0] || null;
    const plan = srv.planFaltanteCorreccion(faltante, cols.diferencia);
    if (plan.accion === 'bloqueado') throw new Error(plan.error);
    const estado = C.clasificar(cols.diferencia) === 'faltante' ? 'faltante_pendiente' : 'aprobado';
    const mot = 'Corrección del administrador: ' + motivo;
    let act;
    try {
      act = await db().actualizar('arqueos', a.id, { fecha, turno, turno_orden: S.ordenTurno(turno), datos, precios, ...cols, estado, motivo_cambio: mot });
    } catch (e) {
      if (/duplicate|unique|Ya existe/i.test(e.message)) throw new Error(`${a.operador_nombre} ya tiene otro arqueo de ${prod.nombre} el ${U.fecha(fecha)} turno ${turno}.`);
      throw e;
    }
    const motF = 'Arqueo corregido por el administrador: ' + motivo;
    if (plan.accion === 'crear') {
      await db().insertar('faltantes', {
        arqueo_id: a.id, operador_id: a.operador_id, operador_nombre: a.operador_nombre, fecha, turno, producto_id: a.producto_id,
        monto: plan.monto, pagado: 0, pagos: [], estado: 'pendiente', registrado_por: yo().nombre, motivo_cambio: motF,
      });
    } else if (faltante) {
      const c = { fecha, turno, motivo_cambio: motF };
      if (plan.accion === 'anular') c.estado = 'anulado';
      if (plan.accion === 'ajustar' || plan.accion === 'reactivar') {
        c.monto = plan.monto;
        const saldo = C.r2(plan.monto - C.n(faltante.pagado) - C.n(faltante.derivado));
        c.estado = saldo > 0.005 ? 'pendiente' : C.n(faltante.pagado) > 0.005 ? 'regularizado' : 'derivado';
      }
      if (c.estado || c.monto != null || faltante.fecha !== fecha || faltante.turno !== turno) await db().actualizar('faltantes', faltante.id, c);
    }
    return { act, faltante, plan };
  };

  // Motivo de la devolución mientras el operador no lo vuelva a enviar (lo ve en Inicio y en el arqueo)
  srv.motivoDevolucion = (a) => (a && a.estado === 'enviado' && /^Devuelto al operador: /.test(a.motivo_cambio || '') ? a.motivo_cambio.replace(/^Devuelto al operador: /, '') : '');
  srv.devolver = (a, motivo) => db().actualizar('arqueos', a.id, { estado: 'enviado', motivo_cambio: 'Devuelto al operador: ' + motivo });

  // Saldo de un faltante: lo que falta pagar menos lo derivado a otros operadores
  srv.saldoFaltante = (f) => (f.estado === 'anulado' ? 0 : C.r2(C.n(f.monto) - C.n(f.pagado) - C.n(f.derivado)));

  // Derivar todo o parte del saldo a otro operador (motivo obligatorio). Devuelve el id del faltante nuevo.
  srv.derivarFaltante = (f, destinoId, monto, motivo) => db().derivarFaltante(f.id, destinoId, C.r2(C.n(monto)), String(motivo || '').trim());

  // Pago (total o parcial) de un faltante pendiente
  srv.registrarPago = async (f, monto, nota) => {
    monto = C.r2(C.n(monto));
    const saldo = srv.saldoFaltante(f);
    if (!(monto > 0)) throw new Error('El monto debe ser mayor que cero.');
    if (monto > saldo + 0.005) throw new Error('El monto supera el saldo pendiente (' + U.bs(saldo) + ').');
    const pagado = C.r2(f.pagado + monto);
    const pagos = [...(f.pagos || []), { fecha: ahora(), monto, nota: nota || '', registrado_por: yo().nombre }];
    return db().actualizar('faltantes', f.id, { pagado, pagos, estado: pagado + C.n(f.derivado) >= f.monto - 0.005 ? 'regularizado' : 'pendiente', motivo_cambio: 'Pago de faltante: ' + U.bs(monto) + (nota ? ' · ' + nota : '') });
  };

  // Solo para mostrar: un arqueo "Con faltante pendiente" cuyo faltante ya se saldó se ve como
  // "Faltante pagado" (o "Faltante derivado" si se pasó entero a otro operador). El estado guardado no cambia.
  srv.estadoVistaFaltante = (f) => (!f ? null : f.estado === 'regularizado' ? 'faltante_pagado' : f.estado === 'derivado' ? (C.n(f.pagado) > 0.005 ? 'faltante_pagado' : 'faltante_derivado') : null);
  srv.marcarFaltantesSaldados = async (arqs) => {
    const ids = arqs.filter((a) => a.estado === 'faltante_pendiente').map((a) => a.id);
    for (let i = 0; i < ids.length; i += 150) {
      const fs = await db().listar('faltantes', { en: { arqueo_id: ids.slice(i, i + 150) } });
      fs.forEach((f) => { const a = arqs.find((x) => x.id === f.arqueo_id); const v = srv.estadoVistaFaltante(f); if (a && v) a._estadoVista = v; });
    }
    return arqs;
  };
  srv.estadoArqueo = (a) => a._estadoVista || a.estado;

  // Pago acumulado de un operador: reparte el monto pagando primero los faltantes más antiguos
  srv.ordenarParaPago = (lista) => lista.slice().sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) || S.ordenTurno(a.turno) - S.ordenTurno(b.turno) || String(a.created_at || '').localeCompare(String(b.created_at || '')));
  srv.registrarPagoAcumulado = async (faltantes, monto, nota) => {
    monto = C.r2(C.n(monto));
    const pend = srv.ordenarParaPago(faltantes.filter((f) => f.estado === 'pendiente' && srv.saldoFaltante(f) > 0.005));
    const total = C.r2(pend.reduce((s, f) => s + srv.saldoFaltante(f), 0));
    if (!(monto > 0)) throw new Error('El monto debe ser mayor que cero.');
    if (monto > total + 0.005) throw new Error('El monto supera el saldo total pendiente (' + U.bs(total) + ').');
    const texto = 'Pago acumulado de ' + U.bs(monto) + (nota ? ' · ' + nota : '');
    let resto = monto, pagados = 0, regularizados = 0;
    for (const f of pend) {
      if (resto < 0.005) break;
      const parte = C.r2(Math.min(resto, srv.saldoFaltante(f)));
      try { await srv.registrarPago(f, parte, texto); }
      catch (e) { throw new Error(`Se registró ${U.bs(C.r2(monto - resto))} en ${pagados} faltante(s), pero falló el siguiente: ${e.message}`); }
      resto = C.r2(resto - parte); pagados++;
      if (parte >= srv.saldoFaltante(f) - 0.005) regularizados++;
    }
    return { monto, pagados, regularizados };
  };

  srv.nuevoCodigo = async (tabla, prefijo) => {
    const anio = new Date().getFullYear();
    const filas = await db().listar(tabla);
    const nums = filas.map((f) => String(f.codigo || '')).filter((c) => c.startsWith(`${prefijo}-${anio}-`)).map((c) => parseInt(c.split('-')[2], 10) || 0);
    return `${prefijo}-${anio}-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, '0')}`;
  };

  srv.crearLlamada = async (f) => {
    const [arq, ops] = await Promise.all([f.arqueo_id ? db().obtener('arqueos', f.arqueo_id) : Promise.resolve(null), db().listar('perfiles', { eq: { id: f.operador_id } })]);
    const op = ops[0] || {};
    const est = S.cat.estacion;
    const prodN = srv.nombreProducto(f.producto_id);
    const contenido = {
      hechos: f.origen === 'derivacion'
        ? `El ${U.fecha(String(f.derivado_en || '').slice(0, 10) || f.fecha)} se derivó a cargo del operador un faltante de efectivo de ${U.bs(f.monto)} (turno del ${U.fecha(f.fecha)}${f.turno ? ', ' + f.turno : ''}${f.producto_id ? ', producto ' + prodN : ''}), que estaba registrado a nombre de ${f.derivado_desde_nombre}. Derivado por ${f.derivado_por_nombre}. Motivo: ${f.motivo_derivacion}.`
        : f.arqueo_id
        ? `En la revisión del arqueo de caja del ${U.fecha(f.fecha)}, turno ${f.turno}, producto ${prodN}, se determinó un faltante de efectivo de ${U.bs(f.monto)}. El monto no fue entregado al momento de la revisión, por lo que el arqueo quedó registrado con faltante pendiente.`
        : `Al preparar el depósito bancario, el ${U.fecha(f.fecha)} se registró un faltante de efectivo a cargo del operador por ${U.bs(f.monto)}.${f.nota ? ' Detalle: ' + f.nota : ''}`,
      descargo: (arq && arq.justificacion) || '',
      instrucciones: `Se instruye regularizar el faltante de ${U.bs(srv.saldoFaltante(f))} entregando el monto al supervisor de turno hasta la fecha límite indicada, y cumplir el procedimiento de conteo y entrega de efectivo establecido por la estación.`,
      fecha_limite: U.sumarDias(U.hoy(), 7),
      resolucion: '',
      observaciones: '',
      lugar: est.ciudad || '',
    };
    const codigo = await srv.nuevoCodigo('llamadas_atencion', 'MEM');
    return db().insertar('llamadas_atencion', {
      codigo, faltante_id: f.id, arqueo_id: f.arqueo_id, operador_id: f.operador_id, operador_nombre: f.operador_nombre,
      operador_cargo: op.cargo || 'Operador de despacho', fecha_emision: U.hoy(), contenido, estado: 'borrador', emitido_por: yo().nombre,
      motivo_cambio: 'Llamada de atención creada',
    });
  };

  // Arqueos que pueden entrar a un depósito en el rango
  srv.arqueosParaDeposito = async (desde, hasta) => {
    const todos = await db().listar('arqueos', { desde: { fecha: desde }, hasta: { fecha: hasta }, orden: [['fecha', 'asc'], ['turno_orden', 'asc']] });
    return {
      incluibles: todos.filter((a) => ['aprobado', 'faltante_pendiente'].includes(a.estado) && !a.deposito_id),
      pendientes: todos.filter((a) => ['borrador', 'enviado', 'en_revision'].includes(a.estado)),
      yaDepositados: todos.filter((a) => a.estado === 'incluido_deposito'),
    };
  };

  // Faltantes por operador del depósito (como en el Supervisor V9): automáticos de los arqueos + filas a mano
  srv.conciliarFaltantes = (res, filas) => {
    const incluidas = (filas || []).filter((f) => !f.quitado && C.n(f.monto) > 0);
    const total = C.r2(incluidas.reduce((s, f) => s + C.n(f.monto), 0));
    const menores = C.n(res.totalMenoresFaltante);
    const restante = C.r2(res.diferenciaDeposito + total + menores);
    const cambiados = (filas || []).some((f) => f.origen === 'arqueo' && (f.quitado || Math.abs(C.n(f.monto) - C.n(f.calculado)) > 0.005));
    return { total, menores, restante, cambiados, estado: Math.abs(restante) < 0.005 ? 'cubre' : restante < 0 ? 'falta' : 'sobra' };
  };

  srv.crearDeposito = async (desde, hasta, arqueos, observacion, ajustes, motivoAjustes, filasFaltantes) => {
    if (!arqueos.length) throw new Error('No hay arqueos revisados para consolidar en ese rango.');
    const resumen = C.consolidar(arqueos, S.cat.productos, S.cat.estacion.cuentas, ajustes);
    const filas = (filasFaltantes || []).map((f) => ({ ...f, monto: C.r2(C.n(f.monto)) }));
    const conc = srv.conciliarFaltantes(resumen, filas);
    for (const f of filas.filter((x) => x.origen === 'manual')) {
      if (!f.operador_id) throw new Error('Elige el operador de cada faltante agregado a mano.');
      if (!(f.monto > 0)) throw new Error('El monto de cada faltante agregado a mano debe ser mayor que cero.');
    }
    if ((resumen.hayAjustes || conc.cambiados) && !motivoAjustes) throw new Error('Indica el motivo de los ajustes manuales.');
    resumen.hayAjustes = resumen.hayAjustes || conc.cambiados;
    resumen.motivoAjustes = resumen.hayAjustes ? motivoAjustes : null;
    resumen.faltantesRegistro = filas;
    resumen.totalFaltantesRegistro = conc.total;
    resumen.restanteFaltantes = conc.restante;
    resumen.estacion = S.cat.estacion.nombre;
    const codigo = await srv.nuevoCodigo('depositos', 'DEP');
    const dep = await db().insertar('depositos', {
      codigo, desde, hasta, arqueo_ids: arqueos.map((a) => a.id), resumen,
      total_depositar: resumen.totalDepositar, efectivo: resumen.totalDenominaciones, faltantes: conc.total,
      estado: 'vigente', observacion: observacion || null, creado_por_nombre: yo().nombre, motivo_cambio: 'Depósito creado' + (resumen.hayAjustes ? ' con ajustes manuales: ' + motivoAjustes : ''),
    });
    for (const a of arqueos) {
      await db().actualizar('arqueos', a.id, { estado: 'incluido_deposito', deposito_id: dep.id, motivo_cambio: 'Incluido en depósito ' + codigo });
    }
    // Los faltantes agregados a mano pasan al Historial de faltantes (el operador los ve y se les puede registrar pago)
    for (const f of filas.filter((x) => x.origen === 'manual')) {
      await db().insertar('faltantes', {
        arqueo_id: null, origen: 'deposito', deposito_id: dep.id, nota: f.nota || null,
        operador_id: f.operador_id, operador_nombre: f.operador, fecha: f.fecha || hasta, turno: null, producto_id: null,
        monto: f.monto, pagado: 0, pagos: [], estado: 'pendiente', registrado_por: yo().nombre,
        motivo_cambio: 'Faltante registrado en el depósito ' + codigo,
      });
    }
    return dep;
  };

  // ---- Depósito por metters (desde 2026-12-10): todos los arqueos del rango, revisados o no ----
  srv.precioDeposito = (grupoPrecio, fecha) => srv.precioEn(grupoPrecio, fecha);
  const diasEntre = (desde, hasta) => { const out = []; for (let d = desde; d <= hasta; d = U.sumarDias(d, 1)) out.push(d); return out; };
  // Líquidos del depósito (2026-12-16): P. Financiera columna L, MONTO ATC y VTA. PREC. INT. de Arq. General D. armada
  srv.planillaDeposito = async (desde, hasta) => {
    const R = await srv.cargarRango(desde, hasta);
    const planilla = {};
    R.orden.forEach((f) => {
      const d = R.dias[f];
      if (!d.arqueos.length && !Object.keys(d.correcciones || {}).length) return;
      planilla[f] = Object.fromEntries(Object.entries(d.calc.porGrupo).map(([g, p]) => [g, { monto: p.monto, pos: p.pos, difIntl: p.difIntl, difRef: p.difRef, total: p.total, vendido: p.vendido, precio: p.precio,
        arqueos: d.arqueos.filter((a) => (S.cat.productos.find((x) => x.id === a.producto_id) || {}).grupo_deposito === g).length }]));
    });
    return planilla;
  };
  srv.datosDepositoMetters = async (desde, hasta, excluirId) => {
    const [todos, depsTodos, faltantes, planilla] = await Promise.all([
      db().listar('arqueos', { desde: { fecha: desde }, hasta: { fecha: hasta }, orden: [['fecha', 'asc'], ['turno_orden', 'asc']] }),
      db().listar('depositos', { eq: { estado: 'vigente' } }),
      db().listar('faltantes', { eq: { estado: 'pendiente' } }).catch(() => []),
      srv.planillaDeposito(desde, hasta),
    ]);
    const deps = depsTodos.filter((d) => d.id !== excluirId); // al editar, sus propios días no están "ocupados"
    const usados = todos.filter((a) => a.estado !== 'borrador');
    const ocupados = {}; // día → código del depósito por metters que ya lo cubre
    deps.filter((d) => d.resumen && d.resumen.modo === 'metters' && d.desde <= hasta && d.hasta >= desde)
      .forEach((d) => (d.resumen.dias || []).forEach((dia) => { if (dia >= desde && dia <= hasta) ocupados[dia] = d.codigo; }));
    // Depósitos del sistema anterior (por arqueos revisados) que ya tienen arqueos de estos días
    const viejos = {};
    usados.filter((a) => a.deposito_id).forEach((a) => {
      const d = deps.find((x) => x.id === a.deposito_id);
      if (d) (viejos[d.codigo] = viejos[d.codigo] || new Set()).add(a.fecha);
    });
    // Días ya depositados cuya planilla subió después (corrección en Arq. General D.): falta depositar la diferencia
    const guardadas = [], guardadasDif = [];
    const ajOcup = { venta: {}, pos: {}, diferencial: {} }; // correcciones a mano hechas en esos depósitos: siguen valiendo
    deps.filter((d) => d.resumen && d.resumen.modo === 'metters' && d.desde <= hasta && d.hasta >= desde).forEach((d) => {
      const ajD = ((d.resumen.ajustes || {}).diferencial) || {};
      (d.resumen.filas || []).forEach((f) => {
        if (!(f.dia >= desde && f.dia <= hasta && f.t && !f.t.glp)) return;
        const k = f.dia + '|' + f.g;
        guardadas.push({ fecha: f.dia, grupo: f.g, monto: C.n(f.t.aDepositar) });
        guardadasDif.push({ fecha: f.dia, grupo: f.g, monto: ajD[k] != null && ajD[k] !== '' ? C.n(ajD[k]) : C.n(f.t.diferencial) });
      });
      if (!d.resumen.complementario) ['venta', 'pos', 'diferencial'].forEach((k) => Object.assign(ajOcup[k], ((d.resumen.ajustes || {})[k]) || {}));
    });
    const planOcup = Object.fromEntries(Object.entries(planilla).filter(([f]) => ocupados[f]));
    // con el GLP de esos días, para que su POS vaya a gasolina/diésel igual que en el depósito guardado
    const actual = C.depositoPlanilla(planOcup, usados.filter((a) => ocupados[a.fecha]), S.cat.productos, S.cat.estacion.cuentas, srv.precioDeposito, ajOcup);
    const filasAct = actual.filas.filter((f) => !f.t.glp);
    const usadoAj = (o, k) => o[k] != null && o[k] !== '';
    const saldosNac = C.saldoPorDepositar(guardadas, filasAct.map((f) => ({ fecha: f.dia, grupo: f.g, monto: f.t.aDepositar }))).map((x) => ({ ...x, cuenta: 'nacional' }));
    const saldosDif = C.saldoPorDepositar(guardadasDif, filasAct.map((f) => ({ fecha: f.dia, grupo: f.g, monto: usadoAj(ajOcup.diferencial, f.dia + '|' + f.g) ? C.n(ajOcup.diferencial[f.dia + '|' + f.g]) : f.t.diferencial }))).map((x) => ({ ...x, cuenta: 'diferencial' }));
    const saldos = [...saldosNac, ...saldosDif];
    // Depósito por la diferencia: el faltante nacional va como venta y el del diferencial por la vía exacta (difRef, sin redondeo)
    const planillaComp = {};
    const comp = (x) => ((planillaComp[x.fecha] = planillaComp[x.fecha] || {})[x.grupo] = planillaComp[x.fecha][x.grupo] || { monto: 0, pos: 0, difIntl: 0, difRef: 0, total: 0, vendido: 0, arqueos: 1 });
    saldosNac.forEach((x) => (comp(x).monto = x.falta));
    saldosDif.forEach((x) => (comp(x).difRef = x.falta));
    return {
      planilla, saldos, planillaComp,
      usados, borradores: todos.filter((a) => a.estado === 'borrador'),
      sinRevisar: usados.filter((a) => ['enviado', 'en_revision'].includes(a.estado)).length,
      ocupados, viejos: Object.entries(viejos).map(([codigo, s]) => ({ codigo, dias: [...s].sort() })),
      diasSinArqueos: diasEntre(desde, hasta).filter((d) => !usados.some((a) => a.fecha === d)),
      faltantesPendientes: C.faltantesPorOperador(faltantes),
    };
  };

  // Crea (sin dep) o actualiza (con dep, motivo obligatorio) un depósito por metters. Todo queda en resumen.
  srv.guardarDepositoMetters = async ({ dep = null, desde, hasta, observacion, ajustes, motivo }) => {
    const info = await srv.datosDepositoMetters(desde, hasta, dep ? dep.id : null);
    // Depósito por la diferencia: solo lo que falta depositar de días ya depositados (después de corregir Arq. General D.)
    const comp = !!(ajustes && ajustes.complementario) || !!(dep && dep.resumen && dep.resumen.complementario);
    let resumen;
    if (comp) {
      const plan = dep ? (dep.resumen.planillaComp || {}) : info.planillaComp;
      if (!Object.keys(plan).length) throw new Error('No hay nada que falte depositar en ese rango.');
      resumen = C.depositoPlanilla(plan, [], S.cat.productos, S.cat.estacion.cuentas, srv.precioDeposito, ajustes);
      resumen.complementario = true; resumen.planillaComp = plan;
      resumen.dias = []; // no ocupa días: los días siguen en su depósito original
    } else {
      if (!info.usados.length) throw new Error('No hay arqueos en ese rango.');
      const ocup = Object.keys(info.ocupados);
      if (ocup.length) throw new Error(`Estos días ya están en otro depósito: ${ocup.map((d) => U.fecha(d) + ' (' + info.ocupados[d] + ')').join(', ')}.`);
      resumen = C.depositoPlanilla(info.planilla, info.usados, S.cat.productos, S.cat.estacion.cuentas, srv.precioDeposito, ajustes);
    }
    motivo = String(motivo || '').trim();
    if ((dep || resumen.hayAjustes) && !motivo) throw new Error(dep ? 'Indica el motivo de los cambios.' : 'Indica el motivo de los ajustes manuales.');
    resumen.motivoAjustes = resumen.hayAjustes ? motivo : null;
    resumen.estacion = S.cat.estacion.nombre;
    const campos = {
      arqueo_ids: comp ? [] : info.usados.map((a) => a.id), resumen,
      total_depositar: resumen.totalDepositar, efectivo: resumen.totalDenominaciones, faltantes: resumen.totalFaltantesDep,
      observacion: observacion || null,
    };
    if (dep) return db().actualizar('depositos', dep.id, { ...campos, motivo_cambio: 'Depósito editado: ' + motivo });
    const codigo = await srv.nuevoCodigo('depositos', 'DEP');
    return db().insertar('depositos', {
      codigo, desde, hasta, ...campos, estado: 'vigente', creado_por_nombre: yo().nombre,
      motivo_cambio: (comp ? 'Depósito por la diferencia (corrección de Arq. General D.)' : 'Depósito creado desde P. Financiera y VTA. PREC. INT.') + (resumen.hayAjustes ? ' con ajustes manuales: ' + motivo : ''),
    });
  };
  srv.crearDepositoMetters = (desde, hasta, observacion, ajustes, motivo) => srv.guardarDepositoMetters({ desde, hasta, observacion, ajustes, motivo });

  srv.anularDeposito = async (dep, motivo) => {
    const arqs = await db().listar('arqueos', { eq: { deposito_id: dep.id } });
    for (const a of arqs) {
      await db().actualizar('arqueos', a.id, { estado: a.resultado, deposito_id: null, motivo_cambio: 'Depósito ' + dep.codigo + ' anulado' });
    }
    return db().actualizar('depositos', dep.id, { estado: 'anulado', motivo_cambio: 'Depósito anulado: ' + motivo });
  };

  // ===================== Precios por fecha =====================
  // Precio de un grupo de precio (ge, diesel, gnv, glp) vigente en una fecha; si no hay historial, el actual
  srv.precioEn = (grupoPrecio, fecha) => {
    const h = C.precioEnFecha(S.cat.preciosHist, grupoPrecio, fecha);
    const p = h || S.cat.precios[grupoPrecio] || {};
    return { nac: C.n(p.nac), intl: p.intl == null ? null : C.n(p.intl), ref: p.ref == null ? null : C.n(p.ref), desde: h ? h.vigente_desde : null };
  };
  srv.agregarPrecioHistorial = async ({ grupo, nac, intl, ref, vigente_desde, motivo }) => {
    if (!vigente_desde) throw new Error('Indica desde qué fecha rige el precio.');
    if (vigente_desde > U.hoy()) throw new Error('Para un precio futuro, cámbialo en la tabla de arriba el día que empiece a regir.');
    if (!(C.n(nac) > 0)) throw new Error('El precio nacional debe ser mayor que cero.');
    const fila = { estacion_id: 1, grupo, nac: C.r2(C.n(nac)), intl: intl === '' || intl == null ? null : C.r2(C.n(intl)), ref: ref === '' || ref == null ? null : C.r2(C.n(ref)), vigente_desde, registrado_por: yo().nombre, motivo_cambio: motivo };
    const r = await db().upsert('precios_historial', [fila], ['estacion_id', 'grupo', 'vigente_desde']);
    await srv.cargarCatalogos();
    return r;
  };

  // ===================== Cierre diario (Arq. General D. + P. Financiera) =====================
  // Líquidos de la planilla: los activos y también los inactivos con dispensadores (GNV), que el Excel muestra en cero
  const liquidosCierre = () => S.cat.productos.filter((p) => p.tipo !== 'glp' && (p.activo || (p.dispensadores || []).length));
  // Precio por grupo de depósito (gasolina, diesel, gnv) para una fecha
  srv.preciosCierre = (fecha) => {
    const out = {};
    liquidosCierre().forEach((p) => { if (!out[p.grupo_deposito]) out[p.grupo_deposito] = srv.precioEn(p.grupo_precio, fecha); });
    return out;
  };

  // Junta todo lo que necesita la pantalla del cierre de una fecha
  srv.cargarCierre = async (fecha) => {
    const [existentes, arqueosDia, anteriores, ventas] = await Promise.all([
      db().listar('cierres_diarios', { eq: { fecha } }),
      db().listar('arqueos', { eq: { fecha }, orden: [['turno_orden', 'asc'], ['enviado_en', 'asc']] }),
      db().listar('cierres_diarios', { hasta: { fecha: U.sumarDias(fecha, -1) }, orden: [['fecha', 'desc']], limite: 1 }),
      db().listar('ventas_facturadas', { eq: { fecha } }),
    ]);
    const cierre = existentes[0] || null;
    const arqueos = arqueosDia.filter((a) => a.estado !== 'borrador');
    const pendientes = arqueosDia.filter((a) => ['borrador', 'enviado', 'en_revision'].includes(a.estado));
    const anterior = anteriores[0] || null;
    const facturado = {};
    srv.llenarFacturado(facturado, ventas);
    const datos = cierre ? U.copia(cierre.datos) : srv.datosInicialesCierre(fecha, arqueos, anterior);
    // productos o mangueras nuevos desde que se guardó el cierre
    if (cierre) srv.datosInicialesCierre(fecha, arqueos, anterior).mangueras.forEach((m) => { if (!datos.mangueras.some((x) => x.producto_id === m.producto_id && x.disp === m.disp && x.lado === m.lado)) datos.mangueras.push(m); });
    return { fecha, cierre, datos, arqueos, pendientes, anterior, facturado, ventas };
  };

  srv.datosInicialesCierre = (fecha, arqueos, anterior) => {
    const ayer = U.sumarDias(fecha, -1);
    const mangueras = [];
    liquidosCierre().forEach((p) => (p.dispensadores || []).forEach((d) => d.mangueras.forEach((lado) => {
      const deProd = arqueos.filter((a) => a.producto_id === p.id);
      const lect = (a) => ((a.datos && a.datos.mangueras) || []).find((x) => x.disp === d.id && x.lado === lado);
      const prev = anterior && ((anterior.datos && anterior.datos.mangueras) || []).find((x) => x.producto_id === p.id && x.disp === d.id && x.lado === lado);
      const primero = deProd.find((a) => lect(a) && lect(a).ini !== '');
      const ultimo = deProd.slice().reverse().find((a) => lect(a) && lect(a).fin !== '');
      let ini = '', origenIni = 'Escribe la lectura de las 0:00 del día anterior.';
      if (prev && prev.fin !== '' && prev.fin != null) { ini = prev.fin; origenIni = anterior.fecha === ayer ? 'Final del cierre de ayer.' : `Final del cierre del ${U.fecha(anterior.fecha)}.`; }
      else if (primero) { ini = lect(primero).ini; origenIni = `Inicial del turno ${primero.turno} (${primero.operador_nombre}).`; }
      let fin = '', origenFin = 'Sin arqueos de este día: escribe la lectura de las 0:00.';
      if (ultimo) { fin = lect(ultimo).fin; origenFin = `Final del turno ${ultimo.turno}: corrígela con la lectura de las 0:00.`; }
      mangueras.push({ producto_id: p.id, disp: d.id, lado, ini: ini === null ? '' : String(ini), fin: fin === null ? '' : String(fin), origenIni, origenFin });
    })));
    const salidas = {};
    const r = C.calcularCierre({ productos: liquidosCierre(), mangueras, precios: srv.preciosCierre(fecha), arqueos });
    r.grupos.forEach((g) => {
      const sug = r.porGrupo[g].sugerido;
      salidas[g] = { calibracion: sug.calibracion, muestras: sug.muestras, consumo: sug.consumo, post_pago: 0, anticipado: 0, instructivo: 0 };
    });
    return { mangueras, salidas, boletas: {} };
  };

  /* ===================== Arq. General D. central (2026-12-16) =====================
     Cada día se arma en vivo con C.armarDia: INICIO = FINAL del día anterior, FINAL / salidas / POS de los arqueos,
     y encima las correcciones de admin/supervisor guardadas celda por celda en cierres_diarios.datos.correcciones. */
  const productosArq = () => S.cat.productos.filter((p) => p.tipo !== 'glp' && (p.dispensadores || []).length);
  // Cierres viejos (antes del 2026-12-16) guardaban ini/fin y salidas completas: lo que difiere de lo automático cuenta como corrección
  const correccionesDe = (cierre, auto) => {
    if (!cierre) return {};
    const d = cierre.datos || {};
    if (d.correcciones) return d.correcciones;
    const out = {};
    const marca = { por: cierre.creado_por_nombre || 'Cierre anterior', en: cierre.updated_at || cierre.created_at };
    (d.mangueras || []).forEach((m) => ['ini', 'fin'].forEach((k) => {
      const a = auto.mangueras.find((x) => x.producto_id === m.producto_id && x.disp === m.disp && x.lado === m.lado);
      if (!a || C.vacio(m[k])) return;
      if (C.vacio(a.auto[k]) || Math.abs(C.n(m[k]) - C.n(a.auto[k])) > 0.0005) out[C.claveManguera(m.producto_id, m.disp, m.lado, k)] = { valor: C.n(m[k]), ...marca };
    }));
    Object.entries(d.salidas || {}).forEach(([g, sal]) => Object.entries(sal || {}).forEach(([k, v]) => {
      const au = ((auto.auto.salidas || {})[g] || {})[k];
      if (C.SALIDAS_DIA.includes(k) && !C.vacio(v) && Math.abs(C.n(v) - C.n(au)) > 0.0005) out[`s|${g}|${k}`] = { valor: C.n(v), ...marca };
    }));
    Object.entries(d.boletas || {}).forEach(([g, b]) => Object.entries(b || {}).forEach(([k, v]) => { if (!C.vacio(v)) out[`b|${g}|${k}`] = { valor: String(v), ...marca }; }));
    return out;
  };
  srv.armarDiaDe = (fecha, arqueosDia, cierre, finalesAnteriores) => {
    const base = { fecha, productos: productosArq(), arqueos: arqueosDia, finalesAnteriores };
    const auto = C.armarDia({ ...base, correcciones: {} });
    const correcciones = correccionesDe(cierre, auto);
    return { armado: C.armarDia({ ...base, correcciones }), correcciones };
  };
  // Arma todos los días de un rango. Para el INICIO del primer día busca hacia atrás (hasta 40 días) el último FINAL conocido.
  srv.cargarRango = async (desde, hasta) => {
    const previo = U.sumarDias(desde, -40);
    const [arqs, cierres, ventas] = await Promise.all([
      db().listar('arqueos', { desde: { fecha: previo }, hasta: { fecha: hasta } }),
      db().listar('cierres_diarios', { desde: { fecha: previo }, hasta: { fecha: hasta } }),
      db().listar('ventas_facturadas', { desde: { fecha: desde }, hasta: { fecha: hasta } }),
    ]);
    const validos = arqs.filter((a) => a.estado !== 'borrador');
    const conDatos = new Set([...validos.map((a) => a.fecha), ...cierres.map((c) => c.fecha)]);
    const antes = [...conDatos].filter((f) => f < desde).sort();
    const inicio = antes.length ? antes[0] : desde;
    let finales = {};
    const dias = {}, orden = [];
    U.diasEntre(inicio, hasta).forEach((f) => {
      const cierre = cierres.find((c) => c.fecha === f) || null;
      const arqueos = validos.filter((a) => a.fecha === f);
      const { armado, correcciones } = srv.armarDiaDe(f, arqueos, cierre, finales);
      finales = { ...finales, ...C.finalesDe(armado) };
      if (f < desde) return;
      const facturado = srv.llenarFacturado({}, ventas.filter((v) => v.fecha === f));
      const precios = srv.preciosCierre(f);
      const calc = srv.calcularCierre(f, armado, arqueos, facturado);
      dias[f] = { fecha: f, cierre, armado, correcciones, arqueos, facturado, precios, calc, pendientes: arqs.filter((a) => a.fecha === f && ['borrador', 'enviado', 'en_revision'].includes(a.estado)) };
      orden.push(f);
    });
    return { dias, orden };
  };
  // Forma de "cierre guardado" que espera la exportación a Excel, armada con los valores en vivo del día
  srv.cierreParaExcel = (d) => ({ id: d.cierre && d.cierre.id, fecha: d.fecha, estado: 'borrador', observacion: d.cierre && d.cierre.observacion,
    datos: { ...d.armado, precios: d.precios }, calculo: { porGrupo: d.calc.porGrupo, totales: d.calc.totales, mangueras: d.calc.mangueras }, deposito_total: d.calc.totales.deposito });
  // Guarda (o quita, con valor vacío) la corrección de una celda. Nunca toca los arqueos de los operadores.
  // Una corrección a la vez: cada una vuelve a leer el día justo antes de escribir, así dos casillas guardadas seguidas no se pisan
  let colaCorrecciones = Promise.resolve();
  srv.corregirCelda = (fecha, clave, valor, anterior) => {
    const vacio = valor === null || valor === undefined || String(valor).trim() === '';
    if (!vacio && !clave.startsWith('b|') && Number.isNaN(C.numMano(valor))) return Promise.reject(new Error(`«${valor}» no es un número. Escribe por ejemplo 1234,5 (o borra la casilla para volver al automático).`));
    const p = colaCorrecciones.then(() => guardarCorreccion(fecha, clave, valor, anterior));
    colaCorrecciones = p.catch(() => {});
    return p;
  };
  const guardarCorreccion = async (fecha, clave, valor, anterior) => {
    if (!srv.esGestor || !srv.esGestor()) throw new Error('Solo el administrador o el supervisor pueden corregir Arq. General D.');
    const filas = await db().listar('cierres_diarios', { eq: { fecha } });
    const cierre = filas[0] || null;
    let correcciones = {};
    if (cierre) {
      const d = cierre.datos || {};
      if (d.correcciones) correcciones = U.copia(d.correcciones);
      else {
        // cierre con el formato viejo: se convierte una sola vez a correcciones
        const previo = await srv.cargarRango(fecha, fecha);
        correcciones = U.copia((previo.dias[fecha] || {}).correcciones || {});
      }
    }
    const vacio = valor === null || valor === undefined || String(valor).trim() === '';
    const esTexto = clave.startsWith('b|');
    const txt = vacio ? 'automático' : esTexto ? String(valor).trim() : C.numMano(valor);
    if (vacio) delete correcciones[clave];
    else correcciones[clave] = { valor: txt, por: yo().nombre, en: ahora(), anterior: anterior === undefined ? null : anterior };
    const motivo = `Arq. General D. ${U.fecha(fecha)}: ${clave} → ${txt}`;
    if (cierre) return db().actualizar('cierres_diarios', cierre.id, { datos: { ...(cierre.datos || {}), correcciones }, motivo_cambio: motivo });
    return db().insertar('cierres_diarios', { estacion_id: 1, fecha, estado: 'borrador', datos: { correcciones }, calculo: {}, deposito_total: 0, creado_por_nombre: yo().nombre, motivo_cambio: motivo });
  };

  // facturado: {grupo: importe del libro de ventas, pgat: {grupo: facturas de pago anticipado (PGAT)}}
  srv.llenarFacturado = (facturado, ventas) => {
    facturado.pgat = {};
    ventas.forEach((v) => { facturado[v.grupo] = C.n(v.importe); if (C.n(v.pago_anticipado)) facturado.pgat[v.grupo] = C.n(v.pago_anticipado); });
    return facturado;
  };
  // Pago anticipado facturado en el día: el detectado en el libro (PGAT), salvo que se haya corregido a mano en el cierre
  srv.pagosAnticipadosDia = (datos, facturado) => ({ ...((facturado || {}).pgat || {}), ...((datos || {}).pagos_anticipados || {}) });
  srv.calcularCierre = (fecha, datos, arqueos, facturado) =>
    C.calcularCierre({ productos: liquidosCierre(), mangueras: datos.mangueras, salidas: datos.salidas, pos: datos.pos, otros: datos.otros, precios: srv.preciosCierre(fecha), arqueos, facturado, pagosAnticipados: srv.pagosAnticipadosDia(datos, facturado) });

  // Guarda el cierre (borrador o cerrado). cerrar: true cierra el día; estado 'borrador' con motivo lo reabre.
  srv.guardarCierre = async ({ fecha, cierre, datos, arqueos, facturado, observacion, estado, motivo }) => {
    // Día ya cerrado: solo cambian las boletas de depósito y la observación (el cálculo queda como se cerró)
    if (cierre && cierre.estado === 'cerrado' && estado === 'cerrado') {
      return db().actualizar('cierres_diarios', cierre.id, { datos: { ...cierre.datos, boletas: U.copia(datos.boletas || {}) }, observacion: observacion || null, motivo_cambio: motivo });
    }
    const calc = srv.calcularCierre(fecha, datos, arqueos, facturado);
    const val = C.validarCierre(calc);
    if (estado === 'cerrado' && val.errores.length) { const e = new Error(val.errores.join('\n')); e.lista = val.errores; throw e; }
    const limpio = U.copia(datos);
    limpio.precios = srv.preciosCierre(fecha);
    const fila = {
      fecha, estado, datos: limpio, calculo: { porGrupo: calc.porGrupo, totales: calc.totales, mangueras: calc.mangueras, avisos: val.avisos },
      deposito_total: calc.totales.deposito, observacion: observacion || null,
      ...(estado === 'cerrado' && (!cierre || cierre.estado !== 'cerrado') ? { cerrado_por_nombre: yo().nombre, cerrado_en: ahora() } : {}),
      motivo_cambio: motivo,
    };
    if (cierre) return db().actualizar('cierres_diarios', cierre.id, fila);
    return db().insertar('cierres_diarios', { ...fila, estacion_id: 1, creado_por_nombre: yo().nombre });
  };

  // ===================== Libro de ventas (Excel descargado de Hydra) =====================
  srv.leerLibroVentas = async (archivo) => {
    if (!window.XLSX) throw new Error('No se encontró la librería de Excel.');
    const wb = XLSX.read(await archivo.arrayBuffer(), { type: 'array', cellDates: true });
    const hoja = wb.Sheets[wb.SheetNames[0]];
    const filas = XLSX.utils.sheet_to_json(hoja, { header: 1, raw: true, defval: null });
    const enc = (filas[0] || []).map((x) => String(x || '').toUpperCase());
    if (!/FECHA/.test(enc[2] || '') || !/IMPORTE/.test(enc[8] || '') || !/PRODUCTO/.test(enc[16] || '') || !/ESTADO/.test(enc[18] || ''))
      throw new Error('El archivo no tiene el formato del libro de ventas de Hydra (columnas C FECHA DE LA FACTURA, I IMPORTE TOTAL, Q TIPO DE PRODUCTO, S ESTADO).');
    return { ...C.resumirLibroVentas(filas.slice(1)), facturasLibro: C.facturasDeLibro(filas.slice(1)) };
  };
  // Libro copiado de Excel (columnas A a V) y pegado en la pantalla: filas separadas por tabuladores
  srv.leerLibroPegado = (texto) => {
    const filas = String(texto || '').replace(/\r/g, '').split('\n').filter((l) => l.trim()).map((l) => l.split('\t'));
    if (filas.length && /FECHA/i.test(filas[0][2] || '')) filas.shift(); // trae la fila de títulos
    if (!filas.length) throw new Error('No hay nada pegado.');
    if (filas.some((f) => f.length < 19)) throw new Error('Copia las columnas A a V del libro de ventas de Hydra (desde N° hasta ACL) y pégalas aquí.');
    return { ...C.resumirLibroVentas(filas), facturasLibro: C.facturasDeLibro(filas) };
  };
  srv.guardarLibroVentas = async (resumen, nombreArchivo, avance) => {
    const filas = resumen.dias.map((d) => ({ estacion_id: 1, fecha: d.fecha, grupo: d.grupo, importe: d.importe, facturas: d.facturas, anuladas: d.anuladas, pago_anticipado: d.pago_anticipado || 0, archivo: nombreArchivo, importado_por: yo().nombre, motivo_cambio: 'Libro de ventas importado: ' + nombreArchivo }));
    await db().upsert('ventas_facturadas', filas, ['estacion_id', 'fecha', 'grupo']);
    // Facturas una por una (migración 2026-12-17): si la tabla aún no existe, los totales quedan guardados igual
    const fact = (resumen.facturasLibro || []).map((f) => ({ ...f, estacion_id: 1, archivo: nombreArchivo, importado_por: yo().nombre }));
    if (!fact.length) return { facturas: 0 };
    try { const r = await db().guardarLote('facturas_ventas', fact, ['estacion_id', 'numero_factura', 'codigo_autorizacion'], avance); return { facturas: fact.length, soloMemoria: r && r.soloMemoria }; }
    catch (e) { return { facturas: 0, error: e.message }; }
  };
  srv.listarFacturas = async (desde, hasta) => {
    try { return await db().listar('facturas_ventas', { desde: { fecha: desde }, hasta: { fecha: hasta }, orden: [['fecha', 'asc'], ['numero_factura', 'asc']] }); }
    catch (e) { return null; } // tabla sin crear (falta la migración 2026-12-17)
  };

  // ================= Desempeño de operadores (migración 2026-12-15) =================
  const D = () => S.desempeno;
  const soloAdmin = () => { if (!srv.esAdmin()) throw new Error('Solo el administrador puede hacer esto.'); };
  const motivoObligatorio = (m) => { m = String(m || '').trim(); if (m.length < 3) throw new Error('Escribe el motivo.'); return m; };

  // Configuración: si la migración no se ejecutó o no hay fila, se usan los valores iniciales
  srv.desempenoConfig = async () => {
    const filas = await db().listar('desempeno_config', { eq: { id: 1 } }).catch(() => []);
    const base = U.copia(D().DEFAULT_CONFIG);
    const c = filas[0] && filas[0].config ? filas[0].config : {};
    return { ...base, ...c, grupos: { ...base.grupos, ...(c.grupos || {}) }, variables: Object.fromEntries(Object.entries(base.variables).map(([k, v]) => [k, { ...v, ...((c.variables || {})[k] || {}) }])), puntos_nivel: { ...base.puntos_nivel, ...(c.puntos_nivel || {}) } };
  };
  srv.guardarDesempenoConfig = async (config, motivo) => {
    soloAdmin();
    const m = motivoObligatorio(motivo);
    const filas = await db().listar('desempeno_config', { eq: { id: 1 } });
    if (filas.length) return db().actualizar('desempeno_config', 1, { config, motivo_cambio: 'Configuración del desempeño: ' + m });
    return db().insertar('desempeno_config', { id: 1, estacion_id: 1, config, motivo_cambio: 'Configuración del desempeño: ' + m });
  };

  // Contratos
  srv.contratos = () => db().listar('contratos', { orden: [['fecha_fin', 'desc']] });
  srv.asignaciones = (contratoId) => db().listar('contratos_operador', contratoId ? { eq: { contrato_id: contratoId } } : {});
  srv.guardarContrato = async ({ id, nombre, fecha_fin }, motivo) => {
    soloAdmin();
    nombre = String(nombre || '').trim();
    if (!nombre) throw new Error('Escribe el nombre del contrato (por ejemplo «Contrato 2027»).');
    if (!fecha_fin) throw new Error('Indica la fecha de fin.');
    if (id) return db().actualizar('contratos', id, { nombre, fecha_fin, motivo_cambio: 'Contrato modificado: ' + motivoObligatorio(motivo) });
    return db().insertar('contratos', { estacion_id: 1, nombre, fecha_fin, estado: 'vigente', motivo_cambio: 'Contrato creado' });
  };
  srv.asignarOperador = async (contratoId, operadorId, fechaInicio) => {
    soloAdmin();
    if (!fechaInicio) throw new Error('Indica la fecha de inicio.');
    const ex = (await srv.asignaciones(contratoId)).find((x) => x.operador_id === operadorId);
    if (ex) return db().actualizar('contratos_operador', ex.id, { fecha_inicio: fechaInicio, motivo_cambio: 'Fecha de inicio modificada' });
    return db().insertar('contratos_operador', { estacion_id: 1, contrato_id: contratoId, operador_id: operadorId, fecha_inicio: fechaInicio, motivo_cambio: 'Operador agregado al contrato' });
  };

  // Faltas del contrato
  srv.faltas = () => db().listar('faltas_catalogo', { orden: [['orden', 'asc']] });
  srv.guardarFalta = async ({ id, texto, nivel, activo, orden }) => {
    soloAdmin();
    texto = String(texto || '').trim();
    if (!texto) throw new Error('Escribe la falta.');
    if (!['leve', 'grave'].includes(nivel)) throw new Error('Elige el nivel: leve o grave.');
    const fila = { texto, nivel, activo: activo !== false, orden: C.n(orden) };
    if (id) return db().actualizar('faltas_catalogo', id, { ...fila, motivo_cambio: 'Falta modificada' });
    return db().insertar('faltas_catalogo', { estacion_id: 1, ...fila, motivo_cambio: 'Falta agregada' });
  };

  // Memorándums
  srv.memorandums = (operadorId) => db().listar('memorandums', { ...(operadorId ? { eq: { operador_id: operadorId } } : {}), orden: [['fecha', 'desc'], ['codigo', 'desc']] });
  srv.textoMemorandum = (config, { codigo, operador, falta, fecha, sancion }) => D().llenarPlantilla(config.plantilla_memorandum, {
    codigo: codigo || '(sin código)', nombre: operador ? operador.nombre : '', cargo: operador ? operador.cargo || '' : '',
    fecha: U.fecha(fecha), falta: falta ? falta.texto : '', nivel: falta ? falta.nivel : '',
    sancion: sancion || (falta && falta.nivel === 'grave' ? 'Falta grave: causal de resolución de contrato según la cláusula de faltas y sanciones.' : 'Llamada de atención escrita.'),
  });
  srv.guardarMemorandum = async ({ id, operador, falta, fecha, contenido }) => {
    soloAdmin();
    if (!operador) throw new Error('Elige el operador.');
    if (!falta) throw new Error('Elige la falta.');
    if (!fecha) throw new Error('Indica la fecha.');
    const fila = { operador_id: operador.id, operador_nombre: operador.nombre, falta_id: falta.id, falta_texto: falta.texto, nivel: falta.nivel, fecha, contenido: contenido || '' };
    if (id) return db().actualizar('memorandums', id, { ...fila, motivo_cambio: 'Memorándum editado' });
    const codigo = await srv.nuevoCodigo('memorandums', 'MEM');
    return db().insertar('memorandums', { estacion_id: 1, codigo, ...fila, contenido: String(fila.contenido).replace('(sin código)', codigo), estado: 'borrador', motivo_cambio: 'Memorándum creado' });
  };
  srv.emitirMemorandum = (m) => { soloAdmin(); return db().actualizar('memorandums', m.id, { estado: 'emitido', emitido_por: yo().nombre, motivo_cambio: 'Memorándum emitido' }); };

  // Advertencias por errores de trabajo (solo las emite el administrador; Magaiber, 2026-12-16)
  srv.tiposAdvertencia = () => db().listar('advertencias_tipos', { orden: [['orden', 'asc'], ['texto', 'asc']] });
  srv.guardarTipoAdvertencia = async ({ id, texto, activo, orden }) => {
    soloAdmin();
    texto = String(texto || '').trim();
    if (!texto) throw new Error('Escribe el tipo de error.');
    const fila = { texto, activo: activo !== false, orden: C.n(orden) };
    if (id) return db().actualizar('advertencias_tipos', id, { ...fila, motivo_cambio: 'Tipo de advertencia modificado' });
    const tipos = await srv.tiposAdvertencia();
    const igual = tipos.find((t) => t.texto.toLowerCase() === texto.toLowerCase());
    if (igual) return igual;
    return db().insertar('advertencias_tipos', { estacion_id: 1, ...fila, orden: fila.orden || tipos.length + 1, motivo_cambio: 'Tipo de advertencia agregado' });
  };
  srv.advertencias = (filtro = {}) => db().listar('advertencias', { eq: filtro, orden: [['fecha', 'desc'], ['codigo', 'desc']] });
  // tipo = fila de la lista, o texto nuevo con agregarALista = true para sumarlo a la lista
  srv.emitirAdvertencia = async ({ operador, arqueo, tipo, tipoNuevo, agregarALista, detalle, fecha }) => {
    soloAdmin();
    if (!operador) throw new Error('Elige el operador.');
    if (!fecha) throw new Error('Indica la fecha.');
    tipoNuevo = String(tipoNuevo || '').trim();
    detalle = String(detalle || '').trim();
    if (!tipo && !tipoNuevo) throw new Error('Elige el error de la lista o escríbelo.');
    if (!tipo && agregarALista) tipo = await srv.guardarTipoAdvertencia({ texto: tipoNuevo });
    const codigo = await srv.nuevoCodigo('advertencias', 'ADV');
    return db().insertar('advertencias', {
      estacion_id: 1, codigo, operador_id: operador.id, operador_nombre: operador.nombre, arqueo_id: arqueo ? arqueo.id : null,
      tipo_id: tipo ? tipo.id : null, tipo_texto: tipo ? tipo.texto : tipoNuevo, detalle, fecha, emitido_por: yo().nombre,
      motivo_cambio: 'Advertencia emitida',
    });
  };
  srv.anularAdvertencia = (adv, motivo) => { soloAdmin(); return db().actualizar('advertencias', adv.id, { estado: 'anulada', motivo_cambio: 'Advertencia anulada: ' + motivoObligatorio(motivo) }); };
  srv.entendidoAdvertencia = (adv) => db().actualizar('advertencias', adv.id, { visto_en: ahora(), motivo_cambio: 'El operador marcó «Entendido»' });

  // Atrasos y faltas al turno
  srv.novedades = (operadorId) => db().listar('asistencia_novedades', { ...(operadorId ? { eq: { operador_id: operadorId } } : {}), orden: [['fecha', 'desc']] });
  srv.registrarNovedad = async ({ operador, fecha, tipo, minutos, nota }) => {
    soloAdmin();
    if (!operador) throw new Error('Elige el operador.');
    if (!fecha) throw new Error('Indica la fecha.');
    if (!['atraso', 'falta'].includes(tipo)) throw new Error('Elige si es atraso o falta al turno.');
    return db().insertar('asistencia_novedades', { estacion_id: 1, operador_id: operador.id, operador_nombre: operador.nombre, fecha, tipo, minutos: tipo === 'atraso' ? C.n(minutos) : null, nota: nota || null, registrado_por: yo().nombre, motivo_cambio: tipo === 'atraso' ? 'Atraso registrado' : 'Falta al turno registrada' });
  };

  // Datos de un operador para el cálculo (RLS / filtro local ya limita al operador lo suyo)
  async function datosOperador(operadorId) {
    const [arqueos, faltantes, memorandums, novedades, advertencias] = await Promise.all([
      db().listar('arqueos', { eq: { operador_id: operadorId } }),
      db().listar('faltantes', { eq: { operador_id: operadorId } }),
      db().listar('memorandums', { eq: { operador_id: operadorId } }),
      db().listar('asistencia_novedades', { eq: { operador_id: operadorId } }),
      // Sin la migración 2026-12-16 la tabla no existe: se calcula sin advertencias
      db().listar('advertencias', { eq: { operador_id: operadorId } }).catch(() => []),
    ]);
    return { arqueos, faltantes, memorandums, novedades, advertencias };
  }

  // Desempeño de un operador en un contrato; mes = 'YYYY-MM' o vacío para todo el contrato
  srv.desempenoOperador = async (operadorId, contrato, { mes, config } = {}) => {
    const cfg = config || (await srv.desempenoConfig());
    const asig = (await srv.asignaciones(contrato.id)).find((x) => x.operador_id === operadorId);
    if (!asig) return null;
    const per = D().periodoContrato(contrato, asig, U.hoy());
    const entrada = { ...(await datosOperador(operadorId)), config: cfg, hoy: U.hoy() };
    let { desde, hasta } = per;
    if (mes) { const [y, m] = mes.split('-').map(Number); const fin = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); desde = desde > mes + '-01' ? desde : mes + '-01'; hasta = hasta < fin ? hasta : fin; }
    const resultado = D().calcular({ ...entrada, desde, hasta });
    return { periodo: { desde, hasta }, inicio: asig.fecha_inicio, resultado, meses: D().porMes(entrada, per.desde, per.hasta) };
  };

  // Ranking de un contrato (si ya se cerró, devuelve el ranking congelado)
  srv.rankingContrato = async (contrato, { mes } = {}) => {
    if (!mes) {
      const cierres = await db().listar('desempeno_cierres', { eq: { contrato_id: contrato.id } });
      if (cierres.length) return { congelado: true, cierre: cierres[0], filas: cierres[0].resultado.filas, config: cierres[0].resultado.config };
    }
    const cfg = await srv.desempenoConfig();
    const [asigs, perfiles] = await Promise.all([srv.asignaciones(contrato.id), db().listar('perfiles')]);
    const filas = [];
    for (const a of asigs) {
      const p = perfiles.find((x) => x.id === a.operador_id);
      const r = await srv.desempenoOperador(a.operador_id, contrato, { mes, config: cfg });
      if (r) filas.push({ operador: { id: a.operador_id, nombre: p ? p.nombre : '?', cargo: p ? p.cargo : '' }, inicio: a.fecha_inicio, periodo: r.periodo, resultado: r.resultado });
    }
    return { congelado: false, filas: D().ranking(filas), config: cfg };
  };

  srv.cerrarContrato = async (contrato, motivo) => {
    soloAdmin();
    const m = motivoObligatorio(motivo);
    if (contrato.estado === 'cerrado') throw new Error('El contrato ya está cerrado.');
    const rk = await srv.rankingContrato(contrato);
    await db().insertar('desempeno_cierres', { estacion_id: 1, contrato_id: contrato.id, cerrado_por: yo().nombre, resultado: { config: rk.config, filas: rk.filas, fecha: ahora() }, motivo_cambio: 'Ranking congelado: ' + m });
    return db().actualizar('contratos', contrato.id, { estado: 'cerrado', motivo_cambio: 'Contrato cerrado: ' + m });
  };
})();
