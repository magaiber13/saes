-- =====================================================================
-- SAES · Migración 2026-12-10: nombres y orden de las hojas del Consolidado
-- Ejecutar UNA VEZ en Supabase (SQL Editor) antes de publicar la versión
-- que permite al administrador renombrar, reordenar y ocultar las hojas
-- del menú «Consolidado de líquidos». No modifica ni borra datos existentes.
-- Se puede volver a ejecutar sin daño.
-- =====================================================================

-- Lista en el orden elegido: [{ "id": "ro", "t": "Nombre", "n": "Descripción", "oculta": false }, ...]
-- Vacía = orden y nombres de las pestañas del Excel.
-- Solo el administrador puede cambiarla (la tabla estacion ya solo la edita el administrador).
alter table public.estacion add column if not exists menu_hojas jsonb not null default '[]';
