#!/usr/bin/env bash
# Prueba las migraciones SQL en un Postgres local temporal (no toca Supabase).
# Uso: bash pruebas/probar-migracion.sh   (necesita Postgres 16 instalado; corre como usuario «postgres» si eres root)
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
BIN=/usr/lib/postgresql/16/bin
DIR=$(mktemp -d /tmp/saes-pg.XXXX); PUERTO=55432
COMO=""; if [ "$(id -u)" = "0" ]; then chown postgres "$DIR"; COMO="sudo -u postgres"; fi
$COMO $BIN/initdb -D "$DIR/data" -A trust -U postgres >/dev/null
$COMO $BIN/pg_ctl -D "$DIR/data" -o "-p $PUERTO -k $DIR" -l "$DIR/log" start -w >/dev/null
trap '$COMO $BIN/pg_ctl -D "$DIR/data" stop -m fast >/dev/null; rm -rf "$DIR"' EXIT
PSQL="env PGOPTIONS=--client-min-messages=warning psql -h $DIR -p $PUERTO -U postgres -d postgres -v ON_ERROR_STOP=1 -q"

# Lo mínimo de Supabase: esquemas auth/extensions, rol authenticated y auth.uid()
$PSQL <<'SQL'
create schema auth; create schema extensions;
create role authenticated; create role anon;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb, encrypted_password text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
SQL
$PSQL -f "$RAIZ/supabase/esquema.sql" >/dev/null
for f in $(ls "$RAIZ"/supabase/migracion_*.sql | sort); do
  case "$f" in *desempeno*|*advertencias*|*correcciones_supervisor*) continue;; esac
  $PSQL -f "$f" >/dev/null
done

# Datos previos: un administrador, un operador y un arqueo con historia en la auditoría
$PSQL <<'SQL'
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a','admin@x'), ('00000000-0000-0000-0000-00000000000b','op@x');
update public.perfiles set activo = true, rol = 'administrador' where id = '00000000-0000-0000-0000-00000000000a';
update public.perfiles set activo = true where id = '00000000-0000-0000-0000-00000000000b';
set test.uid = '00000000-0000-0000-0000-00000000000b';
insert into public.arqueos (id, operador_nombre, fecha, turno, producto_id, estado, precios)
  values ('10000000-0000-0000-0000-000000000001', 'Op', '2026-12-01', 'Mañana', (select id from public.productos order by orden limit 1), 'enviado', '{}');
insert into public.auditoria (accion, tabla, registro_id, motivo) values
  ('UPDATE','arqueos','10000000-0000-0000-0000-000000000001','Devuelto al operador: a'),
  ('UPDATE','arqueos','10000000-0000-0000-0000-000000000001','Devuelto al operador: b'),
  ('UPDATE','arqueos','10000000-0000-0000-0000-000000000001','Corrección del administrador: c');
SQL

# La migración nueva, dos veces
$PSQL -f "$RAIZ/supabase/migracion_2026-12-15_desempeno.sql" >/dev/null
$PSQL -f "$RAIZ/supabase/migracion_2026-12-15_desempeno.sql" >/dev/null

$PSQL <<'SQL'
do $$
declare n int; a public.arqueos%rowtype;
begin
  select count(*) into n from information_schema.tables where table_schema = 'public'
    and table_name in ('contratos','contratos_operador','faltas_catalogo','memorandums','asistencia_novedades','desempeno_config','desempeno_cierres');
  if n <> 7 then raise exception 'Faltan tablas: %', n; end if;
  select count(*) into n from public.faltas_catalogo where nivel = 'leve';  if n <> 3 then raise exception 'Faltas leves: %', n; end if;
  select count(*) into n from public.faltas_catalogo where nivel = 'grave'; if n <> 8 then raise exception 'Faltas graves: %', n; end if;
  select count(*) into n from public.desempeno_config where id = 1 and (config->>'plazo_min')::int = 30; if n <> 1 then raise exception 'Config'; end if;
  select * into a from public.arqueos where id = '10000000-0000-0000-0000-000000000001';
  if a.devoluciones <> 2 or a.correcciones <> 1 then raise exception 'Backfill: % %', a.devoluciones, a.correcciones; end if;
end $$;

-- El supervisor/administrador toma el arqueo y lo devuelve: devoluciones sube a 3
set test.uid = '00000000-0000-0000-0000-00000000000a';
update public.arqueos set estado = 'en_revision' where id = '10000000-0000-0000-0000-000000000001';
update public.arqueos set estado = 'enviado', motivo_cambio = 'Devuelto al operador: d' where id = '10000000-0000-0000-0000-000000000001';
do $$ begin
  if (select devoluciones from public.arqueos where id = '10000000-0000-0000-0000-000000000001') <> 3 then raise exception 'Trigger de devoluciones'; end if;
