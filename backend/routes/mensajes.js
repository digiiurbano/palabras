/**
 * JN PALABRAS - MENSAJES DE LA WEB
 *   POST /api/contacto    público: formulario de contacto
 *   POST /api/alianzas    público: solicitud de agencia aliada
 *   GET/PATCH/DELETE /api/mensajes   bandeja del equipo
 */
const express = require('express');
const { STAFF_ROLES, requireRole } = require('../auth');
const store = require('../store');
const Email = require('../email');
const { avisarEquipo } = require('../avisos');

const MOTIVOS = { candidato: 'Candidato', hospital: 'Empresa / Hospital', otro: 'Otra consulta' };
const repo = store.privadas.mensajes_web;

function manejar(fn) {
  return async (req, res) => {
    try {
      await store.asegurarEsquema();
      await fn(req, res);
    } catch (err) {
      console.error(`Error en ${req.method} ${req.path}:`, err.message);
      res.status(500).json({ error: 'Error interno del servidor' });
    }
  };
}

/** Lee campos de texto. `campos` = { nombre: [máximo, etiqueta si es obligatorio] }. Devuelve { datos } o { error }. */
function leer(body, campos) {
  const datos = {};
  for (const [k, [max, etiqueta]] of Object.entries(campos)) {
    const v = body && typeof body[k] === 'string' ? body[k].replace(/\u0000/g, '').trim() : '';
    if (!v && etiqueta) return { error: `Falta ${etiqueta}` };
    if (v.length > max) return { error: `El campo "${k}" es demasiado largo (máximo ${max} caracteres)` };
    datos[k] = v;
  }
  if (!Email.correoValido(datos.correo)) return { error: 'El correo no es válido' };
  return { datos };
}

async function guardarYAvisar(res, datos, titulo) {
  const { registro } = await repo.insert({ ...datos, estado: 'Nuevo', fecha: new Date().toISOString() }, null);
  avisarEquipo({
    roles: STAFF_ROLES, tipo: 'Mensaje_Web', titulo,
    mensaje: `${datos.nombre} (${datos.correo}). Léelo en "Mensajes de la web".`,
    correo: para => Email.correoAvisoMensaje(para, titulo, registro)
  });
  res.status(201).json({ ok: true });
}

module.exports = function crearRouter({ limite }) {
  const router = express.Router();
  const soloEquipo = requireRole(...STAFF_ROLES);

  router.post('/contacto', limite, manejar(async (req, res) => {
    const { datos, error } = leer(req.body, { nombre: [200, 'tu nombre'], correo: [254, 'tu correo'], mensaje: [5000, 'el mensaje'] });
    if (error) return res.status(400).json({ error });
    const motivo = Object.hasOwn(MOTIVOS, String(req.body.motivo)) ? req.body.motivo : 'otro';
    await guardarYAvisar(res, { ...datos, tipo: 'Contacto', motivo: MOTIVOS[motivo] }, '📧 Nuevo mensaje de contacto');
  }));

  router.post('/alianzas', limite, manejar(async (req, res) => {
    const { datos, error } = leer(req.body, {
      agencia: [200, 'el nombre de la agencia'], nombre: [200, 'el nombre de contacto'], correo: [254, 'el correo'],
      pais: [100], capacidad: [100], mensaje: [5000]
    });
    if (error) return res.status(400).json({ error });
    await guardarYAvisar(res, { ...datos, tipo: 'Alianza' }, '🤝 Nueva solicitud de alianza');
  }));

  router.get('/mensajes', soloEquipo, manejar(async (req, res) => {
    res.json((await repo.list()).reverse()); // más recientes primero
  }));

  router.patch('/mensajes/:id', soloEquipo, manejar(async (req, res) => {
    const estado = req.body && req.body.estado;
    if (!['Nuevo', 'Atendido'].includes(estado)) return res.status(400).json({ error: 'Estado no válido' });
    const m = await repo.update(req.params.id, { estado }, { usuario: req.auth.sub });
    if (!m) return res.status(404).json({ error: 'Mensaje no encontrado' });
    res.json(m);
  }));

  router.delete('/mensajes/:id', soloEquipo, manejar(async (req, res) => {
    if (!(await repo.remove(req.params.id))) return res.status(404).json({ error: 'Mensaje no encontrado' });
    res.json({ success: true });
  }));

  return router;
};
