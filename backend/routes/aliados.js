/**
 * JN PALABRAS - ENDPOINTS DE ALIADOS (rol "Socio")
 *   GET  /api/aliados/yo                 perfil, código y enlace del aliado
 *   GET  /api/aliados/yo/cobro           sus datos de cobro (solo él y el Admin)
 *   PUT  /api/aliados/yo/cobro
 *   POST /api/aliados/referidos          registrar un candidato
 *   POST /api/aliados/referidos/lote     carga masiva (Excel ya leído en el navegador)
 *   GET  /api/aliados                    lista de aliados (Admin y Super Asesor)
 *   GET  /api/aliados/:id/cobro          datos de cobro de un aliado (solo Admin)
 *   GET  /api/aliados/recursos           caja de herramientas (lista, sin archivos)
 *   GET  /api/aliados/recursos/:id       un recurso con su archivo
 *   POST /api/aliados/recursos           subir recurso (solo Admin)
 *   DELETE /api/aliados/recursos/:id     borrar recurso (solo Admin)
 */
const express = require('express');
const { requireRole, hasRole } = require('../auth');
const store = require('../store');
const Aliados = require('../aliados');

const router = express.Router();
const jsonNormal = express.json({ limit: '1mb' });
const jsonRecursos = express.json({ limit: process.env.RECURSO_BODY_LIMIT || '25mb' });

const GESTORES = ['Admin', 'Super Asesor'];
const LECTORES_RECURSOS = ['Socio', 'Admin', 'Super Asesor'];
const MAX_RECURSO_BYTES = 18 * 1024 * 1024; // ~18 MB de archivo (base64 ≈ 24 MB)

function manejar(fn) {
  return async (req, res) => {
    try {
      await store.asegurarEsquema();
      await fn(req, res);
    } catch (err) {
      console.error(`Error en ${req.method} ${req.originalUrl}:`, err.message);
      res.status(500).json({ error: 'Error interno del servidor' });
    }
  };
}

function perfilPublico(u) {
  // Los datos de la agencia vienen en socio_data (PostgreSQL) o en el propio usuario (almacén local).
  const s = { ...u, ...(u.socio_data || {}) };
  return {
    id: u.id,
    nombre: u.nombre,
    correo: u.correo,
    nombre_agencia: s.nombre_agencia || u.nombre,
    pais_operacion: s.pais_operacion || null,
    telefono: s.telefono || null,
    porcentaje_comision: s.porcentaje_comision != null ? Number(s.porcentaje_comision) : null,
    activo: u.activo !== false,
    fecha_alta: u.fecha_creacion || null,
    codigo: Aliados.codigoDe(u.id),
    enlace: Aliados.enlaceDe(u.id)
  };
}

// ── EL PROPIO ALIADO ─────────────────────────────────────────────
router.get('/aliados/yo', requireRole('Socio'), manejar(async (req, res) => {
  const u = await Aliados.aliadoPorId(req.auth.sub);
  if (!u) return res.status(404).json({ error: 'Cuenta de aliado no encontrada' });
  res.json(perfilPublico(u));
}));

router.get('/aliados/yo/cobro', requireRole('Socio'), manejar(async (req, res) => {
  res.json((await store.privadas.aliados_cobro.get(req.auth.sub)) || {});
}));

router.put('/aliados/yo/cobro', requireRole('Socio'), jsonNormal, manejar(async (req, res) => {
  const datos = Aliados.limpiarCobro(req.body);
  const repo = store.privadas.aliados_cobro;
  const actual = await repo.get(req.auth.sub);
  if (!actual) {
    const { registro } = await repo.insert({ ...datos, id: req.auth.sub, id_usuario: req.auth.sub }, req.auth.sub);
    return res.status(201).json(registro);
  }
  res.json(await repo.update(actual.id, datos, { usuario: req.auth.sub }));
}));

router.post('/aliados/referidos', requireRole('Socio'), jsonNormal, manejar(async (req, res) => {
  const r = await Aliados.registrarReferido(req.auth.sub, req.body || {});
  if (r.error) return res.status(400).json({ error: r.error });
  if (r.duplicado) {
    return res.status(409).json({ error: 'Esta persona ya estaba registrada en JN Palabras: queda asignada a quien la trajo primero.', motivo: 'ya_registrado' });
  }
  res.status(201).json(r.creado);
}));

router.post('/aliados/referidos/lote', requireRole('Socio'), jsonNormal, manejar(async (req, res) => {
  const r = await Aliados.registrarLote(req.auth.sub, req.body && req.body.filas);
  if (r.error) return res.status(400).json({ error: r.error });
  res.json(r);
}));

// ── EQUIPO ───────────────────────────────────────────────────────
router.get('/aliados', requireRole(...GESTORES), manejar(async (req, res) => {
  res.json((await Aliados.listarAliados()).map(perfilPublico));
}));

router.get('/aliados/:id/cobro', requireRole('Admin'), manejar(async (req, res) => {
  res.json((await store.privadas.aliados_cobro.get(req.params.id)) || {});
}));

// ── CAJA DE HERRAMIENTAS ─────────────────────────────────────────
const sinArchivo = ({ archivo, ...r }) => r;

router.get('/aliados/recursos', requireRole(...LECTORES_RECURSOS), manejar(async (req, res) => {
  const lista = await store.privadas.recursos_aliados.list();
  res.json(lista.map(sinArchivo).sort((a, b) => String(b.creado_en || '').localeCompare(String(a.creado_en || ''))));
}));

router.get('/aliados/recursos/:id', requireRole(...LECTORES_RECURSOS), manejar(async (req, res) => {
  const r = await store.privadas.recursos_aliados.get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Recurso no encontrado' });
  res.json(r);
}));

router.post('/aliados/recursos', requireRole('Admin'), jsonRecursos, manejar(async (req, res) => {
  const b = req.body || {};
  const titulo = typeof b.titulo === 'string' ? b.titulo.trim().slice(0, 150) : '';
  const nombreArchivo = typeof b.nombre_archivo === 'string' ? b.nombre_archivo.trim().slice(0, 200) : '';
  const archivo = typeof b.archivo === 'string' ? b.archivo : '';
  if (!titulo || !nombreArchivo || !archivo.startsWith('data:')) {
    return res.status(400).json({ error: 'Faltan el título o el archivo' });
  }
  const bytes = Math.floor((archivo.length - archivo.indexOf(',') - 1) * 3 / 4);
  if (bytes > MAX_RECURSO_BYTES) return res.status(413).json({ error: 'El archivo supera los 18 MB' });
  const { registro } = await store.privadas.recursos_aliados.insert({
    titulo,
    descripcion: typeof b.descripcion === 'string' ? b.descripcion.trim().slice(0, 500) : '',
    categoria: typeof b.categoria === 'string' ? b.categoria.trim().slice(0, 60) : 'General',
    nombre_archivo: nombreArchivo,
    tipo: (nombreArchivo.split('.').pop() || '').toUpperCase().slice(0, 6),
    tamano: bytes,
    archivo
  }, req.auth.sub);
  res.status(201).json(sinArchivo(registro));
}));

router.delete('/aliados/recursos/:id', requireRole('Admin'), manejar(async (req, res) => {
  const r = await store.privadas.recursos_aliados.get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Recurso no encontrado' });
  await store.privadas.recursos_aliados.remove(r.id);
  res.json({ success: true });
}));

module.exports = { router, perfilPublico, GESTORES, hasRole };