end $$;

-- Lo aprueba y luego el administrador lo corrige: correcciones sube a 2
update public.arqueos set estado = 'en_revision' where id = '10000000-0000-0000-0000-000000000001';
update public.arqueos set estado = 'aprobado' where id = '10000000-0000-0000-0000-000000000001';
update public.arqueos set fecha = '2026-12-02', motivo_cambio = 'Corrección del administrador: e' where id = '10000000-0000-0000-0000-000000000001';
-- Un cambio cualquiera no toca los contadores
update public.arqueos set estado = 'incluido_deposito', deposito_id = gen_random_uuid() where id = '10000000-0000-0000-0000-000000000001';
do $$ declare a public.arqueos%rowtype; begin
  select * into a from public.arqueos where id = '10000000-0000-0000-0000-000000000001';
  if a.correcciones <> 2 or a.devoluciones <> 3 then raise exception 'Trigger de correcciones: % %', a.devoluciones, a.correcciones; end if;
end $$;
SQL
echo "OK: migración de desempeño probada"

# ---------------------------------------------------------------------
# Migración 2026-12-16: corrección completa del arqueo y advertencias (dos veces)
$PSQL -f "$RAIZ/supabase/migracion_2026-12-16_advertencias.sql" >/dev/null
$PSQL -f "$RAIZ/supabase/migracion_2026-12-16_advertencias.sql" >/dev/null

$PSQL <<'SQL'
do $$ declare n int; begin
  select count(*) into n from public.advertencias_tipos; if n <> 8 then raise exception 'Tipos: %', n; end if;
  select count(*) into n from public.desempeno_config where config->'variables' ? 'advertencias'; if n <> 1 then raise exception 'Variable advertencias'; end if;
end $$;

-- Arqueo 2: el operador lo envía, se aprueba y el administrador corrige el POS, los billetes y los precios
set test.uid = '00000000-0000-0000-0000-00000000000b';
insert into public.arqueos (id, operador_nombre, fecha, turno, producto_id, estado, precios, datos, pos, efectivo, diferencia)
  values ('10000000-0000-0000-0000-000000000002', 'Op', '2026-12-03', 'Tarde', (select id from public.productos order by orden limit 1), 'enviado',
          '{"nac": 3.74}', '{"pos": 150, "posDetalle": [100, 50], "cortes": {"100": 1}}', 150, 100, 0);
set test.uid = '00000000-0000-0000-0000-00000000000a';
update public.arqueos set estado = 'en_revision' where id = '10000000-0000-0000-0000-000000000002';
update public.arqueos set estado = 'aprobado' where id = '10000000-0000-0000-0000-000000000002';
update public.arqueos set datos = '{"pos": 50, "posDetalle": [50], "cortes": {"100": 1}}', pos = 50, precios = '{"nac": 3.75}',
       diferencia = -100, estado = 'faltante_pendiente', motivo_cambio = 'Corrección del administrador: sumó mal el POS'
 where id = '10000000-0000-0000-0000-000000000002';
do $$ declare a public.arqueos%rowtype; begin
  select * into a from public.arqueos where id = '10000000-0000-0000-0000-000000000002';
  if a.pos <> 50 or a.estado <> 'faltante_pendiente' or a.resultado <> 'faltante_pendiente' or a.correcciones <> 1 then raise exception 'Corrección de POS: % % %', a.pos, a.estado, a.correcciones; end if;
end $$;
-- Sin motivo, o cambiando el producto, no se permite
do $$ begin
  begin
    update public.arqueos set pos = 40, motivo_cambio = null where id = '10000000-0000-0000-0000-000000000002';
    raise exception 'NO_FALLO';
  exception when others then if sqlerrm not like '%motivo%' then raise; end if; end;
  begin
    update public.arqueos set producto_id = (select id from public.productos order by orden desc limit 1), motivo_cambio = 'Corrección del administrador: x'
     where id = '10000000-0000-0000-0000-000000000002';
    raise exception 'NO_FALLO';
  exception when others then if sqlerrm not like '%producto%' then raise; end if; end;
end $$;

-- Advertencias: el administrador emite; el operador la ve y marca «Entendido»; el admin la anula
insert into public.advertencias (id, codigo, operador_id, operador_nombre, arqueo_id, tipo_texto, detalle, fecha, emitido_por)
  values ('20000000-0000-0000-0000-000000000001', 'ADV-2026-001', '00000000-0000-0000-0000-00000000000b', 'Op',
          '10000000-0000-0000-0000-000000000002', 'Sumó mal los cobros POS', 'Revise la suma', '2026-12-16', 'Admin');
