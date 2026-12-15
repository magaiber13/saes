-- =====================================================================
-- SAES · Migración 2026-12-15: desempeño de operadores
-- Ejecutar en Supabase (SQL Editor > New query > pegar todo > Run) ANTES
-- de publicar la versión con el menú «Personal».
-- No borra ni cambia datos existentes. Se puede volver a ejecutar sin daño.
--
-- Qué agrega:
--   1. contratos y contratos_operador  (gestión con fecha de fin común y fecha de inicio de cada operador)
--   2. faltas_catalogo                 (faltas leves y graves del contrato, editables)
--   3. memorandums                     (llamadas de atención escritas que emite el administrador)
--   4. asistencia_novedades            (atrasos de entrada y faltas al turno, cargados a mano)
--   5. desempeno_config                (horarios de turno, plazo, metas, pesos y texto del memorándum)
--   6. desempeno_cierres               (ranking congelado al cerrar un contrato)
--   7. arqueos.devoluciones y arqueos.correcciones (contadores; se llenan con la auditoría)
-- Todas las tablas nuevas llevan estacion_id (sucursales a futuro).
-- Quién puede qué: el operador ve solo lo suyo; supervisor y administrador
-- ven todo; solo el administrador crea o modifica. No se borra nada.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. CONTRATOS
-- ---------------------------------------------------------------------
create table if not exists public.contratos (
  id            uuid primary key default gen_random_uuid(),
  estacion_id   int  not null default 1 references public.estaciones(id),
  nombre        text not null,
  fecha_fin     date not null,
  estado        text not null default 'vigente' check (estado in ('vigente','cerrado')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  motivo_cambio text
);

create table if not exists public.contratos_operador (
  id            uuid primary key default gen_random_uuid(),
  estacion_id   int  not null default 1 references public.estaciones(id),
  contrato_id   uuid not null references public.contratos(id),
  operador_id   uuid not null references public.perfiles(id),
  fecha_inicio  date not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  motivo_cambio text,
  unique (contrato_id, operador_id)
);

-- ---------------------------------------------------------------------
-- 2. FALTAS DEL CONTRATO
-- ---------------------------------------------------------------------
create table if not exists public.faltas_catalogo (
  id            uuid primary key default gen_random_uuid(),
  estacion_id   int  not null default 1 references public.estaciones(id),
  texto         text not null,
  nivel         text not null check (nivel in ('leve','grave')),
  activo        boolean not null default true,
  orden         int  not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  motivo_cambio text,
  unique (estacion_id, texto)
);

insert into public.faltas_catalogo (texto, nivel, orden) values
  ('No usar ropa de trabajo ni equipos de protección personal', 'leve', 1),
  ('No atender ni tratar adecuadamente al cliente según el Protocolo de Atención al Cliente', 'leve', 2),
  ('Faltar el respeto a personal de YPFB o compañeros, o incumplir instrucciones superiores', 'leve', 3),
  ('Faltante de efectivo en su arqueo diario', 'grave', 11),
  ('Venta de combustibles sin emisión de factura', 'grave', 12),
  ('Cargar a vehículos sin B-SISA', 'grave', 13),
  ('Venta mayor a lo permitido (120 L, o 50 L en frontera o zona de riesgo) sin autorización', 'grave', 14),
  ('Transgredir las normas de cero alcohol y drogas', 'grave', 15),
  ('Tres llamadas de atención por faltas leves', 'grave', 16),
  ('Abandono de funciones en horario de trabajo', 'grave', 17),
  ('Cobros o movimientos irregulares en las actividades asignadas', 'grave', 18)
on conflict (estacion_id, texto) do nothing;

-- ---------------------------------------------------------------------
-- 3. MEMORÁNDUMS
-- ---------------------------------------------------------------------
create table if not exists public.memorandums (
  id              uuid primary key default gen_random_uuid(),
  estacion_id     int  not null default 1 references public.estaciones(id),
  codigo          text not null unique,
  operador_id     uuid not null references public.perfiles(id),
  operador_nombre text not null,
  falta_id        uuid references public.faltas_catalogo(id),
  falta_texto     text not null,
  nivel           text not null check (nivel in ('leve','grave')),
  fecha           date not null,
  contenido       text not null default '',
  estado          text not null default 'borrador' check (estado in ('borrador','emitido')),
  emitido_por     text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  motivo_cambio   text
);
create index if not exists memorandums_operador_idx on public.memorandums (operador_id, fecha);

-- ---------------------------------------------------------------------
-- 4. ATRASOS Y FALTAS AL TURNO
-- ---------------------------------------------------------------------
create table if not exists public.asistencia_novedades (
  id              uuid primary key default gen_random_uuid(),
  estacion_id     int  not null default 1 references public.estaciones(id),
  operador_id     uuid not null references public.perfiles(id),
  operador_nombre text not null,
  fecha           date not null,
  tipo            text not null check (tipo in ('atraso','falta')),
  minutos         int check (minutos is null or minutos >= 0),
  nota            text,
  registrado_por  text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  motivo_cambio   text
);
create index if not exists asistencia_operador_idx on public.asistencia_novedades (operador_id, fecha);

-- ---------------------------------------------------------------------
-- 5. CONFIGURACIÓN DEL DESEMPEÑO (una fila por estación; id = estación)
-- ---------------------------------------------------------------------
create table if not exists public.desempeno_config (
  id            int  primary key,
  estacion_id   int  not null default 1 references public.estaciones(id),
  config        jsonb not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  motivo_cambio text
);

insert into public.desempeno_config (id, estacion_id, config) values (1, 1, $json$
{
  "turnos": [
    {"nombre": "Mañana", "inicio": "06:00", "fin": "14:00"},
    {"nombre": "Tarde",  "inicio": "14:00", "fin": "22:00"},
    {"nombre": "Noche",  "inicio": "22:00", "fin": "06:00"}
  ],
  "plazo_min": 30,
  "grupos": {"precision": 40, "puntualidad": 20, "cumplimiento": 40},
  "variables": {
    "faltantes_frec":  {"grupo": "precision",    "peso": 1, "bueno": 0, "malo": 10, "activa": true},
    "faltantes_monto": {"grupo": "precision",    "peso": 1, "bueno": 0, "malo": 20, "activa": true},
    "devoluciones":    {"grupo": "precision",    "peso": 1, "bueno": 0, "malo": 10, "activa": true},
    "fuera_plazo":     {"grupo": "puntualidad",  "peso": 1, "bueno": 0, "malo": 30, "activa": true},
    "asistencia":      {"grupo": "puntualidad",  "peso": 1, "bueno": 0, "malo": 3,  "activa": true},
    "dias_pago":       {"grupo": "cumplimiento", "peso": 1, "bueno": 1, "malo": 30, "activa": true},
    "memorandums":     {"grupo": "cumplimiento", "peso": 1, "bueno": 0, "malo": 3,  "activa": true}
  },
  "falta_equivale": 3,
  "puntos_nivel": {"leve": 1, "grave": 3},
  "plantilla_memorandum": "MEMORÁNDUM {codigo}\n\nFecha: {fecha}\nA: {nombre} — {cargo}\nDe: Administración de la Estación de Servicio\n\nPor medio del presente se le comunica que incurrió en la siguiente falta establecida en la cláusula de faltas y sanciones de su contrato:\n\n{falta} (falta {nivel}).\n\nSanción: {sancion}\n\nSe le recomienda cumplir estrictamente sus obligaciones contractuales. La reincidencia será considerada en su evaluación de desempeño.\n\n\n_________________________\nAdministrador"
}
$json$::jsonb)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 6. RANKING CONGELADO AL CERRAR UN CONTRATO
-- ---------------------------------------------------------------------
create table if not exists public.desempeno_cierres (
  id            uuid primary key default gen_random_uuid(),
  estacion_id   int  not null default 1 references public.estaciones(id),
  contrato_id   uuid not null unique references public.contratos(id),
  cerrado_por   text,
  resultado     jsonb not null default '{}',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  motivo_cambio text
);

-- ---------------------------------------------------------------------
-- 7. CONTADORES EN ARQUEOS (devoluciones y correcciones del administrador)
-- ---------------------------------------------------------------------
alter table public.arqueos add column if not exists devoluciones int not null default 0;
alter table public.arqueos add column if not exists correcciones int not null default 0;

-- Se llenan una sola vez con lo que ya está en la auditoría (solo arqueos con ambos en 0,
-- así ejecutar esta migración dos veces no cuenta doble). La regla de estados del arqueo
-- y la auditoría se apagan solo durante este llenado (el SQL Editor no tiene usuario conectado).
do $$
begin
  alter table public.arqueos disable trigger user;
  update public.arqueos a
     set devoluciones = c.dev, correcciones = c.cor
    from (select registro_id,
                 count(*) filter (where motivo like 'Devuelto al operador:%') as dev,
                 count(*) filter (where motivo like 'Corrección del administrador:%') as cor
            from public.auditoria
           where tabla = 'arqueos' and accion = 'UPDATE'
           group by registro_id) c
   where a.id::text = c.registro_id
     and a.devoluciones = 0 and a.correcciones = 0
     and (c.dev > 0 or c.cor > 0);
  alter table public.arqueos enable trigger user;
end $$;

-- Suma 1 al devolver un arqueo o al corregirlo como administrador.
-- El nombre «t_zz_…» hace que corra DESPUÉS de t_validar_arqueo.
create or replace function public.contar_arqueo() returns trigger
language plpgsql as $$
begin
  if old.estado = 'en_revision' and new.estado = 'enviado' then
    new.devoluciones := old.devoluciones + 1;
  elsif old.estado in ('aprobado','faltante_pendiente') and new.estado in ('aprobado','faltante_pendiente')
        and coalesce(new.motivo_cambio, '') like 'Corrección del administrador:%' then
    new.correcciones := old.correcciones + 1;
  else
    new.devoluciones := old.devoluciones;
    new.correcciones := old.correcciones;
  end if;
  return new;
end $$;

drop trigger if exists t_zz_contar_arqueo on public.arqueos;
create trigger t_zz_contar_arqueo before update on public.arqueos
  for each row execute function public.contar_arqueo();

-- ---------------------------------------------------------------------
-- 8. FECHA DE ACTUALIZACIÓN Y AUDITORÍA
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['contratos','contratos_operador','faltas_catalogo','memorandums',
                           'asistencia_novedades','desempeno_config','desempeno_cierres'] loop
    execute format('drop trigger if exists t_upd on public.%I', t);
    execute format('create trigger t_upd before update on public.%I for each row execute function public.tocar_updated_at()', t);
    execute format('drop trigger if exists t_auditoria on public.%I', t);
    execute format('create trigger t_auditoria after insert or update or delete on public.%I for each row execute function public.registrar_auditoria()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists leer on public.%I', t);
    execute format('drop policy if exists crear on public.%I', t);
    execute format('drop policy if exists editar on public.%I', t);
    execute format('create policy crear on public.%I for insert to authenticated with check (public.mi_rol() = %L)', t, 'administrador');
    execute format('create policy editar on public.%I for update to authenticated using (public.mi_rol() = %L)', t, 'administrador');
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 9. QUIÉN PUEDE LEER (RLS)
-- ---------------------------------------------------------------------
-- Catálogos y configuración: todos los usuarios activos
create policy leer on public.contratos        for select to authenticated using (public.mi_rol() is not null);
create policy leer on public.faltas_catalogo  for select to authenticated using (public.mi_rol() is not null);
create policy leer on public.desempeno_config for select to authenticated using (public.mi_rol() is not null);
-- Lo de cada operador: el propio operador (memorándums solo emitidos); supervisor y administrador todo
create policy leer on public.contratos_operador for select to authenticated
  using (public.es_gestor() or (operador_id = auth.uid() and public.mi_rol() is not null));
create policy leer on public.asistencia_novedades for select to authenticated
  using (public.es_gestor() or (operador_id = auth.uid() and public.mi_rol() is not null));
create policy leer on public.memorandums for select to authenticated
  using (public.es_gestor() or (operador_id = auth.uid() and estado = 'emitido' and public.mi_rol() is not null));
-- Rankings cerrados: solo supervisor y administrador
create policy leer on public.desempeno_cierres for select to authenticated using (public.es_gestor());
