/**
 * JN PALABRAS - DATABASE SERVICE (PostgreSQL + In-Memory Fallback)
 * Gestiona la persistencia relacional en PostgreSQL y fallback local para desarrollo.
 */

const { isPostgresConfigured, query } = require('./db/pool');
const fs = require('fs');
const path = require('path');
const store = require('./store');

let memoryDB = null;
const dbFilePath = process.env.DATA_FILE || path.join(__dirname, 'db', 'data.json');

const IS_UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ── Candidatos en PostgreSQL ──────────────────────────────────────
// La ficha completa (tal como la usa la web) vive en la columna JSONB `datos`;
// las columnas clásicas se rellenan a la vez para consultas e informes.
const uuidONull = v => (v && IS_UUID_REGEX.test(String(v)) ? String(v) : null);
const enteroONull = v => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : null; };

/** Quita campos que no deben guardarse dentro de la ficha. */
function limpiarFicha(data) {
  const { id, datos, nombre_completo, pais_origen, especialidad_medica, nivel_aleman_actual,
    id_socio_referidor, foto_url, fecha_creacion, fecha_actualizacion, ...resto } = data || {};
  return resto;
}

/** Fila de la tabla → objeto con los nombres que usa la web. */
function filaACandidato(r) {
  if (!r) return r;
  const datos = (r.datos && typeof r.datos === 'object') ? r.datos : {};
  const base = {
    id_usuario: r.id_usuario || null,
    nombre: r.nombre_completo,
    correo: r.correo || null,
    telefono: r.telefono || null,
    pais: r.pais_origen,
    especialidad: r.especialidad_medica,
    nivel_aleman: r.nivel_aleman_actual,
    estado_proceso: r.estado_proceso,
    estado_homologacion: r.estado_homologacion,
    id_asesor: r.id_asesor || null,
    id_socio: r.id_socio_referidor || null,
    notas_internas: r.notas_internas || null,
    foto: r.foto_url || null,
    edad: r.edad ?? null,
    puntaje_elegibilidad: r.puntaje_elegibilidad ?? null,
    respuestas_elegibilidad: r.respuestas_elegibilidad || null,
    anos_exp: r.anos_experiencia ?? 0,
    consentimiento_gdpr: r.consentimiento_gdpr,
    fecha_alta: r.fecha_creacion ? new Date(r.fecha_creacion).toISOString().split('T')[0] : undefined
  };
  return { ...base, ...datos, id: r.id };
}

/** Objeto de la web → valores de las columnas clásicas ($1..$16 en INSERT/UPDATE). */
function candidatoAColumnas(c) {
  return [
    c.nombre || 'Sin nombre', c.correo || null, c.telefono || null, c.pais || null,
    c.especialidad || null, c.nivel_aleman || null, c.estado_proceso || 'Lead Nuevo',
    c.estado_homologacion || 'Pendiente', uuidONull(c.id_asesor), uuidONull(c.id_socio),
    c.notas_internas || c.comentarios_asesor || null, c.foto || null, enteroONull(c.edad),
    enteroONull(c.puntaje_elegibilidad),
    c.respuestas_elegibilidad ? JSON.stringify(c.respuestas_elegibilidad) : null,
    uuidONull(c.id_usuario)
  ];
}
const LEGACY_USER_MAP = {
  'u-admin-001': 'a0000000-0000-0000-0000-000000000001'
};

function resolveUserId(id) {
  if (!id) return null;
  if (IS_UUID_REGEX.test(id)) return id;
  if (LEGACY_USER_MAP[id]) return LEGACY_USER_MAP[id];
  return null;
}


const INITIAL_DATA = {
  "usuarios": [
    {
      "id": "a0000000-0000-0000-0000-000000000001",
      "nombre": "Admin JN Palabras",
      "roles": ["Admin"],
      "correo": "admin@jnpalabras.com",
      "avatar": "AJ",
      "activo": true,
      "fecha_creacion": "2024-01-15",
      "ultimo_acceso": "2026-09-16T20:53:40.885Z"
    },
    {
      "id": "d973ef09-e8ea-4181-9919-5e9393c221e7",
      "nombre": "Jonathan Urbano",
      "roles": ["Super Asesor", "Asesor", "Profesor"],
      "correo": "jonathanpk97@gmail.com",
      "avatar": "JU",
      "activo": true,
      "fecha_creacion": "2026-09-28"
    },
    {
      "id": "u-jose-wiechens",
      "nombre": "Jose Wiechens",
      "roles": ["Super Asesor", "Asesor", "Profesor"],
      "correo": "jose.wiechens@jnpalabras.com",
      "avatar": "JW",
      "activo": true,
      "fecha_creacion": "2026-09-29"
    }
  ],
  "candidatos": [],
  "kanban_columns": [
    {
      "id": "Lead Nuevo",
      "label": "Lead Nuevo",
      "color": "#64748b",
      "icon": "🆕"
    },
    {
      "id": "1er contacto, reclutamiento",
      "label": "1er contacto, reclutamiento",
      "color": "#3b82f6",
      "icon": "📞"
    },
    {
      "id": "Suficiencia del idioma",
      "label": "Suficiencia del idioma",
      "color": "#8b5cf6",
      "icon": "🗣️"
    },
    {
      "id": "Entrevista Laboral y firma del contrato",
      "label": "Entrevista Laboral y firma del contrato",
      "color": "#ec4899",
      "icon": "🤝"
    },
    {
      "id": "Procesamiento de visa",
      "label": "Procesamiento de visa",
      "color": "#f59e0b",
      "icon": "🛂"
    },
    {
      "id": "Fase Pre viaje",
      "label": "Fase Pre viaje",
      "color": "#14b8a6",
      "icon": "✈️"
    },
    {
      "id": "En Destino",
      "label": "En Destino",
      "color": "#eab308",
      "icon": "📍"
    },
    {
      "id": "Inserción exitosa",
      "label": "Inserción exitosa",
      "color": "#10b981",
      "icon": "🎉"
    }
  ],
  "documentos": [],
  "doc_categorias": [
    {
      "cat": "Pasaporte",
      "icono": "🛂",
      "requerido": true
    },
    {
      "cat": "Título Universitario",
      "icono": "🎓",
      "requerido": true
    },
    {
      "cat": "Notas Académicas",
      "icono": "📊",
      "requerido": true
    },
    {
      "cat": "Certificado de Idioma",
      "icono": "🗣️",
      "requerido": true
    },
    {
      "cat": "Antecedentes Penales",
      "icono": "📋",
      "requerido": true
    },
    {
      "cat": "Certificado Nacimiento",
      "icono": "📜",
      "requerido": true
    },
    {
      "cat": "Foto Carnet",
      "icono": "📷",
      "requerido": false
    },
    {
      "cat": "Especialidad",
      "icono": "🏥",
      "requerido": false
    }
  ],
  "empresas": [],
  "vacantes": [],
  "grupos": [],
  "inscripciones": [],
  "calificaciones": [],
  "materiales": [],
  "matchings": [],
  "entrevistas": [],
  "socios": [],
  "comisiones": [],
  "notas": [],
  "notificaciones": [],
  "kpis": {
    "totalCandidatos": 0,
    "colocados": 0,
    "vacantesActivas": 0,
    "ingresosEstimados": 0,
    "tasaExito": 0
  },
  "session": null
};

