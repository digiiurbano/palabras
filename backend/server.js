require('dotenv').config();
const express = require('express');
const crypto = require('crypto');
const cors = require('cors');
const DB = require('./database.js');
const { isPostgresConfigured, query } = require('./db/pool');
const { STAFF_ROLES, createToken, createPasswordToken, verifyPasswordToken, huellaContrasena, readAuth, requireAuth, requireRole, hasRole } = require('./auth');
const Email = require('./email');
const store = require('./store');
const Permisos = require('./permisos');
const { router: registrosRouter, estadoPorRegistro } = require('./routes/registros');
const { router: aliadosRouter } = require('./routes/aliados');
const Aliados = require('./aliados');

const app = express();
// Render pone un proxy delante: así req.ip es la IP real del visitante.
app.set('trust proxy', 1);

// Límite sencillo de peticiones en memoria (evita usar la web para enviar correos masivos).
function limitador({ max, ventanaMs, clave = req => req.ip }) {
  const hits = new Map();
  return (req, res, next) => {
    const k = clave(req);
    const ahora = Date.now();
    const lista = (hits.get(k) || []).filter(t => ahora - t < ventanaMs);
    if (lista.length >= max) {
      return res.status(429).json({ error: 'Demasiados intentos. Prueba de nuevo más tarde.' });
    }
    lista.push(ahora);
    hits.set(k, lista);
    if (hits.size > 5000) hits.clear();
    next();
  };
}
const limiteCorreos = limitador({ max: 5, ventanaMs: 15 * 60 * 1000 });
const limiteRestablecer = limitador({ max: 10, ventanaMs: 15 * 60 * 1000 });
const limiteSolicitudes = limitador({ max: 5, ventanaMs: 60 * 60 * 1000 });

// CORS: solo dominios conocidos. FRONTEND_URL admite varios separados por comas.
const allowedOrigins = [
  'https://jnpalabras.com',
  'https://www.jnpalabras.com',
  ...(process.env.FRONTEND_URL || '').split(',').map(o => o.trim().replace(/\/$/, '')).filter(Boolean)
];
const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
// Mientras FRONTEND_URL no esté configurada se aceptan dominios *.vercel.app para no cortar el servicio.
const VERCEL_ORIGIN = /^https:\/\/[a-z0-9-]+\.vercel\.app$/;
if (!process.env.FRONTEND_URL) {
  console.warn('⚠️ FRONTEND_URL no está configurada: se aceptan todos los dominios *.vercel.app. Configúrala en Render.');
}

const corsOptions = {
  origin(origin, callback) {
    // Peticiones sin Origin (curl, health checks de Render) no son de navegador.
    if (!origin) return callback(null, true);
    const ok = allowedOrigins.includes(origin) ||
      LOCAL_ORIGIN.test(origin) ||
      (!process.env.FRONTEND_URL && VERCEL_ORIGIN.test(origin));
    callback(null, ok);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept']
};
app.use(cors(corsOptions));
// Límite por defecto (100 KB). Los documentos (archivo en base64) usan su propio límite en routes/registros.js.
const jsonPorDefecto = express.json();
app.use((req, res, next) => ((req.path.startsWith('/api/colecciones/documentos/') || req.path.startsWith('/api/aliados/recursos')) ? next() : jsonPorDefecto(req, res, next)));

// Nunca devolver contraseñas ni hashes al cliente.
function sanitizeUser(u) {
  if (!u || typeof u !== 'object') return u;
  const { contrasena, contrasena_hash, ...rest } = u;
  return rest;
}
function sanitizeState(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.usuarios)) return data;
  return { ...data, usuarios: data.usuarios.map(sanitizeUser) };
}

// Lo único que la web pública (sin sesión) necesita del estado completo.
function publicState(data) {
  const d = data || {};
  return {
    _public: true,
    vacantes: d.vacantes || [],
    kanban_columns: d.kanban_columns || [],
    doc_categorias: d.doc_categorias || []
  };
}

