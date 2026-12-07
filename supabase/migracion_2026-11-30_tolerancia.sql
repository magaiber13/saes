-- SAES · Migración 2026-11-30: tolerancia de diferencia de caja (máximo Bs 0,10)
-- Ejecutar UNA SOLA VEZ en Supabase: SQL Editor > New query > pegar todo > Run.
-- No borra datos. Solo agrega la columna "tolerancia" a la estación y actualiza la regla
-- que decide cuándo un arqueo puede aprobarse o registrarse con faltante.

alter table public.estacion
  add column if not exists tolerancia numeric(4,2) not null default 0.10;

alter table public.estacion drop constraint if exists estacion_tolerancia_check;
alter table public.estacion
  add constraint estacion_tolerancia_check check (tolerancia >= 0 and tolerancia <= 0.10);

create or replace function public.validar_arqueo() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r text := public.mi_rol();
  fijos text[] := array['estado','deposito_id','updated_at','motivo_cambio'];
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

  raise exception 'Cambio no permitido: el arqueo está en estado %', old.estado;
end $$;
