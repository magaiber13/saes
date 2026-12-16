/* SAES · formato de las planillas Excel de la estación ("Consolidado ES Mariscal Sucre").
   Colores, títulos y orden de bloques copiados de las hojas "Arq. General D." y "P. Financiera DO/GE",
   para que la pantalla del arqueo general diario y el Excel exportado se vean como las planillas. */
(function () {
  const S = window.SAES;
  const P = (S.planilla = {});

  P.ORDEN = ['diesel', 'gasolina', 'gnv'];

  // Por producto: títulos y colores de la hoja "Arq. General D."
  P.BLOQUE = {
    diesel: { producto: 'DIESEL OIL', corto: 'DIESEL', inicio: 'INICIO', disp: 'DISPENSER No. ', parcial: 'PARCIAL DIESEL ', total: 'TOTAL DIESEL ',
      cab: 'C6D9F1', cabLitros: 'C5D9F1', lecturas: ['95B3D7', '8EB4E3'], totalBg: 'C5D9F1', salida: 'B9CDE5', deposito: 'POR VENTA DE DIESEL', codigo: 'DO', financiera: 'DIÉSEL OIL', sigla: 'D.O.' },
    gasolina: { producto: 'GASOLINA E.', corto: 'GASOLINA', inicio: 'INICIAL', disp: 'MAQUINA WAYNE No. ', parcial: 'PARCIAL GASOLINA ', total: 'TOTAL GASOLINA ',
      cab: 'FDEADA', cabLitros: 'FDEADA', lecturas: ['D99694', 'D99694'], totalBg: 'FDEADA', salida: 'F2DCDB', deposito: 'POR VENTA DE GASOLINA', codigo: 'GE', financiera: 'GASOLINA ESPECIAL', sigla: 'G.E.' },
    gnv: { producto: 'GNV', corto: 'GNV', inicio: 'INICIAL', disp: 'MAQUINA WAYNE No. ', parcial: 'PARCIAL GNV ', total: 'TOTAL GNV ',
      cab: 'D7E4BD', cabLitros: 'D8E4BC', lecturas: ['C3D69B', 'C3D69B'], totalBg: 'D8E4BC', salida: 'D7E4BD', deposito: 'POR VENTA DE GNV', codigo: 'GNV', financiera: 'GNV', sigla: 'GNV' },
  };

  // Tabla de litros de "Arq. General D." (pedido de Magaiber, 2026-12-16): cuatro columnas fijas antes de MONTO Bs.
  // y tres opcionales a la derecha, que aparecen cuando hay datos o cuando se agregan
  P.SALIDAS_ARQ = [
    { k: 'anticipado', t: 'PREPAGO' }, { k: 'consumo', t: 'CONSUMO PROPIO' }, { k: 'calibracion', t: 'CALIBRACIÓN' }, { k: 'intl', t: 'PRECIO INTERNACIONAL' },
  ];
  P.SALIDAS_OPC = [{ k: 'post_pago', t: 'POST-PAGO' }, { k: 'muestras', t: 'MUESTRAS ANH' }, { k: 'refLitros', t: 'PRECIO REFERENCIAL' }];
  P.SALIDAS_EXTRA = [{ k: 'muestras', t: 'MUESTRAS ANH' }, { k: 'instructivo', t: 'INSTRUCTIVO' }];

  // Hoja "SALIDAS Y RETORNOS": columnas por producto (los totales L-N y X-Z van en orden GNV, diésel, gasolina como en la planilla)
  P.SYR = {
    diesel: { cal: 'C', ver: 'F', emp: 'I', totR: 'M', mue: 'R', con: 'U', totS: 'Y', bg: 'B8CCE4', t: 'DIESEL' },
    gasolina: { cal: 'D', ver: 'G', emp: 'J', totR: 'N', mue: 'S', con: 'V', totS: 'Z', bg: 'E6B9B8', t: 'GASOLINA' },
    gnv: { cal: 'E', ver: 'H', emp: 'K', totR: 'L', mue: 'T', con: 'W', totS: 'X', bg: 'DCFBA3', t: 'GNV' },
  };
  P.ANCHOS_SYR = [10.43, 5.14, 8.14, 9.71, 9, 7.57, 9.43, 8.71, 7.29, 8.71, 7.86, 8.71, 8, 8.57, 1.29, 12.86, 23, 6, 7, 6.71, 11, 10.57, 8.86, 8.86, 9.14, 10.71];
  // Fila 9 de la hoja: producto de cada columna C a Z
  P.SYR_FILA9 = { C: 'diesel', D: 'gasolina', E: 'gnv', F: 'diesel', G: 'gasolina', H: 'gnv', I: 'diesel', J: 'gasolina', K: 'gnv', L: 'gnv', M: 'diesel', N: 'gasolina',
    R: 'diesel', S: 'gasolina', T: 'gnv', U: 'diesel', V: 'gasolina', W: 'gnv', X: 'gnv', Y: 'diesel', Z: 'gasolina' };

  // Encabezados de la fila 6 de "P. Financiera" (columnas A a S)
  P.cabFinanciera = (sigla) => ['Producto', 'Estación de Servicio', 'Fecha',
    `Volumen de ${sigla} total dispensado  (litros según mitters)`, 'Volumen dispensado por calibración (Con retorno a tanque)',
    'Volumen dispensado como muestra (Sin retorno a tanque)', 'Volumen dispensado como consumo propio ', 'Volumen dispensado con Post Pago',
    'Volumen dispensado con vales (Pre Pago)', 'Volumen dispensado con instructivo escrito de la DNES (Pre Pago)', 'Volumen dispensado por venta al contado',
    `Total Efectivo por la venta de ${sigla} (Bs.)`, 'Efectivo Depositado por ventas a precio nacional (Bs)', 'N° Depósito',
    'Fecha de Deposito a Precio Nacional', 'Efectivo Depositado por precio internacional (Bs)', 'N° Depósito Diferencial Precio Internacional',
    'Fecha de Deposito a Precio InterNacional', 'Diferencias'];
  P.ANCHOS_FIN = [5.29, 15.29, 9.29, 12.57, 11.57, 12.14, 10.14, 11.29, 12.14, 14.14, 14, 14.14, 13.86, 12.29, 12.29, 12.57, 13, 14.57, 8.57];
  P.ANCHOS_ARQ = [14, 14.29, 18.71, 19.43, 23.29, 25.71, 10.86, 11.86, 14.14, 10.57, 15.57];
  P.MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
  P.mesDe = (iso) => `${P.MESES[Number(String(iso).slice(5, 7)) - 1]} - ${String(iso).slice(0, 4)}`;

  // "Estación de Servicio Mariscal Sucre" -> "MARISCAL SUCRE"
  P.nombreCorto = (nombre) => String(nombre || '').replace(/^\s*(estaci[oó]n de servicio|ee\.?\s*ss\.?|es)\s+/i, '').trim().toUpperCase();
  P.nombreLargo = (nombre) => 'ESTACIÓN DE SERVICIO ' + P.nombreCorto(nombre);

  /* Agrupa las mangueras del cierre como en la planilla: producto → dispenser → mangueras.
     Devuelve [{grupo, disps: [{disp, n, mangueras: [{...m, i, etiqueta}]}]}] en el orden diésel, gasolina, GNV. */
  P.bloques = (mangueras, productos, grupos) => {
    const prodPorId = Object.fromEntries((productos || []).map((p) => [p.id, p]));
    const lista = (grupos || []).slice().sort((a, b) => P.ORDEN.indexOf(a) - P.ORDEN.indexOf(b));
    return lista.map((g) => {
      const disps = [];
      (mangueras || []).forEach((m, i) => {
        if ((prodPorId[m.producto_id] || {}).grupo_deposito !== g) return;
        let d = disps.find((x) => x.disp === m.disp);
        if (!d) { d = { disp: m.disp, n: disps.length + 1, mangueras: [] }; disps.push(d); }
        d.mangueras.push({ ...m, i, etiqueta: 'MANG-' + (d.mangueras.length + 1) });
      });
      return { grupo: g, disps };
    }).filter((b) => b.disps.length);
  };

  /* Encabezado de depósitos como en la planilla: "DEPOSITO A REALIZAR BANCO UNION S.A. No. Cta:  LIQUIDO  1-14353887".
     Las cuentas se leen de Configuración (estacion.cuentas), no del código. Solo las de precio nacional. */
  P.textosCuentas = (estacion) => ((estacion && estacion.cuentas) || []).filter((c) => (c.tipo || 'nacional') === 'nacional' && c.numero)
    .map((c) => `DEPOSITO A REALIZAR${c.banco ? ' ' + c.banco : ''} No. Cta:  ${c.nombre || ''}  ${c.numero}`.replace(/\s+$/, ''));

  // Suma los billetes y monedas contados en los arqueos del día (como "ARQ. CAJA" de la planilla)
  P.cortesDelDia = (arqueos) => {
    const out = {}; S.DENOMS.forEach((d) => (out[d] = 0));
    (arqueos || []).forEach((a) => { const c = (a.datos && a.datos.cortes) || {}; S.DENOMS.forEach((d) => (out[d] += Math.max(0, Math.trunc(Number(c[d]) || 0)))); });
    return out;
  };
})();