set test.uid = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  begin
    insert into public.advertencias (codigo, operador_id, operador_nombre, tipo_texto, fecha) values ('ADV-2026-002', '00000000-0000-0000-0000-00000000000b', 'Op', 'x', '2026-12-16');
    raise exception 'NO_FALLO';
  exception when others then if sqlerrm not like '%administrador%' then raise; end if; end;
  begin
    update public.advertencias set detalle = 'otra cosa' where id = '20000000-0000-0000-0000-000000000001';
    raise exception 'NO_FALLO';
  exception when others then if sqlerrm not like '%no permitido%' then raise; end if; end;
end $$;
update public.advertencias set visto_en = now(), motivo_cambio = 'Entendido' where id = '20000000-0000-0000-0000-000000000001';
set test.uid = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  begin
    update public.advertencias set estado = 'anulada', motivo_cambio = 'sin prefijo' where id = '20000000-0000-0000-0000-000000000001';
    raise exception 'NO_FALLO';
  exception when others then if sqlerrm not like '%motivo%' then raise; end if; end;
end $$;
update public.advertencias set estado = 'anulada', motivo_cambio = 'Advertencia anulada: se emitió por error' where id = '20000000-0000-0000-0000-000000000001';
do $$ declare x public.advertencias%rowtype; n int; begin
  select * into x from public.advertencias where id = '20000000-0000-0000-0000-000000000001';
  if x.visto_en is null or x.estado <> 'anulada' then raise exception 'Advertencia: % %', x.visto_en, x.estado; end if;
  select count(*) into n from public.auditoria where tabla = 'advertencias'; if n < 3 then raise exception 'Auditoría de advertencias: %', n; end if;
end $$;
SQL
echo "OK: migración de advertencias probada"

# ---------------------------------------------------------------------
# Migración 2026-12-16 (b): correcciones del supervisor (dos veces)
$PSQL -f "$RAIZ/supabase/migracion_2026-12-16_correcciones_supervisor.sql" >/dev/null
$PSQL -f "$RAIZ/supabase/migracion_2026-12-16_correcciones_supervisor.sql" >/dev/null

$PSQL <<'SQL'
set test.uid = '00000000-0000-0000-0000-00000000000b';
insert into public.arqueos (id, operador_nombre, fecha, turno, producto_id, estado, precios)
  values ('10000000-0000-0000-0000-000000000003', 'Op', '2026-12-05', 'Mañana', (select id from public.productos order by orden limit 1), 'enviado', '{}');
set test.uid = '00000000-0000-0000-0000-00000000000a';
update public.arqueos set estado = 'en_revision' where id = '10000000-0000-0000-0000-000000000003';
-- En la revisión cambia fecha y turno por error del operador: cuenta 1
update public.arqueos set fecha = '2026-12-06', turno = 'Tarde', motivo_cambio = 'Corrección del supervisor: era el turno Tarde' where id = '10000000-0000-0000-0000-000000000003';
-- Corrección que no es culpa del operador: no cuenta
update public.arqueos set pos = 10, motivo_cambio = 'Corrección en revisión: entregó el faltante' where id = '10000000-0000-0000-0000-000000000003';
-- Aprobación con corrección por error del operador: cuenta 2
update public.arqueos set estado = 'aprobado', diferencia = 0, motivo_cambio = 'Arqueo aprobado · Corrección del supervisor: POS mal sumado' where id = '10000000-0000-0000-0000-000000000003';
do $$ declare a public.arqueos%rowtype; begin
  select * into a from public.arqueos where id = '10000000-0000-0000-0000-000000000003';
  if a.correcciones_revision <> 2 or a.devoluciones <> 0 or a.correcciones <> 0 or a.fecha <> '2026-12-06' or a.turno <> 'Tarde' then
    raise exception 'Correcciones del supervisor: % % % % %', a.correcciones_revision, a.devoluciones, a.correcciones, a.fecha, a.turno;
  end if;
  -- Los contadores anteriores siguen intactos
  select * into a from public.arqueos where id = '10000000-0000-0000-0000-000000000001';
  if a.devoluciones <> 3 or a.correcciones <> 2 or a.correcciones_revision <> 0 then raise exception 'Contadores anteriores: % % %', a.devoluciones, a.correcciones, a.correcciones_revision; end if;
end $$;
SQL
echo "OK: migración de correcciones del supervisor probada"
