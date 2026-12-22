
// URL del backend: usa localhost en desarrollo y Render en producción
const OFFICIAL_BACKEND_URL = 'https://jn-palabras-backend.onrender.com';
let apiUrl = OFFICIAL_BACKEND_URL;

if (typeof window !== 'undefined') {
  const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  if (isLocal) {
    apiUrl = 'http://localhost:3000';
  } else {
    // Limpieza de URLs de backend obsoletas o inexistentes (e.g. palabras-vyn1)
    const storedUrl = localStorage.getItem('jnp_api_url');
    if (storedUrl && storedUrl.includes('palabras-vyn1.onrender.com')) {
      localStorage.removeItem('jnp_api_url');
    }

    if (window.VITE_API_URL && window.VITE_API_URL !== 'undefined' && !window.VITE_API_URL.includes('palabras-vyn1.onrender.com')) {
      apiUrl = window.VITE_API_URL;
    } else {
      const validStoredUrl = localStorage.getItem('jnp_api_url');
      apiUrl = (validStoredUrl && !validStoredUrl.includes('palabras-vyn1.onrender.com')) ? validStoredUrl : OFFICIAL_BACKEND_URL;
    }
  }
}
const API_URL = apiUrl;

// ── AUTENTICACIÓN: añade el token de sesión a todas las llamadas al backend ──
const SESSION_KEY = 'jnpalabras_session';
function getAuthToken() {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    return s && s.token ? s.token : null;
  } catch (e) { return null; }
}
(function instalarFetchConToken() {
  if (typeof window === 'undefined' || !window.fetch) return;
  const nativeFetch = window.fetch.bind(window);
  let cerrandoSesion = false;
  window.fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (!API_URL || !url.startsWith(API_URL)) return nativeFetch(input, init);

    const token = getAuthToken();
    const headers = new Headers(init.headers || (typeof input !== 'string' && input.headers) || {});
    if (token && !headers.has('Authorization')) headers.set('Authorization', 'Bearer ' + token);
    const res = await nativeFetch(input, { ...init, headers });

    // Sesión caducada o inválida: cerrar sesión y volver al login.
    if (res.status === 401 && token && !url.includes('/api/auth/login') && !cerrandoSesion) {
      cerrandoSesion = true;
      try {
        localStorage.removeItem(SESSION_KEY);
        localStorage.removeItem('jnp_local_db_v2');
        localStorage.removeItem('jnp_sync_v1');
        localStorage.removeItem('jnp_current_view');
        localStorage.removeItem('jnp_current_sidebar');
      } catch (e) { }
      alert('Tu sesión ha caducado. Por favor, inicia sesión de nuevo.');
      window.location.hash = '#login';
      window.location.reload();
    }
    return res;
  };
})();


const OFFICIAL_USERS = [
  {
    id: 'a0000000-0000-0000-0000-000000000001', nombre: 'Admin JN Palabras', roles: ['Admin'],
    correo: 'admin@jnpalabras.com',
    avatar: 'AJ', activo: true, fecha_creacion: '2024-01-15'
  },
  {
    id: 'd973ef09-e8ea-4181-9919-5e9393c221e7', nombre: 'Jonathan Urbano', roles: ['Super Asesor', 'Asesor', 'Profesor'],
    correo: 'jonathanpk97@gmail.com',
    avatar: 'JU', activo: true, fecha_creacion: '2026-09-28'
  },
  {
    id: 'u-jose-wiechens', nombre: 'Jose Wiechens', roles: ['Super Asesor', 'Asesor', 'Profesor'],
    correo: 'jose.wiechens@jnpalabras.com',
    avatar: 'JW', activo: true, fecha_creacion: '2026-09-29'
  }
];

const DB_STORAGE_KEY = 'jnp_local_db_v2';

// ── GUARDADO POR REGISTRO ───────────────────────────────────────
// Estas colecciones ya no viajan dentro del estado completo (POST /api/db): cada registro
// nuevo, editado o borrado se envía a su endpoint con su número de versión, así que dos
// personas trabajando a la vez no se pisan. Ver backend/routes/registros.js.
const SYNC_KEY = 'jnp_sync_v1';
const SYNC_COLLECTIONS = ['notas', 'notificaciones', 'documentos', 'grupos', 'inscripciones',
  'calificaciones', 'materiales', 'matchings', 'entrevistas', 'socios', 'comisiones'];
const STAFF_LECTORES_NOTAS = ['Admin', 'Super Asesor', 'Asesor', 'Profesor'];
const MIGRAR_NOTIFS_DIAS = 30;

function getSessionUser() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { return null; }
}
function syncRecordUrl(col, id) {
  const eid = encodeURIComponent(id);
  if (col === 'notas') return id ? `${API_URL}/api/notas/${eid}` : `${API_URL}/api/notas`;
  if (col === 'notificaciones') return id ? `${API_URL}/api/notificaciones/${eid}` : `${API_URL}/api/notificaciones`;
  return `${API_URL}/api/colecciones/${col}/${eid}`;
}
function sinMeta(r) {
  const { version, creado_por, actualizado_en, ...rest } = r || {};
  return JSON.stringify(rest);
}
async function syncFetch(url, method, body) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  let json = null;
  try { json = await res.json(); } catch (e) { }
  return { status: res.status, ok: res.ok, json };
}

