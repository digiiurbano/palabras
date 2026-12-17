/**
 * JN PALABRAS - ENDPOINTS POR ENTIDAD
 *   /api/notas            notas de seguimiento de candidatos
 *   /api/notificaciones   notificaciones internas (cada usuario ve las suyas)
 *   /api/colecciones/:col resto de colecciones (documentos, grupos, inscripciones…)
 *
 * Todas las ediciones llevan `version`: si otra persona cambió el registro entre medias,
 * se responde 409 con { actual } y no se pisa nada.
 */
const express = require('express');
const { STAFF_ROLES, requireAuth, hasRole } = require('../auth');
const store = require('../store');
const DB = require('../database.js');
const Permisos = require('../permisos');
const Aliados = require('../aliados');

// Alcance de datos de quien pregunta (ver permisos.js).
async function alcanceDe(req) {
  return Permisos.alcance(req, await DB.getAsync(), c => store.colecciones[c].list());
}

const router = express.Router();

// Documentos pueden llevar el archivo en base64 (fileData): límite mayor solo aquí.
const jsonDocumentos = express.json({ limit: process.env.DOC_BODY_LIMIT || '12mb' });
const jsonNormal = express.json();

const LECTORES_NOTAS = [...STAFF_ROLES, 'Profesor'];
const MODERADORES = ['Admin', 'Super Asesor'];
const MAX_NOTIFS_POR_PETICION = 200;

const esObjeto = v => v && typeof v === 'object' && !Array.isArray(v);
const yo = req => req.auth.sub;

function manejar(fn) {
  return async (req, res) => {
    try {
      await store.asegurarEsquema();
      await fn(req, res);
    } catch (err) {
      if (err instanceof store.ConflictoVersion) {
        return res.status(409).json({ error: err.message, actual: err.actual });
      }
      console.error(`Error en ${req.method} ${req.originalUrl}:`, err.message);
      res.status(500).json({ error: 'Error interno del servidor' });
    }
  };
}

function exigirVersion(req, res) {
  const v = req.body && req.body.version;
  if (v === undefined || v === null || !Number.isInteger(Number(v))) {
    res.status(428).json({ error: 'Falta "version": vuelve a cargar el registro antes de editarlo' });
    return null;
  }
  return Number(v);
}

function cambiosDe(body, prohibidos = []) {
  const c = { ...body };
  ['id', 'version', 'creado_por', 'actualizado_por', 'creado_en', 'actualizado_en', ...prohibidos].forEach(k => delete c[k]);
  return c;
}

// ── NOTAS ────────────────────────────────────────────────────────
const puedeLeerTodasNotas = req => hasRole(req, ...LECTORES_NOTAS);
const puedeVerNota = (req, n) => puedeLeerTodasNotas(req) || n.creado_por === yo(req);
const puedeEditarNota = (req, n) => n.creado_por === yo(req) || hasRole(req, ...MODERADORES);

router.get('/notas', requireAuth, manejar(async (req, res) => {
  const filtro = {};
  if (typeof req.query.id_candidato === 'string') filtro.id_candidato = req.query.id_candidato;
  if (!puedeLeerTodasNotas(req)) filtro.creado_por = yo(req);
  res.json(await store.notas.list(filtro));
}));

router.get('/notas/:id', requireAuth, manejar(async (req, res) => {
  const n = await store.notas.get(req.params.id);
  if (!n || !puedeVerNota(req, n)) return res.status(404).json({ error: 'Nota no encontrada' });
  res.json(n);
}));

router.post('/notas', requireAuth, jsonNormal, manejar(async (req, res) => {
  const body = req.body;
  if (!esObjeto(body) || typeof body.id_candidato !== 'string' || !body.id_candidato) {
    return res.status(400).json({ error: 'id_candidato es obligatorio' });
  }
  if (body.contenido !== undefined && typeof body.contenido !== 'string') {
    return res.status(400).json({ error: 'contenido debe ser texto' });
  }
  // Fuera del equipo (y profesores) solo se anota en la ficha propia.
  if (!puedeLeerTodasNotas(req) && !(await alcanceDe(req)).propios.has(body.id_candidato)) {
    return res.status(403).json({ error: 'No tienes permisos para anotar en este candidato' });
  }
  const ahora = new Date();
  const datos = {
    fecha: ahora.toISOString().split('T')[0],
    ...cambiosDe(body),
    id: body.id
  };
  const { creado, registro } = await store.notas.insert(datos, yo(req));
  if (!creado && !puedeVerNota(req, registro)) return res.status(409).json({ error: 'Ese id ya está en uso' });
  res.status(creado ? 201 : 200).json(registro);
}));

