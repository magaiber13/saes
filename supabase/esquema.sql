-- =====================================================================
-- SAES · Sistema de Arqueos para Estaciones de Servicio
-- Estación de Servicio Mariscal Sucre
-- Esquema de base de datos para Supabase (PostgreSQL)
--
-- Cómo usarlo: en Supabase abre "SQL Editor", pega TODO este archivo
-- y presiona "Run". Se puede ejecutar una sola vez en un proyecto nuevo.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- 1. TABLAS
-- ---------------------------------------------------------------------

-- Datos de la estación (una sola fila; preparada para crecer a varias)
create table public.estacion (
  id            int primary key default 1 check (id = 1),
  nombre        text not null,
  ciudad        text,
  direccion     text,
  telefono      text,
  correo        text,
  turnos        jsonb not null default '["Mañana","Tarde","Noche"]',
  cuentas       jsonb not null default '[]',
  tolerancia    numeric(4,2) not null default 0.10 check (tolerancia >= 0 and tolerancia <= 0.10),
  updated_at    timestamptz not null default now(),
  motivo_cambio text
);

-- Perfil de cada usuario (la contraseña la guarda Supabase Auth)
create table public.perfiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  usuario       text not null unique,
  nombre        text not null,
  cargo         text default 'Operador de despacho',
  rol           text not null default 'operador'
                check (rol in ('operador','supervisor','administrador')),
  activo        boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  motivo_cambio text
);

-- Productos / puestos de venta
create table public.productos (
  id             text primary key,            -- ge1, ge2, diesel, gnv, glp
  nombre         text not null,
  tipo           text not null check (tipo in ('liquido','glp')),
  grupo_precio   text not null,               -- ge, diesel, gnv, glp
  grupo_deposito text not null,               -- gasolina, diesel, gnv, glp
  unidad         text not null default 'L',
  calibracion    boolean not null default true,
  referencial    boolean not null default false,
  dispensadores  jsonb not null default '[]',
  color          text,
  orden          int not null default 0,
  activo         boolean not null default true,
  updated_at     timestamptz not null default now(),
  motivo_cambio  text
);

-- Precios vigentes por grupo (el historial queda en auditoría)
create table public.precios (
  grupo         text primary key,
  nombre        text not null,
  nac           numeric(10,2) not null check (nac > 0),
  intl          numeric(10,2) check (intl is null or intl > 0),
  ref           numeric(10,2) check (ref is null or ref > 0),
  updated_at    timestamptz not null default now(),
  motivo_cambio text
);

-- Arqueos de caja
create table public.arqueos (
  id                     uuid primary key default gen_random_uuid(),
  operador_id            uuid not null default auth.uid() references public.perfiles(id),
  operador_nombre        text not null,
  reemplaza_a            text,
  fecha                  date not null,
  turno                  text not null,
  turno_orden            int  not null default 0,
  producto_id            text not null references public.productos(id),
  estado                 text not null default 'borrador'
                         check (estado in ('borrador','enviado','en_revision','aprobado',
                                           'faltante_pendiente','incluido_deposito')),
  resultado              text check (resultado in ('aprobado','faltante_pendiente')),
  precios                jsonb not null,          -- precio usado al crear el arqueo
  datos                  jsonb not null default '{}',  -- lecturas, cortes, POS, GLP
  calculo                jsonb not null default '{}',  -- resultado del cálculo
  esperado               numeric(12,2) not null default 0,
  efectivo               numeric(12,2) not null default 0,
  pos                    numeric(12,2) not null default 0,
  diferencia             numeric(12,2) not null default 0,
  monto_nac              numeric(12,2) not null default 0,
  diferencial            numeric(12,2) not null default 0,
  volumen                numeric(14,3) not null default 0,
  justificacion          text,
  observacion_supervisor text,
  inicio_registro        timestamptz,
  enviado_en             timestamptz,
  revisor_id             uuid references public.perfiles(id),
  revisor_nombre         text,
  revision_inicio        timestamptz,
  revisado_en            timestamptz,
  deposito_id            uuid,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  motivo_cambio          text,
  unique (operador_id, fecha, turno, producto_id)
);
create index arqueos_fecha_idx on public.arqueos (fecha);
create index arqueos_estado_idx on public.arqueos (estado);

-- Faltantes de efectivo pendientes
create table public.faltantes (
  id              uuid primary key default gen_random_uuid(),
  arqueo_id       uuid unique references public.arqueos(id),  -- vacío si se registró a mano en un depósito
  origen          text not null default 'arqueo' check (origen in ('arqueo','deposito')),
  deposito_id     uuid,
  nota            text,
  operador_id     uuid not null references public.perfiles(id),
  operador_nombre text not null,
  fecha           date not null,
  turno           text,
  producto_id     text,
  monto           numeric(12,2) not null check (monto > 0),
  pagado          numeric(12,2) not null default 0,
  pagos           jsonb not null default '[]',
  estado          text not null default 'pendiente' check (estado in ('pendiente','regularizado')),
  registrado_por  text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  motivo_cambio   text
);

