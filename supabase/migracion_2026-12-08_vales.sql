-- =====================================================================
-- SAES · Migración 2026-12-08: vales (consumo propio y pre-pago) y pagos anticipados del libro de ventas
-- Ejecutar UNA VEZ en Supabase (SQL Editor) antes de publicar la versión
-- que trae las hojas CONSUMO PROPIO y VALES - PRE-PAGO vale por vale.
-- No modifica ni borra datos existentes. Se puede volver a ejecutar sin daño.
-- =====================================================================

-- Un registro por cada vale. Lo cargan el supervisor o el administrador.
-- Los vales no se borran: si uno se cargó mal se marca como anulado, con motivo.
create table if not exists public.vales (
  id             uuid primary key default gen_random_uuid(),
  estacion_id    int  not null default 1 references public.estaciones(id),
  tipo           text not null check (tipo in ('consumo','prepago')),
  fecha          date not null,                    -- fecha de retiro
  cliente        text not null,                    -- consumo: DCSC, DRSB… / pre-pago: institución
  unidad         text,                             -- consumo propio: unidad de origen (DCOR, DRSB…)
  numero         text not null,                    -- N° de vale
  factura        text,
  litros         numeric(12,3) not null check (litros > 0),
  grupo          text not null check (grupo in ('gasolina','diesel','gnv')),
  conductor      text,
  ci             text,
  placa          text,
  observaciones  text,
  anulado        boolean not null default false,
  registrado_por text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  motivo_cambio  text
);
create index if not exists vales_fecha on public.vales (estacion_id, fecha);

drop trigger if exists t_upd on public.vales;
create trigger t_upd before update on public.vales for each row execute function public.tocar_updated_at();
drop trigger if exists t_auditoria on public.vales;
create trigger t_auditoria after insert or update or delete on public.vales for each row execute function public.registrar_auditoria();

-- Seguridad: solo supervisor y administrador leen, crean y corrigen. No se borran.
alter table public.vales enable row level security;
drop policy if exists leer   on public.vales;
drop policy if exists crear  on public.vales;
drop policy if exists editar on public.vales;
create policy leer   on public.vales for select to authenticated using (public.es_gestor());
create policy crear  on public.vales for insert to authenticated with check (public.es_gestor());
create policy editar on public.vales for update to authenticated using (public.es_gestor());

-- ---------------------------------------------------------------------
-- Libro de ventas: parte del importe que son facturas de PAGO ANTICIPADO
-- (en el libro de Hydra llevan «PGAT» y números en lugar de la placa).
-- No son venta de combustible del día: el cuadre IVA las resta.
-- ---------------------------------------------------------------------
alter table public.ventas_facturadas add column if not exists pago_anticipado numeric(14,2) not null default 0;
