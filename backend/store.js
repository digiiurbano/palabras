/**
 * JN PALABRAS - ALMACÉN POR REGISTRO
 *
 * Sustituye al guardado del estado completo (POST /api/db) para notas, notificaciones
 * y el resto de colecciones de la web. Cada registro se guarda por separado y lleva
 * un número de versión (bloqueo optimista): quien edita una versión antigua recibe
 * un conflicto en lugar de pisar el cambio de otra persona.
 *
 * - Con PostgreSQL (DATABASE_URL / PGHOST): tablas app_notas, app_notificaciones y
 *   app_registros (backend/db/migrations/001_registros.sql, se aplica al arrancar).
 * - Sin PostgreSQL (desarrollo local): fichero JSON (backend/db/registros.json o
 *   STORE_FILE), escrito de forma atómica, que sobrevive a reinicios.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { isPostgresConfigured, query } = require('./db/pool');

const MIGRATIONS_DIR = path.join(__dirname, 'db', 'migrations');
const STORE_FILE = process.env.STORE_FILE || path.join(__dirname, 'db', 'registros.json');

const ID_VALIDO = /^[A-Za-z0-9_.:\-]{1,120}$/;
const META = ['id', 'version', 'creado_por', 'actualizado_por', 'creado_en', 'actualizado_en'];

function nuevoId(prefijo) {
  return `${prefijo}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
}

function idValido(id) {
  return typeof id === 'string' && ID_VALIDO.test(id);
}

class ConflictoVersion extends Error {
  constructor(actual) {
    super('El registro fue modificado por otra persona');
    this.actual = actual;
  }
}

// ── Backend de fichero (sin PostgreSQL) ──────────────────────────
let fileState = null;
function cargarFichero() {
  if (fileState) return fileState;
  try {
    fileState = fs.existsSync(STORE_FILE) ? JSON.parse(fs.readFileSync(STORE_FILE, 'utf8')) : {};
  } catch (err) {
    console.error('❌ No se pudo leer el almacén local', STORE_FILE, err.message);
    throw err; // mejor fallar que arrancar vacío y sobrescribir datos
  }
  return fileState;
}
function guardarFichero() {
  fs.mkdirSync(path.dirname(STORE_FILE), { recursive: true });
  const tmp = `${STORE_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(fileState));
  fs.renameSync(tmp, STORE_FILE);
}

/**
 * Repositorio de una tabla. `columnas` son los campos que viven en columnas propias
 * (para filtrar); el resto del objeto va en `datos` (JSONB). `fijo` son filtros
 * constantes (p. ej. { coleccion: 'documentos' } en app_registros).
 */
