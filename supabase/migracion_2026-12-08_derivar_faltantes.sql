-- SAES · Migración 2026-12-08: derivar faltantes (deudas) a otro operador
-- Ejecutar UNA SOLA VEZ en Supabase: SQL Editor > New query > pegar todo > Run.
-- No borra ni cambia datos existentes: solo agrega columnas, amplía dos reglas
-- (nuevo estado "derivado" y nuevo origen "derivacion") y crea la función derivar_faltante.
--
-- Cómo funciona:
--  * El operador dueño del faltante (o un supervisor/administrador) deriva todo el saldo
--    pendiente o una parte a otro operador activo, con motivo obligatorio.
--  * Al que recibe se le crea un faltante nuevo (origen = 'derivacion') que dice quién se lo
--    derivó, de quién era y el motivo.
--  * Al faltante original se le suma el monto en "derivado" y queda el detalle en
--    "derivaciones". Si ya no le queda saldo, pasa a estado 'derivado'.
--  * Saldo pendiente = monto − pagado − derivado.
--  * Todo queda en la auditoría (los dos registros de faltantes cambian con motivo).

alter table public.faltantes add column if not exists derivado              numeric(12,2) not null default 0;
alter table public.faltantes add column if not exists derivaciones          jsonb not null default '[]';
alter table public.faltantes add column if not exists derivado_de           uuid references public.faltantes(id);
alter table public.faltantes add column if not exists derivado_desde_nombre text;
alter table public.faltantes add column if not exists derivado_por_nombre   text;
alter table public.faltantes add column if not exists motivo_derivacion     text;
alter table public.faltantes add column if not exists derivado_en           timestamptz;
-- Para sucursales más adelante (como las tablas nuevas)
alter table public.faltantes add column if not exists estacion_id           int not null default 1;

create index if not exists faltantes_derivado_de_idx on public.faltantes (derivado_de);

-- Reemplaza las reglas de estado y origen por versiones que aceptan los valores nuevos
do $$
declare c record;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.faltantes'::regclass and contype = 'c'
              and (pg_get_constraintdef(oid) ilike '%estado%' or pg_get_constraintdef(oid) ilike '%origen%')
  loop
    execute format('alter table public.faltantes drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.faltantes add constraint faltantes_estado_check
  check (estado in ('pendiente','regularizado','derivado'));
alter table public.faltantes add constraint faltantes_origen_check
  check (origen in ('arqueo','deposito','derivacion'));
alter table public.faltantes drop constraint if exists faltantes_derivado_check;
alter table public.faltantes add constraint faltantes_derivado_check
  check (derivado >= 0 and pagado + derivado <= monto + 0.005);

-- Deriva un faltante (todo el saldo o una parte) a otro operador. Devuelve el id del faltante nuevo.
create or replace function public.derivar_faltante(p_faltante uuid, p_destino uuid, p_monto numeric, p_motivo text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  r       text := public.mi_rol();
  f       public.faltantes%rowtype;
  d       public.perfiles%rowtype;
  v_yo    text;
  v_monto numeric := round(coalesce(p_monto, 0), 2);
  v_saldo numeric;
  v_motivo text := btrim(coalesce(p_motivo, ''));
  v_nuevo uuid := gen_random_uuid();
begin
  if r is null then raise exception 'Usuario no autorizado o desactivado'; end if;

  select * into f from public.faltantes where id = p_faltante for update;
  if not found then raise exception 'Faltante no encontrado'; end if;
  if f.operador_id <> auth.uid() and not public.es_gestor() then
    raise exception 'Solo puedes derivar tus propios faltantes';
  end if;
  if f.estado <> 'pendiente' then raise exception 'Solo se pueden derivar faltantes pendientes'; end if;

  v_saldo := round(f.monto - f.pagado - f.derivado, 2);
  if v_monto <= 0 then raise exception 'El monto a derivar debe ser mayor que cero'; end if;
  if v_monto > v_saldo + 0.005 then raise exception 'El monto supera el saldo pendiente (Bs %)', v_saldo; end if;
  if length(v_motivo) < 5 then raise exception 'Escribe el motivo de la derivación'; end if;

  select * into d from public.perfiles where id = p_destino;
  if not found or not d.activo or d.rol <> 'operador' then raise exception 'Elige un operador activo'; end if;
  if d.id = f.operador_id then raise exception 'No se puede derivar al mismo operador'; end if;

  select nombre into v_yo from public.perfiles where id = auth.uid();

  insert into public.faltantes (id, origen, derivado_de, deposito_id, nota, operador_id, operador_nombre,
         fecha, turno, producto_id, monto, pagado, pagos, estado, registrado_por,
         derivado_desde_nombre, derivado_por_nombre, motivo_derivacion, derivado_en, estacion_id, motivo_cambio)
  values (v_nuevo, 'derivacion', f.id, f.deposito_id, f.nota, d.id, d.nombre,
         f.fecha, f.turno, f.producto_id, v_monto, 0, '[]', 'pendiente', v_yo,
         f.operador_nombre, v_yo, v_motivo, now(), f.estacion_id,
         'Faltante derivado por ' || coalesce(v_yo, '?') || ' desde ' || f.operador_nombre || ': ' || v_motivo);

  update public.faltantes
     set derivado = round(derivado + v_monto, 2),
         derivaciones = derivaciones || jsonb_build_array(jsonb_build_object(
           'fecha', now(), 'monto', v_monto, 'a_operador_id', d.id, 'a_operador', d.nombre,
           'faltante_id', v_nuevo, 'motivo', v_motivo, 'por', v_yo)),
         estado = case when round(monto - pagado - derivado - v_monto, 2) <= 0.005 then 'derivado' else estado end,
         motivo_cambio = 'Derivado a ' || d.nombre || ' (Bs ' || v_monto || '): ' || v_motivo
   where id = f.id;

  return v_nuevo;
end $$;

revoke execute on function public.derivar_faltante(uuid, uuid, numeric, text) from public, anon;
grant execute on function public.derivar_faltante(uuid, uuid, numeric, text) to authenticated;