// ── API DEL MOCK DB ──────────────────────────────────────────────
const DB = {
  // Inicializar o cargar desde localStorage
  init() {
    if (!memoryDB) {
      try {
        if (fs.existsSync(dbFilePath)) {
          memoryDB = JSON.parse(fs.readFileSync(dbFilePath, 'utf8'));
        } else {
          memoryDB = JSON.parse(JSON.stringify(INITIAL_DATA));
          fs.mkdirSync(path.dirname(dbFilePath), { recursive: true });
          fs.writeFileSync(dbFilePath, JSON.stringify(memoryDB, null, 2));
        }
      } catch (err) {
        memoryDB = JSON.parse(JSON.stringify(INITIAL_DATA));
      }
    }
  },

  // Leer todo
  get() {
    this.init();
    return memoryDB;
  },

  /** Solo lo que ve un visitante sin sesión (vacantes): una única consulta. */
  async getPublicoAsync() {
    const db = this.get();
    if (isPostgresConfigured()) {
      try {
        const vacRes = await query('SELECT * FROM vacantes;');
        return { ...db, vacantes: vacRes.rows.length ? vacRes.rows : db.vacantes };
      } catch (err) {
        console.warn('⚠️ Fallback a in-memory por error consultando vacantes:', err.message);
      }
    }
    return db;
  },

  async getAsync() {
    const db = this.get();
    if (isPostgresConfigured()) {
      try {
        // En paralelo: la base de datos está lejos del servidor y cada consulta cuesta un viaje de ida y vuelta.
        const [usersRes, candRes, empRes, vacRes] = await Promise.all([
          query('SELECT id, nombre, correo, roles, avatar_url AS avatar, activo, fecha_creacion FROM usuarios;'),
          query('SELECT * FROM candidatos;'),
          query('SELECT * FROM empresas;'),
          query('SELECT * FROM vacantes;')
        ]);
        
        return {
          ...db,
          usuarios: (usersRes.rows && usersRes.rows.length) ? usersRes.rows : db.usuarios,
          candidatos: candRes.rows.map(filaACandidato),
          empresas: empRes.rows.length ? empRes.rows : db.empresas,
          vacantes: vacRes.rows.length ? vacRes.rows : db.vacantes
        };
      } catch (err) {
        console.warn('⚠️ Fallback a in-memory por error consultando PostgreSQL:', err.message);
        return this.get();
      }
    }
    return this.get();
  },

  save(data) {
    if (!data || typeof data !== 'object') return;
    memoryDB = data;
    try {
      fs.mkdirSync(path.dirname(dbFilePath), { recursive: true });
      fs.writeFileSync(dbFilePath, JSON.stringify(memoryDB, null, 2));
    } catch (err) {
      console.warn('⚠️ Error guardando en data.json:', err.message);
    }
  },

  async saveAsync(data) {
    // El cliente ya no recibe contraseñas: conservar las que existan en data.json (modo local).
    if (data && Array.isArray(data.usuarios) && memoryDB && Array.isArray(memoryDB.usuarios)) {
      data.usuarios = data.usuarios.map(u => {
        if (!u || u.contrasena) return u;
        const prev = memoryDB.usuarios.find(p => p && (p.id === u.id || (p.correo && u.correo && p.correo.toLowerCase() === u.correo.toLowerCase())));
        return prev && prev.contrasena ? { ...u, contrasena: prev.contrasena } : u;
      });
    }
    // Con PostgreSQL las contraseñas viven hasheadas en la BD: no copiarlas a data.json.
    if (isPostgresConfigured() && data && Array.isArray(data.usuarios)) {
      data.usuarios = data.usuarios.map(u => {
        if (!u || typeof u !== 'object') return u;
        const { contrasena, ...rest } = u;
        return rest;
      });
    }
    this.save(data);
  },

  reset() {
    memoryDB = JSON.parse(JSON.stringify(INITIAL_DATA));
    this.save(memoryDB);
  },

  async resetAsync() {
    this.reset();
  },

  // ── USUARIOS ──────────────────────────────────────────────────
  async getAllUsuariosAsync() {
    const db = this.get();
    if (isPostgresConfigured()) {
      try {
        const res = await query(`
          SELECT 
            u.id, u.nombre, u.correo, u.roles, u.avatar_url AS avatar, u.activo, u.fecha_creacion,
            (SELECT row_to_json(e) FROM empresas e WHERE e.id_usuario = u.id LIMIT 1) as empresa_data,
            (SELECT row_to_json(s) FROM socios s WHERE s.id_usuario = u.id LIMIT 1) as socio_data
          FROM usuarios u 
          ORDER BY u.fecha_creacion DESC;
        `);
        if (res.rows && res.rows.length > 0) return res.rows;
      } catch (err) {
        console.warn('⚠️ Query error en PostgreSQL getAllUsuariosAsync, usando fallback in-memory:', err.message);
      }
    }
    return db.usuarios || [];
  },

  getUsuarios() { return this.get().usuarios; },

  async findUsuario(correo, contrasena) {
    const cleanEmail = (correo || '').trim().toLowerCase();
    const cleanPass = (contrasena || '').trim();
    if (!cleanEmail || !cleanPass) return null;

    if (isPostgresConfigured()) {
      // Sin fallback: si PostgreSQL falla, el error se propaga (500) en vez de abrir el login en memoria.
      const res = await query(`
        SELECT id, nombre, correo, roles, avatar_url AS avatar, activo,
               (contrasena_hash NOT LIKE '$2%') AS es_texto_plano,
               CASE
                 WHEN contrasena_hash LIKE '$2%' THEN contrasena_hash = crypt($2, contrasena_hash)
                 ELSE contrasena_hash = $2
               END AS valida
        FROM usuarios
        WHERE LOWER(correo) = $1
        LIMIT 1;
      `, [cleanEmail, cleanPass]);
      const row = res.rows[0];
      if (!row || !row.valida) return null;

      // Migración transparente: si la contraseña estaba en texto plano, se guarda ya con bcrypt.
      if (row.es_texto_plano) {
        try {
          await query(`UPDATE usuarios SET contrasena_hash = crypt($1, gen_salt('bf')) WHERE id = $2;`, [cleanPass, row.id]);
        } catch (err) {
          console.warn('⚠️ No se pudo migrar la contraseña a bcrypt:', err.message);
        }
      }
      const { valida, es_texto_plano, ...usuario } = row;
      return usuario;
    }

    // Solo desarrollo local (sin PostgreSQL): coincidencia exacta contra db/data.json.
    const usuario = (this.get().usuarios || []).find(u =>
      u.correo && u.correo.trim().toLowerCase() === cleanEmail &&
      typeof u.contrasena === 'string' && u.contrasena === cleanPass
    );
    return usuario || null;
  },

  /** Usuario por correo con el hash actual de su contraseña (solo para uso interno del servidor). */
  async getCredencialesPorCorreo(correo) {
    const clean = (correo || '').trim().toLowerCase();
    if (!clean) return null;
    if (isPostgresConfigured()) {
      const res = await query('SELECT id, nombre, correo, roles, activo, contrasena_hash FROM usuarios WHERE LOWER(correo) = $1 LIMIT 1;', [clean]);
      return res.rows[0] || null;
    }
    const u = (this.get().usuarios || []).find(x => x.correo && x.correo.trim().toLowerCase() === clean);
    return u ? { id: u.id, nombre: u.nombre, correo: u.correo, roles: u.roles, activo: u.activo, contrasena_hash: u.contrasena || '' } : null;
  },

  async getCredencialesPorId(id) {
    if (isPostgresConfigured()) {
      const resolved = resolveUserId(id);
      if (!resolved) return null;
      const res = await query('SELECT id, nombre, correo, roles, activo, contrasena_hash FROM usuarios WHERE id = $1 LIMIT 1;', [resolved]);
      return res.rows[0] || null;
    }
    const u = (this.get().usuarios || []).find(x => x.id === id);
    return u ? { id: u.id, nombre: u.nombre, correo: u.correo, roles: u.roles, activo: u.activo, contrasena_hash: u.contrasena || '' } : null;
  },

  async findUsuarioById(id) {
    if (isPostgresConfigured()) {
      try {
        const resolvedId = resolveUserId(id);
        if (resolvedId) {
          const res = await query('SELECT id, nombre, correo, roles, avatar_url AS avatar, activo FROM usuarios WHERE id = $1 LIMIT 1;', [resolvedId]);
          if (res.rows.length > 0) return res.rows[0];
        } else {
          const res = await query('SELECT id, nombre, correo, roles, avatar_url AS avatar, activo FROM usuarios WHERE correo = $1 LIMIT 1;', [id]);
          if (res.rows.length > 0) return res.rows[0];
        }
      } catch (err) {
        console.warn('⚠️ Query error en PostgreSQL findUsuarioById, usando fallback in-memory:', err.message);
      }
    }
    return this.getUsuarios().find(u => u.id === id || u.correo === id);
  },

  async createUsuarioAsync(data) {
    const fallbackId = 'u-' + Date.now();
    let newUser = null;
    if (isPostgresConfigured()) {
      try {
        const res = await query(`
          INSERT INTO usuarios (nombre, correo, contrasena_hash, roles, avatar_url, activo)
          VALUES ($1, $2, crypt(COALESCE(NULLIF($3, ''), encode(gen_random_bytes(18), 'base64')), gen_salt('bf')), $4, $5, true)
          RETURNING id, nombre, correo, roles, avatar_url AS avatar, activo, fecha_creacion;
        `, [data.nombre, data.correo, data.contrasena, JSON.stringify(data.roles || ['Candidato']), data.avatar]);
        
        newUser = res.rows[0];
        
        if (data.empresa_data) {
          await query(`
            INSERT INTO empresas (id_usuario, nombre_clinica, tipo_centro, region_alemania, ciudad, telefono, contacto_nombre, correo_contacto)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          `, [
            newUser.id, 
            data.empresa_data.nombre_clinica || 'Sin Nombre', 
            data.empresa_data.tipo_centro || null,
            data.empresa_data.region_alemania || null,
            data.empresa_data.ciudad || null,
            data.empresa_data.telefono || null,
            data.empresa_data.contacto_nombre || null,
            data.empresa_data.correo_contacto || null
          ]);
        }
        
        if (data.socio_data) {
          await query(`
            INSERT INTO socios (id_usuario, nombre_agencia, pais_operacion, telefono, porcentaje_comision, contacto_nombre, correo_contacto)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
          `, [
            newUser.id,
            data.socio_data.nombre_agencia || 'Sin Nombre',
            data.socio_data.pais_operacion || null,
            data.socio_data.telefono || null,
            data.socio_data.porcentaje_comision || 10,
            data.socio_data.contacto_nombre || null,
            data.socio_data.correo_contacto || null
          ]);
        }
      } catch (err) {
        console.warn('⚠️ Error en PostgreSQL createUsuarioAsync (guardando en persistencia local):', err.message);
      }
    }

    // Incondicional: asegurar persistencia aditiva inmediata en backend data.json
    const db = this.get();
    if (!db.usuarios) db.usuarios = [];
    const nuevo = {
      ...(newUser || data),
      id: newUser ? newUser.id : (data.id || fallbackId),
      nombre: data.nombre || (newUser ? newUser.nombre : 'Usuario'),
      correo: (data.correo || (newUser ? newUser.correo : '')).toLowerCase().trim(),
      roles: data.roles || (newUser && newUser.roles ? (typeof newUser.roles === 'string' ? JSON.parse(newUser.roles) : newUser.roles) : ['Candidato']),
      // La contraseña solo se guarda en data.json en modo local; con PostgreSQL vive hasheada en la BD.
      contrasena: isPostgresConfigured() ? undefined : (data.contrasena || undefined),
      avatar: data.avatar || (newUser ? newUser.avatar : 'U'),
      activo: true,
      fecha_creacion: newUser ? newUser.fecha_creacion : (data.fecha_creacion || new Date().toISOString())
    };

    const existingIdx = db.usuarios.findIndex(u => u.correo && u.correo.toLowerCase() === nuevo.correo.toLowerCase());
    if (existingIdx !== -1) {
      db.usuarios[existingIdx] = { ...db.usuarios[existingIdx], ...nuevo };
    } else {
      db.usuarios.unshift(nuevo);
    }
    this.save(db);
    return newUser || nuevo;
  },

  createUsuario(data) {
    const db = this.get();
    const nuevo = { ...data, id: 'u-' + Date.now(), fecha_creacion: new Date().toISOString(), activo: true };
    db.usuarios.push(nuevo);
    this.save(db);
    return nuevo;
  },

  async updateUsuarioAsync(id, data) {
    let resolvedId = resolveUserId(id);
    if (isPostgresConfigured()) {
      try {
        if (!resolvedId && data && data.correo) {
          const findRes = await query('SELECT id FROM usuarios WHERE correo = $1 LIMIT 1;', [data.correo]);
          if (findRes.rows.length > 0) resolvedId = findRes.rows[0].id;
        }

        if (resolvedId) {
          let updateQuery = `
            UPDATE usuarios 
            SET nombre = COALESCE($1, nombre),
                correo = COALESCE($2, correo),
                roles = COALESCE($3, roles),
                avatar_url = COALESCE($4, avatar_url),
                activo = COALESCE($5, activo),
                fecha_actualizacion = NOW()
          `;
          const rolesJson = data.roles !== undefined ? JSON.stringify(data.roles) : null;
          let params = [
            data.nombre !== undefined ? data.nombre : null,
            data.correo !== undefined ? data.correo : null,
            rolesJson,
            data.avatar !== undefined ? data.avatar : null,
            data.activo !== undefined ? data.activo : null
          ];

          if (data.contrasena) {
            updateQuery += `, contrasena_hash = crypt($${params.length + 1}, gen_salt('bf'))`;
            params.push(data.contrasena);
          }

          updateQuery += ` WHERE id = $${params.length + 1} RETURNING id, nombre, correo, roles, avatar_url AS avatar, activo, fecha_creacion;`;
          params.push(resolvedId);

          const res = await query(updateQuery, params);
          const updatedUser = res.rows[0];
          
          if (data.empresa_data) {
            const empRes = await query('SELECT id FROM empresas WHERE id_usuario = $1 LIMIT 1', [resolvedId]);
            if (empRes.rows.length > 0) {
              await query(`
                UPDATE empresas 
                SET nombre_clinica = $1, tipo_centro = $2, region_alemania = $3, ciudad = $4, telefono = $5
                WHERE id_usuario = $6
              `, [
                data.empresa_data.nombre_clinica || 'Sin Nombre',
                data.empresa_data.tipo_centro || null,
                data.empresa_data.region_alemania || null,
                data.empresa_data.ciudad || null,
                data.empresa_data.telefono || null,
                resolvedId
              ]);
            } else {
              await query(`
                INSERT INTO empresas (id_usuario, nombre_clinica, tipo_centro, region_alemania, ciudad, telefono, contacto_nombre, correo_contacto)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
              `, [
                resolvedId,
                data.empresa_data.nombre_clinica || 'Sin Nombre',
                data.empresa_data.tipo_centro || null,
                data.empresa_data.region_alemania || null,
                data.empresa_data.ciudad || null,
                data.empresa_data.telefono || null,
                data.empresa_data.contacto_nombre || null,
                data.empresa_data.correo_contacto || null
              ]);
            }
          }
          
          if (data.socio_data) {
            const socRes = await query('SELECT id FROM socios WHERE id_usuario = $1 LIMIT 1', [resolvedId]);
            if (socRes.rows.length > 0) {
              await query(`
                UPDATE socios
                SET nombre_agencia = $1, pais_operacion = $2, telefono = $3, porcentaje_comision = $4
                WHERE id_usuario = $5
              `, [
                data.socio_data.nombre_agencia || 'Sin Nombre',
                data.socio_data.pais_operacion || null,
                data.socio_data.telefono || null,
                data.socio_data.porcentaje_comision || 10,
                resolvedId
              ]);
            } else {
              await query(`
                INSERT INTO socios (id_usuario, nombre_agencia, pais_operacion, telefono, porcentaje_comision, contacto_nombre, correo_contacto)
                VALUES ($1, $2, $3, $4, $5, $6, $7)
              `, [
                resolvedId,
                data.socio_data.nombre_agencia || 'Sin Nombre',
                data.socio_data.pais_operacion || null,
                data.socio_data.telefono || null,
                data.socio_data.porcentaje_comision || 10,
                data.socio_data.contacto_nombre || null,
                data.socio_data.correo_contacto || null
              ]);
            }
          }
          
          if (updatedUser) return updatedUser;
        }
      } catch (err) {
        console.error('⚠️ Error actualizando en PostgreSQL updateUsuarioAsync:', err.message);
        throw err;
      }
    }
    // Fallback in-memory
    const db = this.get();
    const idx = db.usuarios.findIndex(u => u.id === id || (resolvedId && u.id === resolvedId) || (data && data.correo && u.correo === data.correo));
    if (idx !== -1) {
      db.usuarios[idx] = { ...db.usuarios[idx], ...data };
      this.save(db);
      return db.usuarios[idx];
    }
    return null;
  },

  updateUsuario(id, data) {
    const db = this.get();
    const idx = db.usuarios.findIndex(u => u.id === id);
    if (idx !== -1) db.usuarios[idx] = { ...db.usuarios[idx], ...data };
    this.save(db);
  },

  async deleteUsuarioAsync(id) {
    const resolvedId = resolveUserId(id);
    const db = this.get();

    if (isPostgresConfigured() && resolvedId) {
      try {
        await query('DELETE FROM usuarios WHERE id = $1;', [resolvedId]);
      } catch (err) {
        console.warn('⚠️ Error en PostgreSQL deleteUsuarioAsync:', err.message);
      }
    }

    db.usuarios = (db.usuarios || []).filter(u => u.id !== id && (!resolvedId || u.id !== resolvedId));
    this.save(db);
    return true;
  },

  deleteUsuario(id) {
    const db = this.get();
    db.usuarios = (db.usuarios || []).filter(u => u.id !== id);
    this.save(db);
    return true;
  },

  // ── SESIÓN ────────────────────────────────────────────────────
  getSession() { return this.get().session; },

  setSession(usuario) {
    const db = this.get();
    db.session = usuario;
    this.save(db);
  },

  clearSession() {
    const db = this.get();
    db.session = null;
    this.save(db);
  },

  // ── CANDIDATOS ────────────────────────────────────────────────
  async getCandidatosAsync() {
    if (isPostgresConfigured()) {
      try {
        const res = await query('SELECT * FROM candidatos ORDER BY fecha_creacion DESC;');
        return res.rows.map(filaACandidato);
      } catch (err) {
        console.warn('⚠️ Query error en PostgreSQL getCandidatosAsync, usando fallback in-memory:', err.message);
      }
    }
    return this.get().candidatos || [];
  },

  getCandidatos() { return this.get().candidatos; },

  async getCandidatoByIdAsync(id) {
    if (isPostgresConfigured() && id && IS_UUID_REGEX.test(id)) {
      try {
        const res = await query('SELECT * FROM candidatos WHERE id = $1 LIMIT 1;', [id]);
        if (res.rows.length > 0) return filaACandidato(res.rows[0]);
      } catch (err) {
        console.warn('⚠️ Query error en PostgreSQL getCandidatoByIdAsync:', err.message);
      }
    }
    return this.getCandidatoById(id);
  },

  /** Busca un candidato por correo (sin distinguir mayúsculas). */
  async getCandidatoPorCorreoAsync(correo) {
    const c = String(correo || '').trim().toLowerCase();
    if (!c) return null;
    if (isPostgresConfigured()) {
      const res = await query('SELECT * FROM candidatos WHERE lower(correo) = $1 OR lower(datos->>\'correo\') = $1 LIMIT 1;', [c]);
      return res.rows.length ? filaACandidato(res.rows[0]) : null;
    }
    return (this.get().candidatos || []).find(x => String(x.correo || '').trim().toLowerCase() === c) || null;
  },

  getCandidatoById(id) { return this.get().candidatos.find(c => c.id === id); },

  async getCandidatosByEstadoAsync(estado) {
    if (isPostgresConfigured()) {
      try {
        const res = await query('SELECT * FROM candidatos WHERE estado_proceso = $1;', [estado]);
        return res.rows.map(filaACandidato);
      } catch (err) {
        console.warn('⚠️ Query error en PostgreSQL getCandidatosByEstadoAsync:', err.message);
      }
    }
    return this.getCandidatosByEstado(estado);
  },

  getCandidatosByEstado(estado) { return this.get().candidatos.filter(c => c.estado_proceso === estado); },

  async getCandidatosBySocioAsync(id_socio) {
    if (isPostgresConfigured() && id_socio && IS_UUID_REGEX.test(id_socio)) {
      try {
        const res = await query('SELECT * FROM candidatos WHERE id_socio_referidor = $1;', [id_socio]);
        return res.rows.map(filaACandidato);
      } catch (err) {
        console.warn('⚠️ Query error en PostgreSQL getCandidatosBySocioAsync:', err.message);
      }
    }
    return this.getCandidatosBySocio(id_socio);
  },

  getCandidatosBySocio(id_socio) { return this.get().candidatos.filter(c => c.id_socio === id_socio); },

  async updateCandidatoAsync(id, data) {
    if (isPostgresConfigured() && id && IS_UUID_REGEX.test(id)) {
      // Sin fallback: si PostgreSQL falla, el cambio no debe darse por guardado.
      const actual = await query('SELECT * FROM candidatos WHERE id = $1 LIMIT 1;', [id]);
      if (!actual.rows.length) return null;
      const ficha = { ...filaACandidato(actual.rows[0]), ...limpiarFicha(data), id };
      const col = candidatoAColumnas(ficha);
      const res = await query(`
        UPDATE candidatos
        SET nombre_completo = $1, correo = $2, telefono = $3, pais_origen = $4,
            especialidad_medica = $5, nivel_aleman_actual = $6, estado_proceso = $7,
            estado_homologacion = $8, id_asesor = $9, id_socio_referidor = $10,
            notas_internas = $11, foto_url = $12, edad = $13, puntaje_elegibilidad = $14,
            respuestas_elegibilidad = $15, id_usuario = $16, datos = $17,
            fecha_actualizacion = NOW()
        WHERE id = $18
        RETURNING *;
      `, [...col, JSON.stringify(limpiarFicha(ficha)), id]);
      return res.rows.length ? filaACandidato(res.rows[0]) : null;
    }
    // Fallback in-memory
    this.updateCandidato(id, data);
    return this.getCandidatoById(id);
  },

  updateCandidato(id, data) {
    const db = this.get();
    const idx = db.candidatos.findIndex(c => c.id === id);
    if (idx !== -1) db.candidatos[idx] = { ...db.candidatos[idx], ...data };
    this.save(db);
  },

  getCV(id_candidato) {
    const cand = this.getCandidatoById(id_candidato);
    if (!cand) return null;
    if (cand.cv_data) return cand.cv_data;

    // Fallback estructura inicial
    const parts = (cand.nombre || '').split(' ');
    const vorname = parts.slice(0, 2).join(' ') || cand.nombre || '';
    const name = parts.slice(2).join(' ') || '';
    return {
      personal: {
        vorname,
        name,
        beruf: cand.especialidad || 'Arzt / Facharzt',
        geburtsdatum: '',
        adresse: `${cand.pais || 'Kolumbien'}`,
        nationalitaet: cand.pais ? `${cand.pais.toLowerCase()}isch` : '',
        familienstand: 'Ledig',
        telefon: '',
        email: '',
        foto: cand.foto ? (cand.foto.startsWith('http') ? cand.foto : '') : ''
      },
      profil: `Engagierte(r) ${cand.especialidad || 'Mediziner(in)'} mit solider klinischer Erfahrung und hoher Motivation für die berufliche Integration im deutschen Gesundheitssystem.`,
      werdegang: [
        {
          zeitraum: '01/01/2020 – AKTUELL',
          titel: `${(cand.especialidad || 'ARZT').toUpperCase()} - HOSPITAL UNIVERSITARIO`,
          beschreibung: 'Stationäre und ambulante Patientenversorgung, diagnostische Verfahren und interdisziplinäre Zusammenarbeit.'
        }
      ],
      ausbildung: [
        {
          zeitraum: '2012 – 2018',
          beschreibung: `Studium der Medizin / Pflege,\nUniversität in ${cand.pais || 'Lateinamerika'}`
        }
      ],
      sprachen: [
        { sprache: 'Spanisch', niveau: 'Muttersprache' },
        { sprache: 'Deutsch', niveau: `Niveau ${cand.nivel_aleman || 'B2'}` }
      ]
    };
  },

  saveCV(id_candidato, cvData) {
    const db = this.get();
    const idx = db.candidatos.findIndex(c => c.id === id_candidato);
    if (idx !== -1) {
      db.candidatos[idx].cv_data = cvData;
      if (cvData.personal) {
        if (cvData.personal.vorname || cvData.personal.name) {
          db.candidatos[idx].nombre = `${cvData.personal.vorname || ''} ${cvData.personal.name || ''}`.trim() || db.candidatos[idx].nombre;
        }
        if (cvData.personal.beruf) {
          db.candidatos[idx].especialidad = cvData.personal.beruf;
        }
        if (cvData.personal.nationalitaet) {
          db.candidatos[idx].pais = cvData.personal.nationalitaet;
        }
      }
      if (Array.isArray(cvData.sprachen)) {
        const d = cvData.sprachen.find(s => s.sprache && s.sprache.toLowerCase().includes('deutsch'));
        if (d && d.niveau) {
          const match = d.niveau.match(/\b(A1|A2|B1|B2|C1|C2|FSP)\b/i);
          if (match) db.candidatos[idx].nivel_aleman = match[1].toUpperCase();
        }
      }

      // Asegurar documento en la bóveda
      const existingDocIdx = db.documentos.findIndex(doc => doc.id_candidato === id_candidato && doc.categoria === 'Curriculum Vitae');
      if (existingDocIdx !== -1) {
        db.documentos[existingDocIdx].estado = 'Aprobado';
        db.documentos[existingDocIdx].fecha = new Date().toISOString().split('T')[0];
      } else {
        db.documentos.push({
          id: 'doc-' + Date.now(),
          id_candidato,
          nombre: 'Lebenslauf_JN_Palabras.pdf',
          categoria: 'Curriculum Vitae',
          estado: 'Aprobado',
          tamano: '1.2 MB',
          fecha: new Date().toISOString().split('T')[0]
        });
      }
      this.save(db);
    }
    return cvData;
  },

  // Avisa a Asesores y Super Asesores de una solicitud enviada desde la web pública.
  async notificarNuevaSolicitudAsync(cand) {
    const usuarios = await this.getAllUsuariosAsync();
    const parseRoles = r => Array.isArray(r) ? r : (typeof r === 'string' ? (() => { try { return JSON.parse(r); } catch (e) { return [r]; } })() : []);
    const destinatarios = (usuarios || []).filter(u => parseRoles(u.roles).some(r => r === 'Asesor' || r === 'Super Asesor'));
    if (!destinatarios.length) return;
    const nombre = cand.nombre || cand.nombre_completo || 'Nuevo candidato';
    const pais = cand.pais || cand.pais_origen || '';
    const especialidad = cand.especialidad || cand.especialidad_medica || '';
    const ahora = new Date().toISOString();
    await store.asegurarEsquema();
    for (const u of destinatarios) {
      await store.notificaciones.insert({
        id_usuario_dest: u.id,
        tipo: 'Nuevo_Candidato',
        titulo: '📥 Nueva Solicitud de Aplicación Recibida',
        mensaje: `${nombre}${pais || especialidad ? ` (${[pais, especialidad].filter(Boolean).join(', ')})` : ''} completó la aplicación web. Pendiente llamada de 1er contacto y aceptación de solicitud.`,
        leida: false,
        fecha: ahora
      }, null);
    }
  },

  async createCandidatoAsync(data) {
    if (isPostgresConfigured()) {
      const ficha = { estado_proceso: 'Lead Nuevo', ...limpiarFicha(data), fecha_alta: new Date().toISOString().split('T')[0] };
      const col = candidatoAColumnas(ficha);
      const res = await query(`
        INSERT INTO candidatos (
          nombre_completo, correo, telefono, pais_origen, especialidad_medica, nivel_aleman_actual,
          estado_proceso, estado_homologacion, id_asesor, id_socio_referidor, notas_internas, foto_url,
          edad, puntaje_elegibilidad, respuestas_elegibilidad, id_usuario, datos, consentimiento_gdpr
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, TRUE)
        RETURNING *;
      `, [...col, JSON.stringify(ficha)]);
      const nuevo = filaACandidato(res.rows[0]);
      if (data.id_asesor) {
        this.addNotificacion({
          id_usuario_dest: data.id_asesor,
          tipo: 'Nuevo_Candidato',
          titulo: 'Nuevo candidato asignado',
          mensaje: `${data.nombre} (${data.pais}, ${data.especialidad}) ha sido asignado a tu cartera.`
        });
      }
      return nuevo;
    }
    return this.createCandidato(data);
  },

  createCandidato(data) {
    const db = this.get();
    const nuevo = { ...data, id: 'c-' + Date.now(), fecha_alta: new Date().toISOString().split('T')[0], consentimiento_gdpr: true };
    db.candidatos.push(nuevo);
    db.kpis.totalCandidatos = (db.kpis.totalCandidatos || 0) + 1;
    this.save(db);
    // Notificación al asesor asignado
    if (data.id_asesor) {
      this.addNotificacion({
        id_usuario_dest: data.id_asesor,
        tipo: 'Nuevo_Candidato',
        titulo: 'Nuevo candidato asignado',
        mensaje: `${data.nombre} (${data.pais}, ${data.especialidad}) ha sido asignado a tu cartera.`
      });
    }
    return nuevo;
  },
  
  async deleteCandidatoAsync(id) {
    if (isPostgresConfigured()) {
      try {
        await query('DELETE FROM candidatos WHERE id = $1;', [id]);
        return true;
      } catch (err) {
        console.error('⚠️ Error borrando en PostgreSQL deleteCandidatoAsync:', err.message);
        throw err;
      }
    }
    const db = this.get();
    db.candidatos = db.candidatos.filter(c => c.id !== id);
    this.save(db);
    return true;
  },

  // ── DOCUMENTOS ────────────────────────────────────────────────
  getDocumentos(id_candidato) {
    return this.get().documentos.filter(d => d.id_candidato === id_candidato);
  },

  updateDocumento(id, data) {
    const db = this.get();
    const idx = db.documentos.findIndex(d => d.id === id);
    if (idx !== -1) {
      db.documentos[idx] = { ...db.documentos[idx], ...data };
      // Notificación al candidato
      if (data.estado === 'Aprobado' || data.estado === 'Rechazado') {
        const doc = db.documentos[idx];
        const cand = db.candidatos.find(c => c.id === doc.id_candidato);
        if (cand && cand.id_usuario) {
          this.addNotificacion({
            id_usuario_dest: cand.id_usuario,
            tipo: data.estado === 'Aprobado' ? 'Documento_Aprobado' : 'Documento_Rechazado',
            titulo: `Documento ${data.estado.toLowerCase()}: ${doc.nombre}`,
            mensaje: data.estado === 'Rechazado'
              ? `Tu documento "${doc.nombre}" fue rechazado. Razón: ${data.comentario || 'Ver comentarios del asesor.'}`
              : `Tu documento "${doc.nombre}" fue aprobado exitosamente. ✅`
          }, db);
        }
      }
    }
    this.save(db);
  },

  addDocumento(data) {
    const db = this.get();
    const nuevo = { ...data, id: 'd-' + Date.now(), fecha: new Date().toISOString().split('T')[0], estado: 'Pendiente', comentario: '' };
    db.documentos.push(nuevo);
    // Notificación al asesor
    this.notificarAsesores({
      tipo: 'Nuevo_Candidato',
      titulo: 'Nuevo documento subido',
      mensaje: `Un candidato ha subido un nuevo documento: ${data.nombre}.`
    }, data.id_candidato || null, db);
    this.save(db);
    return nuevo;
  },

  // ── VACANTES ──────────────────────────────────────────────────
  getVacantes() { return this.get().vacantes; },

  getVacantesByEmpresa(id_empresa) { return this.get().vacantes.filter(v => v.id_empresa === id_empresa); },

  createVacante(data) {
    const db = this.get();
    const nueva = { ...data, id: 'v-' + Date.now(), fecha: new Date().toISOString().split('T')[0] };
    db.vacantes.push(nueva);
    db.kpis.vacantes_activas++;
    this.save(db);
    return nueva;
  },

  updateVacante(id, data) {
    const db = this.get();
    const idx = db.vacantes.findIndex(v => v.id === id);
    if (idx !== -1) db.vacantes[idx] = { ...db.vacantes[idx], ...data };
    this.save(db);
  },

  deleteVacante(id) {
    const db = this.get();
    db.vacantes = db.vacantes.filter(v => v.id !== id);
    db.kpis.vacantes_activas = Math.max(0, db.kpis.vacantes_activas - 1);
    this.save(db);
  },

  // ── EMPRESAS (B2B) ────────────────────────────────────────────
  getEmpresas() {
    return this.get().empresas || [];
  },

  async getEmpresasAsync() {
    if (isPostgresConfigured()) {
      try {
        const res = await query('SELECT * FROM empresas ORDER BY fecha_creacion DESC;');
        return res.rows;
      } catch (err) {
        console.warn('⚠️ Query error en PostgreSQL getEmpresasAsync:', err.message);
      }
    }
    return this.getEmpresas();
  },

  getEmpresaById(id) {
    return this.getEmpresas().find(e => e.id === id || e.id_usuario === id) || null;
  },

  async getEmpresaByIdAsync(id) {
    if (isPostgresConfigured() && id && IS_UUID_REGEX.test(id)) {
      try {
        const res = await query('SELECT * FROM empresas WHERE id = $1 LIMIT 1;', [id]);
        if (res.rows.length) return res.rows[0];
      } catch (err) {}
    }
    return this.getEmpresaById(id);
  },

  createEmpresa(data) {
    const db = this.get();
    if (!db.empresas) db.empresas = [];
    const nueva = {
      id: data.id || ('c-' + Date.now()),
      id_usuario: data.id_usuario || null,
      nombre_clinica: data.nombre_clinica || data.nombre || 'Clínica',
      tipo_centro: data.tipo_centro || data.tipo || 'Klinikum',
      region_alemania: data.region_alemania || data.region || 'Baden-Württemberg',
      ciudad: data.ciudad || 'Heidelberg',
      contacto_nombre: data.contacto_nombre || data.contacto || 'Contacto',
      contacto_cargo: data.contacto_cargo || 'Recursos Humanos',
      correo_contacto: data.correo_contacto || data.correo || '',
      telefono: data.telefono || '',
      numero_camas: data.numero_camas || null,
      plazas_solicitadas: data.plazas_solicitadas || 0,
      especialidades_requeridas: data.especialidades_requeridas || ['Enfermería General'],
      nivel_aleman_solicitado: data.nivel_aleman_solicitado || 'B2',
      etapa_b2b: data.etapa_b2b || 'Lead B2B Nuevo',
      alojamiento: data.alojamiento || '',
      notas: data.notas || '',
      historial_crm: data.historial_crm || [],
      activo: true,
      fecha_creacion: new Date().toISOString(),
      fecha_ultimo_contacto: new Date().toISOString()
    };
    db.empresas.unshift(nueva);
    this.save(db);
    return nueva;
  },

  async createEmpresaAsync(data) {
    return this.createEmpresa(data);
  },

  updateEmpresa(id, data) {
    const db = this.get();
    if (!db.empresas) db.empresas = [];
    const idx = db.empresas.findIndex(e => e.id === id || e.id_usuario === id);
    if (idx !== -1) {
      db.empresas[idx] = { ...db.empresas[idx], ...data, fecha_actualizacion: new Date().toISOString() };
      this.save(db);
      return db.empresas[idx];
    }
    return null;
  },

  async updateEmpresaAsync(id, data) {
    return this.updateEmpresa(id, data);
  },

  deleteEmpresa(id) {
    const db = this.get();
    if (!db.empresas) return false;
    db.empresas = db.empresas.filter(e => e.id !== id && e.id_usuario !== id);
    this.save(db);
    return true;
  },

  async deleteEmpresaAsync(id) {
    return this.deleteEmpresa(id);
  },

  // ── NOTIFICACIONES ────────────────────────────────────────────
  getNotificaciones(id_usuario) {
    return this.get().notificaciones
      .filter(n => n.id_usuario_dest === id_usuario)
      .sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
  },

  getNotifNoLeidas(id_usuario) {
    return this.getNotificaciones(id_usuario).filter(n => !n.leida).length;
  },

  // Avisos internos: al asesor del candidato o, si no tiene, a los Super Asesores.
  notificarAsesores(data, id_candidato = null, db = null) {
    const d = db || this.get();
    const cand = id_candidato ? (d.candidatos || []).find(c => c.id === id_candidato) : null;
    const ids = cand && cand.id_asesor
      ? [cand.id_asesor]
      : (d.usuarios || []).filter(u => (u.roles || []).includes('Super Asesor')).map(u => u.id);
    ids.forEach(id => this.addNotificacion({ ...data, id_usuario_dest: id }, d));
    if (!db) this.save(d);
  },

  // Las notificaciones viven en el almacén por registro (app_notificaciones), no en data.json.
  addNotificacion(data) {
    if (!data || !data.id_usuario_dest) return;
    store.asegurarEsquema()
      .then(() => store.notificaciones.insert({ ...data, leida: false, fecha: new Date().toISOString() }, null))
      .catch(err => console.warn('⚠️ No se pudo guardar la notificación:', err.message));
  },

  marcarTodasLeidas(id_usuario) {
    const db = this.get();
    db.notificaciones.forEach(n => { if (n.id_usuario_dest === id_usuario) n.leida = true; });
    this.save(db);
  },

  // ── GRUPOS Y CLASES ───────────────────────────────────────────
  getGrupos() { return this.get().grupos; },

  getGruposByProfesor(id_prof) { return this.get().grupos.filter(g => g.id_profesor === id_prof); },

  getInscripcionesByGrupo(id_grupo) {
    const db = this.get();
    return db.inscripciones
      .filter(i => i.id_grupo === id_grupo)
      .map(i => {
        const cand = db.candidatos.find(c => c.id === i.id_candidato);
        return { ...i, candidato: cand };
      });
  },

  updateInscripcion(id, data) {
    const db = this.get();
    const idx = db.inscripciones.findIndex(i => i.id === id);
    if (idx !== -1) db.inscripciones[idx] = { ...db.inscripciones[idx], ...data };
    this.save(db);
    if (data.en_riesgo !== undefined) {
      this.notificarAsesores({
        tipo: 'Alerta_Rendimiento',
        titulo: 'Alerta de rendimiento',
        mensaje: `Un alumno ha sido marcado en riesgo por el profesor.`
      }, (db.inscripciones[idx] || {}).id_candidato || null);
    }
  },

  // ── MATERIALES ────────────────────────────────────────────────
  getMateriales(id_grupo) { return this.get().materiales.filter(m => m.id_grupo === id_grupo); },

  addMaterial(data) {
    const db = this.get();
    const nuevo = { ...data, id: 'm-' + Date.now(), fecha: new Date().toISOString().split('T')[0] };
    db.materiales.push(nuevo);
    this.save(db);
    return nuevo;
  },

  // ── MATCHINGS ─────────────────────────────────────────────────
  getMatchings() { return this.get().matchings; },

  crearMatching(id_candidato, id_vacante) {
    const db = this.get();
    const cand = db.candidatos.find(c => c.id === id_candidato);
    const vac = db.vacantes.find(v => v.id === id_vacante);
    // Score simple basado en nivel de alemán y especialidad
    let score = 70;
    if (cand && vac) {
      const nivelMap = { A1:1,A2:2,B1:3,B2:4,C1:5,C2:6,FSP:6 };
      if ((nivelMap[cand.nivel_aleman] || 0) >= (nivelMap[vac.nivel_aleman] || 0)) score += 15;
      if (cand.especialidad === vac.especialidad) score += 15;
    }
    const nuevo = {
      id: 'match-' + Date.now(),
      id_candidato, id_vacante,
      puntuacion: score,
      estado: 'Sugerido',
      fecha: new Date().toISOString().split('T')[0]
    };
    db.matchings.push(nuevo);
    this.save(db);
    return nuevo;
  },

  // ── SOCIOS ────────────────────────────────────────────────────
  getSocios() { return this.get().socios; },
  getSocioByUsuario(id_usuario) { return this.get().socios.find(s => s.id_usuario === id_usuario); },
  getComisionesBySocio(id_socio) { return this.get().comisiones.filter(c => c.id_socio === id_socio); },

  // ── NOTAS ─────────────────────────────────────────────────────
  getNotas(id_candidato) { return this.get().notas.filter(n => n.id_candidato === id_candidato).sort((a,b) => new Date(b.fecha)-new Date(a.fecha)); },

  addNota(data) {
    const db = this.get();
    const nueva = { ...data, id: 'n-' + Date.now(), fecha: new Date().toISOString().split('T')[0] };
    db.notas.push(nueva);
    this.save(db);
    return nueva;
  },

  // ── ENTREVISTAS ───────────────────────────────────────────────
  getEntrevistas() { return this.get().entrevistas; },

  addEntrevista(data) {
    const db = this.get();
    const nueva = { ...data, id: 'ent-' + Date.now() };
    db.entrevistas.push(nueva);
    // Notificaciones cruzadas
    if (data.id_usuario_candidato) this.addNotificacion({ id_usuario_dest: data.id_usuario_candidato, tipo: 'Entrevista_Agendada', titulo: 'Entrevista agendada', mensaje: `Tienes una entrevista agendada con ${data.empresa} para el ${new Date(data.fecha_propuesta).toLocaleDateString('es-ES')}.` }, db);
    if (data.id_usuario_empresa) this.addNotificacion({ id_usuario_dest: data.id_usuario_empresa, tipo: 'Entrevista_Agendada', titulo: 'Entrevista confirmada', mensaje: `Entrevista con candidato confirmada para el ${new Date(data.fecha_propuesta).toLocaleDateString('es-ES')}.` }, db);
    this.save(db);
    return nueva;
  },

  // ── KPIs ──────────────────────────────────────────────────────
  getKpis() { return this.get().kpis; }
};

module.exports = DB;
