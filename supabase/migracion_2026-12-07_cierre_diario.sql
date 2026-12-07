-- SAES · Migración 2026-12-07: estaciones, historial de precios, cierre diario y libro de ventas
-- Ejecutar UNA SOLA VEZ en Supabase: SQL Editor > New query > pegar todo > Run.
-- No borra ni cambia datos existentes. Solo agrega tablas nuevas:
--   1. estaciones          (preparación para sucursales; Mariscal Sucre es la n.º 1)
--   2. precios_historial   (precio con fecha "vigente desde", como la hoja PRECIOS)
--   3. cierres_diarios     (Arq. General D. + P. Financiera: cierre de cada día)
--   4. ventas_facturadas   (libro de ventas de Hydra, sumado por día y producto)
-- Todas las tablas nuevas llevan estacion_id.

-- ---------------------------------------------------------------------
-- 1. ESTACIONES
-- ---------------------------------------------------------------------
create table if not exists public.estaciones (
  id            int primary key,
  nombre        text not null,
  ciudad        text,
  codigo        text,                      -- código YPFB / ANH (opcional)
  activa        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  motivo_cambio text
);

insert into public.estaciones (id, nombre, ciudad)
select id, nombre, ciudad from public.estacion where id = 1
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 2. HISTORIAL DE PRECIOS
-- ---------------------------------------------------------------------
create table if not exists public.precios_historial (
  id             uuid primary key default gen_random_uuid(),
  estacion_id    int  not null default 1 references public.estaciones(id),
  grupo          text not null references public.precios(grupo),
  nac            numeric(10,2) not null check (nac > 0),
  intl           numeric(10,2) check (intl is null or intl > 0),
  ref            numeric(10,2) check (ref is null or ref > 0),
  vigente_desde  date not null,
  registrado_por text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  motivo_cambio  text,
  unique (estacion_id, grupo, vigente_desde)
);

-- Punto de partida: los precios actuales rigen "desde siempre" hasta que se cargue el historial real
insert into public.precios_historial (estacion_id, grupo, nac, intl, ref, vigente_desde, registrado_por, motivo_cambio)
select 1, grupo, nac, intl, ref, date '2000-01-01', 'Sistema', 'Precio vigente al iniciar el historial'
from public.precios
on conflict (estacion_id, grupo, vigente_desde) do nothing;

-- Cada cambio en la pantalla Precios deja una fila con la fecha de hoy (hora de Bolivia)
create or replace function public.registrar_precio_historial() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_nombre text;
begin
  if new.nac is not distinct from old.nac and new.intl is not distinct from old.intl and new.ref is not distinct from old.ref then
    return new;
  end if;
  select nombre into v_nombre from public.perfiles where id = auth.uid();
  insert into public.precios_historial (estacion_id, grupo, nac, intl, ref, vigente_desde, registrado_por, motivo_cambio)
  values (1, new.grupo, new.nac, new.intl, new.ref, (now() at time zone 'America/La_Paz')::date, coalesce(v_nombre, 'Sistema'), new.motivo_cambio)
  on conflict (estacion_id, grupo, vigente_desde)
  do update set nac = excluded.nac, intl = excluded.intl, ref = excluded.ref,
                registrado_por = excluded.registrado_por, motivo_cambio = excluded.motivo_cambio, updated_at = now();
  return new;
end $$;

drop trigger if exists t_precio_historial on public.precios;
create trigger t_precio_historial after update on public.precios
  for each row execute function public.registrar_precio_historial();

-- ---------------------------------------------------------------------
-- 3. CIERRE DIARIO (Arq. General D. + P. Financiera)
-- datos:   lecturas de las 0:00 por manguera, salidas sin cobro por producto, n.º y fecha de boleta
-- calculo: resultado del cálculo (volumen vendido, monto a depositar, diferencial, POS, cuadre IVA)
-- ---------------------------------------------------------------------
create table if not exists public.cierres_diarios (
  id                 uuid primary key default gen_random_uuid(),
  estacion_id        int  not null default 1 references public.estaciones(id),
  fecha              date not null,
  estado             text not null default 'borrador' check (estado in ('borrador','cerrado')),
  datos              jsonb not null default '{}',
  calculo            jsonb not null default '{}',
  deposito_total     numeric(14,2) not null default 0,
  observacion        text,
  creado_por_nombre  text,
  cerrado_por_nombre text,
  cerrado_en         timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  motivo_cambio      text,
  unique (estacion_id, fecha)
);

