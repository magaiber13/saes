# SAES

Sistema web para la gestión y el control de arqueos de caja de la Estación de Servicio Mariscal Sucre.

- En línea: https://magaiber13.github.io/saes/
- Tecnología: HTML, CSS y JavaScript sin compilación (GitHub Pages) + Supabase (Auth, PostgreSQL, RLS).
- Guía de instalación completa: `LEEME.html`.

## Carpetas

| Carpeta | Contenido |
|---|---|
| `index.html`, `css/`, `js/`, `img/` | El sistema publicado en GitHub Pages |
| `js/config.js` | URL y clave pública ("anon"/"publishable") de Supabase. El sitio en línea depende de este archivo: no borrarlo ni vaciarlo. Nunca poner aquí la clave `service_role`. Si se dejan vacías, el sistema funciona en modo demostración. |
| `manuales/` | Manuales de usuario en PDF por rol (se abren desde el menú "Manual de usuario") |
| `supabase/esquema.sql` | Base de datos completa (tablas, permisos RLS, triggers, funciones). Solo para un proyecto Supabase nuevo y vacío. |
| `supabase/migracion_*.sql` | Cambios a la base de datos que ya está en uso, en orden de fecha |
| `pruebas/` | Pruebas de los cálculos del arqueo |

## Cambios en la base de datos

La base de datos en uso ya tiene `esquema.sql` aplicado. **No volver a ejecutar `esquema.sql`** sobre ella: cada cambio nuevo va en un archivo `supabase/migracion_AAAA-MM-DD_tema.sql`, que se ejecuta en el SQL Editor de Supabase **antes** de publicar los archivos JS que lo usan.

Migraciones aplicadas:

1. `migracion_2026-11-30_tolerancia.sql`: tolerancia de diferencia de caja (hasta Bs 0,10).
2. `migracion_2026-12-07_cierre_diario.sql`: estaciones, historial de precios por fecha, arqueo general diario (cierre del día) y libro de ventas de Hydra.
3. `migracion_2026-12-08_derivar_faltantes.sql`: derivar un faltante (todo o parte del saldo) a otro operador, con motivo obligatorio.
4. `migracion_2026-12-15_desempeno.sql`: desempeño de operadores (contratos, faltas del contrato, memorándums, atrasos y faltas al turno, metas y pesos, ranking congelado, contadores de devoluciones y correcciones).
5. `migracion_2026-12-16_advertencias.sql`: el administrador corrige el arqueo completo ya revisado (incluido POS, billetes, vales e internacional) y advertencias a operadores con su lista de errores y «Entendido».
6. `migracion_2026-12-16_correcciones_supervisor.sql`: cuenta en el desempeño las correcciones del supervisor durante la revisión por error del operador (`arqueos.correcciones_revision`).

## Pruebas

```
node pruebas/pruebas-calculos.js
node pruebas/pruebas-desempeno.js
bash pruebas/probar-migracion.sh   # prueba las migraciones en un Postgres 16 local
```