-- Llamadas de atención (memorándum) por faltante
create table public.llamadas_atencion (
  id              uuid primary key default gen_random_uuid(),
  codigo          text not null unique,
  faltante_id     uuid not null references public.faltantes(id),
  arqueo_id       uuid references public.arqueos(id),
  operador_id     uuid not null references public.perfiles(id),
  operador_nombre text not null,
  operador_cargo  text,
  fecha_emision   date not null default current_date,
  contenido       jsonb not null default '{}',
  estado          text not null default 'borrador' check (estado in ('borrador','emitida')),
  emitido_por     text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  motivo_cambio   text
);

-- Depósitos bancarios (consolidación de uno o varios días)
create table public.depositos (
  id                uuid primary key default gen_random_uuid(),
  codigo            text not null unique,
  desde             date not null,
  hasta             date not null,
  arqueo_ids        jsonb not null default '[]',
  resumen           jsonb not null default '{}',
  total_depositar   numeric(12,2) not null default 0,
  efectivo          numeric(12,2) not null default 0,
  faltantes         numeric(12,2) not null default 0,
  estado            text not null default 'vigente' check (estado in ('vigente','anulado')),
  observacion       text,
  creado_por_nombre text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  motivo_cambio     text
);

-- Auditoría (la llenan los disparadores; nadie la puede editar)
create table public.auditoria (
  id             bigint generated always as identity primary key,
  fecha          timestamptz not null default now(),
  usuario_id     uuid,
  usuario_nombre text,
  accion         text not null,
  tabla          text not null,
  registro_id    text,
  antes          jsonb,
  despues        jsonb,
  motivo         text
);
create index auditoria_registro_idx on public.auditoria (registro_id);
create index auditoria_fecha_idx on public.auditoria (fecha);

-- ---------------------------------------------------------------------
-- 2. FUNCIONES DE APOYO
-- ---------------------------------------------------------------------

-- Rol del usuario conectado (null si no existe o está desactivado)
create or replace function public.mi_rol() returns text
language sql stable security definer set search_path = public as $$
  select rol from public.perfiles where id = auth.uid() and activo
$$;

create or replace function public.es_gestor() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.mi_rol() in ('supervisor','administrador'), false)
$$;

-- Al crear una cuenta en Supabase Auth se crea su perfil DESACTIVADO.
-- Solo el administrador puede activarlo y asignarle un rol.
create or replace function public.crear_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfiles (id, usuario, nombre, rol, activo)
  values (new.id,
          lower(coalesce(new.raw_user_meta_data->>'usuario', split_part(new.email,'@',1))),
          coalesce(new.raw_user_meta_data->>'nombre', split_part(new.email,'@',1)),
          'operador', false)
  on conflict (id) do nothing;
  return new;
end $$;

create trigger al_crear_usuario after insert on auth.users
  for each row execute function public.crear_perfil();

-- Fecha de actualización
create or replace function public.tocar_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

create trigger t_upd before update on public.estacion          for each row execute function public.tocar_updated_at();
create trigger t_upd before update on public.perfiles          for each row execute function public.tocar_updated_at();
create trigger t_upd before update on public.productos         for each row execute function public.tocar_updated_at();
create trigger t_upd before update on public.precios           for each row execute function public.tocar_updated_at();
create trigger t_upd before update on public.faltantes         for each row execute function public.tocar_updated_at();
create trigger t_upd before update on public.llamadas_atencion for each row execute function public.tocar_updated_at();
create trigger t_upd before update on public.depositos         for each row execute function public.tocar_updated_at();

-- Reglas de estados del arqueo (no se pueden saltar desde el navegador)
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

create trigger t_validar_arqueo before insert or update or delete on public.arqueos
  for each row execute function public.validar_arqueo();

-- Auditoría automática de cambios
create or replace function public.registrar_auditoria() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_nombre text;
  v_antes jsonb := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end;
  v_despues jsonb := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end;
  v_fila jsonb := coalesce(v_despues, v_antes);
begin
  if tg_op = 'UPDATE' and (v_antes - 'updated_at' - 'motivo_cambio') = (v_despues - 'updated_at' - 'motivo_cambio') then
    return new;
  end if;
  select nombre into v_nombre from public.perfiles where id = auth.uid();
  insert into public.auditoria (usuario_id, usuario_nombre, accion, tabla, registro_id, antes, despues, motivo)
  values (auth.uid(), coalesce(v_nombre, 'Sistema'), tg_op, tg_table_name,
          coalesce(v_fila->>'id', v_fila->>'grupo'), v_antes, v_despues,
          v_despues->>'motivo_cambio');
  return coalesce(new, old);