router.put('/notas/:id', requireAuth, jsonNormal, manejar(async (req, res) => {
  const n = await store.notas.get(req.params.id);
  if (!n || !puedeVerNota(req, n)) return res.status(404).json({ error: 'Nota no encontrada' });
  if (!puedeEditarNota(req, n)) return res.status(403).json({ error: 'Solo el autor o un Super Asesor puede editar esta nota' });
  const version = exigirVersion(req, res);
  if (version === null) return;
  res.json(await store.notas.update(n.id, cambiosDe(req.body), { version, usuario: yo(req) }));
}));

router.delete('/notas/:id', requireAuth, manejar(async (req, res) => {
  const n = await store.notas.get(req.params.id);
  if (!n || !puedeVerNota(req, n)) return res.status(404).json({ error: 'Nota no encontrada' });
  if (!puedeEditarNota(req, n)) return res.status(403).json({ error: 'Solo el autor o un Super Asesor puede borrar esta nota' });
  await store.notas.remove(n.id);
  res.json({ success: true });
}));

// ── NOTIFICACIONES ───────────────────────────────────────────────
router.get('/notificaciones', requireAuth, manejar(async (req, res) => {
  res.json(await store.notificaciones.list({ id_usuario_dest: yo(req) }));
}));

// Cualquier usuario con sesión puede avisar a otro (p. ej. candidato → asesor). Acepta un objeto o una lista.
router.post('/notificaciones', requireAuth, jsonNormal, manejar(async (req, res) => {
  const lista = Array.isArray(req.body) ? req.body : [req.body];
  if (!lista.length || lista.length > MAX_NOTIFS_POR_PETICION) {
    return res.status(400).json({ error: `Entre 1 y ${MAX_NOTIFS_POR_PETICION} notificaciones por petición` });
  }
  for (const n of lista) {
    if (!esObjeto(n) || typeof n.id_usuario_dest !== 'string' || !n.id_usuario_dest) {
      return res.status(400).json({ error: 'Cada notificación necesita id_usuario_dest' });
    }
  }
  const creadas = [];
  for (const n of lista) {
    const { creado, registro } = await store.notificaciones.insert({
      fecha: new Date().toISOString(),
      ...cambiosDe(n),
      id: n.id,
      leida: false // siempre nace sin leer, la marque quien la marque
    }, yo(req));
    // Un id repetido solo se devuelve a quien la envió o la recibe.
    if (!creado && registro.creado_por !== yo(req) && registro.id_usuario_dest !== yo(req)) {
      return res.status(409).json({ error: 'Ese id ya está en uso' });
    }
    creadas.push(registro);
  }
  res.status(201).json(Array.isArray(req.body) ? creadas : creadas[0]);
}));

router.post('/notificaciones/leer-todas', requireAuth, manejar(async (req, res) => {
  const pendientes = await store.notificaciones.list({ id_usuario_dest: yo(req), leida: false });
  for (const n of pendientes) await store.notificaciones.update(n.id, { leida: true }, { usuario: yo(req) });
  res.json({ success: true, marcadas: pendientes.length });
}));

// Solo el destinatario puede marcarla como leída / no leída.
router.patch('/notificaciones/:id', requireAuth, jsonNormal, manejar(async (req, res) => {
  const n = await store.notificaciones.get(req.params.id);
  if (!n || n.id_usuario_dest !== yo(req)) return res.status(404).json({ error: 'Notificación no encontrada' });
  if (!esObjeto(req.body) || typeof req.body.leida !== 'boolean') {
    return res.status(400).json({ error: 'Solo se puede cambiar "leida" (true/false)' });
  }
  res.json(await store.notificaciones.update(n.id, { leida: req.body.leida }, { usuario: yo(req) }));
}));

router.delete('/notificaciones/:id', requireAuth, manejar(async (req, res) => {
  const n = await store.notificaciones.get(req.params.id);
  const esAdmin = hasRole(req, 'Admin');
  if (!n || (n.id_usuario_dest !== yo(req) && !esAdmin)) return res.status(404).json({ error: 'Notificación no encontrada' });
  await store.notificaciones.remove(n.id);
  res.json({ success: true });
}));

// ── COLECCIONES GENÉRICAS ────────────────────────────────────────
function repoDe(req, res) {
  const repo = store.colecciones[req.params.col];
  if (!repo) res.status(404).json({ error: 'Colección no encontrada' });
  return repo;
}
const elegirJson = (req, res, next) => (req.params.col === 'documentos' ? jsonDocumentos : jsonNormal)(req, res, next);

