/* SAES · operaciones del negocio (flujo del arqueo, faltantes, llamadas, depósitos) */
(function () {
  const S = window.SAES; const U = S.u; const C = S.calc;
  const db = () => S.db;
  const yo = () => S.db.perfil();
  const ahora = () => new Date().toISOString();

  const srv = (S.srv = {});
  S.cat = { productos: [], precios: {}, estacion: null };

  srv.cargarCatalogos = async () => {
    const [productos, precios, est] = await Promise.all([
      db().listar('productos', { orden: [['orden', 'asc']] }),
      db().listar('precios'),
      db().listar('estacion'),
    ]);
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
  srv.guardarRevision = async (a, { datos, precios, observacion, motivo, estado }) => {
    const prod = srv.producto(a.producto_id);
    const cols = srv.columnasCalculo(prod, datos, precios);
    return db().actualizar('arqueos', a.id, {
      datos, precios, ...cols, observacion_supervisor: observacion || null, estado: estado || 'en_revision',
      revisor_id: yo().id, revisor_nombre: yo().nombre, motivo_cambio: motivo,
    });
  };

  srv.aprobar = (a, cambios) => srv.guardarRevision(a, { ...cambios, estado: 'aprobado' });

  srv.registrarFaltante = async (a, cambios) => {
    const act = await srv.guardarRevision(a, { ...cambios, estado: 'faltante_pendiente' });
    await db().insertar('faltantes', {
      arqueo_id: act.id, operador_id: act.operador_id, operador_nombre: act.operador_nombre, fecha: act.fecha, turno: act.turno,
      producto_id: act.producto_id, monto: C.r2(-act.diferencia), pagado: 0, pagos: [], estado: 'pendiente', registrado_por: yo().nombre,
      motivo_cambio: 'Faltante registrado en la revisión',
    });
    return act;
  };

  srv.devolver = (a, motivo) => db().actualizar('arqueos', a.id, { estado: 'enviado', motivo_cambio: 'Devuelto al operador: ' + motivo });

  // Pago (total o parcial) de un faltante pendiente
  srv.registrarPago = async (f, monto, nota) => {
    monto = C.r2(C.n(monto));
    const saldo = C.r2(f.monto - f.pagado);
    if (!(monto > 0)) throw new Error('El monto debe ser mayor que cero.');
    if (monto > saldo + 0.005) throw new Error('El monto supera el saldo pendiente (' + U.bs(saldo) + ').');
    const pagado = C.r2(f.pagado + monto);
    const pagos = [...(f.pagos || []), { fecha: ahora(), monto, nota: nota || '', registrado_por: yo().nombre }];
    return db().actualizar('faltantes', f.id, { pagado, pagos, estado: pagado >= f.monto - 0.005 ? 'regularizado' : 'pendiente', motivo_cambio: 'Pago de faltante: ' + U.bs(monto) + (nota ? ' · ' + nota : '') });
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
      hechos: f.arqueo_id
        ? `En la revisión del arqueo de caja del ${U.fecha(f.fecha)}, turno ${f.turno}, producto ${prodN}, se determinó un faltante de efectivo de ${U.bs(f.monto)}. El monto no fue entregado al momento de la revisión, por lo que el arqueo quedó registrado con faltante pendiente.`
        : `Al preparar el depósito bancario, el ${U.fecha(f.fecha)} se registró un faltante de efectivo a cargo del operador por ${U.bs(f.monto)}.${f.nota ? ' Detalle: ' + f.nota : ''}`,
      descargo: (arq && arq.justificacion) || '',
      instrucciones: `Se instruye regularizar el faltante de ${U.bs(C.r2(f.monto - f.pagado))} entregando el monto al supervisor de turno hasta la fecha límite indicada, y cumplir el procedimiento de conteo y entrega de efectivo establecido por la estación.`,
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

  srv.anularDeposito = async (dep, motivo) => {
    const arqs = await db().listar('arqueos', { eq: { deposito_id: dep.id } });
    for (const a of arqs) {
      await db().actualizar('arqueos', a.id, { estado: a.resultado, deposito_id: null, motivo_cambio: 'Depósito ' + dep.codigo + ' anulado' });
    }
    return db().actualizar('depositos', dep.id, { estado: 'anulado', motivo_cambio: 'Depósito anulado: ' + motivo });
  };
})();
