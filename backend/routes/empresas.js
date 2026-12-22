/**
 * JN PALABRAS - ENDPOINTS DE EMPRESAS / CLÍNICAS
 *   POST /api/empresas/solicitudes        público: formulario de hospitales de la web
 *   GET/POST/PUT/DELETE /api/empresas     cartera B2B del equipo
 *   POST /api/empresas/lote               importación desde Excel
 *   POST /api/empresas/:id/interacciones  llamadas y reuniones (CRM)
 */
const express = require('express');
const { STAFF_ROLES, requireAuth, requireRole } = require('../auth');
const store = require('../store');
const DB = require('../database.js');
const Permisos = require('../permisos');
const Empresas = require('../empresas');
const Email = require('../email');

const MAX_LOTE = 100;
const router = express.Router();
const jsonNormal = express.json();
const jsonLote = express.json({ limit: '3mb' });
const soloEquipo = requireRole(...STAFF_ROLES);

function manejar(fn) {
  return async (req, res) => {
    try {
      await fn(req, res);
    } catch (err) {
      if (err instanceof Empresas.DatosNoValidos) return res.status(400).json({ error: err.message });
      if (err instanceof store.ConflictoVersion) return res.status(409).json({ error: err.message, actual: err.actual });
      console.error(`Error en ${req.method} ${req.path}:`, err.message);
      res.status(500).json({ error: 'Error interno del servidor' });
    }
  };
}
const noEncontrada = res => res.status(404).json({ error: 'Empresa no encontrada' });

async function alcanceDe(req) {
  await store.asegurarEsquema();
  return Permisos.alcance(req, await DB.getAsync(), c => store.colecciones[c].list());
}

/** Aviso en la plataforma y por correo. En segundo plano: la solicitud ya está guardada. */
async function avisarEquipo(emp) {
  const equipo = ((await DB.getAllUsuariosAsync()) || []).filter(u => {
    let roles = u.roles;
    if (typeof roles === 'string') { try { roles = JSON.parse(roles); } catch (e) { roles = [roles]; } }
    return u.activo !== false && (roles || []).some(r => r === 'Asesor' || r === 'Super Asesor');
  });
  await store.asegurarEsquema();
  for (const u of equipo) {
    await store.notificaciones.insert({
      id_usuario_dest: u.id, tipo: 'Nuevo_Lead_B2B', titulo: '🏥 Nueva solicitud de hospital',
      mensaje: `${emp.nombre_clinica} (${emp.ciudad}) solicita ${emp.plazas_solicitadas || 'por definir'} plazas. Contacto: ${emp.contacto_nombre}.`,
      leida: false, fecha: new Date().toISOString()
    }, null);
  }
  await Email.correoAvisoHospital(equipo.map(u => u.correo), emp);
}

module.exports = function crearRouter({ limiteSolicitudes }) {
  router.post('/empresas/solicitudes', jsonNormal, limiteSolicitudes, manejar(async (req, res) => {
    const correo = req.body && req.body.correo_contacto;
    if (typeof correo === 'string' && correo.trim() && !Email.correoValido(correo.trim())) {
      return res.status(400).json({ error: 'El correo no es válido' });
    }
    const emp = await Empresas.crearSolicitud(req.body);
    avisarEquipo(emp).catch(e => console.warn('Aviso de solicitud de hospital:', e.message));
    res.status(201).json({ ok: true, referencia: String(emp.id).slice(-6).toUpperCase() });
  }));

  router.get('/empresas', requireAuth, manejar(async (req, res) => {
    const empresas = await Empresas.listar();
    if (Permisos.esStaff(req)) return res.json(empresas);
    const a = await alcanceDe(req);
    res.json(empresas.filter(e => Permisos.veEmpresa(a, e)).map(e => Permisos.vistaEmpresa(a, e)));
  }));

  router.get('/empresas/:id', requireAuth, manejar(async (req, res) => {
    const emp = await Empresas.obtener(req.params.id);
    if (emp && Permisos.esStaff(req)) return res.json(emp);
    const a = emp ? await alcanceDe(req) : null;
    if (!a || !Permisos.veEmpresa(a, emp)) return noEncontrada(res);
    res.json(Permisos.vistaEmpresa(a, emp));
  }));

  router.post('/empresas', soloEquipo, jsonNormal, manejar(async (req, res) => {
    res.status(201).json(await Empresas.crear(req.body));
  }));

  router.post('/empresas/lote', soloEquipo, jsonLote, manejar(async (req, res) => {
    const filas = req.body && req.body.empresas;
    if (!Array.isArray(filas) || !filas.length || filas.length > MAX_LOTE) {
      return res.status(400).json({ error: `Entre 1 y ${MAX_LOTE} empresas por petición` });
    }
    res.status(201).json(await Empresas.importar(filas));
  }));

  router.post('/empresas/:id/interacciones', soloEquipo, jsonNormal, manejar(async (req, res) => {
    const u = await DB.findUsuarioById(req.auth.sub);
    const emp = await Empresas.anotar(req.params.id, req.body, u && u.nombre);
    if (!emp) return noEncontrada(res);
    res.status(201).json(emp);
  }));

  router.put('/empresas/:id', requireAuth, jsonNormal, manejar(async (req, res) => {
    const version = req.body && req.body.version;
    if (Permisos.esStaff(req)) {
      const emp = await Empresas.actualizar(req.params.id, req.body, { version });
      return emp ? res.json(emp) : noEncontrada(res);
    }
    const a = await alcanceDe(req);
    if (!a.empresasPropias.has(req.params.id)) return res.status(403).json({ error: 'No tienes permisos para editar esta empresa' });
    const emp = await Empresas.actualizar(req.params.id, req.body, { soloEmpresa: true });
    return emp ? res.json(Permisos.vistaEmpresa(a, emp)) : noEncontrada(res);
  }));

  router.delete('/empresas/:id', soloEquipo, manejar(async (req, res) => {
    const r = await Empresas.borrar(req.params.id);
    if (!r) return noEncontrada(res);
    if (r.vacantes) return res.status(409).json({ error: `No se puede eliminar: tiene ${r.vacantes} vacante(s) asociada(s)` });
    res.json({ success: true });
  }));

  return router;
};
