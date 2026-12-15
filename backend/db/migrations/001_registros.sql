-- =============================================================
-- JN PALABRAS - PERSISTENCIA POR REGISTRO (sustituye al guardado del estado completo)
-- Idempotente: el servidor la ejecuta al arrancar (CREATE ... IF NOT EXISTS).
--
-- Cada fila es un registro independiente con número de versión: dos usuarios que
-- guardan a la vez solo tocan sus propios registros, y una edición sobre una versión
-- antigua se rechaza (409) en lugar de pisar el cambio del otro.
-- Los ids son TEXT porque el frontend genera ids propios ('n-…', 'notif-…', 'd-…').
-- =============================================================

-- Notas de seguimiento de candidatos (historial del asesor, feedback de empresas, etc.)
CREATE TABLE IF NOT EXISTS app_notas (
    id              TEXT PRIMARY KEY,
    id_candidato    TEXT NOT NULL,
    datos           JSONB NOT NULL DEFAULT '{}'::jsonb, -- autor, tipo, contenido, fecha, fecha_hora…
    version         INTEGER NOT NULL DEFAULT 1,
    creado_por      TEXT,        -- id del usuario autenticado que la creó
    actualizado_por TEXT,
    creado_en       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actualizado_en  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_app_notas_candidato ON app_notas(id_candidato);

-- Notificaciones internas (una fila por destinatario)
CREATE TABLE IF NOT EXISTS app_notificaciones (
    id              TEXT PRIMARY KEY,
    id_usuario_dest TEXT NOT NULL,
    leida           BOOLEAN NOT NULL DEFAULT FALSE,
    datos           JSONB NOT NULL DEFAULT '{}'::jsonb, -- tipo, titulo, mensaje, fecha…
    version         INTEGER NOT NULL DEFAULT 1,
    creado_por      TEXT,        -- remitente
    actualizado_por TEXT,
    creado_en       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actualizado_en  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_app_notificaciones_dest ON app_notificaciones(id_usuario_dest, leida);

-- Resto de colecciones de la web (documentos, grupos, inscripciones, entrevistas…)
CREATE TABLE IF NOT EXISTS app_registros (
    coleccion       TEXT NOT NULL,
    id              TEXT NOT NULL,
    datos           JSONB NOT NULL DEFAULT '{}'::jsonb,
    version         INTEGER NOT NULL DEFAULT 1,
    creado_por      TEXT,
    actualizado_por TEXT,
    creado_en       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actualizado_en  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (coleccion, id)
);

-- Supabase: igual que el resto de tablas, RLS activo y solo el backend accede.
ALTER TABLE app_notas ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_notificaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_registros ENABLE ROW LEVEL SECURITY;
