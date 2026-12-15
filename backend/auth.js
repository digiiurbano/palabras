/**
 * JN PALABRAS - AUTENTICACIÓN DE LA API
 * Tokens firmados con HMAC-SHA256 (sin dependencias externas).
 * Formato: base64url(payload JSON) + "." + base64url(firma)
 */
const crypto = require('crypto');

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 horas

let SECRET = process.env.AUTH_SECRET;
if (!SECRET || SECRET.length < 32) {
  SECRET = crypto.randomBytes(48).toString('hex');
  console.warn('⚠️ AUTH_SECRET no configurada (o con menos de 32 caracteres): se usa una clave temporal. ' +
    'Las sesiones se cerrarán en cada reinicio del servidor. Configúrala en Render.');
}

const STAFF_ROLES = ['Admin', 'Super Asesor', 'Asesor'];

function b64url(buf) {
  return Buffer.from(buf).toString('base64url');
}

function sign(data) {
  return crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
}

function normalizeRoles(roles) {
  if (Array.isArray(roles)) return roles;
  if (typeof roles === 'string') {
    try {
      const parsed = JSON.parse(roles);
      return Array.isArray(parsed) ? parsed : [roles];
    } catch (e) {
      return [roles];
    }
  }
  return [];
}

function createToken(usuario) {
  const payload = {
    sub: usuario.id,
    correo: usuario.correo,
    roles: normalizeRoles(usuario.roles),
    exp: Date.now() + TOKEN_TTL_MS
  };
  const body = b64url(JSON.stringify(payload));
  return `${body}.${sign(body)}`;
}

function verifyToken(token) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const [body, firma] = token.split('.');
  const esperada = sign(body);
  const a = Buffer.from(firma || '');
  const b = Buffer.from(esperada);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload || !payload.sub || typeof payload.exp !== 'number' || payload.exp < Date.now()) return null;
    payload.roles = normalizeRoles(payload.roles);
    return payload;
  } catch (e) {
    return null;
  }
}

/** Lee el token (si lo hay) y deja req.auth = payload o null. No bloquea. */
function readAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  req.auth = token ? verifyToken(token) : null;
  next();
}

/** Exige una sesión válida. */
function requireAuth(req, res, next) {
  if (!req.auth) return res.status(401).json({ error: 'Sesión requerida' });
  next();
}

/** Exige sesión y al menos uno de los roles indicados. */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.auth) return res.status(401).json({ error: 'Sesión requerida' });
    if (!req.auth.roles.some(r => roles.includes(r))) {
      return res.status(403).json({ error: 'No tienes permisos para esta acción' });
    }
    next();
  };
}

function hasRole(req, ...roles) {
  return Boolean(req.auth && req.auth.roles.some(r => roles.includes(r)));
}

module.exports = {
  STAFF_ROLES,
  createToken,
  verifyToken,
  readAuth,
  requireAuth,
  requireRole,
  hasRole,
  normalizeRoles
};
