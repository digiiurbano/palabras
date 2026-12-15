/**
 * JN PALABRAS - DATABASE SERVICE (PostgreSQL + In-Memory Fallback)
 * Gestiona la persistencia relacional en PostgreSQL y fallback local para desarrollo.
 */

const { isPostgresConfigured, query } = require('./db/pool');
const fs = require('fs');
const path = require('path');

let memoryDB = null;
const dbFilePath = path.join(__dirname, 'db', 'data.json');

const IS_UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LEGACY_USER_MAP = {
  'u-admin-001': 'a0000000-0000-0000-0000-000000000001',
  'u-super-001': 'a0000000-0000-0000-0000-000000000007',
  'u-asesor-001': 'a0000000-0000-0000-0000-000000000002',
  'u-prof-001': 'a0000000-0000-0000-0000-000000000003',
  'u-cand-001': 'a0000000-0000-0000-0000-000000000004',
  'u-emp-001': 'a0000000-0000-0000-0000-000000000005',
  'u-socio-001': 'a0000000-0000-0000-0000-000000000006'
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
    },
    {
      "id": "u-super-001",
      "nombre": "Mariana Vega (Super Asesora)",
      "roles": ["Super Asesor"],
      "correo": "superasesor@jnpalabras.com",
      "avatar": "MV",
      "activo": true,
      "fecha_creacion": "2024-02-01"
    },
    {
      "id": "u-asesor-001",
      "nombre": "Carlos Martínez",
      "roles": ["Asesor"],
      "correo": "asesor@jnpalabras.com",
      "avatar": "CM",
      "activo": true,
      "fecha_creacion": "2024-02-10"
    },
    {
      "id": "u-prof-001",
      "nombre": "Dra. Elena Weber",
      "roles": ["Profesor"],
      "correo": "profesor@jnpalabras.com",
      "avatar": "EW",
      "activo": true,
      "fecha_creacion": "2024-02-20"
    },
    {
      "id": "u-cand-001",
      "nombre": "Dr. Javier Torres",
      "roles": ["Candidato"],
      "correo": "candidato@jnpalabras.com",
      "avatar": "JT",
      "activo": true,
      "fecha_creacion": "2024-03-05"
    },
    {
      "id": "u-emp-001",
      "nombre": "Klinikum Stuttgart",
      "roles": ["Empresa"],
      "correo": "empresa@jnpalabras.com",
      "avatar": "KS",
      "activo": true,
      "fecha_creacion": "2024-01-20"
    },
    {
      "id": "u-socio-001",
      "nombre": "Laura Rodríguez (MediLink)",
      "roles": ["Socio"],
      "correo": "socio@jnpalabras.com",
      "avatar": "LR",
      "activo": true,
      "fecha_creacion": "2024-03-01"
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

  async getAsync() {
    const db = this.get();
    if (isPostgresConfigured()) {
      try {
        const usersRes = await query('SELECT id, nombre, correo, roles, avatar_url AS avatar, activo, fecha_creacion FROM usuarios;');
        const candRes = await query('SELECT * FROM candidatos;');
        const empRes = await query('SELECT * FROM empresas;');
        const vacRes = await query('SELECT * FROM vacantes;');
        
        return {
          ...db,
          usuarios: (usersRes.rows && usersRes.rows.length) ? usersRes.rows : db.usuarios,
          candidatos: candRes.rows.length ? candRes.rows : db.candidatos,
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
        const res = await query(`
          SELECT 
            id, id_usuario, nombre_completo AS nombre, pais_origen AS pais, 
            especialidad_medica AS especialidad, nivel_aleman_actual AS nivel_aleman,
            estado_proceso, estado_homologacion, id_socio_referidor AS id_socio,
            foto_url AS foto, anos_experiencia AS anos_exp,
            consentimiento_gdpr, fecha_creacion AS fecha_alta
          FROM candidatos 
          ORDER BY fecha_creacion DESC;
        `);
        return res.rows;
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
        if (res.rows.length > 0) return res.rows[0];
      } catch (err) {
        console.warn('⚠️ Query error en PostgreSQL getCandidatoByIdAsync:', err.message);
      }
    }
    return this.getCandidatoById(id);
  },

  getCandidatoById(id) { return this.get().candidatos.find(c => c.id === id); },

  async getCandidatosByEstadoAsync(estado) {
    if (isPostgresConfigured()) {
      try {
        const res = await query('SELECT * FROM candidatos WHERE estado_proceso = $1;', [estado]);
        return res.rows;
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
        const res = await query('SELECT * FROM candidatos WHERE id_socio = $1;', [id_socio]);
        return res.rows;
      } catch (err) {
        console.warn('⚠️ Query error en PostgreSQL getCandidatosBySocioAsync:', err.message);
      }
    }
    return this.getCandidatosBySocio(id_socio);
  },

  getCandidatosBySocio(id_socio) { return this.get().candidatos.filter(c => c.id_socio === id_socio); },

  async updateCandidatoAsync(id, data) {
    if (isPostgresConfigured() && id && IS_UUID_REGEX.test(id)) {
      try {
        const res = await query(`
          UPDATE candidatos 
          SET nombre_completo = COALESCE($1, nombre_completo),
              correo = COALESCE($2, correo),
              telefono = COALESCE($3, telefono),
              pais_origen = COALESCE($4, pais_origen),
              especialidad_medica = COALESCE($5, especialidad_medica),
              nivel_aleman_actual = COALESCE($6, nivel_aleman_actual),
              estado_proceso = COALESCE($7, estado_proceso),
              id_asesor = COALESCE($8, id_asesor),
              id_socio_referidor = COALESCE($9, id_socio_referidor),
              notas_internas = COALESCE($10, notas_internas),
              foto_url = COALESCE($11, foto_url),
              edad = COALESCE($12, edad),
              puntaje_elegibilidad = COALESCE($13, puntaje_elegibilidad),
              respuestas_elegibilidad = COALESCE($14, respuestas_elegibilidad)
          WHERE id = $15
          RETURNING *;
        `, [
          data.nombre, data.correo, data.telefono, data.pais, 
          data.especialidad, data.nivel_aleman, data.estado_proceso, 
          data.id_asesor && IS_UUID_REGEX.test(data.id_asesor) ? data.id_asesor : null, 
          data.id_socio && IS_UUID_REGEX.test(data.id_socio) ? data.id_socio : null, 
          data.comentarios_asesor || data.notas_internas, 
          data.foto, data.edad, data.puntaje_elegibilidad, 
          data.respuestas_elegibilidad ? JSON.stringify(data.respuestas_elegibilidad) : null, id
        ]);
        if (res.rows.length > 0) return res.rows[0];
      } catch (err) {
        console.warn('⚠️ Error actualizando en PostgreSQL updateCandidatoAsync, aplicando fallback:', err.message);
      }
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
    const db = this.get();
    if (!Array.isArray(db.notificaciones)) db.notificaciones = [];
    const nombre = cand.nombre || cand.nombre_completo || 'Nuevo candidato';
    const pais = cand.pais || cand.pais_origen || '';
    const especialidad = cand.especialidad || cand.especialidad_medica || '';
    const ahora = new Date().toISOString();
    destinatarios.forEach((u, i) => {
      db.notificaciones.push({
        id: `notif-${Date.now()}-${i}`,
        id_usuario_dest: u.id,
        tipo: 'Nuevo_Candidato',
        titulo: '📥 Nueva Solicitud de Aplicación Recibida',
        mensaje: `${nombre}${pais || especialidad ? ` (${[pais, especialidad].filter(Boolean).join(', ')})` : ''} completó la aplicación web. Pendiente llamada de 1er contacto y aceptación de solicitud.`,
        leida: false,
        fecha: ahora
      });
    });
    this.save(db);
  },

  async createCandidatoAsync(data) {
    if (isPostgresConfigured()) {
      try {
        const res = await query(`
          INSERT INTO candidatos (
            id_usuario, nombre_completo, correo, telefono, pais_origen, 
            especialidad_medica, nivel_aleman_actual, estado_proceso,
            edad, puntaje_elegibilidad, respuestas_elegibilidad,
            notas_internas, id_asesor, id_socio_referidor
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
          RETURNING *;
        `, [
          data.id_usuario || null, data.nombre, data.correo || null, data.telefono || null, data.pais,
          data.especialidad, data.nivel_aleman, data.estado_proceso || 'Lead_Nuevo',
          data.edad ? parseInt(data.edad, 10) : null, data.puntaje_elegibilidad || null, data.respuestas_elegibilidad ? JSON.stringify(data.respuestas_elegibilidad) : null,
          data.notas_internas || null, data.id_asesor || null, data.id_socio || null
        ]);
        
        // Actualizar KPIs si es posible (en PostgreSQL sería una consulta aparte o se calcula)
        
        // Notificación al Super Asesor y/o Asesor asignado
        this.addNotificacion({
          id_usuario_dest: 'u-super-001',
          tipo: 'Nuevo_Candidato',
          titulo: '📥 Nuevo Lead Recibido',
          mensaje: `${data.nombre} (${data.pais || 'Origen'}, ${data.especialidad || 'General'}) ha ingresado como nuevo lead para ser designado.`
        });
        if (data.id_asesor && data.id_asesor !== 'u-super-001') {
          this.addNotificacion({
            id_usuario_dest: data.id_asesor,
            tipo: 'Nuevo_Candidato',
            titulo: 'Nuevo candidato asignado',
            mensaje: `${data.nombre} (${data.pais}, ${data.especialidad}) ha sido asignado a tu cartera.`
          });
        }
        
        return res.rows[0];
      } catch (err) {
        console.error('⚠️ Error insertando en PostgreSQL createCandidatoAsync:', err.message);
        throw err;
      }
    }
    return this.createCandidato(data);
  },

  createCandidato(data) {
    const db = this.get();
    const nuevo = { ...data, id: 'c-' + Date.now(), fecha_alta: new Date().toISOString().split('T')[0], consentimiento_gdpr: true };
    db.candidatos.push(nuevo);
    db.kpis.totalCandidatos = (db.kpis.totalCandidatos || 0) + 1;
    this.save(db);
    // Notificación al Super Asesor y/o Asesor asignado
    this.addNotificacion({
      id_usuario_dest: 'u-super-001',
      tipo: 'Nuevo_Candidato',
      titulo: '📥 Nuevo Lead Recibido',
      mensaje: `${data.nombre} (${data.pais || 'Origen'}, ${data.especialidad || 'General'}) ha ingresado como nuevo lead para ser designado.`
    });
    if (data.id_asesor && data.id_asesor !== 'u-super-001') {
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
    this.addNotificacion({
      id_usuario_dest: 'u-asesor-001',
      tipo: 'Nuevo_Candidato',
      titulo: 'Nuevo documento subido',
      mensaje: `Un candidato ha subido un nuevo documento: ${data.nombre}.`
    }, db);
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

  addNotificacion(data, db = null) {
    const d = db || this.get();
    const nueva = {
      ...data,
      id: 'notif-' + Date.now(),
      leida: false,
      fecha: new Date().toISOString()
    };
    d.notificaciones.push(nueva);
    if (!db) this.save(d);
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
      this.addNotificacion({
        id_usuario_dest: 'u-asesor-001',
        tipo: 'Alerta_Rendimiento',
        titulo: 'Alerta de rendimiento',
        mensaje: `Un alumno ha sido marcado en riesgo por el profesor.`
      });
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
    this.addNotificacion({ id_usuario_dest: 'u-cand-001', tipo: 'Entrevista_Agendada', titulo: 'Entrevista agendada', mensaje: `Tienes una entrevista agendada con ${data.empresa} para el ${new Date(data.fecha_propuesta).toLocaleDateString('es-ES')}.` }, db);
    this.addNotificacion({ id_usuario_dest: 'u-emp-001', tipo: 'Entrevista_Agendada', titulo: 'Entrevista confirmada', mensaje: `Entrevista con candidato confirmada para el ${new Date(data.fecha_propuesta).toLocaleDateString('es-ES')}.` }, db);
    this.save(db);
    return nueva;
  },

  // ── KPIs ──────────────────────────────────────────────────────
  getKpis() { return this.get().kpis; }
};

module.exports = DB;
