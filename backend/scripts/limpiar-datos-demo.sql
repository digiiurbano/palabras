-- =====================================================================
-- JN PALABRAS · Eliminar los datos de demostración de la base (Supabase)
-- =====================================================================
-- Borra SOLO los registros de ejemplo que creaba schema.sql, identificados
-- por sus IDs fijos. No toca candidatos, empresas ni usuarios reales.
--
-- Cómo usarlo (Supabase → SQL Editor):
--   1. Ejecuta primero el bloque "VISTA PREVIA" y revisa los resultados.
--   2. Ejecuta el bloque "BORRADO". Va en una transacción: si algo no
--      cuadra (por ejemplo, un dato real ligado a una cuenta demo), se
--      cancela entero y no se borra nada.
-- =====================================================================

-- ---------------------------------------------------------------------
-- VISTA PREVIA (no modifica nada)
-- ---------------------------------------------------------------------
WITH demo_usuarios(id) AS (VALUES
  ('a0000000-0000-0000-0000-000000000002'::uuid), -- Carlos Martínez (asesor@)
  ('a0000000-0000-0000-0000-000000000003'::uuid), -- Dra. Elena Weber (profesor@)
  ('a0000000-0000-0000-0000-000000000004'::uuid), -- Dr. Javier Torres (candidato@)
  ('a0000000-0000-0000-0000-000000000005'::uuid), -- Klinikum Stuttgart (empresa@)
  ('a0000000-0000-0000-0000-000000000006'::uuid), -- MediLink Colombia (socio@)
  ('a0000000-0000-0000-0000-000000000007'::uuid)  -- Mariana Vega (superasesor@)
)
SELECT 'usuarios demo' AS que, count(*) FROM usuarios WHERE id IN (SELECT id FROM demo_usuarios)
UNION ALL SELECT 'candidatos demo (b000…)', count(*) FROM candidatos WHERE id::text LIKE 'b0000000-0000-0000-0000-%'
UNION ALL SELECT 'candidatos REALES ligados a una cuenta demo (deben ser 0)', count(*) FROM candidatos
  WHERE id_usuario IN (SELECT id FROM demo_usuarios) AND id::text NOT LIKE 'b0000000-0000-0000-0000-%'
UNION ALL SELECT 'empresas demo (c000…)', count(*) FROM empresas WHERE id::text LIKE 'c0000000-0000-0000-0000-%'
UNION ALL SELECT 'empresas REALES ligadas a una cuenta demo (deben ser 0)', count(*) FROM empresas
  WHERE id_usuario IN (SELECT id FROM demo_usuarios) AND id::text NOT LIKE 'c0000000-0000-0000-0000-%'
UNION ALL SELECT 'vacantes demo', count(*) FROM vacantes WHERE id_empresa::text LIKE 'c0000000-0000-0000-0000-%'
UNION ALL SELECT 'grupos de clase demo', count(*) FROM grupos_clase WHERE id_profesor IN (SELECT id FROM demo_usuarios)
UNION ALL SELECT 'socios demo', count(*) FROM socios WHERE id_usuario IN (SELECT id FROM demo_usuarios);

-- ---------------------------------------------------------------------
-- BORRADO
-- ---------------------------------------------------------------------
BEGIN;

CREATE TEMP TABLE demo_usuarios(id uuid PRIMARY KEY) ON COMMIT DROP;
INSERT INTO demo_usuarios VALUES
  ('a0000000-0000-0000-0000-000000000002'), ('a0000000-0000-0000-0000-000000000003'),
  ('a0000000-0000-0000-0000-000000000004'), ('a0000000-0000-0000-0000-000000000005'),
  ('a0000000-0000-0000-0000-000000000006'), ('a0000000-0000-0000-0000-000000000007');

-- Seguridad: si hay datos reales colgando de una cuenta demo, se cancela todo.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM candidatos WHERE id_usuario IN (SELECT id FROM demo_usuarios)
               AND id::text NOT LIKE 'b0000000-0000-0000-0000-%')
  OR EXISTS (SELECT 1 FROM empresas WHERE id_usuario IN (SELECT id FROM demo_usuarios)
               AND id::text NOT LIKE 'c0000000-0000-0000-0000-%') THEN
    RAISE EXCEPTION 'Hay candidatos o empresas reales ligados a cuentas demo. Revisa la vista previa; no se ha borrado nada.';
  END IF;
END $$;

-- Notas reales escritas con una cuenta demo: se reasignan al Admin (la columna no admite vacíos).
UPDATE notas_seguimiento SET id_asesor = 'a0000000-0000-0000-0000-000000000001'
  WHERE id_asesor IN (SELECT id FROM demo_usuarios);

-- Contenido de clases creado por la profesora demo.
DELETE FROM materiales   WHERE id_profesor IN (SELECT id FROM demo_usuarios);
DELETE FROM grupos_clase WHERE id_profesor IN (SELECT id FROM demo_usuarios);

-- Comisiones del socio demo y de candidatos demo.
DELETE FROM comisiones WHERE id_candidato::text LIKE 'b0000000-0000-0000-0000-%';

-- Candidatos, empresa (y sus vacantes por cascada) y socio de demostración.
DELETE FROM candidatos WHERE id::text LIKE 'b0000000-0000-0000-0000-%';
DELETE FROM empresas   WHERE id::text LIKE 'c0000000-0000-0000-0000-%';
DELETE FROM socios     WHERE id_usuario IN (SELECT id FROM demo_usuarios);

-- Por último, las cuentas demo.
DELETE FROM usuarios WHERE id IN (SELECT id FROM demo_usuarios);

COMMIT;
