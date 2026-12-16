-- =====================================================================
-- SAES · Migración 2026-12-16: corrección completa del arqueo y advertencias
-- Ejecutar UNA VEZ en Supabase (SQL Editor > New query > pegar todo > Run)
-- ANTES de publicar esta versión. Necesita la migración 2026-12-15
-- (desempeño) ya ejecutada. No borra ni cambia datos existentes.
-- Se puede volver a ejecutar sin daño.
--
-- Qué hace:
--   1. Corrección del administrador: en un arqueo aprobado o con faltante
--      pendiente (que no esté en un depósito) ahora puede corregir TODO el
--      arqueo: lecturas (metters/garrafas), vales, consumo propio,
--      calibración, muestras, litros a precio internacional, cortes de
--      billetes, POS y precios, además de la fecha y el turno.
--      Sigue sin poder cambiar el operador ni el producto. El motivo es
--      obligatorio («Corrección del administrador: ...») y queda en la
--      auditoría. El faltante se ajusta (lo hace la app).
--   2. advertencias_tipos: lista de errores (editable por el administrador).
--   3. advertencias: avisos escritos del administrador al operador por
--      errores de trabajo. Pueden ir ligadas a un arqueo. El operador ve
--      las suyas y marca «Entendido» (queda la fecha y hora).
--   4. Variable «advertencias» en las metas del desempeño.
-- Las tablas nuevas llevan estacion_id (sucursales a futuro).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. CORRECCIÓN COMPLETA DEL ARQUEO (reemplaza la regla de 2026-12-11)
-- ---------------------------------------------------------------------
create or replace function public.validar_arqueo() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r text := public.mi_rol();
  fijos text[] := array['estado','deposito_id','updated_at','motivo_cambio'];
  editables text[] := array['fecha','turno','turno_orden','datos','precios','calculo','esperado','efectivo','pos','diferencia',
                            'monto_nac','diferencial','volumen','estado','resultado','updated_at','motivo_cambio'];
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

  -- Corrección del administrador en un arqueo ya revisado (2026-12-11; arqueo completo desde 2026-12-16)
  if r = 'administrador' and old.estado in ('aprobado','faltante_pendiente')
     and new.estado in ('aprobado','faltante_pendiente') and old.deposito_id is null then
    if coalesce(new.motivo_cambio, '') not like 'Corrección del administrador: _%' then
      raise exception 'Indica el motivo de la corrección';
    end if;
    if (to_jsonb(new) - editables) <> (to_jsonb(old) - editables) then
      raise exception 'El administrador no puede cambiar el operador ni el producto del arqueo';
    end if;
    -- El estado sigue a la nueva diferencia
    if new.estado = 'aprobado' and new.diferencia < -(tol + 0.005) then
      raise exception 'Con la corrección hay faltante: el arqueo debe quedar con faltante pendiente';
    end if;
    if new.estado = 'faltante_pendiente' and new.diferencia >= -(tol + 0.005) then
      raise exception 'Con la corrección ya no hay faltante: el arqueo debe quedar aprobado';
    end if;
    new.resultado := new.estado;
    new.turno_orden := coalesce(new.turno_orden, old.turno_orden);
    return new;
  end if;

  raise exception 'Cambio no permitido: el arqueo está en estado %', old.estado;
end $$;

-- ---------------------------------------------------------------------
-- 2. TIPOS DE ERROR PARA LAS ADVERTENCIAS (lista editable)
-- ---------------------------------------------------------------------
create table if not exists public.advertencias_tipos (
  id            uuid primary key default gen_random_uuid(),
  estacion_id   int  not null default 1 references public.estaciones(id),
  texto         text not null,
  activo        boolean not null default true,
  orden         int  not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  motivo_cambio text,
  unique (estacion_id, texto)
);

insert into public.advertencias_tipos (texto, orden) values
  ('Sumó mal los cobros POS', 1),
  ('Lecturas (metters) mal escritas', 2),
  ('Lados A/B de la manguera al revés', 3),
  ('Fecha o turno equivocado en el arqueo', 4),
  ('Conteo de billetes mal hecho', 5),
  ('Vales, calibración o consumo propio mal registrados', 6),
  ('Litros a precio internacional mal registrados', 7),
  ('Arqueo enviado tarde', 8)
on conflict (estacion_id, texto) do nothing;