const DB = {
  data: null,

  async init(forceRefresh = false) {
    // Si ya tenemos datos en memoria y no es forzado, retorno inmediato en 0ms
    if (this.data && !forceRefresh) {
      return this.data;
    }

    // Carga síncrona desde respaldo local para disponibilidad inmediata
    const DEMO_CANDIDATE_IDS = ['cand-001', 'cand-002', 'cand-003', 'cand-004', 'cand-005', 'cand-006', 'cand-007', 'cand-008', 'cand-009', 'c-1790184385853'];
    if (!this.data) {
      try {
        const stored = localStorage.getItem(DB_STORAGE_KEY);
        if (stored) {
          this.data = JSON.parse(stored);
          if (this.data && Array.isArray(this.data.candidatos)) {
            this.data.candidatos = this.data.candidatos.filter(c => c && c.id && !DEMO_CANDIDATE_IDS.includes(c.id));
          }
        }
      } catch (e) { }
    }

    if (!this.data) {
      this.data = JSON.parse(JSON.stringify(INITIAL_DATA));
    }

    if (API_URL) {
      // Antes de recargar, enviar lo que quede pendiente para no perderlo.
      if (this._snap && getAuthToken()) {
        try { await this._sync(); } catch (e) { }
      }
      const localAntes = this.data;
      try {
        const res = await fetch(`${API_URL}/api/db?t=${Date.now()}`);
        if (res.ok) {
          const remote = await res.json();
          if (remote && typeof remote === 'object') {
            const remoteUsers = Array.isArray(remote.usuarios) ? remote.usuarios : [];
            const sanitizedUsers = remoteUsers.map(u => ({
              ...u,
              roles: typeof u.roles === 'string' ? JSON.parse(u.roles) : (Array.isArray(u.roles) ? u.roles : ['Candidato']),
              avatar: u.avatar || (u.nombre ? u.nombre.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() : 'U')
            }));

            // Actualizar roles/contraseñas de los usuarios existentes si corresponden
            sanitizedUsers.forEach(u => {
              const offUser = OFFICIAL_USERS.find(o => o.correo && o.correo.toLowerCase() === u.correo?.toLowerCase());
              if (offUser) {
                if (!u.roles || u.roles.length === 0) u.roles = offUser.roles;
              }
            });

            // Si no hay usuarios remotos, usar la base oficial inicial
            const finalUsers = sanitizedUsers.length > 0 ? sanitizedUsers : [...OFFICIAL_USERS];

            // Saneamiento de vacantes remotas para asegurar los 7 puestos oficiales de JN Palabras
            const officialTemplate = (typeof OFFICIAL_STELLENPORTAL_VACANTES !== 'undefined') ? OFFICIAL_STELLENPORTAL_VACANTES : [];
            let remoteVacantes = Array.isArray(remote.vacantes) ? remote.vacantes : [];
            const legacyIds = ['7913ea4d-132d-49d5-ae1f-4e98a0c37ea4', 'a0a0de72-e257-4d29-acf4-9f93a2ec7959', '1f228dac-624e-4640-ad49-3a9b8e3d7887'];
            const customVacs = remoteVacantes.filter(v => v && !legacyIds.includes(v.id) && !v.id?.startsWith('vac-'));
            const finalVacantes = [...JSON.parse(JSON.stringify(officialTemplate)), ...customVacs];

            // Saneamiento de candidatos: en producción NUNCA se inyectan ni re-siembran candidatos demo
            const deletedIds = Array.isArray(remote._deleted_candidatos) ? remote._deleted_candidatos : [];
            let remoteCandidatos = Array.isArray(remote.candidatos) ? remote.candidatos : [];
            const finalCandidatos = remoteCandidatos.filter(c => {
              if (!c || !c.nombre) return false;
              if (DEMO_CANDIDATE_IDS.includes(c.id)) return false;
              if (deletedIds.includes(c.id)) return false;
              return true;
            });

            // Saneamiento de notas: purgar notas que referencien candidatos demo
            let remoteNotas = Array.isArray(remote.notas) ? remote.notas : [];
            const finalNotas = remoteNotas.filter(n => !n.id_candidato || !DEMO_CANDIDATE_IDS.includes(n.id_candidato));

            this.data = {
              ...INITIAL_DATA,
              ...remote,
              usuarios: finalUsers,
              vacantes: finalVacantes,
              candidatos: finalCandidatos,
              notas: finalNotas
            };

            if (!remote._public && getAuthToken()) {
              this._reconciliar(remote, localAntes);
            }

            try {
              localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(this.data));
            } catch (e) { }
            return this.data;
          }
        }
      } catch (e) {
        console.warn("⚠️ Backend online no alcanzable en DB.init, usando respaldo local:", e);
      }
    }

    return this.data;
  },

  get() {
    if (!this.data) {
      try {
        const stored = localStorage.getItem(DB_STORAGE_KEY);
        if (stored) {
          this.data = JSON.parse(stored);
        }
      } catch (e) { }
    }
    if (!this.data) {
      this.data = JSON.parse(JSON.stringify(INITIAL_DATA));
    }
    return this.data;
  },

  save(data) {
    if (!data) return;
    this.data = data;
    try {
      localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(data));
    } catch (e) { }

    // Ya no se envía el estado completo: solo los registros que cambiaron (ver _sync).
    // Sin sesión, o con el estado público reducido, nunca se escribe en el servidor.
    if (API_URL && getAuthToken() && !data._public && this._snap) {
      clearTimeout(this._syncTimer);
      this._syncTimer = setTimeout(() => {
        this._sync().catch(e => console.warn('Modo offline: cambio guardado localmente', e));
      }, 150);
    }
  },

  // Tras cargar del servidor: el servidor manda; lo local que nunca llegó a subirse se conserva
  // para enviarlo (así se recuperan notas guardadas solo en este navegador).
  _reconciliar(remote, localAntes) {
    const user = getSessionUser() || {};
    const roles = Array.isArray(user.roles) ? user.roles : [];
    let conocidos = {};
    try {
      const st = JSON.parse(localStorage.getItem(SYNC_KEY) || 'null');
      if (st && st.usuario === user.id) conocidos = st.ids || {};
    } catch (e) { }
    const limiteNotifs = Date.now() - MIGRAR_NOTIFS_DIAS * 864e5;
    this._snap = {};
    SYNC_COLLECTIONS.forEach(col => {
      const remotos = (Array.isArray(remote[col]) ? remote[col] : []).filter(r => r && r.id);
      const idsRemotos = new Set(remotos.map(r => r.id));
      const yaSubidos = new Set(conocidos[col] || []);
      const pendientes = ((localAntes && Array.isArray(localAntes[col])) ? localAntes[col] : []).filter(r => {
        if (!r || !r.id || idsRemotos.has(r.id) || yaSubidos.has(r.id)) return false; // ya subido o borrado por otro
        if (col === 'notas' && !roles.some(x => STAFF_LECTORES_NOTAS.includes(x))) return r.autor === user.nombre;
        if (col === 'notificaciones') return r.id_usuario_dest === user.id || new Date(r.fecha).getTime() > limiteNotifs;
        return true;
      });
      const snap = {};
      remotos.forEach(r => { snap[r.id] = JSON.parse(JSON.stringify(r)); });
      this._snap[col] = snap;
      let lista = [...remotos, ...pendientes];
      if (col === 'notas') lista = lista.filter(n => !this.data.notas || this.data.notas.some(x => x.id === n.id) || pendientes.includes(n));
      this.data[col] = lista;
    });
    this._guardarConocidos();
    if (SYNC_COLLECTIONS.some(c => this.data[c].some(r => !this._snap[c][r.id]))) {
      setTimeout(() => this._sync().catch(() => { }), 0);
    }
  },

  _guardarConocidos() {
    const user = getSessionUser() || {};
    const ids = {};
    SYNC_COLLECTIONS.forEach(c => { ids[c] = Object.keys((this._snap || {})[c] || {}); });
    try { localStorage.setItem(SYNC_KEY, JSON.stringify({ usuario: user.id, ids })); } catch (e) { }
  },

  // Envía al servidor solo los registros creados, editados o borrados desde la última sincronización.
  async _sync() {
    if (!this._snap || !this.data || !API_URL || !getAuthToken()) return;
    if (this._syncEnCurso) { this._syncOtraVez = true; return this._syncEnCurso; }
    this._syncEnCurso = (async () => {
      do {
        this._syncOtraVez = false;
        for (const col of SYNC_COLLECTIONS) await this._syncColeccion(col);
      } while (this._syncOtraVez);
      this._guardarConocidos();
      try { localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(this.data)); } catch (e) { }
    })();
    try { await this._syncEnCurso; } finally { this._syncEnCurso = null; }
  },

  async _syncColeccion(col) {
    const user = getSessionUser() || {};
    const snap = this._snap[col] || (this._snap[col] = {});
    if (!Array.isArray(this.data[col])) this.data[col] = [];
    const lista = this.data[col];
    const reemplazar = (id, nuevo) => {
      const arr = this.data[col];
      const i = arr.findIndex(r => r && r.id === id);
      if (nuevo) { if (i !== -1) arr[i] = nuevo; else arr.push(nuevo); } else if (i !== -1) arr.splice(i, 1);
    };
    const enLista = new Set();

    for (const rec of [...lista]) {
      if (!rec || !rec.id) continue;
      enLista.add(rec.id);
      const previo = snap[rec.id];
      let r;
      try {
        if (!previo) {
          // Alta
          if (col === 'notificaciones') {
            r = await syncFetch(syncRecordUrl(col), 'POST', rec);
            if (r.ok && r.json && r.json.id_usuario_dest !== user.id) { reemplazar(rec.id, null); continue; } // ya entregada
            if (r.ok && rec.leida && r.json) r = await syncFetch(syncRecordUrl(col, rec.id), 'PATCH', { leida: true });
          } else if (col === 'notas') {
            r = await syncFetch(syncRecordUrl(col), 'POST', rec);
          } else {
            r = await syncFetch(syncRecordUrl(col, rec.id), 'PUT', rec);
          }
        } else if (sinMeta(rec) !== sinMeta(previo)) {
          // Edición, con la versión que teníamos: el servidor rechaza (409) si otro la cambió.
          if (col === 'notificaciones') {
            if (Boolean(rec.leida) === Boolean(previo.leida)) { reemplazar(rec.id, JSON.parse(JSON.stringify(previo))); continue; }
            r = await syncFetch(syncRecordUrl(col, rec.id), 'PATCH', { leida: Boolean(rec.leida) });
          } else {
            r = await syncFetch(syncRecordUrl(col, rec.id), 'PUT', { ...rec, version: previo.version });
          }
        } else continue;
      } catch (e) {
        continue; // sin conexión: se reintenta en el próximo guardado
      }
      if (r.ok && r.json && r.json.id) {
        snap[rec.id] = JSON.parse(JSON.stringify(r.json));
        reemplazar(rec.id, r.json);
      } else if (r.status === 409 && r.json && r.json.actual) {
        console.warn(`⚠️ ${col}/${rec.id} fue modificado por otra persona: se muestra su versión.`);
        snap[rec.id] = JSON.parse(JSON.stringify(r.json.actual));
        reemplazar(rec.id, r.json.actual);
      } else if (r.status === 403 || r.status === 404) {
        if (previo && r.status === 403) reemplazar(rec.id, JSON.parse(JSON.stringify(previo)));
        else if (r.status === 404 && previo) { delete snap[rec.id]; reemplazar(rec.id, null); }
        else reemplazar(rec.id, null);
        console.warn(`⚠️ ${col}/${rec.id}: el servidor rechazó el cambio (${r.status}).`);
      }
      // 5xx u otros: se deja pendiente para reintentar.
    }

    // Bajas
    for (const id of Object.keys(snap)) {
      if (enLista.has(id)) continue;
      try {
        const r = await syncFetch(syncRecordUrl(col, id), 'DELETE');
        if (r.ok || r.status === 404) delete snap[id];
        else if (r.status === 403) { reemplazar(id, JSON.parse(JSON.stringify(snap[id]))); console.warn(`⚠️ ${col}/${id}: sin permiso para borrar.`); }
      } catch (e) { }
    }
  },

  reset() {
    this.data = JSON.parse(JSON.stringify(INITIAL_DATA));
    try {
      localStorage.removeItem(DB_STORAGE_KEY);
    } catch (e) { }
    if (API_URL) {
      fetch(`${API_URL}/api/reset`, { method: 'POST' })
        .then(() => window.location.reload())
        .catch(() => window.location.reload());
    } else {
      window.location.reload();
    }
  },

  // ── USUARIOS ──────────────────────────────────────────────────
  getUsuarios() {
    const list = this.get().usuarios;
    return (Array.isArray(list) && list.length > 0) ? list : OFFICIAL_USERS;
  },

  async findUsuario(correo, contrasena) {
    const cleanEmail = (correo || '').trim().toLowerCase();
    const cleanPass = (contrasena || '').trim();
    if (!cleanEmail || !cleanPass) return null;

    // La validación de credenciales se hace SOLO en el backend: el navegador no guarda contraseñas.
    if (!API_URL) return null;
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);
      const res = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ correo: cleanEmail, contrasena: cleanPass }),
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      if (res.ok) {
        const user = await res.json();
        if (user && user.id) {
          if (typeof user.roles === 'string') {
            try { user.roles = JSON.parse(user.roles); } catch (e) { user.roles = [user.roles]; }
          }
          return user;
        }
      }
    } catch (e) {
      console.warn('No se pudo contactar con el servidor de autenticación:', e.message);
    }
    return null;
  },

  async findUsuarioById(id) {
    if (API_URL) {
      try {
        const res = await fetch(`${API_URL}/api/users/${id}`);
        if (res.ok) {
          return await res.json();
        }
      } catch (e) { }
    }

    const list = await this.getUsuarios();
    let user = list.find(u => u.id === id);
    if (!user) {
      user = OFFICIAL_USERS.find(u => u.id === id);
    }
    return user;
  },

  async createUsuario(data) {
    const db = this.get();
    if (!db.usuarios) db.usuarios = [...OFFICIAL_USERS];

    const localUser = {
      ...data,
      id: data.id || ('u-' + Date.now()),
      fecha_creacion: data.fecha_creacion || new Date().toISOString(),
      activo: true,
      avatar: data.avatar || (data.nombre ? data.nombre.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() : 'U')
    };

    // 1. Persistencia local inmediata (sin la contraseña: solo se envía al backend)
    const { contrasena: _pw, ...localCopy } = localUser;
    const existingIdx = db.usuarios.findIndex(u => u.correo && u.correo.toLowerCase() === localUser.correo.toLowerCase());
    if (existingIdx !== -1) {
      db.usuarios[existingIdx] = { ...db.usuarios[existingIdx], ...localCopy };
    } else {
      db.usuarios.unshift(localCopy);
    }
    this.save(db);

    // 2. Sincronización con el servidor online
    if (API_URL) {
      try {
        const res = await fetch(`${API_URL}/api/users`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(localUser)
        });
        if (res.ok) {
          const remoteUser = await res.json();
          if (remoteUser && remoteUser.id) {
            const idx = db.usuarios.findIndex(u => u.correo && u.correo.toLowerCase() === localUser.correo.toLowerCase());
            if (idx !== -1) {
              const { _correo_acceso, ...remoteSinMeta } = remoteUser;
              db.usuarios[idx] = { ...db.usuarios[idx], ...remoteSinMeta };
              this.save(db);
            }
            return remoteUser;
          }
        }
      } catch (e) {
        console.warn("Aviso de red: usuario guardado en almacenamiento persistente local:", e);
      }
    }

    return localCopy;
  },

  async updateUsuario(id, data) {
    let editado = null;
    if (API_URL) {
      try {
        const res = await fetch(`${API_URL}/api/users/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data)
        });
        if (res.ok) {
          editado = await res.json();
          await this.init(true);
          return editado;
        }
      } catch (e) {
        console.warn("Fallo al actualizar usuario en backend online");
      }
    }

    const db = this.get();
    if (!db.usuarios) db.usuarios = [...OFFICIAL_USERS];
    const idx = db.usuarios.findIndex(u => u.id === id || (data && data.correo && u.correo && u.correo.toLowerCase() === data.correo.toLowerCase()));
    if (idx !== -1) {
      const { contrasena: _pw, ...dataSinPass } = data || {};
      db.usuarios[idx] = editado ? { ...db.usuarios[idx], ...editado } : { ...db.usuarios[idx], ...dataSinPass };
    } else if (editado) {
      db.usuarios.unshift(editado);
    }
    this.save(db);
    return db.usuarios[idx] || editado;
  },

  async deleteUsuario(id) {
    const db = this.get();
    if (!db.usuarios) db.usuarios = [];
    db.usuarios = db.usuarios.filter(u => u.id !== id);
    this.save(db);

    if (API_URL) {
      try {
        await fetch(`${API_URL}/api/users/${id}`, {
          method: 'DELETE'
        });
      } catch (e) {
        console.warn("Fallo al eliminar usuario en backend:", e);
      }
    }
    return true;
  },

  // ── CORREOS DE CUENTA ─────────────────────────────────────────
  async _postJson(ruta, body) {
    const res = await fetch(`${API_URL}${ruta}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    let data = {};
    try { data = await res.json(); } catch (e) { }
    return { ok: res.ok, status: res.status, data };
  },

  olvideContrasena(correo) {
    return this._postJson('/api/auth/olvide', { correo });
  },

  restablecerContrasena(token, contrasena) {
    return this._postJson('/api/auth/restablecer', { token, contrasena });
  },

  async enviarAccesoCandidato({ correo, nombre, asesor, nuevo }) {
    try {
      const r = await this._postJson('/api/auth/enviar-acceso', { correo, nombre, asesor, nuevo });
      return r.data && typeof r.data.enviado === 'boolean' ? r.data : { enviado: false, motivo: 'error' };
    } catch (e) {
      return { enviado: false, motivo: 'error_red' };
    }
  },

  // ── SESIÓN ────────────────────────────────────────────────────
  getSession() {
    try {
      const stored = localStorage.getItem(SESSION_KEY);
      const session = stored ? JSON.parse(stored) : null;
      // Sesiones guardadas antes de los tokens: obligan a iniciar sesión de nuevo.
      if (session && !session.token) {
        localStorage.removeItem(SESSION_KEY);
        return null;
      }
      return session;
    } catch (e) { return null; }
  },

  setSession(usuario) {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(usuario));
    } catch (e) { }
  },

  clearSession() {
    try {
      localStorage.removeItem(SESSION_KEY);
      // No dejar datos de candidatos en el navegador al cerrar sesión (equipos compartidos).
      localStorage.removeItem(DB_STORAGE_KEY);
      localStorage.removeItem(SYNC_KEY);
      // Ni el rol ni la vista del usuario anterior pasan al siguiente que entre.
      localStorage.removeItem('jnp_active_role');
      localStorage.removeItem('jnp_current_view');
      localStorage.removeItem('jnp_current_sidebar');
    } catch (e) { }
    this.data = null;
    this._snap = null;
  },

  // ── CANDIDATOS ────────────────────────────────────────────────
  getCandidatos() {
    const db = this.get();
    let list = Array.isArray(db.candidatos) ? db.candidatos : [];
    const deletedIds = Array.isArray(db._deleted_candidatos) ? db._deleted_candidatos : [];
    const demoIds = ['cand-001', 'cand-002', 'cand-003', 'cand-004', 'cand-005', 'cand-006', 'cand-007', 'cand-008', 'cand-009', 'c-1790184385853'];

    // Purgar incondicionalmente cualquier registro demo o eliminado para operar en modo producción limpio
    const filtered = list.filter(c => {
      if (!c || !c.nombre) return false;
      if (c.id === 'c-1790184385853') return false;
      if (demoIds.includes(c.id)) return false;
      if (deletedIds.includes(c.id)) return false;
      return true;
    });

    if (filtered.length !== list.length) {
      list = filtered;
      db.candidatos = list;
      this.save(db);
    }

    const usuarios = this.getUsuarios();
    return list.map(c => {
      const asesor = c.id_asesor ? usuarios.find(u => u.id === c.id_asesor) : null;
      let esp = c.especialidad || c.especialidad_medica;
      if (!esp || esp.includes('Ver Test')) {
        esp = c.respuestas_elegibilidad?.profession || 'Médico General';
      }
      let aleman = c.nivel_aleman || c.nivel_aleman_actual;
      if (!aleman || aleman.includes('Ver Test')) {
        aleman = c.respuestas_elegibilidad?.german || 'B1';
      }

      // Solicitud pendiente si está en Cold Lead y no ha sido formalmente aprobado
      const estadoProcesoNorm = (c.estado_proceso || 'Primer contacto / Cualificado (Cold Lead)');
      const isLead = estadoProcesoNorm.toLowerCase().includes('lead') || estadoProcesoNorm.toLowerCase().includes('nuevo') || estadoProcesoNorm.toLowerCase().includes('cold') || estadoProcesoNorm.toLowerCase().includes('primer contacto');
      const estadoSolicitud = c.estado_solicitud || (isLead && !c.aprobado_por ? 'Pendiente' : 'Aprobada');

      return {
        ...c,
        nombre: c.nombre || c.nombre_completo,
        pais: c.pais || c.pais_origen,
        especialidad: esp,
        nivel_aleman: aleman,
        estado_solicitud: estadoSolicitud,
        id_asesor: c.id_asesor || null,
        nombre_asesor: c.nombre_asesor || (asesor ? asesor.nombre : null)
      };
    });
  },

  getCandidatoById(id) {
    if (!id || id === 'c-1790184385853') return null;
    const list = this.getCandidatos();
    return list.find(c => c.id === id) || null;
  },

  getCandidatosByEstado(estado) {
    const list = this.getCandidatos();
    return list.filter(c => c.estado_proceso === estado);
  },

  getCandidatosBySocio(id_socio) {
    const list = this.getCandidatos();
    return list.filter(c => c.id_socio === id_socio);
  },

  getAsesores() {
    return this.getUsuarios().filter(u => u.roles && (u.roles.includes('Asesor') || u.roles.includes('Super Asesor')));
  },

  getCandidatosByAsesor(id_asesor) {
    const list = this.getCandidatos();
    if (!id_asesor) return list.filter(c => !c.id_asesor);
    return list.filter(c => c.id_asesor === id_asesor);
  },

  async designarAsesor(id_candidato, id_asesor, superAsesorUser = null) {
    const cand = this.getCandidatoById(id_candidato);
    if (!cand) throw new Error('Candidato no encontrado');
    const asesor = this.getUsuarios().find(u => u.id === id_asesor);
    const nombreAsesor = asesor ? asesor.nombre : (id_asesor ? 'Asesor' : 'Sin Asignar');

    const updatePayload = {
      id_asesor: id_asesor || null,
      nombre_asesor: asesor ? asesor.nombre : null
    };

    const updated = await this.updateCandidato(id_candidato, updatePayload);

    // Nota de seguimiento de auditoría
    const autor = superAsesorUser ? superAsesorUser.nombre : 'Super Asesor';
    if (id_asesor && asesor) {
      this.addNota({
        id_candidato,
        asesor: autor,
        tipo: 'Hito',
        contenido: `🎯 Candidato designado al asesor ${nombreAsesor} por ${autor}.`
      });

      // Notificación inmediata al asesor asignado
      this.addNotificacion({
        id_usuario_dest: id_asesor,
        tipo: 'Nuevo_Candidato',
        titulo: '🎯 Nuevo Candidato Designado',
        mensaje: `${autor} te ha asignado a ${cand.nombre} (${cand.especialidad} · ${cand.pais}) para su seguimiento.`
      });
    }

    return updated;
  },

  async autoDesignarLeads(superAsesorUser = null) {
    const asesores = this.getAsesores().filter(u => u.roles.includes('Asesor'));
    if (asesores.length === 0) return { count: 0, message: 'No hay asesores registrados en el equipo.' };

    const candidatos = this.getCandidatos();
    const pendientes = candidatos.filter(c => !c.id_asesor);
    if (pendientes.length === 0) return { count: 0, message: 'Todos los leads ya cuentan con un asesor designado.' };

    const cargas = {};
    asesores.forEach(a => {
      cargas[a.id] = candidatos.filter(c => c.id_asesor === a.id).length;
    });

    let count = 0;
    for (const cand of pendientes) {
      asesores.sort((a, b) => cargas[a.id] - cargas[b.id]);
      const elegido = asesores[0];
      await this.designarAsesor(cand.id, elegido.id, superAsesorUser);
      cargas[elegido.id]++;
      count++;
    }

    return { count, message: `Se asignaron ${count} candidato(s) equitativamente entre los asesores.` };
  },

  async asignarCandidatoAEmpresaYVacante(candId, empresaId, empresaNombre, vacanteId, vacanteTitulo, asesorUser = null) {
    const autor = asesorUser ? asesorUser.nombre : 'Asesor JN Palabras';
    const cand = this.getCandidatoById(candId);
    const updatePayload = {
      id_empresa_asignada: empresaId,
      empresa_asignada_nombre: empresaNombre,
      id_vacante_asignada: vacanteId,
      vacante_asignada_titulo: vacanteTitulo,
      estado_proceso: 'Postulación',
      fase_programa: 4,
      fase_label: 'Postulación y Matching Clínico'
    };
    const updated = await this.updateCandidato(candId, updatePayload);

    if (vacanteId) {
      this.crearMatching(candId, vacanteId);
    }

    this.addNota({
      id_candidato: candId,
      asesor: autor,
      tipo: 'Matching Empresa',
      contenido: `🏢 Candidato vinculado formalmente a "${empresaNombre}" para la vacante "${vacanteTitulo}".`
    });

    return updated;
  },

  async actualizarAsistenciaAleman(candId, data, autorUser = null) {
    const autor = autorUser ? autorUser.nombre : 'Asesor / Profesor JN';
    const cand = this.getCandidatoById(candId);
    const prev = cand?.asistencia_aleman || {};
    const nueva = {
      ...prev,
      ...data,
      ultima_actualizacion: new Date().toISOString()
    };

    const updatePayload = {
      asistencia_aleman: nueva,
      nivel_aleman: data.nivel || cand?.nivel_aleman || 'B1'
    };
    const updated = await this.updateCandidato(candId, updatePayload);

    this.addNota({
      id_candidato: candId,
      asesor: autor,
      tipo: 'Clases Alemán',
      contenido: `🇩🇪 Registro de clases de alemán: Nivel ${data.nivel || cand?.nivel_aleman || 'B1'} · Asistencia: ${data.asistencia_pct || 85}% (${data.horas || 120} hrs). Prof: ${data.profesor || 'Dra. Elena Weber'}.`
    });

    return updated;
  },

  async actualizarFasePrograma(candId, faseNum, faseLabel, autorUser = null) {
    const autor = autorUser ? autorUser.nombre : 'Asesor JN Palabras';
    const updatePayload = {
      fase_programa: faseNum,
      fase_label: faseLabel
    };
    const updated = await this.updateCandidato(candId, updatePayload);

    this.addNota({
      id_candidato: candId,
      asesor: autor,
      tipo: 'Hito Programa',
      contenido: `🎯 Fase del Programa actualizada a: Fase ${faseNum} · ${faseLabel}.`
    });

    return updated;
  },

  async actualizarRequerimientosEmpresa(empId, requerimientos) {
    const db = this.get();
    if (!db.empresas) db.empresas = [];
    const idx = db.empresas.findIndex(e => e.id === empId);
    if (idx !== -1) {
      db.empresas[idx].requerimientos_contratacion = requerimientos;
      this.save(db);
      return db.empresas[idx];
    }
    return null;
  },

  getCandidatosByEmpresa(id_empresa) {
    const candList = this.getCandidatos();
    const matchings = this.getMatchings();
    const vacantesEmpresa = this.getVacantesByEmpresa(id_empresa).map(v => v.id);
    const emp = this.getEmpresas ? this.getEmpresas().find(e => e.id === id_empresa) : (this.get().empresas || []).find(e => e.id === id_empresa);
    const empNom = (emp?.nombre || emp?.nombre_clinica || '').toLowerCase().trim();

    return candList.filter(c => {
      if (c.id_empresa_asignada === id_empresa) return true;
      if (empNom && c.empresa_asignada_nombre && c.empresa_asignada_nombre.toLowerCase().includes(empNom)) return true;
      if (c.id_vacante_asignada && vacantesEmpresa.includes(c.id_vacante_asignada)) return true;
      const tieneMatch = matchings.some(m => m.id_candidato === c.id && vacantesEmpresa.includes(m.id_vacante));
      if (tieneMatch) return true;
      return false;
    });
  },

  // Motivo del último fallo de createCandidato, listo para mostrar.
  errorCandidato: '',

  // Devuelve el candidato creado, o null si no llegó al servidor (nunca se finge un alta local).
  async createCandidato(data) {
    this.errorCandidato = '';
    try {
      const res = await fetch(`${API_URL}/api/candidatos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      if (res.ok) {
        const nuevo = await res.json();
        const db = this.get();
        if (!db.candidatos) db.candidatos = [];
        db.candidatos.push(nuevo);
        return nuevo;
      }
      const cuerpo = await res.json().catch(() => ({}));
      this.errorCandidato = res.status < 500 && cuerpo.error ? `${String(cuerpo.error).replace(/\.$/, '')}.` : 'El servidor no pudo guardar los datos.';
    } catch (e) {
      console.warn('Error creando candidato en API:', e.message);
      this.errorCandidato = 'No hay conexión con el servidor.';
    }
    return null;
  },

  async updateCandidato(id, data) {
    try {
      const res = await fetch(`${API_URL}/api/candidatos/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      if (res.ok) {
        const editado = await res.json();
        // Update local memory copy
        const db = this.get();
        if (db.candidatos) {
          const idx = db.candidatos.findIndex(c => c.id === id);
          if (idx !== -1) db.candidatos[idx] = editado;
        }
        return editado;
      }
    } catch (e) { }
    const db = this.get();
    const idx = db.candidatos.findIndex(c => c.id === id);
    if (idx !== -1) db.candidatos[idx] = { ...db.candidatos[idx], ...data };
    this.save(db);
    return db.candidatos[idx];
  },

  async deleteCandidato(id) {
    try {
      if (API_URL) {
        await fetch(`${API_URL}/api/candidatos/${id}`, { method: 'DELETE' });
      }
    } catch (e) { }
    const db = this.get();
    if (!db._deleted_candidatos) db._deleted_candidatos = [];
    if (!db._deleted_candidatos.includes(id)) db._deleted_candidatos.push(id);
    db.candidatos = (db.candidatos || []).filter(c => c.id !== id);
    if (db.documentos) db.documentos = db.documentos.filter(d => d.id_candidato !== id);
    if (db.notas) db.notas = db.notas.filter(n => n.id_candidato !== id);
    this.save(db);
    return true;
  },

  clearDemoCandidatos() {
    const db = this.get();
    db._demo_candidatos_cleared = true;
    if (!db._deleted_candidatos) db._deleted_candidatos = [];
    (db.candidatos || []).forEach(c => {
      if (c && c.id && !db._deleted_candidatos.includes(c.id)) {
        db._deleted_candidatos.push(c.id);
      }
    });
    const beforeCount = (db.candidatos || []).length;
    // Purgar todos los candidatos demo que empiecen por cand-
    db.candidatos = (db.candidatos || []).filter(c => c && c.id && !c.id.startsWith('cand-00') && !c.id.startsWith('cand-'));
    this.save(db);
    return beforeCount - db.candidatos.length;
  },

  getCV(id_candidato) {
    const cand = this.getCandidatoById(id_candidato);
    if (!cand) return null;
    if (cand.cv_data) return JSON.parse(JSON.stringify(cand.cv_data));

    // Fallback inicial enriquecido con datos reales del candidato
    const parts = (cand.nombre || '').split(' ');
    const vorname = parts.slice(0, 2).join(' ') || cand.nombre || '';
    const name = parts.slice(2).join(' ') || '';
    const birthYear = cand.edad ? (2026 - parseInt(cand.edad, 10)) : 1994;
    const startExpYear = cand.anos_exp ? (2026 - parseInt(cand.anos_exp, 10)) : 2020;
    const cleanCity = cand.ciudad || 'Quito';
    const cleanCountry = cand.pais || 'Ecuador';

    return {
      personal: {
        vorname,
        name,
        beruf: cand.especialidad || 'Arzt / Facharzt',
        geburtsdatum: `15/05/${birthYear}`,
        adresse: `${cleanCity}, ${cleanCountry}`,
        nationalitaet: cleanCountry,
        familienstand: 'Ledig',
        telefon: cand.telefono || '',
        email: cand.correo || '',
        foto: cand.foto ? (cand.foto.startsWith('http') ? cand.foto : '') : ''
      },
      profil: `Engagierte(r) ${cand.especialidad || 'Mediziner(in)'} mit solider klinischer Erfahrung (${cand.anos_exp || 4} Jahre) und hoher Motivation für die berufliche Integration im deutschen Gesundheitssystem gem. § 81a AufenthG.`,
      werdegang: [
        {
          zeitraum: `01/${startExpYear} – AKTUELL`,
          titel: `${(cand.subespecialidad || cand.especialidad || 'Arzt').toUpperCase()} - HOSPITAL UNIVERSITARIO`,
          beschreibung: `Stationäre und ambulante Patientenversorgung im Fachbereich ${cand.subespecialidad || cand.especialidad || 'Medizin'}, Notfallversorgung, diagnostische Verfahren und interdisziplinäre Zusammenarbeit.`
        }
      ],
      ausbildung: [
        {
          zeitraum: `${birthYear + 18} – ${birthYear + 24}`,
          beschreibung: `Studium der Humanmedizin / Pflege,\nAbschluss: ${cand.respuestas_elegibilidad?.education_level || 'Doctor en Medicina / Licenciatura'},\nUniversität in ${cleanCountry}`
        }
      ],
      sprachen: [
        { sprache: 'Spanisch', niveau: 'Muttersprache' },
        { sprache: 'Deutsch', niveau: `Niveau ${cand.nivel_aleman || 'B1'} (in Anerkennung / B2 Vorbereitung)` }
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

      // Sincronizar documento en la bóveda
      if (!db.documentos) db.documentos = [];
      const existingDocIdx = db.documentos.findIndex(doc => doc.id_candidato === id_candidato && (doc.categoria === 'Curriculum Vitae' || doc.nombre.includes('Lebenslauf')));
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

  // ── DOCUMENTOS ────────────────────────────────────────────────
  getDocumentos(id_candidato) {
    return (this.get().documentos || []).filter(d => d.id_candidato === id_candidato);
  },

  updateDocumento(id, data) {
    const db = this.get();
    const idx = db.documentos.findIndex(d => d.id === id);
    if (idx !== -1) {
      db.documentos[idx] = { ...db.documentos[idx], ...data };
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
    if (!db.documentos) db.documentos = [];
    const nuevo = { ...data, id: data.id || ('d-' + Date.now()), fecha: data.fecha || new Date().toISOString().split('T')[0], estado: data.estado || 'Pendiente', comentario: data.comentario || '' };
    db.documentos.push(nuevo);
    if (data.id_candidato) {
      const cand = (db.candidatos || []).find(c => c.id === data.id_candidato);
      if (cand) {
        if (cand._documentos_eliminados) {
          cand._documentos_eliminados = cand._documentos_eliminados.filter(delId => delId !== nuevo.id && (!data.nombre || !delId.includes(data.nombre)));
        }
        cand.documentos_subidos = db.documentos.filter(d => d.id_candidato === data.id_candidato).length;
      }
    }
    this.notificarAsesores({
      tipo: 'Nuevo_Candidato',
      titulo: 'Nuevo documento subido',
      mensaje: `Un candidato ha subido un nuevo documento: ${data.nombre}.`
    }, data.id_candidato || null, db);
    this.save(db);
    return nuevo;
  },

  deleteDocumento(id, id_candidato) {
    const db = this.get();
    if (!db.documentos) db.documentos = [];
    db.documentos = db.documentos.filter(d => d.id !== id);

    if (id_candidato) {
      const cand = (db.candidatos || []).find(c => c.id === id_candidato);
      if (cand) {
        if (!cand._documentos_eliminados) cand._documentos_eliminados = [];
        if (!cand._documentos_eliminados.includes(id)) {
          cand._documentos_eliminados.push(id);
        }
        cand.documentos_subidos = db.documentos.filter(d => d.id_candidato === id_candidato).length;
      }
    }
    this.save(db);
    return true;
  },

  getDocumentoById(id) {
    const db = this.get();
    return (db.documentos || []).find(d => d.id === id);
  },

  setDocumentoEstado(id_candidato, docId, nuevoEstado) {
    const db = this.get();
    if (!db.documentos) db.documentos = [];
    const doc = db.documentos.find(d => d.id === docId && (!id_candidato || d.id_candidato === id_candidato));
    if (doc) {
      doc.estado = nuevoEstado;
    }
    if (id_candidato) {
      const cand = (db.candidatos || []).find(c => c.id === id_candidato);
      if (cand) {
        if (!cand._documentos_status) cand._documentos_status = {};
        cand._documentos_status[docId] = nuevoEstado;
        if (nuevoEstado === 'Validado' || nuevoEstado === 'Certificado') {
          cand.documentos_validados = Math.max(cand.documentos_validados || 0, 1);
        }
      }
    }
    this.save(db);
    return true;
  },

  // ── VACANTES & STELLENPORTAL ──────────────────────────────────
  getVacantes() {
    const db = this.get();
    const officialList = (typeof OFFICIAL_STELLENPORTAL_VACANTES !== 'undefined') ? OFFICIAL_STELLENPORTAL_VACANTES : [];
    const legacyIds = ['7913ea4d-132d-49d5-ae1f-4e98a0c37ea4', 'a0a0de72-e257-4d29-acf4-9f93a2ec7959', '1f228dac-624e-4640-ad49-3a9b8e3d7887'];

    let vacantes = Array.isArray(db.vacantes) ? db.vacantes : [];
    // Filtrar registros dummy legacy antiguos que no tienen plantilla ni datos oficiales
    const filtered = vacantes.filter(v => v && !legacyIds.includes(v.id));

    // Verificar si faltan los 7 puestos oficiales
    let changed = false;
    if (vacantes.length !== filtered.length) {
      vacantes = filtered;
      changed = true;
    }

    // Asegurar que cada uno de los 7 puestos oficiales esté en la lista
    officialList.forEach(official => {
      const idx = vacantes.findIndex(v => v.id === official.id || v.slug === official.slug);
      if (idx === -1) {
        vacantes.push(JSON.parse(JSON.stringify(official)));
        changed = true;
      } else {
        const v = vacantes[idx];
        if (!v.cualificacion || !v.salario_objetivo || !v.titulo_es || !v.lugar) {
          ['lugar', 'salario_objetivo', 'cualificacion', 'ofrecemos_es', 'ofrecemos_nota', 'tareas_es',
            'requisitos_es', 'competencias_sociales', 'pdf_de', 'pdf_es', 'titulo_es', 'url_original', 'titulo']
            .forEach(k => {
              if (!v[k] && official[k]) { v[k] = official[k]; changed = true; }
            });
        }
      }
    });

    // Normalizar títulos para evitar que se muestren vacíos en el admin o la web
    vacantes.forEach(v => {
      if (!v.titulo) {
        v.titulo = v.titulo_es || v.titulo_puesto || 'Puesto Sanitario';
        changed = true;
      }
      if (!v.estado) {
        v.estado = 'Abierta';
        changed = true;
      }
    });

    db.vacantes = vacantes;
    if (!db.kpis) db.kpis = {};
    db.kpis.vacantes_activas = db.vacantes.filter(v => v.estado === 'Abierta').length;

    if (changed) {
      this.save(db);
    }
    return db.vacantes || [];
  },

  getVacanteById(id) {
    if (!id) return null;
    const list = this.getVacantes();
    return list.find(v => v.id === id || v.slug === id || String(v.id) === String(id)) || null;
  },

  getVacantesByEmpresa(id_empresa) {
    const list = this.getVacantes();
    const emp = this.getEmpresas ? this.getEmpresas().find(e => e.id === id_empresa) : (this.get().empresas || []).find(e => e.id === id_empresa);
    const empNom = (emp?.nombre || emp?.nombre_clinica || '').toLowerCase().trim();

    return list.filter(v => {
      if (v.id_empresa && v.id_empresa === id_empresa) return true;
      if (empNom && v.empresa && (v.empresa.toLowerCase().includes(empNom) || empNom.includes(v.empresa.toLowerCase()))) return true;
      return false;
    });
  },

  createVacante(data) {
    const db = this.get();
    if (!db.vacantes) db.vacantes = [];
    const nueva = {
      ...data,
      id: data.id || ('v-' + Date.now()),
      fecha: data.fecha || new Date().toISOString().split('T')[0],
      fecha_publicacion: data.fecha_publicacion || new Date().toISOString().split('T')[0],
      estado: data.estado || 'Abierta',
      vacantes: parseInt(data.vacantes || 1, 10),
      lugar: data.lugar || data.ubicacion || 'Alemania',
      salario_objetivo: data.salario_objetivo || data.sueldo_texto || 'A convenir según convenio',
      cualificacion: data.cualificacion || data.especialidad || 'Profesional Sanitario Homologable',
      tareas: Array.isArray(data.tareas) ? data.tareas : (data.tareas ? data.tareas.split('\n').filter(Boolean) : []),
      tareas_es: Array.isArray(data.tareas_es) ? data.tareas_es : (data.tareas_es ? data.tareas_es.split('\n').filter(Boolean) : []),
      requisitos: Array.isArray(data.requisitos) ? data.requisitos : (data.requisitos ? data.requisitos.split('\n').filter(Boolean) : []),
      requisitos_es: Array.isArray(data.requisitos_es) ? data.requisitos_es : (data.requisitos_es ? data.requisitos_es.split('\n').filter(Boolean) : []),
      beneficios: Array.isArray(data.beneficios) ? data.beneficios : (data.beneficios ? data.beneficios.split('\n').filter(Boolean) : []),
      ofrecemos_es: Array.isArray(data.ofrecemos_es) ? data.ofrecemos_es : (data.ofrecemos_es ? data.ofrecemos_es.split('\n').filter(Boolean) : []),
      competencias_sociales: Array.isArray(data.competencias_sociales) ? data.competencias_sociales : (data.competencias_sociales ? data.competencias_sociales.split('\n').filter(Boolean) : []),
      ofrecemos_nota: data.ofrecemos_nota || '',
      pdf_de: data.pdf_de || '',
      pdf_es: data.pdf_es || ''
    };
    db.vacantes.unshift(nueva);
    if (!db.kpis) db.kpis = {};
    db.kpis.vacantes_activas = db.vacantes.filter(v => v.estado === 'Abierta').length;
    this.save(db);
    return nueva;
  },

  updateVacante(id, data) {
    const db = this.get();
    if (!db.vacantes) db.vacantes = [];
    const idx = db.vacantes.findIndex(v => v.id === id || v.slug === id);
    if (idx !== -1) {
      const sanitized = { ...data };
      if (sanitized.tareas && !Array.isArray(sanitized.tareas)) sanitized.tareas = sanitized.tareas.split('\n').filter(Boolean);
      if (sanitized.tareas_es && !Array.isArray(sanitized.tareas_es)) sanitized.tareas_es = sanitized.tareas_es.split('\n').filter(Boolean);
      if (sanitized.requisitos && !Array.isArray(sanitized.requisitos)) sanitized.requisitos = sanitized.requisitos.split('\n').filter(Boolean);
      if (sanitized.requisitos_es && !Array.isArray(sanitized.requisitos_es)) sanitized.requisitos_es = sanitized.requisitos_es.split('\n').filter(Boolean);
      if (sanitized.beneficios && !Array.isArray(sanitized.beneficios)) sanitized.beneficios = sanitized.beneficios.split('\n').filter(Boolean);
      if (sanitized.ofrecemos_es && !Array.isArray(sanitized.ofrecemos_es)) sanitized.ofrecemos_es = sanitized.ofrecemos_es.split('\n').filter(Boolean);
      if (sanitized.competencias_sociales && !Array.isArray(sanitized.competencias_sociales)) sanitized.competencias_sociales = sanitized.competencias_sociales.split('\n').filter(Boolean);

      db.vacantes[idx] = { ...db.vacantes[idx], ...sanitized };
      if (!db.kpis) db.kpis = {};
      db.kpis.vacantes_activas = db.vacantes.filter(v => v.estado === 'Abierta').length;
      this.save(db);
      return db.vacantes[idx];
    }
    return null;
  },

  toggleVacanteEstado(id) {
    const vac = this.getVacanteById(id);
    if (!vac) return null;
    const nuevo = vac.estado === 'Abierta' ? 'Pausada' : 'Abierta';
    return this.updateVacante(id, { estado: nuevo });
  },

  deleteVacante(id) {
    const db = this.get();
    if (!db.vacantes) return;
    db.vacantes = db.vacantes.filter(v => v.id !== id && v.slug !== id);
    if (!db.kpis) db.kpis = {};
    db.kpis.vacantes_activas = db.vacantes.filter(v => v.estado === 'Abierta').length;
    this.save(db);
  },

  resetVacantesToOfficial() {
    const db = this.get();
    const template = (typeof OFFICIAL_STELLENPORTAL_VACANTES !== 'undefined')
      ? OFFICIAL_STELLENPORTAL_VACANTES
      : (typeof INITIAL_DATA !== 'undefined' && INITIAL_DATA.vacantes ? INITIAL_DATA.vacantes : []);
    db.vacantes = JSON.parse(JSON.stringify(template));
    if (!db.kpis) db.kpis = {};
    db.kpis.vacantes_activas = db.vacantes.filter(v => v.estado === 'Abierta').length;
    this.save(db);
    return db.vacantes;
  },

  // ── EMPRESAS Y HOSPITALES (B2B) ───────────────────────────────
  getEmpresas() {
    const db = this.get();
    if (!Array.isArray(db.empresas)) db.empresas = [];
    return db.empresas;
  },

  async syncEmpresas() {
    if (API_URL) {
      try {
        const res = await fetch(`${API_URL}/api/empresas?t=${Date.now()}`);
        if (res.ok) {
          const remoteList = await res.json();
          if (Array.isArray(remoteList) && remoteList.length > 0) {
            const db = this.get();
            db.empresas = remoteList;
            if (!db.kpis) db.kpis = {};
            db.kpis.empresas_clientes = remoteList.length;
            this.data = db;
            try {
              localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
            } catch (e) { }
            return remoteList;
          }
        }
      } catch (e) {
        console.warn('Error sincronizando empresas:', e);
      }
    }
    return this.getEmpresas();
  },

  getEmpresaById(id) {
    if (!id) return null;
    return this.getEmpresas().find(e => e.id === id || e.id_usuario === id) || null;
  },

  createEmpresa(data) {
    const db = this.get();
    if (!db.empresas) db.empresas = [];

    const nueva = {
      id: data.id || ('c-' + Date.now()),
      id_usuario: data.id_usuario || null,
      nombre_clinica: data.nombre_clinica || data.nombre || 'Clínica / Hospital',
      tipo_centro: data.tipo_centro || data.tipo || 'Klinikum',
      region_alemania: data.region_alemania || data.region || 'Baden-Württemberg',
      ciudad: data.ciudad || 'Heidelberg',
      direccion: data.direccion || '',
      contacto_nombre: data.contacto_nombre || data.contacto || 'Contacto Principal',
      contacto_cargo: data.contacto_cargo || data.cargo || 'Recursos Humanos / Pflegedirektion',
      correo_contacto: data.correo_contacto || data.correo || '',
      telefono: data.telefono || '',
      sitio_web: data.sitio_web || '',
      numero_camas: parseInt(data.numero_camas || data.camas || 0, 10),
      etapa_b2b: data.etapa_b2b || 'Lead B2B Nuevo',
      especialidades_requeridas: Array.isArray(data.especialidades_requeridas)
        ? data.especialidades_requeridas
        : (data.especialidades_requeridas ? [data.especialidades_requeridas] : ['Enfermería General']),
      plazas_solicitadas: parseInt(data.plazas_solicitadas || data.plazas || 0, 10),
      nivel_aleman_solicitado: data.nivel_aleman_solicitado || 'B2',
      origen_lead: data.origen_lead || 'Formulario Web Hospitales',
      urgencia: data.urgencia || 'Corto plazo (1-3 meses)',
      alojamiento: data.alojamiento || 'En evaluación',
      asesor_asignado: data.asesor_asignado || '',
      notas: data.notas || '',
      historial_crm: Array.isArray(data.historial_crm) ? data.historial_crm : [],
      activo: true,
      fecha_creacion: new Date().toISOString(),
      fecha_ultimo_contacto: new Date().toISOString()
    };

    db.empresas.unshift(nueva);
    if (!db.kpis) db.kpis = {};
    db.kpis.empresas_clientes = (db.kpis.empresas_clientes || 0) + 1;

    // Notificación automática al equipo
    this.notificarAsesores({
      tipo: 'Nuevo_Lead_B2B',
      titulo: 'Nuevo Lead Hospital B2B',
      mensaje: `Nueva solicitud institucional recibida de ${nueva.nombre_clinica} (${nueva.ciudad}) por ${nueva.plazas_solicitadas} plazas.`
    }, null, db);

    this.save(db);
    return nueva;
  },

  updateEmpresa(id, data) {
    const db = this.get();
    if (!db.empresas) db.empresas = [];
    const idx = db.empresas.findIndex(e => e.id === id || e.id_usuario === id);
    if (idx !== -1) {
      db.empresas[idx] = {
        ...db.empresas[idx],
        ...data,
        fecha_actualizacion: new Date().toISOString()
      };
      this.save(db);
      return db.empresas[idx];
    }
    return null;
  },

  deleteEmpresa(id) {
    const db = this.get();
    if (!db.empresas) return false;
    db.empresas = db.empresas.filter(e => e.id !== id && e.id_usuario !== id);
    if (db.kpis && db.kpis.empresas_clientes) {
      db.kpis.empresas_clientes = Math.max(0, db.kpis.empresas_clientes - 1);
    }
    this.save(db);
    return true;
  },

  addInteraccionEmpresa(idEmpresa, interaccion) {
    const db = this.get();
    if (!db.empresas) return null;
    const emp = db.empresas.find(e => e.id === idEmpresa || e.id_usuario === idEmpresa);
    if (!emp) return null;
    if (!Array.isArray(emp.historial_crm)) emp.historial_crm = [];

    const nuevoLog = {
      id: 'crm-' + Date.now(),
      fecha: new Date().toISOString(),
      asesor: interaccion.asesor || 'Asesor JN Palabras',
      tipo: interaccion.tipo || 'Llamada Telefónica',
      resultado: interaccion.resultado || 'Contacto realizado',
      notas: interaccion.notas || '',
      proxima_cita: interaccion.proxima_cita || null
    };

    emp.historial_crm.unshift(nuevoLog);
    emp.fecha_ultimo_contacto = nuevoLog.fecha;
    if (interaccion.nueva_etapa) {
      emp.etapa_b2b = interaccion.nueva_etapa;
    }
    this.save(db);
    return nuevoLog;
  },

  bulkImportEmpresas(empresasNuevas) {
    const db = this.get();
    if (!db.empresas) db.empresas = [];
    let count = 0;

    empresasNuevas.forEach(raw => {
      const nueva = {
        id: 'c-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
        id_usuario: null,
        nombre_clinica: raw.nombre_clinica || raw.nombre || raw['Nombre de la Clínica'] || raw['Hospital'] || 'Clínica Importada',
        tipo_centro: raw.tipo_centro || raw.tipo || raw['Tipo de Centro'] || 'Klinikum',
        region_alemania: raw.region_alemania || raw.region || raw['Bundesland'] || raw['Región'] || 'Baden-Württemberg',
        ciudad: raw.ciudad || raw['Ciudad'] || 'Alemania',
        direccion: raw.direccion || raw['Dirección'] || '',
        contacto_nombre: raw.contacto_nombre || raw.contacto || raw['Contacto'] || raw['Responsable'] || 'Dirección de RRHH',
        contacto_cargo: raw.contacto_cargo || raw.cargo || raw['Cargo'] || 'Recursos Humanos',
        correo_contacto: raw.correo_contacto || raw.correo || raw['Email'] || raw['Correo'] || '',
        telefono: raw.telefono || raw['Teléfono'] || raw['Telefono'] || '',
        sitio_web: raw.sitio_web || raw['Sitio Web'] || '',
        numero_camas: parseInt(raw.numero_camas || raw.camas || raw['Camas'] || 0, 10),
        etapa_b2b: raw.etapa_b2b || raw['Etapa'] || 'Lead B2B Nuevo',
        especialidades_requeridas: Array.isArray(raw.especialidades_requeridas)
          ? raw.especialidades_requeridas
          : (raw.especialidades_requeridas || raw['Especialidades'] ? String(raw.especialidades_requeridas || raw['Especialidades']).split(',').map(s => s.trim()) : ['Enfermería General']),
        plazas_solicitadas: parseInt(raw.plazas_solicitadas || raw.plazas || raw['Vacantes'] || raw['Plazas'] || 0, 10),
        nivel_aleman_solicitado: raw.nivel_aleman_solicitado || raw['Nivel Alemán'] || 'B2',
        origen_lead: 'Importación Excel',
        urgencia: raw.urgencia || raw['Urgencia'] || 'Corto plazo (1-3 meses)',
        alojamiento: raw.alojamiento || raw['Alojamiento'] || 'Por definir',
        asesor_asignado: raw.asesor_asignado || raw['Asesor Asignado'] || '',
        notas: raw.notas || raw['Notas'] || raw['Comentarios'] || '',
        historial_crm: [],
        activo: true,
        fecha_creacion: new Date().toISOString(),
        fecha_ultimo_contacto: new Date().toISOString()
      };
      db.empresas.unshift(nueva);
      count++;
    });

    if (!db.kpis) db.kpis = {};
    db.kpis.empresas_clientes = (db.kpis.empresas_clientes || 0) + count;

    this.notificarAsesores({
      tipo: 'Importacion_B2B',
      titulo: 'Base de Datos B2B Importada',
      mensaje: `Se han importado exitosamente ${count} empresas / clínicas a la base de datos.`
    }, null, db);

    this.save(db);
    return count;
  },

  bulkImportCandidatos(candidatosNuevos) {
    const db = this.get();
    if (!db.candidatos) db.candidatos = [];
    let count = 0;

    candidatosNuevos.forEach(raw => {
      const nuevo = {
        id: 'c-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
        nombre: raw.nombre || raw['Nombre Completo'] || raw['Nombre'] || 'Candidato Importado',
        correo: raw.correo || raw.email || raw['Correo'] || raw['Email'] || '',
        telefono: raw.telefono || raw['Teléfono'] || raw['Telefono'] || '',
        pais: raw.pais || raw['País'] || raw['Pais'] || 'Colombia',
        profesion: raw.profesion || raw.especialidad || raw['Profesión'] || raw['Especialidad'] || 'Enfermería General',
        especialidad: raw.especialidad || raw.profesion || raw['Especialidad'] || 'Enfermería General',
        nivel_aleman: raw.nivel_aleman || raw['Nivel Alemán'] || raw['Nivel Aleman'] || 'A1',
        experiencia_anos: parseInt(raw.experiencia_anos || raw['Años de Experiencia'] || raw['Experiencia'] || 2, 10),
        estado_proceso: raw.estado_proceso || raw['Estado'] || 'Primer contacto / Cualificado (Cold Lead)',
        estado_solicitud: 'Aprobada',
        origen: 'Importación Excel',
        fecha_registro: new Date().toISOString(),
        aprobado_por: 'Super Asesor',
        aprobado_en: new Date().toISOString(),
        notas: raw.notas || raw['Notas'] || raw['Comentarios'] || '',
        activo: true
      };
      db.candidatos.unshift(nuevo);
      count++;
    });

    if (!db.kpis) db.kpis = {};
    db.kpis.total_candidatos = (db.kpis.total_candidatos || 0) + count;

    this.notificarAsesores({
      tipo: 'Importacion_Candidatos',
      titulo: 'Candidatos Importados',
      mensaje: `Se han importado ${count} nuevos candidatos desde Excel a la base de datos.`
    }, null, db);

    this.save(db);
    return count;
  },

  // ── NOTIFICACIONES ────────────────────────────────────────────
  getNotificaciones(id_usuario) {
    return (this.get().notificaciones || [])
      .filter(n => n.id_usuario_dest === id_usuario)
      .sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
  },

  getNotifNoLeidas(id_usuario) {
    return this.getNotificaciones(id_usuario).filter(n => !n.leida).length;
  },

  // Destinatarios reales de avisos internos: el asesor del candidato o, si no tiene, los Super Asesores.
  idsAsesores(id_candidato = null, db = null) {
    const d = db || this.get();
    const cand = id_candidato ? (d.candidatos || []).find(c => c.id === id_candidato) : null;
    if (cand && cand.id_asesor) return [cand.id_asesor];
    return (d.usuarios || []).filter(u => (u.roles || []).includes('Super Asesor')).map(u => u.id);
  },

  notificarAsesores(data, id_candidato = null, db = null) {
    const d = db || this.get();
    this.idsAsesores(id_candidato, d).forEach(id => this.addNotificacion({ ...data, id_usuario_dest: id }, d));
    if (!db) this.save(d);
  },

  addNotificacion(data, db = null) {
    const d = db || this.get();
    if (!Array.isArray(d.notificaciones)) d.notificaciones = [];
    const nueva = {
      ...data,
      id: 'notif-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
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
  getGrupos() {
    const list = this.get().grupos;
    return Array.isArray(list) ? list : [];
  },

  getGruposByProfesor(id_prof) {
    const all = this.getGrupos();
    const profGrupos = all.filter(g => g.id_profesor === id_prof);
    return profGrupos;
  },

  getInscripcionesByGrupo(id_grupo) {
    const db = this.get();
    let inscriptos = (db.inscripciones || []).filter(i => i.id_grupo === id_grupo);
    return inscriptos.map(i => {
      const cand = this.getCandidatoById(i.id_candidato) || { nombre: 'Candidato', pais: '' };
      return { ...i, candidato: cand };
    });
  },

  updateInscripcion(id, data) {
    const db = this.get();
    if (!db.inscripciones) db.inscripciones = [];
    const idx = db.inscripciones.findIndex(i => i.id === id);
    if (idx !== -1) db.inscripciones[idx] = { ...db.inscripciones[idx], ...data };
    else db.inscripciones.push({ id, ...data });
    this.save(db);
    if (data.en_riesgo !== undefined) {
      this.notificarAsesores({
        tipo: 'Alerta_Rendimiento',
        titulo: 'Alerta de rendimiento',
        mensaje: `Un alumno ha sido marcado en riesgo por el profesor.`
      }, data.id_candidato || (db.inscripciones || []).find(i => i.id === id)?.id_candidato || null);
    }
  },

  // ── MATERIALES ────────────────────────────────────────────────
  getMateriales(id_grupo) {
    const list = (this.get().materiales || []).filter(m => m.id_grupo === id_grupo);
    if (list.length > 0) return list;
    return [
      { id: 'm-001', id_grupo, titulo: 'Guía Fachsprachenprüfung (FSP) Casos Clínicos', tipo: 'Terminología Médica', fecha: '2026-09-18', url: '#' },
      { id: 'm-002', id_grupo, titulo: 'Simulación Anamnesis Médico-Paciente (Audio + Guión)', tipo: 'Audio', fecha: '2026-09-22', url: '#' },
      { id: 'm-003', id_grupo, titulo: 'Ejercicios Gramática Aplicada al Ámbito Hospitalario', tipo: 'Ejercicio', fecha: '2026-09-25', url: '#' }
    ];
  },

  addMaterial(data) {
    const db = this.get();
    const nuevo = { ...data, id: 'm-' + Date.now(), fecha: new Date().toISOString().split('T')[0] };
    db.materiales.push(nuevo);
    this.save(db);
    return nuevo;
  },

  // ── MATCHINGS ─────────────────────────────────────────────────
  getMatchings() { return this.get().matchings || []; },

  crearMatching(id_candidato, id_vacante) {
    const db = this.get();
    const cand = db.candidatos.find(c => c.id === id_candidato);
    const vac = db.vacantes.find(v => v.id === id_vacante);
    let score = 70;
    if (cand && vac) {
      const nivelMap = { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 6, FSP: 6 };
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

  /** Llamada directa a la API: devuelve { ok, status, json }. */
  async api(method, path, body) {
    if (!API_URL) return { ok: false, status: 0, json: { error: 'Sin conexión con el servidor' } };
    try {
      const res = await fetch(`${API_URL}${path}`, {
        method,
        headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
        body: body !== undefined ? JSON.stringify(body) : undefined
      });
      let json = null;
      try { json = await res.json(); } catch (e) { }
      return { ok: res.ok, status: res.status, json };
    } catch (e) {
      return { ok: false, status: 0, json: { error: 'Sin conexión con el servidor' } };
    }
  },

  /** Guarda una comisión (el servidor recalcula importes) y actualiza la copia local. */
  async guardarComision(c) {
    const db = this.get();
    if (!Array.isArray(db.comisiones)) db.comisiones = [];
    const previa = db.comisiones.find(x => x.id === c.id);
    const r = await this.api('PUT', `/api/colecciones/comisiones/${encodeURIComponent(c.id)}`, previa ? { ...c, version: previa.version } : c);
    const guardada = r.ok ? r.json : (r.status === 409 && r.json ? r.json.actual : null);
    if (guardada) {
      const i = db.comisiones.findIndex(x => x.id === guardada.id);
      if (i !== -1) db.comisiones[i] = guardada; else db.comisiones.push(guardada);
      if (this._snap) { if (!this._snap.comisiones) this._snap.comisiones = {}; this._snap.comisiones[guardada.id] = JSON.parse(JSON.stringify(guardada)); }
      try { localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(this.data)); } catch (e) { }
    }
    return r;
  },

  // ── SOCIOS ────────────────────────────────────────────────────
  getSocios() { return this.get().socios || []; },
  getSocioByUsuario(id_usuario) { return this.getSocios().find(s => s.id_usuario === id_usuario); },
  getComisionesBySocio(id_socio) { return (this.get().comisiones || []).filter(c => c.id_socio === id_socio); },

  // ── NOTAS ─────────────────────────────────────────────────────
  getNotas(id_candidato) { return (this.get().notas || []).filter(n => n.id_candidato === id_candidato).sort((a, b) => new Date(b.fecha) - new Date(a.fecha)); },

  addNota(arg1, arg2) {
    const db = this.get();
    let data = {};
    if (typeof arg1 === 'string' && typeof arg2 === 'object') {
      data = { ...arg2, id_candidato: arg1 };
    } else if (typeof arg1 === 'object') {
      data = { ...arg1 };
    }
    const nueva = {
      id: 'n-' + Date.now(),
      fecha: new Date().toISOString().split('T')[0],
      fecha_hora: new Date().toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' }),
      ...data
    };
    if (!db.notas) db.notas = [];
    db.notas.push(nueva);
    this.save(db);
    return nueva;
  },

  // ── ENTREVISTAS ───────────────────────────────────────────────
  getEntrevistas() { return this.get().entrevistas || []; },

  addEntrevista(data) {
    const db = this.get();
    const nueva = { ...data, id: 'ent-' + Date.now() };
    db.entrevistas.push(nueva);
    if (data.id_usuario_candidato) this.addNotificacion({ id_usuario_dest: data.id_usuario_candidato, tipo: 'Entrevista_Agendada', titulo: 'Entrevista agendada', mensaje: `Tienes una entrevista agendada con ${data.empresa} para el ${new Date(data.fecha_propuesta).toLocaleDateString('es-ES')}.` }, db);
    if (data.id_usuario_empresa) this.addNotificacion({ id_usuario_dest: data.id_usuario_empresa, tipo: 'Entrevista_Agendada', titulo: 'Entrevista confirmada', mensaje: `Entrevista con candidato confirmada para el ${new Date(data.fecha_propuesta).toLocaleDateString('es-ES')}.` }, db);
    this.save(db);
    return nueva;
  },

  // ── KPIs ──────────────────────────────────────────────────────
  getKpis() {
    const db = this.get();
    const candidatos = this.getCandidatos() || [];
    const vacantes = this.getVacantes() || [];
    const empresas = this.getEmpresas() || [];
    const socios = this.getSocios() || [];

    const totalCandidatos = candidatos.length;
    const colocados = candidatos.filter(c => {
      const st = (c.estado || '').toLowerCase();
      const proc = (c.estado_proceso || '').toLowerCase();
      return st === 'colocado' || proc.includes('completad') || proc.includes('colocad');
    }).length;

    const tasaColocacion = totalCandidatos > 0 ? Math.round((colocados / totalCandidatos) * 100) : 0;
    const vacantesActivas = vacantes.filter(v => (v.estado || 'Abierta').toLowerCase() === 'abierta').length;
    const empresasClientes = empresas.length;

    // Calcular nuevos este mes
    const now = new Date();
    const curM = now.getMonth();
    const curY = now.getFullYear();
    const nuevosEsteMes = candidatos.filter(c => {
      const dStr = c.fecha_alta || c.fecha_creacion || c.fecha_registro;
      if (!dStr) return true;
      const d = new Date(dStr);
      return !isNaN(d.getTime()) && d.getMonth() === curM && d.getFullYear() === curY;
    }).length || totalCandidatos;

    const raw = db.kpis || {};
    const ingCobrados = (typeof raw.ingresos_cobrados === 'number' && !isNaN(raw.ingresos_cobrados))
      ? raw.ingresos_cobrados
      : (colocados * 15000);
    const ingProyectados = (typeof raw.ingresos_proyectados === 'number' && !isNaN(raw.ingresos_proyectados))
      ? raw.ingresos_proyectados
      : (totalCandidatos * 8500);

    return {
      ...raw,
      total_candidatos: totalCandidatos,
      nuevos_este_mes: (typeof raw.nuevos_este_mes === 'number' && !isNaN(raw.nuevos_este_mes)) ? raw.nuevos_este_mes : nuevosEsteMes,
      tasa_colocacion: tasaColocacion,
      vacantes_activas: vacantesActivas,
      empresas_clientes: empresasClientes || (raw.empresas_clientes || 0),
      colocados: colocados,
      ingresos_proyectados: ingProyectados,
      ingresos_cobrados: ingCobrados,
      socios_count: socios.length
    };
  }
};