function crearRepositorio({ tabla, columnas = [], fijo = {}, prefijo = 'r' }) {
  const columnasFijas = Object.keys(fijo);
  const todasColumnas = [...columnasFijas, ...columnas];
  const claveFichero = columnasFijas.length ? `${tabla}:${columnasFijas.map(c => fijo[c]).join(':')}` : tabla;

  function separar(obj) {
    const datos = { ...obj };
    META.forEach(k => delete datos[k]);
    todasColumnas.forEach(k => delete datos[k]);
    const cols = {};
    columnas.forEach(k => { cols[k] = obj[k] === undefined ? null : obj[k]; });
    return { datos, cols };
  }

  function aCliente(fila) {
    if (!fila) return null;
    const out = { ...(fila.datos || {}) };
    columnas.forEach(k => { out[k] = fila[k]; });
    out.id = fila.id;
    out.version = fila.version;
    out.creado_por = fila.creado_por || null;
    out.actualizado_en = fila.actualizado_en instanceof Date ? fila.actualizado_en.toISOString() : fila.actualizado_en;
    return out;
  }

  // ---------- PostgreSQL ----------
  const whereFijo = (desde) => columnasFijas.map((c, i) => `${c} = $${desde + i}`);
  const valoresFijo = columnasFijas.map(c => fijo[c]);

  const pg = {
    async list(filtro = {}) {
      const conds = whereFijo(1);
      const vals = [...valoresFijo];
      Object.entries(filtro).forEach(([k, v]) => {
        if (!columnas.includes(k) && k !== 'creado_por') throw new Error(`Filtro no permitido: ${k}`);
        vals.push(v);
        conds.push(`${k} = $${vals.length}`);
      });
      const sql = `SELECT * FROM ${tabla}${conds.length ? ' WHERE ' + conds.join(' AND ') : ''} ORDER BY creado_en ASC`;
      const res = await query(sql, vals);
      return res.rows.map(aCliente);
    },
    async get(id) {
      const res = await query(`SELECT * FROM ${tabla} WHERE ${['id = $1', ...whereFijo(2)].join(' AND ')}`, [id, ...valoresFijo]);
      return aCliente(res.rows[0]);
    },
    /** Inserta; si el id ya existe devuelve el existente (reintentos idempotentes). */
    async insert(obj, usuario) {
      const id = idValido(obj.id) ? obj.id : nuevoId(prefijo);
      const { datos, cols } = separar(obj);
      const nombres = ['id', ...todasColumnas, 'datos', 'creado_por', 'actualizado_por'];
      const vals = [id, ...valoresFijo, ...columnas.map(c => cols[c]), JSON.stringify(datos), usuario, usuario];
      const res = await query(
        `INSERT INTO ${tabla} (${nombres.join(', ')}) VALUES (${nombres.map((_, i) => '$' + (i + 1)).join(', ')})
         ON CONFLICT DO NOTHING RETURNING *`, vals);
      if (res.rows[0]) return { creado: true, registro: aCliente(res.rows[0]) };
      return { creado: false, registro: await pg.get(id) };
    },
    /** Aplica `cambios` sobre el registro. Si se indica `version` y no coincide → ConflictoVersion. */
    async update(id, cambios, { version, usuario } = {}) {
      const actual = await pg.get(id);
      if (!actual) return null;
      if (version != null && Number(version) !== actual.version) throw new ConflictoVersion(actual);
      const { datos, cols } = separar({ ...actual, ...cambios });
      const sets = [...columnas.map((c, i) => `${c} = $${i + 1}`)];
      const vals = columnas.map(c => cols[c]);
      vals.push(JSON.stringify(datos)); sets.push(`datos = $${vals.length}`);
      vals.push(usuario); sets.push(`actualizado_por = $${vals.length}`);
      sets.push('version = version + 1', 'actualizado_en = NOW()');
      vals.push(id); const pId = vals.length;
      vals.push(actual.version); const pVer = vals.length;
      const conds = [`id = $${pId}`, `version = $${pVer}`, ...whereFijo(vals.length + 1)];
      vals.push(...valoresFijo);
      // La condición sobre la versión hace la operación atómica frente a escrituras simultáneas.
      const res = await query(`UPDATE ${tabla} SET ${sets.join(', ')} WHERE ${conds.join(' AND ')} RETURNING *`, vals);
      if (!res.rows[0]) {
        const ahora = await pg.get(id);
        if (!ahora) return null;
        throw new ConflictoVersion(ahora);
      }
      return aCliente(res.rows[0]);
    },
    async remove(id) {
      const res = await query(`DELETE FROM ${tabla} WHERE ${['id = $1', ...whereFijo(2)].join(' AND ')}`, [id, ...valoresFijo]);
      return res.rowCount > 0;
    },
    async removeWhere(filtro) {
      const lista = await pg.list(filtro);
      for (const r of lista) await pg.remove(r.id);
      return lista.length;
    }
  };

  // ---------- Fichero ----------
  const tablaFichero = () => {
    const st = cargarFichero();
    if (!st[claveFichero]) st[claveFichero] = {};
    return st[claveFichero];
  };
  const file = {
    async list(filtro = {}) {
      return Object.values(tablaFichero())
        .filter(f => Object.entries(filtro).every(([k, v]) => f[k] === v))
        .sort((a, b) => String(a.creado_en).localeCompare(String(b.creado_en)))
        .map(aCliente);
    },
    async get(id) {
      return aCliente(tablaFichero()[id]);
    },
    async insert(obj, usuario) {
      const t = tablaFichero();
      const id = idValido(obj.id) ? obj.id : nuevoId(prefijo);
      if (t[id]) return { creado: false, registro: aCliente(t[id]) };
      const { datos, cols } = separar(obj);
      const ahora = new Date().toISOString();
      t[id] = { id, ...fijo, ...cols, datos, version: 1, creado_por: usuario, actualizado_por: usuario, creado_en: ahora, actualizado_en: ahora };
      guardarFichero();
      return { creado: true, registro: aCliente(t[id]) };
    },
    async update(id, cambios, { version, usuario } = {}) {
      const t = tablaFichero();
      const fila = t[id];
      if (!fila) return null;
      if (version != null && Number(version) !== fila.version) throw new ConflictoVersion(aCliente(fila));
      const { datos, cols } = separar({ ...aCliente(fila), ...cambios });
      t[id] = { ...fila, ...cols, datos, version: fila.version + 1, actualizado_por: usuario, actualizado_en: new Date().toISOString() };
      guardarFichero();
      return aCliente(t[id]);
    },
    async remove(id) {
      const t = tablaFichero();
      if (!t[id]) return false;
      delete t[id];
      guardarFichero();
      return true;
    },
    async removeWhere(filtro) {
      const lista = await file.list(filtro);
      const t = tablaFichero();
      lista.forEach(r => delete t[r.id]);
      if (lista.length) guardarFichero();
      return lista.length;
    }
  };

  // Se decide en cada llamada para que los tests puedan cambiar de modo.
  const impl = () => (isPostgresConfigured() ? pg : file);
  return {
    list: (...a) => impl().list(...a),
    get: (...a) => impl().get(...a),
    insert: (...a) => impl().insert(...a),
    update: (...a) => impl().update(...a),
    remove: (...a) => impl().remove(...a),
    removeWhere: (...a) => impl().removeWhere(...a)
  };
}