end $$;

create trigger t_auditoria after insert or update or delete on public.arqueos           for each row execute function public.registrar_auditoria();
create trigger t_auditoria after insert or update or delete on public.perfiles          for each row execute function public.registrar_auditoria();
create trigger t_auditoria after insert or update or delete on public.precios           for each row execute function public.registrar_auditoria();
create trigger t_auditoria after insert or update or delete on public.productos         for each row execute function public.registrar_auditoria();
create trigger t_auditoria after insert or update or delete on public.estacion          for each row execute function public.registrar_auditoria();
create trigger t_auditoria after insert or update or delete on public.faltantes         for each row execute function public.registrar_auditoria();
create trigger t_auditoria after insert or update or delete on public.llamadas_atencion for each row execute function public.registrar_auditoria();
create trigger t_auditoria after insert or update or delete on public.depositos         for each row execute function public.registrar_auditoria();

-- Último cierre de un producto (para completar lecturas iniciales).
-- Devuelve solo lecturas finales, sin datos de dinero.
create or replace function public.ultimo_cierre(p_producto text, p_fecha date, p_turno_orden int)
returns table (fecha date, turno text, operador_nombre text, mangueras jsonb, glp jsonb, fact_siguiente text)
language sql stable security definer set search_path = public as $$
  select a.fecha, a.turno, a.operador_nombre,
         a.datos->'mangueras', a.datos->'glp', a.calculo->'glp'->>'factSiguiente'
  from public.arqueos a
  where public.mi_rol() is not null
    and a.producto_id = p_producto
    and a.estado <> 'borrador'
    and (a.fecha < p_fecha or (a.fecha = p_fecha and a.turno_orden < p_turno_orden))
  order by a.fecha desc, a.turno_orden desc, a.enviado_en desc nulls last
  limit 1
$$;

-- Arqueos del mismo producto que siguen en borrador entre el último cierre enviado y el turno actual.
-- Sirve para advertir al operador que el turno anterior aún no envió su arqueo.
create or replace function public.borradores_previos(p_producto text, p_fecha date, p_turno_orden int)
returns table (fecha date, turno text, operador_nombre text)
language sql stable security definer set search_path = public as $$
  with cierre as (
    select a.fecha, a.turno_orden from public.arqueos a
    where a.producto_id = p_producto and a.estado <> 'borrador'
      and (a.fecha < p_fecha or (a.fecha = p_fecha and a.turno_orden < p_turno_orden))
    order by a.fecha desc, a.turno_orden desc limit 1
  )
  select b.fecha, b.turno, b.operador_nombre
  from public.arqueos b
  where public.mi_rol() is not null
    and b.producto_id = p_producto and b.estado = 'borrador'
    and (b.fecha < p_fecha or (b.fecha = p_fecha and b.turno_orden < p_turno_orden))
    and not exists (select 1 from cierre c where b.fecha < c.fecha or (b.fecha = c.fecha and b.turno_orden <= c.turno_orden))
  order by b.fecha, b.turno_orden
$$;

-- El administrador restablece la contraseña de un usuario
create or replace function public.admin_restablecer_clave(p_usuario uuid, p_clave text) returns void
language plpgsql security definer set search_path = public, extensions, auth as $$
begin
  if public.mi_rol() is distinct from 'administrador' then
    raise exception 'Solo el administrador puede restablecer contraseñas';
  end if;
  if length(coalesce(p_clave,'')) < 6 then
    raise exception 'La contraseña debe tener al menos 6 caracteres';
  end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_clave, extensions.gen_salt('bf')),
         updated_at = now()
   where id = p_usuario;
end $$;

-- ---------------------------------------------------------------------
-- 3. SEGURIDAD POR FILAS (RLS)
-- ---------------------------------------------------------------------
alter table public.estacion          enable row level security;
alter table public.perfiles          enable row level security;
alter table public.productos         enable row level security;
alter table public.precios           enable row level security;
alter table public.arqueos           enable row level security;
alter table public.faltantes         enable row level security;
alter table public.llamadas_atencion enable row level security;
alter table public.depositos         enable row level security;
alter table public.auditoria         enable row level security;

-- Catálogos: los leen todos los usuarios activos
create policy leer on public.estacion  for select to authenticated using (public.mi_rol() is not null);
create policy leer on public.productos for select to authenticated using (public.mi_rol() is not null);
create policy leer on public.precios   for select to authenticated using (public.mi_rol() is not null);
create policy editar on public.estacion  for update to authenticated using (public.mi_rol() = 'administrador');
create policy editar on public.productos for update to authenticated using (public.mi_rol() = 'administrador');
create policy editar on public.precios   for update to authenticated using (public.es_gestor());
create policy crear  on public.precios   for insert to authenticated with check (public.es_gestor());

