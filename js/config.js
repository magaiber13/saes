/* SAES · configuración de conexión.
   - Si SUPABASE_URL y SUPABASE_ANON_KEY están vacíos, el sistema funciona en
     MODO DEMOSTRACIÓN (los datos se guardan solo en el navegador).
   - Para usar la base de datos real, copia aquí los datos de tu proyecto Supabase
     (Project Settings > API). La clave "anon public" es pública por diseño:
     la seguridad la dan las reglas RLS del archivo supabase/esquema.sql.
     NUNCA pegues aquí la clave "service_role". */
window.SAES_CONFIG = {
  SUPABASE_URL: 'https://zjkjgypysltyfuuejksv.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_9oWsdTLyiTHfgeOAe2Iggg_rZOQVxja',
  // Los usuarios ingresan con un nombre corto (ej. "operador1"); Supabase necesita
  // un correo, así que se arma como operador1@sistemasaes.com. No se envían correos.
  DOMINIO_CORREO: 'sistemasaes.com',
};
