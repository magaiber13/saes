-- =====================================================================
-- SAES · Migración 2026-12-16 (b): correcciones del supervisor en el desempeño
-- Ejecutar UNA VEZ en Supabase (SQL Editor > New query > pegar todo > Run)
-- ANTES de publicar esta versión. Necesita la migración 2026-12-15
-- (desempeño). No borra ni cambia datos existentes. Se puede volver a
-- ejecutar sin daño.
--
-- Qué hace:
--   - Agrega arqueos.correcciones_revision: cuántas veces el supervisor
--     corrigió el arqueo durante la revisión por un ERROR DEL OPERADOR
--     (motivo «Corrección del supervisor: ...»; el supervisor lo marca
--     al escribir el motivo). Cuenta desde ahora: las correcciones
--     anteriores no se suman.
--   - En el desempeño entra en «Arqueos devueltos o corregidos».
-- La fecha y el turno ya se podían cambiar durante la revisión según la
-- regla del arqueo; esta versión solo agrega los campos en pantalla.
-- =====================================================================

alter table public.arqueos add column if not exists correcciones_revision int not null default 0;

-- Contadores (reemplaza la función de 2026-12-15; el trigger t_zz_contar_arqueo sigue igual)
create or replace function public.contar_arqueo() returns trigger
language plpgsql as $$
begin
  new.devoluciones := old.devoluciones;
  new.correcciones := old.correcciones;
  new.correcciones_revision := old.correcciones_revision;
  if old.estado = 'en_revision' and new.estado = 'enviado' then
    new.devoluciones := old.devoluciones + 1;
  elsif old.estado = 'en_revision' and new.estado in ('en_revision','aprobado','faltante_pendiente')
        and coalesce(new.motivo_cambio, '') like '%Corrección del supervisor: %' then
    new.correcciones_revision := old.correcciones_revision + 1;
  elsif old.estado in ('aprobado','faltante_pendiente') and new.estado in ('aprobado','faltante_pendiente')
        and coalesce(new.motivo_cambio, '') like 'Corrección del administrador:%' then
    new.correcciones := old.correcciones + 1;
  end if;
  return new;
end $$;