-- ---------------------------------------------------------------------
-- 4. LIBRO DE VENTAS (importado del Excel que se descarga de Hydra)
-- Se guarda la suma por día y producto, no cada factura (ahorra espacio).
-- ---------------------------------------------------------------------
create table if not exists public.ventas_facturadas (
  id            uuid primary key default gen_random_uuid(),
  estacion_id   int  not null default 1 references public.estaciones(id),
  fecha         date not null,
  grupo         text not null check (grupo in ('gasolina','diesel','gnv')),
  importe       numeric(14,2) not null default 0,
  facturas      int not null default 0,
  anuladas      int not null default 0,
  archivo       text,
  importado_por text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  motivo_cambio text,
  unique (estacion_id, fecha, grupo)
);

-- ---------------------------------------------------------------------
-- 5. FECHA DE ACTUALIZACIÓN Y AUDITORÍA
-- ---------------------------------------------------------------------
drop trigger if exists t_upd on public.estaciones;
drop trigger if exists t_upd on public.precios_historial;
drop trigger if exists t_upd on public.cierres_diarios;
drop trigger if exists t_upd on public.ventas_facturadas;
create trigger t_upd before update on public.estaciones        for each row execute function public.tocar_updated_at();
create trigger t_upd before update on public.precios_historial for each row execute function public.tocar_updated_at();
create trigger t_upd before update on public.cierres_diarios   for each row execute function public.tocar_updated_at();
create trigger t_upd before update on public.ventas_facturadas for each row execute function public.tocar_updated_at();

drop trigger if exists t_auditoria on public.estaciones;
drop trigger if exists t_auditoria on public.precios_historial;
drop trigger if exists t_auditoria on public.cierres_diarios;
drop trigger if exists t_auditoria on public.ventas_facturadas;
create trigger t_auditoria after insert or update or delete on public.estaciones        for each row execute function public.registrar_auditoria();
create trigger t_auditoria after insert or update or delete on public.precios_historial for each row execute function public.registrar_auditoria();
create trigger t_auditoria after insert or update or delete on public.cierres_diarios   for each row execute function public.registrar_auditoria();
create trigger t_auditoria after insert or update or delete on public.ventas_facturadas for each row execute function public.registrar_auditoria();

-- ---------------------------------------------------------------------
-- 6. SEGURIDAD POR FILAS (RLS)
-- Estaciones e historial de precios: los leen todos los usuarios activos.
-- Cierre diario y libro de ventas: solo supervisor y administrador. No se borran.
-- ---------------------------------------------------------------------
alter table public.estaciones        enable row level security;
alter table public.precios_historial enable row level security;
alter table public.cierres_diarios   enable row level security;
alter table public.ventas_facturadas enable row level security;

drop policy if exists leer   on public.estaciones;
drop policy if exists editar on public.estaciones;
create policy leer   on public.estaciones for select to authenticated using (public.mi_rol() is not null);
create policy editar on public.estaciones for update to authenticated using (public.mi_rol() = 'administrador');

drop policy if exists leer   on public.precios_historial;
drop policy if exists crear  on public.precios_historial;
drop policy if exists editar on public.precios_historial;
create policy leer   on public.precios_historial for select to authenticated using (public.mi_rol() is not null);
create policy crear  on public.precios_historial for insert to authenticated with check (public.es_gestor());
create policy editar on public.precios_historial for update to authenticated using (public.es_gestor());

drop policy if exists leer   on public.cierres_diarios;
drop policy if exists crear  on public.cierres_diarios;
drop policy if exists editar on public.cierres_diarios;
create policy leer   on public.cierres_diarios for select to authenticated using (public.es_gestor());
create policy crear  on public.cierres_diarios for insert to authenticated with check (public.es_gestor());
create policy editar on public.cierres_diarios for update to authenticated using (public.es_gestor());

drop policy if exists leer   on public.ventas_facturadas;
drop policy if exists crear  on public.ventas_facturadas;
drop policy if exists editar on public.ventas_facturadas;
create policy leer   on public.ventas_facturadas for select to authenticated using (public.es_gestor());
create policy crear  on public.ventas_facturadas for insert to authenticated with check (public.es_gestor());
create policy editar on public.ventas_facturadas for update to authenticated using (public.es_gestor());