router.get('/colecciones/:col', requireAuth, manejar(async (req, res) => {
  const repo = repoDe(req, res);
  if (!repo) return;
  const lista = await repo.list();
  if (Permisos.esStaff(req)) return res.json(lista);
  const a = await alcanceDe(req);
  res.json(lista.filter(r => Permisos.veRegistro(a, req.params.col, r)).map(r => Permisos.vistaRegistro(a, req.params.col, r)));
}));

// Crea el registro si no existe; si existe exige `version` (409 si otra persona lo cambió).
router.put('/colecciones/:col/:id', requireAuth, elegirJson, manejar(async (req, res) => {
  const repo = repoDe(req, res);
  if (!repo) return;
  if (!store.idValido(req.params.id)) return res.status(400).json({ error: 'id no válido' });
  if (!esObjeto(req.body)) return res.status(400).json({ error: 'Cuerpo no válido' });
  const actual = await repo.get(req.params.id);
  if (!Permisos.esStaff(req)) {
    const a = await alcanceDe(req);
    if (actual && !Permisos.veRegistro(a, req.params.col, actual)) return res.status(404).json({ error: 'Registro no encontrado' });
    if (!Permisos.puedeEscribirRegistro(a, req.params.col, actual, cambiosDe(req.body))) {
      return res.status(403).json({ error: 'No tienes permisos para guardar este registro' });
    }
  }
  let cambios = cambiosDe(req.body);
  const esComision = req.params.col === 'comisiones';
  if (esComision) {
    // Las comisiones solo las gestionan Admin y Super Asesor; los importes se recalculan aquí.
    if (!hasRole(req, ...MODERADORES)) return res.status(403).json({ error: 'Solo Admin o Super Asesor gestionan comisiones' });
    const error = Aliados.validarComision({ ...(actual || {}), ...cambios });
    if (error) return res.status(400).json({ error });
    cambios = Aliados.normalizarComision({ ...(actual || {}), ...cambios });
    ['id', 'version', 'creado_por', 'actualizado_por', 'creado_en', 'actualizado_en'].forEach(k => delete cambios[k]);
  }
  if (!actual) {
    const { registro } = await repo.insert({ ...cambios, id: req.params.id }, yo(req));
    if (esComision) Aliados.alCambiarComision(null, registro).catch(() => {});
    return res.status(201).json(registro);
  }
  const version = exigirVersion(req, res);
  if (version === null) return;
  const guardado = await repo.update(actual.id, cambios, { version, usuario: yo(req) });
  if (esComision) Aliados.alCambiarComision(actual, guardado).catch(() => {});
  res.json(guardado);
}));

router.delete('/colecciones/:col/:id', requireAuth, manejar(async (req, res) => {
  const repo = repoDe(req, res);
  if (!repo) return;
  const actual = await repo.get(req.params.id);
  if (!actual) return res.status(404).json({ error: 'Registro no encontrado' });
  if (!Permisos.esStaff(req) && !Permisos.veRegistro(await alcanceDe(req), req.params.col, actual)) {
    return res.status(404).json({ error: 'Registro no encontrado' });
  }
  if (req.params.col === 'comisiones' && !hasRole(req, ...MODERADORES)) {
    return res.status(403).json({ error: 'Solo Admin o Super Asesor gestionan comisiones' });
  }
  if (actual.creado_por !== yo(req) && !hasRole(req, ...STAFF_ROLES)) {
    return res.status(403).json({ error: 'No tienes permisos para borrar este registro' });
  }
  await repo.remove(actual.id);
  res.json({ success: true });
}));

/** Estado por registro para GET /api/db, filtrado según quién pregunta. */
async function estadoPorRegistro(req, alcance = null) {
  await store.asegurarEsquema();
  const a = Permisos.esStaff(req) ? null : (alcance || await alcanceDe(req));
  // Todas las consultas a la vez: cada una es un viaje de ida y vuelta a la base de datos.
  const [notas, notificaciones, ...listas] = await Promise.all([
    store.notas.list(puedeLeerTodasNotas(req) ? {} : { creado_por: yo(req) }),
    store.notificaciones.list({ id_usuario_dest: yo(req) }),
    ...store.COLECCIONES.map(c => store.colecciones[c].list())
  ]);
  const out = { notas, notificaciones };
  store.COLECCIONES.forEach((c, i) => {
    out[c] = a ? listas[i].filter(r => Permisos.veRegistro(a, c, r)).map(r => Permisos.vistaRegistro(a, c, r)) : listas[i];
  });
  return out;
}

module.exports = { router, estadoPorRegistro };
