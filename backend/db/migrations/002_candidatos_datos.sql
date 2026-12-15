-- =============================================================
-- JN PALABRAS - CANDIDATOS: GUARDAR LA FICHA COMPLETA
-- Idempotente: el servidor la ejecuta al arrancar.
--
-- La tabla original solo tenía unas pocas columnas, así que en PostgreSQL se perdían
-- el estado de la solicitud, la clínica asignada, el aliado que lo refirió, etc.
-- La columna `datos` guarda la ficha completa tal como la usa la web; las columnas
-- clásicas se siguen rellenando para consultas e informes.
-- =============================================================

DO $$
DECLARE r RECORD;
BEGIN
  IF to_regclass('public.candidatos') IS NULL THEN RETURN; END IF;

  ALTER TABLE candidatos ADD COLUMN IF NOT EXISTS datos JSONB NOT NULL DEFAULT '{}'::jsonb;
  ALTER TABLE candidatos ADD COLUMN IF NOT EXISTS id_asesor UUID;
  ALTER TABLE candidatos ADD COLUMN IF NOT EXISTS correo VARCHAR(255);
  ALTER TABLE candidatos ADD COLUMN IF NOT EXISTS edad INTEGER;
  ALTER TABLE candidatos ADD COLUMN IF NOT EXISTS puntaje_elegibilidad INTEGER;
  ALTER TABLE candidatos ADD COLUMN IF NOT EXISTS respuestas_elegibilidad JSONB;
  ALTER TABLE candidatos ADD COLUMN IF NOT EXISTS notas_internas TEXT;

  -- Las solicitudes públicas (test de elegibilidad) y las de aliados llegan sin cuenta de usuario.
  ALTER TABLE candidatos ALTER COLUMN id_usuario DROP NOT NULL;

  -- Las fases y niveles los define la web (p. ej. 'Primer contacto / Cualificado (Cold Lead)'):
  -- quitar las listas cerradas antiguas, que rechazaban esos valores.
  FOR r IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    WHERE rel.relname = 'candidatos' AND con.contype = 'c'
      AND (pg_get_constraintdef(con.oid) ILIKE '%estado_proceso%'
        OR pg_get_constraintdef(con.oid) ILIKE '%nivel_aleman_actual%'
        OR pg_get_constraintdef(con.oid) ILIKE '%estado_homologacion%')
  LOOP
    EXECUTE format('ALTER TABLE candidatos DROP CONSTRAINT %I', r.conname);
  END LOOP;

  CREATE INDEX IF NOT EXISTS idx_candidatos_socio ON candidatos(id_socio_referidor);
  CREATE INDEX IF NOT EXISTS idx_candidatos_correo ON candidatos(lower(correo));
END $$;
