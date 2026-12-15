require('dotenv').config();
const express = require('express');
const cors = require('cors');
const DB = require('./database.js');
const { isPostgresConfigured, query } = require('./db/pool');

const app = express();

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
app.use(express.json());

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
      res.json(sanitizeUser(usuario));
    } else {
      res.status(401).json({ error: 'Credenciales inválidas' });
    }
  } catch (err) {
    console.error('Error en /api/auth/login:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

app.get('/api/users', async (req, res) => {
  try {
    const usuarios = await DB.getAllUsuariosAsync();
    res.json((usuarios || []).map(sanitizeUser));
  } catch (err) {
    console.error('Error en GET /api/users:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

app.get('/api/users/:id', async (req, res) => {
  try {
    const usuario = await DB.findUsuarioById(req.params.id);
    if (usuario) res.json(sanitizeUser(usuario));
    else res.status(404).json({ error: 'No encontrado' });
  } catch (err) {
    console.error('Error en GET /api/users/:id:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

app.post('/api/users', async (req, res) => {
  try {
    const nuevoUsuario = await DB.createUsuarioAsync(req.body);
    res.status(201).json(sanitizeUser(nuevoUsuario));
  } catch (err) {
    console.error('Error en POST /api/users:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

app.put('/api/users/:id', async (req, res) => {
  try {
    const editado = await DB.updateUsuarioAsync(req.params.id, req.body);
    if (editado) res.json(sanitizeUser(editado));
    else res.status(404).json({ error: 'Usuario no encontrado' });
  } catch (err) {
    console.error('Error en PUT /api/users/:id:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

app.delete('/api/users/:id', async (req, res) => {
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
app.get('/api/candidatos', async (req, res) => {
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
    res.json(candidatos);
  } catch (err) {
    console.error('Error en GET /api/candidatos:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

app.get('/api/candidatos/:id', async (req, res) => {
  try {
    const candidato = await DB.getCandidatoByIdAsync(req.params.id);
    if (candidato) res.json(candidato);
    else res.status(404).json({ error: 'No encontrado' });
  } catch (err) {
    console.error('Error en GET /api/candidatos/:id:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

app.post('/api/candidatos', async (req, res) => {
  try {
    const nuevo = await DB.createCandidatoAsync(req.body);
    res.status(201).json(nuevo);
  } catch (err) {
    console.error('Error en POST /api/candidatos:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

app.put('/api/candidatos/:id', async (req, res) => {
  try {
    const editado = await DB.updateCandidatoAsync(req.params.id, req.body);
    if (editado) res.json(editado);
    else res.status(404).json({ error: 'Candidato no encontrado' });
  } catch (err) {
    console.error('Error en PUT /api/candidatos/:id:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

app.delete('/api/candidatos/:id', async (req, res) => {
  try {
    const eliminado = await DB.deleteCandidatoAsync(req.params.id);
    if (eliminado) res.json({ success: true });
    else res.status(404).json({ error: 'Candidato no encontrado' });
  } catch (err) {
    console.error('Error en DELETE /api/candidatos/:id:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

// Empresas / Clínicas (B2B)
app.get('/api/empresas', async (req, res) => {
  try {
    const empresas = await DB.getEmpresasAsync();
    res.json(empresas);
  } catch (err) {
    console.error('Error en GET /api/empresas:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

app.get('/api/empresas/:id', async (req, res) => {
  try {
    const empresa = await DB.getEmpresaByIdAsync(req.params.id);
    if (empresa) res.json(empresa);
    else res.status(404).json({ error: 'Empresa no encontrada' });
  } catch (err) {
    console.error('Error en GET /api/empresas/:id:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

app.post('/api/empresas', async (req, res) => {
  try {
    const nueva = await DB.createEmpresaAsync(req.body);
    res.status(201).json(nueva);
  } catch (err) {
    console.error('Error en POST /api/empresas:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

app.put('/api/empresas/:id', async (req, res) => {
  try {
    const editada = await DB.updateEmpresaAsync(req.params.id, req.body);
    if (editada) res.json(editada);
    else res.status(404).json({ error: 'Empresa no encontrada' });
  } catch (err) {
    console.error('Error en PUT /api/empresas/:id:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

app.delete('/api/empresas/:id', async (req, res) => {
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
    const data = await DB.getAsync();
    res.json(sanitizeState(data));
  } catch (err) {
    console.error('Error en GET /api/db:', err.message);
    res.status(500).json({ error: 'Error obteniendo estado de la base de datos' });
  }
});

app.post('/api/db', async (req, res) => {
  try {
    await DB.saveAsync(req.body);
    res.json({ success: true });
  } catch (err) {
    console.error('Error en POST /api/db:', err.message);
    res.status(500).json({ error: 'Error guardando estado' });
  }
});

app.post('/api/reset', async (req, res) => {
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

const server = app.listen(PORT, () => {
  const mode = isPostgresConfigured() ? '🐘 PostgreSQL' : '💾 In-Memory Fallback';
  console.log(`✅ Servidor backend de JN Palabras ejecutándose en http://localhost:${PORT}`);
  console.log(`🗄️  Modo de Base de Datos: ${mode}`);
});

server.on('close', () => console.log('⚠️ Server closed!'));
server.on('error', (e) => console.error('❌ Server error:', e));

module.exports = app;