// Colecciones genéricas que antes solo viajaban dentro del estado completo.
const COLECCIONES = ['documentos', 'grupos', 'inscripciones', 'calificaciones', 'materiales',
  'matchings', 'entrevistas', 'socios', 'comisiones'];

const notas = crearRepositorio({ tabla: 'app_notas', columnas: ['id_candidato'], prefijo: 'n' });
const notificaciones = crearRepositorio({ tabla: 'app_notificaciones', columnas: ['id_usuario_dest', 'leida'], prefijo: 'notif' });
const colecciones = {};
COLECCIONES.forEach(c => {
  colecciones[c] = crearRepositorio({ tabla: 'app_registros', fijo: { coleccion: c }, prefijo: c.slice(0, 3) });
});

// Colecciones privadas: nunca viajan en GET /api/db ni por /api/colecciones;
// solo se usan desde endpoints con sus propios permisos (routes/aliados.js, routes/mensajes.js).
const PRIVADAS = ['aliados_cobro', 'recursos_aliados', 'mensajes_web'];
const privadas = {};
PRIVADAS.forEach(c => {
  privadas[c] = crearRepositorio({ tabla: 'app_registros', fijo: { coleccion: c }, prefijo: c.slice(0, 3) });
});

let migrado = null;
/** Crea las tablas si no existen (idempotente). */
function asegurarEsquema() {
  if (!isPostgresConfigured()) return Promise.resolve();
  if (!migrado) {
    migrado = (async () => {
      const ficheros = fs.readdirSync(MIGRATIONS_DIR).filter(f => f.endsWith('.sql')).sort();
      for (const f of ficheros) {
        // Un solo envío = una transacción implícita; el advisory lock evita que dos instancias
        // (p. ej. durante un despliegue) creen las tablas a la vez.
        await query(`SELECT pg_advisory_xact_lock(4710421);\n${fs.readFileSync(path.join(MIGRATIONS_DIR, f), 'utf8')}`);
      }
    })().catch(err => { migrado = null; throw err; });
  }
  return migrado;
}

module.exports = {
  notas,
  notificaciones,
  colecciones,
  COLECCIONES,
  privadas,
  PRIVADAS,
  ConflictoVersion,
  asegurarEsquema,
  idValido,
  _resetFileCache: () => { fileState = null; }
};