-- Perfiles: cada uno lee el suyo; los activos leen todos; solo el administrador edita
create policy leer on public.perfiles for select to authenticated
  using (id = auth.uid() or public.mi_rol() is not null);
create policy editar on public.perfiles for update to authenticated
  using (public.mi_rol() = 'administrador');

-- Arqueos: el operador ve los suyos; supervisor y administrador ven todos
create policy leer on public.arqueos for select to authenticated
  using (operador_id = auth.uid() or public.es_gestor());
create policy crear on public.arqueos for insert to authenticated
  with check (public.mi_rol() is not null and operador_id = auth.uid());
create policy editar on public.arqueos for update to authenticated
  using (operador_id = auth.uid() or public.es_gestor());
create policy borrar on public.arqueos for delete to authenticated
  using (operador_id = auth.uid() and estado = 'borrador');

-- Faltantes
create policy leer on public.faltantes for select to authenticated
  using (operador_id = auth.uid() or public.es_gestor());
create policy crear on public.faltantes for insert to authenticated with check (public.es_gestor());
create policy editar on public.faltantes for update to authenticated using (public.es_gestor());

-- Llamadas de atención: las emite el administrador; el operador ve las emitidas a su nombre
create policy leer on public.llamadas_atencion for select to authenticated
  using (public.es_gestor() or (operador_id = auth.uid() and estado = 'emitida'));
create policy crear on public.llamadas_atencion for insert to authenticated
  with check (public.mi_rol() = 'administrador');
create policy editar on public.llamadas_atencion for update to authenticated
  using (public.mi_rol() = 'administrador');

-- Depósitos
create policy leer on public.depositos for select to authenticated using (public.es_gestor());
create policy crear on public.depositos for insert to authenticated with check (public.es_gestor());
create policy editar on public.depositos for update to authenticated using (public.es_gestor());

-- Auditoría: solo lectura para supervisor y administrador
create policy leer on public.auditoria for select to authenticated using (public.es_gestor());

-- ---------------------------------------------------------------------
-- 4. DATOS INICIALES
-- ---------------------------------------------------------------------
insert into public.estacion (id, nombre, ciudad, turnos, cuentas) values
(1, 'Estación de Servicio Mariscal Sucre', 'Puerto Suárez', '["Mañana","Tarde","Noche"]',
 '[{"clave":"liquidos","nombre":"CTA. ESP. LIQUIDOS DCSC","numero":"1-14353887","tipo":"nacional","productos":["diesel","gasolina","glp"]},
   {"clave":"gnv","nombre":"CTA. ESP. GNV","numero":"1-14353936","tipo":"nacional","productos":["gnv"]},
   {"clave":"diferencial","nombre":"CTA. ESP. DIFERENCIAL","numero":"1-14353986","tipo":"diferencial","productos":["diesel","gasolina"]}]');

insert into public.productos (id, nombre, tipo, grupo_precio, grupo_deposito, unidad, calibracion, referencial, dispensadores, color, orden, activo) values
('ge1',    'GE1 — Gasolina especial', 'liquido', 'ge',     'gasolina', 'L',        true,  false, '[{"id":"GE1","mangueras":["A","B"]}]', '#e2574c', 1, true),
('ge2',    'GE2 — Gasolina especial', 'liquido', 'ge',     'gasolina', 'L',        true,  false, '[{"id":"GE2","mangueras":["A","B"]}]', '#e2574c', 2, true),
('diesel', 'Diésel Oil',              'liquido', 'diesel', 'diesel',   'L',        true,  true,  '[{"id":"D1","mangueras":["A","B"]}]',  '#d99a1e', 3, true),
('gnv',    'GNV',                     'liquido', 'gnv',    'gnv',      'm³',       false, false, '[{"id":"GNV1","mangueras":["A","B"]},{"id":"GNV2","mangueras":["A","B"]}]', '#2f8fc4', 4, false),
('glp',    'GLP — Garrafas de 10 kg', 'glp',     'glp',    'glp',      'garrafas', false, false, '[]', '#8a5cc7', 5, true);

insert into public.precios (grupo, nombre, nac, intl, ref) values
('ge',     'Gasolina especial', 6.96, 8.68, null),
('diesel', 'Diésel Oil',        17.95, 17.95, 17.95),
('gnv',    'GNV',               2.73, 2.92, null),
('glp',    'GLP (garrafa 10 kg)', 22.50, null, null);

-- ---------------------------------------------------------------------
-- 5. PRIMER ADMINISTRADOR
-- Después de crear el usuario "admin" en Authentication > Users,
-- ejecuta esta línea (cambia 'admin' si usaste otro nombre):
--
--   update public.perfiles set rol = 'administrador', activo = true,
--          nombre = 'Administrador' where usuario = 'admin';
-- ---------------------------------------------------------------------
