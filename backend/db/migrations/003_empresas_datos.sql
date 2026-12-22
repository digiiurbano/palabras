-- =============================================================
-- JN PALABRAS - EMPRESAS: GUARDAR LA FICHA COMPLETA
-- Idempotente: el servidor la ejecuta al arrancar.
--
-- Las columnas clásicas (nombre, contacto, ciudad…) siguen siendo la fuente de esos campos.
-- El resto de la ficha (etapa, plazas, historial de llamadas…) vive en `datos`.
-- `version` evita que dos asesores se pisen al editar la misma ficha.
-- =============================================================

DO $$
DECLARE r RECORD;
BEGIN
  IF to_regclass('public.empresas') IS NULL THEN RETURN; END IF;

  ALTER TABLE empresas ADD COLUMN IF NOT EXISTS datos JSONB NOT NULL DEFAULT '{}'::jsonb;
  ALTER TABLE empresas ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;

  -- Los leads llegan sin cuenta de usuario.
  ALTER TABLE empresas ALTER COLUMN id_usuario DROP NOT NULL;

  -- Los tipos de centro los define la web (p. ej. 'Klinikum Regional').
  FOR r IN
    SELECT con.conname
    FROM pg_constraint con
    WHERE con.conrelid = 'public.empresas'::regclass AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%tipo_centro%'
  LOOP
    EXECUTE format('ALTER TABLE empresas DROP CONSTRAINT %I', r.conname);
  END LOOP;

  -- Quitar los límites cortos (p. ej. 30 caracteres de teléfono); los valida el servidor.
  FOR r IN
    SELECT column_name FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'empresas' AND data_type = 'character varying'
      AND column_name IN ('nombre_clinica','tipo_centro','region_alemania','ciudad','contacto_nombre','correo_contacto','telefono','sitio_web')
  LOOP
    BEGIN
      EXECUTE format('ALTER TABLE empresas ALTER COLUMN %I TYPE TEXT', r.column_name);
    EXCEPTION WHEN OTHERS THEN
      -- P. ej. si una vista usa la columna: se queda con su límite, sin impedir el arranque.
      RAISE NOTICE 'empresas.%: %', r.column_name, SQLERRM;
    END;
  END LOOP;
END $$;
