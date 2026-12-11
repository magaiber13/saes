-- =====================================================================
-- SAES · Migración 2026-12-11: el administrador corrige arqueos ya revisados
-- Ejecutar UNA VEZ en Supabase (SQL Editor) antes de publicar la versión
-- con el botón «Corregir (administrador)». No modifica ni borra datos.
-- Se puede volver a ejecutar sin daño.
--
-- Qué permite: en un arqueo aprobado o con faltante pendiente (que no esté
-- dentro de un depósito del sistema anterior), el ADMINISTRADOR puede
-- cambiar la fecha, el turno y las lecturas (metters / garrafas). Los
-- montos se recalculan. No puede tocar el efectivo, el POS, el estado,
-- el operador ni los precios. El motivo es obligatorio y queda en la
-- auditoría como «Corrección del administrador: ...».
-- =====================================================================

create or replace function public.validar_arqueo() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r text := public.mi_rol();
  fijos text[] := array['estado','deposito_id','updated_at','motivo_cambio'];
  editables text[] := array['fecha','turno','turno_orden','datos','calculo','esperado','efectivo','pos','diferencia',
                            'monto_nac','diferencial','volumen','updated_at','motivo_cambio'];
  tol numeric := coalesce((select tolerancia from public.estacion where id = 1), 0.10);
begin
  if r is null then raise exception 'Usuario no autorizado o desactivado'; end if;

  if tg_op = 'INSERT' then
    new.operador_id := auth.uid();
    if new.estado not in ('borrador','enviado') then
      raise exception 'Un arqueo nuevo solo puede guardarse como borrador o enviarse';
    end if;
    new.created_at := now(); new.updated_at := now();
    if new.estado = 'enviado' and new.enviado_en is null then new.enviado_en := now(); end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.estado = 'borrador' and old.operador_id = auth.uid() then return old; end if;
    raise exception 'Solo se pueden eliminar borradores propios';
  end if;

  -- UPDATE
  new.updated_at := now();
  if new.operador_id <> old.operador_id then raise exception 'No se puede cambiar el operador del arqueo'; end if;

  -- El operador corrige su arqueo mientras el supervisor no inicie la revisión
  if old.operador_id = auth.uid() and old.estado in ('borrador','enviado')
     and new.estado in ('borrador','enviado') then
    if new.estado = 'enviado' and new.enviado_en is null then new.enviado_en := now(); end if;
    return new;
  end if;

  if r in ('supervisor','administrador') then
    if old.estado = 'enviado' and new.estado = 'en_revision' then
      new.revisor_id := auth.uid();
      new.revision_inicio := coalesce(new.revision_inicio, now());
      return new;
    end if;
    if old.estado = 'en_revision' and new.estado in ('en_revision','enviado','aprobado','faltante_pendiente') then
      if new.estado = 'aprobado' and new.diferencia < -(tol + 0.005) then
        raise exception 'No se puede aprobar un arqueo con faltante. Regularice o registre el faltante pendiente.';
      end if;
      if new.estado = 'faltante_pendiente' and new.diferencia >= -(tol + 0.005) then
        raise exception 'El arqueo no tiene faltante fuera de la tolerancia';
      end if;
      if new.estado in ('aprobado','faltante_pendiente') then
        new.resultado := new.estado;
        new.revisado_en := now();
      end if;
      return new;
    end if;
    -- Incluir en un depósito: solo cambian estado y depósito
    if old.estado in ('aprobado','faltante_pendiente') and new.estado = 'incluido_deposito'
       and new.deposito_id is not null then
      if (to_jsonb(new) - fijos) <> (to_jsonb(old) - fijos) then
        raise exception 'Un arqueo revisado no se puede modificar';
      end if;
      return new;
    end if;
    -- Anular un depósito: el arqueo vuelve a su resultado de revisión
    if old.estado = 'incluido_deposito' and new.estado = old.resultado and new.deposito_id is null then
      if (to_jsonb(new) - fijos) <> (to_jsonb(old) - fijos) then
        raise exception 'Un arqueo revisado no se puede modificar';
      end if;
      return new;
    end if;
  end if;

  -- NUEVO (2026-12-11): corrección del administrador en un arqueo ya revisado
  if r = 'administrador' and old.estado in ('aprobado','faltante_pendiente')
     and new.estado = old.estado and old.deposito_id is null then
    if coalesce(new.motivo_cambio, '') not like 'Corrección del administrador: _%' then
      raise exception 'Indica el motivo de la corrección';
    end if;
    if (to_jsonb(new) - editables) <> (to_jsonb(old) - editables) then
      raise exception 'El administrador solo puede corregir la fecha, el turno y las lecturas';
    end if;
    -- Dentro de los datos solo cambian las lecturas (mangueras o garrafas), no el efectivo ni el POS
    if (coalesce(new.datos, '{}'::jsonb) - 'mangueras' - 'glp') <> (coalesce(old.datos, '{}'::jsonb) - 'mangueras' - 'glp') then
      raise exception 'El administrador solo puede corregir la fecha, el turno y las lecturas';
    end if;
    new.turno_orden := coalesce(new.turno_orden, old.turno_orden);
    return new;
  end if;

  raise exception 'Cambio no permitido: el arqueo está en estado %', old.estado;
end $$;