app.use(readAuth);

// Alcance de datos de quien hace la petición (ver permisos.js).
async function alcanceDe(req, estado) {
  const base = estado || await DB.getAsync();
  await store.asegurarEsquema();
  return Permisos.alcance(req, base, c => store.colecciones[c].list());
}

// Notas, notificaciones y demás colecciones: un endpoint por entidad, guardado por registro.
app.use('/api', registrosRouter);
app.use('/api', aliadosRouter);

// Endpoint de estado del sistema y BD con Heartbeat a PostgreSQL
app.get('/api/health', async (req, res) => {
  const pgActive = isPostgresConfigured();
  let dbStatus = 'ok';
  if (pgActive) {
    try {
      await query('SELECT 1;');
    } catch (e) {
      dbStatus = 'error: ' + e.message;
    }
  }
  res.json({
    status: 'online',
    timestamp: new Date().toISOString(),
    database: {
      type: pgActive ? 'PostgreSQL' : 'In-Memory (Mock / Local Fallback)',
      active: pgActive ? (dbStatus === 'ok') : true,
      dbStatus
    }
  });
});

// Auth
app.post('/api/auth/login', async (req, res) => {
  try {
    const { correo, contrasena } = req.body;
    const usuario = await DB.findUsuario(correo, contrasena);
    if (usuario) {
      if (usuario.activo === false) return res.status(403).json({ error: 'Usuario desactivado' });
      res.json({ ...sanitizeUser(usuario), token: createToken(usuario) });
    } else {
      res.status(401).json({ error: 'Credenciales inválidas' });
    }
  } catch (err) {
    console.error('Error en /api/auth/login:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

// ── CORREOS DE CUENTA ──────────────────────────────────────────────
const PWD_RESET_TTL = 60 * 60 * 1000;          // 1 hora
const PWD_BIENVENIDA_TTL = 7 * 24 * 60 * 60 * 1000; // 7 días

function enlaceContrasena(token) {
  return `${Email.appUrl()}/#restablecer=${encodeURIComponent(token)}`;
}

// ¿Olvidaste tu contraseña? Responde siempre igual para no revelar qué correos existen.
app.post('/api/auth/olvide', limiteCorreos, async (req, res) => {
  const correo = (req.body && typeof req.body.correo === 'string') ? req.body.correo.trim().toLowerCase() : '';
  try {
    if (Email.correoValido(correo)) {
      const u = await DB.getCredencialesPorCorreo(correo);
      if (u && u.activo !== false) {
        const token = createPasswordToken(u.id, u.contrasena_hash, PWD_RESET_TTL);
        await Email.correoRecuperarContrasena({ correo: u.correo, nombre: u.nombre, enlace: enlaceContrasena(token) });
      }
    }
  } catch (err) {
    console.error('Error en /api/auth/olvide:', err.message);
  }
  res.json({ ok: true });
});

// Crear o restablecer la contraseña con el enlace recibido por correo.
app.post('/api/auth/restablecer', limiteRestablecer, async (req, res) => {
  try {
    const { token, contrasena } = req.body || {};
    if (typeof contrasena !== 'string' || contrasena.length < 8 || contrasena.length > 200) {
      return res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres.' });
    }
    const p = verifyPasswordToken(token);
    const u = p ? await DB.getCredencialesPorId(p.sub) : null;
    if (!p || !u || u.activo === false || huellaContrasena(u.contrasena_hash) !== p.pwd) {
      return res.status(400).json({ error: 'El enlace no es válido o ha caducado. Solicita uno nuevo.' });
    }
    await DB.updateUsuarioAsync(u.id, { contrasena });
    res.json({ ok: true, correo: u.correo });
  } catch (err) {
    console.error('Error en /api/auth/restablecer:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

// Correo de acceso al aprobar a un candidato (lo lanza un asesor desde la plataforma).
app.post('/api/auth/enviar-acceso', requireRole(...STAFF_ROLES), async (req, res) => {
  try {
    const { correo, nombre, asesor, nuevo } = req.body || {};
    if (!Email.correoValido(correo)) return res.json({ enviado: false, motivo: 'sin_destinatario' });
    const u = await DB.getCredencialesPorCorreo(correo);
    if (!u) return res.status(404).json({ enviado: false, motivo: 'usuario_no_encontrado' });
    const enlace = nuevo ? enlaceContrasena(createPasswordToken(u.id, u.contrasena_hash, PWD_BIENVENIDA_TTL)) : null;
    const r = await Email.correoAccesoCandidato({ correo: u.correo, nombre: nombre || u.nombre, asesor, enlaceContrasena: enlace });
    res.json(r);
  } catch (err) {
    console.error('Error en /api/auth/enviar-acceso:', err.message);
    res.status(500).json({ enviado: false, motivo: 'error_interno' });
  }
});

app.get('/api/users', requireAuth, async (req, res) => {
  try {
    const usuarios = ((await DB.getAllUsuariosAsync()) || []).map(sanitizeUser);
    if (Permisos.esStaff(req)) return res.json(usuarios);
    res.json(Permisos.usuariosVisibles({ staff: false, me: req.auth.sub }, usuarios));
  } catch (err) {
    console.error('Error en GET /api/users:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

app.get('/api/users/:id', requireAuth, async (req, res) => {
  try {
    const usuario = await DB.findUsuarioById(req.params.id);
    const visibles = usuario ? Permisos.usuariosVisibles({ staff: Permisos.esStaff(req), me: req.auth.sub }, [sanitizeUser(usuario)]) : [];
    if (visibles.length) res.json(visibles[0]);
    else res.status(404).json({ error: 'No encontrado' });
  } catch (err) {
    console.error('Error en GET /api/users/:id:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

app.post('/api/users', requireRole(...STAFF_ROLES), async (req, res) => {
  try {
    // Asesores y Super Asesores solo pueden crear cuentas de Candidato; el resto, solo Admin.
    const rolesPedidos = Array.isArray(req.body.roles) ? req.body.roles : ['Candidato'];
    if (!hasRole(req, 'Admin') && rolesPedidos.some(r => r !== 'Candidato')) {
      return res.status(403).json({ error: 'Solo un Admin puede crear usuarios con ese rol' });
    }
    const datos = { ...req.body };
    const esAliadoNuevo = rolesPedidos.includes('Socio');
    // A un aliado no se le inventa contraseña: recibe un correo para crearla.
    if (esAliadoNuevo && !datos.contrasena) datos.contrasena = crypto.randomBytes(24).toString('base64url');
    const nuevoUsuario = await DB.createUsuarioAsync(datos);
    let acceso = null;
    if (esAliadoNuevo && nuevoUsuario && Email.correoValido(nuevoUsuario.correo)) {
      const cred = await DB.getCredencialesPorCorreo(nuevoUsuario.correo);
      if (cred) {
        const enlace = enlaceContrasena(createPasswordToken(cred.id, cred.contrasena_hash, PWD_BIENVENIDA_TTL));
        acceso = await Email.correoAccesoAliado({
          correo: cred.correo, nombre: cred.nombre, enlaceContrasena: enlace, enlaceReferido: Aliados.enlaceDe(cred.id)
        }).catch(e => ({ enviado: false, motivo: e.message }));
      }
    }
    res.status(201).json({ ...sanitizeUser(nuevoUsuario), _correo_acceso: acceso });
  } catch (err) {
    console.error('Error en POST /api/users:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

app.put('/api/users/:id', requireAuth, async (req, res) => {
  try {
    const esAdmin = hasRole(req, 'Admin');
    const esPropio = req.params.id === req.auth.sub;
    if (!esAdmin && !esPropio) {
      return res.status(403).json({ error: 'Solo puedes editar tu propio perfil' });
    }
    const cambios = { ...req.body };
    if (!esAdmin) {
      // Un usuario no puede cambiarse sus propios roles ni reactivarse.
      delete cambios.roles;
      delete cambios.activo;
    }
    const editado = await DB.updateUsuarioAsync(req.params.id, cambios);
    if (editado) res.json(sanitizeUser(editado));
    else res.status(404).json({ error: 'Usuario no encontrado' });
  } catch (err) {
    console.error('Error en PUT /api/users/:id:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

app.delete('/api/users/:id', requireRole('Admin'), async (req, res) => {
  try {
    const eliminado = await DB.deleteUsuarioAsync(req.params.id);
    if (eliminado) res.json({ success: true });
    else res.status(404).json({ error: 'Usuario no encontrado' });
  } catch (err) {
    console.error('Error en DELETE /api/users/:id:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

// Candidatos
app.get('/api/candidatos', requireAuth, async (req, res) => {
  try {
    const { estado, id_socio } = req.query;
    let candidatos;
    if (estado) {
      candidatos = await DB.getCandidatosByEstadoAsync(estado);
    } else if (id_socio) {
      candidatos = await DB.getCandidatosBySocioAsync(id_socio);
    } else {
      candidatos = await DB.getCandidatosAsync();
    }
    if (!Permisos.esStaff(req)) {
      const a = await alcanceDe(req);
      candidatos = (candidatos || []).filter(c => Permisos.veCandidato(a, c)).map(c => Permisos.vistaCandidato(a, c));
    }
    res.json(candidatos);
  } catch (err) {
    console.error('Error en GET /api/candidatos:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

app.get('/api/candidatos/:id', requireAuth, async (req, res) => {
  try {
    const candidato = await DB.getCandidatoByIdAsync(req.params.id);
    if (candidato && Permisos.esStaff(req)) return res.json(candidato);
    const a = candidato ? await alcanceDe(req) : null;
    if (a && Permisos.veCandidato(a, candidato)) res.json(Permisos.vistaCandidato(a, candidato));
    else res.status(404).json({ error: 'No encontrado' });
  } catch (err) {
    console.error('Error en GET /api/candidatos/:id:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

// Público: el formulario de aplicación de la web crea candidatos sin sesión.
app.post('/api/candidatos', (req, res, next) => (req.auth ? next() : limiteSolicitudes(req, res, next)), async (req, res) => {
  try {
    const datos = { ...req.body };
    const anonimo = !req.auth;
    const ref = typeof datos.ref === 'string' ? datos.ref : null;
    delete datos.ref;
    // Un aliado registra a sus candidatos con sus propias reglas (correo obligatorio, sin duplicados).
    if (!anonimo && !Permisos.esStaff(req) && (req.auth.roles || []).includes('Socio')) {
      const r = await Aliados.registrarReferido(req.auth.sub, datos);
      if (r.error) return res.status(400).json({ error: r.error });
      if (r.duplicado) return res.status(409).json({ error: 'Esta persona ya estaba registrada en JN Palabras: queda asignada a quien la trajo primero.', motivo: 'ya_registrado' });
      return res.status(201).json(r.creado);
    }
    let aliadoRef = null;
    if (!Permisos.esStaff(req)) {
      // Fuera del equipo no se puede asignar asesor, usuario, socio ni empresa, ni saltarse la revisión.
      ['id', 'id_usuario', 'id_asesor', 'nombre_asesor', 'id_socio', 'id_empresa_asignada',
       'empresa_asignada_nombre', 'id_vacante_asignada', 'aprobado_por', 'fecha_aprobacion'].forEach(k => delete datos[k]);
      // Solo se admiten los dos estados de entrada; nunca 'Aprobada' sin revisión.
      datos.estado_solicitud = datos.estado_solicitud === 'No elegible' ? 'No elegible' : 'Pendiente';
      if (!datos.nombre || typeof datos.nombre !== 'string' || (anonimo && (!datos.correo || typeof datos.correo !== 'string'))) {
        return res.status(400).json({ error: 'Nombre y correo son obligatorios' });
      }
    }
    if (anonimo && typeof datos.correo === 'string') {
      // Enlace de un aliado (?ref=…): se atribuye a él, salvo que la persona ya estuviera registrada.
      const atrib = await Aliados.atribuirSolicitudPublica(ref, datos.correo.trim().toLowerCase());
      if (atrib.id_socio) datos.id_socio = atrib.id_socio;
      if (atrib.aliado) { aliadoRef = atrib.aliado; datos.origen = 'Enlace de aliado'; }
    }
    const nuevo = await DB.createCandidatoAsync(datos);
    if (aliadoRef && nuevo) Aliados.avisarNuevoReferido(aliadoRef, nuevo);
    if (anonimo && nuevo) {
      await DB.notificarNuevaSolicitudAsync(nuevo).catch(e => console.warn('Aviso de notificación:', e.message));
      // Correos en segundo plano: no retrasan la respuesta al formulario.
      const cand = { ...datos, ...nuevo, correo: datos.correo };
      Email.correoConfirmacionSolicitud(cand).catch(() => {});
      DB.getAllUsuariosAsync().then(usuarios => {
        const parse = r => Array.isArray(r) ? r : (() => { try { return JSON.parse(r); } catch (e) { return [r]; } })();
        const equipo = (usuarios || [])
          .filter(u => u.activo !== false && parse(u.roles).some(r => r === 'Asesor' || r === 'Super Asesor'))
          .map(u => u.correo);
        return Email.correoAvisoEquipo(equipo, cand);
      }).catch(e => console.warn('Aviso por correo al equipo:', e.message));
    }
    res.status(201).json(nuevo);
  } catch (err) {
    console.error('Error en POST /api/candidatos:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

app.put('/api/candidatos/:id', requireAuth, async (req, res) => {
  try {
    let cambios = req.body;
    const actual = await DB.getCandidatoByIdAsync(req.params.id);
    if (!Permisos.esStaff(req)) {
      // Fuera del equipo, solo el propio candidato edita su ficha, y sin tocar los campos del proceso.
      const a = await alcanceDe(req);
      if (!actual || !a.propios.has(actual.id)) {
        return res.status(403).json({ error: 'No tienes permisos para editar este candidato' });
      }
      cambios = Permisos.cambiosPermitidosCandidato(a, req.body || {});
    }
    const editado = await DB.updateCandidatoAsync(req.params.id, cambios);
    if (editado) Aliados.alCambiarCandidato(actual, editado).catch(() => {});
    if (editado) res.json(editado);
    else res.status(404).json({ error: 'Candidato no encontrado' });
  } catch (err) {
    console.error('Error en PUT /api/candidatos/:id:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

app.delete('/api/candidatos/:id', requireRole(...STAFF_ROLES), async (req, res) => {
  try {
    const eliminado = await DB.deleteCandidatoAsync(req.params.id);
    if (eliminado) {
      await store.asegurarEsquema();
      await store.notas.removeWhere({ id_candidato: req.params.id });
      const docs = (await store.colecciones.documentos.list()).filter(d => d.id_candidato === req.params.id);
      for (const d of docs) await store.colecciones.documentos.remove(d.id);
      res.json({ success: true });
    }
    else res.status(404).json({ error: 'Candidato no encontrado' });
  } catch (err) {
    console.error('Error en DELETE /api/candidatos/:id:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

// Empresas / Clínicas (B2B)
app.get('/api/empresas', requireAuth, async (req, res) => {
  try {
    let empresas = await DB.getEmpresasAsync();
    if (!Permisos.esStaff(req)) {
      const a = await alcanceDe(req);
      empresas = (empresas || []).filter(e => Permisos.veEmpresa(a, e));
    }
    res.json(empresas);
  } catch (err) {
    console.error('Error en GET /api/empresas:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

app.get('/api/empresas/:id', requireAuth, async (req, res) => {
  try {
    const empresa = await DB.getEmpresaByIdAsync(req.params.id);
    if (empresa && (Permisos.esStaff(req) || Permisos.veEmpresa(await alcanceDe(req), empresa))) res.json(empresa);
    else res.status(404).json({ error: 'Empresa no encontrada' });
  } catch (err) {
    console.error('Error en GET /api/empresas/:id:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

app.post('/api/empresas', requireRole(...STAFF_ROLES), async (req, res) => {
  try {
    const nueva = await DB.createEmpresaAsync(req.body);
    res.status(201).json(nueva);
  } catch (err) {
    console.error('Error en POST /api/empresas:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

app.put('/api/empresas/:id', requireAuth, async (req, res) => {
  try {
    let cambios = req.body;
    if (!Permisos.esStaff(req)) {
      // Una empresa solo edita su propia ficha y no puede cambiar a quién pertenece.
      const a = await alcanceDe(req);
      if (!a.empresasPropias.has(req.params.id)) {
        return res.status(403).json({ error: 'No tienes permisos para editar esta empresa' });
      }
      cambios = { ...(req.body || {}) };
      delete cambios.id;
      delete cambios.id_usuario;
    }
    const editada = await DB.updateEmpresaAsync(req.params.id, cambios);
    if (editada) res.json(editada);
    else res.status(404).json({ error: 'Empresa no encontrada' });
  } catch (err) {
    console.error('Error en PUT /api/empresas/:id:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

app.delete('/api/empresas/:id', requireRole(...STAFF_ROLES), async (req, res) => {
  try {
    const eliminada = await DB.deleteEmpresaAsync(req.params.id);
    if (eliminada) res.json({ success: true });
    else res.status(404).json({ error: 'Empresa no encontrada' });
  } catch (err) {
    console.error('Error en DELETE /api/empresas/:id:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

// Full state endpoint (retrocompatibilidad)
app.get('/api/db', async (req, res) => {
  try {
    if (!req.auth) return res.json(publicState(await DB.getPublicoAsync()));
    const data = await DB.getAsync();
    const limpio = sanitizeState(data);
    // Notas, notificaciones y colecciones salen del almacén por registro (filtradas por usuario).
    if (Permisos.esStaff(req)) return res.json({ ...limpio, ...(await estadoPorRegistro(req)) });
    // Fuera del equipo: solo lo que pertenece a quien pregunta.
    const a = await alcanceDe(req, data);
    res.json({
      ...publicState(data),
      _public: false,
      usuarios: Permisos.usuariosVisibles(a, limpio.usuarios || []),
      candidatos: (data.candidatos || []).filter(c => Permisos.veCandidato(a, c)).map(c => Permisos.vistaCandidato(a, c)),
      empresas: (data.empresas || []).filter(e => Permisos.veEmpresa(a, e)),
      ...(await estadoPorRegistro(req, a))
    });
  } catch (err) {
    console.error('Error en GET /api/db:', err.message);
    res.status(500).json({ error: 'Error obteniendo estado de la base de datos' });
  }
});

app.post('/api/db', requireRole(...STAFF_ROLES), async (req, res) => {
  try {
    // Protección: nunca sobrescribir el estado completo con la versión pública reducida.
    if (!req.body || typeof req.body !== 'object' || req.body._public || !Array.isArray(req.body.usuarios)) {
      return res.status(400).json({ error: 'Estado incompleto: no se guarda' });
    }
    // Retrocompatibilidad con clientes antiguos: nunca reemplaza el estado entero ni toca
    // las colecciones que ya se guardan por registro (se fusiona solo el resto de claves).
    const entrante = { ...req.body };
    // Los usuarios (y sus roles) solo cambian por /api/users, nunca por el estado completo.
    ['notas', 'notificaciones', 'usuarios', ...store.COLECCIONES].forEach(k => delete entrante[k]);
    const actual = DB.get();
    await DB.saveAsync({ ...actual, ...entrante });
    res.json({ success: true, aviso: 'Notas, notificaciones y colecciones se guardan ahora por registro' });
  } catch (err) {
    console.error('Error en POST /api/db:', err.message);
    res.status(500).json({ error: 'Error guardando estado' });
  }
});

app.post('/api/reset', requireRole('Admin'), async (req, res) => {
  try {
    await DB.resetAsync();
    res.json({ success: true });
  } catch (err) {
    console.error('Error en POST /api/reset:', err.message);
    res.status(500).json({ error: 'Error reiniciando estado' });
  }
});

// ── SERVICIO DE TRADUCCIÓN AUTOMÁTICA (ESPAÑOL ⇄ ALEMÁN) ───────────
app.post('/api/translate', async (req, res) => {
  try {
    const { text, texts, targetLang = 'de', sourceLang = 'auto' } = req.body;
    // Público (lo usa la web sin sesión): limitar tamaño para evitar abusos.
    const LANG = /^(auto|[a-z]{2}(-[A-Za-z]{2})?)$/;
    if (!LANG.test(targetLang) || !LANG.test(sourceLang)) {
      return res.status(400).json({ error: 'Idioma no válido' });
    }
    if (Array.isArray(texts) && (texts.length > 100 || texts.some(t => typeof t === 'string' && t.length > 2000))) {
      return res.status(413).json({ error: 'Demasiado texto para traducir' });
    }
    if (typeof text === 'string' && text.length > 5000) {
      return res.status(413).json({ error: 'Demasiado texto para traducir' });
    }

    const translateSingle = async (str, tl, sl) => {
      if (!str || typeof str !== 'string' || !str.trim()) return str;
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(tl)}&dt=t&q=${encodeURIComponent(str)}`;
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`Translation API HTTP ${resp.status}`);
      const data = await resp.json();
      return Array.isArray(data[0]) ? data[0].map(item => item[0]).join('') : str;
    };

    if (Array.isArray(texts)) {
      const results = await Promise.all(texts.map(t => translateSingle(t, targetLang, sourceLang)));
      return res.json({ success: true, targetLang, translations: results });
    }

    if (typeof text === 'string') {
      const translated = await translateSingle(text, targetLang, sourceLang);
      return res.json({ success: true, targetLang, text: translated });
    }

    return res.status(400).json({ error: 'Parámetro "text" o "texts" requerido' });
  } catch (err) {
    console.error('Error en POST /api/translate:', err.message);
    res.status(500).json({ error: 'Error procesando traducción automática', details: err.message });
  }
});

// Manejador 404 para endpoints API no existentes
app.use((req, res) => {
  res.status(404).json({ error: 'Ruta API no encontrada' });
});

// Manejador global de errores
app.use((err, req, res, next) => {
  console.error('❌ Error no capturado en backend:', err);
  res.status(500).json({ error: 'Error interno del servidor' });
});

const PORT = process.env.PORT || 3000;

store.asegurarEsquema()
  .then(() => isPostgresConfigured() && console.log('🗄️  Tablas por registro (app_notas, app_notificaciones, app_registros) listas'))
  .catch(err => console.error('❌ No se pudieron crear las tablas por registro:', err.message));

const server = app.listen(PORT, () => {
  const mode = isPostgresConfigured() ? '🐘 PostgreSQL' : '💾 In-Memory Fallback';
  console.log(`✅ Servidor backend de JN Palabras ejecutándose en http://localhost:${PORT}`);
  console.log(`🗄️  Modo de Base de Datos: ${mode}`);
});

server.on('close', () => console.log('⚠️ Server closed!'));
server.on('error', (e) => console.error('❌ Server error:', e));

module.exports = app;