-- ---------------------------------------------------------------------
-- 3. ADVERTENCIAS
-- ---------------------------------------------------------------------
create table if not exists public.advertencias (
  id              uuid primary key default gen_random_uuid(),
  estacion_id     int  not null default 1 references public.estaciones(id),
  codigo          text not null unique,
  operador_id     uuid not null references public.perfiles(id),
  operador_nombre text not null,
  arqueo_id       uuid references public.arqueos(id),
  tipo_id         uuid references public.advertencias_tipos(id),
  tipo_texto      text not null,
  detalle         text not null default '',
  fecha           date not null,
  estado          text not null default 'emitida' check (estado in ('emitida','anulada')),
  emitido_por     text,
  visto_en        timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  motivo_cambio   text
);
create index if not exists advertencias_operador_idx on public.advertencias (operador_id, fecha);
create index if not exists advertencias_arqueo_idx on public.advertencias (arqueo_id);

-- Reglas: el administrador crea y anula; el operador solo marca «Entendido» en las suyas
create or replace function public.validar_advertencia() returns trigger
language plpgsql security definer set search_path = public as $$
declare r text := public.mi_rol();
begin
  if r is null then raise exception 'Usuario no autorizado o desactivado'; end if;
  if tg_op = 'INSERT' then
    if r <> 'administrador' then raise exception 'Solo el administrador emite advertencias'; end if;
    new.estado := 'emitida'; new.visto_en := null;
    return new;
  end if;
  if r = 'administrador' then
    -- Solo puede anularla (con motivo); no se reescribe lo emitido
    if old.estado = 'emitida' and new.estado = 'anulada'
       and (to_jsonb(new) - 'estado' - 'updated_at' - 'motivo_cambio') = (to_jsonb(old) - 'estado' - 'updated_at' - 'motivo_cambio') then
      if coalesce(new.motivo_cambio, '') not like 'Advertencia anulada: _%' then raise exception 'Indica el motivo de la anulación'; end if;
      return new;
    end if;
  end if;
  if old.operador_id = auth.uid() and old.visto_en is null and new.visto_en is not null
     and (to_jsonb(new) - 'visto_en' - 'updated_at' - 'motivo_cambio') = (to_jsonb(old) - 'visto_en' - 'updated_at' - 'motivo_cambio') then
    new.visto_en := now();
    return new;
  end if;
  raise exception 'Cambio no permitido en la advertencia';
end $$;

drop trigger if exists t_validar_advertencia on public.advertencias;
create trigger t_validar_advertencia before insert or update on public.advertencias
  for each row execute function public.validar_advertencia();

do $$
declare t text;
begin
  foreach t in array array['advertencias_tipos','advertencias'] loop
    execute format('drop trigger if exists t_upd on public.%I', t);
    execute format('create trigger t_upd before update on public.%I for each row execute function public.tocar_updated_at()', t);
    execute format('drop trigger if exists t_auditoria on public.%I', t);
    execute format('create trigger t_auditoria after insert or update or delete on public.%I for each row execute function public.registrar_auditoria()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists leer on public.%I', t);
    execute format('drop policy if exists crear on public.%I', t);
    execute format('drop policy if exists editar on public.%I', t);
    execute format('create policy crear on public.%I for insert to authenticated with check (public.mi_rol() = %L)', t, 'administrador');
  end loop;
end $$;

create policy leer on public.advertencias_tipos for select to authenticated using (public.mi_rol() is not null);
create policy editar on public.advertencias_tipos for update to authenticated using (public.mi_rol() = 'administrador');
-- El operador ve las suyas (no las anuladas); supervisor y administrador todas
create policy leer on public.advertencias for select to authenticated
  using (public.es_gestor() or (operador_id = auth.uid() and estado = 'emitida' and public.mi_rol() is not null));
-- Editar: administrador (anular) u operador dueño (marcar «Entendido»); el trigger limita qué cambia
create policy editar on public.advertencias for update to authenticated
  using (public.mi_rol() = 'administrador' or (operador_id = auth.uid() and public.mi_rol() is not null));

-- ---------------------------------------------------------------------
-- 4. VARIABLE «ADVERTENCIAS» EN EL DESEMPEÑO (si todavía no está)
-- ---------------------------------------------------------------------
update public.desempeno_config
   set config = jsonb_set(config, '{variables,advertencias}',
                          '{"grupo": "precision", "peso": 1, "bueno": 0, "malo": 5, "activa": true}'::jsonb, true)
 where not (config->'variables' ? 'advertencias');
