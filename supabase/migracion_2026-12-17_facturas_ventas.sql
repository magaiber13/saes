-- =====================================================================
-- SAES · Migración 2026-12-17: facturas del libro de ventas de Hydra, una por una
-- Para el apartado Cuadre IVA → «Libro de ventas» (columnas A a V de la planilla "Venta de combustible").
-- Ejecutar UNA vez en Supabase (SQL Editor) ANTES de publicar la versión nueva. No toca datos existentes.
-- - Cada importación del libro (del día 1 al día que se cuadra) inserta o actualiza las facturas por
--   N° de factura + código de autorización; no se borran (una anulada se actualiza a estado A).
-- - Solo supervisor y administrador. Sin auditoría por fila (serían ~13 mil filas por mes).
-- - Tiene estacion_id para cuando haya sucursales.
-- =====================================================================

create table if not exists public.facturas_ventas (
  id                  uuid primary key default gen_random_uuid(),
  estacion_id         int  not null default 1 references public.estaciones(id),
  fecha               date not null,                 -- C FECHA DE LA FACTURA
  nro                 int,                           -- A N°
  especificacion      text,                          -- B
  numero_factura      bigint not null,               -- D
  codigo_autorizacion text not null default '',      -- E
  nit                 text,                          -- F
  complemento         text,                          -- G
  razon_social        text,                          -- H
  importe             numeric(14,2) not null default 0, -- I IMPORTE TOTAL DE LA VENTA
  descuentos          numeric(14,2) not null default 0, -- J
  base_debito         numeric(14,2) not null default 0, -- K
  debito_fiscal       numeric(14,2) not null default 0, -- L
  codigo_control      text,                          -- M
  placa               text,                          -- N (PGAT + n° de contrato en pagos anticipados)
  pais_placa          text,                          -- O
  tipo_envase         text,                          -- P
  tipo_producto       text,                          -- Q (1 GE, 5 DO, 6 GNV, o el texto que traiga Hydra)
  grupo               text check (grupo in ('gasolina','diesel','gnv')),
  autorizacion_venta  text,                          -- R
  estado              text,                          -- S (V válida, A anulada)
  sucursal            text,                          -- T
  estacion_servicio   text,                          -- U
  acl                 text,                          -- V
  pago_anticipado     boolean not null default false,
  archivo             text,
  importado_por       text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (estacion_id, numero_factura, codigo_autorizacion)
);
create index if not exists facturas_ventas_fecha on public.facturas_ventas (estacion_id, fecha);

drop trigger if exists t_upd on public.facturas_ventas;
create trigger t_upd before update on public.facturas_ventas for each row execute function public.tocar_updated_at();

alter table public.facturas_ventas enable row level security;
drop policy if exists leer   on public.facturas_ventas;
drop policy if exists crear  on public.facturas_ventas;
drop policy if exists editar on public.facturas_ventas;
create policy leer   on public.facturas_ventas for select to authenticated using (public.es_gestor());
create policy crear  on public.facturas_ventas for insert to authenticated with check (public.es_gestor());
create policy editar on public.facturas_ventas for update to authenticated using (public.es_gestor());
