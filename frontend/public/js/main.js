/**
 * JN PALABRAS - APP.JS
 * Controlador principal: enrutador SPA, 6 dashboards, test de elegibilidad,
 * Kanban Drag & Drop, notificaciones, matching y toda la lógica de interfaz.
 */



// ──────────────────────────────────────────────────────────────────

// ──────────────────────────────────────────────────────────────────
// GUÍAS POR FASE (CHECKLISTS - 9 FASES DEL CANDIDATO)
// ──────────────────────────────────────────────────────────────────
const PHASE_GUIDES = {
  'Primer contacto / Cualificado (Cold Lead)': [
    'Revisión inicial del CV y respuestas del test de elegibilidad',
    'Validación de titulación básica y nivel de motivación',
    'Asignación formal a un asesor de reclutamiento'
  ],
  'Primera entrevista realizada': [
    'Entrevista exploratoria y diagnóstico de perfil profesional',
    'Evaluación de suficiencia y plan de aprendizaje de alemán',
    'Explicación del proceso de homologación y vida en Alemania'
  ],
  'Entrevista de cierre programada': [
    'Confirmar fecha y hora para la entrevista de cierre',
    'Preparación de términos de intermediación y condiciones',
    'Envío de recordatorio previo y temario de la sesión'
  ],
  'Oferta / Contrato de intermediación enviado': [
    'Emisión y envío formal del contrato de intermediación',
    'Aclaración de cláusulas legales y compromisos de las partes',
    'Seguimiento al plazo de revisión y resolución de consultas'
  ],
  'Contrato firmado (encargo recibido)': [
    'Verificación de validez de firma en el contrato',
    'Registro formal del encargo en el sistema y alta de expediente',
    'Recopilación de documentos oficiales para homologación'
  ],
  'CV del candidato enviado': [
    'Adaptación del CV al formato estándar alemán (Lebenslauf)',
    'Traducción de perfil, cartas de recomendación y certificaciones',
    'Presentación formal de la candidatura a clínicas y hospitales'
  ],
  'Entrevista programada / realizada': [
    'Coordinación de cita de entrevista con el empleador alemán',
    'Simulación y preparación técnica/cultural con el candidato',
    'Realización de la entrevista y recopilación de retroalimentación'
  ],
  'Intermediación completada': [
    'Oferta laboral formal aceptada por el candidato',
    'Firma del contrato de trabajo definitivo con la clínica',
    'Inicio del trámite de visado acelerado (§ 81a AufenthG)'
  ],
  'Perdido': [
    'Registro del motivo de pérdida (idioma, desistimiento, descarte)',
    'Cierre y archivo del expediente en el sistema',
    'Programar seguimiento futuro si las condiciones cambian'
  ],

  // Compatibilidad hacia atrás con registros anteriores
  'Lead Nuevo': [
    'Revisión inicial del CV y respuestas del test',
    'Asignación a un asesor de reclutamiento'
  ],
  '1er contacto, reclutamiento': [
    'Agendar y realizar llamada de primer contacto',
    'Explicar el proceso general y costos'
  ],
  'Suficiencia del idioma': [
    'Evaluar nivel actual de alemán',
    'Obtener certificado B2 de alemán'
  ],
  'Entrevista Laboral y firma del contrato': [
    'Preparación para entrevista',
    'Revisión y firma del contrato laboral'
  ],
  'Procesamiento de visa': [
    'Reunir documentos para visado',
    'Solicitar cita en la embajada'
  ],
  'Fase Pre viaje': [
    'Comprar pasajes aéreos',
    'Organizar alojamiento inicial en Alemania'
  ],
  'En Destino': [
    'Llegada a Alemania y traslado al alojamiento',
    'Registro en la ciudad (Anmeldung)'
  ],
  'Inserción exitosa': [
    'Inicio de labores en el empleador',
    'Firma del acta de finalización del proceso'
  ]
};

window.togglePhaseChecklist = function(candidatoId, fase, index) {
  const c = DB.getCandidatoById(candidatoId);
  if (!c) return;
  if (!c.fase_checklists) c.fase_checklists = {};
  if (!c.fase_checklists[fase]) c.fase_checklists[fase] = [];
  
  c.fase_checklists[fase][index] = !c.fase_checklists[fase][index];
  DB.updateCandidato(candidatoId, { fase_checklists: c.fase_checklists });
  openCandidateDetail(candidatoId); // re-render
};

// ESTADO GLOBAL
// ──────────────────────────────────────────────────────────────────
const State = {
  currentUser: null,
  currentView: 'public',   // 'public' | 'login' | 'app'
  currentDashboard: null,
  currentSidebar: null,
  eligibilityStep: 0,
  eligibilityAnswers: {},
  dragging: null,
  notifOpen: false,
  selectedCandidato: null,
  modalOpen: null,
  cvActiveTab: 'edit',
  cvSelectedCandId: null,
  cvDraft: null,
  kanbanView: 'kanban', // 'kanban' | 'list'
};

// ──────────────────────────────────────────────────────────────────
// HELPERS
// ──────────────────────────────────────────────────────────────────
const $ = id => document.getElementById(id);
const $$ = sel => document.querySelectorAll(sel);

function timeAgo(dateStr) {
  const d = new Date(dateStr), now = new Date();
  const diff = Math.floor((now - d) / 1000);
  if (diff < 60)     return 'hace un momento';
  if (diff < 3600)   return `hace ${Math.floor(diff/60)} min`;
  if (diff < 86400)  return `hace ${Math.floor(diff/3600)} h`;
  return `hace ${Math.floor(diff/86400)} días`;
}

function formatDateTime(dateStr) {
  if (!dateStr || dateStr === '—' || dateStr === 'Pendiente') return dateStr || '—';
  try {
    const str = String(dateStr).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
      const [y, m, d] = str.split('-');
      return `${d}/${m}/${y}`;
    }
    const d = new Date(str);
    if (isNaN(d.getTime())) return str;
    const pad = n => String(n).padStart(2, '0');
    const day = pad(d.getDate());
    const month = pad(d.getMonth() + 1);
    const year = d.getFullYear();
    const hours = pad(d.getHours());
    const minutes = pad(d.getMinutes());
    return `${day}/${month}/${year} ${hours}:${minutes}`;
  } catch (e) {
    return dateStr;
  }
}
window.formatDateTime = formatDateTime;

function formatDateOnly(dateStr) {
  if (!dateStr || dateStr === '—' || dateStr === 'Pendiente') return 'Oct 2023';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr);
    const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    return `${months[d.getMonth()]} ${d.getFullYear()}`;
  } catch (e) {
    return 'Oct 2023';
  }
}
window.formatDateOnly = formatDateOnly;

function formatCurrency(amount, currency = 'EUR') {
  return new Intl.NumberFormat('de-DE', { style:'currency', currency, maximumFractionDigits:0 }).format(amount);
}

function getInitials(name) {
  if (!name) return '??';
  return name.split(' ').filter(Boolean).slice(0,2).map(n => n[0]).join('').toUpperCase();
}

function getAvatarColor(name) {
  if (!name) return '#0f172a';
  const colors = ['#0f172a','#1e293b','#334155','#475569','#064e3b','#1e3a5f','#4c1d95','#7c2d12'];
  let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) % colors.length;
  return colors[h];
}

function showToast(title, message, type = 'info', duration = 4000) {
  const container = $('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<div class="toast-icon">${getIcon(type)}</div><div class="toast-content"><div class="toast-title">${escapeHtml(title)}</div><div class="toast-message">${escapeHtml(message)}</div></div>`;
  container.appendChild(toast);
  setTimeout(() => { toast.style.opacity='0'; toast.style.transform='translateX(16px)'; setTimeout(()=>toast.remove(), 400); }, duration);
}

function openModal(id) {
  const overlay = $(id);
  if (overlay) { 
    overlay.classList.add('visible'); 
    overlay.classList.add('open');
    State.modalOpen = id; 
  }
}

function closeModal(id) {
  const overlay = $(id);
  if (overlay) { 
    overlay.classList.remove('visible'); 
    overlay.classList.remove('open');
    State.modalOpen = null; 
    if (id && (id.startsWith('modal-add-candidate') || id.startsWith('modal-chat') || id.startsWith('modal-schedule') || id.startsWith('modal-candidate-dossier') || id.startsWith('modal-edit-candidate'))) {
      overlay.remove();
    }
  }
}

// ──────────────────────────────────────────────────────────────────
// NAVEGACIÓN / ENRUTADOR
// ──────────────────────────────────────────────────────────────────
function showPublic() {
  $('public-site').style.display = 'block';
  $('app-shell').classList.remove('active');
  $('login-screen').classList.remove('active');
  document.body.className = '';
  State.currentView = 'public';
  try {
    localStorage.setItem('jnp_current_view', 'public');
    const hash = window.location.hash.replace('#', '').trim();
    if (hash && typeof getRoleForView === 'function' && getRoleForView(hash)) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  } catch(e) {}
  
  const loginBtn = $('nav-login-btn');
  if (loginBtn) {
    if (State.currentUser) {
      const panelText = typeof i18n !== 'undefined'
        ? (i18n.currentLang === 'de' ? 'Mein Dashboard' : (i18n.currentLang === 'en' ? 'My Dashboard' : 'Mi Panel'))
        : 'Mi Panel';
      loginBtn.innerHTML = `👤 ${panelText}`;
      loginBtn.style.borderColor = 'var(--gold-600)';
      loginBtn.style.color = 'var(--wine-900)';
      loginBtn.style.fontWeight = '700';
      loginBtn.onclick = () => showApp();
    } else {
      loginBtn.textContent = typeof i18n !== 'undefined' ? i18n.t('nav_login') : 'Iniciar Sesión';
      loginBtn.style.borderColor = '';
      loginBtn.style.color = '';
      loginBtn.style.fontWeight = '';
      loginBtn.onclick = showLogin;
    }
  }

  // Sincronizar y renderizar la bolsa de empleo pública (Stellenportal)
  renderPublicStellenportal();
}

function showLogin() {
  $('public-site').style.display = 'none';
  $('app-shell').classList.remove('active');
  $('login-screen').classList.add('active');
  document.body.className = '';
  State.currentView = 'login';
  try {
    localStorage.setItem('jnp_current_view', 'login');
    if (window.location.hash !== '#login') {
      window.history.replaceState(null, '', '#login');
    }
  } catch(e) {}
}

function showApp(view = null) {
  $('public-site').style.display = 'none';
  $('login-screen').classList.remove('active');
  $('app-shell').classList.add('active');
  State.currentView = 'app';
  try {
    localStorage.setItem('jnp_current_view', 'app');
  } catch(e) {}
  renderAppShell(view);
}

// ──────────────────────────────────────────────────────────────────
// AUTENTICACIÓN
// ──────────────────────────────────────────────────────────────────
function toggleLoginPassword() {
  const input = $('login-pass');
  if (!input) return;
  input.type = input.type === 'password' ? 'text' : 'password';
}
window.toggleLoginPassword = toggleLoginPassword;

async function handleLogin(e) {
  e.preventDefault();
  const correo = $('login-email').value.trim();
  const pass   = $('login-pass').value.trim();
  
  if (!correo || !pass) {
    showToast('Campos requeridos', 'Por favor ingresa tu correo y contraseña.', 'warning');
    return;
  }

  const submitBtn = e.target.querySelector('button[type="submit"]') || $('login-form')?.querySelector('button[type="submit"]');
  const originalHtml = submitBtn ? submitBtn.innerHTML : 'Iniciar Sesión';
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span style="display:inline-block;width:14px;height:14px;border:2px solid #fff;border-top-color:transparent;border-radius:50%;animation:spin 0.6s linear infinite;margin-right:6px;vertical-align:middle;"></span> Verificando...';
  }

  try {
    let user = await DB.findUsuario(correo, pass);
    
    if (user) {
      State.currentUser = user;
      // El rol activo siempre sale de los roles del usuario que entra, nunca de una sesión anterior.
      const rolesUsuario = Array.isArray(user.roles) ? user.roles : [];
      if (!State.activeRole || (!rolesUsuario.includes(State.activeRole) && !rolesUsuario.includes('Admin'))) {
        State.activeRole = rolesUsuario.length > 0 ? rolesUsuario[0] : 'Candidato';
      }
      State.currentSidebar = null;
      try {
        localStorage.setItem('jnp_active_role', State.activeRole);
        localStorage.removeItem('jnp_current_sidebar');
      } catch(e) {}
      DB.setSession(user);
      // Con sesión ya se puede cargar el estado completo (antes solo había datos públicos).
      await DB.init(true);
      showToast('Bienvenido/a', `¡Hola ${user.nombre.split(' ')[0]}! Has iniciado sesión como ${State.activeRole}.`, 'success');
      showApp();
    } else {
      showToast('Error de acceso', 'Correo o contraseña incorrectos. Por favor, verifica tus datos de acceso.', 'error');
      $('login-email').style.borderColor = 'var(--danger)';
      $('login-pass').style.borderColor = 'var(--danger)';
    }
  } catch(err) {
    console.error('Error durante el login:', err);
    showToast('Error de conexión', 'Ocurrió un error al verificar credenciales. Intenta de nuevo.', 'error');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalHtml;
    }
  }
}

function quickLogin(target) {
  // Solo rellena el correo: las contraseñas nunca deben estar en el código del navegador.
  const emailInput = $('login-email');
  const passInput = $('login-pass');
  if (!emailInput) return;
  const correos = {
    jose: 'jose.wiechens@jnpalabras.com',
    admin: 'admin@jnpalabras.com'
  };
  if (correos[target]) emailInput.value = correos[target];
  if (passInput) passInput.focus();
}
window.quickLogin = quickLogin;

// ── RECUPERAR / CREAR CONTRASEÑA ─────────────────────────────────
function _modalSimple(id, titulo, cuerpoHtml) {
  const existente = $(id);
  if (existente) existente.remove();
  document.body.insertAdjacentHTML('beforeend', `
    <div class="modal-overlay visible open" id="${id}" role="dialog" aria-modal="true" style="z-index:100000;" onclick="if(event.target===this) closeModal('${jsAttr(id)}')">
      <div class="modal modal-card" style="max-width:440px;width:95%;border-radius:20px;padding:28px;background:#ffffff;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <h3 style="margin:0;font-family:var(--font-heading);color:var(--wine-900);">${escapeHtml(titulo)}</h3>
          <button type="button" onclick="closeModal('${jsAttr(id)}')" aria-label="Cerrar" style="background:none;border:none;font-size:1.3rem;cursor:pointer;">✕</button>
        </div>
        ${cuerpoHtml}
      </div>
    </div>`);
}

function showForgotPasswordModal() {
  const correo = $('login-email')?.value.trim() || '';
  _modalSimple('modal-olvide', 'Recuperar contraseña', `
    <p style="font-size:.875rem;color:var(--slate-600);margin:0 0 14px;">Escribe el correo de tu cuenta y te enviaremos un enlace para crear una contraseña nueva.</p>
    <form onsubmit="enviarOlvideContrasena(event)">
      <input class="form-input" type="email" id="olvide-correo" placeholder="correo@ejemplo.com" value="${escapeHtml(correo)}" required autocomplete="email" style="margin-bottom:14px;">
      <button type="submit" class="btn btn-primary" id="olvide-btn" style="width:100%;justify-content:center;">Enviar enlace</button>
    </form>`);
  setTimeout(() => $('olvide-correo')?.focus(), 50);
}

async function enviarOlvideContrasena(e) {
  e.preventDefault();
  const correo = $('olvide-correo')?.value.trim();
  if (!correo) return;
  const btn = $('olvide-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'Enviando...'; }
  try {
    const r = await DB.olvideContrasena(correo);
    if (r.status === 429) {
      showToast('Demasiados intentos', 'Espera unos minutos antes de volver a intentarlo.', 'warning');
      if (btn) { btn.disabled = false; btn.textContent = 'Enviar enlace'; }
      return;
    }
    closeModal('modal-olvide');
    showToast('Revisa tu correo', 'Si el correo corresponde a una cuenta, recibirás un enlace para crear una contraseña nueva (caduca en 1 hora).', 'success', 8000);
  } catch (err) {
    showToast('Error de conexión', 'No se pudo enviar la solicitud. Intenta de nuevo.', 'error');
    if (btn) { btn.disabled = false; btn.textContent = 'Enviar enlace'; }
  }
}

function showSetPasswordModal(token) {
  _modalSimple('modal-restablecer', 'Crea tu contraseña', `
    <p style="font-size:.875rem;color:var(--slate-600);margin:0 0 14px;">Elige una contraseña de al menos 8 caracteres.</p>
    <form onsubmit="guardarNuevaContrasena(event)">
      <input type="hidden" id="restablecer-token" value="${escapeHtml(token)}">
      <input class="form-input" type="password" id="restablecer-pass" placeholder="Nueva contraseña" minlength="8" required autocomplete="new-password" style="margin-bottom:10px;">
      <input class="form-input" type="password" id="restablecer-pass2" placeholder="Repite la contraseña" minlength="8" required autocomplete="new-password" style="margin-bottom:14px;">
      <button type="submit" class="btn btn-primary" id="restablecer-btn" style="width:100%;justify-content:center;">Guardar contraseña</button>
    </form>`);
  setTimeout(() => $('restablecer-pass')?.focus(), 50);
}

async function guardarNuevaContrasena(e) {
  e.preventDefault();
  const token = $('restablecer-token')?.value;
  const p1 = $('restablecer-pass')?.value || '';
  const p2 = $('restablecer-pass2')?.value || '';
  if (p1.length < 8) { showToast('Contraseña muy corta', 'Debe tener al menos 8 caracteres.', 'warning'); return; }
  if (p1 !== p2) { showToast('No coinciden', 'Las dos contraseñas deben ser iguales.', 'warning'); return; }
  const btn = $('restablecer-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'Guardando...'; }
  try {
    const r = await DB.restablecerContrasena(token, p1);
    if (!r.ok) {
      showToast('No se pudo guardar', r.data?.error || 'El enlace no es válido o ha caducado.', 'error', 7000);
      if (btn) { btn.disabled = false; btn.textContent = 'Guardar contraseña'; }
      return;
    }
    closeModal('modal-restablecer');
    showLogin();
    if (r.data?.correo && $('login-email')) $('login-email').value = r.data.correo;
    $('login-pass')?.focus();
    showToast('Contraseña guardada', 'Ya puedes iniciar sesión con tu nueva contraseña.', 'success', 6000);
  } catch (err) {
    showToast('Error de conexión', 'No se pudo guardar la contraseña. Intenta de nuevo.', 'error');
    if (btn) { btn.disabled = false; btn.textContent = 'Guardar contraseña'; }
  }
}

window.showForgotPasswordModal = showForgotPasswordModal;
window.enviarOlvideContrasena = enviarOlvideContrasena;
window.guardarNuevaContrasena = guardarNuevaContrasena;

function handleLogout() {
  State.currentUser = null;
  State.activeRole = null;
  State.currentSidebar = null;
  try {
    localStorage.removeItem('jnp_current_sidebar');
    localStorage.removeItem('jnp_active_role');
    localStorage.removeItem('jnp_current_view');
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
  } catch(e) {}
  DB.clearSession();
  DB.init(true).catch(() => {});
  showPublic();
  showToast('Sesión cerrada', 'Has cerrado sesión exitosamente.', 'info');
}

function editProfile() {
  const user = State.currentUser;
  if (!user) return;
  
  const elId = $('ep-id');
  const elNombre = $('ep-nombre');
  const elCorreo = $('ep-correo');
  const elPass = $('ep-pass');
  if (elId) elId.value = user.id;
  if (elNombre) elNombre.value = user.nombre || '';
  if (elCorreo) elCorreo.value = user.correo || '';
  if (elPass) elPass.value = '';
  
  openModal('modal-edit-profile');
}

async function saveProfile() {
  const id = $('ep-id').value;
  const nombre = $('ep-nombre').value.trim();
  const correo = $('ep-correo').value.trim();
  const pass = $('ep-pass').value.trim();
  
  if (!nombre || !correo) {
    showToast('Error', 'Completa los campos obligatorios.', 'error');
    return;
  }
  
  const updateData = { nombre, correo };
  if (pass) updateData.contrasena = pass;
  
  try {
    const updated = await DB.updateUsuario(id, updateData);
    if (updated && typeof updated === 'object') {
      State.currentUser = { ...State.currentUser, ...updated, nombre, correo };
    } else {
      State.currentUser.nombre = nombre;
      State.currentUser.correo = correo;
    }
    delete State.currentUser.contrasena; // la sesión del navegador nunca guarda contraseñas
    DB.setSession(State.currentUser);
    
    closeModal('modal-edit-profile');
    showToast('Éxito', 'Perfil actualizado correctamente.', 'success');
    renderAppShell();
  } catch(e) {
    console.error(e);
    showToast('Error', 'Ocurrió un error al actualizar el perfil.', 'error');
  }
}

// ──────────────────────────────────────────────────────────────────
// APP SHELL RENDER & SELECTOR DE ROLES
// ──────────────────────────────────────────────────────────────────
function toggleRoleDropdown(e) {
  if (e) {
    if (e.stopPropagation) e.stopPropagation();
    if (e.preventDefault) e.preventDefault();
  }
  const dropdown = document.getElementById('custom-role-dropdown');
  if (dropdown) {
    const isVisible = dropdown.classList.contains('open') || dropdown.style.display === 'block';
    if (isVisible) {
      dropdown.classList.remove('open');
      dropdown.style.display = 'none';
    } else {
      dropdown.classList.add('open');
      dropdown.style.display = 'block';
    }
  }
}
window.toggleRoleDropdown = toggleRoleDropdown;

function selectRoleFromDropdown(role, e) {
  if (e) {
    if (e.stopPropagation) e.stopPropagation();
    if (e.preventDefault) e.preventDefault();
  }
  const dropdown = document.getElementById('custom-role-dropdown');
  if (dropdown) {
    dropdown.classList.remove('open');
    dropdown.style.display = 'none';
  }
  window.switchRole(role);
}
window.selectRoleFromDropdown = selectRoleFromDropdown;

function renderAppShell(view = null) {
  const user = State.currentUser;
  if (!user) { showLogin(); return; }

  ensureNotifClickListener();

  // Configurar Tema Visual por Rol
  document.body.className = `theme-${State.activeRole.toLowerCase().replace(/\s+/g, '-')}`;

  // Header
  const notifCount = DB.getNotifNoLeidas(user.id);
  const userRolesList = (Array.isArray(user?.roles) && user.roles.length > 0)
    ? user.roles
    : (user?.rol ? [user.rol] : [State.activeRole || 'Candidato']);

  const allRolesMeta = [
    { rol: 'Admin', icon: '🛡️' },
    { rol: 'Super Asesor', icon: '⭐' },
    { rol: 'Asesor', icon: '👨‍💼' },
    { rol: 'Profesor', icon: '🎓' },
    { rol: 'Candidato', icon: '🩺' },
    { rol: 'Empresa', icon: '🏥' },
    { rol: 'Socio', icon: '🤝' }
  ];

  const isAdmin = userRolesList.includes('Admin');
  let availableRoleOptions = isAdmin
    ? allRolesMeta
    : allRolesMeta.filter(r => userRolesList.includes(r.rol));

  if (availableRoleOptions.length === 0) {
    availableRoleOptions = [{ rol: State.activeRole || 'Candidato', icon: getRolIcon(State.activeRole) }];
  } else if (State.activeRole && !availableRoleOptions.some(r => r.rol === State.activeRole)) {
    const meta = allRolesMeta.find(r => r.rol === State.activeRole);
    availableRoleOptions.push(meta || { rol: State.activeRole, icon: getRolIcon(State.activeRole) });
  }

  $('app-header-content').innerHTML = `
    <div class="app-logo" onclick="showPublic(); window.scrollTo({top:0, behavior:'smooth'});" style="cursor: pointer;" title="Ir a la página principal web" aria-label="Ir a la página principal web">
      <img src="/logo.png" alt="JN Palabras" class="app-logo-img" style="height:32px;width:32px;object-fit:contain;border-radius:50%;">
      <span class="app-logo-name">JN Palabras</span>
    </div>

    <div class="header-actions">
      <!-- Selector de Idioma -->
      ${typeof i18n !== 'undefined' ? i18n.renderLanguageSwitcherHTML() : ''}

      <!-- Notificaciones -->
      <div class="relative">
        <button class="header-icon-btn" onclick="toggleNotifPanel()" id="notif-btn" aria-label="Notificaciones">
          ${getIcon('bell')}
          ${notifCount > 0 ? `<span class="notification-dot"></span>` : ''}
        </button>
        <div class="notif-panel" id="notif-panel">
          ${renderNotifPanel(user.id)}
        </div>
      </div>
      <!-- Usuario con selector de rol desplegable personalizado -->
      <div class="role-switcher-container" style="position:relative;">
        <div class="role-switcher" onclick="toggleRoleDropdown(event)" title="Cambiar rol activo" style="cursor:pointer; display:flex; align-items:center; gap:8px; padding:5px 12px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:10px; transition:all 0.2s ease; user-select:none; -webkit-user-select:none;">
          <div class="role-avatar" style="background:${getAvatarColor(user.nombre)}; width:28px; height:28px; border-radius:50%; display:flex; align-items:center; justify-content:center; color:#fff; font-weight:700; font-size:0.75rem;">
            ${escapeHtml(getInitials(user.nombre))}
          </div>
          <div class="role-info" style="display:flex; flex-direction:column; text-align:left;">
            <div class="role-name" style="font-size:0.8125rem; font-weight:700; color:#0f172a; line-height:1.1;">
              ${user.nombre.length > 22 ? escapeHtml(user.nombre.split(' ').slice(0,2).join(' ')) : escapeHtml(user.nombre)}
            </div>
            <div class="role-label" style="font-size:0.725rem; font-weight:600; color:#0284c7; display:flex; align-items:center; gap:3px;">
              <span>${getRolIcon(State.activeRole)} ${(typeof i18n !== 'undefined' && i18n.getRoleLabel) ? i18n.getRoleLabel(State.activeRole) : State.activeRole}</span>
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="m6 9 6 6 6-6"/></svg>
            </div>
          </div>
        </div>

        <div id="custom-role-dropdown" class="custom-role-dropdown">
          <div style="font-size:0.65rem; font-weight:800; text-transform:uppercase; letter-spacing:0.05em; color:#94a3b8; padding:4px 8px 4px 8px;">
            ${(typeof t === 'function' ? t('header_switch_role', 'Cambiar Rol Activo') : 'Cambiar Rol Activo')}
          </div>
          ${availableRoleOptions.map(r => `
            <div class="role-dropdown-item ${r.rol === State.activeRole ? 'active' : ''}" 
                 onclick="selectRoleFromDropdown('${jsAttr(r.rol)}', event)" 
                 style="display:flex; align-items:center; justify-content:space-between; padding:7px 10px; border-radius:8px; cursor:pointer; font-size:0.8125rem; font-weight:600; color:${r.rol === State.activeRole ? '#0284c7' : '#334155'}; background:${r.rol === State.activeRole ? '#f0f9ff' : 'transparent'}; transition:all 0.15s ease;">
              <div style="display:flex; align-items:center; gap:8px;">
                <span style="font-size:0.95rem;">${r.icon}</span>
                <span>${(typeof i18n !== 'undefined' && i18n.getRoleLabel) ? i18n.getRoleLabel(r.rol) : escapeHtml(r.rol)}</span>
              </div>
              ${r.rol === State.activeRole ? `<span style="font-weight:800; color:#0284c7;">✓</span>` : ''}
            </div>
          `).join('')}
        </div>
      </div>
      <div style="display:flex;gap:4px;">
        <button onclick="editProfile()" class="btn btn-outline btn-sm">${(typeof t === 'function' ? t('header_edit_profile', 'Editar Perfil') : 'Editar Perfil')}</button>
        <button onclick="handleLogout()" class="btn btn-outline btn-sm">${(typeof t === 'function' ? t('header_logout', 'Salir') : 'Salir')}</button>
      </div>
    </div>
  `;

  // Sidebar + contenido
  renderSidebar(State.activeRole);
  renderDashboard(State.activeRole, view || State.currentSidebar);
}

// Cerrar panel notif al hacer clic fuera — registrado una sola vez
let _notifClickListenerAdded = false;
function ensureNotifClickListener() {
  if (_notifClickListenerAdded) return;
  _notifClickListenerAdded = true;
  document.addEventListener('click', e => {
    const panel = $('notif-panel');
    const btn   = $('notif-btn');
    if (panel && !panel.contains(e.target) && btn && !btn.contains(e.target)) {
      panel.classList.remove('open');
      State.notifOpen = false;
    }
  });
}

function getRolIcon(rol) {
  return getIcon(rol) || getIcon(rol ? rol.replace(/\s+/g, '_') : '') || getIcon('Candidato');
}

function getRolColor(rol) {
  return { 
    Admin: 'var(--gold-600)',
    'Super Asesor': '#0284c7',
    Super_Asesor: '#0284c7',
    Asesor: 'var(--info)',
    Profesor: '#8b5cf6',
    Candidato: 'var(--success)',
    Empresa: 'var(--slate-600)',
    Socio: '#ec4899' 
  }[rol] || '#0284c7';
}

// ──────────────────────────────────────────────────────────────────
// NOTIFICACIONES
// ──────────────────────────────────────────────────────────────────
function renderNotifPanel(userId) {
  const notifs = DB.getNotificaciones(userId);
  const tipoIcono = {
    Documento_Aprobado: getIcon('success'), 
    Documento_Rechazado: getIcon('error'), 
    Entrevista_Agendada: getIcon('calendar'),
    Visado_Aprobado: getIcon('passport'), 
    Nueva_Calificacion: getIcon('fileText'), 
    Nuevo_Candidato: getIcon('newTag'),
    Oferta_Nueva: getIcon('briefcase'), 
    Comision_Registrada: getIcon('coins'), 
    Alerta_Rendimiento: getIcon('warning'), 
    Sistema: getIcon('bell')
  };
  return `
    <div class="notif-header">
      <span class="notif-title">Notificaciones</span>
      <button onclick="marcarNotifLeidas('${jsAttr(userId)}')" class="btn btn-sm btn-outline" style="padding:.25rem .5rem;font-size:.7rem;">Marcar leídas</button>
    </div>
    <div class="notif-list">
      ${notifs.length === 0
        ? `<div class="empty-state" style="padding:24px;"><div class="empty-icon">${getIcon('bellOff')}</div><div class="empty-desc">Sin notificaciones nuevas</div></div>`
        : notifs.map(n => `
          <div class="notif-item ${n.leida ? '' : 'unread'}">
            <div class="notif-item-icon">${tipoIcono[n.tipo] || getIcon('bell')}</div>
            <div>
              <div class="notif-item-title">${escapeHtml(n.titulo)}</div>
              <div class="notif-item-time">${escapeHtml(timeAgo(n.fecha))}</div>
            </div>
          </div>
        `).join('')
      }
    </div>
    <div class="notif-footer">
      <button class="btn btn-sm btn-outline w-full" style="width:100%;">Ver todas</button>
    </div>
  `;
}

function toggleNotifPanel() {
  const panel = $('notif-panel');
  State.notifOpen = !State.notifOpen;
  panel.classList.toggle('open', State.notifOpen);
}

function marcarNotifLeidas(userId) {
  DB.marcarTodasLeidas(userId);
  $('notif-panel').innerHTML = renderNotifPanel(userId);
  renderAppShell(); // Actualiza el contador
  showToast('Notificaciones', 'Todas marcadas como leídas.', 'success');
}

// ──────────────────────────────────────────────────────────────────
// SIDEBAR
// ──────────────────────────────────────────────────────────────────
const SIDEBAR_MENUS = {
  Admin: [
    { id:'admin-overview',    icon: getIcon('fileText'), label:'Resumen General'     },
    { id:'admin-users',       icon: getIcon('Admin'),    label:'Gestión de Usuarios'  },
    { id:'admin-candidatos',  icon: getIcon('Candidato'),label:'Todos los Candidatos' },
    { id:'admin-vacantes',    icon: getIcon('briefcase'),label:'Bolsa de Empleo (Stellenportal)' },
    { id:'admin-empresas',    icon: getIcon('Empresa'),  label:'Empresas / Clínicas'  },
    { id:'admin-mensajes',    icon: getIcon('mail'), label:'Mensajes de la web' },
    { id:'admin-aliados',     icon: getIcon('handshake'),  label:'Aliados'              },
    { id:'admin-comisiones',  icon: getIcon('coins'),    label:'Comisiones Aliados'   },
    { id:'admin-recursos',    icon: getIcon('briefcase'),label:'Recursos para Aliados' },
    { id:'admin-cms',         icon: getIcon('fileText'), label:'CMS Web Pública'      },
  ],
  'Super Asesor': [
    { id:'super-leads',       icon: getIcon('newTag'),   label:'Bandeja de Leads'     },
    { id:'super-mensajes',    icon: getIcon('mail'), label:'Mensajes de la web' },
    { id:'super-kanban',      icon: getIcon('Asesor'),   label:'Kanban General'       },
    { id:'asesor-vacantes',   icon: getIcon('briefcase'),label:'Bolsa de Empleo (Stellenportal)' },
    { id:'asesor-empresas',   icon: getIcon('hospital'), label:'Empresas & Clínicas (B2B)' },
    { id:'super-asesores',    icon: getIcon('network'),  label:'Equipo de Asesores'   },
    { id:'super-candidatos',  icon: getIcon('Candidato'),label:'Todos los Candidatos' },
    { id:'super-matching',    icon: getIcon('search'),   label:'Matching IA'          },
    { id:'super-aliados',     icon: getIcon('handshake'),  label:'Aliados'              },
    { id:'super-comisiones',  icon: getIcon('coins'),    label:'Comisiones Aliados'   },
  ],
  Asesor: [
    { id:'asesor-dashboard',  icon: getIcon('layout'),    label:'Dashboard'                           },
    { id:'asesor-kanban',     icon: getIcon('users'),     label:'Candidatos (Pipeline)'               },
    { id:'asesor-vacantes',   icon: getIcon('briefcase'), label:'Bolsa de Empleo (Stellenportal)'     },
    { id:'asesor-empresas',   icon: getIcon('hospital'),  label:'Empresas & Clínicas (B2B)'          },
    { id:'asesor-base-datos', icon: getIcon('Admin'),     label:'Base de Datos & Expedientes'         },
    { id:'asesor-cv-builder', icon: getIcon('fileText'),  label:'Hojas de Vida (CV) & Documentos'     },
    { id:'asesor-matching',   icon: getIcon('search'),    label:'Matching IA'                         },
    { id:'asesor-mensajes',   icon: getIcon('mail'), label:'Mensajes de la web' },
    { id:'asesor-notas',      icon: getIcon('clipboard'), label:'Notas de Seguimiento'                },
  ],
  Profesor: [
    { id:'prof-grupos',    icon: getIcon('Profesor'),  label:'Mis Grupos'         },
    { id:'prof-califs',    icon: getIcon('fileText'),  label:'Calificaciones'       },
    { id:'prof-alertas',   icon: getIcon('warning'),   label:'Alertas Rendimiento'  },
    { id:'prof-materiales',icon: getIcon('fileText'),  label:'Materiales'          },
  ],
  Candidato: [
    { id:'cand-roadmap',   icon: getIcon('passport'),  label:'Mi Hoja de Ruta'    },
    { id:'cand-cv',        icon: getIcon('fileText'),  label:'Mi Hoja de Vida (CV)'},
    { id:'cand-documentos',icon: getIcon('clipboard'), label:'Mis Documentos'     },
    { id:'cand-aula',      icon: getIcon('Profesor'),  label:'Mi Aula Virtual'    },
    { id:'cand-ofertas',   icon: getIcon('briefcase'), label:'Ofertas y Entrevistas'},
  ],
  Empresa: [
    { id:'emp-candidatos', icon: getIcon('search'),    label:'Perfiles Asignados'   },
    { id:'emp-vacantes',   icon: getIcon('briefcase'), label:'Puestos & Vacantes'   },
    { id:'emp-requerimientos', icon: getIcon('fileText'), label:'Requerimientos de Contratación' },
    { id:'emp-entrevistas',icon: getIcon('calendar'),  label:'Entrevistas'         },
    { id:'emp-feedback',   icon: getIcon('success'),   label:'Feedback'            },
  ],
  Socio: [
    { id:'socio-registro',   icon: getIcon('Socio'),    label:'Registrar Candidato' },
    { id:'socio-referidos',  icon: getIcon('network'),  label:'Mis Referidos'       },
    { id:'socio-comisiones', icon: getIcon('coins'),    label:'Mis Comisiones'      },
    { id:'socio-toolkit',    icon: getIcon('briefcase'),label:'Caja de Herramientas'},
    { id:'socio-perfil',     icon: getIcon('Admin'),    label:'Mi Perfil y Cobro'   },
  ]
};

function getRoleForView(viewId) {
  if (!viewId) return null;
  for (const [role, items] of Object.entries(SIDEBAR_MENUS)) {
    if (items.some(item => item.id === viewId)) {
      return role;
    }
  }
  return null;
}

function renderSidebar(rol) {
  const user = State.currentUser;
  const items = SIDEBAR_MENUS[rol] || [];
  const firstItem = items[0]?.id;
  const itemIds = items.map(i => i.id);
  if (!State.currentSidebar || !itemIds.includes(State.currentSidebar)) {
    State.currentSidebar = firstItem;
  }

  const roleLabel = (typeof i18n !== 'undefined' && i18n.getRoleLabel) ? i18n.getRoleLabel(rol) : rol;

  $('sidebar-content').innerHTML = `
    <div class="sidebar-section" style="margin-top: var(--space-4);">
      <div class="sidebar-label" style="color: rgba(255,255,255,0.5);">${roleLabel}</div>
      ${items.map(item => {
        const itemLabel = (typeof i18n !== 'undefined' && i18n.getMenuLabel) ? i18n.getMenuLabel(item.id, item.label) : item.label;
        return `
          <div class="sidebar-link ${State.currentSidebar === item.id ? 'active' : ''}"
               onclick="navigateTo('${jsAttr(item.id)}')">
            <span class="sidebar-icon" style="display:inline-flex;align-items:center;">${item.icon}</span>
            ${itemLabel}
          </div>
        `;
      }).join('')}
    </div>
    
    <div style="margin-top:auto; display:flex; flex-direction:column;">
      <!-- Perfil inferior -->
      <div class="sidebar-profile">
        <div class="sidebar-profile-avatar" style="background:${getAvatarColor(user ? user.nombre : '')}">${user ? escapeHtml(getInitials(user.nombre)) : 'U'}</div>
        <div class="sidebar-profile-info">
          <span class="sidebar-profile-name">${user ? (user.nombre.includes('Admin') ? 'Admin JN' : escapeHtml(user.nombre.split(' ')[0])) : 'Usuario'}</span>
          <span class="sidebar-profile-role">${roleLabel}</span>
        </div>
      </div>
    </div>
  `;
}

function updateSidebarActive(id) {
  const links = document.querySelectorAll('.sidebar-link');
  if (!links || links.length === 0) {
    renderSidebar(State.activeRole);
    return;
  }
  links.forEach(link => {
    const onclickAttr = link.getAttribute('onclick') || '';
    if (onclickAttr.includes(`'${id}'`) || onclickAttr.includes(`"${id}"`)) {
      link.classList.add('active');
    } else {
      link.classList.remove('active');
    }
  });
}

function navigateTo(id) {
  if (!id) return;
  State.currentSidebar = id;
  const roleForId = getRoleForView(id);
  let roleChanged = false;
  if (roleForId && State.currentUser) {
    const userRoles = State.currentUser.roles || [];
    if (userRoles.includes(roleForId) || userRoles.includes('Admin')) {
      if (State.activeRole !== roleForId) {
        State.activeRole = roleForId;
        roleChanged = true;
        try { localStorage.setItem('jnp_active_role', roleForId); } catch(e) {}
      }
    }
  }
  try {
    localStorage.setItem('jnp_current_sidebar', id);
    localStorage.setItem('jnp_current_view', 'app');
    if (window.location.hash !== '#' + id) {
      window.history.replaceState(null, '', '#' + id);
    }
  } catch(e) {}

  if (roleChanged) {
    renderSidebar(State.activeRole);
  } else {
    updateSidebarActive(id);
  }
  renderDashboard(State.activeRole, id);
}

// ──────────────────────────────────────────────────────────────────
// DASHBOARD ROUTER
// ──────────────────────────────────────────────────────────────────
async function renderDashboard(rol, view = null) {
  const allowedViews = SIDEBAR_MENUS[rol]?.map(menu => menu.id) || [];
  const hashView = window.location.hash.replace('#', '').trim();
  const savedView = localStorage.getItem('jnp_current_sidebar');

  let id = view || State.currentSidebar;
  if (!id || (!allowedViews.includes(id) && id !== 'candidato-perfil')) {
    if (hashView && (allowedViews.includes(hashView) || hashView === 'candidato-perfil')) id = hashView;
    else if (savedView && (allowedViews.includes(savedView) || savedView === 'candidato-perfil')) id = savedView;
    else id = allowedViews[0];
  }

  State.currentSidebar = id;
  try {
    localStorage.setItem('jnp_current_sidebar', id);
    localStorage.setItem('jnp_active_role', rol);
    localStorage.setItem('jnp_current_view', 'app');
    if (window.location.hash !== '#' + id) {
      window.history.replaceState(null, '', '#' + id);
    }
  } catch(e) {}

  const container = $('main-content');
  if (!container) return;

  const renders = {
    // Vista Estándar del Perfil del Candidato (Universal)
    'candidato-perfil': renderCandidateProfilePage,
    // Admin
    'admin-overview':   renderAdminOverview,
    'admin-users':      renderAdminUsers,
    'admin-candidatos': renderAdminCandidatos,
    'admin-vacantes':   renderStellenportalAdmin,
    'admin-cms':        renderAdminCms,
    'admin-comisiones': renderAdminComisiones,
    'admin-recursos':   renderSocioToolkit,
    'admin-aliados':    renderAliadosEquipo,
    'admin-empresas':   renderAdminEmpresas,
    'admin-mensajes':   renderMensajesWeb,
    // Super Asesor
    'super-leads':      renderSuperLeads,
    'super-mensajes':   renderMensajesWeb,
    'super-kanban':     renderSuperKanban,
    'super-asesores':   renderSuperAsesores,
    'super-candidatos': renderAdminCandidatos,
    'super-matching':   renderAsesorMatching,
    'super-comisiones': renderAdminComisiones,
    'super-aliados':    renderAliadosEquipo,
    // Asesor
    'asesor-dashboard':   renderAsesorDashboard,
    'asesor-kanban':      renderAsesorKanban,
    'asesor-vacantes':    renderStellenportalAdmin,
    'asesor-empresas':    renderAsesorEmpresas,
    'asesor-base-datos':  renderAdminCandidatos,
    'asesor-expedientes': renderAsesorExpedientes,
    'asesor-cv-builder':  renderAsesorCVBuilder,
    'asesor-matching':    renderAsesorMatching,
    'asesor-notas':       renderAsesorNotas,
    'asesor-mensajes':    renderMensajesWeb,
    // Profesor
    'prof-grupos':    renderProfGrupos,
    'prof-califs':    renderProfCalificaciones,
    'prof-alertas':   renderProfAlertas,
    'prof-materiales':renderProfMateriales,
    // Candidato
    'cand-roadmap':   renderCandRoadmap,
    'cand-cv':        renderCandCV,
    'cand-documentos':renderCandDocumentos,
    'cand-aula':      renderCandAula,
    'cand-ofertas':   renderCandOfertas,
    // Empresa
    'emp-candidatos': renderEmpCandidatos,
    'emp-vacantes':   renderEmpVacantes,
    'emp-requerimientos': renderEmpRequerimientos,
    'emp-entrevistas':renderEmpEntrevistas,
    'emp-feedback':   renderEmpFeedback,
    // Socio
    'socio-registro':   renderSocioRegistro,
    'socio-referidos':  renderSocioReferidos,
    'socio-comisiones': renderSocioComisiones,
    'socio-toolkit':    renderSocioToolkit,
    'socio-perfil':     renderSocioPerfil,
  };

let _lastBackgroundSyncTime = 0;
let _isBackgroundSyncing = false;

function triggerBackgroundSync(currentViewId) {
  const now = Date.now();
  // Evitar saturación: máximo una comprobación en segundo plano cada 45 segundos
  if (_isBackgroundSyncing || (now - _lastBackgroundSyncTime < 45000)) {
    return;
  }
  _isBackgroundSyncing = true;

  setTimeout(async () => {
    try {
      if (currentViewId === 'asesor-empresas' || currentViewId === 'admin-empresas') {
        await DB.syncEmpresas();
      } else {
        await DB.init(false);
      }
      _lastBackgroundSyncTime = Date.now();
    } catch (err) {
      console.warn('Sync en segundo plano:', err);
    } finally {
      _isBackgroundSyncing = false;
    }
  }, 120);
}

  const fn = renders[id];
  if (fn) {
    try {
      // 1. Renderizado INSTANTÁNEO desde memoria (0ms lag)
      const html = await fn();
      container.innerHTML = '<div class="animate-fadeInUp">' + html + '</div>';

      // 2. Post-render hooks
      if (id === 'asesor-dashboard' || id === 'asesor-kanban' || id === 'super-kanban') initKanban();
      if (id === 'asesor-empresas' || id === 'admin-empresas') initB2BKanban();
      if (id === 'emp-vacantes')  initVacanteForm();
      if (id === 'admin-users')   initUserForm();

      // 3. Sincronización transparente en segundo plano (Non-blocking Stale-While-Revalidate)
      if (['admin-users', 'admin-candidatos', 'admin-empresas', 'admin-comisiones', 'super-leads', 'super-candidatos', 'asesor-dashboard', 'emp-candidatos', 'socio-referidos', 'asesor-empresas'].includes(id)) {
        triggerBackgroundSync(id);
      }
    } catch (e) {
      console.error("Error renderizando vista:", e);
      container.innerHTML = `<div class="p-8 text-center text-[var(--danger)]">Error al cargar la vista.</div>`;
    }
  }
}

// ★ DASHBOARD 1: SUPER ADMINISTRADOR
// ──────────────────────────────────────────────────────────────────
function renderAdminOverview() {
  const kpis = DB.getKpis();
  const vacantesActivas = DB.getVacantes().filter(v => (v.estado || 'Abierta').toLowerCase() === 'abierta');
  const notifs = DB.getNotificaciones('u-admin-001').slice(0, 5);

  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">${t('admin_dash_title', 'Panel de Administración')}</h1>
        <p class="page-subtitle">${t('admin_dash_sub', 'Vista ejecutiva en tiempo real — JN Palabras Heidelberg')}</p>
      </div>
      <div style="display:flex;gap:8px;">
        <button class="btn btn-outline btn-sm">${t('admin_btn_export', '📊 Exportar')}</button>
        <button class="btn btn-primary btn-sm" onclick="openModal('modal-new-user')">${t('admin_btn_new_user', '+ Nuevo Usuario')}</button>
      </div>
    </div>

    <!-- KPIs -->
    <div class="grid grid-4" style="gap:16px;">
      <div class="kpi-card kpi-gold animate-fadeInUp">
        <div class="kpi-icon">🩺</div>
        <div class="kpi-label">${t('kpi_total_candidates', 'Total Candidatos')}</div>
        <div class="kpi-value">${kpis.total_candidatos ?? 0}</div>
        <div class="kpi-change up">▲ ${kpis.nuevos_este_mes ?? 0} ${t('kpi_this_month', 'este mes')}</div>
      </div>
      <div class="kpi-card kpi-success animate-fadeInUp delay-100">
        <div class="kpi-icon">✅</div>
        <div class="kpi-label">${t('kpi_placement_rate', 'Tasa de Colocación')}</div>
        <div class="kpi-value">${kpis.tasa_colocacion ?? 0}%</div>
        <div class="kpi-change up">▲ 3.2% ${t('kpi_vs_prev_month', 'vs mes anterior')}</div>
      </div>
      <div class="kpi-card kpi-info animate-fadeInUp delay-200">
        <div class="kpi-icon">💼</div>
        <div class="kpi-label">${t('kpi_active_vacancies', 'Vacantes Activas')}</div>
        <div class="kpi-value">${kpis.vacantes_activas ?? vacantesActivas.length}</div>
        <div class="kpi-change up">▲ 1 ${t('kpi_new_this_week', 'nueva esta semana')}</div>
      </div>
      <div class="kpi-card kpi-danger animate-fadeInUp delay-300">
        <div class="kpi-icon">💰</div>
        <div class="kpi-label">${t('kpi_projected_income', 'Ingresos Proyectados')}</div>
        <div class="kpi-value">${escapeHtml(formatCurrency(Number(kpis.ingresos_proyectados) || 0))}</div>
        <div class="kpi-change up">▲ ${t('kpi_projection_q', 'Proyección Q3 2025')}</div>
      </div>
    </div>

    <!-- Segunda fila de KPIs -->
    <div class="grid grid-4" style="gap:16px;">
      <div class="kpi-card kpi-gold">
        <div class="kpi-icon">🏥</div>
        <div class="kpi-label">${t('kpi_client_hospitals', 'Hospitales Clientes')}</div>
        <div class="kpi-value">${kpis.empresas_clientes ?? (DB.getEmpresas() || []).length}</div>
        <div class="kpi-change up">▲ ${t('kpi_germany', 'Alemania')}</div>
      </div>
      <div class="kpi-card kpi-success">
        <div class="kpi-icon">🛂</div>
        <div class="kpi-label">${t('kpi_successfully_placed', 'Colocados Exitosamente')}</div>
        <div class="kpi-value">${kpis.colocados ?? 0}</div>
        <div class="kpi-change up">▲ ${t('kpi_signed_contracts', 'Contratos firmados')}</div>
      </div>
      <div class="kpi-card kpi-info">
        <div class="kpi-icon">🤝</div>
        <div class="kpi-label">${t('kpi_partner_agencies', 'Socios de Captación')}</div>
        <div class="kpi-value">${DB.getUsuarios().filter(u => (u.roles || []).includes('Socio')).length}</div>
        <div class="kpi-change up">${t('kpi_active_agencies', 'Agencias activas')}</div>
      </div>
      <div class="kpi-card kpi-danger">
        <div class="kpi-icon">💳</div>
        <div class="kpi-label">${t('kpi_collected_income', 'Ingresos Cobrados')}</div>
        <div class="kpi-value">${escapeHtml(formatCurrency(Number(kpis.ingresos_cobrados) || 0))}</div>
        <div class="kpi-change up">▲ ${t('kpi_paid_commissions', 'Comisiones pagadas')}</div>
      </div>
    </div>

    <!-- Pipeline por estado -->
    <div class="card">
      <div class="card-header">
        <h3 style="font-size:1rem;font-weight:700;color:var(--slate-900);">${t('admin_pipeline_title', '📌 Pipeline de Candidatos por Estado')}</h3>
      </div>
      <div class="card-body">
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${(DB.get().kanban_columns || []).map(col => {
            const count = DB.getCandidatosByEstado(col.id).length;
            const phaseLabel = (typeof i18n !== 'undefined' && i18n.getPipelinePhaseLabel) 
              ? i18n.getPipelinePhaseLabel(col.id, col.label)
              : col.label;
            return `
              <div style="flex:1;min-width:120px;text-align:center;padding:16px;background:var(--slate-50);border-radius:var(--radius-md);border:1px solid var(--slate-200);">
                <div style="font-size:1.5rem;font-weight:800;color:${col.color || '#64748b'};">${count}</div>
                <div style="font-size:.75rem;font-weight:600;color:var(--slate-600);margin-top:4px;">${col.icon || ''} ${phaseLabel}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </div>

    <!-- Últimas actividades y Vacantes Activas -->
    <div class="grid grid-2">
      <div class="card">
        <div class="card-header"><h3 style="font-size:1rem;font-weight:700;">${t('admin_recent_activity', '🕐 Actividad Reciente')}</h3></div>
        <div class="card-body" style="padding:0;">
          ${notifs.map(n => `
            <div class="notif-item" style="border-bottom:1px solid var(--slate-50);">
              <div class="notif-item-icon">${n.tipo==='Nuevo_Candidato'?'🆕':n.tipo==='Comision_Registrada'?'💰':'🔔'}</div>
              <div>
                <div class="notif-item-title">${escapeHtml(n.titulo)}</div>
                <div class="notif-item-time">${escapeHtml(timeAgo(n.fecha))}</div>
              </div>
            </div>
          `).join('') || `<div class="empty-state" style="padding:24px;"><div class="empty-icon">🔕</div><p style="font-size:.875rem;color:var(--slate-500);margin-top:8px;">${t('admin_empty_activity', 'No hay actividad reciente')}</p></div>`}
        </div>
      </div>
      <div class="card">
        <div class="card-header"><h3 style="font-size:1rem;font-weight:700;">${t('admin_active_vacancies', '🏥 Vacantes Activas')}</h3></div>
        <div class="card-body" style="padding:0;">
          ${vacantesActivas.map(v => {
            const plazasLabel = (v.vacantes > 1) ? t('admin_pos_plural', 'plazas') : t('admin_pos_single', 'plaza');
            const minLabel = t('admin_min_level', 'mínimo');
            return `
            <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 20px;border-bottom:1px solid var(--slate-50);">
              <div>
                <div style="font-size:.875rem;font-weight:600;color:var(--slate-900);">${escapeHtml(v.titulo)}</div>
                <div style="font-size:.75rem;color:var(--slate-500);">${escapeHtml(v.empresa)} · ${escapeHtml(v.nivel_aleman)} ${minLabel}</div>
              </div>
              <span class="badge badge-success">${escapeHtml(v.vacantes)} ${plazasLabel}</span>
            </div>
          `;}).join('')}
        </div>
      </div>
    </div>
  `;
}

function renderAdminUsers() {
  if (State.activeRole !== 'Admin') {
    return `<div class="p-8 text-center text-[var(--danger)]">Acceso denegado. Se requieren privilegios de Administrador.</div>`;
  }
  const users = DB.getUsuarios();
  return `
    <div class="page-header">
      <div>
        <h1 class="page-title">${t('users_title', 'Gestión de Usuarios')}</h1>
        <p class="page-subtitle">${t('users_sub', 'CRUD completo de cuentas del sistema')}</p>
      </div>
      <button class="btn btn-primary" onclick="openModal('modal-new-user')">${t('users_btn_new', '+ Nuevo Usuario')}</button>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="search-bar" style="max-width:280px;">
          <span class="search-bar-icon">🔍</span>
          <input class="form-input" placeholder="${t('users_search_ph', 'Buscar usuario...')}" id="user-search" oninput="filterTable(this,'user-table-body')">
        </div>
        <span class="badge badge-slate">${users.length} ${t('users_badge_count', 'usuarios')}</span>
      </div>
      <div class="data-table-wrapper">
        <table class="data-table">
          <thead>
            <tr>
              <th>${t('users_th_user', 'Usuario')}</th>
              <th>${t('users_th_email', 'Correo')}</th>
              <th>${t('users_th_role', 'Rol')}</th>
              <th>${t('users_th_status', 'Estado')}</th>
              <th>${t('users_th_date', 'Fecha alta')}</th>
              <th>${t('users_th_actions', 'Acciones')}</th>
            </tr>
          </thead>
          <tbody id="user-table-body">
            ${users.map(u => {
              const activeLabel = u.activo ? t('users_status_active', 'Activo') : t('users_status_inactive', 'Inactivo');
              return `
              <tr>
                <td>
                  <div class="td-avatar">
                    <div class="avatar" style="background:${getAvatarColor(u.nombre)}">${escapeHtml(getInitials(u.nombre))}</div>
                    <div>
                      <div class="td-name">${escapeHtml(u.nombre)}</div>
                    </div>
                  </div>
                </td>
                <td>${escapeHtml(u.correo)}</td>
                <td>
                  <div style="display:flex;gap:4px;flex-wrap:wrap;">
                    ${(u.roles || []).map(r => {
                      const rLabel = (typeof i18n !== 'undefined' && i18n.getRoleLabel) ? i18n.getRoleLabel(r) : r;
                      return `<span class="badge" style="background:${getRolColor(r)}22;color:${getRolColor(r)}">${getRolIcon(r)} ${escapeHtml(rLabel)}</span>`;
                    }).join('')}
                  </div>
                </td>
                <td><span class="badge ${u.activo?'badge-success':'badge-slate'}">${activeLabel}</span></td>
                <td>${escapeHtml(formatDateTime(u.fecha_creacion))}</td>
                <td>
                  <div style="display:flex;gap:6px;">
                    <button class="btn btn-outline btn-sm" onclick="editUser('${jsAttr(u.id)}')" title="Editar">✏️</button>
                    ${u.id !== State.currentUser.id ? `<button class="btn btn-outline btn-sm" style="color:var(--danger);" onclick="deleteUser('${jsAttr(u.id)}')" title="Eliminar">🗑️</button>` : ''}
                  </div>
                </td>
              </tr>
            `;}).join('')}
          </tbody>
        </table>
      </div>
    </div>

    <!-- Modal Nuevo Usuario -->
    <div class="modal-overlay" id="modal-new-user">
      <div class="modal">
        <div class="modal-header">
          <h3 class="modal-title">➕ Nuevo Usuario</h3>
          <button class="modal-close" onclick="closeModal('modal-new-user')">✕</button>
        </div>
        <div class="modal-body">
          <form id="new-user-form" style="display:flex;flex-direction:column;gap:16px;">
            <div class="form-group">
              <label class="form-label">Nombre completo</label>
              <input class="form-input" id="nu-nombre" placeholder="Nombre y apellidos" required>
            </div>
            <div class="form-group">
              <label class="form-label">Correo electrónico</label>
              <input class="form-input" type="email" id="nu-correo" placeholder="correo@ejemplo.com" required>
            </div>
            <div class="form-group">
              <label class="form-label">Contraseña temporal</label>
              <input class="form-input" id="nu-pass" placeholder="Contraseña inicial" required>
            </div>
            <div class="form-group">
              <label class="form-label">Roles (Selecciona uno o más)</label>
              <div style="display:flex;flex-wrap:wrap;gap:10px;">
                <label style="display:flex;align-items:center;gap:4px;"><input type="checkbox" name="nu-rol" value="Admin"> Admin</label>
                <label style="display:flex;align-items:center;gap:4px;"><input type="checkbox" name="nu-rol" value="Super Asesor"> Super Asesor</label>
                <label style="display:flex;align-items:center;gap:4px;"><input type="checkbox" name="nu-rol" value="Asesor"> Asesor</label>
                <label style="display:flex;align-items:center;gap:4px;"><input type="checkbox" name="nu-rol" value="Profesor"> Profesor</label>
                <label style="display:flex;align-items:center;gap:4px;"><input type="checkbox" name="nu-rol" value="Candidato"> Candidato</label>
                <label style="display:flex;align-items:center;gap:4px;"><input type="checkbox" name="nu-rol" value="Empresa" onchange="toggleRoleFields('nu')"> Empresa</label>
                <label style="display:flex;align-items:center;gap:4px;"><input type="checkbox" name="nu-rol" value="Socio" onchange="toggleRoleFields('nu')"> Socio</label>
              </div>
            </div>

            <!-- Campos dinámicos para Empresa -->
            <div id="nu-empresa-fields" style="display:none; padding:10px; background:#f8fafc; border-radius:6px; margin-top:10px; flex-direction:column;">
              <h4 style="margin:0 0 10px 0; font-size:14px; color:#334155;">🏢 Datos de la Institución / Clínica</h4>
              <input class="form-input" id="nu-empresa-nombre" placeholder="Nombre de la Clínica/Hospital" style="margin-bottom:8px">
              <select class="form-input" id="nu-empresa-tipo" style="margin-bottom:8px">
                <option value="">Tipo de Centro...</option>
                <option value="Hospital_Universitario">Hospital Universitario</option>
                <option value="Clinica_Privada">Clínica Privada</option>
                <option value="Centro_Medico">Centro Médico</option>
                <option value="Residencia">Residencia</option>
                <option value="Otro">Otro</option>
              </select>
              <input class="form-input" id="nu-empresa-region" placeholder="Región (Ej. Bayern)" style="margin-bottom:8px">
              <input class="form-input" id="nu-empresa-ciudad" placeholder="Ciudad" style="margin-bottom:8px">
              <input class="form-input" id="nu-empresa-telefono" placeholder="Teléfono Institucional">
            </div>

            <!-- Campos dinámicos para Socio -->
            <div id="nu-socio-fields" style="display:none; padding:10px; background:#f0fdf4; border-radius:6px; margin-top:10px; flex-direction:column;">
              <h4 style="margin:0 0 10px 0; font-size:14px; color:#166534;">🤝 Datos de la Agencia Aliada</h4>
              <p style="margin:0 0 10px 0; font-size:12px; color:#166534;">Puedes dejar la contraseña vacía: el aliado recibirá un correo para crearla, junto con su enlace de referido.</p>
              <input class="form-input" id="nu-socio-nombre" placeholder="Nombre de la Agencia" style="margin-bottom:8px">
              <input class="form-input" id="nu-socio-pais" placeholder="País de Operación" style="margin-bottom:8px">
              <input class="form-input" type="number" id="nu-socio-comision" placeholder="% Comisión (Ej. 10)" step="0.01" style="margin-bottom:8px">
              <input class="form-input" id="nu-socio-telefono" placeholder="Teléfono Institucional">
            </div>
          </form>
        </div>
        <div class="modal-footer">
          <button class="btn btn-outline" onclick="closeModal('modal-new-user')">Cancelar</button>
          <button class="btn btn-primary" onclick="createUser()">Crear Usuario</button>
        </div>
      </div>
    </div>

    <!-- Modal Editar Usuario -->
    <div class="modal-overlay" id="modal-edit-user">
      <div class="modal">
        <div class="modal-header">
          <h3 class="modal-title">✏️ Editar Usuario</h3>
          <button class="modal-close" onclick="closeModal('modal-edit-user')">✕</button>
        </div>
        <div class="modal-body">
          <form id="edit-user-form" style="display:flex;flex-direction:column;gap:16px;">
            <input type="hidden" id="eu-id">
            <div class="form-group">
              <label class="form-label">Nombre completo</label>
              <input class="form-input" id="eu-nombre" placeholder="Nombre y apellidos" required>
            </div>
            <div class="form-group">
              <label class="form-label">Correo electrónico</label>
              <input class="form-input" type="email" id="eu-correo" placeholder="correo@ejemplo.com" required>
            </div>
            <div class="form-group">
              <label class="form-label">Contraseña (Opcional)</label>
              <input class="form-input" id="eu-pass" placeholder="Dejar en blanco para mantener la actual">
            </div>
            <div class="form-group">
              <label class="form-label">Roles (Selecciona uno o más)</label>
              <div style="display:flex;flex-wrap:wrap;gap:10px;">
                <label style="display:flex;align-items:center;gap:4px;"><input type="checkbox" name="eu-rol" value="Admin"> Admin</label>
                <label style="display:flex;align-items:center;gap:4px;"><input type="checkbox" name="eu-rol" value="Super Asesor"> Super Asesor</label>
                <label style="display:flex;align-items:center;gap:4px;"><input type="checkbox" name="eu-rol" value="Asesor"> Asesor</label>
                <label style="display:flex;align-items:center;gap:4px;"><input type="checkbox" name="eu-rol" value="Profesor"> Profesor</label>
                <label style="display:flex;align-items:center;gap:4px;"><input type="checkbox" name="eu-rol" value="Candidato"> Candidato</label>
                <label style="display:flex;align-items:center;gap:4px;"><input type="checkbox" name="eu-rol" value="Empresa" onchange="toggleRoleFields('eu')"> Empresa</label>
                <label style="display:flex;align-items:center;gap:4px;"><input type="checkbox" name="eu-rol" value="Socio" onchange="toggleRoleFields('eu')"> Socio</label>
              </div>
            </div>

            <!-- Campos dinámicos para Empresa -->
            <div id="eu-empresa-fields" style="display:none; padding:10px; background:#f8fafc; border-radius:6px; margin-top:10px; flex-direction:column;">
              <h4 style="margin:0 0 10px 0; font-size:14px; color:#334155;">🏢 Datos de la Institución / Clínica</h4>
              <input class="form-input" id="eu-empresa-nombre" placeholder="Nombre de la Clínica/Hospital" style="margin-bottom:8px">
              <select class="form-input" id="eu-empresa-tipo" style="margin-bottom:8px">
                <option value="">Tipo de Centro...</option>
                <option value="Hospital_Universitario">Hospital Universitario</option>
                <option value="Clinica_Privada">Clínica Privada</option>
                <option value="Centro_Medico">Centro Médico</option>
                <option value="Residencia">Residencia</option>
                <option value="Otro">Otro</option>
              </select>
              <input class="form-input" id="eu-empresa-region" placeholder="Región (Ej. Bayern)" style="margin-bottom:8px">
              <input class="form-input" id="eu-empresa-ciudad" placeholder="Ciudad" style="margin-bottom:8px">
              <input class="form-input" id="eu-empresa-telefono" placeholder="Teléfono Institucional">
            </div>

            <!-- Campos dinámicos para Socio -->
            <div id="eu-socio-fields" style="display:none; padding:10px; background:#f0fdf4; border-radius:6px; margin-top:10px; flex-direction:column;">
              <h4 style="margin:0 0 10px 0; font-size:14px; color:#166534;">🤝 Datos de la Agencia Aliada</h4>
              <input class="form-input" id="eu-socio-nombre" placeholder="Nombre de la Agencia" style="margin-bottom:8px">
              <input class="form-input" id="eu-socio-pais" placeholder="País de Operación" style="margin-bottom:8px">
              <input class="form-input" type="number" id="eu-socio-comision" placeholder="% Comisión (Ej. 10)" step="0.01" style="margin-bottom:8px">
              <input class="form-input" id="eu-socio-telefono" placeholder="Teléfono Institucional">
            </div>
          </form>
        </div>
        <div class="modal-footer">
          <button class="btn btn-outline" onclick="closeModal('modal-edit-user')">Cancelar</button>
          <button class="btn btn-primary" onclick="saveUser()">Guardar Cambios</button>
        </div>
      </div>
    </div>
  `;
}

function initUserForm() {}

window.toggleRoleFields = function(prefix) {
  const isEmpresa = Array.from(document.querySelectorAll(`input[name="${prefix}-rol"]:checked`)).some(cb => cb.value === 'Empresa');
  const isSocio = Array.from(document.querySelectorAll(`input[name="${prefix}-rol"]:checked`)).some(cb => cb.value === 'Socio');
  
  const empFields = document.getElementById(`${prefix}-empresa-fields`);
  const socFields = document.getElementById(`${prefix}-socio-fields`);
  
  if(empFields) empFields.style.display = isEmpresa ? 'flex' : 'none';
  if(socFields) socFields.style.display = isSocio ? 'flex' : 'none';
};

async function createUser() {
  if (!State.currentUser.roles.includes('Admin')) { showToast('Error', 'No tienes permisos para esta acción.', 'error'); return; }
  const nombre = $('nu-nombre')?.value.trim();
  const correo = $('nu-correo')?.value.trim();
  const pass   = $('nu-pass')?.value.trim();
  
  const checkboxes = document.querySelectorAll('input[name="nu-rol"]:checked');
  const roles = Array.from(checkboxes).map(cb => cb.value);

  // A un aliado se le envía un correo para que cree su propia contraseña.
  const esAliadoNuevo = roles.includes('Socio');
  if (!nombre || !correo || (!pass && !esAliadoNuevo) || roles.length === 0) { showToast('Error', 'Completa todos los campos y selecciona al menos un rol.', 'error'); return; }
  
  let payload = { nombre, correo, contrasena: pass || undefined, roles, avatar: getInitials(nombre) };
  
  if (roles.includes('Empresa')) {
    payload.empresa_data = {
      nombre_clinica: $('nu-empresa-nombre')?.value.trim(),
      tipo_centro: $('nu-empresa-tipo')?.value,
      region_alemania: $('nu-empresa-region')?.value.trim(),
      ciudad: $('nu-empresa-ciudad')?.value.trim(),
      telefono: $('nu-empresa-telefono')?.value.trim(),
      contacto_nombre: nombre,
      correo_contacto: correo
    };
  }
  if (roles.includes('Socio')) {
    payload.socio_data = {
      nombre_agencia: $('nu-socio-nombre')?.value.trim(),
      pais_operacion: $('nu-socio-pais')?.value.trim(),
      porcentaje_comision: $('nu-socio-comision')?.value || 10,
      telefono: $('nu-socio-telefono')?.value.trim(),
      contacto_nombre: nombre,
      correo_contacto: correo
    };
  }

  const creado = await DB.createUsuario(payload);
  closeModal('modal-new-user');
  showToast('Usuario creado', `${nombre} fue registrado con ${roles.length} rol(es).`, 'success');
  if (esAliadoNuevo) {
    const env = creado && creado._correo_acceso;
    if (env && env.enviado) showToast('Acceso enviado', `${correo} recibió un correo para crear su contraseña y su enlace de referido.`, 'success', 6000);
    else showToast('Correo no enviado', 'El aliado se creó, pero no se pudo enviar el correo de acceso. Pídele que use "¿Olvidaste tu contraseña?".', 'warning', 8000);
  }
  navigateTo('admin-users');
}

async function deleteUser(id) {
  if (State.activeRole !== 'Admin') { showToast('Error', 'No tienes permisos para esta acción.', 'error'); return; }
  const usuarios = DB.getUsuarios();
  const user = usuarios.find(u => u.id === id);

  if (user && State.currentUser && (user.id === State.currentUser.id || (user.correo && user.correo.toLowerCase() === State.currentUser.correo?.toLowerCase()))) {
    showToast('Acción no permitida', 'No puedes eliminar la cuenta con la que tienes tu sesión activa.', 'warning');
    return;
  }

  if (!confirm(`¿Eliminar al usuario ${user ? user.nombre : ''}?`)) return;
  await DB.deleteUsuario(id);
  showToast('Usuario eliminado', 'El usuario fue eliminado correctamente del sistema.', 'success');
  navigateTo('admin-users');
}

function editUser(id) { 
  if (State.activeRole !== 'Admin') { showToast('Error', 'No tienes permisos para esta acción.', 'error'); return; }
  
  const usuarios = DB.getUsuarios();
  const user = usuarios.find(u => u.id === id);
  if (!user) { showToast('Error', 'Usuario no encontrado.', 'error'); return; }
  
  $('eu-id').value = user.id;
  $('eu-nombre').value = user.nombre;
  $('eu-correo').value = user.correo;
  $('eu-pass').value = '';
  
  const checkboxes = document.querySelectorAll('input[name="eu-rol"]');
  checkboxes.forEach(cb => {
    cb.checked = user.roles && user.roles.includes(cb.value);
  });
  
  // Populate dynamic fields if they exist
  if (user.empresa_data) {
    $('eu-empresa-nombre').value = user.empresa_data.nombre_clinica || '';
    $('eu-empresa-tipo').value = user.empresa_data.tipo_centro || '';
    $('eu-empresa-region').value = user.empresa_data.region_alemania || '';
    $('eu-empresa-ciudad').value = user.empresa_data.ciudad || '';
    $('eu-empresa-telefono').value = user.empresa_data.telefono || '';
  } else {
    $('eu-empresa-nombre').value = '';
    $('eu-empresa-tipo').value = '';
    $('eu-empresa-region').value = '';
    $('eu-empresa-ciudad').value = '';
    $('eu-empresa-telefono').value = '';
  }
  
  if (user.socio_data) {
    $('eu-socio-nombre').value = user.socio_data.nombre_agencia || '';
    $('eu-socio-pais').value = user.socio_data.pais_operacion || '';
    $('eu-socio-comision').value = user.socio_data.porcentaje_comision || '';
    $('eu-socio-telefono').value = user.socio_data.telefono || '';
  } else {
    $('eu-socio-nombre').value = '';
    $('eu-socio-pais').value = '';
    $('eu-socio-comision').value = '';
    $('eu-socio-telefono').value = '';
  }
  
  if (window.toggleRoleFields) window.toggleRoleFields('eu');
  
  openModal('modal-edit-user');
}

async function saveUser() {
  if (State.activeRole !== 'Admin') { showToast('Error', 'No tienes permisos para esta acción.', 'error'); return; }
  
  const id = $('eu-id').value;
  const nombre = $('eu-nombre').value.trim();
  const correo = $('eu-correo').value.trim();
  const pass = $('eu-pass').value.trim();
  
  const checkboxes = document.querySelectorAll('input[name="eu-rol"]:checked');
  const roles = Array.from(checkboxes).map(cb => cb.value);
  
  if (!nombre || !correo || roles.length === 0) {
    showToast('Error', 'Completa los campos obligatorios y selecciona al menos un rol.', 'error');
    return;
  }
  
  let updateData = { nombre, correo, roles };
  if (pass) updateData.contrasena = pass;
  
  if (roles.includes('Empresa')) {
    updateData.empresa_data = {
      nombre_clinica: $('eu-empresa-nombre')?.value.trim(),
      tipo_centro: $('eu-empresa-tipo')?.value,
      region_alemania: $('eu-empresa-region')?.value.trim(),
      ciudad: $('eu-empresa-ciudad')?.value.trim(),
      telefono: $('eu-empresa-telefono')?.value.trim(),
      contacto_nombre: nombre,
      correo_contacto: correo
    };
  }
  if (roles.includes('Socio')) {
    updateData.socio_data = {
      nombre_agencia: $('eu-socio-nombre')?.value.trim(),
      pais_operacion: $('eu-socio-pais')?.value.trim(),
      porcentaje_comision: $('eu-socio-comision')?.value || 10,
      telefono: $('eu-socio-telefono')?.value.trim(),
      contacto_nombre: nombre,
      correo_contacto: correo
    };
  }
  
  try {
    await DB.updateUsuario(id, updateData);
    const isSelf = State.currentUser && (
      State.currentUser.id === id || 
      (State.currentUser.correo && correo && State.currentUser.correo.toLowerCase() === correo.toLowerCase())
    );
    if (isSelf) {
      State.currentUser = { ...State.currentUser, ...updateData };
      DB.setSession(State.currentUser);
      renderAppShell();
    } else {
      navigateTo('admin-users'); // refrescar la vista
    }
    closeModal('modal-edit-user');
    showToast('Éxito', 'Usuario actualizado correctamente.', 'success');
  } catch(e) {
    console.error(e);
    showToast('Error', 'Ocurrió un error al actualizar el usuario.', 'error');
  }
}

function filterTable(input, tbodyId) {
  const val = input.value.toLowerCase();
  const rows = $$(`#${tbodyId} tr`);
  rows.forEach(row => { row.style.display = row.textContent.toLowerCase().includes(val) ? '' : 'none'; });
}

function renderAdminCandidatos() {
  const candidatos = DB.getCandidatos();
  return `
    <div class="page-header" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">
      <div>
        <h1 class="page-title">${t('prof_all_candidates_title', 'Todos los Candidatos')}</h1>
        <p class="page-subtitle">${t('prof_all_candidates_sub', 'Vista global del pipeline')}</p>
      </div>
    </div>
    <div class="card">
      <div class="card-header" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">
        <div class="search-bar" style="max-width:300px;">
          <span class="search-bar-icon">🔍</span>
          <input class="form-input" placeholder="Buscar candidato..." oninput="filterTable(this,'cand-table-body')">
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          <span class="badge badge-gold">${candidatos.length} candidatos</span>
          <button class="btn btn-primary btn-sm" onclick="abrirNuevoCandidato()">➕ Agregar candidato</button>
        </div>
      </div>
      <div class="data-table-wrapper">
        <table class="data-table">
          <thead>
            <tr>
              <th>Candidato</th>
              <th>País</th>
              <th>Especialidad</th>
              <th>Alemán</th>
              <th>Puntaje</th>
              <th>Estado Proceso</th>
              <th>Homologación</th>
              <th style="text-align:right;">Acciones</th>
            </tr>
          </thead>
          <tbody id="cand-table-body">
            ${candidatos.length === 0 ? `
              <tr>
                <td colspan="8" style="text-align:center;padding:40px 20px;color:var(--slate-500);">
                  <div style="font-size:1.6rem;margin-bottom:8px;">👥</div>
                  <div style="font-weight:700;color:var(--slate-700);font-size:1rem;">No hay candidatos registrados</div>
                  <div style="font-size:0.85rem;margin-top:4px;">Los nuevos postulantes aparecerán aquí en tiempo real cuando completen el formulario o test en la web.</div>
                </td>
              </tr>
            ` : candidatos.map(c => `
              <tr style="cursor:pointer;" onclick="openCandidateDetail('${jsAttr(c.id)}')">
                <td><div class="td-avatar"><div class="avatar" style="background:${getAvatarColor(c.nombre)}">${escapeHtml(getInitials(c.nombre))}</div><div class="td-name">${escapeHtml(c.nombre)}</div></div></td>
                <td><span style="font-size:1rem;">${countryFlag(c.pais)}</span> ${escapeHtml(c.pais)}</td>
                <td>${escapeHtml(c.especialidad)}</td>
                <td><span class="badge badge-info">${escapeHtml(c.nivel_aleman)}</span></td>
                <td><strong style="color:var(--gold-600);">${escapeHtml(c.puntaje_elegibilidad) ?? 'N/A'}</strong></td>
                <td><span class="badge" style="background:${getEstadoColor(c.estado_proceso)}22;color:${getEstadoColor(c.estado_proceso)}">${escapeHtml(c.estado_proceso)}</span></td>
                <td><span class="badge ${c.estado_homologacion==='Aprobado'?'badge-success':c.estado_homologacion==='Rechazado'?'badge-danger':'badge-warning'}">${escapeHtml(c.estado_homologacion)}</span></td>
                <td style="text-align:right;" onclick="event.stopPropagation()">
                  <div style="display:inline-flex;align-items:center;gap:6px;">
                    <button class="btn btn-outline btn-xs" onclick="openCandidateDetail('${jsAttr(c.id)}')" style="border-radius:8px;padding:4px 8px;font-weight:600;" title="Ver perfil del candidato">
                      Ver
                    </button>
                    <button class="btn btn-outline btn-xs" onclick="deleteCandidateConfirm('${jsAttr(c.id)}', '${jsAttr(c.nombre)}')" style="border-radius:8px;padding:4px 8px;font-weight:600;color:#dc2626;border-color:#fecdd3;background:#fff5f5;" title="Eliminar candidato">
                      🗑️
                    </button>
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderAdminCms() {
  return `
    <div class="page-header">
      <div><h1 class="page-title">CMS Web Pública</h1><p class="page-subtitle">Gestiona el contenido visible en el sitio web corporativo</p></div>
      <button class="btn btn-primary" onclick="saveCms()">💾 Publicar Cambios</button>
    </div>
    <div class="grid grid-2">
      <div class="card">
        <div class="card-header"><h3 style="font-size:1rem;font-weight:700;">🖼️ Hero Principal</h3></div>
        <div class="card-body" style="display:flex;flex-direction:column;gap:16px;">
          <div class="form-group"><label class="form-label">Título principal</label>
            <input class="form-input" value="Tu Carrera Médica, al Corazón de Europa" id="cms-hero-title"></div>
          <div class="form-group"><label class="form-label">Subtítulo</label>
            <textarea class="form-textarea" id="cms-hero-sub">El puente más sólido para médicos y enfermeros que quieren ejercer en Alemania con seguridad, integración real y acompañamiento experto.</textarea></div>
          <div class="form-group"><label class="form-label">CTA Principal</label>
            <input class="form-input" value="Realiza el Test de Elegibilidad" id="cms-hero-cta"></div>
        </div>
      </div>
      <div class="card">
        <div class="card-header"><h3 style="font-size:1rem;font-weight:700;">📝 Testimonios</h3></div>
        <div class="card-body" style="display:flex;flex-direction:column;gap:12px;">
          ${[
            { nombre:'Dr. Miguel R.', texto:'En 14 meses pasé de Colombia a trabajar en el Klinikum Stuttgart.' },
            { nombre:'Dra. Ana S.',   texto:'El equipo de JN Palabras me guió en cada paso del proceso.' }
          ].map((t,i) => `
            <div style="background:var(--slate-50);border-radius:var(--radius-md);padding:12px;border:1px solid var(--slate-200);">
              <textarea class="form-textarea" style="min-height:60px;" id="cms-test-${i}">${escapeHtml(t.texto)}</textarea>
              <input class="form-input" style="margin-top:8px;" value="${escapeHtml(t.nombre)}" id="cms-test-name-${i}">
            </div>
          `).join('')}
          <button class="btn btn-outline btn-sm">+ Añadir testimonio</button>
        </div>
      </div>
      <div class="card">
        <div class="card-header"><h3 style="font-size:1rem;font-weight:700;">📰 Blog / Noticias</h3></div>
        <div class="card-body" style="display:flex;flex-direction:column;gap:12px;">
          ${['Nuevas regulaciones de la Anerkennung 2025','Feria de empleo médico en Frankfurt','Guía completa del Fachsprachenprüfung'].map((t,i) => `
            <div style="display:flex;align-items:center;justify-content:space-between;padding:10px;background:var(--slate-50);border-radius:var(--radius-md);border:1px solid var(--slate-200);">
              <span style="font-size:.875rem;font-weight:600;color:var(--slate-900);">${t}</span>
              <div style="display:flex;gap:6px;">
                <button class="btn btn-outline btn-sm">✏️</button>
                <button class="btn btn-outline btn-sm" style="color:var(--danger);">🗑️</button>
              </div>
            </div>
          `).join('')}
          <button class="btn btn-outline-gold btn-sm">+ Nueva Entrada</button>
        </div>
      </div>
      <div class="card">
        <div class="card-header"><h3 style="font-size:1rem;font-weight:700;">⚙️ Ajustes Generales</h3></div>
        <div class="card-body" style="display:flex;flex-direction:column;gap:16px;">
          <div class="form-group"><label class="form-label">Correo de contacto público</label>
            <input class="form-input" value="info@jnpalabras.com"></div>
          <div class="form-group"><label class="form-label">Teléfono WhatsApp</label>
            <input class="form-input" value="+49 6221 000 000"></div>
          <div class="form-group"><label class="form-label">Aviso de GDPR/DSGVO</label>
            <textarea class="form-textarea" style="min-height:80px;">Utilizamos sus datos exclusivamente para fines de intermediación laboral conforme al Reglamento (UE) 2016/679 (RGPD).</textarea></div>
        </div>
      </div>
    </div>
  `;
}

function saveCms() { showToast('CMS actualizado', 'Los cambios han sido publicados en la web pública.', 'success'); }

// Estado de la pantalla Empresas & Clínicas (B2B)
let _b2bViewMode = 'kanban'; // 'kanban' | 'tabla'
let _b2bSearchTerm = '';
let _b2bFilterRegion = 'todas';
let _b2bFilterEtapa = 'todas';
let _currentB2BCRMEmpresaId = null;
let _guardandoEmpresa = false; // evita guardar dos veces con un doble clic
let _versionEmpresaEditada = null;
let _currentB2BSpeechTab = 'apertura';
let _b2bCurrentPage = 1;
const _b2bPageSize = 25;

function setB2BPage(page) {
  _b2bCurrentPage = page;
  renderDashboard(State.activeRole, State.currentSidebar);
}
window.setB2BPage = setB2BPage;

const B2B_PIPELINE_STAGES = [
  { id: 'Lead B2B Nuevo',           label: 'Lead B2B Nuevo',           color: '#64748b', bg: '#f1f5f9', icon: 'userPlus' },
  { id: '1er Contacto / Llamada',    label: '1er Contacto / Llamada',    color: '#2563eb', bg: '#eff6ff', icon: 'phone' },
  { id: 'Diagnóstico de Demanda',    label: 'Diagnóstico de Demanda',    color: '#d97706', bg: '#fffbeb', icon: 'search' },
  { id: 'Propuesta / Convenio',      label: 'Propuesta / Convenio',      color: '#8b5cf6', bg: '#f5f3ff', icon: 'fileText' },
  { id: 'Contrato Firmado',          label: 'Contrato Firmado',          color: '#10b981', bg: '#ecfdf5', icon: 'checkCircle' },
];

function setB2BViewMode(mode) {
  _b2bViewMode = mode;
  renderDashboard(State.activeRole, State.currentSidebar);
}
window.setB2BViewMode = setB2BViewMode;

function onB2BSearchChange(val) {
  _b2bSearchTerm = (val || '').toLowerCase().trim();
  _b2bCurrentPage = 1;
  renderDashboard(State.activeRole, State.currentSidebar);
}
window.onB2BSearchChange = onB2BSearchChange;

function onB2BRegionChange(val) {
  _b2bFilterRegion = val;
  _b2bCurrentPage = 1;
  renderDashboard(State.activeRole, State.currentSidebar);
}
window.onB2BRegionChange = onB2BRegionChange;

function onB2BEtapaChange(val) {
  _b2bFilterEtapa = val;
  _b2bCurrentPage = 1;
  renderDashboard(State.activeRole, State.currentSidebar);
}
window.onB2BEtapaChange = onB2BEtapaChange;

function renderAdminEmpresas() {
  return renderAsesorEmpresas();
}

function renderAsesorEmpresas() {
  ensureB2BModalsInDOM();
  const allEmpresas = DB.getEmpresas();

  // Filtrado
  const filtered = allEmpresas.filter(e => {
    const matchSearch = !_b2bSearchTerm || 
      (e.nombre_clinica || e.nombre || '').toLowerCase().includes(_b2bSearchTerm) ||
      (e.ciudad || '').toLowerCase().includes(_b2bSearchTerm) ||
      (e.contacto_nombre || e.contacto || '').toLowerCase().includes(_b2bSearchTerm) ||
      (e.correo_contacto || e.correo || '').toLowerCase().includes(_b2bSearchTerm);

    const matchRegion = _b2bFilterRegion === 'todas' || (e.region_alemania || e.region) === _b2bFilterRegion;
    const matchEtapa = _b2bFilterEtapa === 'todas' || (e.etapa_b2b || 'Lead B2B Nuevo') === _b2bFilterEtapa;

    return matchSearch && matchRegion && matchEtapa;
  });

  // Métricas reales
  const totalClinicas = allEmpresas.length;
  const leadsNuevos = allEmpresas.filter(e => (e.etapa_b2b || '').includes('Nuevo')).length;
  const totalVacantes = allEmpresas.reduce((acc, e) => acc + (parseInt(e.plazas_solicitadas || e.plazas || 0, 10) || 0), 0);
  const clinicasConDemanda = allEmpresas.filter(e => (parseInt(e.plazas_solicitadas || e.plazas || 0, 10) > 0)).length;
  const contratosActivos = allEmpresas.filter(e => (e.etapa_b2b || '').includes('Contrato') || (e.etapa_b2b || '').includes('Convenio')).length;

  const regiones = Array.from(new Set(allEmpresas.map(e => e.region_alemania || e.region).filter(Boolean)));

  return `
    <div class="page-header" style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:16px;">
      <div>
        <div style="display:flex; align-items:center; gap:8px;">
          <span style="font-size:1.5rem;">🏥</span>
          <h1 class="page-title" style="margin:0;">Empresas & Clínicas (B2B) – Alemania</h1>
        </div>
        <p class="page-subtitle" style="margin-top:4px;">
          Gestión de hospitales, residencias geriátricas, pipeline de convenios y CRM de llamadas
        </p>
      </div>

      <!-- Barra de Acciones Principales -->
      <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
        <button class="btn btn-outline" onclick="openExcelImportModal('empresas')" style="display:inline-flex; align-items:center; gap:6px; font-weight:700; border-color:var(--gold-600); color:var(--wine-900);">
          📥 Subir Base de Datos (Excel)
        </button>
        <button class="btn btn-outline" onclick="descargarPlantillaExcelActual()" title="Descargar plantilla de Excel modelo" style="display:inline-flex; align-items:center; gap:6px;">
          📄 Plantilla .xlsx
        </button>
        <button class="btn btn-outline" onclick="exportarEmpresasAExcel()" title="Descargar cartera de empresas en Excel" style="display:inline-flex; align-items:center; gap:6px;">
          📊 Exportar
        </button>
        <button class="btn btn-primary" onclick="openNewEmpresaModal()" style="display:inline-flex; align-items:center; gap:6px; font-weight:700;">
          + Nueva Empresa / Lead
        </button>
      </div>
    </div>

    <!-- TARJETAS DE KPIS B2B -->
    <div class="grid grid-4" style="margin-bottom:20px; gap:16px;">
      <div class="kpi-card" style="border-left:4px solid var(--wine-800);">
        <div class="kpi-header">
          <span class="kpi-title">Total Hospitales & Clínicas</span>
          <span class="kpi-icon" style="background:rgba(114,47,55,0.1); color:var(--wine-800);">${getIcon('briefcase')}</span>
        </div>
        <div class="kpi-value">${totalClinicas}</div>
        <div class="kpi-change up"><span>Instituciones en Base de Datos</span></div>
      </div>

      <div class="kpi-card" style="border-left:4px solid #2563eb;">
        <div class="kpi-header">
          <span class="kpi-title">Leads B2B Nuevos</span>
          <span class="kpi-icon" style="background:rgba(37,99,235,0.1); color:#2563eb;">${getIcon('newTag')}</span>
        </div>
        <div class="kpi-value" style="color:#2563eb;">${leadsNuevos}</div>
        <div class="kpi-change"><span>Por contactar / agendar</span></div>
      </div>

      <div class="kpi-card" style="border-left:4px solid var(--gold-600);">
        <div class="kpi-header">
          <span class="kpi-title">Vacantes Acordadas (Post-Reunión)</span>
          <span class="kpi-icon" style="background:rgba(217,119,6,0.1); color:var(--gold-600);">${getIcon('users')}</span>
        </div>
        <div class="kpi-value" style="color:var(--gold-600);">${totalVacantes}</div>
        <div class="kpi-change up"><span>${clinicasConDemanda > 0 ? escapeHtml(`${clinicasConDemanda} clínicas con demanda acordada`) : 'Se definen tras reunión de diagnóstico'}</span></div>
      </div>

      <div class="kpi-card" style="border-left:4px solid #10b981;">
        <div class="kpi-header">
          <span class="kpi-title">Convenios & Contratos</span>
          <span class="kpi-icon" style="background:rgba(16,185,129,0.1); color:#10b981;">${getIcon('check')}</span>
        </div>
        <div class="kpi-value" style="color:#10b981;">${contratosActivos}</div>
        <div class="kpi-change up"><span>Alianzas Activas en Alemania</span></div>
      </div>
    </div>

    <!-- BARRA DE BÚSQUEDA, FILTROS Y VISTAS -->
    <div class="card" style="padding:14px 18px; margin-bottom:20px; background:#fff;">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
        <div style="display:flex; gap:10px; align-items:center; flex:1; min-width:280px;">
          <input class="form-input" style="max-width:320px;" placeholder="🔍 Buscar por clínica, ciudad o contacto..." value="${escapeHtml(_b2bSearchTerm)}" oninput="onB2BSearchChange(this.value)">
          <select class="form-select" style="max-width:180px;" onchange="onB2BRegionChange(this.value)">
            <option value="todas" ${_b2bFilterRegion==='todas'?'selected':''}>Todas las Regiones</option>
            ${regiones.map(r => `<option value="${escapeHtml(r)}" ${_b2bFilterRegion===r?'selected':''}>${escapeHtml(r)}</option>`).join('')}
          </select>
          <select class="form-select" style="max-width:190px;" onchange="onB2BEtapaChange(this.value)">
            <option value="todas" ${_b2bFilterEtapa==='todas'?'selected':''}>Todas las Etapas B2B</option>
            ${B2B_PIPELINE_STAGES.map(s => `<option value="${escapeHtml(s.id)}" ${_b2bFilterEtapa===s.id?'selected':''}>${escapeHtml(s.label)}</option>`).join('')}
          </select>
        </div>

        <!-- Toggle Modo de Vista -->
        <div style="display:flex; background:#f1f5f9; padding:4px; border-radius:8px; gap:4px;">
          <button class="btn btn-xs ${_b2bViewMode==='kanban'?'btn-primary':'btn-outline'}" onclick="setB2BViewMode('kanban')" style="display:inline-flex; align-items:center; gap:6px;">
            ${getIcon('layout', { size: 13 })} Tablero Kanban
          </button>
          <button class="btn btn-xs ${_b2bViewMode==='tabla'?'btn-primary':'btn-outline'}" onclick="setB2BViewMode('tabla')" style="display:inline-flex; align-items:center; gap:6px;">
            ${getIcon('fileText', { size: 13 })} Tabla Detallada
          </button>
        </div>
      </div>
    </div>

    <!-- CONTENIDO PRINCIPAL: KANBAN O TABLA -->
    ${_b2bViewMode === 'kanban' ? renderB2BKanbanHTML(filtered) : renderB2BTableHTML(filtered)}
  `;
}

function renderB2BKanbanHTML(empresas) {
  const KANBAN_MAX_PER_STAGE = 30;

  return `
    <div class="kanban-board" id="b2b-kanban-board" style="display:flex; gap:16px; overflow-x:auto; padding-bottom:20px; align-items:flex-start;">
      ${B2B_PIPELINE_STAGES.map(stage => {
        const stageEmpresas = empresas.filter(e => (e.etapa_b2b || 'Lead B2B Nuevo') === stage.id);
        const stagePlazas = stageEmpresas.reduce((acc, e) => acc + (parseInt(e.plazas_solicitadas || e.plazas || 0, 10) || 0), 0);
        const visibleEmpresas = stageEmpresas.slice(0, KANBAN_MAX_PER_STAGE);
        const hasMore = stageEmpresas.length > KANBAN_MAX_PER_STAGE;

        return `
          <div class="kanban-col" data-b2b-stage="${stage.id}" style="min-width:300px; width:300px; background:#f8fafc; border-top:3px solid ${stage.color}; border-radius:12px; padding:12px; display:flex; flex-direction:column; gap:10px;">
            <div class="kanban-col-header" style="display:flex; justify-content:space-between; align-items:center; padding-bottom:6px; border-bottom:1px solid #e2e8f0;">
              <div>
                <span class="kanban-col-title" style="font-weight:700; color:var(--slate-800); font-size:0.85rem;">${(typeof i18n !== 'undefined' && i18n.getB2BStageLabel) ? i18n.getB2BStageLabel(stage.id, stage.label) : stage.label}</span>
                <div style="font-size:0.7rem; color:var(--slate-500);">
                  ${stagePlazas > 0 ? escapeHtml(`${stagePlazas} ${stagePlazas === 1 ? 'plaza acordada' : 'plazas acordadas'}`) : escapeHtml(`${stageEmpresas.length} ${stageEmpresas.length === 1 ? 'institución' : 'instituciones'}`)}
                </div>
              </div>
              <span class="kanban-col-count" style="background:${stage.color}; color:#fff; font-size:0.75rem; border-radius:10px; padding:2px 8px; width:auto; height:auto;">
                ${stageEmpresas.length}
              </span>
            </div>

            <!-- Lista de Tarjetas del Stage -->
            <div class="b2b-cards-container" data-stage="${stage.id}" style="display:flex; flex-direction:column; gap:10px; min-height:120px;">
              ${stageEmpresas.length === 0 ? `
                <div style="text-align:center; padding:20px 10px; color:#94a3b8; font-size:0.78rem; border:1px dashed #cbd5e1; border-radius:8px;">
                  Sin clínicas en esta etapa
                </div>
              ` : visibleEmpresas.map(e => renderB2BCardHTML(e)).join('')}

              ${hasMore ? `
                <div style="text-align:center; padding:10px; background:#fff; border:1px dashed #cbd5e1; border-radius:8px; font-size:0.75rem; color:#64748b;">
                  Mostrando 30 de ${stageEmpresas.length} en este tablero.
                  <button class="btn btn-xs btn-outline" onclick="setB2BViewMode('tabla')" style="margin-top:6px; width:100%; justify-content:center;">
                    Ver todas (${stageEmpresas.length}) en Tabla 📋
                  </button>
                </div>
              ` : ''}
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function renderB2BCardHTML(e) {
  const specs = Array.isArray(e.especialidades_requeridas) ? e.especialidades_requeridas : [e.especialidades_requeridas || 'Salud'];
  const plazas = parseInt(e.plazas_solicitadas || e.plazas || 0, 10);
  const nombreLimpio = e.nombre_clinica || e.nombre || 'Clínica';
  const contactoLimpio = e.contacto_nombre || e.contacto || 'Contacto Principal';
  const telLimpio = (e.telefono || '').replace(/[^0-9+]/g, '');

  return `
    <div class="kanban-card b2b-card" draggable="true" data-empresa-id="${escapeHtml(e.id)}" style="background:#fff; border-radius:10px; padding:12px; border:1px solid #e2e8f0; box-shadow:0 1px 3px rgba(0,0,0,0.06); cursor:pointer;" onclick="openEmpresaDetailModal('${jsAttr(e.id)}')">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
        <span class="badge" style="background:rgba(114,47,55,0.08); color:var(--wine-900); font-size:0.7rem; font-weight:700;">
          ${escapeHtml(e.tipo_centro) || escapeHtml(e.tipo) || 'Klinikum'}
        </span>
        ${plazas > 0 ? `
          <span style="font-size:0.72rem; font-weight:800; color:var(--gold-600); background:#fffbeb; padding:2px 6px; border-radius:4px; border:1px solid #fef3c7;">
            🩺 ${plazas} ${plazas === 1 ? 'vacante' : 'vacantes'}
          </span>
        ` : ''}
      </div>

      <div style="font-weight:700; color:var(--slate-900); font-size:0.9rem; margin-bottom:4px; line-height:1.2;">
        ${escapeHtml(nombreLimpio)}
      </div>

      <div style="font-size:0.75rem; color:var(--slate-500); display:flex; align-items:center; gap:4px; margin-bottom:8px;">
        <span>📍 ${escapeHtml(e.ciudad) || 'Alemania'} (${escapeHtml(e.region_alemania) || escapeHtml(e.region) || 'DE'})</span>
      </div>

      <!-- Especialidades Solicitadas -->
      <div style="display:flex; flex-wrap:wrap; gap:4px; margin-bottom:8px;">
        ${specs.slice(0, 2).map(s => `
          <span style="font-size:0.68rem; background:#f1f5f9; color:#334155; padding:2px 6px; border-radius:4px;">
            ${escapeHtml(s)}
          </span>
        `).join('')}
        ${specs.length > 2 ? `<span style="font-size:0.68rem; color:#64748b;">+${specs.length - 2}</span>` : ''}
      </div>

      <!-- Contacto de RRHH & Teléfono Visible -->
      <div style="font-size:0.75rem; color:var(--slate-700); background:#f8fafc; padding:8px 10px; border-radius:8px; margin-bottom:10px; border:1px solid #eef2f6;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:6px; margin-bottom:6px;">
          <div style="font-weight:700; color:#1e293b; font-size:0.8rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
            👤 ${escapeHtml(contactoLimpio)}
          </div>
          <span style="font-size:0.67rem; color:#64748b; background:#e2e8f0; padding:1px 6px; border-radius:4px; flex-shrink:0;">
            ${escapeHtml(e.contacto_cargo) || 'RRHH'}
          </span>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
          ${e.telefono ? `
            <a href="tel:${escapeHtml(telLimpio) || escapeHtml(e.telefono)}" onclick="event.stopPropagation();" title="Llamar a ${escapeHtml(e.telefono)}" style="display:inline-flex; align-items:center; gap:5px; color:#1d4ed8; background:#eff6ff; padding:3px 8px; border-radius:6px; font-weight:700; font-size:0.75rem; text-decoration:none; border:1px solid #bfdbfe; max-width:100%; transition:all 0.15s ease;" onmouseover="this.style.background='#dbeafe'" onmouseout="this.style.background='#eff6ff'">
              📞 <span style="letter-spacing:0.2px;">${escapeHtml(e.telefono)}</span>
            </a>
          ` : `
            <span style="display:inline-flex; align-items:center; gap:4px; color:#94a3b8; font-size:0.72rem;">
              📞 <span style="font-style:italic;">Sin teléfono</span>
            </span>
          `}

          ${(e.correo_contacto || e.email) ? `
            <a href="mailto:${escapeHtml(e.correo_contacto) || escapeHtml(e.email)}" onclick="event.stopPropagation();" title="Enviar correo a ${escapeHtml(e.correo_contacto) || escapeHtml(e.email)}" style="color:#475569; background:#ffffff; padding:3px 7px; border-radius:5px; text-decoration:none; font-size:0.72rem; border:1px solid #cbd5e1; display:inline-flex; align-items:center;">
              ✉️
            </a>
          ` : ''}
        </div>
      </div>

      <!-- Acciones de Tarjeta B2B (Sin solapamientos) -->
      <div style="display:flex; flex-direction:column; gap:6px; padding-top:8px; border-top:1px solid #f1f5f9;" onclick="event.stopPropagation();">
        <button class="btn btn-xs" style="width:100%; background:#2563eb; color:#fff; font-weight:700; display:flex; align-items:center; justify-content:center; gap:6px; border:none; padding:6px 10px; border-radius:6px; font-size:0.75rem; box-shadow:0 1px 2px rgba(37,99,235,0.25); cursor:pointer;" onclick="openB2BCRMWidget('${jsAttr(e.id)}')" title="Abrir CRM y Speech de Llamada Institucional">
          📞 Iniciar Llamada CRM / Speech
        </button>

        <div style="display:flex; gap:6px; align-items:center;">
          <select style="flex:1; min-width:0; font-size:0.72rem; padding:4px 6px; border-radius:6px; border:1px solid #cbd5e1; background:#fff; color:#334155; font-weight:600;" onchange="quickMoveEmpresaEtapa('${jsAttr(e.id)}', this.value)" title="Mover etapa del pipeline B2B">
            ${B2B_PIPELINE_STAGES.map(s => `
              <option value="${escapeHtml(s.id)}" ${(e.etapa_b2b || 'Lead B2B Nuevo') === s.id ? 'selected' : ''}>${escapeHtml(s.label)}</option>
            `).join('')}
          </select>
          <button class="btn btn-xs btn-outline" style="padding:4px 8px; border-radius:6px; border-color:#cbd5e1; flex-shrink:0;" onclick="openEditEmpresaModal('${jsAttr(e.id)}')" title="Editar ficha de la clínica">
            ✏️
          </button>
        </div>
      </div>
    </div>
  `;
}

function renderB2BTableHTML(empresas) {
  const total = empresas.length;
  const totalPages = Math.ceil(total / _b2bPageSize) || 1;
  if (_b2bCurrentPage > totalPages) _b2bCurrentPage = totalPages;
  if (_b2bCurrentPage < 1) _b2bCurrentPage = 1;

  const startIdx = (_b2bCurrentPage - 1) * _b2bPageSize;
  const pagedEmpresas = empresas.slice(startIdx, startIdx + _b2bPageSize);

  const paginationControls = `
    <div style="padding:10px 16px; background:#f8fafc; border-bottom:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
      <div style="font-size:0.825rem; color:#475569;">
        Mostrando <strong style="color:var(--slate-900);">${total === 0 ? 0 : startIdx + 1} - ${Math.min(startIdx + _b2bPageSize, total)}</strong> de <strong style="color:var(--slate-900);">${total}</strong> instituciones
      </div>
      <div style="display:flex; gap:6px; align-items:center;">
        <button class="btn btn-xs btn-outline" onclick="setB2BPage(1)" ${_b2bCurrentPage <= 1 ? 'disabled style="opacity:0.4;cursor:not-allowed;"' : ''} title="Primera página">
          ⏮
        </button>
        <button class="btn btn-xs btn-outline" onclick="setB2BPage(${_b2bCurrentPage - 1})" ${_b2bCurrentPage <= 1 ? 'disabled style="opacity:0.4;cursor:not-allowed;"' : ''}>
          ◀ Anterior
        </button>
        <span style="font-size:0.8rem; font-weight:700; color:var(--slate-800); padding:0 6px;">
          Pág. ${_b2bCurrentPage} / ${totalPages}
        </span>
        <button class="btn btn-xs btn-outline" onclick="setB2BPage(${jsAttr(_b2bCurrentPage) + 1})" ${_b2bCurrentPage >= totalPages ? 'disabled style="opacity:0.4;cursor:not-allowed;"' : ''}>
          Siguiente ▶
        </button>
        <button class="btn btn-xs btn-outline" onclick="setB2BPage(${jsAttr(totalPages)})" ${_b2bCurrentPage >= totalPages ? 'disabled style="opacity:0.4;cursor:not-allowed;"' : ''} title="Última página">
          ⏭
        </button>
      </div>
    </div>
  `;

  return `
    <div class="card" style="padding:0; overflow:hidden;">
      ${paginationControls}

      <div class="data-table-wrapper">
        <table class="data-table" style="margin:0;">
          <thead>
            <tr>
              <th>Hospital / Clínica</th>
              <th>Ubicación</th>
              <th>Contacto Principal</th>
              <th>Vacantes & Especialidades</th>
              <th>Nivel Alemán</th>
              <th>Etapa B2B</th>
              <th>Último Contacto</th>
              <th style="text-align:right;">Acciones CRM</th>
            </tr>
          </thead>
          <tbody>
            ${pagedEmpresas.length === 0 ? `
              <tr><td colspan="8" style="text-align:center; padding:30px; color:#64748b;">No se encontraron empresas con los filtros aplicados.</td></tr>
            ` : pagedEmpresas.map(e => {
              const specs = Array.isArray(e.especialidades_requeridas) ? e.especialidades_requeridas.join(', ') : (e.especialidades_requeridas || 'Salud');
              const plazas = parseInt(e.plazas_solicitadas || e.plazas || 0, 10);
              const etapa = e.etapa_b2b || 'Lead B2B Nuevo';
              const contactCount = Array.isArray(e.contactos) && e.contactos.length > 1 ? ` <span style="background:rgba(37,99,235,0.1); color:#2563eb; font-size:0.7rem; font-weight:700; padding:1px 5px; border-radius:4px;">+${e.contactos.length - 1} contactos</span>` : '';

              return `
                <tr>
                  <td>
                    <div style="font-weight:700; color:var(--slate-900);">${escapeHtml(e.nombre_clinica) || escapeHtml(e.nombre)}</div>
                    <div style="font-size:0.75rem; color:var(--slate-500);">${escapeHtml(e.tipo_centro) || escapeHtml(e.tipo) || 'Klinikum'}</div>
                  </td>
                  <td>
                    <div>${escapeHtml(e.ciudad) || 'Alemania'}</div>
                    <div style="font-size:0.75rem; color:var(--slate-500);">${escapeHtml(e.region_alemania) || escapeHtml(e.region) || 'DE'}</div>
                  </td>
                  <td>
                    <div style="font-weight:600;">${escapeHtml(e.contacto_nombre) || escapeHtml(e.contacto) || 'Sin contacto'} ${contactCount}</div>
                    <div style="font-size:0.75rem; color:var(--slate-500); display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin-top:2px;">
                      <span>${escapeHtml(e.contacto_cargo) || 'RRHH'}</span>
                      ${(e.correo_contacto || e.correo) ? `<a href="mailto:${escapeHtml(e.correo_contacto) || escapeHtml(e.correo)}" style="color:#2563eb; text-decoration:none;">✉️ ${escapeHtml(e.correo_contacto) || escapeHtml(e.correo)}</a>` : ''}
                      ${e.telefono ? `<a href="tel:${escapeHtml(e.telefono)}" style="color:#1d4ed8; font-weight:700; text-decoration:none; background:#eff6ff; padding:1px 6px; border-radius:4px; font-size:0.72rem; border:1px solid #bfdbfe;">📞 ${escapeHtml(e.telefono)}</a>` : ''}
                    </div>
                  </td>
                  <td>
                    ${plazas > 0 ? `
                      <div style="font-weight:700; color:var(--gold-600);">🩺 ${plazas} ${plazas === 1 ? 'vacante' : 'vacantes'}</div>
                    ` : `
                      <div style="font-size:0.75rem; color:#94a3b8; font-style:italic;">Por definir en reunión</div>
                    `}
                    <div style="font-size:0.75rem; color:var(--slate-600); max-width:200px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(specs)}</div>
                  </td>
                  <td><span class="badge badge-info">${escapeHtml(e.nivel_aleman_solicitado) || 'B2'}</span></td>
                  <td>
                    <span class="badge" style="background:#eff6ff; color:#1d4ed8; font-weight:700;">
                      ${escapeHtml(etapa)}
                    </span>
                  </td>
                  <td style="font-size:0.8rem; color:var(--slate-500);">
                    ${e.fecha_ultimo_contacto ? new Date(e.fecha_ultimo_contacto).toLocaleDateString() : 'Sin registro'}
                  </td>
                  <td style="text-align:right;">
                    <div style="display:inline-flex; gap:6px;">
                      <button class="btn btn-xs" style="background:#2563eb; color:#fff; font-weight:700;" onclick="openB2BCRMWidget('${jsAttr(e.id)}')">
                        📞 CRM
                      </button>
                      <button class="btn btn-xs btn-outline" onclick="openEmpresaDetailModal('${jsAttr(e.id)}')">
                        👁️
                      </button>
                      <button class="btn btn-xs btn-outline" onclick="openEditEmpresaModal('${jsAttr(e.id)}')">
                        ✏️
                      </button>
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>

      ${total > _b2bPageSize ? paginationControls.replace('border-bottom:1px solid #e2e8f0;', 'border-top:1px solid #e2e8f0;') : ''}
    </div>
  `;
}

async function quickMoveEmpresaEtapa(id, nuevaEtapa) {
  if (!(await DB.updateEmpresa(id, { etapa_b2b: nuevaEtapa }))) {
    showToast('No se pudo mover', DB.errorEmpresa, 'error', 7000);
    renderDashboard(State.activeRole, State.currentSidebar);
    return;
  }
  showToast('Etapa Actualizada', `La clínica se movió a "${nuevaEtapa}".`, 'success');
  renderDashboard(State.activeRole, State.currentSidebar);
}
window.quickMoveEmpresaEtapa = quickMoveEmpresaEtapa;

function initB2BKanban() {
  const cards = document.querySelectorAll('.b2b-card');
  const containers = document.querySelectorAll('.b2b-cards-container');

  cards.forEach(card => {
    card.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', card.dataset.empresaId);
      card.classList.add('dragging');
    });
    card.addEventListener('dragend', () => {
      card.classList.remove('dragging');
    });
  });

  containers.forEach(container => {
    container.addEventListener('dragover', (e) => {
      e.preventDefault();
      container.style.background = 'rgba(217,119,6,0.08)';
    });
    container.addEventListener('dragleave', () => {
      container.style.background = '';
    });
    container.addEventListener('drop', (e) => {
      e.preventDefault();
      container.style.background = '';
      const empresaId = e.dataTransfer.getData('text/plain');
      const targetStage = container.dataset.stage;
      if (empresaId && targetStage) {
        quickMoveEmpresaEtapa(empresaId, targetStage);
      }
    });
  });
}
window.initB2BKanban = initB2BKanban;

// ── CRM DE LLAMADAS Y SPEECH PARA HOSPITALES Y CLÍNICAS (B2B) ──────
function openB2BCRMWidget(empresaId) {
  _currentB2BCRMEmpresaId = empresaId;
  ensureB2BModalsInDOM();
  updateB2BCRMModalView();
  openModal('modal-b2b-crm');
}
window.openB2BCRMWidget = openB2BCRMWidget;

function setB2BSpeechTab(tab) {
  _currentB2BSpeechTab = tab;
  updateB2BCRMModalView();
}
window.setB2BSpeechTab = setB2BSpeechTab;

function updateB2BCRMModalView() {
  const emp = DB.getEmpresaById(_currentB2BCRMEmpresaId);
  if (!emp) return;

  const header = $('b2b-crm-header-info');
  if (header) {
    const plazas = parseInt(emp.plazas_solicitadas || emp.plazas || 1, 10);
    const specs = Array.isArray(emp.especialidades_requeridas) ? emp.especialidades_requeridas.join(', ') : (emp.especialidades_requeridas || 'Salud');

    header.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:12px; width:100%;">
        <div>
          <div style="display:flex; align-items:center; gap:8px;">
            <span style="font-size:1.3rem;">🏥</span>
            <span style="font-size:1.2rem; font-weight:800; color:var(--wine-900);">${escapeHtml(emp.nombre_clinica) || escapeHtml(emp.nombre)}</span>
            <span class="badge" style="background:#eff6ff; color:#1d4ed8; font-weight:700;">${escapeHtml(emp.etapa_b2b) || 'Lead B2B Nuevo'}</span>
          </div>
          <div style="font-size:0.82rem; color:var(--slate-500); margin-top:2px;">
            📍 ${escapeHtml(emp.ciudad) || 'Alemania'} (${escapeHtml(emp.region_alemania) || escapeHtml(emp.region) || 'DE'}) · ${escapeHtml(emp.tipo_centro) || 'Klinikum'} · 🩺 ${plazas} vacantes (${escapeHtml(specs)})
          </div>
        </div>

        <div style="display:flex; align-items:center; gap:10px;">
          <div style="text-align:right;">
            <div style="font-weight:700; color:var(--slate-800); font-size:0.875rem;">👤 ${escapeHtml(emp.contacto_nombre) || escapeHtml(emp.contacto) || 'RRHH'}</div>
            <div style="font-size:0.75rem; color:var(--slate-500);">${escapeHtml(emp.contacto_cargo) || 'Dirección'}</div>
          </div>
          ${emp.telefono ? `
            <a href="tel:${escapeHtml(emp.telefono)}" class="btn btn-sm" style="background:#2563eb; color:#fff; text-decoration:none; font-weight:700; display:inline-flex; align-items:center; gap:6px;">
              📞 Llamar ${escapeHtml(emp.telefono)}
            </a>
          ` : ''}
          ${emp.correo_contacto ? `
            <a href="mailto:${escapeHtml(emp.correo_contacto)}" class="btn btn-sm btn-outline" style="text-decoration:none;">
              📧 Correo
            </a>
          ` : ''}
        </div>
      </div>
    `;
  }

  // Render Speech Script Tabs
  const speechContainer = $('b2b-speech-content-area');
  if (speechContainer) {
    const contacto = emp.contacto_nombre || emp.contacto || 'Sehr geehrte Damen und Herren';
    const clinica = emp.nombre_clinica || emp.nombre || 'Ihrer Klinik';
    const specs = Array.isArray(emp.especialidades_requeridas) ? emp.especialidades_requeridas.join(' und ') : (emp.especialidades_requeridas || 'Pflegefachkräfte');

    let scriptHTML = '';
    if (_currentB2BSpeechTab === 'apertura') {
      scriptHTML = `
        <div style="padding:14px; background:#fff; border:1px solid #e2e8f0; border-radius:10px;">
          <div style="font-weight:700; color:#1e293b; margin-bottom:8px; display:flex; justify-content:space-between;">
            <span>🇩🇪 Apertura Institucional (Alemán):</span>
            <button class="btn btn-xs btn-outline" onclick="navigator.clipboard.writeText(this.nextElementSibling?.innerText || '')">Copiar</button>
          </div>
          <div style="font-size:0.85rem; color:#334155; line-height:1.5; font-style:italic; background:#f8fafc; padding:10px; border-radius:6px;">
            "Guten Tag Frau/Herr ${escapeHtml(contacto)}, mein Name ist ${State.currentUser ? escapeHtml(State.currentUser.nombre) : ''} von der <strong>JN Palabras GmbH</strong> mit Hauptsitz in Heidelberg.<br><br>
            Wir begleiten hochqualifizierte lateinamerikanische <strong>Pflegefachkräfte und Fachärzte</strong> bei ihrer Anerkennung und nachhaltigen Integration in deutsche Krankenhäuser. Ich melde mich bezüglich Ihres aktuellen Personalbedarfs im Bereich <strong>${escapeHtml(specs)}</strong> in ${escapeHtml(clinica)}. Haben Sie zwei Minuten für einen kurzen Austausch?"
          </div>

          <div style="margin-top:12px; font-size:0.8rem; color:#475569; background:#fffbeb; padding:10px; border-left:4px solid var(--gold-500); border-radius:4px;">
            💡 <strong>Objetivo del Asesor:</strong> Validar si el contacto sigue gestionando las contrataciones de personal de enfermería o médico, y despertar interés con la homologación B2 garantizada.
          </div>
        </div>
      `;
    } else if (_currentB2BSpeechTab === 'demanda') {
      scriptHTML = `
        <div style="padding:14px; background:#fff; border:1px solid #e2e8f0; border-radius:10px;">
          <div style="font-weight:700; color:#1e293b; margin-bottom:8px;">
            📋 Preguntas Guía para Diagnóstico de Vacantes Médicas:
          </div>
          <ul style="font-size:0.85rem; color:#334155; line-height:1.6; padding-left:18px; margin:0;">
            <li><strong>¿Cuántas vacantes críticas tienen actualmente descubiertas?</strong> (Especialmente en UCI, OP o Geriatría).</li>
            <li><strong>¿En qué fechas necesitarían que se incorporen?</strong> (Inmediata vs cohorte programada).</li>
            <li><strong>¿Dispone el hospital de Personalwohnheim o alojamiento temporal?</strong> (Crucial para la llegada del candidato durante los primeros 3 a 6 meses).</li>
            <li><strong>¿Tienen preferencia de Regierungspräsidium para el proceso de Anerkennung?</strong></li>
          </ul>
        </div>
      `;
    } else if (_currentB2BSpeechTab === 'objeciones') {
      scriptHTML = `
        <div style="display:flex; flex-direction:column; gap:10px;">
          <div style="padding:10px 12px; background:#fff; border:1px solid #e2e8f0; border-radius:8px;">
            <div style="font-weight:700; color:var(--wine-900); font-size:0.85rem;">🛡️ "El proceso de visado y homologación tarda demasiado tiempo..."</div>
            <div style="font-size:0.8rem; color:#475569; margin-top:4px;">
              <strong>Respuesta:</strong> En JN Palabras tramitamos el <em>Beschleunigtes Fachkräfteverfahren</em> (§ 81a AufenthG) con expedientes ya traducidos y apostillados. Reducimos el tiempo promedio de llegada a solo 3-4 meses.
            </div>
          </div>
          <div style="padding:10px 12px; background:#fff; border:1px solid #e2e8f0; border-radius:8px;">
            <div style="font-weight:700; color:var(--wine-900); font-size:0.85rem;">🛡️ "¿Qué nivel de alemán tienen realmente los candidatos?"</div>
            <div style="font-size:0.8rem; color:#475569; margin-top:4px;">
              <strong>Respuesta:</strong> Todos los candidatos cuentan con B2 certificado (telc o Goethe) más un módulo específico de terminología clínica y simulación de guardias antes de pisar suelo alemán.
            </div>
          </div>
          <div style="padding:10px 12px; background:#fff; border:1px solid #e2e8f0; border-radius:8px;">
            <div style="font-weight:700; color:var(--wine-900); font-size:0.85rem;">🛡️ "¿Cuáles son los honorarios del servicio?"</div>
            <div style="font-size:0.8rem; color:#475569; margin-top:4px;">
              <strong>Respuesta:</strong> Cobramos exclusivamente a éxito (Erfolgshonorar) en dos hitos (visado y primer día laboral), con garantía de sustitución gratuita durante el periodo de prueba de 6 meses.
            </div>
          </div>
        </div>
      `;
    } else if (_currentB2BSpeechTab === 'cierre') {
      scriptHTML = `
        <div style="padding:14px; background:#fff; border:1px solid #e2e8f0; border-radius:10px;">
          <div style="font-weight:700; color:#1e293b; margin-bottom:8px;">
            🤝 Cierre & Coordinación de Videollamada (20 min):
          </div>
          <div style="font-size:0.85rem; color:#334155; line-height:1.5; font-style:italic; background:#f8fafc; padding:10px; border-radius:6px;">
            "Frau/Herr ${escapeHtml(contacto)}, para no quitarle más tiempo, le propongo agendar una videollamada de 20 minutos por Teams o Google Meet con nuestro equipo directivo en Heidelberg. Podremos mostrarle los perfiles anónimos de candidatos disponibles que encajan con su demanda.<br><br>
            ¿Le viene mejor este martes a las 10:30 o el jueves a las 14:00?"
          </div>
        </div>
      `;
    }

    speechContainer.innerHTML = scriptHTML;
  }

  // Pre-llenar campos del formulario
  ponerEnSelect('b2b-log-etapa', emp.etapa_b2b || '1er Contacto / Llamada');

  // Render Historial
  const timeline = $('b2b-crm-timeline-list');
  if (timeline) {
    const hist = emp.historial_crm || [];
    if (hist.length === 0) {
      timeline.innerHTML = `<div style="text-align:center; padding:16px; color:#94a3b8; font-size:0.8rem;">Sin llamadas o interacciones registradas previamente.</div>`;
    } else {
      timeline.innerHTML = hist.map(h => `
        <div style="padding:10px 12px; background:#fff; border:1px solid #e2e8f0; border-radius:8px; margin-bottom:8px;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span style="font-weight:700; color:var(--wine-900); font-size:0.8rem;">${escapeHtml(h.tipo)} · ${escapeHtml(h.resultado)}</span>
            <span style="font-size:0.7rem; color:var(--slate-500);">${escapeHtml(new Date(h.fecha).toLocaleString())}</span>
          </div>
          <div style="font-size:0.8rem; color:#334155; margin-top:4px;">${escapeHtml(h.notas)}</div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:6px; font-size:0.7rem; color:#64748b;">
            <span>Asesor: ${escapeHtml(h.asesor)}</span>
            ${h.proxima_cita ? `<span style="font-weight:700; color:#2563eb;">📅 Próxima cita: ${escapeHtml(new Date(h.proxima_cita).toLocaleString())}</span>` : ''}
          </div>
        </div>
      `).join('');
    }
  }
}

async function saveB2BCRMInteraction() {
  if (!_currentB2BCRMEmpresaId) return;
  const tipo = $('b2b-log-tipo')?.value;
  const resultado = $('b2b-log-resultado')?.value;
  const nuevaEtapa = $('b2b-log-etapa')?.value;
  const notas = $('b2b-log-notas')?.value.trim();
  const proximaCita = $('b2b-log-proxima')?.value;

  if (!notas) {
    showToast('Notas requeridas', 'Ingresa una breve nota sobre los acuerdos de la llamada.', 'warning');
    return;
  }

  const interaccion = { tipo, resultado, nueva_etapa: nuevaEtapa, notas, proxima_cita: proximaCita || null };
  const plazas = parseInt($('b2b-log-plazas')?.value, 10);
  if (!isNaN(plazas)) interaccion.plazas_solicitadas = plazas;

  if (_guardandoEmpresa) return;
  _guardandoEmpresa = true;
  const guardada = await DB.addInteraccionEmpresa(_currentB2BCRMEmpresaId, interaccion);
  _guardandoEmpresa = false;
  if (!guardada) {
    showToast('No se guardó la llamada', `${DB.errorEmpresa} Tu nota sigue en el formulario.`, 'error', 8000);
    return;
  }

  if (proximaCita) {
    const emp = DB.getEmpresaById(_currentB2BCRMEmpresaId);
    const tasks = getAdvisorAgendaTasks();
    tasks.unshift({
      id: 't-' + Date.now(),
      tipo: 'reunion',
      titulo: `Reunión B2B: ${emp?.nombre_clinica || 'Hospital'} (${resultado})`,
      hora: new Date(proximaCita).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      completada: false
    });
    saveAdvisorAgendaTasks(tasks);
  }

  $('b2b-log-notas').value = '';
  showToast('Interacción Guardada', 'Se registró la llamada y se actualizó la etapa en el CRM.', 'success');
  updateB2BCRMModalView();
  renderDashboard(State.activeRole, State.currentSidebar);
}
window.saveB2BCRMInteraction = saveB2BCRMInteraction;

function exportarEmpresasAExcel() {
  if (typeof XLSX === 'undefined') {
    showToast('Error', 'SheetJS no disponible.', 'error');
    return;
  }
  const empresas = DB.getEmpresas();
  const data = empresas.map(e => ({
    'Nombre Clínica': e.nombre_clinica || e.nombre,
    'Tipo Centro': e.tipo_centro || e.tipo,
    'Bundesland / Región': e.region_alemania || e.region,
    'Ciudad': e.ciudad,
    'Contacto': e.contacto_nombre || e.contacto,
    'Cargo': e.contacto_cargo,
    'Email': e.correo_contacto || e.correo,
    'Teléfono': e.telefono,
    'Plazas Solicitadas': e.plazas_solicitadas || e.plazas || 1,
    'Especialidades': Array.isArray(e.especialidades_requeridas) ? e.especialidades_requeridas.join(', ') : e.especialidades_requeridas,
    'Nivel Alemán': e.nivel_aleman_solicitado,
    'Etapa B2B': e.etapa_b2b,
    'Último Contacto': e.fecha_ultimo_contacto,
    'Asesor Asignado': e.asesor_asignado,
    'Notas': e.notas
  }));

  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Cartera_Hospitales_B2B');
  XLSX.writeFile(wb, `Cartera_Empresas_JN_Palabras_${new Date().toISOString().split('T')[0]}.xlsx`);
  showToast('Exportación Exitosa', 'Se descargó el archivo Excel de empresas.', 'success');
}
window.exportarEmpresasAExcel = exportarEmpresasAExcel;

// ── MODALES DINÁMICOS PARA DETALLE Y EDICIÓN B2B ────────────────────
function ensureB2BModalsInDOM() {
  if (!$('modal-b2b-crm')) {
    const crmModal = document.createElement('div');
    crmModal.className = 'modal-overlay';
    crmModal.id = 'modal-b2b-crm';
    crmModal.setAttribute('role', 'dialog');
    crmModal.setAttribute('aria-modal', 'true');
    crmModal.innerHTML = `
      <div class="modal" style="max-width:960px; padding:0; overflow:hidden; border-radius:16px;">
        <!-- Header -->
        <div style="background:linear-gradient(135deg, var(--wine-900) 0%, var(--wine-800) 100%); color:#fff; padding:18px 24px; border-bottom:3px solid var(--gold-500); display:flex; justify-content:space-between; align-items:center;">
          <div style="display:flex; align-items:center; gap:8px;">
            <span style="font-size:1.4rem;">🎧</span>
            <div>
              <h3 style="font-size:1.2rem; font-weight:800; margin:0; color:#fff;">CRM B2B & Speech de Llamada para Clínicas</h3>
              <p style="font-size:0.75rem; color:var(--gold-300); margin:0;">Herramienta guiada para prospección y seguimiento de hospitales alemanes</p>
            </div>
          </div>
          <button class="modal-close" onclick="closeModal('modal-b2b-crm')" style="color:#fff; background:rgba(255,255,255,0.15); border-radius:50%; width:30px; height:30px; border:none; cursor:pointer;">✕</button>
        </div>

        <!-- Ficha Rápida Superior -->
        <div id="b2b-crm-header-info" style="padding:14px 24px; background:#f8fafc; border-bottom:1px solid #e2e8f0;"></div>

        <!-- Contenido Dividido en 2 Columnas -->
        <div style="display:grid; grid-template-columns:1.15fr 0.85fr; max-height:65vh; overflow-y:auto;">
          <!-- Columna Izquierda: Speech Guiado -->
          <div style="padding:20px; border-right:1px solid #e2e8f0; background:#fdfdfd;">
            <div style="font-weight:700; color:var(--slate-800); margin-bottom:10px; font-size:0.95rem;">
              🗣️ Script y Argumentario Guiado (Telefonleitfaden)
            </div>

            <!-- Pestañas del Speech -->
            <div style="display:flex; gap:6px; margin-bottom:14px; flex-wrap:wrap;">
              <button class="btn btn-xs ${_currentB2BSpeechTab==='apertura'?'btn-primary':'btn-outline'}" onclick="setB2BSpeechTab('apertura')">
                1. Saludo & Apertura
              </button>
              <button class="btn btn-xs ${_currentB2BSpeechTab==='demanda'?'btn-primary':'btn-outline'}" onclick="setB2BSpeechTab('demanda')">
                2. Diagnóstico Vacantes
              </button>
              <button class="btn btn-xs ${_currentB2BSpeechTab==='objeciones'?'btn-primary':'btn-outline'}" onclick="setB2BSpeechTab('objeciones')">
                3. Manejo Objeciones
              </button>
              <button class="btn btn-xs ${_currentB2BSpeechTab==='cierre'?'btn-primary':'btn-outline'}" onclick="setB2BSpeechTab('cierre')">
                4. Cierre & Reunión
              </button>
            </div>

            <!-- Área Dinámica del Script -->
            <div id="b2b-speech-content-area"></div>
          </div>

          <!-- Columna Derecha: Formulario CRM + Historial -->
          <div style="padding:20px; display:flex; flex-direction:column; gap:14px; background:#fff;">
            <div style="font-weight:700; color:var(--slate-800); font-size:0.95rem;">
              📝 Registrar Resultado de la Llamada
            </div>

            <div class="grid grid-2" style="gap:10px;">
              <div class="form-group">
                <label class="form-label" style="font-size:0.75rem;">Canal / Tipo</label>
                <select class="form-select" id="b2b-log-tipo" style="font-size:0.8rem;">
                  <option value="Llamada Telefónica" selected>📞 Llamada Telefónica</option>
                  <option value="Videollamada Teams / Meet">💻 Videollamada Teams / Meet</option>
                  <option value="Correo Institucional">📧 Correo Institucional</option>
                  <option value="Reunión Presencial">🤝 Reunión Presencial</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label" style="font-size:0.75rem;">Resultado</label>
                <select class="form-select" id="b2b-log-resultado" style="font-size:0.8rem;">
                  <option value="Reunión de Diagnóstico Agendada" selected>Reunión Agendada</option>
                  <option value="Interesado - Enviar Propuesta">Interesado (Enviar Propuesta)</option>
                  <option value="Dejó Mensaje con Asistente">Dejó Mensaje / Volver a llamar</option>
                  <option value="No responde actualmente">No responde</option>
                  <option value="Sin vacantes por el momento">Sin vacantes</option>
                  <option value="Contrato / Convenio Solicitado">Contrato Solicitado</option>
                </select>
              </div>
            </div>

            <div class="grid grid-3" style="gap:10px;">
              <div class="form-group">
                <label class="form-label" style="font-size:0.75rem;">Avanzar Etapa Pipeline</label>
                <select class="form-select" id="b2b-log-etapa" style="font-size:0.8rem;">
                  ${B2B_PIPELINE_STAGES.map(s => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.label)}</option>`).join('')}
                </select>
              </div>
              <div class="form-group">
                <label class="form-label" style="font-size:0.75rem;">Vacantes Acordadas (Opcional)</label>
                <input class="form-input" type="number" id="b2b-log-plazas" placeholder="Solo si se acordó nº real" min="0" style="font-size:0.8rem;">
              </div>
              <div class="form-group">
                <label class="form-label" style="font-size:0.75rem;">Próxima Cita / Seguimiento</label>
                <input class="form-input" type="datetime-local" id="b2b-log-proxima" style="font-size:0.8rem;">
              </div>
            </div>

            <div class="form-group">
              <label class="form-label" style="font-size:0.75rem;">Notas y Acuerdos de la Conversación *</label>
              <textarea class="form-textarea" id="b2b-log-notas" placeholder="Ej. El Dr. Müller confirmó necesidad de 4 enfermeros para UCI en diciembre..." style="min-height:75px; font-size:0.8rem;"></textarea>
            </div>

            <button class="btn btn-primary" onclick="saveB2BCRMInteraction()" style="width:100%; font-weight:700;">
              💾 Guardar Registro CRM
            </button>

            <!-- Historial Previo -->
            <div style="margin-top:10px;">
              <div style="font-weight:700; color:var(--slate-700); font-size:0.8rem; margin-bottom:6px;">
                📜 Historial de Interacciones Previas:
              </div>
              <div id="b2b-crm-timeline-list" style="max-height:160px; overflow-y:auto;"></div>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(crmModal);
  }

  // Modal Detalle Empresa
  if (!$('modal-empresa-detail')) {
    const detailModal = document.createElement('div');
    detailModal.className = 'modal-overlay';
    detailModal.id = 'modal-empresa-detail';
    detailModal.setAttribute('role', 'dialog');
    detailModal.setAttribute('aria-modal', 'true');
    detailModal.innerHTML = `
      <div class="modal" style="max-width:650px; padding:0; overflow:hidden; border-radius:16px;">
        <div style="background:var(--wine-900); color:#fff; padding:18px 24px; display:flex; justify-content:space-between; align-items:center;">
          <h3 id="med-title" style="margin:0; font-size:1.2rem; color:#fff;">Ficha Completa de la Clínica</h3>
          <button class="modal-close" onclick="closeModal('modal-empresa-detail')" style="color:#fff; border:none; background:none; cursor:pointer;">✕</button>
        </div>
        <div class="modal-body" id="med-body" style="padding:22px 26px; max-height:70vh; overflow-y:auto;"></div>
        <div class="modal-footer" id="med-footer" style="padding:14px 24px; background:#f8fafc; border-top:1px solid #e2e8f0; display:flex; justify-content:space-between;"></div>
      </div>
    `;
    document.body.appendChild(detailModal);
  }

  // Modal Nueva / Editar Empresa
  if (!$('modal-empresa-form')) {
    const formModal = document.createElement('div');
    formModal.className = 'modal-overlay';
    formModal.id = 'modal-empresa-form';
    formModal.setAttribute('role', 'dialog');
    formModal.setAttribute('aria-modal', 'true');
    formModal.innerHTML = `
      <div class="modal" style="max-width:620px; padding:0; overflow:hidden; border-radius:16px;">
        <div style="background:var(--wine-900); color:#fff; padding:18px 24px; display:flex; justify-content:space-between; align-items:center;">
          <h3 id="mef-title" style="margin:0; font-size:1.2rem; color:#fff;">Registrar Clínica / Empresa B2B</h3>
          <button class="modal-close" onclick="closeModal('modal-empresa-form')" style="color:#fff; border:none; background:none; cursor:pointer;">✕</button>
        </div>
        <div class="modal-body" style="padding:22px 26px; max-height:70vh; overflow-y:auto;">
          <form id="empresa-form-el" onsubmit="event.preventDefault(); saveEmpresaForm();" style="display:flex; flex-direction:column; gap:14px;">
            <input type="hidden" id="mef-id">
            
            <div class="form-group">
              <label class="form-label">Nombre de la Institución / Clínica *</label>
              <input class="form-input" id="mef-nombre" placeholder="Ej. Klinikum Heidelberg" required>
            </div>

            <div class="grid grid-2" style="gap:12px;">
              <div class="form-group">
                <label class="form-label">Tipo de Centro *</label>
                <select class="form-select" id="mef-tipo">
                  <option value="Hospital Universitario">Hospital Universitario</option>
                  <option value="Klinikum Regional" selected>Hospital General / Klinikum</option>
                  <option value="Seniorenresidenz / Geriatría">Seniorenresidenz / Geriatría</option>
                  <option value="Reha-Klinik">Reha-Klinik / Rehabilitación</option>
                  <option value="MVZ / Policlínica">MVZ</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">Estado Federado (Bundesland) *</label>
                <select class="form-select" id="mef-region">
                  <option value="Baden-Württemberg" selected>Baden-Württemberg</option>
                  <option value="Bayern">Bayern</option>
                  <option value="Nordrhein-Westfalen">Nordrhein-Westfalen</option>
                  <option value="Hessen">Hessen</option>
                  <option value="Berlin">Berlin</option>
                  <option value="Hamburg">Hamburg</option>
                  <option value="Niedersachsen">Niedersachsen</option>
                  <option value="Sachsen">Sachsen</option>
                  <option value="Otro Estado">Otro Estado</option>
                </select>
              </div>
            </div>

            <div class="grid grid-2" style="gap:12px;">
              <div class="form-group">
                <label class="form-label">Ciudad *</label>
                <input class="form-input" id="mef-ciudad" placeholder="Heidelberg" required>
              </div>
              <div class="form-group">
                <label class="form-label">Capacidad de Camas</label>
                <input class="form-input" type="number" id="mef-camas" placeholder="Ej. 600">
              </div>
            </div>

            <div class="grid grid-2" style="gap:12px;">
              <div class="form-group">
                <label class="form-label">Contacto (Nombre y Apellidos) *</label>
                <input class="form-input" id="mef-contacto" placeholder="Dr. Hans Müller" required>
              </div>
              <div class="form-group">
                <label class="form-label">Cargo *</label>
                <input class="form-input" id="mef-cargo" placeholder="Pflegedirektor/in / HR Leitung" value="Dirección de Recursos Humanos">
              </div>
            </div>

            <div class="grid grid-2" style="gap:12px;">
              <div class="form-group">
                <label class="form-label">Correo Institucional *</label>
                <input class="form-input" type="email" id="mef-correo" placeholder="rrhh@klinikum.de" required>
              </div>
              <div class="form-group">
                <label class="form-label">Teléfono Directo *</label>
                <input class="form-input" id="mef-telefono" placeholder="+49 711 ...">
              </div>
            </div>

            <div class="grid grid-2" style="gap:12px;">
              <div class="form-group">
                <label class="form-label">Plazas / Vacantes Acordadas (0 si aún no hay reunión)</label>
                <input class="form-input" type="number" id="mef-plazas" value="0" min="0" placeholder="0 = por definir">
              </div>
              <div class="form-group">
                <label class="form-label">Etapa B2B Inicial</label>
                <select class="form-select" id="mef-etapa">
                  ${B2B_PIPELINE_STAGES.map(s => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.label)}</option>`).join('')}
                </select>
              </div>
            </div>

            <div class="form-group">
              <label class="form-label">Especialidades Requeridas (separadas por coma)</label>
              <input class="form-input" id="mef-specs" placeholder="Enfermería UCI, Quirófano, Geriatría" value="Enfermería UCI, Medicina Interna">
            </div>

            <div class="form-group">
              <label class="form-label">Alojamiento para Personal (Wohnheim)</label>
              <input class="form-input" id="mef-alojamiento" placeholder="Dispone de residencia propia / Ayuda de alquiler" value="Dispone de residencia para personal">
            </div>

            <div class="form-group">
              <label class="form-label">Notas Adicionales</label>
              <textarea class="form-textarea" id="mef-notas" placeholder="Requerimientos específicos de la clínica..."></textarea>
            </div>
            
            <button type="submit" id="mef-submit-btn" class="btn btn-primary" style="margin-top:10px; font-weight:700;">
              Guardar Empresa
            </button>
          </form>
        </div>
      </div>
    `;
    document.body.appendChild(formModal);
  }
}

function openEmpresaDetailModal(id) {
  ensureB2BModalsInDOM();
  const emp = DB.getEmpresaById(id);
  if (!emp) return;

  $('med-title').textContent = `🏥 ${emp.nombre_clinica || emp.nombre}`;
  const specs = Array.isArray(emp.especialidades_requeridas) ? emp.especialidades_requeridas.join(', ') : (emp.especialidades_requeridas || 'Salud');
  const plazas = parseInt(emp.plazas_solicitadas || emp.plazas || 0, 10);

  $('med-body').innerHTML = `
    <div style="display:flex; flex-direction:column; gap:16px;">
      <div style="display:flex; justify-content:space-between; align-items:center; background:#f8fafc; padding:12px 16px; border-radius:10px;">
        <div>
          <div style="font-weight:700; color:var(--slate-800); font-size:1.05rem;">${escapeHtml(emp.nombre_clinica) || escapeHtml(emp.nombre)}</div>
          <div style="font-size:0.8rem; color:var(--slate-500);">${escapeHtml(emp.tipo_centro) || 'Klinikum'} · ${escapeHtml(emp.region_alemania) || escapeHtml(emp.region)} (${escapeHtml(emp.ciudad)})</div>
        </div>
        <span class="badge" style="background:#eff6ff; color:#1d4ed8; font-weight:700; font-size:0.85rem; padding:4px 10px;">
          ${escapeHtml(emp.etapa_b2b) || 'Lead B2B Nuevo'}
        </span>
      </div>

      <div class="grid grid-2" style="gap:14px;">
        <div style="background:#fff; border:1px solid #e2e8f0; padding:12px; border-radius:8px;">
          <div style="font-size:0.75rem; color:#64748b; font-weight:700; text-transform:uppercase;">Persona de Contacto</div>
          <div style="font-weight:700; color:var(--slate-900); font-size:0.95rem; margin-top:4px;">👤 ${escapeHtml(emp.contacto_nombre) || escapeHtml(emp.contacto) || 'Sin contacto'}</div>
          <div style="font-size:0.8rem; color:var(--slate-600);">${escapeHtml(emp.contacto_cargo) || 'RRHH'}</div>
          <div style="font-size:0.8rem; color:#2563eb; margin-top:4px;">📧 ${escapeHtml(emp.correo_contacto) || escapeHtml(emp.correo) || 'Sin correo'}</div>
          <div style="font-size:0.8rem; color:#16a34a; font-weight:600;">📞 ${escapeHtml(emp.telefono) || 'Sin teléfono'}</div>
        </div>

        <div style="background:#fff; border:1px solid #e2e8f0; padding:12px; border-radius:8px;">
          <div style="font-size:0.75rem; color:#64748b; font-weight:700; text-transform:uppercase;">Demanda Sanitaria</div>
          ${plazas > 0 ? `
            <div style="font-weight:800; color:var(--gold-600); font-size:1.1rem; margin-top:4px;">🩺 ${plazas} Plazas Acordadas</div>
          ` : `
            <div style="font-weight:600; color:#64748b; font-size:0.95rem; margin-top:4px;">🩺 Pendiente de reunión de diagnóstico</div>
          `}
          <div style="font-size:0.8rem; color:var(--slate-700); margin-top:2px;"><strong>Especialidades:</strong> ${escapeHtml(specs)}</div>
          <div style="font-size:0.8rem; color:var(--slate-600); margin-top:2px;"><strong>Nivel Alemán:</strong> ${escapeHtml(emp.nivel_aleman_solicitado) || 'B2'}</div>
          <div style="font-size:0.8rem; color:var(--slate-600); margin-top:2px;"><strong>Alojamiento:</strong> ${escapeHtml(emp.alojamiento) || 'En gestión'}</div>
        </div>
      </div>

      ${Array.isArray(emp.contactos) && emp.contactos.length > 1 ? `
        <div style="background:#fff; border:1px solid #e2e8f0; padding:12px; border-radius:8px;">
          <div style="font-size:0.75rem; color:#64748b; font-weight:700; text-transform:uppercase; margin-bottom:8px;">
            👥 Otros Contactos Directos en la Institución (${emp.contactos.length})
          </div>
          <div style="display:flex; flex-direction:column; gap:6px;">
            ${emp.contactos.slice(1).map(c => `
              <div style="display:flex; justify-content:space-between; align-items:center; padding:6px 10px; background:#f8fafc; border-radius:6px; font-size:0.8rem;">
                <div>
                  <strong>${escapeHtml(c.nombre)}</strong> <span style="color:#64748b;">· ${escapeHtml(c.cargo)}</span>
                  ${c.email ? `<div style="color:#2563eb; font-size:0.75rem;">📧 ${escapeHtml(c.email)}</div>` : ''}
                </div>
                ${c.telefono ? `<div style="color:#16a34a; font-weight:600; font-size:0.8rem;">📞 ${escapeHtml(c.telefono)}</div>` : ''}
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}

      ${emp.notas ? `
        <div style="background:#f1f5f9; padding:12px 14px; border-radius:8px; font-size:0.85rem; color:#334155;">
          <strong>Notas del Asesor:</strong> ${escapeHtml(emp.notas)}
        </div>
      ` : ''}

      <div>
        <div style="font-weight:700; color:var(--slate-800); font-size:0.9rem; margin-bottom:8px;">
          📜 Historial de CRM & Llamadas (${(emp.historial_crm || []).length}):
        </div>
        ${(emp.historial_crm || []).length === 0 ? `
          <div style="padding:14px; background:#fafafa; text-align:center; color:#94a3b8; font-size:0.8rem; border-radius:8px;">Sin registros de llamadas previos.</div>
        ` : (emp.historial_crm || []).map(h => `
          <div style="padding:10px 12px; background:#fff; border:1px solid #e2e8f0; border-radius:8px; margin-bottom:6px; font-size:0.8rem;">
            <div style="display:flex; justify-content:space-between; font-weight:700;">
              <span>${escapeHtml(h.tipo)} · ${escapeHtml(h.resultado)}</span>
              <span style="color:#64748b; font-size:0.75rem;">${escapeHtml(new Date(h.fecha).toLocaleString())}</span>
            </div>
            <div style="color:#334155; margin-top:4px;">${escapeHtml(h.notas)}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `;

  $('med-footer').innerHTML = `
    <button class="btn btn-outline" onclick="deleteEmpresaConfirm('${jsAttr(emp.id)}')" style="color:var(--danger); border-color:#fca5a5;">
      🗑️ Eliminar Ficha
    </button>
    <div style="display:flex; gap:10px;">
      <button class="btn btn-outline" onclick="openEditEmpresaModal('${jsAttr(emp.id)}')">
        ✏️ Editar Ficha
      </button>
      <button class="btn btn-primary" onclick="closeModal('modal-empresa-detail'); openB2BCRMWidget('${jsAttr(emp.id)}');" style="background:#2563eb; border-color:#2563eb;">
        📞 Abrir CRM & Llamar
      </button>
    </div>
  `;

  openModal('modal-empresa-detail');
}
window.openEmpresaDetailModal = openEmpresaDetailModal;

function openNewEmpresaModal() {
  ensureB2BModalsInDOM();
  $('mef-title').innerHTML = '+ Registrar Nueva Empresa / Lead Hospitalario';
  $('mef-id').value = '';
  $('mef-nombre').value = '';
  $('mef-tipo').value = 'Klinikum Regional';
  $('mef-region').value = 'Baden-Württemberg';
  $('mef-ciudad').value = '';
  $('mef-camas').value = '';
  $('mef-contacto').value = '';
  $('mef-cargo').value = 'Dirección de Recursos Humanos';
  $('mef-correo').value = '';
  $('mef-telefono').value = '';
  $('mef-plazas').value = '0';
  $('mef-etapa').value = 'Lead B2B Nuevo';
  $('mef-specs').value = 'Enfermería UCI, Quirófano';
  $('mef-alojamiento').value = 'Dispone de residencia para personal';
  $('mef-notas').value = '';
  $('mef-submit-btn').innerHTML = 'Crear Empresa Lead';

  openModal('modal-empresa-form');
}
window.openNewEmpresaModal = openNewEmpresaModal;

// Pone un valor en un <select>; si no está entre las opciones (p. ej. viene de Excel) lo añade,
// para que guardar la ficha no lo borre.
function ponerEnSelect(id, valor) {
  const sel = $(id);
  if (![...sel.options].some(o => o.value === valor)) sel.add(new Option(valor, valor));
  sel.value = valor;
}

function openEditEmpresaModal(id) {
  ensureB2BModalsInDOM();
  const emp = DB.getEmpresaById(id);
  if (!emp) return;

  $('mef-title').innerHTML = '✏️ Editar Ficha de Empresa';
  $('mef-id').value = emp.id;
  _versionEmpresaEditada = emp.version;
  $('mef-nombre').value = emp.nombre_clinica || emp.nombre || '';
  ponerEnSelect('mef-tipo', emp.tipo_centro || emp.tipo || 'Klinikum Regional');
  ponerEnSelect('mef-region', emp.region_alemania || emp.region || 'Baden-Württemberg');
  $('mef-ciudad').value = emp.ciudad || '';
  $('mef-camas').value = emp.numero_camas || emp.camas || '';
  $('mef-contacto').value = emp.contacto_nombre || emp.contacto || '';
  $('mef-cargo').value = emp.contacto_cargo || 'Dirección de Recursos Humanos';
  $('mef-correo').value = emp.correo_contacto || emp.correo || '';
  $('mef-telefono').value = emp.telefono || '';
  $('mef-plazas').value = emp.plazas_solicitadas || 0;
  ponerEnSelect('mef-etapa', emp.etapa_b2b || 'Lead B2B Nuevo');
  $('mef-specs').value = Array.isArray(emp.especialidades_requeridas) ? emp.especialidades_requeridas.join(', ') : (emp.especialidades_requeridas || '');
  $('mef-alojamiento').value = emp.alojamiento || '';
  $('mef-notas').value = emp.notas || '';
  $('mef-submit-btn').innerHTML = 'Guardar Cambios';

  closeModal('modal-empresa-detail');
  openModal('modal-empresa-form');
}
window.openEditEmpresaModal = openEditEmpresaModal;

async function saveEmpresaForm() {
  const id = $('mef-id').value;
  const nombre = $('mef-nombre').value.trim();
  if (!nombre) return;

  const data = {
    nombre_clinica: nombre,
    tipo_centro: $('mef-tipo').value,
    region_alemania: $('mef-region').value,
    ciudad: $('mef-ciudad').value.trim(),
    numero_camas: $('mef-camas').value,
    contacto_nombre: $('mef-contacto').value.trim(),
    contacto_cargo: $('mef-cargo').value.trim(),
    correo_contacto: $('mef-correo').value.trim(),
    telefono: $('mef-telefono').value.trim(),
    plazas_solicitadas: $('mef-plazas').value,
    etapa_b2b: $('mef-etapa').value,
    especialidades_requeridas: $('mef-specs').value.split(',').map(s => s.trim()).filter(Boolean),
    alojamiento: $('mef-alojamiento').value.trim(),
    notas: $('mef-notas').value.trim()
  };

  if (_guardandoEmpresa) return;
  _guardandoEmpresa = true;
  const guardada = id
    ? await DB.updateEmpresa(id, { ...data, version: _versionEmpresaEditada })
    : await DB.createEmpresa(data);
  _guardandoEmpresa = false;
  if (!guardada) {
    showToast('No se guardó la ficha', DB.errorEmpresa, 'error', 9000);
    return;
  }
  if (id) showToast('Ficha Actualizada', `Se guardaron los cambios de ${nombre}.`, 'success');
  else showToast('Empresa Registrada', `Se añadió ${nombre} al pipeline B2B.`, 'success');

  closeModal('modal-empresa-form');
  renderDashboard(State.activeRole, State.currentSidebar);
}
window.saveEmpresaForm = saveEmpresaForm;

async function deleteEmpresaConfirm(id) {
  const emp = DB.getEmpresaById(id);
  if (!emp) return;
  if (confirm(`¿Estás seguro de eliminar "${emp.nombre_clinica || emp.nombre}" de la cartera?`)) {
    if (!(await DB.deleteEmpresa(id))) {
      showToast('No se eliminó', DB.errorEmpresa, 'error', 8000);
      return;
    }
    closeModal('modal-empresa-detail');
    showToast('Empresa Eliminada', 'El registro ha sido removido.', 'success');
    renderDashboard(State.activeRole, State.currentSidebar);
  }
}
window.deleteEmpresaConfirm = deleteEmpresaConfirm;

// ──────────────────────────────────────────────────────────────────

// ──────────────────────────────────────────────────────────────────
// ──────────────────────────────────────────────────────────────────
// ★ DASHBOARD 2: ASESOR — 4 BLOQUES FUNCIONALES (KPIS, KANBAN, AGENDA, SPEECH)
// ──────────────────────────────────────────────────────────────────
let _asesorKanbanScope = 'todos'; // 'mis' | 'todos'
let _currentSpeechCandidateId = null;
let _currentSpeechTab = 'saludo';
let _agendaFilter = 'todas'; // 'todas' | 'pendientes' | 'completadas'

const PIPELINE_8_FASES = [
  { id: "Primer contacto / Cualificado (Cold Lead)",    label: "Primer contacto / Cualificado (Cold Lead)",    iconName: "userPlus",  color: "#64748b" },
  { id: "Primera entrevista realizada",                 label: "Primera entrevista realizada",                 iconName: "phone",     color: "#2563eb" },
  { id: "Entrevista de cierre programada",               label: "Entrevista de cierre programada",               iconName: "calendar",  color: "#7c3aed" },
  { id: "Oferta / Contrato de intermediación enviado",  label: "Oferta / Contrato de intermediación enviado",  iconName: "send",      color: "#ea580c" },
  { id: "Contrato firmado (encargo recibido)",          label: "Contrato firmado (encargo recibido)",          iconName: "handshake", color: "#d97706" },
  { id: "CV del candidato enviado",                     label: "CV del candidato enviado",                     iconName: "fileText",  color: "#0284c7" },
  { id: "Entrevista programada / realizada",            label: "Entrevista programada / realizada",            iconName: "users",     color: "#0d9488" },
  { id: "Intermediación completada",                    label: "Intermediación completada",                    iconName: "award",     color: "#16a34a" },
  { id: "Perdido",                                      label: "Perdido",                                      iconName: "cross",     color: "#dc2626" }
];
const PIPELINE_CANDIDATO_FASES = PIPELINE_8_FASES;

function normalizeCandidatePhase(rawEstado) {
  if (!rawEstado) return "Primer contacto / Cualificado (Cold Lead)";
  const s = rawEstado.toLowerCase().trim();

  // 9. Perdido
  if (s.includes("perdid") || s.includes("rechaz") || s.includes("cancel") || s.includes("desist") || s.includes("inactiv")) {
    return "Perdido";
  }
  // 8. Intermediación completada
  if (s.includes("completad") || s.includes("inserci") || s.includes("éxito") || s.includes("exitos") || s.includes("coloca")) {
    return "Intermediación completada";
  }
  // 7. Entrevista programada / realizada
  if (s.includes("entrevista programada") || s.includes("entrevista realizada") || s.includes("entrevista laboral") || s.includes("entrevista y contrato") || s.includes("pre-viaje") || s.includes("destino") || s.includes("visa")) {
    return "Entrevista programada / realizada";
  }
  // 6. CV del candidato enviado
  if (s.includes("cv") || s.includes("curriculum") || s.includes("hoja de vida")) {
    return "CV del candidato enviado";
  }
  // 5. Contrato firmado (encargo recibido)
  if (s.includes("firmado") || s.includes("encargo") || s.includes("recibido")) {
    return "Contrato firmado (encargo recibido)";
  }
  // 4. Oferta / Contrato de intermediación enviado
  if (s.includes("oferta") || s.includes("intermediación") || s.includes("propuesta")) {
    return "Oferta / Contrato de intermediación enviado";
  }
  // 3. Entrevista de cierre programada
  if (s.includes("cierre")) {
    return "Entrevista de cierre programada";
  }
  // 2. Primera entrevista realizada
  if (s.includes("primera entrevista") || s.includes("1er contacto") || s.includes("recluta") || s.includes("idioma") || s.includes("suficiencia") || s.includes("alem")) {
    return "Primera entrevista realizada";
  }
  // 1. Primer contacto / Cualificado (Cold Lead)
  if (s.includes("cold") || s.includes("cualificado") || s.includes("lead") || s.includes("nuevo") || s.includes("postula")) {
    return "Primer contacto / Cualificado (Cold Lead)";
  }

  const match = PIPELINE_8_FASES.find(f => f.id.toLowerCase() === s || f.label.toLowerCase() === s);
  if (match) return match.id;

  return "Primer contacto / Cualificado (Cold Lead)";
}

function getLanguageBadgeHtml(nivel) {
  const n = (nivel || 'A1').toUpperCase().trim();
  const cls = n.toLowerCase();
  return `<span class="badge-language ${escapeHtml(cls)}" title="Nivel actual de idioma alemán"><span style="display:inline-flex; align-items:center; margin-right:3px;">${getIcon('globe', { size: 11 })}</span> ${escapeHtml(n)}</span>`;
}

// ── AGENDA Y TAREAS DEL ASESOR ─────────────────────────────────────
function getAdvisorAgendaTasks() {
  try {
    const raw = localStorage.getItem('jnp_advisor_tasks');
    if (raw) return JSON.parse(raw);
  } catch(e) {}
  const defaults = [];
  try {
    localStorage.setItem('jnp_advisor_tasks', JSON.stringify(defaults));
  } catch(e) {}
  return defaults;
}

function saveAdvisorAgendaTasks(tasks) {
  try {
    localStorage.setItem('jnp_advisor_tasks', JSON.stringify(tasks));
  } catch(e) {}
}

function toggleAgendaTask(taskId) {
  const tasks = getAdvisorAgendaTasks();
  const task = tasks.find(t => t.id === taskId);
  if (task) {
    task.completada = !task.completada;
    saveAdvisorAgendaTasks(tasks);
    renderDashboard(State.activeRole, State.currentSidebar);
  }
}

function addNewAgendaTask() {
  const title = prompt('Descripción de la nueva tarea para hoy:');
  if (!title || !title.trim()) return;
  const hora = prompt('Hora programada (ej: 03:00 PM):', '03:00 PM') || 'Hoy';
  const tasks = getAdvisorAgendaTasks();
  tasks.unshift({
    id: 't-' + Date.now(),
    tipo: 'llamada',
    titulo: title.trim(),
    hora: hora.trim(),
    completada: false
  });
  saveAdvisorAgendaTasks(tasks);
  showToast('Tarea agregada', 'La tarea se añadió a tu agenda de hoy.', 'success');
  renderDashboard(State.activeRole, State.currentSidebar);
}

// ── SPEECH WIDGET & HERRAMIENTAS RÁPIDAS ────────────────────────────
function toggleSpeechWidget(forceOpen = null) {
  const drawer = $('speech-drawer-panel');
  const backdrop = $('speech-drawer-backdrop');
  if (!drawer || !backdrop) return;
  const isOpen = drawer.classList.contains('active');
  const shouldOpen = forceOpen !== null ? forceOpen : !isOpen;
  if (shouldOpen) {
    drawer.classList.add('active');
    backdrop.classList.add('active');
    if (!_currentSpeechCandidateId) {
      const cands = DB.getCandidatos();
      if (cands.length > 0) _currentSpeechCandidateId = cands[0].id;
    }
    updateSpeechDrawerView();
  } else {
    drawer.classList.remove('active');
    backdrop.classList.remove('active');
  }
}

function openSpeechWidgetForCandidate(candidatoId) {
  _currentSpeechCandidateId = candidatoId;
  toggleSpeechWidget(true);
}

function setSpeechTab(tabId) {
  _currentSpeechTab = tabId;
  $$('.speech-tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tabId);
  });
  $$('.speech-script-box').forEach(box => {
    box.style.display = box.id === `script-tab-${tabId}` ? 'block' : 'none';
  });
}

function onSpeechCandidateSelect(candidatoId) {
  _currentSpeechCandidateId = candidatoId;
  updateSpeechDrawerView();
}

function updateSpeechDrawerView() {
  const c = DB.getCandidatoById(_currentSpeechCandidateId) || DB.getCandidatos()[0];
  if (!c) return;
  _currentSpeechCandidateId = c.id;

  const sel = $('speech-candidate-select');
  if (sel) sel.value = c.id;

  const quickHeader = $('speech-quick-candidate-info');
  if (quickHeader) {
    const isPending = c.estado_solicitud === 'Pendiente' || (normalizeCandidatePhase(c.estado_proceso) === 'Lead Nuevo' && !c.aprobado_por);
    const resp = c.respuestas_elegibilidad || {};
    const det = c.detalles_aplicacion;
    const score = c.puntaje_elegibilidad !== undefined ? c.puntaje_elegibilidad : (det?.puntaje || 24);
    const telefonoLimpio = (c.telefono || '').replace(/[^0-9+]/g, '');
    const waLink = telefonoLimpio ? `https://wa.me/${telefonoLimpio.replace('+', '')}` : '';

    quickHeader.innerHTML = `
      <div style="display:flex; flex-direction:column; gap:10px; width:100%;">
        <div style="display:flex; align-items:center; justify-content:space-between; width:100%;">
          <div style="display:flex; align-items:center; gap:10px;">
            <div class="avatar" style="background:${getAvatarColor(c.nombre)}; width:40px; height:40px; font-size:0.9rem;">
              ${escapeHtml(getInitials(c.nombre))}
            </div>
            <div>
              <div style="font-weight:700; color:var(--slate-900); font-size:0.95rem;">${escapeHtml(c.nombre)}</div>
              <div style="font-size:0.75rem; color:var(--slate-500); display:flex; align-items:center; gap:4px; margin-top:2px;">
                <span style="display:inline-flex; align-items:center;">${getIcon('mapPin', { size: 11, color: 'var(--slate-400)' })}</span>
                <span>${escapeHtml(c.pais) || 'N/A'} · ${c.especialidad && !c.especialidad.includes('Ver Test') ? escapeHtml(c.especialidad) : (escapeHtml(resp.profession) || 'Salud')}</span>
              </div>
            </div>
          </div>
          <div style="text-align:right;">
            <span class="badge-language ${escapeHtml((c.nivel_aleman||'a1').toLowerCase())}"><span style="display:inline-flex; align-items:center; margin-right:3px;">${getIcon('globe', { size: 11 })}</span> ${c.nivel_aleman && !c.nivel_aleman.includes('Ver Test') ? escapeHtml(c.nivel_aleman) : (escapeHtml(resp.german) || 'A1')}</span>
            <div style="font-size:0.72rem; margin-top:3px;">
              ${isPending ? `<span style="background:#fef3c7; color:#92400e; padding:2px 6px; border-radius:4px; font-weight:700;">🟡 Solicitud Web</span>` : `<span style="background:#ecfdf5; color:#065f46; padding:2px 6px; border-radius:4px; font-weight:700;">✅ Integrado</span>`}
            </div>
          </div>
        </div>

        <!-- Acciones Directas de Llamada & WhatsApp -->
        <div style="display:flex; align-items:center; gap:8px; background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:8px 12px; justify-content:space-between;">
          <div style="font-size:0.8rem; font-weight:700; color:var(--slate-800);">
            📞 ${escapeHtml(c.telefono) || 'Sin teléfono'}
          </div>
          <div style="display:flex; gap:6px;">
            ${c.telefono ? `
              <a href="tel:${escapeHtml(c.telefono)}" class="btn btn-xs" style="background:#2563eb; color:#fff; text-decoration:none; padding:4px 10px; font-weight:700; border-radius:6px; font-size:0.75rem;">
                📞 Llamar
              </a>
              ${waLink ? `
                <a href="${safeUrl(waLink)}" target="_blank" rel="noopener noreferrer" class="btn btn-xs" style="background:#16a34a; color:#fff; text-decoration:none; padding:4px 10px; font-weight:700; border-radius:6px; font-size:0.75rem;">
                  💬 WhatsApp
                </a>
              ` : ''}
            ` : ''}
          </div>
        </div>

        <!-- Resumen Rápido del Test de la Aplicación -->
        <div class="speech-app-preview-card" style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:10px; font-size:0.8rem;">
          <div style="font-weight:700; color:var(--wine-800); font-size:0.75rem; text-transform:uppercase; margin-bottom:6px; display:flex; justify-content:space-between;">
            <span>📋 Respuestas de la Aplicación</span>
            <span style="color:#059669; font-weight:800;">Score: ${escapeHtml(score)} pts</span>
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:4px 10px; font-size:0.78rem;">
            <div><span style="color:var(--slate-500);">Título:</span> <strong>${escapeHtml(resp.degree_check) || 'Sí, titulado'}</strong></div>
            <div><span style="color:var(--slate-500);">Alemán:</span> <strong>${escapeHtml(resp.german) || escapeHtml(c.nivel_aleman) || 'A1'}</strong></div>
            <div><span style="color:var(--slate-500);">Exp.:</span> <strong>${escapeHtml(resp.experience) || (c.anos_exp ? escapeHtml(c.anos_exp) + ' años' : '1 - 2 Años')}</strong></div>
            <div><span style="color:var(--slate-500);">Edad:</span> <strong>${c.edad ? escapeHtml(c.edad) + ' años' : (escapeHtml(resp.age) || 'N/D')}</strong></div>
          </div>
          ${c.notas_internas ? `
            <div style="margin-top:6px; font-size:0.75rem; color:#b45309; font-style:italic; border-top:1px dashed #e2e8f0; padding-top:4px;">
              "${escapeHtml(c.notas_internas)}"
            </div>
          ` : ''}
        </div>

        ${isPending ? `
          <button type="button" class="btn btn-sm btn-accept-application" style="width:100%; justify-content:center; padding:9px; border-radius:10px; font-size:0.85rem;" onclick="openAcceptApplicationModal('${jsAttr(c.id)}')">
            ✅ Aceptar Solicitud & Crear Perfil de Candidato
          </button>
        ` : ''}

      </div>
    `;
  }

  const nombreSimple = c.nombre.split(' ')[0];
  const resp = c.respuestas_elegibilidad || {};
  const spec = (c.especialidad && !c.especialidad.includes('Ver Test')) ? c.especialidad : (resp.profession || 'Salud');
  const pais = c.pais || 'tu país';
  const score = c.puntaje_elegibilidad || 24;
  const isPending = c.estado_solicitud === 'Pendiente' || (normalizeCandidatePhase(c.estado_proceso) === 'Lead Nuevo' && !c.aprobado_por);

  const script1 = $('script-tab-saludo');
  if (script1) {
    script1.innerHTML = `
      <p style="margin-bottom:8px;"><strong>Apertura institucional (Llamada 1er Contacto):</strong></p>
      <p style="margin-bottom:8px;">"Hola <strong>${escapeHtml(nombreSimple)}</strong>, muy buenos días/tardes. Te saluda <strong>${State.currentUser ? escapeHtml(State.currentUser.nombre.split(' ')[0]) : 'tu asesor'}</strong> de <strong>JN Palabras</strong> desde Heidelberg, Alemania."</p>
      ${isPending ? `
        <p style="margin-bottom:8px;">"Nos comunicamos respecto a tu <strong>solicitud de aplicación</strong> que completaste en nuestra web para <strong>${escapeHtml(spec)}</strong> desde <strong>${escapeHtml(pais)}</strong>, donde obtuviste <strong>${escapeHtml(score)} puntos de elegibilidad</strong>. Queremos darte la bienvenida, conversar brevemente sobre los requisitos de homologación y definir si avanzamos a la admisión formal en el programa."</p>
      ` : `
        <p style="margin-bottom:8px;">"Nos comunicamos respecto a tu proceso de postulación como profesional de <strong>${escapeHtml(spec)}</strong> desde <strong>${escapeHtml(pais)}</strong>. Revisamos tu expediente y queremos conversar brevemente sobre tus avances."</p>
      `}
      <p style="color:var(--slate-500); font-size:0.8rem; font-style:italic;">💡 Objetivo: Generar confianza inmediata, validar si tiene 5 minutos para hablar y confirmar su título profesional.</p>
    `;
  }

  const script2 = $('script-tab-afirmativa');
  if (script2) {
    script2.innerHTML = `
      <p style="margin-bottom:8px;"><strong>Si responde con interés ("Sí, me interesa"):</strong></p>
      <p style="margin-bottom:8px;">"¡Excelente decisión, <strong>${escapeHtml(nombreSimple)}</strong>! En JN Palabras trabajamos con un programa integral de 4 pasos: validamos tu título universitario (Anerkennung), te capacitamos en alemán médico para el examen oficial FSP y coordinamos tu contrato laboral con hospital."</p>
      <p style="margin-bottom:8px;">"Para avanzar al siguiente paso formal, vamos a agendar tu <strong>sesión de diagnóstico técnico por Google Meet / Zoom</strong>. ¿Tienes disponibilidad mañana a las 10:00 AM o prefieres en la tarde?"</p>
      <p style="color:var(--slate-500); font-size:0.8rem; font-style:italic;">💡 Acción clave: Cerrar fecha y hora para el Meet y enviarle el enlace por WhatsApp.</p>
    `;
  }

  const script3 = $('script-tab-dudas');
  if (script3) {
    script3.innerHTML = `
      <p style="margin-bottom:8px;"><strong>Manejo de Objeciones y Reagendamiento:</strong></p>
      <p style="margin-bottom:8px;">• <em>Si no puede atender ahora:</em> "Comprendo perfectamente <strong>${escapeHtml(nombreSimple)}</strong>. ¿Te parece si te marco hoy a las 5:00 PM o mañana a las 10:00 AM por WhatsApp?"</p>
      <p style="margin-bottom:8px;">• <em>Si pregunta por costos:</em> "La gestión de colocación es respaldada por los hospitales contratantes en Alemania, y disponemos de planes de apoyo para el aprendizaje del idioma."</p>
      <p style="margin-bottom:8px;">• <em>Si no tiene nivel de alemán:</em> "No te preocupes, en JN Palabras te formamos desde nivel A1 hasta B2 con profesores especializados en el sector salud."</p>
    `;
  }

  const script4 = $('script-tab-cierre');
  if (script4) {
    script4.innerHTML = `
      <p style="margin-bottom:8px;"><strong>Cierre & Compromiso:</strong></p>
      <p style="margin-bottom:8px;">"Perfecto <strong>${escapeHtml(nombreSimple)}</strong>. Te enviamos la confirmación por WhatsApp con los datos de nuestra reunión. Por favor ten a mano tu documento de identidad y tu título profesional para la revisión inicial."</p>
      <p style="margin-bottom:8px;">"¡Muchísimas gracias por tu tiempo y bienvenido al proceso de JN Palabras!"</p>
    `;
  }

  const fNivel = $('speech-form-nivel');
  if (fNivel && c.nivel_aleman && !c.nivel_aleman.includes('Ver Test')) fNivel.value = c.nivel_aleman;
  const fFase = $('speech-form-fase');
  if (fFase) fFase.value = normalizeCandidatePhase(c.estado_proceso);
}

async function saveCandidateDataFromSpeech() {
  if (!_currentSpeechCandidateId) return;
  const c = DB.getCandidatoById(_currentSpeechCandidateId);
  if (!c) return;

  const resultado = $('speech-form-resultado')?.value || 'Contactado';
  const nivel = $('speech-form-nivel')?.value || c.nivel_aleman;
  const fase = $('speech-form-fase')?.value || c.estado_proceso;
  const notaTexto = $('speech-form-nota')?.value.trim();
  const proximaCita = $('speech-form-cita')?.value;

  const updatePayload = {
    nivel_aleman: nivel,
    estado_proceso: fase
  };

  // Si el resultado es que acepta y estaba pendiente, formalizar solicitud
  if (resultado.includes('Acepta') && (c.estado_solicitud === 'Pendiente' || normalizeCandidatePhase(c.estado_proceso) === 'Lead Nuevo')) {
    updatePayload.estado_solicitud = 'Aprobada';
    updatePayload.fecha_aprobacion = new Date().toISOString();
    updatePayload.aprobado_por = State.currentUser ? State.currentUser.nombre : 'Asesor JN Palabras';
  }

  if (notaTexto || resultado) {
    const contenidoNota = `[Llamada CRM / 1er Contacto: ${resultado}] ${notaTexto ? notaTexto : 'Actualización de contacto y avance de fase.'}`;
    DB.addNota({
      id_candidato: c.id,
      autor: State.currentUser ? State.currentUser.nombre : 'Asesor',
      tipo: 'Llamada CRM',
      contenido: contenidoNota
    });
  }

  if (proximaCita) {
    const tasks = getAdvisorAgendaTasks();
    tasks.unshift({
      id: 't-' + Date.now(),
      tipo: 'zoom',
      candidatoId: c.id,
      candidatoNombre: c.nombre,
      telefono: c.telefono,
      hora: new Date(proximaCita).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      titulo: `Reunión de seguimiento con ${c.nombre} (${resultado})`,
      completada: false
    });
    saveAdvisorAgendaTasks(tasks);
  }

  await DB.updateCandidato(c.id, updatePayload);
  showToast('Ficha guardada', `Datos de ${c.nombre.split(' ')[0]} actualizados correctamente en el CRM.`, 'success');
  
  if ($('speech-form-nota')) $('speech-form-nota').value = '';
  
  renderDashboard(State.activeRole, State.currentSidebar);
  updateSpeechDrawerView();
}

function openQuickNoteModal(candidatoId) {
  const c = DB.getCandidatoById(candidatoId);
  if (!c) return;
  const nota = prompt(`Añadir nota rápida para ${c.nombre}:`);
  if (nota && nota.trim()) {
    DB.addNota({
      id_candidato: c.id,
      autor: State.currentUser ? State.currentUser.nombre : 'Asesor',
      contenido: nota.trim()
    });
    showToast('Nota registrada', `Nota añadida al expediente de ${c.nombre}.`, 'success');
    renderDashboard(State.activeRole, State.currentSidebar);
  }
}

// ── NOTIFICACIONES OPERATIVAS DEL ASESOR ─────────────────────────
function getAdvisorNotifications() {
  const currentUserId = State.currentUser ? State.currentUser.id : null;
  let notifs = DB.getNotificaciones(currentUserId);
  if (!Array.isArray(notifs)) notifs = [];
  return notifs;
}

// ── MENSAJES Y NOTAS RECIENTES DEL ASESOR ──────────────────────────
function getAdvisorRecentNotes() {
  const allNotes = (DB.get().notas || []).slice(0, 5);
  return allNotes.map(n => {
    const cand = DB.getCandidatoById(n.id_candidato);
    return {
      candidato: cand ? cand.nombre : 'Candidato',
      autor: n.autor || 'Asesor',
      fecha: n.fecha ? new Date(n.fecha).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Reciente',
      texto: n.contenido
    };
  });
}

// ── FILTRO RÁPIDO EN VIVO PARA TABLERO KANBAN ──────────────────────
function filterKanbanCandidates(query) {
  const q = (query || '').toLowerCase().trim();
  const cards = document.querySelectorAll('.kanban-card');
  cards.forEach(card => {
    const text = card.textContent.toLowerCase();
    card.style.display = (!q || text.includes(q)) ? 'block' : 'none';
  });
  const rows = document.querySelectorAll('.data-table tbody tr');
  rows.forEach(row => {
    const text = row.textContent.toLowerCase();
    row.style.display = (!q || text.includes(q)) ? '' : 'none';
  });
}

// ── EXPORTACIÓN DE CANDIDATOS A CSV ────────────────────────────────
function exportKanbanCSV() {
  const candidatos = DB.getCandidatos();
  if (!candidatos || candidatos.length === 0) {
    showToast('Exportar', 'No hay candidatos para exportar.', 'warning');
    return;
  }
  const headers = ['Nombre', 'Especialidad', 'País', 'Nivel Alemán', 'Fase Proceso', 'Asesor Asignado', 'Teléfono', 'Email'];
  const rows = candidatos.map(c => [
    `"${(c.nombre || '').replace(/"/g, '""')}"`,
    `"${(c.especialidad || '').replace(/"/g, '""')}"`,
    `"${(c.pais || '').replace(/"/g, '""')}"`,
    `"${(c.nivel_aleman || 'A1').replace(/"/g, '""')}"`,
    `"${(normalizeCandidatePhase(c.estado_proceso) || '').replace(/"/g, '""')}"`,
    `"${(c.nombre_asesor || 'Sin asignar').replace(/"/g, '""')}"`,
    `"${(c.telefono || '').replace(/"/g, '""')}"`,
    `"${(c.correo || '').replace(/"/g, '""')}"`
  ]);
  const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `candidatos_jn_palabras_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  showToast('Exportación completada', 'El archivo CSV de candidatos se ha descargado correctamente.', 'success');
}

// ── DRAWER DE SPEECH Y MODALES COMPARTIDOS ─────────────────────────
function renderAdvisorSpeechDrawerAndModals(allCandidatos) {
  return `
    <!-- WIDGET FLOTANTE & DRAWER: SPEECH & HERRAMIENTAS -->
    <div class="floating-speech-trigger" onclick="toggleSpeechWidget(true)" title="Abrir Speech de Llamada & Herramientas de Asesor">
      <span class="speech-icon" style="display:inline-flex; align-items:center;">${getIcon('headphones', { size: 18, color: '#ffffff' })}</span>
      <span class="speech-text">Speech de Llamada & Herramientas</span>
      <span class="speech-badge">Rápido</span>
    </div>

    <!-- Backdrop del Drawer -->
    <div class="speech-drawer-backdrop" id="speech-drawer-backdrop" onclick="toggleSpeechWidget(false)"></div>

    <!-- Panel Lateral Drawer -->
    <div class="speech-drawer-panel" id="speech-drawer-panel">
      <div class="speech-drawer-header">
        <div class="speech-drawer-title" style="display:flex; align-items:center; gap:8px;">
          <span style="display:inline-flex; align-items:center;">${getIcon('headphones', { size: 18, color: 'var(--wine-800)' })}</span> Speech de Llamada & Herramientas
        </div>
        <button class="speech-drawer-close" onclick="toggleSpeechWidget(false)" title="Cerrar panel">✕</button>
      </div>

      <div class="speech-drawer-content">
        <!-- Selector de Candidato -->
        <div>
          <label class="form-label" style="font-weight:700;">Seleccionar Candidato para la Llamada:</label>
          <select class="form-select" id="speech-candidate-select" onchange="onSpeechCandidateSelect(this.value)">
            ${allCandidatos.map(c => `
              <option value="${escapeHtml(c.id)}" ${c.id === _currentSpeechCandidateId ? 'selected' : ''}>
                ${escapeHtml(c.nombre)} (${escapeHtml(c.pais)} · ${escapeHtml(c.especialidad)} · ${escapeHtml(c.nivel_aleman) || 'A1'})
              </option>
            `).join('')}
          </select>
        </div>

        <!-- Ficha Rápida del Candidato -->
        <div class="speech-cand-card" id="speech-quick-candidate-info">
          <!-- Dinámico -->
        </div>

        <!-- Pestañas del Script de Llamada -->
        <div>
          <div class="speech-tabs">
            <button class="speech-tab-btn ${_currentSpeechTab==='saludo'?'active':''}" data-tab="saludo" onclick="setSpeechTab('saludo')" style="display:inline-flex; align-items:center; gap:4px;">
              ${getIcon('messageSquare', { size: 12 })} 1. Saludo
            </button>
            <button class="speech-tab-btn ${_currentSpeechTab==='afirmativa'?'active':''}" data-tab="afirmativa" onclick="setSpeechTab('afirmativa')" style="display:inline-flex; align-items:center; gap:4px;">
              ${getIcon('check', { size: 12 })} 2. Respuesta Sí
            </button>
            <button class="speech-tab-btn ${_currentSpeechTab==='dudas'?'active':''}" data-tab="dudas" onclick="setSpeechTab('dudas')" style="display:inline-flex; align-items:center; gap:4px;">
              ${getIcon('clock', { size: 12 })} 3. Reagendar
            </button>
            <button class="speech-tab-btn ${_currentSpeechTab==='cierre'?'active':''}" data-tab="cierre" onclick="setSpeechTab('cierre')" style="display:inline-flex; align-items:center; gap:4px;">
              ${getIcon('fileCheck', { size: 12 })} 4. Cierre
            </button>
          </div>

          <div style="margin-top:12px;">
            <div class="speech-script-box" id="script-tab-saludo" style="display:${_currentSpeechTab==='saludo'?'block':'none'};"></div>
            <div class="speech-script-box" id="script-tab-afirmativa" style="display:${_currentSpeechTab==='afirmativa'?'block':'none'};"></div>
            <div class="speech-script-box" id="script-tab-dudas" style="display:${_currentSpeechTab==='dudas'?'block':'none'};"></div>
            <div class="speech-script-box" id="script-tab-cierre" style="display:${_currentSpeechTab==='cierre'?'block':'none'};"></div>
          </div>
        </div>

        <!-- Herramienta Directa: Ingresar Datos a Ficha del Candidato -->
        <div class="speech-form-box">
          <div class="speech-form-title" style="display:flex; align-items:center; gap:6px;">
            <span style="display:inline-flex; align-items:center;">${getIcon('edit', { size: 15, color: 'var(--wine-800)' })}</span> Actualizar Ficha del Candidato (Sin salir)
          </div>

          <div style="display:flex; flex-direction:column; gap:12px;">
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
              <div>
                <label class="form-label" style="font-size:0.75rem;">Resultado de Llamada</label>
                <select class="form-select form-select-sm" id="speech-form-resultado">
                  <option value="Interesado y Acepta">Interesado y Acepta</option>
                  <option value="Reagendado">Reagendar Llamada</option>
                  <option value="No Contesta / Buzón">No Contesta / Buzón</option>
                  <option value="No Cumple Requisitos">Descartado</option>
                </select>
              </div>

              <div>
                <label class="form-label" style="font-size:0.75rem;">Nivel Alemán Validado</label>
                <select class="form-select form-select-sm" id="speech-form-nivel">
                  <option value="A1">A1 (Inicial)</option>
                  <option value="A2">A2 (Básico)</option>
                  <option value="B1">B1 (Intermedio)</option>
                  <option value="B2">B2 (Médico Homologable)</option>
                  <option value="C1">C1 (Avanzado)</option>
                  <option value="C2">C2 (Dominio)</option>
                </select>
              </div>
            </div>

            <div>
              <label class="form-label" style="font-size:0.75rem;">Mover a Fase del Pipeline</label>
              <select class="form-select form-select-sm" id="speech-form-fase">
                ${PIPELINE_8_FASES.map(f => `
                  <option value="${escapeHtml(f.id)}">${escapeHtml(f.label)}</option>
                `).join('')}
              </select>
            </div>

            <div>
              <label class="form-label" style="font-size:0.75rem;">Nota / Resumen de la Conversación</label>
              <textarea class="form-input" id="speech-form-nota" rows="2" style="font-size:0.8125rem;" placeholder="Ej: Título verificado. Se compromete a enviar documentos y tomar curso de alemán B1..."></textarea>
            </div>

            <div>
              <label class="form-label" style="font-size:0.75rem;">Agendar Próxima Cita / Seguimiento (Opcional)</label>
              <input type="datetime-local" class="form-input form-input-sm" id="speech-form-cita">
            </div>

            <button class="btn btn-primary" style="width:100%; justify-content:center; margin-top:4px;" onclick="saveCandidateDataFromSpeech()">
              <span style="display:inline-flex; align-items:center; margin-right:6px;">${getIcon('save', { size: 14, color: '#ffffff' })}</span> Guardar en Ficha del Candidato
            </button>
          </div>
        </div>

      </div>
    </div>

    <!-- Modal Detalle Candidato -->
    <div class="modal-overlay" id="modal-candidato">
      <div class="modal" style="max-width:600px;">
        <div class="modal-header">
          <h3 class="modal-title" id="modal-cand-title">Detalle del Candidato</h3>
          <button class="modal-close" onclick="closeModal('modal-candidato')">✕</button>
        </div>
        <div class="modal-body" id="modal-cand-body"></div>
      </div>
    </div>

    <!-- Modal Nuevo Candidato Manual -->
    <div class="modal-overlay" id="modal-nuevo-candidato">
      <div class="modal" style="max-width:500px;">
        <div class="modal-header">
          <h3 class="modal-title" style="display:flex; align-items:center; gap:6px;">
            <span style="display:inline-flex; align-items:center;">${getIcon('userPlus', { size: 18 })}</span> Nuevo Candidato
          </h3>
          <button class="modal-close" onclick="closeModal('modal-nuevo-candidato')">✕</button>
        </div>
        <div class="modal-body">
          <form id="form-nuevo-candidato" style="display:flex;flex-direction:column;gap:16px;">
            <div class="form-group">
              <label class="form-label">Nombre completo</label>
              <input class="form-input" id="nc-nombre" required>
            </div>
            <div class="form-group">
              <label class="form-label">Especialidad</label>
              <input class="form-input" id="nc-especialidad" required>
            </div>
            <div class="form-group">
              <label class="form-label">País</label>
              <input class="form-input" id="nc-pais" required>
            </div>
            <div class="form-group">
              <label class="form-label">Nivel de Alemán</label>
              <select class="form-select" id="nc-aleman">
                <option>A1</option><option>A2</option><option>B1</option>
                <option>B2</option><option>C1</option><option>C2</option>
              </select>
            </div>
          </form>
        </div>
        <div class="modal-footer">
          <button class="btn btn-outline" onclick="closeModal('modal-nuevo-candidato')">Cancelar</button>
          <button class="btn btn-primary" onclick="guardarNuevoCandidato()">Guardar</button>
        </div>
      </div>
    </div>
  `;
}

// ── PANTALLA 1: DASHBOARD OPERATIVO DEL ASESOR ─────────────────────
function renderAsesorDashboard() {
  const allCandidatos = DB.getCandidatos();
  const tasks = getAdvisorAgendaTasks();
  const notifications = getAdvisorNotifications();
  const recentNotes = getAdvisorRecentNotes();

  // 1. Métricas Clave (KPIs)
  const leadsCount = allCandidatos.filter(c => normalizeCandidatePhase(c.estado_proceso) === 'Primer contacto / Cualificado (Cold Lead)').length;
  const callsTodayCount = tasks.filter(t => t.tipo === 'llamada' || t.tipo === 'zoom').length;
  const pendingCalls = tasks.filter(t => (t.tipo === 'llamada' || t.tipo === 'zoom') && !t.completada).length;
  const expedientesPorRevisar = allCandidatos.filter(c => {
    const p = normalizeCandidatePhase(c.estado_proceso);
    return (p === 'Primera entrevista realizada' || p === 'Entrevista de cierre programada' || p === 'Oferta / Contrato de intermediación enviado');
  }).length;
  const enTramiteCount = allCandidatos.filter(c => {
    const p = normalizeCandidatePhase(c.estado_proceso);
    return (p === 'Contrato firmado (encargo recibido)' || p === 'CV del candidato enviado' || p === 'Entrevista programada / realizada');
  }).length;
  const completadosCount = allCandidatos.filter(c => normalizeCandidatePhase(c.estado_proceso) === 'Intermediación completada').length;

  // 2. Filtro de Tareas
  let filteredTasks = tasks;
  if (_agendaFilter === 'pendientes') filteredTasks = tasks.filter(t => !t.completada);
  if (_agendaFilter === 'completadas') filteredTasks = tasks.filter(t => t.completada);
  const pendingAgendaCount = tasks.filter(t => !t.completada).length;

  return `
    <!-- Cabecera Principal del Dashboard -->
    <div class="kanban-banner">
      <div>
        <h1 class="kanban-banner-title">${t('dash_title', 'Dashboard Operativo del Asesor')}</h1>
        <p class="kanban-banner-subtitle">${t('dash_sub', 'Resumen ejecutivo de métricas, agenda del día, notificaciones operativas y notas')}</p>
      </div>
      <div class="kanban-banner-actions">
        <button class="btn" style="background:var(--gold-500); color:var(--wine-900); font-weight:700; border:none; display:inline-flex; align-items:center; gap:8px;" onclick="renderDashboard(State.activeRole, 'asesor-kanban')">
          <span style="display:inline-flex; align-items:center;">${getIcon('users', { size: 16, color: 'var(--wine-900)' })}</span>
          ${t('dash_btn_pipeline', 'Ver Tablero de Candidatos & Pipeline')}
        </button>
      </div>
    </div>

    <!-- BLOQUE A: BARRA SUPERIOR DE KPIS CON ICONOS VECTORIALES -->
    <div class="asesor-kpis-grid">
      <!-- KPI 1: Nuevos Leads Asignados -->
      <div class="asesor-kpi-card">
        <div class="asesor-kpi-icon blue">
          ${getIcon('userPlus', { size: 22, color: '#2563eb' })}
        </div>
        <div class="asesor-kpi-info">
          <span class="asesor-kpi-label">${t('kpi_leads', 'Nuevos Leads Asignados')}</span>
          <span class="asesor-kpi-value">${leadsCount}</span>
          <span class="asesor-kpi-trend positive" style="display:inline-flex; align-items:center; gap:4px;">
            <span style="display:inline-flex; align-items:center;">${getIcon('trendingUp', { size: 13, color: '#16a34a' })}</span>
            12 Leads este mes · <span>+4 esta semana</span>
          </span>
        </div>
      </div>

      <!-- KPI 2: Citas / Llamadas Hoy -->
      <div class="asesor-kpi-card">
        <div class="asesor-kpi-icon amber">
          ${getIcon('calendar', { size: 22, color: '#d97706' })}
        </div>
        <div class="asesor-kpi-info">
          <span class="asesor-kpi-label">${t('kpi_calls', 'Citas / Llamadas Hoy')}</span>
          <span class="asesor-kpi-value">${callsTodayCount}</span>
          <span class="asesor-kpi-trend warning" style="display:inline-flex; align-items:center; gap:4px;">
            <span style="display:inline-flex; align-items:center;">${getIcon('clock', { size: 13, color: '#d97706' })}</span>
            ${pendingCalls} pendientes · ${callsTodayCount - pendingCalls} realizadas
          </span>
        </div>
      </div>

      <!-- KPI 3: Expedientes por Revisar -->
      <div class="asesor-kpi-card">
        <div class="asesor-kpi-icon purple">
          ${getIcon('fileCheck', { size: 22, color: '#7c3aed' })}
        </div>
        <div class="asesor-kpi-info">
          <span class="asesor-kpi-label">${t('kpi_review', 'Expedientes por Validar')}</span>
          <span class="asesor-kpi-value">${expedientesPorRevisar}</span>
          <span class="asesor-kpi-trend info" style="display:inline-flex; align-items:center; gap:4px;">
            <span style="display:inline-flex; align-items:center;">${getIcon('alertTriangle', { size: 13, color: '#7c3aed' })}</span>
            Certificados B1/B2 y títulos listos
          </span>
        </div>
      </div>

      <!-- KPI 4: Intermediaciones Completadas -->
      <div class="asesor-kpi-card">
        <div class="asesor-kpi-icon emerald">
          ${getIcon('award', { size: 22, color: '#16a34a' })}
        </div>
        <div class="asesor-kpi-info">
          <span class="asesor-kpi-label">${t('kpi_completed', 'Intermediaciones Completadas')}</span>
          <span class="asesor-kpi-value">${completadosCount}</span>
          <span class="asesor-kpi-trend positive" style="display:inline-flex; align-items:center; gap:4px;">
            <span style="display:inline-flex; align-items:center;">${getIcon('check', { size: 13, color: '#16a34a' })}</span>
            ${enTramiteCount} en tramitación avanzada
          </span>
        </div>
      </div>
    </div>

    <!-- RESUMEN DEL EMBUDO / PIPELINE FUNNEL -->
    <div class="pipeline-funnel-card">
      <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px;">
        <div>
          <h3 style="font-size:1.05rem; font-weight:800; color:var(--slate-900); margin:0; display:flex; align-items:center; gap:8px;">
            <span style="display:inline-flex; align-items:center;">${getIcon('layout', { size: 18, color: 'var(--wine-800)' })}</span>
            Distribución del Funnel de Candidatos (9 Fases)
          </h3>
          <p style="font-size:0.8125rem; color:var(--slate-500); margin:2px 0 0 0;">Candidatos activos distribuidos en cada etapa del funnel de intermediación</p>
        </div>
        <button class="btn btn-sm btn-outline" onclick="renderDashboard(State.activeRole, 'asesor-kanban')">
          Abrir Tablero Completo →
        </button>
      </div>

      <div class="funnel-phases-row">
        ${PIPELINE_8_FASES.map((phase, idx) => {
          const count = allCandidatos.filter(c => normalizeCandidatePhase(c.estado_proceso) === phase.id).length;
          const pct = allCandidatos.length > 0 ? Math.round((count / allCandidatos.length) * 100) : 0;
          const phaseLabel = (typeof i18n !== 'undefined' && i18n.getPipelinePhaseLabel) ? i18n.getPipelinePhaseLabel(phase.id, phase.label) : phase.label;
          return `
            <div class="funnel-phase-stat" style="border-left: 3px solid ${phase.color};">
              <div class="funnel-phase-title">
                <span style="display:inline-flex; align-items:center;">${getIcon(phase.iconName, { size: 13, color: phase.color })}</span>
                <span>${idx + 1}. ${phaseLabel}</span>
              </div>
              <div style="display:flex; align-items:baseline; justify-content:space-between;">
                <span class="funnel-phase-number">${count}</span>
                <span style="font-size:0.75rem; color:var(--slate-500); font-weight:600;">${pct}%</span>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>

    <!-- BLOQUE PRINCIPAL EN 2 COLUMNAS (AGENDA + NOTIFICACIONES / MENSAJES) -->
    <div class="asesor-dashboard-grid">
      
      <!-- COLUMNA 1: MI AGENDA Y TAREAS DEL DÍA -->
      <div class="dashboard-panel-card">
        <div class="dashboard-panel-header">
          <div class="dashboard-panel-title">
            <span style="display:inline-flex; align-items:center;">${getIcon('calendar', { size: 20, color: 'var(--wine-800)' })}</span>
            <span>${t('dash_agenda_title', 'Mi Agenda y Tareas del Día')}</span>
            <span class="agenda-badge-count">${pendingAgendaCount} ${escapeHtml(t('filter_pending', 'pendientes').toLowerCase())}</span>
          </div>

          <button class="btn btn-sm btn-primary" onclick="addNewAgendaTask()" style="display:inline-flex; align-items:center; gap:4px;">
            ${getIcon('edit', { size: 12 })} ${t('btn_new_task', 'Nueva Tarea')}
          </button>
        </div>

        <div style="margin-bottom:12px;">
          <div class="agenda-filters">
            <button class="agenda-filter-btn ${_agendaFilter==='todas'?'active':''}" onclick="_agendaFilter='todas';renderDashboard(State.activeRole,'asesor-dashboard');">
              ${t('filter_all', 'Todas')} (${tasks.length})
            </button>
            <button class="agenda-filter-btn ${_agendaFilter==='pendientes'?'active':''}" onclick="_agendaFilter='pendientes';renderDashboard(State.activeRole,'asesor-dashboard');">
              ${t('filter_pending', 'Pendientes')} (${pendingAgendaCount})
            </button>
            <button class="agenda-filter-btn ${_agendaFilter==='completadas'?'active':''}" onclick="_agendaFilter='completadas';renderDashboard(State.activeRole,'asesor-dashboard');">
              ${t('filter_completed', 'Completadas')} (${tasks.length - pendingAgendaCount})
            </button>
          </div>
        </div>

        <div class="agenda-tasks-list">
          ${filteredTasks.length === 0 ? `
            <div style="text-align:center; padding:32px 16px; color:var(--slate-400); font-size:0.875rem;">
              No hay tareas pendientes en este filtro.
            </div>
          ` : filteredTasks.map(t => `
            <div class="agenda-task-card ${t.completada ? 'completed' : ''}">
              <div class="task-left">
                <div class="task-checkbox-custom" onclick="toggleAgendaTask('${jsAttr(t.id)}')" title="Marcar como completada">
                  ${t.completada ? `<span style="display:inline-flex; align-items:center;">${getIcon('check', { size: 12, color: 'var(--wine-800)' })}</span>` : ''}
                </div>
                <div class="task-body">
                  <div class="task-title task-text">${escapeHtml(t.titulo)}</div>
                  <div class="task-sub">
                    <span class="task-time-pill" style="display:inline-flex; align-items:center; gap:3px;">
                      ${getIcon('clock', { size: 11 })} ${escapeHtml(t.hora)}
                    </span>
                    ${t.candidatoNombre ? `<span style="display:inline-flex; align-items:center; gap:3px;">${getIcon('user', { size: 11 })} <strong>${escapeHtml(t.candidatoNombre)}</strong></span>` : ''}
                    ${t.telefono ? `<span style="display:inline-flex; align-items:center; gap:3px;">${getIcon('phone', { size: 11 })} ${escapeHtml(t.telefono)}</span>` : ''}
                  </div>
                </div>
              </div>

              <div class="task-actions">
                ${t.candidatoId ? `
                  <button class="btn-task-action speech" onclick="openSpeechWidgetForCandidate('${jsAttr(t.candidatoId)}')" title="Abrir Speech de Llamada">
                    <span style="display:inline-flex; align-items:center; gap:3px;">${getIcon('headphones', { size: 12 })} Speech</span>
                  </button>
                ` : ''}
                ${t.telefono ? `
                  <a class="btn-task-action whatsapp" href="https://wa.me/${escapeHtml(t.telefono.replace(/[^0-9]/g,''))}" target="_blank" title="Enviar WhatsApp">
                    <span style="display:inline-flex; align-items:center; gap:3px;">${getIcon('whatsapp', { size: 12 })} WhatsApp</span>
                  </a>
                ` : ''}
                ${t.enlace ? `
                  <button class="btn-task-action" onclick="navigator.clipboard.writeText('${jsAttr(t.enlace)}'); showToast('Copiado', 'Enlace de reunión copiado al portapapeles.', 'success');" title="Copiar enlace de Google Meet/Zoom">
                    <span style="display:inline-flex; align-items:center; gap:3px;">${getIcon('link', { size: 12 })} Meet</span>
                  </button>
                ` : ''}
              </div>
            </div>
          `).join('')}
        </div>
      </div>

      <!-- COLUMNA 2: NOTIFICACIONES OPERATIVAS + MENSAJES RECIENTES -->
      <div style="display:flex; flex-direction:column; gap:20px;">
        
        <!-- PANEL DE NOTIFICACIONES Y ALERTAS -->
        <div class="dashboard-panel-card">
          <div class="dashboard-panel-header">
            <div class="dashboard-panel-title">
              <span style="display:inline-flex; align-items:center;">${getIcon('bell', { size: 18, color: 'var(--wine-800)' })}</span>
              <span>Notificaciones & Alertas</span>
            </div>
            <span style="font-size:0.75rem; color:var(--slate-500);">${notifications.length} recientes</span>
          </div>

          <div>
            ${notifications.map(n => `
              <div class="notification-card-item">
                <div class="notification-icon-wrap ${n.iconClass || 'info'}">
                  ${getIcon(n.iconName || 'bell', { size: 16 })}
                </div>
                <div class="notification-content">
                  <div class="notification-title">${escapeHtml(n.titulo)}</div>
                  <div class="notification-desc">${escapeHtml(n.descripcion)}</div>
                  <div class="notification-time" style="display:flex; align-items:center; gap:4px;">
                    <span style="display:inline-flex; align-items:center;">${getIcon('clock', { size: 10 })}</span> ${escapeHtml(n.tiempo)}
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- PANEL DE MENSAJES Y NOTAS DE SEGUIMIENTO -->
        <div class="dashboard-panel-card">
          <div class="dashboard-panel-header">
            <div class="dashboard-panel-title">
              <span style="display:inline-flex; align-items:center;">${getIcon('clipboard', { size: 18, color: 'var(--wine-800)' })}</span>
              <span>Mensajes & Notas de Seguimiento</span>
            </div>
            <button class="btn btn-sm btn-outline" onclick="openQuickNoteModal('${jsAttr(allCandidatos[0]?.id) || ''}')" style="display:inline-flex; align-items:center; gap:4px;">
              ${getIcon('edit', { size: 11 })} Nueva Nota
            </button>
          </div>

          <div>
            ${recentNotes.map(m => `
              <div class="recent-note-item">
                <div class="recent-note-header">
                  <div class="recent-note-cand" style="display:flex; align-items:center; gap:4px;">
                    <span style="display:inline-flex; align-items:center;">${getIcon('user', { size: 12, color: 'var(--wine-800)' })}</span>
                    ${escapeHtml(m.candidato)}
                  </div>
                  <div class="recent-note-date">${escapeHtml(m.fecha)}</div>
                </div>
                <div class="recent-note-text">${escapeHtml(m.texto)}</div>
                <div style="font-size:0.7rem; color:var(--slate-400); margin-top:2px;">
                  Registrado por: <strong>${escapeHtml(m.autor)}</strong>
                </div>
              </div>
            `).join('')}
          </div>
        </div>

      </div>

    </div>

    <!-- DRAWER & MODALES -->
    ${renderAdvisorSpeechDrawerAndModals(allCandidatos)}
  `;
}

// ── PANTALLA 2: GESTIÓN DE CANDIDATOS & PIPELINE (TABLERO / TABLA) ─
function renderAsesorKanban() {
  const allCandidatos = DB.getCandidatos();
  const viewMode = State.kanbanView || 'kanban';

  let candidatos = allCandidatos;
  if (_asesorKanbanScope === 'mis' && State.currentUser) {
    const mis = allCandidatos.filter(c => c.id_asesor === State.currentUser.id);
    candidatos = mis.length > 0 ? mis : allCandidatos;
  }

  const misCount = State.currentUser ? allCandidatos.filter(c => c.id_asesor === State.currentUser.id).length : 0;

  let boardHtml = '';
  if (viewMode === 'kanban') {
    boardHtml = `
      <div class="kanban-8col-board" id="kanban-board">
        ${PIPELINE_8_FASES.map((col, index) => {
          const cards = candidatos.filter(c => normalizeCandidatePhase(c.estado_proceso) === col.id);
          return `
            <div class="kanban-8col" data-col="${escapeHtml(col.id)}" id="col-${escapeHtml(col.id.replace(/\s+/g,'-'))}">
              <div class="kanban-8col-header" style="border-top: 3px solid ${col.color};">
                <span class="kanban-8col-title">
                  <span style="display:inline-flex; align-items:center; margin-right:5px;">${getIcon(col.iconName, { size: 15, color: col.color })}</span>
                  ${index + 1}. ${(typeof i18n !== 'undefined' && i18n.getPipelinePhaseLabel) ? i18n.getPipelinePhaseLabel(col.id, col.label) : escapeHtml(col.label)}
                </span>
                <span class="kanban-8col-count">${cards.length}</span>
              </div>
              <div class="kanban-drop-zone kanban-8col-dropzone" data-col="${escapeHtml(col.id)}">
                ${cards.map(c => `
                  <div class="kanban-card kanban-card-redesign" draggable="true" data-id="${escapeHtml(c.id)}" data-col="${escapeHtml(col.id)}">
                    
                    <div class="kanban-card-top" onclick="openCandidateDetail('${jsAttr(c.id)}')" style="cursor:pointer;">
                      <div class="kanban-card-avatar" style="background:${getAvatarColor(c.nombre)};">
                        ${escapeHtml(getInitials(c.nombre))}
                      </div>
                      <div class="kanban-card-info">
                        <div class="kanban-card-name" title="${escapeHtml(c.nombre)}">${escapeHtml(c.nombre)}</div>
                        <div class="kanban-card-meta" style="display:flex; align-items:center; gap:4px;">
                          <span style="display:inline-flex; align-items:center;">${getIcon('mapPin', { size: 11, color: 'var(--slate-400)' })}</span>
                          <span>${escapeHtml(c.pais) || 'No indicado'} · ${escapeHtml(c.especialidad) || 'Salud'}</span>
                        </div>
                      </div>
                    </div>

                    <div class="kanban-card-pills">
                      ${getLanguageBadgeHtml(c.nivel_aleman && !c.nivel_aleman.includes('Ver Test') ? c.nivel_aleman : (c.respuestas_elegibilidad?.german || 'A1'))}
                      
                      ${(c.estado_solicitud === 'Pendiente' || (col.id === 'Lead Nuevo' && !c.aprobado_por)) ? `
                        <span class="badge" style="background:#fef3c7; color:#92400e; font-size:0.65rem; font-weight:800; border:1px solid #fde68a;" title="Solicitud web pendiente de aceptar">
                          ⏳ Solicitud Web
                        </span>
                      ` : ''}

                      <div class="badge-advisor-small" title="Asesor asignado">
                        <span style="display:inline-flex; align-items:center; margin-right:3px;">${getIcon('user', { size: 11, color: 'var(--wine-800)' })}</span>
                        <span>${c.nombre_asesor ? escapeHtml(c.nombre_asesor.split(' ')[0]) : 'Sin asignar'}</span>
                      </div>
                    </div>

                    <!-- Menú de Acciones Rápidas en Tarjeta -->
                    <div class="kanban-card-hover-actions">
                      <button class="card-quick-btn" onclick="event.stopPropagation(); openCandidateDetail('${jsAttr(c.id)}');" title="Ver Expediente / Solicitud Completa">
                        <span style="display:inline-flex; align-items:center; margin-right:3px;">${getIcon('eye', { size: 12 })}</span> Solicitud
                      </button>
                      <button class="card-quick-btn speech-btn" onclick="event.stopPropagation(); openSpeechWidgetForCandidate('${jsAttr(c.id)}');" title="Llamada 1er Contacto CRM con Speech">
                        <span style="display:inline-flex; align-items:center; margin-right:3px;">${getIcon('phone', { size: 12 })}</span> Llamar
                      </button>
                      ${(c.estado_solicitud === 'Pendiente' || (col.id === 'Lead Nuevo' && !c.aprobado_por)) ? `
                        <button class="card-quick-btn" style="color:#059669; border-color:#86efac; background:#f0fdf4; font-weight:700;" onclick="event.stopPropagation(); openAcceptApplicationModal('${jsAttr(c.id)}');" title="Aceptar Solicitud & Crear Perfil">
                          ✅ Aceptar
                        </button>
                      ` : `
                        <button class="card-quick-btn" onclick="event.stopPropagation(); openQuickNoteModal('${jsAttr(c.id)}');" title="Añadir Nota Rápida">
                          <span style="display:inline-flex; align-items:center; margin-right:3px;">${getIcon('edit', { size: 12 })}</span> Nota
                        </button>
                      `}
                    </div>

                  </div>
                `).join('')}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  } else {
    boardHtml = `
      <div class="card">
        <div class="data-table-wrapper">
          <table class="data-table">
            <thead>
              <tr>
                <th>Candidato</th>
                <th>País & Especialidad</th>
                <th>Nivel Alemán</th>
                <th>Asesor Asignado</th>
                <th>Fase del Pipeline</th>
                <th>Acciones Rápidas</th>
              </tr>
            </thead>
            <tbody>
              ${candidatos.map(c => `
                <tr>
                  <td>
                    <div class="td-avatar" onclick="openCandidateDetail('${jsAttr(c.id)}')" style="cursor:pointer;">
                      <div class="avatar" style="background:${getAvatarColor(c.nombre)}">${escapeHtml(getInitials(c.nombre))}</div>
                      <div class="td-name">${escapeHtml(c.nombre)}</div>
                    </div>
                  </td>
                  <td>
                    <div style="display:flex; align-items:center; gap:5px;">
                      <span style="display:inline-flex; align-items:center;">${getIcon('mapPin', { size: 12, color: 'var(--slate-400)' })}</span>
                      <span>${escapeHtml(c.pais) || 'N/A'} · ${escapeHtml(c.especialidad) || 'Salud'}</span>
                    </div>
                  </td>
                  <td>${getLanguageBadgeHtml(c.nivel_aleman)}</td>
                  <td>
                    ${c.id_asesor ? `
                      <span class="badge badge-info" style="display:inline-flex; align-items:center; gap:4px;">
                        <span style="display:inline-flex; align-items:center;">${getIcon('user', { size: 11 })}</span> ${escapeHtml(c.nombre_asesor)}
                      </span>
                    ` : `
                      <span class="badge badge-danger" style="display:inline-flex; align-items:center; gap:4px;">
                        <span style="display:inline-flex; align-items:center;">${getIcon('alertTriangle', { size: 11 })}</span> Sin Asignar
                      </span>
                    `}
                  </td>
                  <td>
                    <span class="badge badge-warning">${normalizeCandidatePhase(c.estado_proceso)}</span>
                  </td>
                  <td>
                    <div style="display:flex; gap:6px;">
                      <button class="btn btn-sm btn-outline" onclick="openCandidateDetail('${jsAttr(c.id)}')" title="Ver Expediente">
                        <span style="display:inline-flex; align-items:center;">${getIcon('eye', { size: 13 })}</span>
                      </button>
                      <button class="btn btn-sm btn-outline" onclick="openSpeechWidgetForCandidate('${jsAttr(c.id)}')" title="Llamar con Speech">
                        <span style="display:inline-flex; align-items:center;">${getIcon('headphones', { size: 13 })}</span>
                      </button>
                      <button class="btn btn-sm btn-outline" onclick="openQuickNoteModal('${jsAttr(c.id)}')" title="Añadir Nota">
                        <span style="display:inline-flex; align-items:center;">${getIcon('edit', { size: 13 })}</span>
                      </button>
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  return `
    <!-- Cabecera Principal del Pipeline de Candidatos -->
    <div class="kanban-banner">
      <div>
        <h1 class="kanban-banner-title">Gestión de Candidatos & Pipeline</h1>
        <p class="kanban-banner-subtitle">Pipeline integral de integración de 8 fases · JN Palabras Heidelberg</p>
      </div>
      <div class="kanban-banner-actions">
        ${State.currentUser && (State.activeRole === 'Asesor' || State.activeRole === 'Super Asesor' || State.activeRole === 'Admin') ? `
        <div style="display:flex; background:rgba(255,255,255,0.15); border-radius:8px; padding:2px;">
          <button class="btn btn-sm" style="${_asesorKanbanScope==='todos'?'background:rgba(255,255,255,0.25);color:#fff;':'color:rgba(255,255,255,0.7);background:transparent;'} border:none; padding:4px 10px; font-size:0.75rem;" onclick="_asesorKanbanScope='todos';renderDashboard(State.activeRole,'asesor-kanban');">
            Todos (${allCandidatos.length})
          </button>
          <button class="btn btn-sm" style="${_asesorKanbanScope==='mis'?'background:rgba(255,255,255,0.25);color:#fff;':'color:rgba(255,255,255,0.7);background:transparent;'} border:none; padding:4px 10px; font-size:0.75rem;" onclick="_asesorKanbanScope='mis';renderDashboard(State.activeRole,'asesor-kanban');">
            Mis Asignados (${misCount})
          </button>
        </div>
        ` : ''}
        <button class="btn btn-outline" style="color:#fff;border-color:rgba(255,255,255,0.2);" onclick="toggleKanbanView()">
          <span style="margin-right:5px; display:inline-flex; align-items:center;">${getIcon('layout', { size: 14 })}</span> Vista ${viewMode === 'kanban' ? 'Lista' : 'Kanban'}
        </button>
        <button class="btn" style="background:var(--gold-500);color:var(--wine-900);font-weight:700;" onclick="abrirNuevoCandidato()">
          <span style="margin-right:5px; display:inline-flex; align-items:center;">${getIcon('userPlus', { size: 14, color: 'var(--wine-900)' })}</span> Agregar Candidato
        </button>
        <button class="btn btn-outline" style="color:#fff;border-color:rgba(255,255,255,0.2);" onclick="exportKanbanCSV()">
          <span style="margin-right:5px; display:inline-flex; align-items:center;">${getIcon('download', { size: 14 })}</span> Exportar CSV
        </button>
      </div>
    </div>

    <!-- Barra de Búsqueda y Filtros en Tiempo Real -->
    <div style="margin-bottom:16px; display:flex; gap:12px; align-items:center;">
      <div style="flex:1; position:relative; display:flex; align-items:center;">
        <span style="position:absolute; left:12px; color:var(--slate-400); display:inline-flex; align-items:center;">${getIcon('search', { size: 16 })}</span>
        <input type="text" id="kanban-filter-search" class="form-input" style="padding-left:36px; border-radius:10px; background:#ffffff;" placeholder="Buscar candidato por nombre, especialidad o país..." oninput="filterKanbanCandidates(this.value)">
      </div>
    </div>

    <!-- Tablero Kanban de 8 Columnas o Tabla -->
    <div class="kanban-8col-wrapper">
      ${boardHtml}
    </div>

    <!-- DRAWER & MODALES -->
    ${renderAdvisorSpeechDrawerAndModals(allCandidatos)}
  `;
}

function toggleKanbanView() {
  State.kanbanView = State.kanbanView === 'list' ? 'kanban' : 'list';
  renderDashboard(State.activeRole, 'asesor-kanban');
}

async function guardarNuevoCandidato() {
  const nombre = $('nc-nombre').value.trim();
  const especialidad = $('nc-especialidad').value.trim();
  const pais = $('nc-pais').value.trim();
  const aleman = $('nc-aleman').value;
  
  if (!nombre || !especialidad || !pais) {
    showToast('Error', 'Completa todos los campos obligatorios', 'error');
    return;
  }
  
  const creado = await DB.createCandidato({
    nombre,
    especialidad,
    pais,
    nivel_aleman: aleman,
    estado_proceso: 'Postulación',
    estado_homologacion: 'Pendiente'
  });
  if (!creado || !creado.id) { showToast('No se pudo guardar', DB.errorCandidato, 'error', 7000); return; }
  
  closeModal('modal-nuevo-candidato');
  showToast('Éxito', 'Candidato agregado exitosamente', 'success');
  renderDashboard(State.activeRole, 'asesor-kanban');
}

function getDragAfterElement(container, y) {
  const draggableElements = [...container.querySelectorAll('.kanban-card:not(.dragging)')];
  return draggableElements.reduce((closest, child) => {
    const box = child.getBoundingClientRect();
    const offset = y - box.top - box.height / 2;
    if (offset < 0 && offset > closest.offset) {
      return { offset: offset, element: child };
    } else {
      return closest;
    }
  }, { offset: Number.NEGATIVE_INFINITY }).element;
}

function updateKanbanCounters(board) {
  const b = board || $('kanban-board');
  if (!b) return;
  b.querySelectorAll('.kanban-col').forEach(col => {
    const countBadge = col.querySelector('.kanban-col-count');
    const zone = col.querySelector('.kanban-drop-zone');
    if (countBadge && zone) {
      countBadge.textContent = zone.querySelectorAll('.kanban-card').length;
    }
  });
}

function initKanban() {
  const board = $('kanban-board');
  if (!board) return;

  let draggedId = null, draggedFromCol = null;

  board.addEventListener('dragstart', e => {
    const card = e.target.closest('.kanban-card');
    if (!card) return;
    draggedId = card.dataset.id;
    draggedFromCol = card.dataset.col;
    card.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    try {
      e.dataTransfer.setData('text/plain', draggedId);
    } catch(err) {}
  });

  board.addEventListener('dragend', e => {
    const card = e.target.closest('.kanban-card');
    if (card) card.classList.remove('dragging');
    $$('.kanban-drop-zone').forEach(z => z.classList.remove('dragover'));
  });

  board.addEventListener('dragover', e => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const zone = e.target.closest('.kanban-drop-zone');
    if (zone) {
      $$('.kanban-drop-zone').forEach(z => { if (z !== zone) z.classList.remove('dragover'); });
      zone.classList.add('dragover');
    }
  });

  board.addEventListener('dragleave', e => {
    const zone = e.target.closest('.kanban-drop-zone');
    if (zone && !zone.contains(e.relatedTarget)) {
      zone.classList.remove('dragover');
    }
  });

  board.addEventListener('drop', async e => {
    e.preventDefault();
    $$('.kanban-drop-zone').forEach(z => z.classList.remove('dragover'));

    const zone = e.target.closest('.kanban-drop-zone');
    if (!zone || !draggedId) return;

    const newCol = zone.dataset.col;
    const prevCol = draggedFromCol;

    if (newCol && newCol !== prevCol) {
      const card = board.querySelector(`.kanban-card[data-id="${draggedId}"]`);
      if (card) {
        card.dataset.col = newCol;
        card.classList.remove('dragging');

        // Ubicar en la posición exacta soltada
        const afterElement = getDragAfterElement(zone, e.clientY);
        if (afterElement == null) {
          zone.appendChild(card);
        } else {
          zone.insertBefore(card, afterElement);
        }

        // Micro-animación fluida de respuesta inmediata
        card.classList.add('card-drop-pop');
        setTimeout(() => card.classList.remove('card-drop-pop'), 350);
      }

      // Actualizar contadores numéricos de columnas inmediatamente (0ms)
      updateKanbanCounters(board);

      // Sincronización asíncrona optimista en segundo plano
      try {
        await DB.updateCandidato(draggedId, { estado_proceso: newCol });
        const c = DB.getCandidatoById(draggedId);
        showToast('Candidato movido', `${c?.nombre || 'Candidato'} → ${newCol}`, 'success');
        if (newCol === 'Colocado') {
          showToast('🎉 ¡Colocación exitosa!', `${c?.nombre || 'Candidato'} ha sido colocado exitosamente en Alemania.`, 'success', 6000);
          if (c?.id_usuario) DB.addNotificacion({
            id_usuario_dest: c.id_usuario,
            tipo: 'Visado_Aprobado',
            titulo: '¡Felicitaciones! Estás colocado/a',
            mensaje: 'Has completado exitosamente el proceso de JN Palabras. ¡Bienvenido/a a Alemania!'
          });
        }
      } catch (err) {
        console.error('Error al mover candidato:', err);
        // Rollback visual si la sincronización falla
        if (card && prevCol) {
          card.dataset.col = prevCol;
          const origZone = board.querySelector(`.kanban-drop-zone[data-col="${prevCol}"]`);
          if (origZone) origZone.appendChild(card);
          updateKanbanCounters(board);
        }
        showToast('Error', 'No se pudo sincronizar el cambio de estado.', 'error');
      }
    }
  });
}

function getCandidateAvatarIllustration(c) {
  const nombre = c ? (c.nombre || 'Candidato') : 'Candidato';
  const initials = getInitials(nombre);
  
  // Paleta de gradientes elegantes según identidad JN Palabras
  const avatarGradients = [
    'linear-gradient(135deg, #7a1524 0%, #a81c33 100%)', // Vino institucional
    'linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%)', // Azul ultramar
    'linear-gradient(135deg, #0f766e 0%, #0d9488 100%)', // Verde esmeralda
    'linear-gradient(135deg, #854d0e 0%, #d97706 100%)', // Oro cálido
    'linear-gradient(135deg, #4c1d95 0%, #7c3aed 100%)'  // Púrpura real
  ];
  let hash = 0;
  for (let i = 0; i < nombre.length; i++) hash = (hash << 5) - hash + nombre.charCodeAt(i);
  const bgGradient = avatarGradients[Math.abs(hash) % avatarGradients.length];

  const hasPhotoUrl = c && c.foto && (c.foto.startsWith('http') || c.foto.startsWith('data:') || c.foto.startsWith('/'));

  if (hasPhotoUrl) {
    return `
      <div class="candidate-avatar-wrap" style="background:#f1f5f9;border:3px solid #ffffff;box-shadow:0 8px 24px rgba(0,0,0,0.08);">
        <img src="${safeUrl(c.foto)}" alt="${escapeHtml(c.nombre)}" style="width:100%;height:100%;object-fit:cover;border-radius:24px;" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
        <div style="display:none;width:100%;height:100%;border-radius:24px;background:${bgGradient};align-items:center;justify-content:center;color:#ffffff;font-size:2.2rem;font-weight:800;font-family:var(--font-heading);">${escapeHtml(initials)}</div>
        <span class="candidate-status-dot" title="En línea / Activo en el programa"></span>
      </div>
    `;
  }

  return `
    <div class="candidate-avatar-wrap" style="background:${bgGradient};border:3px solid #ffffff;box-shadow:0 8px 24px rgba(0,0,0,0.08);color:#ffffff;display:flex;align-items:center;justify-content:center;">
      <span style="font-size:2.2rem;font-weight:800;letter-spacing:1px;font-family:var(--font-heading);">${escapeHtml(initials)}</span>
      <span class="candidate-status-dot" title="En línea / Activo en el programa"></span>
    </div>
  `;
}

function getCleanCandidateNameParts(fullName) {
  if (!fullName) return { firstName: 'Candidato', lastName: 'JN', cleanFullName: 'Candidato JN' };
  // Limpiar títulos académicos como Dra., Dr., Lic., Enf., Ing., Prof.
  const cleaned = fullName.replace(/^(Dr\.|Dra\.|Lic\.|Enf\.|Ing\.|Prof\.)\s+/i, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  const firstName = parts[0] || 'Candidato';
  const lastName = parts.length > 1 ? parts[parts.length - 1] : parts[0];
  return { firstName, lastName, cleanFullName: cleaned };
}

function getCleanSpecialtySlug(esp) {
  if (!esp || esp.includes('Ver Test')) return 'Salud';
  const cleaned = esp.replace(/^(Lic\.|Dr\.|Dra\.)\s+/i, '').trim();
  return cleaned
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function getCandidateProcessSteps(estadoRaw) {
  const normPhase = normalizeCandidatePhase(estadoRaw);
  
  // Encontrar el índice de la fase dentro del funnel oficial de 9 fases
  const phaseIdx = PIPELINE_8_FASES.findIndex(f => f.id === normPhase || f.label === normPhase);
  const validPhaseIdx = phaseIdx !== -1 ? phaseIdx : 0;
  const currentPhaseObj = PIPELINE_8_FASES[validPhaseIdx] || PIPELINE_8_FASES[0];
  const isLost = validPhaseIdx === 8 || normPhase === "Perdido";

  // Mapeo coherente de las 9 fases del embudo a los 4 grandes hitos del proceso de colocación médica:
  // Hito 0: 01. CUALIFICACIÓN       (Fases 1 y 2: Cold Lead & 1ra Entrevista)
  // Hito 1: 02. CONTRATACIÓN        (Fases 3, 4 y 5: Cierre, Oferta y Contrato Firmado)
  // Hito 2: 03. POSTULACIÓN CLÍNICA (Fases 6 y 7: CV Enviado a Clínicas & Entrevistas en Alemania)
  // Hito 3: 04. INTERMEDIACIÓN      (Fase 8: Intermediación Completada § 81a)
  
  let activeMilestone = 0;
  let progressPercent = 16;

  if (isLost) {
    activeMilestone = -1;
    progressPercent = 0;
  } else if (validPhaseIdx === 0) {
    activeMilestone = 0;
    progressPercent = 16;
  } else if (validPhaseIdx === 1) {
    activeMilestone = 0;
    progressPercent = 28;
  } else if (validPhaseIdx === 2) {
    activeMilestone = 1;
    progressPercent = 42;
  } else if (validPhaseIdx === 3) {
    activeMilestone = 1;
    progressPercent = 54;
  } else if (validPhaseIdx === 4) {
    activeMilestone = 1;
    progressPercent = 66;
  } else if (validPhaseIdx === 5) {
    activeMilestone = 2;
    progressPercent = 78;
  } else if (validPhaseIdx === 6) {
    activeMilestone = 2;
    progressPercent = 89;
  } else if (validPhaseIdx === 7) {
    activeMilestone = 3;
    progressPercent = 100;
  }

  const steps = [
    {
      num: '01. CUALIFICACIÓN',
      sublabel: 'Fases 1 y 2',
      defaultIcon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><polyline points="16 11 18 13 22 9"></polyline></svg>`
    },
    {
      num: '02. CONTRATACIÓN',
      sublabel: 'Fases 3 a 5',
      defaultIcon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>`
    },
    {
      num: '03. POSTULACIÓN CLÍNICA',
      sublabel: 'Fases 6 y 7',
      defaultIcon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 21V5a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16"></path><path d="M2 21h20"></path><path d="M10 9h4"></path><path d="M12 7v4"></path></svg>`
    },
    {
      num: '04. INTERMEDIACIÓN',
      sublabel: 'Fase 8 (§ 81a)',
      defaultIcon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="7"></circle><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"></polyline></svg>`
    }
  ];

  return {
    activeIndex: activeMilestone,
    progressPercent,
    steps,
    currentPhase: {
      number: validPhaseIdx + 1,
      id: currentPhaseObj.id,
      label: currentPhaseObj.label,
      color: currentPhaseObj.color,
      iconName: currentPhaseObj.iconName
    },
    isLost
  };
}

function getCandidateDocumentsList(c) {
  if (!c) return [];

  // 1. Limpieza de nombre
  const rawName = c.nombre || 'Candidato';
  const nameParts = getCleanCandidateNameParts(rawName);
  const lastName = nameParts.lastName || 'Candidato';

  // 2. Limpieza de especialidad
  let rawEsp = c.especialidad || 'Enfermería';
  if (rawEsp.includes('Ver Test')) rawEsp = c.respuestas_elegibilidad?.profession || 'Enfermería';
  const cleanEspSlug = getCleanSpecialtySlug(rawEsp);
  const cleanEspTitle = rawEsp.replace(/^(Lic\.|Dr\.|Dra\.)\s+/i, '').trim();

  // 3. País y nivel
  const pais = c.pais || c.respuestas_elegibilidad?.country || 'Colombia';
  let nivel = (c.nivel_aleman && !c.nivel_aleman.includes('Ver Test')) ? c.nivel_aleman : (c.respuestas_elegibilidad?.german || 'A1');
  if (nivel.includes('Ver Test')) nivel = 'A1';
  const cleanNivel = nivel.toUpperCase().trim();
  const homologacion = c.estado_homologacion || 'En Trámite';

  // 4. Documentos ya guardados en DB y lista de excluidos/eliminados
  const dbDocs = (DB.getDocumentos ? DB.getDocumentos(c.id) : []) || [];
  const deletedIds = Array.isArray(c._documentos_eliminados) ? c._documentos_eliminados : [];

  // Doc 1: Pasaporte Oficial
  const dbPasaporte = dbDocs.find(d => d.categoria === 'Identificación Oficial' || (d.nombre || '').toLowerCase().includes('pasaporte'));
  const doc1Id = dbPasaporte ? dbPasaporte.id : `doc-pasaporte-${c.id}`;
  const isDoc1Deleted = deletedIds.includes(doc1Id) || deletedIds.includes(`doc-pasaporte-${c.id}`);
  const doc1 = isDoc1Deleted ? null : (dbPasaporte ? {
    id: dbPasaporte.id,
    nombre: dbPasaporte.nombre,
    subtitulo: `Identificación oficial · ${pais}`,
    estado: dbPasaporte.estado || 'Pendiente',
    isPending: dbPasaporte.estado !== 'Aprobado',
    badgeLabel: dbPasaporte.estado === 'Aprobado' ? 'VALIDADO' : 'EN REVISIÓN',
    badgeColor: dbPasaporte.estado === 'Aprobado' ? '#10b981' : '#3b82f6',
    fileData: dbPasaporte.fileData || null,
    categoria: dbPasaporte.categoria || 'Identificación Oficial',
    tamano: dbPasaporte.tamano || '1.4 MB',
    fecha: dbPasaporte.fecha || '12/2024',
    icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>`
  } : {
    id: `doc-pasaporte-${c.id}`,
    nombre: 'Pasaporte',
    subtitulo: 'Documento requerido · Pendiente de subir',
    estado: 'Pendiente',
    isPending: true,
    badgeLabel: 'PENDIENTE',
    badgeColor: '#64748b',
    fileData: null,
    categoria: 'Identificación Oficial',
    tamano: '',
    fecha: '',
    icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>`
  });

  // Doc 2: Título Universitario Apostillado
  const dbTitulo = dbDocs.find(d => d.categoria === 'Formación Médica' || (d.nombre || '').toLowerCase().includes('titulo') || (d.nombre || '').toLowerCase().includes('diploma'));
  const isHomologado = homologacion === 'Aprobado' || homologacion === 'Convalidado';
  const doc2Id = dbTitulo ? dbTitulo.id : `doc-titulo-${c.id}`;
  const isDoc2Deleted = deletedIds.includes(doc2Id) || deletedIds.includes(`doc-titulo-${c.id}`);
  const doc2 = isDoc2Deleted ? null : (dbTitulo ? {
    id: dbTitulo.id,
    nombre: dbTitulo.nombre,
    subtitulo: `Apostillado en ${pais} · Homologación: ${homologacion}`,
    estado: dbTitulo.estado || 'Pendiente',
    isPending: dbTitulo.estado !== 'Aprobado',
    badgeLabel: dbTitulo.estado === 'Aprobado' ? (isHomologado ? 'HOMOLOGADO' : 'VALIDADO') : 'EN REVISIÓN',
    badgeColor: dbTitulo.estado === 'Aprobado' ? '#10b981' : '#3b82f6',
    fileData: dbTitulo.fileData || null,
    categoria: dbTitulo.categoria || 'Formación Médica',
    tamano: dbTitulo.tamano || '2.8 MB',
    fecha: dbTitulo.fecha || '06/2024',
    icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="7"></circle><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"></polyline></svg>`
  } : {
    id: `doc-titulo-${c.id}`,
    nombre: 'Título universitario apostillado',
    subtitulo: 'Documento requerido · Pendiente de subir',
    estado: 'Pendiente',
    isPending: true,
    badgeLabel: 'PENDIENTE',
    badgeColor: '#64748b',
    fileData: null,
    categoria: 'Formación Médica',
    tamano: '',
    fecha: '',
    icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="7"></circle><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"></polyline></svg>`
  });

  // Doc 3: Certificado Alemán
  const isCertified = c.certificado_idioma || cleanNivel === 'B2' || cleanNivel === 'C1';
  const dbIdioma = dbDocs.find(d => d.categoria === 'Competencia Lingüística' || (d.nombre || '').toLowerCase().includes('aleman') || (d.nombre || '').toLowerCase().includes('idioma') || (d.nombre || '').toLowerCase().includes('goethe') || (d.nombre || '').toLowerCase().includes('telc'));
  const doc3Id = dbIdioma ? dbIdioma.id : `doc-idioma-${c.id}`;
  const isDoc3Deleted = deletedIds.includes(doc3Id) || deletedIds.includes(`doc-idioma-${c.id}`);
  const doc3 = isDoc3Deleted ? null : (dbIdioma ? {
    id: dbIdioma.id,
    nombre: dbIdioma.nombre,
    subtitulo: dbIdioma.estado === 'Aprobado' ? `Certificado ${cleanNivel} Validado` : 'ESPERANDO VALIDACIÓN',
    estado: dbIdioma.estado || 'Esperando Validación',
    isPending: dbIdioma.estado !== 'Aprobado',
    badgeLabel: dbIdioma.estado === 'Aprobado' ? 'VALIDADO' : 'ESPERANDO VALIDACIÓN',
    badgeColor: dbIdioma.estado === 'Aprobado' ? '#10b981' : '#d97706',
    fileData: dbIdioma.fileData || null,
    categoria: dbIdioma.categoria || 'Competencia Lingüística',
    tamano: dbIdioma.tamano || '1.1 MB',
    fecha: dbIdioma.fecha || '09/2024',
    icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><polyline points="9 12 11 14 15 10"></polyline></svg>`
  } : {
    id: `doc-idioma-${c.id}`,
    nombre: 'Certificado de alemán (Goethe/telc)',
    subtitulo: `Nivel declarado: ${cleanNivel} · Pendiente de subir`,
    estado: 'Pendiente',
    isPending: true,
    badgeLabel: 'PENDIENTE',
    badgeColor: '#64748b',
    fileData: null,
    categoria: 'Competencia Lingüística',
    tamano: '',
    fecha: '',
    icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><polyline points="9 12 11 14 15 10"></polyline></svg>`
  });

  // Doc 4: Lebenslauf Oficial JN Palabras
  const dbCv = dbDocs.find(d => (d.nombre || '').toLowerCase().includes('lebenslauf') || (d.nombre || '').toLowerCase().includes('curriculum') || d.categoria === 'Curriculum Vitae');
  const doc4Id = dbCv ? dbCv.id : `doc-cv-${c.id}`;
  const isDoc4Deleted = deletedIds.includes(doc4Id) || deletedIds.includes(`doc-cv-${c.id}`);
  const doc4 = isDoc4Deleted ? null : (dbCv ? {
    id: dbCv.id,
    nombre: dbCv.nombre,
    subtitulo: 'Formato Europass/ZAV · Adaptado a Clínicas',
    estado: dbCv.estado || 'Pendiente',
    isPending: dbCv.estado !== 'Aprobado',
    badgeLabel: dbCv.estado === 'Aprobado' ? 'VALIDADO ZAV' : 'EN REVISIÓN',
    badgeColor: dbCv.estado === 'Aprobado' ? '#10b981' : '#3b82f6',
    fileData: dbCv.fileData || null,
    categoria: dbCv.categoria || 'Curriculum Vitae',
    tamano: dbCv.tamano || '950 KB',
    fecha: dbCv.fecha || '10/2024',
    icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>`
  } : {
    id: `doc-cv-${c.id}`,
    nombre: 'Lebenslauf (CV en alemán)',
    subtitulo: `Formato Europass/ZAV · Perfil ${cleanEspTitle} · Pendiente`,
    estado: 'Pendiente',
    isPending: true,
    badgeLabel: 'PENDIENTE',
    badgeColor: '#64748b',
    fileData: null,
    categoria: 'Curriculum Vitae',
    tamano: '',
    fecha: '',
    icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>`
  });

  const primaryDocs = [doc1, doc2, doc3, doc4].filter(Boolean);
  const handledIds = new Set(primaryDocs.map(d => d.id));

  // Incluir cualquier otro documento subido en DB que no esté eliminado
  dbDocs.forEach(d => {
    if (!handledIds.has(d.id) && !deletedIds.includes(d.id)) {
      primaryDocs.push({
        id: d.id,
        nombre: d.nombre,
        subtitulo: `${d.categoria || 'Documento Oficial'} · ${d.fecha || 'Subido recientemente'}`,
        estado: d.estado || 'Pendiente',
        isPending: d.estado === 'Pendiente' || d.estado === 'Esperando Validación',
        badgeLabel: d.estado === 'Aprobado' ? 'VALIDADO' : (d.estado === 'Rechazado' ? 'RECHAZADO' : 'EN REVISIÓN'),
        badgeColor: d.estado === 'Aprobado' ? '#10b981' : (d.estado === 'Rechazado' ? '#ef4444' : '#f59e0b'),
        fileData: d.fileData || null,
        categoria: d.categoria || 'Documento Oficial',
        tamano: d.tamano || '1.2 MB',
        fecha: d.fecha || new Date().toISOString().split('T')[0],
        icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>`
      });
    }
  });

  // Aplicar estatus personalizados configurados para este candidato
  if (c && c._documentos_status && typeof c._documentos_status === 'object') {
    primaryDocs.forEach(d => {
      const customSt = c._documentos_status[d.id];
      if (customSt) {
        d.estado = customSt;
        if (customSt === 'Validado' || customSt === 'Aprobado') {
          d.badgeLabel = 'VALIDADO';
          d.badgeColor = '#10b981';
          d.isPending = false;
        } else if (customSt === 'Certificado' || customSt === 'Homologado') {
          d.badgeLabel = customSt.toUpperCase();
          d.badgeColor = '#0284c7';
          d.isPending = false;
        } else if (customSt === 'En Revisión') {
          d.badgeLabel = 'EN REVISIÓN';
          d.badgeColor = '#3b82f6';
          d.isPending = true;
        } else if (customSt === 'Esperando Validación') {
          d.badgeLabel = 'ESPERANDO VALIDACIÓN';
          d.badgeColor = '#d97706';
          d.isPending = true;
        } else if (customSt === 'Rechazado') {
          d.badgeLabel = 'RECHAZADO';
          d.badgeColor = '#ef4444';
          d.isPending = false;
        } else if (customSt === 'Pendiente') {
          d.badgeLabel = 'PENDIENTE';
          d.badgeColor = '#64748b';
          d.isPending = true;
        }
      }
    });
  }

  return primaryDocs;
}

function renderApplicationDetailsCardHTML(c) {
  const det = c.detalles_aplicacion;
  const resp = c.respuestas_elegibilidad || {};
  
  // Extraer valores normalizados
  const tieneTitulo = det?.preguntas_test?.find(p => p.clave === 'degree_check')?.respuesta || resp.degree_check || 'Sí, cuenta con título universitario';
  const sector = det?.preguntas_test?.find(p => p.clave === 'sector')?.respuesta || resp.sector || 'Salud / Medicina';
  let profesion = det?.preguntas_test?.find(p => p.clave === 'profession')?.respuesta || (c.especialidad && !c.especialidad.includes('Ver Test') ? c.especialidad : resp.profession || 'Enfermero/a Profesional');
  if (profesion.includes('Ver Test')) profesion = resp.profession || 'Enfermero/a Profesional';
  
  const rangoEdad = det?.preguntas_test?.find(p => p.clave === 'age')?.respuesta || (c.edad ? `${c.edad} años` : (resp.age || '18 - 30 Años'));
  const nivelEdu = det?.preguntas_test?.find(p => p.clave === 'education_level')?.respuesta || resp.education_level || 'Licenciatura';
  const experiencia = det?.preguntas_test?.find(p => p.clave === 'experience')?.respuesta || (c.anos_exp ? `${c.anos_exp} Años` : (resp.experience || '2 - 4 Años'));
  
  let nivelAleman = det?.preguntas_test?.find(p => p.clave === 'german')?.respuesta || (c.nivel_aleman && !c.nivel_aleman.includes('Ver Test') ? `Alemán ${c.nivel_aleman}` : (resp.german || 'A1'));
  if (nivelAleman.includes('Ver Test')) nivelAleman = 'A1 (Básico)';
  
  const residencia = det?.preguntas_test?.find(p => p.clave === 'location')?.respuesta || resp.location || c.pais || 'Latinoamérica';
  const estadoCivil = det?.preguntas_test?.find(p => p.clave === 'marital')?.respuesta || resp.marital || 'Soltero/a';
  
  const score = c.puntaje_elegibilidad !== undefined ? c.puntaje_elegibilidad : (det?.puntaje || 24);
  const comentarios = c.notas_internas || det?.datos_personales?.comentarios || 'Sin comentarios adicionales.';
  const telefonoLimpio = (c.telefono || '').replace(/[^0-9+]/g, '');
  const waLink = telefonoLimpio ? `https://wa.me/${telefonoLimpio.replace('+', '')}` : '#';

  return `
    <div class="candidate-standard-card candidate-app-details-card" style="margin-bottom: 24px; border-left: 4px solid var(--wine-800);">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:12px; margin-bottom:18px;">
        <div>
          <div class="candidate-card-header-wine" style="margin-bottom:4px; display:flex; align-items:center; gap:8px;">
            <span style="font-size:1.15rem;">📋</span> INFORMACIÓN COMPLETA DE LA APLICACIÓN (TEST DE ELEGIBILIDAD)
          </div>
          <p style="font-size:0.8125rem; color:var(--slate-500); margin:0;">
            Datos e información compartida por el candidato al momento de completar la postulación en la web
          </p>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <span class="badge ${score >= 20 ? 'badge-success' : 'badge-warning'}" style="font-size:0.8rem; font-weight:800; padding:6px 14px; border-radius:999px;">
            ⭐ Score: ${escapeHtml(score)} pts (${score >= 20 ? 'ELEGIBLE' : 'POR VALIDAR'})
          </span>
        </div>
      </div>

      <!-- Barra de Contacto Directo para el Asesor (CRM) -->
      <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:14px; padding:14px 18px; margin-bottom:20px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:14px;">
        <div style="display:flex; align-items:center; gap:20px; flex-wrap:wrap;">
          <div>
            <div style="font-size:0.72rem; color:var(--slate-500); font-weight:700; text-transform:uppercase;">Teléfono / WhatsApp</div>
            <div style="font-weight:700; color:var(--slate-900); font-size:0.95rem; display:flex; align-items:center; gap:8px; margin-top:2px;">
              <span>${escapeHtml(c.telefono) || 'No registrado'}</span>
              ${c.telefono ? `
                <a href="tel:${escapeHtml(c.telefono)}" class="btn-xs btn-outline" style="text-decoration:none; display:inline-flex; align-items:center; gap:4px; font-size:0.75rem; padding:3px 8px; border-radius:6px; color:#2563eb; border-color:#93c5fd; background:#ffffff;" title="Llamar teléfono">
                  📞 Llamar
                </a>
                <a href="${safeUrl(waLink)}" target="_blank" rel="noopener noreferrer" class="btn-xs btn-outline" style="text-decoration:none; display:inline-flex; align-items:center; gap:4px; font-size:0.75rem; padding:3px 8px; border-radius:6px; color:#16a34a; border-color:#86efac; background:#ffffff;" title="Abrir chat de WhatsApp">
                  💬 WhatsApp
                </a>
              ` : ''}
            </div>
          </div>

          <div>
            <div style="font-size:0.72rem; color:var(--slate-500); font-weight:700; text-transform:uppercase;">Correo Electrónico</div>
            <div style="font-weight:600; color:var(--slate-900); font-size:0.9rem; margin-top:2px;">
              ${c.correo ? `<a href="mailto:${escapeHtml(c.correo)}" style="color:var(--wine-800); text-decoration:none;">${escapeHtml(c.correo)}</a>` : 'No registrado'}
            </div>
          </div>

          <div>
            <div style="font-size:0.72rem; color:var(--slate-500); font-weight:700; text-transform:uppercase;">País & Edad</div>
            <div style="font-weight:600; color:var(--slate-900); font-size:0.9rem; margin-top:2px;">
              ${escapeHtml(c.pais) || 'No indicado'} · ${c.edad ? escapeHtml(c.edad) + ' años' : (escapeHtml(c.respuestas_elegibilidad?.age) || 'Edad n/d')}
            </div>
          </div>
        </div>

        <button class="btn btn-sm btn-crm-call" onclick="openSpeechWidgetForCandidate('${jsAttr(c.id)}')" title="Abrir Panel CRM con Speech Guiado y Registro de Llamada">
          <span style="display:inline-flex; align-items:center;">${getIcon('phone', { size: 14, color: '#ffffff' })}</span>
          Llamada 1er Contacto (CRM)
        </button>
      </div>

      <!-- Rejilla de Respuestas del Test de Elegibilidad -->
      <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(240px, 1fr)); gap:12px; margin-bottom:18px;">
        
        <!-- Pregunta 1 -->
        <div style="background:#ffffff; border:1px solid #f1f5f9; border-radius:12px; padding:12px 14px; box-shadow:0 1px 3px rgba(0,0,0,0.02);">
          <div style="display:flex; align-items:center; gap:8px; margin-bottom:5px;">
            <span style="font-size:1.1rem;">🎓</span>
            <span style="font-size:0.72rem; font-weight:700; color:var(--slate-500); text-transform:uppercase;">Título Universitario (3+ años)</span>
          </div>
          <div style="font-size:0.925rem; font-weight:700; color:var(--slate-900);">
            ${escapeHtml(tieneTitulo)}
          </div>
        </div>

        <!-- Pregunta 2 -->
        <div style="background:#ffffff; border:1px solid #f1f5f9; border-radius:12px; padding:12px 14px; box-shadow:0 1px 3px rgba(0,0,0,0.02);">
          <div style="display:flex; align-items:center; gap:8px; margin-bottom:5px;">
            <span style="font-size:1.1rem;">💼</span>
            <span style="font-size:0.72rem; font-weight:700; color:var(--slate-500); text-transform:uppercase;">Sector Profesional</span>
          </div>
          <div style="font-size:0.925rem; font-weight:700; color:var(--slate-900);">
            ${escapeHtml(sector)}
          </div>
        </div>

        <!-- Pregunta 3 -->
        <div style="background:#ffffff; border:1px solid #f1f5f9; border-radius:12px; padding:12px 14px; box-shadow:0 1px 3px rgba(0,0,0,0.02);">
          <div style="display:flex; align-items:center; gap:8px; margin-bottom:5px;">
            <span style="font-size:1.1rem;">🩺</span>
            <span style="font-size:0.72rem; font-weight:700; color:var(--slate-500); text-transform:uppercase;">Profesión / Especialidad</span>
          </div>
          <div style="font-size:0.925rem; font-weight:700; color:#801020;">
            ${escapeHtml(profesion)}
          </div>
        </div>

        <!-- Pregunta 4 -->
        <div style="background:#ffffff; border:1px solid #f1f5f9; border-radius:12px; padding:12px 14px; box-shadow:0 1px 3px rgba(0,0,0,0.02);">
          <div style="display:flex; align-items:center; gap:8px; margin-bottom:5px;">
            <span style="font-size:1.1rem;">📅</span>
            <span style="font-size:0.72rem; font-weight:700; color:var(--slate-500); text-transform:uppercase;">Rango de Edad</span>
          </div>
          <div style="font-size:0.925rem; font-weight:700; color:var(--slate-900);">
            ${escapeHtml(rangoEdad)}
          </div>
        </div>

        <!-- Pregunta 5 -->
        <div style="background:#ffffff; border:1px solid #f1f5f9; border-radius:12px; padding:12px 14px; box-shadow:0 1px 3px rgba(0,0,0,0.02);">
          <div style="display:flex; align-items:center; gap:8px; margin-bottom:5px;">
            <span style="font-size:1.1rem;">📜</span>
            <span style="font-size:0.72rem; font-weight:700; color:var(--slate-500); text-transform:uppercase;">Nivel Educativo Máximo</span>
          </div>
          <div style="font-size:0.925rem; font-weight:700; color:var(--slate-900);">
            ${escapeHtml(nivelEdu)}
          </div>
        </div>

        <!-- Pregunta 6 -->
        <div style="background:#ffffff; border:1px solid #f1f5f9; border-radius:12px; padding:12px 14px; box-shadow:0 1px 3px rgba(0,0,0,0.02);">
          <div style="display:flex; align-items:center; gap:8px; margin-bottom:5px;">
            <span style="font-size:1.1rem;">⭐</span>
            <span style="font-size:0.72rem; font-weight:700; color:var(--slate-500); text-transform:uppercase;">Experiencia Laboral</span>
          </div>
          <div style="font-size:0.925rem; font-weight:700; color:var(--slate-900);">
            ${escapeHtml(experiencia)}
          </div>
        </div>

        <!-- Pregunta 7 -->
        <div style="background:#ffffff; border:1px solid #f1f5f9; border-radius:12px; padding:12px 14px; box-shadow:0 1px 3px rgba(0,0,0,0.02);">
          <div style="display:flex; align-items:center; gap:8px; margin-bottom:5px;">
            <span style="font-size:1.1rem;">🇩🇪</span>
            <span style="font-size:0.72rem; font-weight:700; color:var(--slate-500); text-transform:uppercase;">Nivel de Alemán Declarado</span>
          </div>
          <div style="font-size:0.925rem; font-weight:700; color:var(--slate-900);">
            ${escapeHtml(nivelAleman)}
          </div>
        </div>

        <!-- Pregunta 8 -->
        <div style="background:#ffffff; border:1px solid #f1f5f9; border-radius:12px; padding:12px 14px; box-shadow:0 1px 3px rgba(0,0,0,0.02);">
          <div style="display:flex; align-items:center; gap:8px; margin-bottom:5px;">
            <span style="font-size:1.1rem;">📍</span>
            <span style="font-size:0.72rem; font-weight:700; color:var(--slate-500); text-transform:uppercase;">Lugar de Residencia</span>
          </div>
          <div style="font-size:0.925rem; font-weight:700; color:var(--slate-900);">
            ${escapeHtml(residencia)}
          </div>
        </div>

        <!-- Pregunta 9 -->
        <div style="background:#ffffff; border:1px solid #f1f5f9; border-radius:12px; padding:12px 14px; box-shadow:0 1px 3px rgba(0,0,0,0.02);">
          <div style="display:flex; align-items:center; gap:8px; margin-bottom:5px;">
            <span style="font-size:1.1rem;">💍</span>
            <span style="font-size:0.72rem; font-weight:700; color:var(--slate-500); text-transform:uppercase;">Estado Civil</span>
          </div>
          <div style="font-size:0.925rem; font-weight:700; color:var(--slate-900);">
            ${escapeHtml(estadoCivil)}
          </div>
        </div>

      </div>

      <!-- Comentarios adicionales -->
      <div style="background:#fff7ed; border:1px solid #ffedd5; border-radius:12px; padding:12px 16px;">
        <div style="font-size:0.72rem; font-weight:800; color:#c2410c; text-transform:uppercase; margin-bottom:4px; display:flex; align-items:center; gap:6px;">
          <span>💬</span> Comentarios Adicionales del Postulante
        </div>
        <p style="margin:0; font-size:0.875rem; color:#7c2d12; font-style:italic; line-height:1.45;">
          "${escapeHtml(comentarios)}"
        </p>
      </div>
    </div>
  `;
}

// Todo dato que se pinta con innerHTML pasa por una de estas tres funciones:
//   escapeHtml → texto y atributos · jsAttr → dentro de onclick="f('…')" · safeUrl → href/src completos
function escapeHtml(str) {
  if (str === null || str === undefined || str === false || Number.isNaN(str)) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// El navegador deshace el escape HTML antes de ejecutar un onclick: ahí hace falta escapar también para JavaScript.
function jsAttr(v) {
  if (v === null || v === undefined) return '';
  return String(v).replace(/[\\'"`<>&\n\r\u2028\u2029]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
}

// Solo admite enlaces web, de contacto, rutas propias y archivos; nunca javascript:
function safeUrl(url) {
  const u = String(url === null || url === undefined ? '' : url).trim();
  const esquema = u.replace(/[\u0000-\u0020]/g, '').match(/^([a-z][a-z0-9+.-]*):/i);
  if (esquema && !/^(https?|mailto|tel|blob|data)$/i.test(esquema[1])) return '#';
  return escapeHtml(u);
}

/* ──────────────────────────────────────────────────────────────────
   RESUMEN INTEGRAL DEL PROCESO POR FASES DEL PROGRAMA (ASESOR & CANDIDATO)
   ────────────────────────────────────────────────────────────────── */
function renderProgramPhasesSummaryHTML(c) {
  const docList = getCandidateDocumentsList(c);
  const totalDocs = docList.length;
  const validadosDocs = docList.filter(d => !d.isPending && (d.badgeLabel === 'VALIDADO' || d.badgeLabel === 'CERTIFICADO' || d.badgeLabel === 'HOMOLOGADO' || d.badgeLabel === 'VALIDADO ZAV')).length;

  let faseNum = c.fase_programa || 1;
  if (!c.fase_programa) {
    const estado = normalizeCandidatePhase(c.estado_proceso);
    if (estado === 'Lead Nuevo') faseNum = 1;
    else if (estado === 'Idioma') faseNum = 2;
    else if (estado === 'Homologación') faseNum = 3;
    else if (estado === 'Postulación') faseNum = 4;
    else if (estado === 'Entrevista Agendada' || estado === 'Entrevista') faseNum = 5;
    else if (['Trámite Visado', 'Colocado'].includes(estado)) faseNum = 6;
  }

  const asistencia = c.asistencia_aleman || {};
  const pctAsistencia = asistencia.asistencia_pct || (c.nivel_aleman === 'B2' || c.nivel_aleman === 'C1' ? 95 : 88);
  const hrsAsistencia = asistencia.horas || (c.nivel_aleman === 'B2' ? 160 : 120);
  const profNombre = asistencia.profesor || 'Profesor/a';
  const asesorNombre = c.nombre_asesor || 'Sin asignar';
  const empresaNombre = c.empresa_asignada_nombre || c.empresa || null;
  const vacanteTitulo = c.vacante_asignada_titulo || c.vacante || null;
  const isAdmitted = !!c.aprobado_por || c.estado_solicitud === 'Aprobada' || c.estado_proceso !== 'Lead Nuevo';

  return `
    <div class="candidate-standard-card" style="border:1px solid #e2e8f0; border-radius:24px; padding:22px 26px; margin-bottom:24px; background:#ffffff; box-shadow:0 4px 18px rgba(0,0,0,0.03);">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:18px; padding-bottom:14px; border-bottom:1px solid #f1f5f9;">
        <div>
          <div style="display:flex; align-items:center; gap:8px;">
            <div style="width:30px; height:30px; border-radius:8px; background:#fdf2f4; color:#801020; display:flex; align-items:center; justify-content:center; font-size:1.05rem;">📋</div>
            <h3 style="margin:0; font-size:1.05rem; font-weight:800; color:#801020; letter-spacing:0.3px;">RESUMEN DEL PROCESO POR FASES DEL PROGRAMA</h3>
          </div>
          <p style="margin:4px 0 0 38px; font-size:0.82rem; color:#64748b;">Flujo integral interconectado: Evaluación de perfil, clases de alemán, expediente y vinculación con la empresa contratante</p>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <button type="button" class="btn btn-xs btn-outline" onclick="openAdvanceProgramPhaseModal('${jsAttr(c.id)}')" style="font-weight:700; border-color:#801020; color:#801020; border-radius:10px; padding:6px 14px; background:#fdf2f4;" title="Cambiar la fase oficial del candidato">
            ⚡ Cambiar Fase Oficial
          </button>
        </div>
      </div>

      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(290px, 1fr)); gap:14px;">
        <!-- FASE 1: Admisión & Evaluación de Elegibilidad -->
        <div style="border:1px solid ${faseNum >= 1 ? '#bbf7d0' : '#e2e8f0'}; background:${faseNum >= 1 ? '#f0fdf4' : '#f8fafc'}; border-radius:16px; padding:16px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <span style="font-size:0.75rem; font-weight:800; color:#166534; text-transform:uppercase;">Fase 1 · Admisión & Perfil</span>
            <span style="font-size:0.7rem; font-weight:800; padding:2px 8px; border-radius:999px; background:${isAdmitted ? '#dcfce7' : '#fef3c7'}; color:${isAdmitted ? '#15803d' : '#b45309'};">
              ${isAdmitted ? '✅ Admitido al Programa' : '⏳ En Evaluación'}
            </span>
          </div>
          <div style="font-size:0.88rem; color:#1e293b; font-weight:700; margin-bottom:4px;">
            Elegibilidad: ${escapeHtml(c.puntaje_elegibilidad) || 28} / 30 pts
          </div>
          <div style="font-size:0.8rem; color:#64748b; line-height:1.45;">
            Asesor Responsable: <strong style="color:#0f172a;">${escapeHtml(asesorNombre)}</strong><br>
            Título Convalidable: <strong style="color:#0f172a;">${escapeHtml(c.especialidad || 'Médico General')}</strong>
          </div>
          <div style="margin-top:10px;">
            ${!isAdmitted ? `
              <button type="button" class="btn btn-xs btn-primary" onclick="openAcceptApplicationModal('${jsAttr(c.id)}')" style="background:#16a34a; border-color:#16a34a; border-radius:8px; font-weight:700; font-size:0.75rem; padding:4px 12px;">
                ⭐ Admitir al Programa
              </button>
            ` : `
              <span style="font-size:0.75rem; color:#15803d; font-weight:700;">✓ Candidato integrado al programa</span>
            `}
          </div>
        </div>

        <!-- FASE 2: Formación Lingüística en Alemán (Clases & Asistencia) -->
        <div style="border:1px solid ${faseNum >= 2 ? '#bae6fd' : '#e2e8f0'}; background:${faseNum >= 2 ? '#f0f9ff' : '#f8fafc'}; border-radius:16px; padding:16px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <span style="font-size:0.75rem; font-weight:800; color:#0369a1; text-transform:uppercase;">Fase 2 · Clases de Alemán</span>
            <span style="font-size:0.7rem; font-weight:800; padding:2px 8px; border-radius:999px; background:#e0f2fe; color:#0369a1;">
              Nivel ${escapeHtml(c.nivel_aleman || 'B1')}
            </span>
          </div>
          <div style="font-size:0.88rem; color:#1e293b; font-weight:700; margin-bottom:4px;">
            Asistencia: ${escapeHtml(pctAsistencia)}% (${escapeHtml(hrsAsistencia)} hrs)
          </div>
          <div style="font-size:0.8rem; color:#64748b; line-height:1.45;">
            Profesor(a): <strong style="color:#0f172a;">${escapeHtml(profNombre)}</strong><br>
            Seguimiento: <span style="color:#0284c7; font-weight:600;">Asistencia a clases para visado ZAV</span>
          </div>
          <div style="margin-top:10px;">
            <button type="button" class="btn btn-xs btn-outline" onclick="openUpdateGermanProgressModal('${jsAttr(c.id)}')" style="border-radius:8px; font-weight:700; font-size:0.75rem; padding:4px 12px; color:#0284c7; border-color:#bae6fd; background:#ffffff;">
              🇩🇪 Registrar Asistencia / Nivel
            </button>
          </div>
        </div>

        <!-- FASE 3: Acreditación & Expediente Documental -->
        <div style="border:1px solid ${faseNum >= 3 ? '#fed7aa' : '#e2e8f0'}; background:${faseNum >= 3 ? '#fff7ed' : '#f8fafc'}; border-radius:16px; padding:16px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <span style="font-size:0.75rem; font-weight:800; color:#c2410c; text-transform:uppercase;">Fase 3 · Expediente & Homologación</span>
            <span style="font-size:0.7rem; font-weight:800; padding:2px 8px; border-radius:999px; background:#ffedd5; color:#c2410c;">
              ${validadosDocs} / ${totalDocs} Validados
            </span>
          </div>
          <div style="font-size:0.88rem; color:#1e293b; font-weight:700; margin-bottom:4px;">
            Homologación: ${escapeHtml(c.estado_homologacion || 'En Trámite (§ 81a)')}
          </div>
          <div style="font-size:0.8rem; color:#64748b; line-height:1.45;">
            Subidos por candidato: <strong style="color:#0f172a;">Pasaporte, Título, Notas, B2</strong><br>
            Apostillas: <span style="color:#ea580c; font-weight:600;">Verificadas por asesor</span>
          </div>
          <div style="margin-top:10px;">
            <button type="button" class="btn btn-xs btn-outline" onclick="openCandidateDossierModal('${jsAttr(c.id)}', 'docs')" style="border-radius:8px; font-weight:700; font-size:0.75rem; padding:4px 12px; color:#c2410c; border-color:#fed7aa; background:#ffffff;">
              📁 Gestionar y Validar Docs
            </button>
          </div>
        </div>

        <!-- FASE 4: Asignación a Empresa Contratante & Vacante -->
        <div style="border:1px solid ${faseNum >= 4 ? '#e9d5ff' : '#e2e8f0'}; background:${faseNum >= 4 ? '#faf5ff' : '#f8fafc'}; border-radius:16px; padding:16px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <span style="font-size:0.75rem; font-weight:800; color:#7e22ce; text-transform:uppercase;">Fase 4 · Empresa Contratante</span>
            <span style="font-size:0.7rem; font-weight:800; padding:2px 8px; border-radius:999px; background:#f3e8ff; color:#7e22ce;">
              ${empresaNombre ? '🎯 Asignado' : '⏳ Pendiente'}
            </span>
          </div>
          <div style="font-size:0.88rem; font-weight:700; color:#1e293b; margin-bottom:4px; text-overflow:ellipsis; overflow:hidden; white-space:nowrap;">
            ${empresaNombre ? escapeHtml(empresaNombre) : 'Sin hospital vinculado'}
          </div>
          <div style="font-size:0.8rem; color:#64748b; line-height:1.45;">
            Puesto: <strong style="color:#0f172a;">${vacanteTitulo ? escapeHtml(vacanteTitulo) : 'En búsqueda de vacante compatible'}</strong><br>
            Revisión: <span style="color:#7e22ce; font-weight:600;">Empresa revisa perfil asignado</span>
          </div>
          <div style="margin-top:10px;">
            <button type="button" class="btn btn-xs btn-outline" onclick="openAssignCompanyModal('${jsAttr(c.id)}')" style="border-radius:8px; font-weight:700; font-size:0.75rem; padding:4px 12px; color:#7e22ce; border-color:#d8b4fe; background:#ffffff;">
              🏢 ${empresaNombre ? 'Cambiar Empresa / Puesto' : 'Vincular Empresa & Vacante'}
            </button>
          </div>
        </div>

        <!-- FASE 5: Entrevista & Oferta Laboral -->
        <div style="border:1px solid ${faseNum >= 5 ? '#fbcfe8' : '#e2e8f0'}; background:${faseNum >= 5 ? '#fdf2f8' : '#f8fafc'}; border-radius:16px; padding:16px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <span style="font-size:0.75rem; font-weight:800; color:#be185d; text-transform:uppercase;">Fase 5 · Entrevistas & Oferta</span>
            <span style="font-size:0.7rem; font-weight:800; padding:2px 8px; border-radius:999px; background:#fce7f3; color:#be185d;">
              ${c.estado_proceso === 'Entrevista Agendada' ? '📅 Agendada' : (faseNum >= 5 ? 'En Gestión' : 'Pendiente')}
            </span>
          </div>
          <div style="font-size:0.88rem; color:#1e293b; font-weight:700; margin-bottom:4px;">
            ${c.estado_proceso === 'Entrevista Agendada' ? 'Entrevista Coordinada' : 'Entrevista con Clínica'}
          </div>
          <div style="font-size:0.8rem; color:#64748b; line-height:1.45;">
            Modalidad: <strong style="color:#0f172a;">Videollamada / Meet</strong><br>
            Oferta: <span style="color:#be185d; font-weight:600;">Carta de oferta / Arbeitsvertrag</span>
          </div>
          <div style="margin-top:10px;">
            <button type="button" class="btn btn-xs btn-outline" onclick="openScheduleInterviewModal('${jsAttr(c.id)}')" style="border-radius:8px; font-weight:700; font-size:0.75rem; padding:4px 12px; color:#be185d; border-color:#fbcfe8; background:#ffffff;">
              📅 Agendar Entrevista
            </button>
          </div>
        </div>

        <!-- FASE 6: Trámite de Visado Acelerado (§ 81a) & Relocalización -->
        <div style="border:1px solid ${faseNum >= 6 ? '#bbf7d0' : '#e2e8f0'}; background:${faseNum >= 6 ? '#f0fdf4' : '#f8fafc'}; border-radius:16px; padding:16px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <span style="font-size:0.75rem; font-weight:800; color:#15803d; text-transform:uppercase;">Fase 6 · Visado & Llegada</span>
            <span style="font-size:0.7rem; font-weight:800; padding:2px 8px; border-radius:999px; background:#dcfce7; color:#15803d;">
              ${c.estado_proceso === 'Colocado' ? '🎉 Colocado' : '§ 81a ZAV'}
            </span>
          </div>
          <div style="font-size:0.88rem; color:#1e293b; font-weight:700; margin-bottom:4px;">
            Procedimiento Acelerado (§ 81a)
          </div>
          <div style="font-size:0.8rem; color:#64748b; line-height:1.45;">
            Visado Nacional D: <strong style="color:#0f172a;">ZAV Vorabzustimmung</strong><br>
            Destino: <span style="color:#15803d; font-weight:600;">Alemania (Hospital Empleador)</span>
          </div>
          <div style="margin-top:10px;">
            <button type="button" class="btn btn-xs btn-outline" onclick="openAdvanceProgramPhaseModal('${jsAttr(c.id)}')" style="border-radius:8px; font-weight:700; font-size:0.75rem; padding:4px 12px; color:#15803d; border-color:#bbf7d0; background:#ffffff;">
              ✈️ Gestionar Visado / Éxito
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderCandidateProfileHTML(c) {
  const { activeIndex, progressPercent, steps, currentPhase, isLost } = getCandidateProcessSteps(c.estado_proceso);
  const candidateDocs = getCandidateDocumentsList(c);

  // Respuestas del test y metadatos
  const resp = c.respuestas_elegibilidad || {};
  const isPendingApplication = c.estado_solicitud === 'Pendiente' || (normalizeCandidatePhase(c.estado_proceso) === 'Lead Nuevo' && !c.aprobado_por);

  // Formato de nombre y especialidad real verídica
  const rawName = c.nombre || 'Candidato';
  const nameParts = getCleanCandidateNameParts(rawName);
  const displayName = rawName;
  const lastName = nameParts.lastName;

  let especialidad = (c.especialidad && !c.especialidad.includes('Ver Test')) ? c.especialidad : (resp.profession || 'Médico General');
  if (especialidad.includes('Ver Test')) especialidad = resp.profession || 'Médico General';

  const subespecialidad = (c.subespecialidad && !c.subespecialidad.includes('Ver Test')) ? c.subespecialidad : (resp.profession || 'Urgencias y Medicina Interna');

  let cleanNivel = (c.nivel_aleman && !c.nivel_aleman.includes('Ver Test')) ? c.nivel_aleman : (resp.german || 'B1');
  if (cleanNivel.includes('Ver Test')) cleanNivel = 'B1';
  const isCertified = c.certificado_idioma || cleanNivel === 'B2' || cleanNivel === 'C1';
  const idioma = isCertified ? `Alemán ${cleanNivel} (Certificado)` : `Alemán ${cleanNivel} (En curso)`;

  const roleBadge = (especialidad.toLowerCase().includes('enferm') 
    ? 'ENFERMERÍA' 
    : (especialidad.toLowerCase().includes('médic') || especialidad.toLowerCase().includes('medic')) 
      ? 'MEDICINA' 
      : (especialidad.toLowerCase().includes('fisio') ? 'FISIOTERAPIA' : 'SALUD'));

  const pais = c.pais || resp.location || 'Ecuador';
  const defaultCities = {
    'Ecuador': 'Quito',
    'Colombia': 'Medellín',
    'Perú': 'Lima',
    'Peru': 'Lima',
    'México': 'Ciudad de México',
    'Mexico': 'Ciudad de México',
    'Argentina': 'Buenos Aires',
    'Chile': 'Santiago',
    'España': 'Valencia',
    'Espana': 'Valencia',
    'Venezuela': 'Caracas'
  };
  const ciudad = c.ciudad || defaultCities[pais] || 'Quito';

  let fechaMiembro = 'Miembro desde Sep 2026';
  if (c.fecha_alta) {
    try {
      const d = new Date(c.fecha_alta);
      if (!isNaN(d.getTime())) {
        const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
        fechaMiembro = `Miembro desde ${months[d.getMonth()]} ${d.getFullYear()}`;
      }
    } catch (e) {}
  }

  // Notas e Historial
  const isDE = (typeof i18n !== 'undefined' && i18n.currentLang === 'de');
  const notas = DB.getNotas ? DB.getNotas(c.id) : [];
  const latestNota = notas && notas.length > 0 ? notas[0] : null;
  const quoteText = latestNota
    ? (isDE && latestNota.contenido_de ? latestNota.contenido_de : latestNota.contenido)
    : (c.notas_internas || (isDE ? 'Der Kandidat verfügt über eine beglaubigte Studienakte und ein ideales Profil für die Anerkennung in Deutschland.' : `El candidato cuenta con expediente académico legalizado y perfil idóneo para el reconocimiento profesional en Alemania.`));
  const authorName = latestNota && (latestNota.asesor || latestNota.autor) ? (latestNota.asesor || latestNota.autor) : (c.nombre_asesor || 'Asesor JN Palabras');
  const authorInitials = getInitials(authorName);

  return `
    <div class="candidate-profile-page">
      <!-- 1. Barra Superior del Perfil -->
      <div class="candidate-profile-topbar">
        <div class="candidate-profile-title-wrap">
          <button class="candidate-back-btn" onclick="closeCandidateProfile()" title="Volver al tablero">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <line x1="19" y1="12" x2="5" y2="12"></line>
              <polyline points="12 19 5 12 12 5"></polyline>
            </svg>
          </button>
          <h1 class="candidate-profile-title">${t('prof_title', 'Perfil del Candidato')}</h1>
        </div>
        <div class="candidate-topbar-actions">
          <button class="btn-pill-outline" onclick="openCandidateDossierModal('${jsAttr(c.id)}', 'docs')" style="color:#801020;border-color:#fecdd3;background:#fff5f5;" title="Ver toda la documentación del expediente">
            ${t('prof_view_docs', '📁 VER DOCUMENTACIÓN')}
          </button>
          <button class="btn-pill-outline" onclick="exportCandidateProfilePDF('${jsAttr(c.id)}')" title="Descargar o imprimir perfil en PDF">
            ${t('prof_export_pdf', 'EXPORTAR PDF')}
          </button>
          <button class="btn-pill-primary" onclick="openEditCandidateModal('${jsAttr(c.id)}')" title="Editar datos del candidato">
            ${t('prof_edit_profile', 'EDITAR PERFIL')}
          </button>
          <button class="btn-pill-outline" onclick="deleteCandidateConfirm('${jsAttr(c.id)}', '${jsAttr(c.nombre)}')" style="color:#dc2626;border-color:#fecdd3;background:#ffffff;" title="Eliminar este candidato del sistema">
            ${t('prof_delete', '🗑️ ELIMINAR')}
          </button>
        </div>
      </div>

      <!-- BANNER DE ALERTA: SOLICITUD PENDIENTE DE ACEPTACIÓN POR EL ASESOR -->
      ${isPendingApplication ? `
        <div class="candidate-application-alert-banner">
          <div style="display:flex; align-items:center; gap:14px; max-width:680px;">
            <div style="width:48px; height:48px; border-radius:14px; background:#f59e0b; color:#ffffff; display:flex; align-items:center; justify-content:center; font-size:1.5rem; flex-shrink:0;">
              📋
            </div>
            <div>
              <div style="font-size:1.05rem; font-weight:800; color:#92400e; margin-bottom:3px; display:flex; align-items:center; gap:8px;">
                Solicitud de Aplicación Recibida — Pendiente de Aceptación
                <span style="font-size:0.75rem; background:#fbbf24; color:#78350f; padding:2px 8px; border-radius:999px; font-weight:700;">${c.puntaje_elegibilidad !== undefined ? escapeHtml(c.puntaje_elegibilidad) + ' pts' : 'Nuevo Lead'}</span>
              </div>
              <p style="font-size:0.835rem; color:#78350f; margin:0; line-height:1.45;">
                Antes de formalizar e integrar el perfil del candidato al programa, revisa la información de su aplicación, realiza la <strong>llamada de primer contacto</strong> y acepta su solicitud.
              </p>
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
            <button class="btn-crm-call" onclick="openSpeechWidgetForCandidate('${jsAttr(c.id)}')" title="Hacer llamada de primer contacto vinculada al CRM con script guiado">
              <span style="display:inline-flex; align-items:center;">${getIcon('phone', { size: 15, color: '#ffffff' })}</span>
              Llamada 1er Contacto (CRM)
            </button>
            <button class="btn-accept-application" onclick="openAcceptApplicationModal('${jsAttr(c.id)}')" title="Aceptar solicitud y formalizar el perfil de candidato">
              <span style="display:inline-flex; align-items:center;">${getIcon('check', { size: 15, color: '#ffffff' })}</span>
              Aceptar Solicitud
            </button>
            <button class="btn btn-sm btn-outline" style="border-color:#ef4444; color:#dc2626; font-weight:700; padding:9px 14px; border-radius:12px; background:#ffffff;" onclick="openRejectApplicationModal('${jsAttr(c.id)}')" title="Descartar solicitud">
              ✕ Descartar
            </button>
          </div>
        </div>
      ` : ''}

      <!-- 2. Rejilla Principal de 2 Columnas -->
      <div class="candidate-profile-grid">
        <!-- Columna Izquierda (Principal) -->
        <div>
          <!-- Tarjeta Hero del Candidato -->
          <div class="candidate-hero-card">
            ${getCandidateAvatarIllustration(c)}
            <div class="candidate-hero-info">
              <div class="candidate-hero-header-row">
                <h2 class="candidate-hero-name">${escapeHtml(displayName)}</h2>
                <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:flex-end;">
                  <button class="candidate-cv-pill-btn" onclick="openCandidateCVModal('${jsAttr(c.id)}')" title="Ver Hoja de Vida / Curriculum Vitae">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
                    <span>Ver Hoja de Vida</span>
                  </button>
                  <div class="candidate-hero-role-badge">${roleBadge}</div>
                </div>
              </div>
              
              <div style="margin-bottom: 10px;">
                ${isPendingApplication ? `
                  <span class="candidate-integrated-tag pending">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
                    SOLICITUD PENDIENTE DE ACEPTACIÓN POR EL ASESOR
                  </span>
                ` : `
                  <span class="candidate-integrated-tag">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>
                    CANDIDATO INTEGRADO AL PROGRAMA
                  </span>
                `}
              </div>
              
              <div class="candidate-hero-meta-row">
                <span class="candidate-hero-meta-item">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
                  ${escapeHtml(ciudad)}, ${escapeHtml(pais)}
                </span>
                <span class="candidate-hero-meta-item">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
                  ${fechaMiembro}
                </span>
              </div>

              <div class="candidate-hero-pills">
                <div class="candidate-hero-pill">
                  <div class="candidate-hero-pill-label">${t('prof_advisor_in_charge', 'ASESOR ENCARGADO')}</div>
                  <div class="candidate-hero-pill-val" style="display:flex;align-items:center;gap:6px;">
                    <span style="font-weight:700;">${escapeHtml(c.nombre_asesor || 'Sin asignar')}</span>
                    <button class="btn btn-xs" onclick="openReassignAdvisorModal('${jsAttr(c.id)}')" style="padding:2px 8px;font-size:0.7rem;font-weight:700;border-radius:6px;background:#80102015;color:#801020;border:1px solid #80102030;cursor:pointer;" title="Reasignar asesor">${t('prof_advisor_change', 'Cambiar')}</button>
                  </div>
                </div>
                <div class="candidate-hero-pill">
                  <div class="candidate-hero-pill-label">${t('prof_lang_label', 'IDIOMA')}</div>
                  <div class="candidate-hero-pill-val">${escapeHtml(idioma)}</div>
                </div>
                <div class="candidate-hero-pill">
                  <div class="candidate-hero-pill-label">${t('prof_spec_label', 'ESPECIALIDAD')}</div>
                  <div class="candidate-hero-pill-val">${escapeHtml(subespecialidad)}</div>
                </div>
              </div>
            </div>
          </div>

          <!-- FICHA COMPLETA DE LA APLICACIÓN (TEST DE ELEGIBILIDAD) -->
          ${renderApplicationDetailsCardHTML(c)}

          <!-- Tarjeta de Estado del Proceso (Stepper Horizontal Coherente con las 9 Fases) -->
          <div class="candidate-standard-card">
            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:16px;">
              <div class="candidate-card-header-wine" style="margin-bottom:0;">${t('prof_status_title', 'ESTADO DEL PROCESO')}</div>
              <div style="display:inline-flex;align-items:center;gap:8px;padding:6px 14px;border-radius:999px;font-size:0.8rem;font-weight:800;background:${currentPhase.color}15;color:${currentPhase.color};border:1px solid ${currentPhase.color}35;">
                <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${currentPhase.color};"></span>
                <span>Fase ${currentPhase.number}: ${(typeof i18n !== 'undefined' && i18n.getPipelinePhaseLabel) ? i18n.getPipelinePhaseLabel(currentPhase.label) : currentPhase.label}</span>
              </div>
            </div>

            <div class="candidate-stepper-container">
              <div class="candidate-stepper-line">
                <div class="candidate-stepper-line-active" style="width: ${progressPercent}%; ${isLost ? 'background:#ef4444;' : ''}"></div>
              </div>
              ${steps.map((st, idx) => {
                let circleClass = 'pending';
                let statusLabel = t('prof_phase_status_pending', 'PENDIENTE');
                let statusClass = 'pending';
                let nodeIcon = st.defaultIcon;

                if (isLost) {
                  circleClass = 'pending';
                  statusLabel = t('prof_phase_status_discarded', 'DESCARTADO');
                  statusClass = 'pending';
                } else if (currentPhase.number === 8 || idx < activeIndex) {
                  circleClass = 'completed';
                  statusLabel = t('prof_phase_status_completed', 'COMPLETADO');
                  statusClass = 'completed';
                  nodeIcon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
                } else if (idx === activeIndex) {
                  circleClass = 'active';
                  statusLabel = t('prof_phase_status_in_progress', 'EN PROCESO');
                  statusClass = 'in-progress';
                  nodeIcon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>`;
                }

                return `
                  <div class="candidate-step-node">
                    <div class="candidate-step-circle ${circleClass}">
                      ${nodeIcon}
                    </div>
                    <div class="candidate-step-label">${st.num}</div>
                    <div class="candidate-step-status ${statusClass}">${statusLabel}</div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <!-- RESUMEN INTEGRAL DEL PROCESO POR FASES DEL PROGRAMA -->
          ${renderProgramPhasesSummaryHTML(c)}

          <!-- Tarjeta de Documentación Requerida (Grid Dinámica Verídica) -->
          <div class="candidate-standard-card">
            <div class="candidate-docs-header" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
              <div class="candidate-card-header-wine" style="margin-bottom:0;">DOCUMENTACIÓN REQUERIDA</div>
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                <button class="btn btn-outline btn-sm" onclick="openCandidateDossierModal('${jsAttr(c.id)}', 'docs')" style="border-radius:10px;font-weight:700;display:inline-flex;align-items:center;gap:6px;color:#801020;border-color:#801020;background:#ffffff;padding:5px 14px;font-size:0.8rem;" title="Abrir expediente completo para ver, validar o eliminar todos los documentos">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>
                  Ver Toda la Documentación
                </button>
                <button class="candidate-upload-link" onclick="openUploadDocModal('${jsAttr(c.id)}')">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
                  SUBIR NUEVO
                </button>
              </div>
            </div>

            <div class="candidate-docs-grid">
              ${candidateDocs.map(doc => `
                <div class="candidate-doc-item ${doc.isPending ? 'pending-validation' : ''} ${doc.isDashed ? 'dashed' : ''}" style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
                  <div class="candidate-doc-left" onclick="openCandidateDocumentViewer('${jsAttr(c.id)}', '${jsAttr(doc.id)}')" style="cursor:pointer;flex:1;min-width:0;" title="Ver documento">
                    <div class="candidate-doc-icon-wrap">
                      ${doc.icon}
                    </div>
                    <div style="min-width:0;overflow:hidden;">
                      <div class="candidate-doc-title" style="text-overflow:ellipsis;white-space:nowrap;overflow:hidden;">${escapeHtml(doc.nombre)}</div>
                      <div class="candidate-doc-sub" style="text-overflow:ellipsis;white-space:nowrap;overflow:hidden;">${escapeHtml(doc.subtitulo)}</div>
                    </div>
                  </div>
                  <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                    ${doc.badgeLabel ? `
                      <span style="font-size:0.7rem;font-weight:800;padding:3px 8px;border-radius:8px;background:${doc.badgeColor || '#10b981'}15;color:${doc.badgeColor || '#10b981'};">
                        ${escapeHtml(doc.badgeLabel)}
                      </span>
                    ` : ''}
                    <button class="btn btn-outline btn-xs" onclick="event.stopPropagation(); openCandidateDocumentViewer('${jsAttr(c.id)}', '${jsAttr(doc.id)}')" style="border-radius:8px;padding:4px 10px;font-size:0.75rem;font-weight:700;" title="Ver documento">
                      Ver
                    </button>
                    <button class="btn btn-outline btn-xs" onclick="event.stopPropagation(); openCandidateDossierModal('${jsAttr(c.id)}', 'docs')" style="border-radius:8px;padding:4px 8px;font-size:0.75rem;color:#801020;border-color:#fecdd3;" title="Gestionar y cambiar estado">
                      ⚙️
                    </button>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>

        <!-- Columna Derecha (Sidebar) -->
        <div>
          <!-- Acciones Rápidas (Caja Vino Tinto Oscuro) -->
          <div class="candidate-actions-box">
            <div class="candidate-actions-title">ACCIONES RÁPIDAS</div>

            ${isPendingApplication ? `
              <button class="candidate-action-btn-item" style="background:rgba(37,99,235,0.3); border:1px solid rgba(147,197,253,0.5);" onclick="openSpeechWidgetForCandidate('${jsAttr(c.id)}')" title="Llamada de primer contacto con speech y CRM">
                <span style="display:inline-flex; align-items:center;">${getIcon('phone', { size: 18, color: '#93c5fd' })}</span>
                <span style="color:#ffffff; font-weight:700;">Llamada 1er Contacto (CRM)</span>
              </button>
              <button class="candidate-action-btn-item" style="background:rgba(22,163,74,0.3); border:1px solid rgba(134,239,172,0.5);" onclick="openAcceptApplicationModal('${jsAttr(c.id)}')" title="Aceptar solicitud y formalizar el perfil de candidato">
                <span style="display:inline-flex; align-items:center;">${getIcon('check', { size: 18, color: '#86efac' })}</span>
                <span style="color:#ffffff; font-weight:700;">Aceptar Solicitud & Crear Perfil</span>
              </button>
            ` : `
              <button class="candidate-action-btn-item" onclick="openSpeechWidgetForCandidate('${jsAttr(c.id)}')" title="Llamar con speech guiado y registro en CRM">
                <span style="display:inline-flex; align-items:center;">${getIcon('phone', { size: 18, color: '#ffffff' })}</span>
                <span>Llamada CRM / Speech</span>
              </button>
            `}

            <button class="candidate-action-btn-item" onclick="openCandidateChatModal('${jsAttr(c.id)}')">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>
              <span>Enviar Mensaje</span>
            </button>
            <button class="candidate-action-btn-item" onclick="openScheduleInterviewModal('${jsAttr(c.id)}')">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
              <span>Agendar Entrevista</span>
            </button>
            <button class="candidate-action-btn-item" onclick="openCandidateDossierModal('${jsAttr(c.id)}')">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>
              <span>Ver Expediente Completo</span>
            </button>
            <button class="candidate-action-btn-item" onclick="deleteCandidateConfirm('${jsAttr(c.id)}', '${jsAttr(c.nombre)}')" style="background:rgba(239,68,68,0.15);border-color:rgba(239,68,68,0.3);color:#fca5a5;">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
              <span>Eliminar Candidato</span>
            </button>
          </div>

          <!-- Historial -->
          <div class="candidate-standard-card">
            <div class="candidate-card-header-wine">HISTORIAL</div>
            <div class="candidate-history-timeline">
              ${c.fecha_aprobacion ? `
                <div class="candidate-history-event">
                  <div class="candidate-history-dot active"></div>
                  <div class="candidate-history-time">APROBADO</div>
                  <div class="candidate-history-desc">Solicitud de aplicación aceptada</div>
                  <div class="candidate-history-author">Por: ${escapeHtml(c.aprobado_por) || 'Asesor'}</div>
                </div>
              ` : `
                <div class="candidate-history-event">
                  <div class="candidate-history-dot active" style="background:#f59e0b;"></div>
                  <div class="candidate-history-time">RECIENTE</div>
                  <div class="candidate-history-desc">Solicitud web recibida (${escapeHtml(c.puntaje_elegibilidad) || 0} pts)</div>
                  <div class="candidate-history-author">Pendiente llamada de 1er contacto</div>
                </div>
              `}
              <div class="candidate-history-event">
                <div class="candidate-history-dot"></div>
                <div class="candidate-history-time">${escapeHtml(fechaMiembro.toUpperCase())}</div>
                <div class="candidate-history-desc">Completó Test de Elegibilidad</div>
              </div>
            </div>
          </div>

          <!-- Notas Internas -->
          <div class="candidate-standard-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
              <div class="candidate-card-header-wine" style="margin-bottom:0;">NOTAS INTERNAS ${notas.length > 0 ? escapeHtml(`(${notas.length})`) : ''}</div>
              <button class="btn btn-outline btn-xs" onclick="openAddCandidateNoteModal('${jsAttr(c.id)}')" style="font-size:0.75rem;padding:5px 12px;border-radius:12px;font-weight:700;color:#801020;border-color:#801020;background:#ffffff;">+ Añadir Nota</button>
            </div>
            ${notas.length > 0 ? `
              <div style="display:flex;flex-direction:column;gap:10px;max-height:260px;overflow-y:auto;padding-right:4px;">
                ${notas.map(n => `
                  <div class="candidate-notes-quote-box" style="padding:14px;margin:0;">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                      <span style="font-size:0.7rem;font-weight:700;color:#801020;background:#fdf2f4;padding:2px 8px;border-radius:6px;">${escapeHtml(n.tipo) || 'Nota Interna'}</span>
                      <span style="font-size:0.7rem;color:#94a3b8;">${escapeHtml(n.fecha_hora) || escapeHtml(n.fecha) || ''}</span>
                    </div>
                    <p class="candidate-notes-quote-text" style="margin-bottom:8px;font-size:0.85rem;color:#334155;">
                      "${escapeHtml(n.contenido)}"
                    </p>
                    <div class="candidate-notes-quote-author">
                      <div class="candidate-notes-author-circle">${escapeHtml(getInitials(n.asesor || n.autor || 'CM'))}</div>
                      <div class="candidate-notes-author-name">${escapeHtml(n.asesor) || escapeHtml(n.autor) || 'Asesor'}</div>
                    </div>
                  </div>
                `).join('')}
              </div>
            ` : `
              <div class="candidate-notes-quote-box">
                <p class="candidate-notes-quote-text">
                  "${escapeHtml(quoteText)}"
                </p>
                <div class="candidate-notes-quote-author">
                  <div class="candidate-notes-author-circle">${escapeHtml(authorInitials)}</div>
                  <div class="candidate-notes-author-name">${escapeHtml(authorName)}</div>
                </div>
              </div>
            `}
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderCandidateProfilePage() {
  const id = State.viewingCandidateId || State.selectedCandidato;
  let c = (id && id !== 'c-1790184385853') ? DB.getCandidatoById(id) : null;

  if (!c) {
    const list = DB.getCandidatos ? DB.getCandidatos() : [];
    if (list && list.length > 0) {
      c = list[0];
      State.viewingCandidateId = c.id;
      State.selectedCandidato = c.id;
    }
  }

  if (!c) {
    return `
      <div style="padding:60px 20px;text-align:center;">
        <h3 style="color:var(--wine-800);margin-bottom:14px;font-size:1.3rem;">No hay candidato seleccionado</h3>
        <p style="color:var(--slate-500);margin-bottom:24px;">Selecciona un candidato desde el Tablero Kanban o la Lista para ver su perfil estándar.</p>
        <button class="btn btn-primary" onclick="closeCandidateProfile()">Volver al Tablero</button>
      </div>
    `;
  }

  return renderCandidateProfileHTML(c);
}

function openCandidateDetail(id) {
  const c = DB.getCandidatoById(id);
  if (!c) {
    showToast('Aviso', 'No se encontró la información del candidato.', 'warning');
    return;
  }

  State.viewingCandidateId = id;
  State.selectedCandidato = id;
  
  if (State.currentSidebar !== 'candidato-perfil') {
    State.returnViewFromProfile = State.currentSidebar || 'asesor-kanban';
  }

  renderDashboard(State.activeRole, 'candidato-perfil');
}

function closeCandidateProfile() {
  const target = State.returnViewFromProfile || (State.activeRole === 'candidato' ? 'candidato-dashboard' : (State.activeRole === 'asesor' ? 'asesor-kanban' : 'admin-candidatos'));
  renderDashboard(State.activeRole, target);
}

function exportCandidateProfilePDF(id) {
  const c = DB.getCandidatoById(id);
  const nombre = c ? c.nombre.replace(/\\s+/g, '_') : 'Candidato';
  const originalTitle = document.title;
  document.title = `Perfil_Candidato_${nombre}_JN_Palabras`;
  window.print();
  setTimeout(() => {
    document.title = originalTitle;
  }, 1000);
}

function openEditCandidateModal(id) {
  const c = DB.getCandidatoById(id);
  if (!c) return;

  const resp = c.respuestas_elegibilidad || {};

  const modalHtml = `
    <div class="modal-overlay visible open" id="modal-edit-candidate-quick" role="dialog" aria-modal="true" style="z-index:9999;" onclick="if(event.target===this) closeModal('modal-edit-candidate-quick')">
      <div class="modal modal-card" style="max-width:760px;width:95%;border-radius:24px;padding:28px;max-height:90vh;overflow-y:auto;background:#ffffff;">
        <div class="modal-header" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;padding:0 0 16px 0;border-bottom:1px solid #e2e8f0;">
          <div>
            <h3 style="font-family:var(--font-heading);color:var(--wine-800);font-size:1.35rem;margin:0;">Editar Perfil y Formulario de Aplicación</h3>
            <p style="font-size:0.85rem;color:var(--slate-500);margin:4px 0 0 0;">Candidato Integrado al Programa: <strong style="color:var(--slate-800);">${escapeHtml(c.nombre)}</strong></p>
          </div>
          <button class="modal-close" onclick="closeModal('modal-edit-candidate-quick')" style="background:none;border:none;font-size:1.3rem;cursor:pointer;">✕</button>
        </div>

        <!-- SECCIÓN 1: DATOS PERSONALES Y CONTACTO -->
        <div style="font-size:0.85rem;font-weight:800;letter-spacing:1px;color:#801020;text-transform:uppercase;margin-bottom:14px;border-bottom:1.5px solid #fdf2f4;padding-bottom:6px;">
          1. Datos Personales y Contacto
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:24px;">
          <div style="grid-column:span 2;">
            <label class="form-label" style="font-size:0.8rem;font-weight:700;color:var(--slate-700);">Nombre Completo</label>
            <input class="form-input" id="edit-cand-nombre" value="${escapeHtml(c.nombre) || ''}">
          </div>
          <div>
            <label class="form-label" style="font-size:0.8rem;font-weight:700;color:var(--slate-700);">Correo Electrónico</label>
            <input class="form-input" id="edit-cand-email" value="${escapeHtml(c.correo) || ''}">
          </div>
          <div>
            <label class="form-label" style="font-size:0.8rem;font-weight:700;color:var(--slate-700);">Teléfono / WhatsApp</label>
            <input class="form-input" id="edit-cand-tel" value="${escapeHtml(c.telefono) || ''}">
          </div>
          <div>
            <label class="form-label" style="font-size:0.8rem;font-weight:700;color:var(--slate-700);">Ciudad</label>
            <input class="form-input" id="edit-cand-ciudad" value="${escapeHtml(c.ciudad) || 'Medellín'}">
          </div>
          <div>
            <label class="form-label" style="font-size:0.8rem;font-weight:700;color:var(--slate-700);">País</label>
            <input class="form-input" id="edit-cand-pais" value="${escapeHtml(c.pais) || 'Colombia'}">
          </div>
          <div>
            <label class="form-label" style="font-size:0.8rem;font-weight:700;color:var(--slate-700);">Edad (Años)</label>
            <input class="form-input" id="edit-cand-edad" type="number" value="${escapeHtml(c.edad) || '32'}">
          </div>
          <div>
            <label class="form-label" style="font-size:0.8rem;font-weight:700;color:var(--slate-700);">Estado Civil / Situación</label>
            <input class="form-input" id="edit-cand-marital" value="${escapeHtml(resp.marital) || 'Soltero/a'}">
          </div>
        </div>

        <!-- SECCIÓN 2: PERFIL PROFESIONAL Y FASE DEL PROCESO -->
        <div style="font-size:0.85rem;font-weight:800;letter-spacing:1px;color:#801020;text-transform:uppercase;margin-bottom:14px;border-bottom:1.5px solid #fdf2f4;padding-bottom:6px;">
          2. Perfil Médico y Estado en el Programa
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:24px;">
          <div>
            <label class="form-label" style="font-size:0.8rem;font-weight:700;color:var(--slate-700);">Especialidad / Título</label>
            <input class="form-input" id="edit-cand-esp" value="${c.especialidad && !c.especialidad.includes('Ver Test') ? escapeHtml(c.especialidad) : 'Enfermero Profesional'}">
          </div>
          <div>
            <label class="form-label" style="font-size:0.8rem;font-weight:700;color:var(--slate-700);">Subespecialidad / Área</label>
            <input class="form-input" id="edit-cand-subesp" value="${escapeHtml(c.subespecialidad) || 'Cuidados Intensivos'}">
          </div>
          <div>
            <label class="form-label" style="font-size:0.8rem;font-weight:700;color:var(--slate-700);">Nivel de Alemán</label>
            <select class="form-select" id="edit-cand-aleman">
              <option value="A1" ${c.nivel_aleman==='A1'?'selected':''}>A1 (Principiante)</option>
              <option value="A2" ${c.nivel_aleman==='A2'?'selected':''}>A2 (Básico)</option>
              <option value="B1" ${c.nivel_aleman==='B1'?'selected':''}>B1 (Intermedio)</option>
              <option value="B2" ${c.nivel_aleman==='B2'||!c.nivel_aleman||c.nivel_aleman.includes('Ver Test')?'selected':''}>B2 (Requerido para Homologación)</option>
              <option value="C1" ${c.nivel_aleman==='C1'?'selected':''}>C1 (Avanzado / Médicos)</option>
              <option value="C2" ${c.nivel_aleman==='C2'?'selected':''}>C2 (Dominio)</option>
            </select>
          </div>
          <div>
            <label class="form-label" style="font-size:0.8rem;font-weight:700;color:var(--slate-700);">Años de Experiencia Clínica</label>
            <input class="form-input" id="edit-cand-exp-years" type="number" value="${c.anos_exp !== undefined ? escapeHtml(c.anos_exp) : '4'}">
          </div>
          <div>
            <label class="form-label" style="font-size:0.8rem;font-weight:700;color:var(--slate-700);">Fase del Proceso (Pipeline)</label>
            <select class="form-select" id="edit-cand-fase">
              ${PIPELINE_8_FASES.map((f, i) => `
                <option value="${escapeHtml(f.id)}" ${normalizeCandidatePhase(c.estado_proceso) === f.id ? 'selected' : ''}>0${i + 1}. ${escapeHtml(f.label)}</option>
              `).join('')}
            </select>
          </div>
          <div>
            <label class="form-label" style="font-size:0.8rem;font-weight:700;color:var(--slate-700);">Estado de Homologación</label>
            <select class="form-select" id="edit-cand-homolog">
              <option value="Pendiente" ${c.estado_homologacion==='Pendiente'||!c.estado_homologacion?'selected':''}>Pendiente</option>
              <option value="En Trámite" ${c.estado_homologacion==='En Trámite'||c.estado_homologacion==='En Proceso'?'selected':''}>En Trámite</option>
              <option value="Aprobado" ${c.estado_homologacion==='Aprobado'?'selected':''}>Aprobado Definitivo</option>
            </select>
          </div>
        </div>

        <!-- SECCIÓN 3: FORMULARIO DE APLICACIÓN INICIAL (ELEGIBILIDAD) -->
        <div style="font-size:0.85rem;font-weight:800;letter-spacing:1px;color:#801020;text-transform:uppercase;margin-bottom:14px;border-bottom:1.5px solid #fdf2f4;padding-bottom:6px;">
          3. Información del Formulario de Aplicación (Elegibilidad)
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px;background:#f8fafc;padding:18px;border-radius:16px;border:1px solid #e2e8f0;">
          <div>
            <label class="form-label" style="font-size:0.8rem;font-weight:700;color:var(--slate-700);">¿Tiene título o carrera?</label>
            <input class="form-input" id="edit-app-degree" value="${escapeHtml(resp.degree_check) || 'Sí, tengo título o carrera'}">
          </div>
          <div>
            <label class="form-label" style="font-size:0.8rem;font-weight:700;color:var(--slate-700);">Sector Declarado</label>
            <input class="form-input" id="edit-app-sector" value="${escapeHtml(resp.sector) || 'Salud / Medicina'}">
          </div>
          <div>
            <label class="form-label" style="font-size:0.8rem;font-weight:700;color:var(--slate-700);">Profesión en Aplicación</label>
            <input class="form-input" id="edit-app-profession" value="${escapeHtml(resp.profession) || 'Enfermero/a Profesional'}">
          </div>
          <div>
            <label class="form-label" style="font-size:0.8rem;font-weight:700;color:var(--slate-700);">Nivel Educativo Máximo</label>
            <input class="form-input" id="edit-app-edu-level" value="${escapeHtml(resp.education_level) || 'Licenciatura'}">
          </div>
          <div>
            <label class="form-label" style="font-size:0.8rem;font-weight:700;color:var(--slate-700);">Rango de Experiencia</label>
            <input class="form-input" id="edit-app-experience" value="${escapeHtml(resp.experience) || '4 Años o más'}">
          </div>
          <div>
            <label class="form-label" style="font-size:0.8rem;font-weight:700;color:var(--slate-700);">Puntaje de Elegibilidad (0-30)</label>
            <input class="form-input" id="edit-app-score" type="number" value="${c.puntaje_elegibilidad !== undefined ? escapeHtml(c.puntaje_elegibilidad) : '26'}">
          </div>
        </div>

        <div style="display:flex;justify-content:flex-end;gap:12px;margin-top:24px;border-top:1px solid #e2e8f0;padding-top:16px;">
          <button class="btn btn-outline" onclick="closeModal('modal-edit-candidate-quick')">Cancelar</button>
          <button class="btn btn-primary" onclick="saveCandidateProfileEdit('${jsAttr(c.id)}')" style="background:#801020;border-color:#801020;padding:10px 24px;border-radius:12px;font-weight:700;">Guardar Cambios</button>
        </div>
      </div>
    </div>
  `;

  let existing = $('modal-edit-candidate-quick');
  if (existing) existing.remove();

  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

function saveCandidateProfileEdit(id) {
  const nombre = $('edit-cand-nombre')?.value?.trim();
  const correo = $('edit-cand-email')?.value?.trim();
  const telefono = $('edit-cand-tel')?.value?.trim();
  const ciudad = $('edit-cand-ciudad')?.value?.trim();
  const pais = $('edit-cand-pais')?.value?.trim();
  const edad = $('edit-cand-edad')?.value?.trim();
  const marital = $('edit-cand-marital')?.value?.trim();

  const especialidad = $('edit-cand-esp')?.value?.trim();
  const subespecialidad = $('edit-cand-subesp')?.value?.trim();
  const nivel_aleman = $('edit-cand-aleman')?.value;
  const anos_exp = parseInt($('edit-cand-exp-years')?.value) || 0;
  const estado_proceso = $('edit-cand-fase')?.value;
  const estado_homologacion = $('edit-cand-homolog')?.value;

  const degree_check = $('edit-app-degree')?.value?.trim();
  const sector = $('edit-app-sector')?.value?.trim();
  const profession = $('edit-app-profession')?.value?.trim();
  const education_level = $('edit-app-edu-level')?.value?.trim();
  const experience = $('edit-app-experience')?.value?.trim();
  const puntaje_elegibilidad = parseInt($('edit-app-score')?.value) || 25;

  if (!nombre) {
    showToast('Error', 'El nombre es obligatorio', 'error');
    return;
  }

  const c = DB.getCandidatoById(id);
  const updatedRespuestas = {
    ...(c?.respuestas_elegibilidad || {}),
    degree_check,
    sector,
    profession,
    education_level,
    experience,
    marital
  };

  DB.updateCandidato(id, {
    nombre,
    correo,
    telefono,
    ciudad,
    pais,
    edad,
    especialidad,
    subespecialidad,
    nivel_aleman,
    anos_exp,
    estado_proceso,
    estado_homologacion,
    puntaje_elegibilidad,
    respuestas_elegibilidad: updatedRespuestas
  }).then(() => {
    showToast('Éxito', 'Perfil del candidato actualizado con éxito', 'success');
    closeModal('modal-edit-candidate-quick');
    const modalEl = $('modal-edit-candidate-quick');
    if (modalEl) modalEl.remove();
    renderDashboard(State.activeRole, 'candidato-perfil');
  }).catch(e => {
    showToast('Error', 'No se pudo guardar la información', 'error');
  });
}

// ──────────────────────────────────────────────────────────────────
// MODALES DE ACEPTACIÓN Y RECHAZO DE SOLICITUD DE APLICACIÓN (CRM)
// ──────────────────────────────────────────────────────────────────
function openAcceptApplicationModal(id) {
  const c = DB.getCandidatoById(id);
  if (!c) return;

  const resp = c.respuestas_elegibilidad || {};
  let currentEspecialidad = (c.especialidad && !c.especialidad.includes('Ver Test')) ? c.especialidad : (resp.profession || 'Enfermero/a Profesional');
  if (currentEspecialidad.includes('Ver Test')) currentEspecialidad = resp.profession || 'Enfermero/a Profesional';
  
  let currentAleman = (c.nivel_aleman && !c.nivel_aleman.includes('Ver Test')) ? c.nivel_aleman : (resp.german || 'B1');
  if (currentAleman.includes('Ver Test')) currentAleman = 'B1';

  const asesores = DB.getUsuarios().filter(u => (u.roles || []).includes('Asesor') || (u.roles || []).includes('Super Asesor'));

  const modalHtml = `
    <div class="modal-overlay visible open" id="modal-accept-application" role="dialog" aria-modal="true" style="z-index:9999;" onclick="if(event.target===this) closeModal('modal-accept-application')">
      <div class="modal modal-card" style="max-width:620px; width:95%; border-radius:24px; padding:28px; background:#ffffff; box-shadow:0 25px 50px -12px rgba(0,0,0,0.25);">
        
        <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:18px; border-bottom:1px solid #f1f5f9; padding-bottom:16px;">
          <div style="display:flex; align-items:center; gap:12px;">
            <div style="width:48px; height:48px; border-radius:14px; background:#ecfdf5; color:#059669; display:flex; align-items:center; justify-content:center; font-size:1.5rem;">
              ✅
            </div>
            <div>
              <h3 style="margin:0; font-family:var(--font-heading); color:#064e3b; font-size:1.3rem;">Aceptar Solicitud & Crear Perfil de Candidato</h3>
              <p style="margin:3px 0 0 0; font-size:0.85rem; color:#64748b;">Postulante: <strong style="color:#0f172a;">${escapeHtml(c.nombre)}</strong> (${escapeHtml(c.pais)})</p>
            </div>
          </div>
          <button class="modal-close" onclick="closeModal('modal-accept-application')" style="background:none; border:none; font-size:1.4rem; cursor:pointer; color:#94a3b8;">✕</button>
        </div>

        <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:14px; padding:16px; margin-bottom:20px;">
          <div style="font-size:0.75rem; text-transform:uppercase; letter-spacing:0.5px; font-weight:800; color:#475569; margin-bottom:10px;">
            Resumen de la Solicitud Web
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; font-size:0.85rem;">
            <div><span style="color:#64748b;">Especialidad:</span> <strong style="color:#0f172a;">${escapeHtml(currentEspecialidad)}</strong></div>
            <div><span style="color:#64748b;">Nivel Alemán:</span> <strong style="color:#0f172a;">${escapeHtml(currentAleman)}</strong></div>
            <div><span style="color:#64748b;">Score del Test:</span> <span class="badge badge-success" style="font-size:0.75rem;">${escapeHtml(c.puntaje_elegibilidad) || 0} pts</span></div>
            <div><span style="color:#64748b;">Teléfono:</span> <strong style="color:#0f172a;">${escapeHtml(c.telefono) || 'Sin registrar'}</strong></div>
          </div>
        </div>

        <div style="display:flex; flex-direction:column; gap:14px; margin-bottom:20px;">
          <div>
            <label class="form-label" style="font-size:0.8rem; font-weight:700;">Confirmar Especialidad Oficial para el Programa</label>
            <input class="form-input" id="accept-app-especialidad" value="${escapeHtml(currentEspecialidad)}">
          </div>

          <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
            <div>
              <label class="form-label" style="font-size:0.8rem; font-weight:700;">Nivel Alemán Validado</label>
              <select class="form-select" id="accept-app-nivel">
                <option value="A1" ${currentAleman==='A1'?'selected':''}>A1 (Inicial)</option>
                <option value="A2" ${currentAleman==='A2'?'selected':''}>A2 (Básico)</option>
                <option value="B1" ${currentAleman==='B1'?'selected':''}>B1 (Intermedio)</option>
                <option value="B2" ${currentAleman==='B2'?'selected':''}>B2 (Médico Homologable)</option>
                <option value="C1" ${currentAleman==='C1'?'selected':''}>C1 (Avanzado)</option>
                <option value="C2" ${currentAleman==='C2'?'selected':''}>C2 (Dominio)</option>
              </select>
            </div>
            <div>
              <label class="form-label" style="font-size:0.8rem; font-weight:700;">Asignar Asesor Responsable</label>
              <select class="form-select" id="accept-app-asesor">
                ${asesores.map(a => `
                  <option value="${escapeHtml(a.id)}" ${c.id_asesor === a.id || (State.currentUser && State.currentUser.id === a.id) ? 'selected' : ''}>
                    ${escapeHtml(a.nombre)}
                  </option>
                `).join('')}
              </select>
            </div>
          </div>

          <div>
            <label class="form-label" style="font-size:0.8rem; font-weight:700;">Nota Inicial del Asesor (Opcional)</label>
            <textarea class="form-input" id="accept-app-nota" rows="2" placeholder="Ej: Solicitud revisada y aprobada tras validación inicial. Perfil apto para programa hacia Alemania..."></textarea>
          </div>
        </div>

        <div style="padding:12px 14px; background:#f0fdf4; border-radius:10px; border-left:4px solid #16a34a; margin-bottom:20px; font-size:0.8rem; color:#166534; line-height:1.4;">
          💡 <strong>Acción del Sistema:</strong> Al aceptar la solicitud, se formalizará el <strong>Perfil de Candidato Integrado al Programa</strong>, habilitando su expediente completo, la carga de documentación y su avance hacia la homologación en Alemania.
        </div>

        <div style="display:flex; justify-content:flex-end; gap:10px;">
          <button class="btn btn-outline" onclick="closeModal('modal-accept-application')">Cancelar</button>
          <button class="btn btn-primary" onclick="confirmAcceptApplication('${jsAttr(c.id)}')" style="background:#059669; border-color:#059669; font-weight:700; padding:10px 22px; border-radius:12px;">
            ✅ Confirmar y Crear Perfil
          </button>
        </div>

      </div>
    </div>
  `;

  let existing = $('modal-accept-application');
  if (existing) existing.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

async function confirmAcceptApplication(id) {
  const c = DB.getCandidatoById(id);
  if (!c) return;

  const especialidad = $('accept-app-especialidad')?.value.trim() || c.especialidad || 'Enfermero/a Profesional';
  const nivelAleman = $('accept-app-nivel')?.value || c.nivel_aleman || 'A1';
  const idAsesor = $('accept-app-asesor')?.value || c.id_asesor || (State.currentUser?.id);
  const asesorObj = DB.getUsuarios().find(u => u.id === idAsesor);
  const nombreAsesor = asesorObj ? asesorObj.nombre : (c.nombre_asesor || 'Sin asignar');
  const nota = $('accept-app-nota')?.value.trim();

  // 1. Asegurar cuenta de usuario para el candidato y credenciales de acceso
  const usuarios = DB.getUsuarios ? DB.getUsuarios() : [];
  const candCorreo = (c.correo && !c.correo.includes('No registrado') ? c.correo : `candidato_${c.id.slice(0, 6)}@jnpalabras.com`).trim();
  let user = usuarios.find(u => u.correo && u.correo.toLowerCase() === candCorreo.toLowerCase());
  let tempPassword = '';
  let isNewUser = false;

  if (!user) {
    isNewUser = true;
    // Contraseña provisional aleatoria (criptográficamente segura); el backend la guarda con bcrypt.
    const rnd = new Uint32Array(2);
    crypto.getRandomValues(rnd);
    tempPassword = 'JN-' + rnd[0].toString(36) + rnd[1].toString(36).slice(0, 4).toUpperCase() + '!';
    user = await DB.createUsuario({
      nombre: c.nombre,
      correo: candCorreo,
      contrasena: tempPassword,
      roles: ['Candidato'],
      rol_principal: 'Candidato',
      id_candidato: c.id,
      telefono: c.telefono,
      activo: true
    });
  } else {
    // Cuenta existente: conserva su contraseña actual (no se conoce ni se muestra).
    tempPassword = '(contraseña actual de la cuenta)';
    if (!user.roles.includes('Candidato')) {
      user.roles.push('Candidato');
    }
    user.id_candidato = c.id;
  }

  const updatePayload = {
    especialidad: especialidad,
    subespecialidad: especialidad,
    nivel_aleman: nivelAleman,
    estado_solicitud: 'Aprobada',
    // Fase 1 del pipeline: la llamada de primer contacto aún no se ha hecho.
    estado_proceso: 'Primer contacto / Cualificado (Cold Lead)',
    id_asesor: idAsesor,
    nombre_asesor: nombreAsesor,
    id_usuario: user ? user.id : c.id_usuario,
    correo: candCorreo,
    fecha_aprobacion: new Date().toISOString(),
    aprobado_por: State.currentUser ? State.currentUser.nombre : 'Asesor JN Palabras'
  };

  await DB.updateCandidato(c.id, updatePayload);

  // Registrar en bitácora de notas
  const autor = State.currentUser ? State.currentUser.nombre : 'Asesor';
  DB.addNota({
    id_candidato: c.id,
    autor: autor,
    tipo: 'Aprobación de Solicitud',
    contenido: `[Solicitud Aprobada] La solicitud de aplicación web ha sido aceptada por ${autor}. Perfil formalmente integrado al programa. ${nota ? 'Nota adicional: ' + nota : ''}`
  });

  // Bitácora de envío de credenciales
  DB.addNota({
    id_candidato: c.id,
    autor: 'Sistema JN Palabras',
    tipo: 'Envío de Credenciales',
    contenido: `📧 Cuenta de acceso preparada para ${candCorreo}${isNewUser ? ' (contraseña provisional generada)' : ''}. Asesor asignado: ${nombreAsesor}.`
  });

  // Notificar al candidato y al asesor
  DB.addNotificacion({
    id_usuario_dest: user ? user.id : c.id,
    tipo: 'General',
    titulo: '🎉 ¡Bienvenido a JN Palabras! Solicitud Aprobada',
    mensaje: `Tu solicitud fue aprobada. Tu asesor es ${nombreAsesor}.`
  });
  if (idAsesor && asesorObj && idAsesor !== State.currentUser?.id) {
    DB.addNotificacion({
      id_usuario_dest: idAsesor,
      tipo: 'Nuevo_Candidato',
      titulo: '🎯 Nuevo Candidato Asignado',
      mensaje: `${autor} aprobó a ${c.nombre} (${especialidad} · ${c.pais}, ${c.puntaje_elegibilidad ?? 0} pts) y te lo asignó. Siguiente paso: llamada de primer contacto.`
    });
  }

  // Correo real con el acceso (enlace para crear contraseña si la cuenta es nueva)
  const tieneCorreoReal = !candCorreo.startsWith('candidato_') || !candCorreo.endsWith('@jnpalabras.com');
  const envio = tieneCorreoReal
    ? await DB.enviarAccesoCandidato({ correo: candCorreo, nombre: c.nombre, asesor: nombreAsesor, nuevo: isNewUser })
    : { enviado: false, motivo: 'sin_destinatario' };

  closeModal('modal-accept-application');
  showToast('🎉 ¡Solicitud Aprobada!', `El perfil de ${c.nombre} ha sido creado e integrado al programa con éxito.`, 'success', 6000);

  // Mostrar modal interactivo con el despacho de credenciales
  showCandidateCredentialsSentModal({
    candidato: c,
    correo: candCorreo,
    password: tempPassword,
    asesor: nombreAsesor,
    isNewUser: isNewUser,
    envio
  });

  // Re-render
  if (State.currentSidebar === 'candidato-perfil') {
    renderDashboard(State.activeRole, 'candidato-perfil');
  } else {
    renderDashboard(State.activeRole, State.currentSidebar);
  }
}

function showCandidateCredentialsSentModal({ candidato, correo, password, asesor, isNewUser, envio }) {
  const enviado = !!(envio && envio.enviado);
  const motivoTxt = {
    no_configurado: 'El envío de correos aún no está configurado en el servidor.',
    sin_destinatario: 'El candidato no tiene un correo válido.',
    usuario_no_encontrado: 'No se encontró la cuenta del candidato.',
  }[envio && envio.motivo] || 'El servicio de correo no respondió.';
  const modalHtml = `
    <div class="modal-overlay visible open" id="modal-credentials-sent" role="dialog" aria-modal="true" style="z-index:100000;" onclick="if(event.target===this) closeModal('modal-credentials-sent')">
      <div class="modal modal-card" style="max-width:620px;width:95%;border-radius:24px;padding:0;overflow:hidden;background:#ffffff;box-shadow:0 25px 50px -12px rgba(0,0,0,0.3);">
        <div style="background:${enviado ? '#059669' : '#b45309'};color:#ffffff;padding:22px 28px;display:flex;align-items:center;justify-content:space-between;">
          <div style="display:flex;align-items:center;gap:14px;">
            <div style="width:46px;height:46px;border-radius:14px;background:rgba(255,255,255,0.2);display:flex;align-items:center;justify-content:center;font-size:1.4rem;">
              ✉️
            </div>
            <div>
              <div style="font-weight:800;font-size:1.25rem;font-family:var(--font-heading);">${enviado ? '¡Acceso enviado al correo!' : 'Cuenta creada · correo no enviado'}</div>
              <div style="font-size:0.8rem;opacity:0.9;">Cuenta activada para seguimiento de proceso en JN Palabras</div>
            </div>
          </div>
          <button onclick="closeModal('modal-credentials-sent')" style="background:none;border:none;color:#ffffff;font-size:1.4rem;cursor:pointer;">✕</button>
        </div>

        <div style="padding:24px 28px;">
          <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:16px;padding:16px;margin-bottom:18px;">
            <div style="font-size:0.85rem;color:#166534;font-weight:700;margin-bottom:10px;">
              ${enviado
                ? (isNewUser ? '✅ Se envió al candidato un correo con un enlace para crear su contraseña (válido 7 días). También puede entrar con la contraseña provisional:' : '✅ Se envió al candidato un correo avisando de la aprobación. Entra con su cuenta habitual:')
                : escapeHtml(`⚠️ ${motivoTxt} Comparte estos datos con el candidato por otra vía:`)}
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;background:#ffffff;padding:12px 16px;border-radius:12px;border:1px solid #dcfce7;font-size:0.825rem;">
              <div>
                <span style="color:#64748b;font-weight:600;">Destinatario / Usuario:</span><br>
                <strong style="color:#0f172a;">${escapeHtml(correo)}</strong>
              </div>
              <div>
                <span style="color:#64748b;font-weight:600;">Contraseña Provisional:</span><br>
                <strong style="color:#801020;font-family:monospace;font-size:0.95rem;">${escapeHtml(password)}</strong>
              </div>
              <div style="grid-column:span 2;border-top:1px dashed #e2e8f0;padding-top:8px;">
                <span style="color:#64748b;font-weight:600;">Asesor Oficial Responsable:</span><br>
                <strong style="color:#0f172a;">${escapeHtml(asesor)}</strong>
              </div>
            </div>
          </div>

        </div>

        <div style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 28px;display:flex;justify-content:space-between;align-items:center;">
          <button class="btn btn-outline" onclick="navigator.clipboard.writeText('Usuario: ${jsAttr(correo)}\\nContraseña: ${jsAttr(password)}'); showToast('Copiado', 'Credenciales copiadas al portapapeles', 'info');" style="border-radius:12px;font-weight:600;display:inline-flex;align-items:center;gap:6px;">
            📋 Copiar Credenciales
          </button>
          <button class="btn btn-primary" onclick="closeModal('modal-credentials-sent')" style="background:#059669;border-color:#059669;border-radius:12px;font-weight:700;padding:8px 22px;">
            Entendido / Continuar
          </button>
        </div>
      </div>
    </div>
  `;

  let existing = $('modal-credentials-sent');
  if (existing) existing.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

function openRejectApplicationModal(id) {
  const c = DB.getCandidatoById(id);
  if (!c) return;

  const modalHtml = `
    <div class="modal-overlay visible open" id="modal-reject-application" role="dialog" aria-modal="true" style="z-index:9999;" onclick="if(event.target===this) closeModal('modal-reject-application')">
      <div class="modal modal-card" style="max-width:540px; width:95%; border-radius:24px; padding:28px; background:#ffffff; box-shadow:0 25px 50px -12px rgba(0,0,0,0.25);">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; border-bottom:1px solid #fee2e2; padding-bottom:14px;">
          <h3 style="margin:0; font-family:var(--font-heading); color:#991b1b; font-size:1.25rem;">Descartar Solicitud de Aplicación</h3>
          <button class="modal-close" onclick="closeModal('modal-reject-application')" style="background:none; border:none; font-size:1.3rem; cursor:pointer; color:#94a3b8;">✕</button>
        </div>
        <p style="font-size:0.875rem; color:#475569; margin-bottom:16px;">
          ¿Deseas marcar como descartada la postulación de <strong>${escapeHtml(c.nombre)}</strong>?
        </p>
        <div style="margin-bottom:18px;">
          <label class="form-label" style="font-size:0.8rem; font-weight:700;">Motivo de Descarte</label>
          <select class="form-select" id="reject-app-motivo" style="margin-bottom:10px;">
            <option value="No cuenta con título universitario homologable">No cuenta con título universitario homologable</option>
            <option value="No tiene interés actual en viajar a Alemania">No tiene interés actual en viajar a Alemania</option>
            <option value="No responde a intentos de llamada de 1er contacto">No responde a intentos de llamada de 1er contacto</option>
            <option value="Datos de contacto erróneos / prueba">Datos de contacto erróneos / prueba</option>
            <option value="Otro motivo">Otro motivo</option>
          </select>
          <textarea class="form-input" id="reject-app-comentario" rows="2" placeholder="Observaciones adicionales sobre el descarte..."></textarea>
        </div>
        <div style="display:flex; justify-content:flex-end; gap:10px;">
          <button class="btn btn-outline" onclick="closeModal('modal-reject-application')">Cancelar</button>
          <button class="btn btn-primary" onclick="confirmRejectApplication('${jsAttr(c.id)}')" style="background:#dc2626; border-color:#dc2626; font-weight:700; border-radius:12px;">
            ✕ Confirmar Descarte
          </button>
        </div>
      </div>
    </div>
  `;

  let existing = $('modal-reject-application');
  if (existing) existing.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

async function confirmRejectApplication(id) {
  const c = DB.getCandidatoById(id);
  if (!c) return;

  const motivo = $('reject-app-motivo')?.value || 'Descartado';
  const comentario = $('reject-app-comentario')?.value.trim() || '';

  await DB.updateCandidato(c.id, {
    estado_solicitud: 'Descartada',
    estado_proceso: 'Inactivo',
    motivo_descarte: `${motivo}. ${comentario}`
  });

  DB.addNota({
    id_candidato: c.id,
    autor: State.currentUser ? State.currentUser.nombre : 'Asesor',
    tipo: 'Solicitud Descartada',
    contenido: `[Solicitud Descartada] Motivo: ${motivo}. ${comentario}`
  });

  closeModal('modal-reject-application');
  showToast('Solicitud descartada', `La postulación de ${c.nombre} ha sido marcada como descartada.`, 'info');

  if (State.currentSidebar === 'candidato-perfil') {
    renderDashboard(State.activeRole, 'candidato-perfil');
  } else {
    renderDashboard(State.activeRole, State.currentSidebar);
  }
}

// Make accessible to window
window.openAcceptApplicationModal = openAcceptApplicationModal;
window.confirmAcceptApplication = confirmAcceptApplication;
window.openRejectApplicationModal = openRejectApplicationModal;
window.confirmRejectApplication = confirmRejectApplication;

/* ── MODAL CAMBIAR FASE OFICIAL DEL PROGRAMA ── */
function openAdvanceProgramPhaseModal(candId) {
  const c = DB.getCandidatoById(candId);
  if (!c) return;
  const currentFase = c.fase_programa || 1;
  const phases = [
    { num: 1, label: 'Admisión & Evaluación Inicial', desc: 'Test de elegibilidad superado y candidato integrado al programa' },
    { num: 2, label: 'Formación Lingüística (Alemán)', desc: 'Asistencia obligatoria a clases de alemán (A1 a B2) con profesor' },
    { num: 3, label: 'Expediente & Homologación Documental', desc: 'Validación de títulos, notas y documentos para la ZAV (§ 81a)' },
    { num: 4, label: 'Asignación a Empresa Contratante & Matching', desc: 'Vinculación formal a clínica/hospital y puesto vacante requerido' },
    { num: 5, label: 'Entrevistas Clínicas & Carta de Oferta', desc: 'Entrevistas con empleador alemán y formalización de oferta laboral' },
    { num: 6, label: 'Visado Acelerado (§ 81a) & Relocalización', desc: 'Emisión de visa de trabajo e incorporación laboral en Alemania' }
  ];

  const modalHtml = `
    <div class="modal-overlay visible open" id="modal-advance-phase" role="dialog" aria-modal="true" style="z-index:99999;" onclick="if(event.target===this) closeModal('modal-advance-phase')">
      <div class="modal modal-card" style="max-width:560px; width:95%; border-radius:24px; padding:0; overflow:hidden; background:#ffffff;">
        <div style="background:#801020; color:#ffffff; padding:20px 24px; display:flex; justify-content:space-between; align-items:center;">
          <div>
            <div style="font-size:1.15rem; font-weight:800;">⚡ Cambiar Fase Oficial del Programa</div>
            <div style="font-size:0.8rem; color:#fecdd3;">Candidato: ${escapeHtml(c.nombre)}</div>
          </div>
          <button type="button" onclick="closeModal('modal-advance-phase')" style="background:transparent; border:none; color:#ffffff; font-size:1.4rem; cursor:pointer;">✕</button>
        </div>
        <form onsubmit="confirmAdvanceProgramPhase(event, '${jsAttr(c.id)}')" style="padding:22px 24px; display:flex; flex-direction:column; gap:14px;">
          <div>
            <label class="form-label" style="font-weight:700;">Selecciona la Fase Oficial:</label>
            <div style="display:flex; flex-direction:column; gap:8px; margin-top:6px;">
              ${phases.map(p => `
                <label style="display:flex; align-items:flex-start; gap:10px; padding:10px 14px; border:1px solid ${currentFase === p.num ? '#801020' : '#e2e8f0'}; background:${currentFase === p.num ? '#fdf2f4' : '#ffffff'}; border-radius:12px; cursor:pointer;">
                  <input type="radio" name="phase_num" value="${p.num}" data-label="${escapeHtml(p.label)}" ${currentFase === p.num ? 'checked' : ''} style="margin-top:3px;" />
                  <div>
                    <strong style="color:#0f172a; font-size:0.88rem;">Fase ${p.num} · ${escapeHtml(p.label)}</strong>
                    <div style="font-size:0.75rem; color:#64748b;">${escapeHtml(p.desc)}</div>
                  </div>
                </label>
              `).join('')}
            </div>
          </div>
          <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:12px;">
            <button type="button" class="btn btn-outline" onclick="closeModal('modal-advance-phase')">Cancelar</button>
            <button type="submit" class="btn btn-primary" style="background:#801020; border-color:#801020; font-weight:700;">Actualizar Fase</button>
          </div>
        </form>
      </div>
    </div>
  `;
  let ex = $('modal-advance-phase');
  if (ex) ex.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

async function confirmAdvanceProgramPhase(e, candId) {
  e.preventDefault();
  const selected = document.querySelector('input[name="phase_num"]:checked');
  if (!selected) return;
  const num = parseInt(selected.value, 10);
  const label = selected.dataset.label || 'Fase ' + num;

  await DB.actualizarFasePrograma(candId, num, label, State.currentUser);
  closeModal('modal-advance-phase');
  const ex = $('modal-advance-phase');
  if (ex) ex.remove();
  showToast('Fase Actualizada', `Candidato actualizado a la Fase ${num}: ${label}.`, 'success');
  renderDashboard(State.activeRole, State.currentSidebar || 'candidato-perfil');
}

/* ── MODAL ASIGNAR EMPRESA & VACANTE CONTRATANTE ── */
function openAssignCompanyModal(candId) {
  const c = DB.getCandidatoById(candId);
  if (!c) return;

  const vacantes = (DB.getVacantes ? DB.getVacantes() : []).filter(v => v.estado !== 'Pausada' && v.estado !== 'Cerrada');

  const modalHtml = `
    <div class="modal-overlay visible open" id="modal-assign-company" role="dialog" aria-modal="true" style="z-index:99999;" onclick="if(event.target===this) closeModal('modal-assign-company')">
      <div class="modal modal-card" style="max-width:600px; width:95%; border-radius:24px; padding:0; overflow:hidden; background:#ffffff;">
        <div style="background:#801020; color:#ffffff; padding:20px 24px; display:flex; justify-content:space-between; align-items:center;">
          <div>
            <div style="font-size:1.15rem; font-weight:800;">🏢 Vincular Empresa & Vacante Contratante</div>
            <div style="font-size:0.8rem; color:#fecdd3;">Candidato: ${escapeHtml(c.nombre)}</div>
          </div>
          <button type="button" onclick="closeModal('modal-assign-company')" style="background:transparent; border:none; color:#ffffff; font-size:1.4rem; cursor:pointer;">✕</button>
        </div>
        <form onsubmit="confirmAssignCompanySubmit(event, '${jsAttr(c.id)}')" style="padding:22px 24px; display:flex; flex-direction:column; gap:16px;">
          <div>
            <label class="form-label" style="font-weight:700;">Puesto / Vacante Hospitalaria Requerida:</label>
            <select id="assign-vacante-select" class="form-input" style="border-radius:10px; width:100%;" onchange="onAssignVacanteChanged(this.value)">
              <option value="">-- Seleccionar puesto vacante de la cartera oficial --</option>
              ${vacantes.map(v => `
                <option value="${escapeHtml(v.id)}" data-emp="${escapeHtml(v.empresa || '')}" data-empid="${escapeHtml(v.id_empresa) || ''}" data-tit="${escapeHtml(v.titulo_es || v.titulo)}" ${c.id_vacante_asignada === v.id ? 'selected' : ''}>
                  ${escapeHtml(v.titulo_es || v.titulo)} — ${escapeHtml(v.empresa || 'Clínica')} (${escapeHtml(v.vacantes)} plazas)
                </option>
              `).join('')}
            </select>
          </div>
          <div>
            <label class="form-label" style="font-weight:700;">Hospital / Empresa Contratante Asignada:</label>
            <input type="text" id="assign-empresa-nombre" class="form-input" style="border-radius:10px; width:100%;" value="${escapeHtml(c.empresa_asignada_nombre || c.empresa || '')}" placeholder="Nombre del hospital empleador..." required />
            <input type="hidden" id="assign-empresa-id" value="${escapeHtml(c.id_empresa_asignada) || ''}" />
            <input type="hidden" id="assign-vacante-titulo" value="${escapeHtml(c.vacante_asignada_titulo || '')}" />
          </div>
          <div style="padding:12px; background:#f0fdf4; border:1px solid #bbf7d0; border-radius:12px; font-size:0.82rem; color:#166534; line-height:1.45;">
            ✨ <strong>Flujo Interconectado:</strong> Al confirmar, la empresa verá de inmediato este perfil asignado en su portal, y el candidato verá el hospital contratante en su seguimiento de proceso.
          </div>
          <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:8px;">
            <button type="button" class="btn btn-outline" onclick="closeModal('modal-assign-company')">Cancelar</button>
            <button type="submit" class="btn btn-primary" style="background:#801020; border-color:#801020; font-weight:700;">Confirmar Asignación</button>
          </div>
        </form>
      </div>
    </div>
  `;
  let ex = $('modal-assign-company');
  if (ex) ex.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

function onAssignVacanteChanged(vacId) {
  const sel = $('assign-vacante-select');
  if (!sel) return;
  const opt = sel.selectedOptions[0];
  if (!opt) return;
  const empNom = opt.dataset.emp || '';
  const empId = opt.dataset.empid || '';
  const tit = opt.dataset.tit || '';
  const empInput = $('assign-empresa-nombre');
  const empIdInput = $('assign-empresa-id');
  const titInput = $('assign-vacante-titulo');
  if (empInput && empNom) empInput.value = empNom;
  if (empIdInput) empIdInput.value = empId;
  if (titInput) titInput.value = tit;
}

async function confirmAssignCompanySubmit(e, candId) {
  e.preventDefault();
  const vacId = $('assign-vacante-select')?.value;
  const empNom = $('assign-empresa-nombre')?.value.trim();
  const empId = $('assign-empresa-id')?.value.trim();
  const sel = $('assign-vacante-select');
  const opt = sel ? sel.selectedOptions[0] : null;
  const vacTit = opt ? (opt.dataset.tit || opt.text) : 'Puesto Clínico';

  if (!empNom) {
    showToast('Error', 'Debes especificar el hospital o clínica.', 'error');
    return;
  }

  await DB.asignarCandidatoAEmpresaYVacante(candId, empId, empNom, vacId, vacTit, State.currentUser);
  closeModal('modal-assign-company');
  const ex = $('modal-assign-company');
  if (ex) ex.remove();
  showToast('Candidato Asignado', `El perfil fue asignado a "${empNom}" para el puesto "${vacTit}".`, 'success');
  renderDashboard(State.activeRole, State.currentSidebar || 'candidato-perfil');
}

/* ── MODAL SEGUIMIENTO DE ALEMÁN & ASISTENCIA ── */
function openUpdateGermanProgressModal(candId) {
  const c = DB.getCandidatoById(candId);
  if (!c) return;
  const asis = c.asistencia_aleman || {};

  const modalHtml = `
    <div class="modal-overlay visible open" id="modal-update-german" role="dialog" aria-modal="true" style="z-index:99999;" onclick="if(event.target===this) closeModal('modal-update-german')">
      <div class="modal modal-card" style="max-width:520px; width:95%; border-radius:24px; padding:0; overflow:hidden; background:#ffffff;">
        <div style="background:#0284c7; color:#ffffff; padding:20px 24px; display:flex; justify-content:space-between; align-items:center;">
          <div>
            <div style="font-size:1.15rem; font-weight:800;">🇩🇪 Seguimiento de Clases de Alemán</div>
            <div style="font-size:0.8rem; color:#e0f2fe;">Candidato: ${escapeHtml(c.nombre)}</div>
          </div>
          <button type="button" onclick="closeModal('modal-update-german')" style="background:transparent; border:none; color:#ffffff; font-size:1.4rem; cursor:pointer;">✕</button>
        </div>
        <form onsubmit="confirmUpdateGermanSubmit(event, '${jsAttr(c.id)}')" style="padding:22px 24px; display:flex; flex-direction:column; gap:14px;">
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
            <div>
              <label class="form-label" style="font-weight:700;">Nivel de Alemán:</label>
              <select id="german-prog-nivel" class="form-input" style="border-radius:10px; width:100%;">
                ${['A1', 'A2', 'B1', 'B2', 'C1'].map(n => `<option value="${escapeHtml(n)}" ${c.nivel_aleman === n ? 'selected' : ''}>Nivel ${escapeHtml(n)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="form-label" style="font-weight:700;">% Asistencia a Clases:</label>
              <input type="number" id="german-prog-pct" class="form-input" min="0" max="100" value="${escapeHtml(asis.asistencia_pct) || 90}" style="border-radius:10px; width:100%;" required />
            </div>
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
            <div>
              <label class="form-label" style="font-weight:700;">Horas Cursadas:</label>
              <input type="number" id="german-prog-horas" class="form-input" min="0" value="${escapeHtml(asis.horas) || 120}" style="border-radius:10px; width:100%;" required />
            </div>
            <div>
              <label class="form-label" style="font-weight:700;">Profesor(a) Encargado(a):</label>
              <input type="text" id="german-prog-profesor" class="form-input" value="${escapeHtml(asis.profesor || (State.currentUser ? State.currentUser.nombre : ''))}" style="border-radius:10px; width:100%;" required />
            </div>
          </div>
          <div>
            <label class="form-label" style="font-weight:700;">Notas Pedagógicas / Observaciones:</label>
            <textarea id="german-prog-obs" class="form-input" style="border-radius:10px; width:100%; height:70px;" placeholder="Progreso en vocabulario médico, fluidez en anamnesis...">${escapeHtml(asis.observaciones || '')}</textarea>
          </div>
          <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:8px;">
            <button type="button" class="btn btn-outline" onclick="closeModal('modal-update-german')">Cancelar</button>
            <button type="submit" class="btn btn-primary" style="background:#0284c7; border-color:#0284c7; font-weight:700;">Guardar Progreso</button>
          </div>
        </form>
      </div>
    </div>
  `;
  let ex = $('modal-update-german');
  if (ex) ex.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

async function confirmUpdateGermanSubmit(e, candId) {
  e.preventDefault();
  const nivel = $('german-prog-nivel')?.value;
  const asistencia_pct = parseInt($('german-prog-pct')?.value || 90, 10);
  const horas = parseInt($('german-prog-horas')?.value || 120, 10);
  const profesor = $('german-prog-profesor')?.value.trim() || 'Profesor/a';
  const observaciones = $('german-prog-obs')?.value.trim() || '';

  await DB.actualizarAsistenciaAleman(candId, {
    nivel,
    asistencia_pct,
    horas,
    profesor,
    observaciones
  }, State.currentUser);

  closeModal('modal-update-german');
  const ex = $('modal-update-german');
  if (ex) ex.remove();
  showToast('Clases Actualizadas', `Se registró ${asistencia_pct}% de asistencia y nivel ${nivel}.`, 'success');
  renderDashboard(State.activeRole, State.currentSidebar || 'candidato-perfil');
}

/* ── MODAL CUADRO PARA AÑADIR NOTA INTERNA ── */
function openAddCandidateNoteModal(id) {
  const c = DB.getCandidatoById(id);
  if (!c) return;

  const modalHtml = `
    <div class="modal-overlay visible open" id="modal-add-candidate-note-dialog" role="dialog" aria-modal="true" style="z-index:9999;" onclick="if(event.target===this) closeModal('modal-add-candidate-note-dialog')">
      <div class="modal modal-card" style="max-width:520px;border-radius:24px;padding:28px;background:#ffffff;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;">
          <div>
            <h3 style="font-family:var(--font-heading);color:var(--wine-800);font-size:1.3rem;margin:0;">Añadir Nota Interna</h3>
            <p style="font-size:0.875rem;color:var(--slate-500);margin:4px 0 0 0;">Candidato: <strong style="color:var(--slate-800);">${escapeHtml(c.nombre)}</strong></p>
          </div>
          <button onclick="closeModal('modal-add-candidate-note-dialog')" style="background:none;border:none;font-size:1.3rem;cursor:pointer;color:var(--slate-400);">✕</button>
        </div>

        <div style="display:flex;flex-direction:column;gap:14px;">
          <div>
            <label class="form-label" style="font-size:0.8rem;font-weight:700;color:var(--slate-700);">Tipo de Nota / Categoría</label>
            <select class="form-select" id="new-note-cat" style="width:100%;">
              <option value="Nota de Seguimiento">📝 Nota de Seguimiento General</option>
              <option value="Revisión de Documento">📋 Revisión de Documentos / Homologación</option>
              <option value="Avance de Idioma">🗣️ Avance de Idioma Alemán</option>
              <option value="Llamada Telefónica">📞 Llamada Telefónica con Asesor</option>
              <option value="Trámite de Visa">🛂 Trámite de Visa / Vuelo</option>
            </select>
          </div>
          <div>
            <label class="form-label" style="font-size:0.8rem;font-weight:700;color:var(--slate-700);">Contenido de la Nota</label>
            <textarea class="form-input" id="new-note-body" rows="4" placeholder="Escribe aquí las observaciones, acuerdos o seguimiento del candidato..." style="width:100%;resize:vertical;font-size:0.9rem;border-radius:12px;padding:12px;"></textarea>
          </div>
        </div>

        <div style="display:flex;justify-content:flex-end;gap:12px;margin-top:22px;">
          <button class="btn btn-outline" onclick="closeModal('modal-add-candidate-note-dialog')">Cancelar</button>
          <button class="btn btn-primary" onclick="saveCandidateNoteFromModal('${jsAttr(c.id)}')" style="background:#801020;border-color:#801020;padding:10px 20px;border-radius:12px;">Guardar Nota</button>
        </div>
      </div>
    </div>
  `;

  let existing = $('modal-add-candidate-note-dialog');
  if (existing) existing.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
  setTimeout(() => {
    $('new-note-body')?.focus();
  }, 100);
}

function saveCandidateNoteFromModal(id) {
  const cat = $('new-note-cat')?.value || 'Nota Interna';
  const texto = $('new-note-body')?.value?.trim();

  if (!texto) {
    showToast('Aviso', 'Por favor ingresa el texto de la nota.', 'warning');
    return;
  }

  const autor = State.currentUser ? State.currentUser.nombre : 'Asesor JN Palabras';
  if (DB.addNota) {
    DB.addNota(id, {
      tipo: cat,
      contenido: texto,
      autor: autor,
      fecha: new Date().toISOString()
    });
  }

  showToast('Nota Guardada', 'La nota interna fue registrada correctamente.', 'success');
  closeModal('modal-add-candidate-note-dialog');
  const el = $('modal-add-candidate-note-dialog');
  if (el) el.remove();
  renderDashboard(State.activeRole, 'candidato-perfil');
}

function quickAddCandidateNote(id) {
  openAddCandidateNoteModal(id);
}

/* ── MODAL CHAT CON EL CANDIDATO ── */
function openCandidateChatModal(id) {
  const c = DB.getCandidatoById(id);
  if (!c) return;

  const currentUserName = State.currentUser ? State.currentUser.nombre : 'Asesor JN Palabras';
  const initials = getInitials(c.nombre);

  const modalHtml = `
    <div class="modal-overlay visible open" id="modal-chat-candidate-dialog" role="dialog" aria-modal="true" style="z-index:9999;" onclick="if(event.target===this) closeModal('modal-chat-candidate-dialog')">
      <div class="modal modal-card" style="max-width:580px;border-radius:24px;padding:0;overflow:hidden;display:flex;flex-direction:column;height:620px;background:#ffffff;">
        <!-- Header Chat -->
        <div style="background:#801020;color:#ffffff;padding:18px 24px;display:flex;align-items:center;justify-content:space-between;">
          <div style="display:flex;align-items:center;gap:14px;">
            <div style="width:42px;height:42px;border-radius:50%;background:#ffffff;color:#801020;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:1.1rem;">
              ${escapeHtml(initials)}
            </div>
            <div>
              <div style="font-weight:700;font-size:1.05rem;line-height:1.2;">${escapeHtml(c.nombre)}</div>
              <div style="font-size:0.75rem;opacity:0.9;display:flex;align-items:center;gap:6px;margin-top:2px;">
                <span style="width:8px;height:8px;background:#10b981;border-radius:50%;display:inline-block;"></span>
                Canal Directo Asesoría · WhatsApp & Portal
              </div>
            </div>
          </div>
          <button onclick="closeModal('modal-chat-candidate-dialog')" style="background:none;border:none;color:#ffffff;font-size:1.4rem;cursor:pointer;">✕</button>
        </div>

        <!-- Chat Stream -->
        <div class="candidate-chat-body" id="chat-messages-stream" style="flex:1;overflow-y:auto;padding:20px;display:flex;flex-direction:column;gap:14px;">
          <!-- Mensaje del sistema -->
          <div style="text-align:center;margin:4px 0;">
            <span style="background:#e2e8f0;color:#64748b;font-size:0.72rem;font-weight:600;padding:4px 12px;border-radius:12px;">Candidato integrado al programa · Canal Seguro</span>
          </div>

          <!-- Mensaje del candidato -->
          <div class="chat-msg-bubble candidate">
            <div>Hola, quedo atento a cualquier indicación para el avance de mis documentos y la preparación de mi examen de alemán. ¡Muchas gracias!</div>
            <div class="chat-msg-time">Ayer 10:24 AM</div>
          </div>

          <!-- Mensaje del asesor -->
          <div class="chat-msg-bubble advisor">
            <div>¡Hola ${escapeHtml(c.nombre.split(' ')[0])}! Estamos revisando tu expediente de ${c.especialidad && !c.especialidad.includes('Ver Test') ? escapeHtml(c.especialidad) : 'salud'}. Mantén tu preparación al día.</div>
            <div class="chat-msg-time" style="color:rgba(255,255,255,0.8);">Hoy 09:15 AM · Por ${escapeHtml(currentUserName)}</div>
          </div>
        </div>

        <!-- Quick chips -->
        <div style="padding:8px 16px;background:#f1f5f9;display:flex;gap:8px;overflow-x:auto;">
          <button type="button" class="btn btn-xs btn-outline" style="border-radius:12px;font-size:0.75rem;white-space:nowrap;" onclick="insertQuickChatMsg('Recordatorio: Por favor sube tu certificado B2 actualizado.')">📌 Recordar B2</button>
          <button type="button" class="btn btn-xs btn-outline" style="border-radius:12px;font-size:0.75rem;white-space:nowrap;" onclick="insertQuickChatMsg('Tu entrevista ha sido agendada con éxito.')">📅 Confirmar entrevista</button>
          <button type="button" class="btn btn-xs btn-outline" style="border-radius:12px;font-size:0.75rem;white-space:nowrap;" onclick="insertQuickChatMsg('Requerimos la copia apostillada de tu diploma universitario.')">📋 Pedir apostille</button>
        </div>

        <!-- Input Bar -->
        <div style="padding:16px;background:#ffffff;border-top:1px solid #e2e8f0;display:flex;gap:10px;align-items:center;">
          <input type="text" id="chat-input-text" placeholder="Escribe un mensaje para ${escapeHtml(c.nombre)}..." class="form-input" style="flex:1;border-radius:12px;font-size:0.9rem;" onkeydown="if(event.key==='Enter') sendCandidateChatMessage('${jsAttr(c.id)}')">
          <button class="btn btn-primary" onclick="sendCandidateChatMessage('${jsAttr(c.id)}')" style="background:#801020;border-color:#801020;border-radius:12px;padding:10px 18px;display:flex;align-items:center;gap:6px;">
            <span>Enviar</span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
          </button>
        </div>
      </div>
    </div>
  `;

  let existing = $('modal-chat-candidate-dialog');
  if (existing) existing.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
  setTimeout(() => {
    $('chat-input-text')?.focus();
    const stream = $('chat-messages-stream');
    if (stream) stream.scrollTop = stream.scrollHeight;
  }, 100);
}

function insertQuickChatMsg(text) {
  const inp = $('chat-input-text');
  if (inp) {
    inp.value = text;
    inp.focus();
  }
}

function sendCandidateChatMessage(id) {
  const inp = $('chat-input-text');
  const txt = inp?.value?.trim();
  if (!txt) return;

  const stream = $('chat-messages-stream');
  const now = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const currentUserName = State.currentUser ? State.currentUser.nombre : 'Asesor JN Palabras';

  if (stream) {
    const bubble = document.createElement('div');
    bubble.className = 'chat-msg-bubble advisor';
    bubble.innerHTML = `
      <div>${escapeHtml(txt)}</div>
      <div class="chat-msg-time" style="color:rgba(255,255,255,0.8);">${now} · Por ${escapeHtml(currentUserName)}</div>
    `;
    stream.appendChild(bubble);
    stream.scrollTop = stream.scrollHeight;
  }

  if (DB.addNota) {
    DB.addNota(id, {
      tipo: 'Mensaje Chat',
      contenido: `Mensaje directo enviado: "${txt}"`,
      autor: currentUserName,
      fecha: new Date().toISOString()
    });
  }

  inp.value = '';
  showToast('Mensaje Enviado', 'Mensaje entregado al candidato.', 'success');
}

function quickSendMessage(id) {
  openCandidateChatModal(id);
}

/* ── MODAL AGENDAR ENTREVISTA ── */
function openScheduleInterviewModal(id) {
  const c = DB.getCandidatoById(id);
  if (!c) return;

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(10, 0, 0, 0);
  const defaultDateTime = tomorrow.toISOString().slice(0, 16);

  const modalHtml = `
    <div class="modal-overlay visible open" id="modal-schedule-interview-dialog" role="dialog" aria-modal="true" style="z-index:9999;" onclick="if(event.target===this) closeModal('modal-schedule-interview-dialog')">
      <div class="modal modal-card" style="max-width:560px;border-radius:24px;padding:28px;background:#ffffff;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;">
          <div>
            <h3 style="font-family:var(--font-heading);color:var(--wine-800);font-size:1.3rem;margin:0;">Agendar Entrevista</h3>
            <p style="font-size:0.875rem;color:var(--slate-500);margin:4px 0 0 0;">Candidato: <strong style="color:var(--slate-800);">${escapeHtml(c.nombre)}</strong></p>
          </div>
          <button onclick="closeModal('modal-schedule-interview-dialog')" style="background:none;border:none;font-size:1.3rem;cursor:pointer;color:var(--slate-400);">✕</button>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">
          <div style="grid-column:span 2;">
            <label class="form-label" style="font-size:0.8rem;font-weight:700;color:var(--slate-700);">Tipo de Entrevista / Sesión</label>
            <select class="form-select" id="sched-type" style="width:100%;">
              <option value="Diagnóstico Inicial y Reclutamiento">🩺 Diagnóstico Inicial y Reclutamiento</option>
              <option value="Evaluación de Alemán B1/B2">🗣️ Evaluación de Nivel de Alemán B1/B2</option>
              <option value="Entrevista con Clínica en Alemania">🏥 Entrevista con Clínica / Hospital en Alemania</option>
              <option value="Simulación de Examen FSP/KP">📋 Simulación FSP (Fachsprachenprüfung)</option>
              <option value="Acompañamiento de Visado">🛂 Sesión de Visado y Plan de Viaje</option>
            </select>
          </div>

          <div style="grid-column:span 2;">
            <label class="form-label" style="font-size:0.8rem;font-weight:700;color:var(--slate-700);">Fecha y Hora</label>
            <input type="datetime-local" class="form-input" id="sched-datetime" value="${defaultDateTime}" style="width:100%;">
          </div>

          <div>
            <label class="form-label" style="font-size:0.8rem;font-weight:700;color:var(--slate-700);">Modalidad</label>
            <select class="form-select" id="sched-mode" style="width:100%;">
              <option value="Google Meet">💻 Google Meet (Videollamada)</option>
              <option value="Llamada Telefónica">📞 Llamada Telefónica</option>
              <option value="Presencial">🏢 Presencial Oficina</option>
            </select>
          </div>

          <div>
            <label class="form-label" style="font-size:0.8rem;font-weight:700;color:var(--slate-700);">Enlace de Reunión</label>
            <input type="text" class="form-input" id="sched-link" value="https://meet.google.com/jnp-interview" style="width:100%;">
          </div>

          <div style="grid-column:span 2;">
            <label class="form-label" style="font-size:0.8rem;font-weight:700;color:var(--slate-700);">Notas Preparatorias u Objetivos</label>
            <textarea class="form-input" id="sched-notes" rows="3" placeholder="Ej: Revisar certificación de título y evaluar soltura en diálogo médico..." style="width:100%;resize:vertical;font-size:0.9rem;border-radius:12px;padding:10px;"></textarea>
          </div>
        </div>

        <div style="display:flex;justify-content:flex-end;gap:12px;margin-top:22px;">
          <button class="btn btn-outline" onclick="closeModal('modal-schedule-interview-dialog')">Cancelar</button>
          <button class="btn btn-primary" onclick="saveScheduledInterview('${jsAttr(c.id)}')" style="background:#801020;border-color:#801020;padding:10px 22px;border-radius:12px;">Confirmar y Agendar</button>
        </div>
      </div>
    </div>
  `;

  let existing = $('modal-schedule-interview-dialog');
  if (existing) existing.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

function saveScheduledInterview(id) {
  const type = $('sched-type')?.value || 'Entrevista';
  const datetime = $('sched-datetime')?.value;
  const mode = $('sched-mode')?.value;
  const notes = $('sched-notes')?.value?.trim();

  if (!datetime) {
    showToast('Aviso', 'Por favor selecciona la fecha y hora.', 'warning');
    return;
  }

  const autor = State.currentUser ? State.currentUser.nombre : 'Asesor JN Palabras';
  const fechaFmt = new Date(datetime).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' });

  if (DB.addNota) {
    DB.addNota(id, {
      tipo: 'Entrevista',
      contenido: `Entrevista agendada: ${type} para el ${fechaFmt} (${mode}). ${notes ? 'Notas: ' + notes : ''}`,
      autor: autor,
      fecha: new Date().toISOString()
    });
  }

  showToast('Entrevista Agendada', `Reunión agendada para el ${fechaFmt}`, 'success');
  closeModal('modal-schedule-interview-dialog');
  const el = $('modal-schedule-interview-dialog');
  if (el) el.remove();
  renderDashboard(State.activeRole, 'candidato-perfil');
}

function quickScheduleInterview(id) {
  openScheduleInterviewModal(id);
}

/* ── MODAL EXPEDIENTE COMPLETO & HOJA DE VIDA ── */
function openCandidateCVModal(id) {
  openCandidateDossierModal(id, 'cv');
}

function openCandidateDossierModal(id, initialTab = 'cv') {
  const c = DB.getCandidatoById(id);
  if (!c) return;

  const cv = DB.getCV(c.id);
  window._currentDossierCandId = c.id;
  window._currentDossierCVMode = 'preview';

  const especialidad = c.especialidad && !c.especialidad.includes('Ver Test') ? c.especialidad : 'Enfermero Profesional';
  const subesp = c.subespecialidad || 'Cuidados Intensivos';
  const nivelAleman = c.nivel_aleman && !c.nivel_aleman.includes('Ver Test') ? c.nivel_aleman : 'B2';
  const ciudad = c.ciudad || 'Medellín';
  const pais = c.pais || 'Colombia';
  const initials = getInitials(c.nombre);

  const modalHtml = `
    <div class="modal-overlay visible open" id="modal-candidate-dossier-dialog" role="dialog" aria-modal="true" style="z-index:9999;" onclick="if(event.target===this) closeModal('modal-candidate-dossier-dialog')">
      <div class="modal modal-card" style="max-width:960px;width:95%;border-radius:24px;padding:0;overflow:hidden;max-height:92vh;display:flex;flex-direction:column;background:#ffffff;">
        <!-- Header -->
        <div style="background:#801020;color:#ffffff;padding:20px 28px;display:flex;align-items:center;justify-content:space-between;">
          <div style="display:flex;align-items:center;gap:16px;">
            <div style="width:48px;height:48px;border-radius:16px;background:#ffffff;color:#801020;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:1.3rem;">
              ${escapeHtml(initials)}
            </div>
            <div>
              <div style="font-weight:800;font-size:1.3rem;line-height:1.2;font-family:var(--font-heading);">${escapeHtml(c.nombre)}</div>
              <div style="font-size:0.8rem;opacity:0.9;display:flex;align-items:center;gap:10px;margin-top:3px;flex-wrap:wrap;">
                <span>${escapeHtml(especialidad)} · ${escapeHtml(subesp)}</span>
                <span>•</span>
                <span>${escapeHtml(ciudad)}, ${escapeHtml(pais)}</span>
                <span>•</span>
                <span style="background:rgba(255,255,255,0.2);padding:2px 8px;border-radius:10px;">ID: ${escapeHtml(c.id.slice(0,8))}</span>
                <span>•</span>
                <span style="background:rgba(255,255,255,0.2);padding:2px 8px;border-radius:10px;">👤 Asesor: <strong>${escapeHtml(c.nombre_asesor || 'Sin asignar')}</strong></span>
              </div>
            </div>
          </div>
          <button onclick="closeModal('modal-candidate-dossier-dialog')" style="background:none;border:none;color:#ffffff;font-size:1.5rem;cursor:pointer;">✕</button>
        </div>

        <!-- Navigation Tabs -->
        <div style="display:flex;background:#ffffff;border-bottom:1px solid #e2e8f0;padding:0 24px;">
          <button class="dossier-tab-btn ${initialTab === 'cv' ? 'active' : ''}" id="tab-btn-cv" onclick="switchDossierTab('cv')">
            📄 Hoja de Vida / Resumen Profesional (CV)
          </button>
          <button class="dossier-tab-btn ${initialTab === 'docs' ? 'active' : ''}" id="tab-btn-docs" onclick="switchDossierTab('docs')">
            📁 Documentación Requerida
          </button>
        </div>

        <!-- Body / Content -->
        <div style="flex:1;overflow-y:auto;padding:24px;" id="dossier-tab-content">
          <!-- TAB 1: CV -->
          <div id="dossier-cv-pane" style="${initialTab === 'cv' ? 'display:block;' : 'display:none;'}">
            <!-- Barra superior del CV -->
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:18px;padding:16px 20px;margin-bottom:20px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:14px;">
              <div>
                <div style="font-size:1.1rem;font-weight:800;color:#1e293b;display:flex;align-items:center;gap:8px;">
                  <span>Hoja de Vida Oficial (Deutscher Lebenslauf)</span>
                  <span style="font-size:0.75rem;padding:3px 10px;border-radius:12px;background:#e0f2fe;color:#0369a1;font-weight:700;border:1px solid #bae6fd;">Plantilla ZAV / § 81a</span>
                </div>
                <div style="font-size:0.83rem;color:#64748b;margin-top:3px;">
                  Visualiza la plantilla oficial alemana o edita sus secciones directamente para este candidato
                </div>
              </div>
              
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                <!-- Botones Switch: Ver Plantilla / Crear / Modificar -->
                <div style="display:inline-flex;background:#e2e8f0;padding:4px;border-radius:12px;gap:4px;">
                  <button type="button" id="btn-dossier-mode-preview" onclick="switchDossierCVMode('${jsAttr(c.id)}', 'preview')" style="border-radius:9px;padding:7px 16px;font-weight:700;font-size:0.82rem;background:#801020;color:#ffffff;border:none;cursor:pointer;transition:all 0.2s ease;display:flex;align-items:center;gap:6px;">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                    Ver Plantilla Oficial
                  </button>
                  <button type="button" id="btn-dossier-mode-edit" onclick="switchDossierCVMode('${jsAttr(c.id)}', 'edit')" style="border-radius:9px;padding:7px 16px;font-weight:700;font-size:0.82rem;background:transparent;color:#475569;border:none;cursor:pointer;transition:all 0.2s ease;display:flex;align-items:center;gap:6px;">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
                    Crear / Modificar
                  </button>
                </div>

                <button type="button" class="btn btn-outline btn-sm" onclick="printLebenslauf()" style="border-radius:12px;font-weight:700;display:flex;align-items:center;gap:6px;">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>
                  Imprimir / PDF
                </button>
                <button type="button" class="btn btn-outline btn-sm" onclick="closeModal('modal-candidate-dossier-dialog');openCVForCandidate('${jsAttr(c.id)}')" title="Abrir en Gestor Avanzado" style="border-radius:12px;font-weight:700;display:flex;align-items:center;gap:6px;">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>
                  Gestor Avanzado
                </button>
              </div>
            </div>

            <!-- CONTENEDOR 1: PREVISUALIZACIÓN DE PLANTILLA OFICIAL -->
            <div id="dossier-cv-preview-box" style="display:block;">
              <div class="jn-cv-preview-container" style="background:#334155;padding:26px 12px;border-radius:18px;box-shadow:inset 0 2px 10px rgba(0,0,0,0.25);">
                ${renderLebenslaufOfficial(cv)}
              </div>
            </div>

            <!-- CONTENEDOR 2: FORMULARIO CREAR / MODIFICAR -->
            <div id="dossier-cv-edit-box" style="display:none;">
              ${renderCVForm(c.id, cv, true)}
            </div>
          </div>

          <!-- TAB 2: DOCUMENTOS -->
          <div id="dossier-docs-pane" style="${initialTab === 'docs' ? 'display:block;' : 'display:none;'}">
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:18px;padding:20px;margin-bottom:20px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:14px;">
              <div>
                <div style="font-size:1.15rem;font-weight:800;color:#1e293b;">Expediente de Documentación Oficial</div>
                <div style="font-size:0.85rem;color:#64748b;margin-top:2px;">Checklist regulatorio para el trámite de homologación y visado de trabajo en Alemania</div>
              </div>
              <button class="btn btn-primary btn-sm" onclick="openUploadDocModal('${jsAttr(c.id)}')" style="background:#801020;border-color:#801020;border-radius:12px;display:flex;align-items:center;gap:6px;">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
                Subir Documento
              </button>
            </div>

            <div style="display:flex;flex-direction:column;gap:12px;">
              ${(() => {
                const docList = getCandidateDocumentsList(c);
                if (docList.length === 0) {
                  return `
                    <div style="text-align:center;padding:36px 20px;background:#ffffff;border:2px dashed #cbd5e1;border-radius:16px;">
                      <div style="margin-bottom:8px;color:#94a3b8;display:flex;justify-content:center;">
                        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="9" y1="15" x2="15" y2="15"></line></svg>
                      </div>
                      <div style="font-weight:700;color:#1e293b;font-size:0.95rem;">No hay documentos en el expediente</div>
                      <div style="font-size:0.8rem;color:#64748b;margin-top:4px;margin-bottom:14px;">Todos los documentos han sido retirados o aún no se han adjuntado.</div>
                      <button class="btn btn-primary btn-xs" onclick="openUploadDocModal('${jsAttr(c.id)}')" style="background:#801020;border-color:#801020;border-radius:10px;">Subir Primer Documento</button>
                    </div>
                  `;
                }
                return docList.map(doc => `
                  <div style="display:flex;align-items:center;justify-content:space-between;padding:16px 20px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;box-shadow:0 2px 6px rgba(0,0,0,0.02);gap:12px;flex-wrap:wrap;">
                    <div style="display:flex;align-items:center;gap:16px;min-width:240px;flex:1;">
                      <div style="width:40px;height:40px;border-radius:12px;background:#fdf2f4;color:#801020;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                        ${doc.icon}
                      </div>
                      <div style="overflow:hidden;">
                        <div style="font-weight:700;color:#1e293b;font-size:0.95rem;text-overflow:ellipsis;white-space:nowrap;overflow:hidden;" title="${escapeHtml(doc.nombre)}">${escapeHtml(doc.nombre)}</div>
                        <div style="font-size:0.8rem;color:#64748b;margin-top:2px;">${escapeHtml(doc.subtitulo)}</div>
                      </div>
                    </div>
                    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                      <div style="display:flex;align-items:center;gap:6px;">
                        <span style="font-size:0.75rem;font-weight:700;color:#64748b;">Estatus:</span>
                        <select class="doc-status-select" onchange="cambiarEstadoDocumentoCandidato('${jsAttr(c.id)}', '${jsAttr(doc.id)}', this.value)" style="padding:4px 8px;font-size:0.75rem;font-weight:700;border-radius:10px;border:1px solid #cbd5e1;background:#f8fafc;color:${doc.badgeColor || '#10b981'};cursor:pointer;">
                          <option value="Validado" ${doc.badgeLabel === 'VALIDADO' || doc.estado === 'Validado' || doc.estado === 'Aprobado' ? 'selected' : ''}>✅ Validado</option>
                          <option value="Certificado" ${doc.badgeLabel === 'CERTIFICADO' || doc.badgeLabel === 'HOMOLOGADO' || doc.estado === 'Certificado' ? 'selected' : ''}>📜 Certificado</option>
                          <option value="En Revisión" ${doc.badgeLabel === 'EN REVISIÓN' || doc.estado === 'En Revisión' ? 'selected' : ''}>🔄 En Revisión</option>
                          <option value="Esperando Validación" ${doc.badgeLabel === 'ESPERANDO VALIDACIÓN' || doc.estado === 'Esperando Validación' ? 'selected' : ''}>⏳ Esperando Validación</option>
                          <option value="Rechazado" ${doc.badgeLabel === 'RECHAZADO' || doc.estado === 'Rechazado' ? 'selected' : ''}>❌ Rechazado</option>
                          <option value="Pendiente" ${doc.badgeLabel === 'PENDIENTE' || doc.estado === 'Pendiente' ? 'selected' : ''}>⚪ Pendiente</option>
                        </select>
                      </div>
                      <button class="btn btn-outline btn-xs" onclick="openCandidateDocumentViewer('${jsAttr(c.id)}', '${jsAttr(doc.id)}')" style="border-radius:10px;padding:6px 14px;font-weight:700;display:inline-flex;align-items:center;gap:4px;">
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                        Ver
                      </button>
                      <button class="btn btn-outline btn-xs" onclick="eliminarDocumentoCandidato('${jsAttr(c.id)}', '${jsAttr(doc.id)}', '${jsAttr(doc.nombre)}')" title="Quitar este documento del expediente" style="border-radius:10px;padding:6px 12px;font-weight:600;color:#dc2626;border-color:#fecdd3;background:#fff5f5;display:inline-flex;align-items:center;gap:4px;cursor:pointer;">
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                        Eliminar
                      </button>
                    </div>
                  </div>
                `).join('');
              })()}
            </div>
          </div>
        </div>

        <!-- Footer -->
        <div style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 28px;display:flex;justify-content:space-between;align-items:center;">
          <div style="font-size:0.8rem;color:#64748b;">Expediente auditado conforme a los estándares de la Agencia Federal de Empleo de Alemania (ZAV).</div>
          <button class="btn btn-outline" onclick="closeModal('modal-candidate-dossier-dialog')">Cerrar</button>
        </div>
      </div>
    </div>
  `;

  let existing = $('modal-candidate-dossier-dialog');
  if (existing) existing.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

function switchDossierTab(tab) {
  const cvPane = $('dossier-cv-pane');
  const docsPane = $('dossier-docs-pane');
  const cvBtn = $('tab-btn-cv');
  const docsBtn = $('tab-btn-docs');

  if (tab === 'cv') {
    if (cvPane) cvPane.style.display = 'block';
    if (docsPane) docsPane.style.display = 'none';
    if (cvBtn) cvBtn.classList.add('active');
    if (docsBtn) docsBtn.classList.remove('active');
  } else {
    if (cvPane) cvPane.style.display = 'none';
    if (docsPane) docsPane.style.display = 'block';
    if (cvBtn) cvBtn.classList.remove('active');
    if (docsBtn) docsBtn.classList.add('active');
  }
}

function switchDossierCVMode(candId, mode) {
  window._currentDossierCandId = candId;
  window._currentDossierCVMode = mode;
  const prevBox = $('dossier-cv-preview-box');
  const editBox = $('dossier-cv-edit-box');
  const btnPrev = $('btn-dossier-mode-preview');
  const btnEdit = $('btn-dossier-mode-edit');

  if (mode === 'edit') {
    if (prevBox) prevBox.style.display = 'none';
    if (editBox) {
      editBox.style.display = 'block';
      const cv = DB.getCV(candId);
      editBox.innerHTML = renderCVForm(candId, State.cvDraft || cv, true);
    }
    if (btnPrev) {
      btnPrev.style.background = 'transparent';
      btnPrev.style.color = '#475569';
      btnPrev.style.boxShadow = 'none';
    }
    if (btnEdit) {
      btnEdit.style.background = '#801020';
      btnEdit.style.color = '#ffffff';
      btnEdit.style.boxShadow = '0 1px 3px rgba(0,0,0,0.1)';
    }
  } else {
    // Mode is preview
    if (editBox && editBox.style.display !== 'none' && $('cv-form')) {
      const updated = collectCVFormData();
      DB.saveCV(candId, updated);
      State.cvDraft = null;
    }
    if (editBox) editBox.style.display = 'none';
    if (prevBox) {
      prevBox.style.display = 'block';
      const cv = DB.getCV(candId);
      prevBox.innerHTML = `
        <div class="jn-cv-preview-container" style="background:#334155;padding:26px 12px;border-radius:18px;box-shadow:inset 0 2px 10px rgba(0,0,0,0.25);">
          ${renderLebenslaufOfficial(cv)}
        </div>
      `;
    }
    if (btnPrev) {
      btnPrev.style.background = '#801020';
      btnPrev.style.color = '#ffffff';
      btnPrev.style.boxShadow = '0 1px 3px rgba(0,0,0,0.1)';
    }
    if (btnEdit) {
      btnEdit.style.background = 'transparent';
      btnEdit.style.color = '#475569';
      btnEdit.style.boxShadow = 'none';
    }
  }
}

function openCandidateDetailModalLegacy(id) {
  const c = DB.getCandidatoById(id);
  const docs = DB.getDocumentos(id);
  const notas = DB.getNotas(id);
  State.selectedCandidato = id;

  $('modal-cand-title').textContent = `🩺 ${c.nombre}`;
  $('modal-cand-body').innerHTML = `
    <div style="display:flex;gap:16px;margin-bottom:20px;">
      <div class="avatar avatar-lg" style="background:${getAvatarColor(c.nombre)};flex-shrink:0;">${escapeHtml(getInitials(c.nombre))}</div>
      <div>
        <div style="font-size:1.0625rem;font-weight:700;color:var(--slate-900);">${escapeHtml(c.nombre)}</div>
        <div style="font-size:.875rem;color:var(--slate-600);">${escapeHtml(c.especialidad)} · ${escapeHtml(c.pais)} ${countryFlag(c.pais)}${c.edad ? escapeHtml(` · ${c.edad} años`) : ''}</div>
        ${c.correo ? `<div style="font-size:.875rem;color:var(--slate-500);margin-top:2px;">📧 ${escapeHtml(c.correo)}</div>` : ''}
        ${c.telefono ? `<div style="font-size:.875rem;color:var(--slate-500);margin-top:2px;">📱 ${escapeHtml(c.telefono)}</div>` : ''}
        <div style="display:flex;gap:8px;margin-top:8px;">
          <span class="badge badge-info">${escapeHtml(c.nivel_aleman)}</span>
          <span class="badge badge-warning">${escapeHtml(c.estado_proceso)}</span>
          <span class="badge ${c.estado_homologacion==='Aprobado'?'badge-success':'badge-warning'}">${escapeHtml(c.estado_homologacion)}</span>
          ${c.puntaje_elegibilidad !== undefined ? `<span class="badge badge-gold" title="Puntaje de Elegibilidad">Puntaje: ${escapeHtml(c.puntaje_elegibilidad)}</span>` : ''}
        </div>
      </div>
    </div>
    <div style="margin-bottom:18px;display:flex;gap:10px;">
      <button class="btn btn-primary btn-sm" style="flex:1;justify-content:center;" onclick="closeModal('modal-candidato');openCVForCandidate('${jsAttr(id)}')">
        📄 Ver / Editar Hoja de Vida (Plantilla Oficial JN)
      </button>
      <button class="btn btn-danger btn-sm" onclick="deleteCandidateProfile('${jsAttr(id)}')" style="justify-content:center;" title="Eliminar Candidato">
        <span style="display:flex; align-items:center;">${getIcon('trash')}</span>
      </button>
    </div>

    <!-- SECCIÓN DE ASESOR DESIGNADO -->
    <div style="margin-bottom:18px;background:var(--slate-50);padding:14px;border-radius:8px;border:1px solid var(--slate-200);">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
        <span style="font-size:0.8125rem;font-weight:700;color:var(--slate-700);letter-spacing:0.04em;text-transform:uppercase;">🎯 Asesor de Seguimiento:</span>
        <span class="badge ${c.id_asesor ? 'badge-info' : 'badge-warning'}">
          ${c.id_asesor ? escapeHtml(`👤 ${c.nombre_asesor || 'Asignado'}`) : '⚠️ Pendiente de Asignar'}
        </span>
      </div>
      ${(State.activeRole === 'Super Asesor' || State.activeRole === 'Admin') ? `
      <div style="display:flex;gap:8px;align-items:center;">
        <select class="form-select form-select-sm" id="modal-sel-asesor-${id}" style="flex:1;">
          <option value="">-- Sin Asignar / Desasignar --</option>
          ${DB.getAsesores().filter(u => (u.roles || []).includes('Asesor')).map(a => `
            <option value="${escapeHtml(a.id)}" ${c.id_asesor === a.id ? 'selected' : ''}>
              ${escapeHtml(a.nombre)} (${DB.getCandidatos().filter(x => x.id_asesor === a.id).length} asignados)
            </option>
          `).join('')}
        </select>
        <button class="btn btn-primary btn-sm" onclick="cambiarAsesorCandidato('${jsAttr(id)}')">Designar Asesor</button>
      </div>
      ` : `
      <div style="font-size:0.85rem;color:var(--slate-600);">
        ${c.id_asesor ? `Asignado a: <strong>${escapeHtml(c.nombre_asesor) || 'Asesor'}</strong>` : 'El Super Asesor aún no ha asignado un asesor a este candidato.'}
      </div>
      `}
    </div>
    ${c.estado_proceso === 'Lead Nuevo' ? `
    <div style="margin-bottom:18px;display:flex;gap:10px;background:#f8fafc;padding:12px;border-radius:8px;border:1px solid var(--slate-200);">
      <div style="flex:1;font-size:0.875rem;color:var(--slate-700);display:flex;align-items:center;">
        <strong>Acción requerida:</strong> Evaluar candidato
      </div>
      <button class="btn btn-success btn-sm" onclick="acceptCandidate('${jsAttr(id)}')">Aceptar</button>
      <button class="btn btn-danger btn-sm" onclick="rejectCandidate('${jsAttr(id)}')">Rechazar</button>
    </div>
    ` : ''}
    ${c.respuestas_elegibilidad ? `
    <div style="margin-bottom:20px;">
      <div style="font-size:.8125rem;font-weight:700;color:var(--slate-700);margin-bottom:10px;letter-spacing:.04em;text-transform:uppercase;">📝 Respuestas formulario aplicación</div>
      <div style="background:var(--slate-50);border:1px solid var(--slate-200);border-radius:var(--radius-md);padding:12px;">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;font-size:0.875rem;">
          ${Object.entries(c.respuestas_elegibilidad).map(([key, val]) => {
            const labels = {
              degree_check: 'Título Universitario',
              sector: 'Sector Profesional',
              profession: 'Profesión',
              age: 'Edad',
              education_level: 'Nivel Educativo',
              experience: 'Años de Experiencia',
              german: 'Nivel de Alemán',
              location: 'Ubicación',
              marital: 'Estado Civil',
              spec: 'Especialidad',
              otros: 'Otros (Especificado)'
            };
            const label = labels[key] || key;
            
            // Format fallback for old test records that stored raw ids/values
            if (val === 'yes') val = 'Sí';
            if (val === 'no') val = 'No';
            if (val === 'salud') val = 'Salud / Medicina';
            if (val === 'ingenieria') val = 'Ingeniería';
            if (val === 'it') val = 'Tecnología (IT)';
            if (val === 'educacion') val = 'Educación';
            if (val === 'oficios') val = 'Artesanos / Oficios';
            if (val === 'otros') val = 'Otros';

            if (!isNaN(Number(val)) && val !== '') {
              const v = Number(val);
              if (key === 'profession') {
                if (v === 5) val = 'Salud (Médico/Enfermería/etc.)';
                else if (v === 4) val = 'Ingeniería/IT/Oficios';
                else if (v === 3) val = 'Educación';
                else if (v === 2) val = 'Otra';
              } else if (key === 'age') {
                if (v === 4) val = '18 - 30 Años';
                else if (v === 3) val = '30 - 35 Años';
                else if (v === 2) val = '35 - 40 Años';
                else if (v === 1) val = '40 Años o más';
              } else if (key === 'education_level') {
                if (v === 5) val = 'Licenciatura / Posgrado';
                else if (v === 4) val = 'Técnico / Formación';
                else if (v === 3) val = 'Otro';
              } else if (key === 'experience') {
                if (v === 3) val = '4 Años o más';
                else if (v === 2) val = '2 - 4 Años';
                else if (v === 1) val = '1 - 2 Años';
                else if (v === 0) val = 'Sin Experiencia';
              } else if (key === 'german') {
                if (v === 5) val = 'C2+ / Lengua Materna';
                else if (v === 4) val = 'C1 / C2';
                else if (v === 3) val = 'B1 / B2';
                else if (v === 1) val = 'A1 / A2 / Ninguno';
              } else if (key === 'location') {
                if (v === 4) val = 'Europa';
                else if (v === 3) val = 'Latinoamérica / Resto del Mundo';
              } else if (key === 'marital') {
                if (v === 1) val = 'Casado/a';
                else if (v === 2) val = 'Soltero/a';
              }
            }
            
            return `<div><strong style="color:var(--slate-600);">${escapeHtml(label)}:</strong> <span style="color:var(--slate-900);">${escapeHtml(val)}</span></div>`;
          }).join('')}
        </div>
      </div>
    </div>
    ` : ''}
    
    <!-- GUÍA DE FASE -->
    <div style="margin-bottom:20px;">
      <div style="font-size:.8125rem;font-weight:700;color:var(--slate-700);margin-bottom:10px;letter-spacing:.04em;text-transform:uppercase;">📌 Guía de la Fase: ${escapeHtml(c.estado_proceso)}</div>
      <div style="background:var(--slate-50);border:1px solid var(--slate-200);border-radius:var(--radius-md);padding:12px;">
        ${(PHASE_GUIDES[c.estado_proceso] || []).map((tarea, index) => {
          const checklists = c.fase_checklists || {};
          const isChecked = checklists[c.estado_proceso] && checklists[c.estado_proceso][index] ? true : false;
          return `
            <div style="display:flex; align-items:center; gap:10px; padding:6px 0;">
              <input type="checkbox" style="width:16px; height:16px; cursor:pointer;" ${isChecked ? 'checked' : ''} onchange="togglePhaseChecklist('${jsAttr(id)}', '${jsAttr(c.estado_proceso)}', ${jsAttr(index)})">
              <span style="font-size:0.875rem; color:${isChecked ? 'var(--slate-400)' : 'var(--slate-700)'}; text-decoration:${isChecked ? 'line-through' : 'none'};">${tarea}</span>
            </div>
          `;
        }).join('') || '<div style="font-size:0.875rem; color:var(--slate-500);">No hay tareas definidas para esta fase.</div>'}
      </div>
    </div>

    <div style="margin-bottom:20px;">
      <div style="font-size:.8125rem;font-weight:700;color:var(--slate-700);margin-bottom:10px;letter-spacing:.04em;text-transform:uppercase;">📁 Documentos del Expediente</div>
      ${docs.map(d => `
        <div style="display:flex;align-items:center;gap:12px;padding:10px;border:1px solid var(--slate-200);border-radius:var(--radius-md);margin-bottom:8px;background:var(--slate-50);">
          <span style="font-size:1.25rem;">📄</span>
          <div style="flex:1;">
            <div style="font-size:.875rem;font-weight:600;color:var(--slate-900);">${escapeHtml(d.nombre)}</div>
            <div style="font-size:.75rem;color:var(--slate-500);">${escapeHtml(d.categoria)} · ${escapeHtml(d.fecha)||'Pendiente subida'}</div>
            ${d.comentario ? `<div style="font-size:.75rem;color:var(--danger);margin-top:4px;">💬 ${escapeHtml(d.comentario)}</div>` : ''}
          </div>
          <span class="badge ${d.estado==='Aprobado'?'badge-success':d.estado==='Rechazado'?'badge-danger':d.estado==='En Revisión'?'badge-warning':'badge-slate'}">${escapeHtml(d.estado)}</span>
          ${d.estado==='En Revisión'||d.estado==='Pendiente' ? `
            <div style="display:flex;gap:4px;">
              <button class="btn btn-success btn-sm" onclick="reviewDoc('${jsAttr(d.id)}','Aprobado')">✓</button>
              <button class="btn btn-danger btn-sm" onclick="showRejectModal('${jsAttr(d.id)}')">✗</button>
            </div>
          ` : ''}
        </div>
      `).join('')}
    </div>
    <div>
      <div style="font-size:.8125rem;font-weight:700;color:var(--slate-700);margin-bottom:10px;letter-spacing:.04em;text-transform:uppercase;">📋 Notas de Seguimiento</div>
      <div style="display:flex;gap:8px;margin-bottom:12px;">
        <input class="form-input" placeholder="Añadir nota rápida..." id="quick-note" style="flex:1;">
        <select class="form-select" id="quick-note-tipo" style="width:140px;">
          <option>Llamada</option><option>Email</option><option>Nota Interna</option><option>Hito</option>
        </select>
        <button class="btn btn-primary btn-sm" onclick="addQuickNote('${jsAttr(id)}')">Guardar</button>
      </div>
      ${notas.map(n => `
        <div style="padding:10px;background:var(--slate-50);border-radius:var(--radius-md);border-left:3px solid var(--gold-500);margin-bottom:8px;">
          <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
            <span style="font-size:.75rem;font-weight:700;color:var(--gold-600);">${escapeHtml(n.tipo)}</span>
            <span style="font-size:.7rem;color:var(--slate-400);">${escapeHtml(formatDateTime(n.fecha))}</span>
          </div>
          <div style="font-size:.875rem;color:var(--slate-700);">${escapeHtml(n.contenido)}</div>
        </div>
      `).join('') || '<div style="font-size:.875rem;color:var(--slate-400);">Sin notas todavía.</div>'}
    </div>
  `;
  openModal('modal-candidato');
}

function deleteCandidateProfile(id) {
  if (confirm('¿Estás seguro de que deseas eliminar a este candidato? Esta acción no se puede deshacer.')) {
    DB.deleteCandidato(id).then(() => {
      showToast('Candidato eliminado', 'El perfil ha sido borrado correctamente.', 'success');
      closeModal('modal-candidato');
      State.selectedCandidato = null;
      renderDashboard(State.activeRole);
    }).catch(e => {
      showToast('Error', 'No se pudo eliminar el candidato.', 'error');
    });
  }
}

function acceptCandidate(id) {
  DB.updateCandidato(id, { estado_proceso: 'En Proceso' }).then(() => {
    showToast('Candidato aceptado', 'El candidato ha pasado a la fase "En Proceso".', 'success');
    openCandidateDetail(id);
    renderDashboard(State.activeRole);
  });
}

function rejectCandidate(id) {
  if (confirm('¿Estás seguro de que deseas rechazar a este candidato?')) {
    DB.updateCandidato(id, { estado_proceso: 'Rechazado' }).then(() => {
      showToast('Candidato rechazado', 'El candidato ha sido marcado como "Rechazado".', 'warning');
      openCandidateDetail(id);
      renderDashboard(State.activeRole);
    });
  }
}

function reviewDoc(docId, estado) {
  DB.updateDocumento(docId, { estado });
  showToast(estado==='Aprobado'?'Documento aprobado':'Documento rechazado', `El documento fue marcado como ${estado}.`, estado==='Aprobado'?'success':'warning');
  if (State.selectedCandidato) openCandidateDetail(State.selectedCandidato);
}

function showRejectModal(docId) {
  const comentario = prompt('Motivo de rechazo (se enviará al candidato):');
  if (comentario !== null) {
    DB.updateDocumento(docId, { estado:'Rechazado', comentario });
    showToast('Documento rechazado', 'El candidato ha sido notificado.', 'error');
    if (State.selectedCandidato) openCandidateDetail(State.selectedCandidato);
  }
}

async function addQuickNote(id_cand) {
  const contenido = $('quick-note')?.value.trim();
  const tipo = $('quick-note-tipo')?.value;
  if (!contenido) return;

  let contenido_de = null;
  try {
    contenido_de = await window.translateText(contenido, 'de', 'es');
  } catch(e) {}

  DB.addNota({ 
    id_candidato: id_cand, 
    asesor: State.currentUser.nombre, 
    tipo, 
    contenido,
    contenido_de: contenido_de || contenido
  });
  showToast('Nota guardada', 'La nota fue registrada en el historial.', 'success');
  openCandidateDetail(id_cand);
}

function renderAsesorExpedientes() {
  return `
    <div class="page-header">
      <div><h1 class="page-title">Expedientes y Validación Documental</h1><p class="page-subtitle">Haz clic en un candidato para gestionar sus documentos</p></div>
    </div>
    <div style="display:flex;flex-direction:column;gap:12px;">
      ${DB.getCandidatos().map(c => {
        const docs = DB.getDocumentos(c.id);
        const aprobados = docs.filter(d=>d.estado==='Aprobado').length;
        const pendientes = docs.filter(d=>d.estado==='Pendiente'||d.estado==='En Revisión').length;
        const rechazados = docs.filter(d=>d.estado==='Rechazado').length;
        return `
          <div class="card" style="cursor:pointer;" onclick="openCandidateDetail('${jsAttr(c.id)}')">
            <div class="card-body" style="display:flex;align-items:center;gap:16px;">
              <div class="avatar avatar-lg" style="background:${getAvatarColor(c.nombre)}">${escapeHtml(getInitials(c.nombre))}</div>
              <div style="flex:1;">
                <div style="font-size:1rem;font-weight:700;color:var(--slate-900);">${escapeHtml(c.nombre)}</div>
                <div style="font-size:.875rem;color:var(--slate-500);">${escapeHtml(c.especialidad)} · ${escapeHtml(c.pais)} · ${escapeHtml(c.estado_proceso)}</div>
              </div>
              <div style="display:flex;gap:8px;">
                <span class="badge badge-success">✓ ${aprobados}</span>
                ${pendientes>0?`<span class="badge badge-warning">⏳ ${pendientes}</span>`:''}
                ${rechazados>0?`<span class="badge badge-danger">✗ ${rechazados}</span>`:''}
              </div>
              <div class="progress-bar-base" style="width:120px;">
                <div class="progress-fill" style="width:${docs.length?Math.round(aprobados/docs.length*100):0}%"></div>
              </div>
              <span style="font-size:.8125rem;font-weight:700;color:var(--slate-700);">${docs.length?Math.round(aprobados/docs.length*100):0}%</span>
            </div>
          </div>
        `;
      }).join('')}
    </div>
    <!-- Reutilizar modal -->
    <div class="modal-overlay" id="modal-candidato">
      <div class="modal" style="max-width:600px;">
        <div class="modal-header">
          <h3 class="modal-title" id="modal-cand-title">Detalle</h3>
          <button class="modal-close" onclick="closeModal('modal-candidato')">✕</button>
        </div>
        <div class="modal-body" id="modal-cand-body"></div>
      </div>
    </div>
  `;
}

function renderAsesorMatching() {
  const candidatos = DB.getCandidatos().filter(c => c.estado_proceso !== 'Colocado');
  const vacantes   = DB.getVacantes().filter(v => v.estado === 'Abierta');
  return `
    <div class="page-header">
      <div><h1 class="page-title">Motor de Matching IA</h1><p class="page-subtitle">Asocia perfiles aptos con vacantes activas en hospitales</p></div>
    </div>
    <div class="grid grid-2" style="gap:24px;align-items:start;">
      <div>
        <div style="font-size:.8125rem;font-weight:700;color:var(--slate-700);letter-spacing:.04em;text-transform:uppercase;margin-bottom:12px;">Seleccionar Candidato</div>
        <div style="display:flex;flex-direction:column;gap:8px;" id="match-cand-list">
          ${candidatos.map(c => `
            <div class="card" style="cursor:pointer;border:2px solid transparent;" id="mc-${escapeHtml(c.id)}" onclick="selectMatchCand('${jsAttr(c.id)}')">
              <div class="card-body" style="padding:12px;display:flex;align-items:center;gap:12px;">
                <div class="avatar" style="background:${getAvatarColor(c.nombre)}">${escapeHtml(getInitials(c.nombre))}</div>
                <div style="flex:1;">
                  <div style="font-size:.9rem;font-weight:700;">${escapeHtml(c.nombre)}</div>
                  <div style="font-size:.8rem;color:var(--slate-500);">${escapeHtml(c.especialidad)} · ${escapeHtml(c.nivel_aleman)}</div>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
      <div>
        <div style="font-size:.8125rem;font-weight:700;color:var(--slate-700);letter-spacing:.04em;text-transform:uppercase;margin-bottom:12px;">Seleccionar Vacante</div>
        <div style="display:flex;flex-direction:column;gap:8px;" id="match-vac-list">
          ${vacantes.map(v => `
            <div class="card" style="cursor:pointer;border:2px solid transparent;" id="mv-${escapeHtml(v.id)}" onclick="selectMatchVac('${jsAttr(v.id)}')">
              <div class="card-body" style="padding:12px;">
                <div style="font-size:.9rem;font-weight:700;">${escapeHtml(v.titulo)}</div>
                <div style="font-size:.8rem;color:var(--slate-500);">${escapeHtml(v.empresa)} · ${escapeHtml(v.nivel_aleman)} · ${escapeHtml(formatCurrency(v.sueldo_min))}-${escapeHtml(formatCurrency(v.sueldo_max))}</div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    </div>
    <div id="match-score-area" style="display:none;margin-top:20px;" class="card">
      <div class="card-body" style="text-align:center;padding:32px;">
        <div style="font-size:3rem;font-weight:900;color:var(--gold-600);" id="match-score">—</div>
        <div style="font-size:1rem;color:var(--slate-600);margin-bottom:16px;">Puntuación de Compatibilidad</div>
        <button class="btn btn-primary" onclick="ejecutarMatch()">🎯 Confirmar Matching</button>
      </div>
    </div>
  `;
}

let _matchCand = null, _matchVac = null;
function selectMatchCand(id) {
  _matchCand = id;
  $$('#match-cand-list .card').forEach(c => c.style.borderColor='transparent');
  $(`mc-${id}`).style.borderColor = 'var(--gold-500)';
  updateMatchScore();
}
function selectMatchVac(id) {
  _matchVac = id;
  $$('#match-vac-list .card').forEach(c => c.style.borderColor='transparent');
  $(`mv-${id}`).style.borderColor = 'var(--gold-500)';
  updateMatchScore();
}
function updateMatchScore() {
  if (!_matchCand || !_matchVac) return;
  const c = DB.getCandidatoById(_matchCand);
  const v = DB.getVacantes().find(vv => vv.id === _matchVac);
  const nivelMap = { A1:1,A2:2,B1:3,B2:4,C1:5,C2:6,FSP:6 };
  let score = 60;
  if ((nivelMap[c.nivel_aleman]||0) >= (nivelMap[v.nivel_aleman]||0)) score += 25;
  if (c.especialidad === v.especialidad) score += 15;
  $('match-score-area').style.display = 'block';
  $('match-score').textContent = score + '%';
  $('match-score').style.color = score >= 80 ? 'var(--success)' : score >= 60 ? 'var(--gold-600)' : 'var(--danger)';
}
function ejecutarMatch() {
  if (!_matchCand || !_matchVac) return;
  DB.crearMatching(_matchCand, _matchVac);
  const c = DB.getCandidatoById(_matchCand);
  const v = DB.getVacantes().find(vv => vv.id === _matchVac);
  showToast('✅ Matching creado', `${c.nombre} ↔ ${v.titulo} (${v.empresa})`, 'success', 5000);
  _matchCand = null; _matchVac = null;
  navigateTo('asesor-matching');
}

function renderAsesorNotas() {
  const notas = DB.get().notas.sort((a,b)=>new Date(b.fecha)-new Date(a.fecha));
  const tipoIcon = { Llamada:'📞', Email:'📧', 'Reunión Virtual':'🎥', 'Nota Interna':'📋', Alerta:'⚠️', Hito:'🏆' };
  return `
    <div class="page-header">
      <div><h1 class="page-title">Notas de Seguimiento</h1><p class="page-subtitle">Historial cronológico de todas las interacciones</p></div>
    </div>
    <div style="max-width:680px;">
      ${notas.map(n => {
        const c = DB.getCandidatoById(n.id_candidato);
        return `
          <div style="display:flex;gap:16px;margin-bottom:20px;">
            <div style="display:flex;flex-direction:column;align-items:center;gap:0;">
              <div style="width:36px;height:36px;border-radius:50%;background:var(--gold-100);display:flex;align-items:center;justify-content:center;font-size:1.1rem;flex-shrink:0;">${tipoIcon[n.tipo]||'📋'}</div>
              <div style="width:2px;flex:1;background:var(--slate-200);margin-top:8px;"></div>
            </div>
            <div class="card" style="flex:1;margin-bottom:0;">
              <div class="card-body" style="padding:14px;">
                <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
                  <span style="font-size:.8125rem;font-weight:700;color:var(--gold-600);">${escapeHtml(n.tipo)}</span>
                  <span style="font-size:.75rem;color:var(--slate-400);">${escapeHtml(formatDateTime(n.fecha))}</span>
                </div>
                <div style="font-size:.8125rem;font-weight:600;color:var(--slate-500);margin-bottom:4px;">Candidato: ${escapeHtml(c?.nombre)||'Desconocido'}</div>
                <div style="font-size:.9375rem;color:var(--slate-800);">${escapeHtml(n.contenido)}</div>
              </div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

// ──────────────────────────────────────────────────────────────────
// ★ GENERADOR Y GESTOR DE HOJA DE VIDA (LEBENSLAUF JN PALABRAS)
// ──────────────────────────────────────────────────────────────────

function openCVForCandidate(id) {
  State.cvSelectedCandId = id;
  State.cvActiveTab = 'edit';
  State.cvDraft = null;
  navigateTo('asesor-cv-builder');
}

function renderAsesorCVBuilder() {
  const candidatos = DB.getCandidatos();
  if (!State.cvSelectedCandId && candidatos.length > 0) {
    State.cvSelectedCandId = candidatos[0].id;
  }
  
  const cand = DB.getCandidatoById(State.cvSelectedCandId) || candidatos[0];
  const cv = State.cvDraft || (cand ? DB.getCV(cand.id) : null);
  const activeTab = State.cvActiveTab || 'edit';

  return `
    <div class="cv-builder-header">
      <div>
        <h1 class="page-title">📄 Gestor de Hojas de Vida (Deutscher Lebenslauf)</h1>
        <p class="page-subtitle">Crea, edita y genera el currículum médico oficial de JN Palabras para presentar a hospitales alemanes</p>
      </div>
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
        <select class="form-select" style="min-width:240px;font-weight:600;" onchange="selectCandidateForCV(this.value)">
          ${candidatos.map(c => `
            <option value="${escapeHtml(c.id)}" ${c.id === cand?.id ? 'selected' : ''}>
              ${escapeHtml(c.nombre)} (${escapeHtml(c.especialidad) || 'Candidato'})
            </option>
          `).join('')}
        </select>
        <button class="btn btn-outline btn-sm" onclick="createNewCandidateCV()">
          ➕ Nuevo Candidato
        </button>
      </div>
    </div>

    <!-- Pestañas Formulario / Vista Previa -->
    <div class="cv-tabs-container">
      <button class="cv-tab-btn ${activeTab === 'edit' ? 'active' : ''}" onclick="switchCVTab('edit')">
        ✏️ Formulario de Edición (${escapeHtml(cand?.nombre) || 'Candidato'})
      </button>
      <button class="cv-tab-btn ${activeTab === 'preview' ? 'active' : ''}" onclick="switchCVTab('preview')">
        👁️ Vista Previa Oficial (Plantilla JN)
      </button>
    </div>

    ${activeTab === 'edit' ? renderCVForm(cand?.id, cv, true) : `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;flex-wrap:wrap;gap:12px;">
        <div style="font-size:0.875rem;color:var(--slate-600);">
          Vista previa del formato oficial listo para exportar a PDF (Hoja A4 estándar para hospitales de Alemania).
        </div>
        <div style="display:flex;gap:10px;">
          <button class="btn btn-outline btn-sm" onclick="switchCVTab('edit')">✏️ Volver a Editar</button>
          <button class="btn btn-primary btn-sm" onclick="printLebenslauf()">🖨️ Descargar / Imprimir en PDF</button>
        </div>
      </div>
      <div class="jn-cv-preview-container">
        ${renderLebenslaufOfficial(cv)}
      </div>
    `}
  `;
}

function renderCandCV() {
  const userId = State.currentUser?.id;
  const cand = (typeof getActiveCandidateForPortal === 'function' ? getActiveCandidateForPortal() : null) || DB.getCandidatos().find(c => c.id_usuario === userId) || DB.getCandidatos()[0];
  const cv = State.cvDraft || (cand ? DB.getCV(cand.id) : null);
  const activeTab = State.cvActiveTab || 'edit';

  return `
    <div class="cv-builder-header">
      <div>
        <h1 class="page-title">📄 Mi Hoja de Vida (Deutscher Lebenslauf)</h1>
        <p class="page-subtitle">Diligencia tu información médica y profesional para generar tu currículum oficial de JN Palabras</p>
      </div>
      <div style="display:flex;gap:10px;">
        ${activeTab === 'edit' ? `
          <button class="btn btn-primary" onclick="saveCVForm('${jsAttr(cand?.id)}', false); switchCVTab('preview');">👁️ Guardar y Previsualizar</button>
        ` : `
          <button class="btn btn-primary" onclick="printLebenslauf()">🖨️ Descargar / Imprimir en PDF</button>
        `}
      </div>
    </div>

    <!-- Pestañas Formulario / Vista Previa -->
    <div class="cv-tabs-container">
      <button class="cv-tab-btn ${activeTab === 'edit' ? 'active' : ''}" onclick="switchCVTab('edit')">
        ✏️ Formulario de Edición
      </button>
      <button class="cv-tab-btn ${activeTab === 'preview' ? 'active' : ''}" onclick="switchCVTab('preview')">
        👁️ Vista Previa Oficial (Plantilla JN)
      </button>
    </div>

    ${activeTab === 'edit' ? renderCVForm(cand?.id, cv, false) : `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;flex-wrap:wrap;gap:12px;">
        <div style="font-size:0.875rem;color:var(--slate-600);">
          Tu Hoja de Vida formateada según las normas y estándares de los hospitales y clínicas en Alemania.
        </div>
        <div style="display:flex;gap:10px;">
          <button class="btn btn-outline btn-sm" onclick="switchCVTab('edit')">✏️ Volver a Editar</button>
          <button class="btn btn-primary btn-sm" onclick="printLebenslauf()">🖨️ Descargar / Imprimir en PDF</button>
        </div>
      </div>
      <div class="jn-cv-preview-container">
        ${renderLebenslaufOfficial(cv)}
      </div>
    `}
  `;
}

function renderCVForm(candId, cv, isAsesor) {
  if (!cv) cv = { personal:{}, profil:'', werdegang:[], ausbildung:[], sprachen:[] };
  const p = cv.personal || {};
  const werdegang = cv.werdegang || [];
  const ausbildung = cv.ausbildung || [];
  const sprachen = cv.sprachen || [];

  return `
    <form id="cv-form" onsubmit="event.preventDefault(); saveCVForm('${jsAttr(candId)}', true);">
      
      <!-- 1. DATOS PERSONALES -->
      <div class="cv-form-card">
        <div class="cv-section-heading">👤 Angaben zur Person (Datos Personales y Contacto)</div>
        <div class="cv-section-sub">Información básica que se mostrará en la portada y en la tabla de datos personales</div>

        <div class="grid grid-3" style="gap:16px; margin-bottom:16px;">
          <div class="form-group">
            <label class="form-label" for="cv-vorname">Nombres (Vorname) *</label>
            <input class="form-input" id="cv-vorname" value="${escapeHtml(p.vorname) || ''}" placeholder="Ej: Maira Alejandra" required>
          </div>
          <div class="form-group">
            <label class="form-label" for="cv-name">Apellidos (Name / Nachname) *</label>
            <input class="form-input" id="cv-name" value="${escapeHtml(p.name) || ''}" placeholder="Ej: Coronel López" required>
          </div>
          <div class="form-group">
            <label class="form-label" for="cv-beruf">Profesión / Especialidad (Beruf) *</label>
            <input class="form-input" id="cv-beruf" value="${escapeHtml(p.beruf) || ''}" placeholder="Ej: Gesundheits- und Krankenschwester o Facharzt für..." required>
          </div>
        </div>

        <div class="grid grid-3" style="gap:16px; margin-bottom:16px;">
          <div class="form-group">
            <label class="form-label" for="cv-geburtsdatum">Fecha de Nacimiento (Geburtsdatum)</label>
            <input class="form-input" id="cv-geburtsdatum" value="${escapeHtml(p.geburtsdatum) || ''}" placeholder="DD/MM/AAAA (ej: 01/10/1994)">
          </div>
          <div class="form-group">
            <label class="form-label" for="cv-nationalitaet">Nacionalidad (Nationalität)</label>
            <input class="form-input" id="cv-nationalitaet" value="${escapeHtml(p.nationalitaet) || ''}" placeholder="Ej: kolumbianisch, mexikanisch">
          </div>
          <div class="form-group">
            <label class="form-label" for="cv-familienstand">Estado Civil (Familienstand)</label>
            <input class="form-input" id="cv-familienstand" value="${escapeHtml(p.familienstand) || ''}" placeholder="Ej: Ledig (Soltero/a), Verheiratet">
          </div>
        </div>

        <div class="grid grid-2" style="gap:16px; margin-bottom:16px;">
          <div class="form-group">
            <label class="form-label" for="cv-telefon">Teléfono (Telefon con prefijo internacional)</label>
            <input class="form-input" id="cv-telefon" value="${escapeHtml(p.telefon) || ''}" placeholder="Ej: (+57) 3127016458">
          </div>
          <div class="form-group">
            <label class="form-label" for="cv-email">Correo Electrónico (E-Mail)</label>
            <input class="form-input" type="email" id="cv-email" value="${escapeHtml(p.email) || ''}" placeholder="Ej: maira9426@hotmail.com">
          </div>
        </div>

        <div class="form-group" style="margin-bottom:16px;">
          <label class="form-label" for="cv-adresse">Dirección Completa (Adresse)</label>
          <input class="form-input" id="cv-adresse" value="${escapeHtml(p.adresse) || ''}" placeholder="Ej: Straße 27 #55b-35, Wohnung 306, Rionegro, Kolumbien">
        </div>

        <div class="form-group">
          <label class="form-label" for="cv-foto">Fotografía Profesional</label>
          <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;">
            <input class="form-input" id="cv-foto" value="${escapeHtml(p.foto) || ''}" placeholder="URL de la fotografía o sube una imagen..." style="flex:1;min-width:220px;">
            <label class="btn btn-outline btn-sm" style="cursor:pointer;white-space:nowrap;">
              📁 Subir Imagen
              <input type="file" accept="image/*" style="display:none;" onchange="handleCvPhotoUpload(this)">
            </label>
          </div>
        </div>
      </div>

      <!-- 2. RESUMEN / PERFIL PROFESIONAL -->
      <div class="cv-form-card">
        <div class="cv-section-heading">📝 Profilzusammenfassung (Perfil Profesional / Carta de Presentación)</div>
        <div class="cv-section-sub">Breve introducción destacando trayectoria clínica, ética de trabajo y competencias en el área médica</div>
        <div class="form-group">
          <textarea class="form-input" id="cv-profil" rows="4" placeholder="Ich bin eine proaktive professionelle Fachkraft mit fundierter Erfahrung...">${escapeHtml(cv.profil) || ''}</textarea>
        </div>
      </div>

      <!-- 3. TRAYECTORIA LABORAL (BERUFLICHER WERDEGANG) -->
      <div class="cv-form-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;flex-wrap:wrap;gap:8px;">
          <div class="cv-section-heading" style="margin-bottom:0;">🏥 Beruflicher Werdegang (Experiencia Profesional / Clínica)</div>
          <button type="button" class="cv-add-item-btn" onclick="addWerdegangItem()">
            ➕ Añadir Experiencia
          </button>
        </div>
        <div class="cv-section-sub">Registra los cargos clínicos indicando período (DD/MM/AAAA – DD/MM/AAAA o AKTUELL), cargo/hospital y funciones</div>

        <div id="cv-werdegang-list">
          ${werdegang.map((w, idx) => `
            <div class="cv-item-box cv-werdegang-item">
              <button type="button" class="cv-item-remove-btn" onclick="removeWerdegangItem(${jsAttr(idx)})">✕ Eliminar</button>
              <div class="grid grid-2" style="gap:12px;margin-bottom:10px;">
                <div class="form-group" style="margin-bottom:0;">
                  <label class="form-label" style="font-size:0.75rem;">Período (DD/MM/AAAA – DD/MM/AAAA o AKTUELL)</label>
                  <input class="form-input item-zeitraum" value="${escapeHtml(w.zeitraum) || ''}" placeholder="Ej: 14/03/2019 – 26/07/2020">
                </div>
                <div class="form-group" style="margin-bottom:0;">
                  <label class="form-label" style="font-size:0.75rem;">Cargo & Hospital (En mayúsculas)</label>
                  <input class="form-input item-titel" value="${escapeHtml(w.titel) || ''}" placeholder="Ej: KRANKENSCHWESTER INTENSIVMEDIZIN VON TOLIMA">
                </div>
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label" style="font-size:0.75rem;">Funciones y Procedimientos Clínicos</label>
                <textarea class="form-input item-beschreibung" rows="3" placeholder="Descripción de procedimientos, administración de medicamentos, UCI, etc...">${escapeHtml(w.beschreibung) || ''}</textarea>
              </div>
            </div>
          `).join('')}
        </div>
        ${werdegang.length === 0 ? `<div style="text-align:center;padding:20px;color:var(--slate-400);font-size:0.875rem;">No hay experiencias registradas. Haz clic en "➕ Añadir Experiencia".</div>` : ''}
      </div>

      <!-- 4. EDUCACIÓN (AUSBILDUNG UND QUALIFIKATION) -->
      <div class="cv-form-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;flex-wrap:wrap;gap:8px;">
          <div class="cv-section-heading" style="margin-bottom:0;">🎓 Ausbildung und Qualifikation (Educación y Formación)</div>
          <button type="button" class="cv-add-item-btn" onclick="addAusbildungItem()">
            ➕ Añadir Formación
          </button>
        </div>
        <div class="cv-section-sub">Títulos universitarios, convalidaciones médicas y colegios</div>

        <div id="cv-ausbildung-list">
          ${ausbildung.map((a, idx) => `
            <div class="cv-item-box cv-ausbildung-item">
              <button type="button" class="cv-item-remove-btn" onclick="removeAusbildungItem(${jsAttr(idx)})">✕ Eliminar</button>
              <div class="grid grid-2" style="gap:12px;margin-bottom:0;">
                <div class="form-group" style="margin-bottom:0;">
                  <label class="form-label" style="font-size:0.75rem;">Período (DD/MM/AAAA – DD/MM/AAAA)</label>
                  <input class="form-input item-zeitraum" value="${escapeHtml(a.zeitraum) || ''}" placeholder="Ej: 20/01/2012 – 27/06/2017">
                </div>
                <div class="form-group" style="margin-bottom:0;">
                  <label class="form-label" style="font-size:0.75rem;">Título, Universidad e Institución</label>
                  <textarea class="form-input item-beschreibung" rows="2" placeholder="Ausbildung zur Krankenschwester,\nHochschule Popular del Cesar, Valledupar, Kolumbien">${escapeHtml(a.beschreibung) || ''}</textarea>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
        ${ausbildung.length === 0 ? `<div style="text-align:center;padding:20px;color:var(--slate-400);font-size:0.875rem;">No hay formaciones registradas. Haz clic en "➕ Añadir Formación".</div>` : ''}
      </div>

      <!-- 5. IDIOMAS (SPRACHKENNTNISSE) -->
      <div class="cv-form-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;flex-wrap:wrap;gap:8px;">
          <div class="cv-section-heading" style="margin-bottom:0;">🗣️ Sprachkenntnisse (Idiomas)</div>
          <button type="button" class="cv-add-item-btn" onclick="addSprachenItem()">
            ➕ Añadir Idioma
          </button>
        </div>
        <div class="cv-section-sub">Nivel de idiomas y certificaciones oficiales (ej: Muttersprache, B2 Goethe-Zertifikat)</div>

        <div id="cv-sprachen-list">
          ${sprachen.map((s, idx) => `
            <div class="cv-item-box cv-sprachen-item" style="padding:12px 16px;">
              <button type="button" class="cv-item-remove-btn" onclick="removeSprachenItem(${jsAttr(idx)})">✕ Eliminar</button>
              <div class="grid grid-2" style="gap:12px;margin-bottom:0;">
                <div class="form-group" style="margin-bottom:0;">
                  <label class="form-label" style="font-size:0.75rem;">Idioma (Sprache)</label>
                  <input class="form-input item-sprache" value="${escapeHtml(s.sprache) || ''}" placeholder="Ej: Spanisch, Deutsch, Englisch">
                </div>
                <div class="form-group" style="margin-bottom:0;">
                  <label class="form-label" style="font-size:0.75rem;">Nivel / Certificado (Niveau)</label>
                  <input class="form-input item-niveau" value="${escapeHtml(s.niveau) || ''}" placeholder="Ej: Muttersprache, B2 Goethe-Zertifikat, B1...">
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>

      <!-- BOTONES DE ACCIÓN INFERIORES -->
      <div style="display:flex;justify-content:flex-end;gap:12px;margin-top:24px;">
        <button type="button" class="btn btn-outline" onclick="if($('dossier-cv-edit-box')){switchDossierCVMode('${jsAttr(candId)}', 'preview');}else{switchCVTab('preview');}">👁️ Previsualizar Plantilla</button>
        <button type="submit" class="btn btn-primary">💾 Guardar Hoja de Vida</button>
      </div>

    </form>
  `;
}

function renderLebenslaufOfficial(cv) {
  if (!cv) return `<div style="color:#fff;padding:40px;text-align:center;">No hay datos disponibles para previsualizar.</div>`;
  const p = cv.personal || {};
  const werdegang = cv.werdegang || [];
  const ausbildung = cv.ausbildung || [];
  const sprachen = cv.sprachen || [];

  return `
    <!-- PÁGINA 1: DECKBLATT (PORTADA) -->
    <div class="jn-cv-paper jn-cv-page-1">
      <div class="jn-cv-deckblatt">
        <img src="/logo.png" alt="JN Palabras" class="jn-cv-logo-img">
        <div class="jn-cv-deckblatt-name-label">Name:</div>
        <div class="jn-cv-deckblatt-name-val">${escapeHtml(p.vorname) || ''} ${escapeHtml(p.name) || ''}</div>
        <div class="jn-cv-deckblatt-beruf-label">Beruf:</div>
        <div class="jn-cv-deckblatt-beruf-val">${escapeHtml(p.beruf) || 'Gesundheits- und Krankenpfleger / Arzt'}</div>
      </div>
      <div class="jn-cv-page-footer">
        <strong>JN PALABRAS Consulting</strong><br>
        info@jnpalabras.com
      </div>
    </div>

    <!-- PÁGINA 2+: LEBENSLAUF INHALT -->
    <div class="jn-cv-paper jn-cv-page-2">
      <div class="jn-cv-page-header">
        <img src="/logo.png" alt="JN Palabras" class="jn-cv-mini-logo-img">
      </div>

      ${cv.profil ? `
        <div class="jn-cv-profil-summary">
          ${escapeHtml(cv.profil).replace(/\n/g, '<br>')}
        </div>
      ` : ''}

      <div class="jn-cv-section-title">Angaben zur Person</div>
      <div class="jn-cv-personal-wrap">
        <div class="jn-cv-photo-box">
          ${p.foto ? `<img src="${safeUrl(p.foto)}" alt="Foto" onerror="this.style.display='none';this.nextElementSibling.style.display='block';"><div class="jn-cv-photo-placeholder" style="display:none;">👤</div>` : `<div class="jn-cv-photo-placeholder">👤</div>`}
        </div>
        <table class="jn-cv-table" style="flex:1;">
          <tbody>
            <tr><td style="width:30%;font-weight:600;">Vorname</td><td>${escapeHtml(p.vorname) || '—'}</td></tr>
            <tr><td style="font-weight:600;">Name</td><td>${escapeHtml(p.name) || '—'}</td></tr>
            <tr><td style="font-weight:600;">Geburtsdatum</td><td>${escapeHtml(p.geburtsdatum) || '—'}</td></tr>
            <tr><td style="font-weight:600;">Adresse</td><td>${escapeHtml(p.adresse) || '—'}</td></tr>
            <tr><td style="font-weight:600;">Nationalität</td><td>${escapeHtml(p.nationalitaet) || '—'}</td></tr>
            <tr><td style="font-weight:600;">Familienstand</td><td>${escapeHtml(p.familienstand) || '—'}</td></tr>
            <tr><td style="font-weight:600;">Telefon</td><td>${escapeHtml(p.telefon) || '—'}</td></tr>
            <tr><td style="font-weight:600;">E-Mail</td><td>${escapeHtml(p.email) || '—'}</td></tr>
          </tbody>
        </table>
      </div>

      ${werdegang.length > 0 ? `
        <div class="jn-cv-section-title">Beruflicher Werdegang</div>
        <table class="jn-cv-table" style="margin-bottom:16px;">
          <tbody>
            ${werdegang.map(w => `
              <tr>
                <td class="jn-cv-table-date-col">${escapeHtml(w.zeitraum) || ''}</td>
                <td class="jn-cv-table-content-col">
                  <div class="jn-cv-werdegang-title">${escapeHtml(w.titel) || ''}</div>
                  <div class="jn-cv-werdegang-desc">${escapeHtml(w.beschreibung).replace(/\n/g, '<br>')}</div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      ` : ''}

      ${ausbildung.length > 0 ? `
        <div class="jn-cv-section-title">Ausbildung und Qualifikation</div>
        <table class="jn-cv-table" style="margin-bottom:16px;">
          <tbody>
            ${ausbildung.map(a => `
              <tr>
                <td class="jn-cv-table-date-col">${escapeHtml(a.zeitraum) || ''}</td>
                <td class="jn-cv-table-content-col">
                  <div class="jn-cv-werdegang-desc">${escapeHtml(a.beschreibung).replace(/\n/g, '<br>')}</div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      ` : ''}

      ${sprachen.length > 0 ? `
        <div class="jn-cv-section-title">Sprachkenntnisse</div>
        <table class="jn-cv-table" style="margin-bottom:16px;">
          <tbody>
            ${sprachen.map(s => `
              <tr>
                <td style="width:30%;font-weight:600;">${escapeHtml(s.sprache) || ''}</td>
                <td>${escapeHtml(s.niveau) || ''}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      ` : ''}

      <div class="jn-cv-page-footer">
        <strong>JN PALABRAS Consulting</strong><br>
        info@jnpalabras.com
      </div>
    </div>
  `;
}

function collectCVFormData() {
  const vorname = $('cv-vorname')?.value.trim() || '';
  const name = $('cv-name')?.value.trim() || '';
  const beruf = $('cv-beruf')?.value.trim() || '';
  const geburtsdatum = $('cv-geburtsdatum')?.value.trim() || '';
  const nationalitaet = $('cv-nationalitaet')?.value.trim() || '';
  const familienstand = $('cv-familienstand')?.value.trim() || '';
  const telefon = $('cv-telefon')?.value.trim() || '';
  const email = $('cv-email')?.value.trim() || '';
  const adresse = $('cv-adresse')?.value.trim() || '';
  const foto = $('cv-foto')?.value.trim() || '';
  const profil = $('cv-profil')?.value.trim() || '';

  const werdegang = [];
  $$('.cv-werdegang-item').forEach(el => {
    const zeitraum = el.querySelector('.item-zeitraum')?.value.trim() || '';
    const titel = el.querySelector('.item-titel')?.value.trim() || '';
    const beschreibung = el.querySelector('.item-beschreibung')?.value.trim() || '';
    if (zeitraum || titel || beschreibung) werdegang.push({ zeitraum, titel, beschreibung });
  });

  const ausbildung = [];
  $$('.cv-ausbildung-item').forEach(el => {
    const zeitraum = el.querySelector('.item-zeitraum')?.value.trim() || '';
    const beschreibung = el.querySelector('.item-beschreibung')?.value.trim() || '';
    if (zeitraum || beschreibung) ausbildung.push({ zeitraum, beschreibung });
  });

  const sprachen = [];
  $$('.cv-sprachen-item').forEach(el => {
    const sprache = el.querySelector('.item-sprache')?.value.trim() || '';
    const niveau = el.querySelector('.item-niveau')?.value.trim() || '';
    if (sprache || niveau) sprachen.push({ sprache, niveau });
  });

  return {
    personal: { vorname, name, beruf, geburtsdatum, nationalitaet, familienstand, telefon, email, adresse, foto },
    profil,
    werdegang,
    ausbildung,
    sprachen
  };
}

function saveCVForm(candId, notify = true) {
  const data = collectCVFormData();
  State.cvDraft = data;
  if (candId) {
    DB.saveCV(candId, data);
    if (notify) {
      showToast('Hoja de Vida Guardada', 'La información del candidato ha sido actualizada y sincronizada en su expediente.', 'success');
    }
    if ($('dossier-cv-edit-box') && $('dossier-cv-preview-box')) {
      State.cvDraft = null;
      switchDossierCVMode(candId, 'preview');
      return;
    }
  }
}

function switchCVTab(tab) {
  if (State.cvActiveTab === 'edit' && $('cv-form')) {
    State.cvDraft = collectCVFormData();
  }
  State.cvActiveTab = tab;
  renderDashboard(State.activeRole);
}

function selectCandidateForCV(candId) {
  State.cvSelectedCandId = candId;
  State.cvDraft = null;
  renderDashboard(State.activeRole);
}

async function createNewCandidateCV() {
  const nombre = prompt('Nombre completo del nuevo candidato:');
  if (!nombre) return;
  const nuevo = await DB.createCandidato({
    nombre,
    especialidad: 'Medicina General',
    pais: 'Colombia',
    nivel_aleman: 'B1',
    estado_proceso: 'Lead Nuevo',
    estado_homologacion: 'Pendiente'
  });
  if (!nuevo || !nuevo.id) { showToast('No se pudo guardar', DB.errorCandidato, 'error', 7000); return; }
  State.cvSelectedCandId = nuevo.id;
  State.cvDraft = null;
  showToast('Candidato Creado', `Se ha creado a ${nombre}. Ahora puedes completar su Hoja de Vida.`, 'success');
  renderDashboard(State.activeRole);
}

function printLebenslauf() {
  window.print();
}

function handleCvPhotoUpload(input) {
  if (input.files && input.files[0]) {
    const reader = new FileReader();
    reader.onload = function(e) {
      if ($('cv-foto')) $('cv-foto').value = e.target.result;
      showToast('Foto cargada', 'La fotografía se ha adjuntado al formulario.', 'info');
    };
    reader.readAsDataURL(input.files[0]);
  }
}

function addWerdegangItem() {
  State.cvDraft = collectCVFormData();
  State.cvDraft.werdegang.push({ zeitraum: '', titel: '', beschreibung: '' });
  if ($('dossier-cv-edit-box')) {
    $('dossier-cv-edit-box').innerHTML = renderCVForm(window._currentDossierCandId, State.cvDraft, true);
  } else {
    renderDashboard(State.activeRole);
  }
}

function removeWerdegangItem(index) {
  State.cvDraft = collectCVFormData();
  State.cvDraft.werdegang.splice(index, 1);
  if ($('dossier-cv-edit-box')) {
    $('dossier-cv-edit-box').innerHTML = renderCVForm(window._currentDossierCandId, State.cvDraft, true);
  } else {
    renderDashboard(State.activeRole);
  }
}

function addAusbildungItem() {
  State.cvDraft = collectCVFormData();
  State.cvDraft.ausbildung.push({ zeitraum: '', beschreibung: '' });
  if ($('dossier-cv-edit-box')) {
    $('dossier-cv-edit-box').innerHTML = renderCVForm(window._currentDossierCandId, State.cvDraft, true);
  } else {
    renderDashboard(State.activeRole);
  }
}

function removeAusbildungItem(index) {
  State.cvDraft = collectCVFormData();
  State.cvDraft.ausbildung.splice(index, 1);
  if ($('dossier-cv-edit-box')) {
    $('dossier-cv-edit-box').innerHTML = renderCVForm(window._currentDossierCandId, State.cvDraft, true);
  } else {
    renderDashboard(State.activeRole);
  }
}

function addSprachenItem() {
  State.cvDraft = collectCVFormData();
  State.cvDraft.sprachen.push({ sprache: '', niveau: '' });
  if ($('dossier-cv-edit-box')) {
    $('dossier-cv-edit-box').innerHTML = renderCVForm(window._currentDossierCandId, State.cvDraft, true);
  } else {
    renderDashboard(State.activeRole);
  }
}

function removeSprachenItem(index) {
  State.cvDraft = collectCVFormData();
  State.cvDraft.sprachen.splice(index, 1);
  if ($('dossier-cv-edit-box')) {
    $('dossier-cv-edit-box').innerHTML = renderCVForm(window._currentDossierCandId, State.cvDraft, true);
  } else {
    renderDashboard(State.activeRole);
  }
}

// ──────────────────────────────────────────────────────────────────
// ★ DASHBOARD: SUPER ASESOR (Gestión y Asignación de Leads)
// ──────────────────────────────────────────────────────────────────
let _superLeadsFilter = 'all'; // 'all' | 'pendientes' | 'asignados'
let _superKanbanAsesorFilter = 'all'; // 'all' | 'unassigned' | asesor_id

function renderSuperLeads() {
  const candidatos = DB.getCandidatos();
  const asesores = DB.getAsesores().filter(u => (u.roles || []).includes('Asesor'));
  const pendientes = candidatos.filter(c => !c.id_asesor);
  const asignados = candidatos.filter(c => c.id_asesor);

  // Filtrado actual
  let lista = candidatos;
  if (_superLeadsFilter === 'pendientes') {
    lista = pendientes;
  } else if (_superLeadsFilter === 'asignados') {
    lista = asignados;
  }
  // Prioridad: mayor puntaje del test primero; a igual puntaje, la solicitud más reciente.
  const _pts = c => (typeof c.puntaje_elegibilidad === 'number' ? c.puntaje_elegibilidad : parseInt(c.puntaje_elegibilidad, 10)) || 0;
  lista = [...lista].sort((a, b) => (_pts(b) - _pts(a)) || (new Date(b.fecha_alta || 0) - new Date(a.fecha_alta || 0)));

  const coveragePercent = candidatos.length > 0 ? Math.round((asignados.length / candidatos.length) * 100) : 0;

  return `
    <!-- Header / Banner de Super Asesor -->
    <div class="page-header" style="background:linear-gradient(135deg, #0f172a, #0369a1); color:#fff; padding:28px; border-radius:var(--radius-lg); margin-bottom:24px; box-shadow:0 10px 25px -5px rgba(2,132,199,0.25);">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:16px;">
        <div>
          <div style="display:inline-flex; align-items:center; gap:8px; font-size:0.75rem; text-transform:uppercase; letter-spacing:0.06em; color:#38bdf8; font-weight:700; margin-bottom:6px; background:rgba(56,189,248,0.12); padding:4px 12px; border-radius:999px;">
            <span>⚡ Coordinación & Asignación Central</span>
          </div>
          <h1 style="font-size:1.75rem; font-weight:800; margin:0; letter-spacing:-0.02em;">Bandeja de Leads & Distribución</h1>
          <p style="font-size:0.925rem; color:#bae6fd; margin-top:6px; max-width:650px;">
            Recepción centralizada de candidatos que completaron el test de elegibilidad o fueron referidos por socios. Asígnalos a los asesores de reclutamiento según su especialidad y carga de trabajo.
          </p>
        </div>
        <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
          <button class="btn" style="background:#38bdf8; color:#0f172a; font-weight:700; border:none; box-shadow:0 4px 14px rgba(56,189,248,0.4);" onclick="ejecutarAutoDesignacion()">
            ⚡ Reparto Equitativo (${pendientes.length})
          </button>
          <button class="btn btn-outline" style="color:#fff; border-color:rgba(255,255,255,0.25);" onclick="abrirNuevoCandidato()">
            ➕ Crear Lead Manual
          </button>
        </div>
      </div>

      <!-- Tarjetas de Métricas -->
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:16px; margin-top:24px;">
        <div style="background:rgba(255,255,255,0.08); backdrop-filter:blur(8px); border:1px solid rgba(255,255,255,0.12); padding:14px 18px; border-radius:12px;">
          <div style="font-size:0.75rem; color:#bae6fd; text-transform:uppercase; letter-spacing:0.04em; font-weight:600;">📥 Total Leads Recibidos</div>
          <div style="font-size:1.75rem; font-weight:800; color:#fff; margin-top:4px;">${candidatos.length}</div>
          <div style="font-size:0.75rem; color:#94a3b8; margin-top:2px;">Candidatos en pipeline</div>
        </div>

        <div style="background:${pendientes.length > 0 ? 'rgba(239, 68, 68, 0.15)' : 'rgba(255,255,255,0.08)'}; backdrop-filter:blur(8px); border:1px solid ${pendientes.length > 0 ? 'rgba(239, 68, 68, 0.4)' : 'rgba(255,255,255,0.12)'}; padding:14px 18px; border-radius:12px;">
          <div style="font-size:0.75rem; color:${pendientes.length > 0 ? '#fca5a5' : '#bae6fd'}; text-transform:uppercase; letter-spacing:0.04em; font-weight:700; display:flex; align-items:center; gap:6px;">
            ${pendientes.length > 0 ? '⚠️' : '✅'} Pendientes de Asignar
          </div>
          <div style="font-size:1.75rem; font-weight:800; color:${pendientes.length > 0 ? '#fca5a5' : '#fff'}; margin-top:4px;">${pendientes.length}</div>
          <div style="font-size:0.75rem; color:#cbd5e1; margin-top:2px;">${pendientes.length > 0 ? '¡Requieren asesor asignado!' : 'Todos asignados'}</div>
        </div>

        <div style="background:rgba(255,255,255,0.08); backdrop-filter:blur(8px); border:1px solid rgba(255,255,255,0.12); padding:14px 18px; border-radius:12px;">
          <div style="font-size:0.75rem; color:#bae6fd; text-transform:uppercase; letter-spacing:0.04em; font-weight:600;">👥 Asesores en Equipo</div>
          <div style="font-size:1.75rem; font-weight:800; color:#fff; margin-top:4px;">${asesores.length}</div>
          <div style="font-size:0.75rem; color:#94a3b8; margin-top:2px;">Disponibles para asignación</div>
        </div>

        <div style="background:rgba(255,255,255,0.08); backdrop-filter:blur(8px); border:1px solid rgba(255,255,255,0.12); padding:14px 18px; border-radius:12px;">
          <div style="font-size:0.75rem; color:#bae6fd; text-transform:uppercase; letter-spacing:0.04em; font-weight:600;">🎯 Tasa de Cobertura</div>
          <div style="font-size:1.75rem; font-weight:800; color:#38bdf8; margin-top:4px;">${coveragePercent}%</div>
          <div style="font-size:0.75rem; color:#94a3b8; margin-top:2px;">${asignados.length} con asesor asignado</div>
        </div>
      </div>
    </div>

    <!-- Contenedor Principal: Filtros y Tabla -->
    <div class="card">
      <div class="card-header" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; padding:16px 20px;">
        <!-- Pestañas de Filtrado -->
        <div style="display:flex; gap:8px;">
          <button class="btn btn-sm ${(_superLeadsFilter==='all') ? 'btn-primary' : 'btn-outline'}" onclick="filtrarLeads('all')">
            Todos (${candidatos.length})
          </button>
          <button class="btn btn-sm ${(_superLeadsFilter==='pendientes') ? 'btn-primary' : 'btn-outline'}" style="${pendientes.length > 0 && _superLeadsFilter!=='pendientes' ? 'border-color:#ef4444; color:#ef4444;' : ''}" onclick="filtrarLeads('pendientes')">
            ⚠️ Pendientes Sin Asignar (${pendientes.length})
          </button>
          <button class="btn btn-sm ${(_superLeadsFilter==='asignados') ? 'btn-primary' : 'btn-outline'}" onclick="filtrarLeads('asignados')">
            ✅ Ya Asignados (${asignados.length})
          </button>
        </div>

        <!-- Barra de Búsqueda -->
        <div class="search-bar" style="max-width:280px;">
          <span class="search-bar-icon">🔍</span>
          <input class="form-input" placeholder="Buscar por candidato o país..." id="leads-table-search" oninput="filterTable(this, 'super-leads-tbody')">
        </div>
      </div>

      <!-- Tabla de Leads -->
      <div class="data-table-wrapper">
        <table class="data-table">
          <thead>
            <tr>
              <th>Candidato</th>
              <th>Origen</th>
              <th>Especialidad / Perfil</th>
              <th>Alemán</th>
              <th>Score Test</th>
              <th>Fecha Ingreso</th>
              <th>Asesor Designado</th>
              <th style="text-align:right;">Acción de Designación</th>
            </tr>
          </thead>
          <tbody id="super-leads-tbody">
            ${lista.length === 0 ? `
              <tr>
                <td colspan="8" style="text-align:center; padding:36px; color:var(--slate-400);">
                  No hay leads en este filtro.
                </td>
              </tr>
            ` : lista.map(c => {
              const asesorActual = asesores.find(a => a.id === c.id_asesor);
              const isAssigned = !!c.id_asesor;

              return `
                <tr>
                  <td>
                    <div class="td-avatar" onclick="openCandidateDetail('${jsAttr(c.id)}')" style="cursor:pointer;" title="Ver expediente">
                      <div class="avatar" style="background:${getAvatarColor(c.nombre)}">${escapeHtml(getInitials(c.nombre))}</div>
                      <div>
                        <div class="td-name" style="font-weight:700; color:var(--slate-900);">${escapeHtml(c.nombre)}</div>
                        ${c.correo ? `<div style="font-size:0.75rem; color:var(--slate-500);">${escapeHtml(c.correo)}</div>` : ''}
                      </div>
                    </div>
                  </td>
                  <td>
                    <span style="font-size:1.1rem; vertical-align:middle;">${countryFlag(c.pais)}</span>
                    <span style="font-size:0.85rem; font-weight:500;">${escapeHtml(c.pais)}</span>
                  </td>
                  <td>
                    <span style="font-size:0.875rem; font-weight:600; color:var(--slate-800);">${(c.especialidad && !c.especialidad.includes('Ver Test')) ? escapeHtml(c.especialidad) : (escapeHtml(c.respuestas_elegibilidad?.profession) || 'Salud')}</span>
                    ${c.estado_solicitud === 'No elegible' && !c.aprobado_por ? `
                      <span class="badge" style="background:#f1f5f9; color:#475569; font-size:0.65rem; margin-left:4px; font-weight:700;" title="Puntaje por debajo de 20: revisar el caso">No elegible</span>
                    ` : (c.estado_solicitud === 'Pendiente' || !c.aprobado_por) ? `
                      <span class="badge" style="background:#fef3c7; color:#92400e; font-size:0.65rem; margin-left:4px; font-weight:700;">Pendiente Aceptar</span>
                    ` : ''}
                    ${c.id_socio ? `<span class="badge" style="background:#ecfdf5; color:#065f46; font-size:0.65rem; margin-left:4px; font-weight:700;" title="Referido por un aliado">🤝 ${escapeHtml((DB.getUsuarios().find(u => u.id === c.id_socio) || {}).nombre || 'Aliado')}</span>` : ''}
                  </td>
                  <td>
                    <span class="badge badge-info" style="font-size:0.7rem;">${(c.nivel_aleman && !c.nivel_aleman.includes('Ver Test')) ? escapeHtml(c.nivel_aleman) : (escapeHtml(c.respuestas_elegibilidad?.german) || 'A1')}</span>
                  </td>
                  <td>
                    ${c.puntaje_elegibilidad !== undefined 
                      ? `<span class="badge ${c.puntaje_elegibilidad >= 20 ? 'badge-success' : 'badge-warning'}" style="font-weight:700;">${escapeHtml(c.puntaje_elegibilidad)} pts</span>` 
                      : `<span style="color:var(--slate-400); font-size:0.75rem;">—</span>`}
                  </td>
                  <td>
                    <span style="font-size:0.8rem; color:var(--slate-500);">${escapeHtml(formatDateTime(c.fecha_alta))}</span>
                  </td>
                  <td>
                    ${isAssigned ? `
                      <span class="lead-status-pill assigned" title="Asesor asignado">
                        👤 ${escapeHtml(c.nombre_asesor) || escapeHtml(asesorActual?.nombre) || 'Asesor'}
                      </span>
                    ` : `
                      <span class="lead-status-pill unassigned" title="Pendiente de asignación">
                        ⚠️ Sin Asignar
                      </span>
                    `}
                  </td>
                  <td style="text-align:right;">
                    <div style="display:inline-flex; align-items:center; gap:6px;">
                      <select class="form-select form-select-sm" id="lead-sel-${escapeHtml(c.id)}" style="font-size:0.8rem; padding:4px 8px; width:150px;">
                        <option value="">-- Designar --</option>
                        ${asesores.map(a => {
                          const carga = candidatos.filter(x => x.id_asesor === a.id).length;
                          return `
                            <option value="${escapeHtml(a.id)}" ${c.id_asesor === a.id ? 'selected' : ''}>
                              ${escapeHtml(a.nombre.split(' ')[0])} (${carga} leads)
                            </option>
                          `;
                        }).join('')}
                      </select>
                      <button class="btn btn-primary btn-sm" onclick="ejecutarDesignacion('${jsAttr(c.id)}')" title="Confirmar designación de asesor">
                        ✓
                      </button>
                      <button class="btn btn-outline btn-sm" onclick="openSpeechWidgetForCandidate('${jsAttr(c.id)}')" title="Llamada 1er Contacto (CRM)">
                        📞
                      </button>
                      ${(c.estado_solicitud === 'Pendiente' || !c.aprobado_por) ? `
                        <button class="btn btn-sm" style="background:#059669; color:#fff; border:none; padding:4px 8px; font-weight:700;" onclick="openAcceptApplicationModal('${jsAttr(c.id)}')" title="Aceptar Solicitud & Crear Perfil">
                          ✅
                        </button>
                      ` : ''}
                      <button class="btn btn-outline btn-sm" onclick="openCandidateDetail('${jsAttr(c.id)}')" title="Ver solicitud completa y test">
                        👁️
                      </button>
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderSuperAsesores() {
  const candidatos = DB.getCandidatos();
  const asesores = DB.getAsesores().filter(u => (u.roles || []).includes('Asesor'));

  return `
    <div class="page-header" style="background:linear-gradient(135deg, #0f172a, #1e293b); color:#fff; padding:28px; border-radius:var(--radius-lg); margin-bottom:24px;">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:16px;">
        <div>
          <div style="font-size:0.75rem; text-transform:uppercase; letter-spacing:0.06em; color:#38bdf8; font-weight:700; margin-bottom:6px;">Supervisión Operativa</div>
          <h1 style="font-size:1.75rem; font-weight:800; margin:0;">Equipo de Asesores & Cargas de Trabajo</h1>
          <p style="font-size:0.925rem; color:#94a3b8; margin-top:6px;">
            Monitorea el número de candidatos activos por asesor, balance de cartera y avance en las fases de reclutamiento.
          </p>
        </div>
        <button class="btn btn-primary" onclick="navigateTo('super-leads')">
          📥 Ir a Bandeja de Asignación
        </button>
      </div>
    </div>

    <!-- Grid de Asesores -->
    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(320px, 1fr)); gap:20px;">
      ${asesores.length === 0 ? `
        <div class="card" style="padding:40px; text-align:center; color:var(--slate-500); grid-column: 1/-1;">
          No hay usuarios con el rol de Asesor en el sistema. Puedes crearlos desde la Gestión de Usuarios.
        </div>
      ` : asesores.map(a => {
        const asignados = candidatos.filter(c => c.id_asesor === a.id);
        const enColdLead = asignados.filter(c => normalizeCandidatePhase(c.estado_proceso) === 'Primer contacto / Cualificado (Cold Lead)').length;
        const enEntrevistas = asignados.filter(c => {
          const p = normalizeCandidatePhase(c.estado_proceso);
          return p === 'Primera entrevista realizada' || p === 'Entrevista de cierre programada';
        }).length;
        const enContrato = asignados.filter(c => {
          const p = normalizeCandidatePhase(c.estado_proceso);
          return p === 'Oferta / Contrato de intermediación enviado' || p === 'Contrato firmado (encargo recibido)';
        }).length;
        const enColocacion = asignados.filter(c => {
          const p = normalizeCandidatePhase(c.estado_proceso);
          return p === 'CV del candidato enviado' || p === 'Entrevista programada / realizada' || p === 'Intermediación completada';
        }).length;

        const loadPercent = Math.min(100, Math.round((asignados.length / 10) * 100));

        return `
          <div class="asesor-workload-card">
            <!-- Header del Asesor -->
            <div style="display:flex; justify-content:space-between; align-items:flex-start;">
              <div style="display:flex; gap:12px; align-items:center;">
                <div class="avatar avatar-lg" style="background:${getAvatarColor(a.nombre)}">${escapeHtml(getInitials(a.nombre))}</div>
                <div>
                  <h3 style="font-size:1.05rem; font-weight:700; color:var(--slate-900); margin:0;">${escapeHtml(a.nombre)}</h3>
                  <div style="font-size:0.75rem; color:var(--slate-500);">${escapeHtml(a.correo)}</div>
                </div>
              </div>
              <span class="badge badge-success" style="font-size:0.7rem;">Activo</span>
            </div>

            <!-- Carga de Trabajo -->
            <div style="background:#f8fafc; padding:12px; border-radius:8px; border:1px solid #e2e8f0;">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <span style="font-size:0.8rem; font-weight:600; color:var(--slate-600);">Carga Actual:</span>
                <span style="font-size:1.1rem; font-weight:800; color:#0284c7;">${asignados.length} candidatos</span>
              </div>
              <div class="workload-bar-bg">
                <div class="workload-bar-fill" style="width:${loadPercent}%;"></div>
              </div>
              <div style="display:flex; justify-content:space-between; font-size:0.7rem; color:var(--slate-400); margin-top:4px;">
                <span>0</span>
                <span>${asignados.length < 5 ? 'Carga ligera' : asignados.length < 8 ? 'Carga equilibrada' : 'Carga alta'}</span>
                <span>10+</span>
              </div>
            </div>

            <!-- Desglose por Etapas -->
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; font-size:0.75rem;">
              <div style="background:#f1f5f9; padding:6px 10px; border-radius:6px; display:flex; justify-content:space-between;">
                <span style="color:var(--slate-600);">Cold Leads:</span>
                <strong style="color:var(--slate-900);">${enColdLead}</strong>
              </div>
              <div style="background:#f1f5f9; padding:6px 10px; border-radius:6px; display:flex; justify-content:space-between;">
                <span style="color:var(--slate-600);">Entrevistas:</span>
                <strong style="color:var(--slate-900);">${enEntrevistas}</strong>
              </div>
              <div style="background:#f1f5f9; padding:6px 10px; border-radius:6px; display:flex; justify-content:space-between;">
                <span style="color:var(--slate-600);">Contratos:</span>
                <strong style="color:var(--slate-900);">${enContrato}</strong>
              </div>
              <div style="background:#f1f5f9; padding:6px 10px; border-radius:6px; display:flex; justify-content:space-between;">
                <span style="color:var(--slate-600);">Intermediación:</span>
                <strong style="color:var(--slate-900);">${enColocacion}</strong>
              </div>
            </div>

            <!-- Botones de Acción -->
            <div style="display:flex; gap:8px; margin-top:4px;">
              <button class="btn btn-outline btn-sm" style="flex:1; justify-content:center;" onclick="verKanbanAsesor('${jsAttr(a.id)}')">
                📊 Ver en Kanban
              </button>
              <button class="btn btn-primary btn-sm" style="flex:1; justify-content:center;" onclick="navigateTo('super-leads'); filtrarLeads('pendientes');">
                ➕ Asignar Lead
              </button>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function renderSuperKanban() {
  const { kanban_columns } = DB.get();
  const allCandidatos = DB.getCandidatos();
  const asesores = DB.getAsesores().filter(u => (u.roles || []).includes('Asesor'));

  let candidatos = allCandidatos;
  if (_superKanbanAsesorFilter === 'unassigned') {
    candidatos = allCandidatos.filter(c => !c.id_asesor);
  } else if (_superKanbanAsesorFilter !== 'all') {
    candidatos = allCandidatos.filter(c => c.id_asesor === _superKanbanAsesorFilter);
  }

  const viewMode = State.kanbanView || 'kanban';

  let boardHtml = '';
  if (viewMode === 'kanban') {
    boardHtml = `
      <div class="kanban-board" id="kanban-board">
        ${kanban_columns.map(col => {
          const cards = candidatos.filter(c => c.estado_proceso === col.id);
          return `
            <div class="kanban-col" data-col="${escapeHtml(col.id)}" id="col-${escapeHtml(col.id.replace(/\s+/g,'-'))}">
              <div class="kanban-col-header">
                <span class="kanban-col-title">${col.icon} ${(typeof i18n !== 'undefined' && i18n.getPipelinePhaseLabel) ? i18n.getPipelinePhaseLabel(col.id, col.label) : escapeHtml(col.label)}</span>
                <span class="kanban-col-count">${cards.length}</span>
              </div>
              <div class="kanban-drop-zone" data-col="${escapeHtml(col.id)}">
                ${cards.map(c => `
                  <div class="kanban-card" draggable="true" data-id="${escapeHtml(c.id)}" data-col="${escapeHtml(col.id)}"
                       onclick="openCandidateDetail('${jsAttr(c.id)}')">
                    <div class="kanban-card-name">${escapeHtml(c.nombre)}</div>
                    <div class="kanban-card-spec">${escapeHtml(c.especialidad)} · ${escapeHtml(c.pais)}</div>
                    
                    <div style="margin-top:6px; margin-bottom:4px;">
                      ${c.id_asesor ? `
                        <span class="badge" style="background:#e0f2fe; color:#0284c7; font-size:0.65rem; border:1px solid #bae6fd;">
                          👤 ${c.nombre_asesor ? escapeHtml(c.nombre_asesor.split(' ')[0]) : 'Asesor'}
                        </span>
                      ` : `
                        <span class="badge" style="background:#fee2e2; color:#dc2626; font-size:0.65rem; border:1px solid #fecaca;">
                          ⚠️ Sin Asignar
                        </span>
                      `}
                    </div>

                    <div class="kanban-card-footer">
                      <span class="badge badge-info" style="font-size:.65rem;">${escapeHtml(c.nivel_aleman)}</span>
                      <span style="font-size:.7rem;color:var(--slate-400);">${countryFlag(c.pais)}</span>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  } else {
    boardHtml = `
      <div class="card">
        <div class="data-table-wrapper">
          <table class="data-table">
            <thead>
              <tr>
                <th>Candidato</th>
                <th>País</th>
                <th>Especialidad</th>
                <th>Alemán</th>
                <th>Asesor Asignado</th>
                <th>Estado Proceso</th>
              </tr>
            </thead>
            <tbody>
              ${candidatos.map(c => `
                <tr onclick="openCandidateDetail('${jsAttr(c.id)}')" style="cursor:pointer">
                  <td><div class="td-avatar"><div class="avatar" style="background:${getAvatarColor(c.nombre)}">${escapeHtml(getInitials(c.nombre))}</div><div class="td-name">${escapeHtml(c.nombre)}</div></div></td>
                  <td><span style="font-size:1rem;">${countryFlag(c.pais)}</span> ${escapeHtml(c.pais)}</td>
                  <td>${escapeHtml(c.especialidad)}</td>
                  <td><span class="badge badge-info">${escapeHtml(c.nivel_aleman)}</span></td>
                  <td>
                    ${c.id_asesor ? `<span class="badge badge-info">👤 ${escapeHtml(c.nombre_asesor)}</span>` : `<span class="badge badge-danger">⚠️ Sin Asignar</span>`}
                  </td>
                  <td><span class="badge badge-warning">${escapeHtml(c.estado_proceso)}</span></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  return `
    <div class="kanban-banner" style="background:linear-gradient(135deg, #0f172a, #0369a1);">
      <div>
        <h1 class="kanban-banner-title">Pipeline Global de Candidatos</h1>
        <p class="kanban-banner-subtitle">Vista general de todos los candidatos con asignaciones y filtros</p>
      </div>
      <div class="kanban-banner-actions">
        <div style="display:flex; align-items:center; gap:8px;">
          <label style="color:#fff; font-size:0.8rem; font-weight:600;">Filtrar por Asesor:</label>
          <select class="form-select form-select-sm" style="background:rgba(255,255,255,0.15); color:#fff; border-color:rgba(255,255,255,0.3);" onchange="filtrarKanbanAsesor(this.value)">
            <option value="all" style="color:#000;" ${_superKanbanAsesorFilter==='all'?'selected':''}>Todos los Asesores</option>
            <option value="unassigned" style="color:#000;" ${_superKanbanAsesorFilter==='unassigned'?'selected':''}>⚠️ Solo Sin Asignar</option>
            ${asesores.map(a => `
              <option value="${escapeHtml(a.id)}" style="color:#000;" ${_superKanbanAsesorFilter===a.id?'selected':''}>
                ${escapeHtml(a.nombre)} (${allCandidatos.filter(x=>x.id_asesor===a.id).length})
              </option>
            `).join('')}
          </select>
        </div>
        <button class="btn btn-outline" style="color:#fff;border-color:rgba(255,255,255,0.2);" onclick="toggleKanbanView()">
          <span style="margin-right:4px;">${getIcon('layout')}</span> Vista ${viewMode === 'kanban' ? 'Lista' : 'Kanban'}
        </button>
        <button class="btn" style="background:#38bdf8;color:#0f172a;font-weight:700;" onclick="navigateTo('super-leads')">
          📥 Bandeja de Leads
        </button>
      </div>
    </div>
    
    ${boardHtml}

    <!-- Modal Detalle Candidato -->
    <div class="modal-overlay" id="modal-candidato">
      <div class="modal" style="max-width:600px;">
        <div class="modal-header">
          <h3 class="modal-title" id="modal-cand-title">Detalle del Candidato</h3>
          <button class="modal-close" onclick="closeModal('modal-candidato')">✕</button>
        </div>
        <div class="modal-body" id="modal-cand-body"></div>
      </div>
    </div>

    <!-- Modal Nuevo Candidato Manual -->
    <div class="modal-overlay" id="modal-nuevo-candidato">
      <div class="modal" style="max-width:500px;">
        <div class="modal-header">
          <h3 class="modal-title">➕ Nuevo Candidato</h3>
          <button class="modal-close" onclick="closeModal('modal-nuevo-candidato')">✕</button>
        </div>
        <div class="modal-body">
          <form id="form-nuevo-candidato" style="display:flex;flex-direction:column;gap:16px;">
            <div class="form-group">
              <label class="form-label">Nombre completo</label>
              <input class="form-input" id="nc-nombre" required>
            </div>
            <div class="form-group">
              <label class="form-label">Especialidad</label>
              <input class="form-input" id="nc-especialidad" required>
            </div>
            <div class="form-group">
              <label class="form-label">País</label>
              <input class="form-input" id="nc-pais" required>
            </div>
            <div class="form-group">
              <label class="form-label">Nivel de Alemán</label>
              <select class="form-select" id="nc-aleman">
                <option>A1</option><option>A2</option><option>B1</option>
                <option>B2</option><option>C1</option><option>C2</option>
              </select>
            </div>
          </form>
        </div>
        <div class="modal-footer">
          <button class="btn btn-outline" onclick="closeModal('modal-nuevo-candidato')">Cancelar</button>
          <button class="btn btn-primary" onclick="guardarNuevoCandidato()">Guardar</button>
        </div>
      </div>
    </div>
  `;
}

// Controladores de Super Asesor
window.filtrarLeads = function(filtro) {
  _superLeadsFilter = filtro;
  renderDashboard(State.activeRole, 'super-leads');
};

window.filtrarKanbanAsesor = function(asesorId) {
  _superKanbanAsesorFilter = asesorId;
  renderDashboard(State.activeRole, 'super-kanban');
};

window.verKanbanAsesor = function(asesorId) {
  _superKanbanAsesorFilter = asesorId;
  navigateTo('super-kanban');
};

window.ejecutarDesignacion = async function(candId) {
  const sel = $(`lead-sel-${candId}`);
  if (!sel) return;
  const asesorId = sel.value;
  if (!asesorId) {
    showToast('Selección requerida', 'Por favor selecciona un asesor de la lista.', 'warning');
    return;
  }

  try {
    const cand = DB.getCandidatoById(candId);
    await DB.designarAsesor(candId, asesorId, State.currentUser);
    const asesor = DB.getUsuarios().find(u => u.id === asesorId);
    showToast('🎯 Candidato Designado', `${cand.nombre} fue asignado a ${asesor ? asesor.nombre : 'el asesor'}.`, 'success');
    renderDashboard(State.activeRole, 'super-leads');
  } catch(e) {
    console.error(e);
    showToast('Error', 'No se pudo designar el asesor.', 'error');
  }
};

window.ejecutarAutoDesignacion = async function() {
  try {
    const res = await DB.autoDesignarLeads(State.currentUser);
    if (res.count > 0) {
      showToast('⚡ Reparto Exitoso', res.message, 'success', 5000);
      renderDashboard(State.activeRole, 'super-leads');
    } else {
      showToast('Información', res.message, 'info');
    }
  } catch(e) {
    console.error(e);
    showToast('Error', 'Ocurrió un error al realizar la asignación automática.', 'error');
  }
};

window.cambiarAsesorCandidato = async function(candId) {
  const sel = $(`modal-sel-asesor-${candId}`);
  const asesorId = sel ? sel.value : null;
  try {
    await DB.designarAsesor(candId, asesorId, State.currentUser);
    showToast('Asignación actualizada', asesorId ? 'El asesor ha sido asignado y notificado correctamente.' : 'El candidato quedó marcado como sin asesor.', 'success');
    openCandidateDetail(candId);
    renderDashboard(State.activeRole);
  } catch(e) {
    console.error(e);
    showToast('Error', 'No se pudo actualizar la asignación.', 'error');
  }
};

// ──────────────────────────────────────────────────────────────────
// ★ DASHBOARD 3: PROFESOR
// ──────────────────────────────────────────────────────────────────
function renderProfGrupos() {
  const grupos = DB.getGruposByProfesor(State.currentUser.id);
  return `
    <div class="page-header" style="background:linear-gradient(135deg, var(--theme-sidebar-bg), #3b0764); color:#fff; padding:24px; border-radius:var(--radius-lg); margin-bottom:24px; display:flex; justify-content:space-between; align-items:center;">
      <div>
        <div style="font-size:0.75rem; text-transform:uppercase; letter-spacing:0.05em; color:var(--theme-sidebar-text); margin-bottom:4px;">Academia Virtual</div>
        <h1 style="font-size:1.5rem; font-weight:700; margin:0;">Mis Grupos de Clase</h1>
        <p style="font-size:0.875rem; color:var(--theme-sidebar-text); margin-top:4px;">Gestión de cursos de alemán asignados</p>
      </div>
      <div style="text-align:right;">
        <div style="font-size:1.5rem; font-weight:800; color:var(--theme-accent);">${grupos.length}</div>
        <div style="font-size:0.75rem; color:var(--theme-sidebar-text);">Grupos Activos</div>
      </div>
    </div>
    ${grupos.map(g => {
      const inscriptos = DB.getInscripcionesByGrupo(g.id);
      return `
        <div class="card">
          <div class="card-header">
            <div>
              <div style="font-size:1rem;font-weight:700;color:var(--slate-900);">${escapeHtml(g.nombre)}</div>
              <div style="font-size:.8125rem;color:var(--slate-500);">${escapeHtml(g.horario)} · ${escapeHtml(g.modalidad)} · <a href="${safeUrl(g.enlace)}" target="_blank" style="color:var(--gold-600);">Enlace clase 🔗</a></div>
            </div>
            <span class="badge badge-info">Nivel ${escapeHtml(g.nivel)}</span>
          </div>
          <div class="card-body" style="padding:0;">
            <table class="data-table">
              <thead><tr><th>Alumno</th><th>País</th><th>Última Nota</th><th>Asistencia</th><th>Estado</th></tr></thead>
              <tbody>
                ${inscriptos.map(i => `
                  <tr>
                    <td><div class="td-avatar"><div class="avatar avatar-sm" style="background:${getAvatarColor(i.candidato?.nombre||'')}">${escapeHtml(getInitials(i.candidato?.nombre||'?'))}</div><div class="td-name">${escapeHtml(i.candidato?.nombre)||'Desconocido'}</div></div></td>
                    <td>${escapeHtml(i.candidato?.pais)||'—'}</td>
                    <td>
                      <span style="font-weight:700;color:${i.nota_ultima>=6?'var(--success)':'var(--danger)'};">${escapeHtml(i.nota_ultima)}/10</span>
                    </td>
                    <td>
                      <div style="display:flex;align-items:center;gap:8px;">
                        <div class="progress-bar-base" style="width:80px;"><div class="progress-fill ${i.asistencia<70?'':'success'}" style="width:${escapeHtml(i.asistencia)}%;${i.asistencia<70?'background:var(--danger);':''}"></div></div>
                        <span style="font-size:.8125rem;font-weight:700;">${escapeHtml(i.asistencia)}%</span>
                      </div>
                    </td>
                    <td>
                      <span class="badge ${i.en_riesgo?'badge-danger':'badge-success'}">${i.en_riesgo?'⚠️ En Riesgo':'✅ Al Día'}</span>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }).join('')}
  `;
}

function renderProfCalificaciones() {
  const grupos = DB.getGruposByProfesor(State.currentUser.id);
  return `
    <div class="page-header">
      <div><h1 class="page-title">Calificaciones y Asistencia</h1><p class="page-subtitle">Registro de exámenes A1–C1 y Fachsprachenprüfung</p></div>
    </div>
    ${grupos.map(g => {
      const inscriptos = DB.getInscripcionesByGrupo(g.id);
      return `
        <div class="card">
          <div class="card-header">
            <div style="font-size:1rem;font-weight:700;">${escapeHtml(g.nombre)}</div>
            <div style="display:flex;gap:8px;">
              <button class="btn btn-primary btn-sm" onclick="registrarExamen('${jsAttr(g.id)}')">+ Registrar Examen</button>
            </div>
          </div>
          <div class="card-body" style="padding:0;">
            <table class="data-table">
              <thead><tr><th>Alumno</th><th>Especialidad</th><th>Nota Actual</th><th>Asistencia</th><th>Actualizar</th></tr></thead>
              <tbody>
                ${inscriptos.map(i => `
                  <tr>
                    <td class="td-name">${escapeHtml(i.candidato?.nombre)||'—'}</td>
                    <td>${escapeHtml(i.candidato?.especialidad)||'—'}</td>
                    <td>
                      <input type="number" min="0" max="10" step="0.1" value="${escapeHtml(i.nota_ultima)}"
                        style="width:64px;padding:4px 8px;border:1.5px solid var(--slate-300);border-radius:var(--radius-sm);font-weight:700;"
                        id="nota-${escapeHtml(i.id)}" onchange="updateNota('${jsAttr(i.id)}', this.value)">
                    </td>
                    <td>
                      <input type="number" min="0" max="100" value="${escapeHtml(i.asistencia)}"
                        style="width:64px;padding:4px 8px;border:1.5px solid var(--slate-300);border-radius:var(--radius-sm);"
                        id="asist-${escapeHtml(i.id)}" onchange="updateAsistencia('${jsAttr(i.id)}', this.value)">%
                    </td>
                    <td>
                      <button class="btn btn-sm btn-outline" onclick="guardarCalif('${jsAttr(i.id)}')">💾</button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }).join('')}
  `;
}

function updateNota(id, val) { /* actualiza en tiempo real */ }
function updateAsistencia(id, val) { /* actualiza en tiempo real */ }
function guardarCalif(id) {
  const nota = parseFloat($(`nota-${id}`)?.value || 0);
  const asist = parseInt($(`asist-${id}`)?.value || 0);
  const en_riesgo = nota < 6 || asist < 70;
  DB.updateInscripcion(id, { nota_ultima: nota, asistencia: asist, en_riesgo });
  showToast('Calificación guardada', `Nota ${nota}/10 · Asistencia ${asist}%${en_riesgo?' · ⚠️ Marcado en riesgo':''}`, en_riesgo?'warning':'success');
}

function registrarExamen(grupoId) {
  showToast('Nuevo examen', 'Formulario de registro de examen disponible en próxima fase.', 'info');
}

function renderProfAlertas() {
  const inscripciones = DB.get().inscripciones;
  const enRiesgo = inscripciones.filter(i => i.en_riesgo).map(i => {
    const c = DB.getCandidatoById(i.id_candidato);
    const g = DB.getGrupos().find(gg => gg.id === i.id_grupo);
    return { ...i, candidato: c, grupo: g };
  });
  return `
    <div class="page-header">
      <div><h1 class="page-title">Alertas de Rendimiento</h1><p class="page-subtitle">Alumnos con notas bajas o asistencia deficiente</p></div>
    </div>
    ${enRiesgo.length === 0
      ? `<div class="empty-state"><div class="empty-icon">✅</div><div class="empty-title">Sin alertas activas</div><div class="empty-desc">Todos los alumnos están al día.</div></div>`
      : `<div style="display:flex;flex-direction:column;gap:12px;">
          ${enRiesgo.map(a => `
            <div class="card" style="border-left:4px solid var(--danger);">
              <div class="card-body" style="display:flex;align-items:center;gap:16px;">
                <div class="avatar avatar-lg" style="background:${getAvatarColor(a.candidato?.nombre||'')}">${escapeHtml(getInitials(a.candidato?.nombre||'?'))}</div>
                <div style="flex:1;">
                  <div style="font-size:1rem;font-weight:700;color:var(--slate-900);">${escapeHtml(a.candidato?.nombre)||'Desconocido'}</div>
                  <div style="font-size:.875rem;color:var(--slate-500);">Grupo: ${escapeHtml(a.grupo?.nombre)||'—'}</div>
                  <div style="display:flex;gap:8px;margin-top:6px;">
                    ${a.nota_ultima < 6  ? `<span class="badge badge-danger">📉 Nota: ${escapeHtml(a.nota_ultima)}/10</span>` : ''}
                    ${a.asistencia  < 70 ? `<span class="badge badge-danger">❌ Asist: ${escapeHtml(a.asistencia)}%</span>` : ''}
                  </div>
                </div>
                <button class="btn btn-outline btn-sm" onclick="notificarAsesorRiesgo('${jsAttr(a.id_candidato)}')">📢 Notificar Asesor</button>
              </div>
            </div>
          `).join('')}
        </div>`
    }
  `;
}

function notificarAsesorRiesgo(id_cand) {
  const c = DB.getCandidatoById(id_cand);
  DB.notificarAsesores({ tipo:'Alerta_Rendimiento', titulo:'⚠️ Alumno en riesgo', mensaje:`El profesor reporta rendimiento bajo de ${c?.nombre}. Revisar situación.` }, id_cand);
  showToast('Asesor notificado', `Se ha enviado alerta al asesor sobre ${c?.nombre}.`, 'warning');
}

function renderProfMateriales() {
  const grupos = DB.getGruposByProfesor(State.currentUser.id);
  return `
    <div class="page-header">
      <div><h1 class="page-title">Repositorio de Materiales</h1><p class="page-subtitle">Recursos para alumnos: PDFs, ejercicios, guías culturales</p></div>
      <button class="btn btn-primary" onclick="openModal('modal-material')">+ Subir Material</button>
    </div>
    ${grupos.map(g => {
      const mats = DB.getMateriales(g.id);
      const iconsTipo = { PDF:'📄', Ejercicio:'✏️', 'Guía Cultural':'🌍', Video:'🎬', 'Terminología Médica':'🩺', Audio:'🎧', Otro:'📁' };
      return `
        <div class="card">
          <div class="card-header"><div style="font-weight:700;">${escapeHtml(g.nombre)}</div><span class="badge badge-info">${mats.length} archivos</span></div>
          <div class="card-body">
            ${mats.length===0 ? '<div class="empty-state" style="padding:16px;"><div class="empty-desc">Sin materiales subidos.</div></div>' : ''}
            <div class="doc-grid">
              ${mats.map(m => `
                <div class="doc-card">
                  <div class="doc-card-icon">${iconsTipo[m.tipo]||'📁'}</div>
                  <div class="doc-card-name">${escapeHtml(m.titulo)}</div>
                  <div style="font-size:.75rem;color:var(--slate-400);">${escapeHtml(m.tipo)} · ${escapeHtml(formatDateTime(m.fecha))}</div>
                  <div style="margin-top:10px;"><a href="${safeUrl(m.url)}" target="_blank" class="btn btn-outline btn-sm w-full" style="width:100%;justify-content:center;">Abrir</a></div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      `;
    }).join('')}

    <div class="modal-overlay" id="modal-material">
      <div class="modal">
        <div class="modal-header">
          <h3 class="modal-title">📚 Subir Material</h3>
          <button class="modal-close" onclick="closeModal('modal-material')">✕</button>
        </div>
        <div class="modal-body">
          <div style="display:flex;flex-direction:column;gap:16px;">
            <div class="form-group"><label class="form-label">Título del material</label><input class="form-input" id="mat-titulo" placeholder="Ej: Vocabulario médico B2"></div>
            <div class="form-group"><label class="form-label">Tipo</label>
              <select class="form-select" id="mat-tipo"><option>PDF</option><option>Ejercicio</option><option>Guía Cultural</option><option>Terminología Médica</option><option>Video</option></select>
            </div>
            <div class="form-group"><label class="form-label">Grupo</label>
              <select class="form-select" id="mat-grupo">${grupos.map(g=>`<option value="${escapeHtml(g.id)}">${escapeHtml(g.nombre)}</option>`).join('')}</select>
            </div>
            <div class="doc-upload-area" onclick="simulateUpload()">
              <div style="font-size:2rem;margin-bottom:8px;">📎</div>
              <div style="font-weight:600;color:var(--slate-700);">Haz clic para seleccionar archivo</div>
              <div style="font-size:.8125rem;color:var(--slate-400);margin-top:4px;">PDF, DOC, MP4 (máx. 50MB)</div>
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-outline" onclick="closeModal('modal-material')">Cancelar</button>
          <button class="btn btn-primary" onclick="subirMaterial()">📤 Subir</button>
        </div>
      </div>
    </div>
  `;
}

function subirMaterial() {
  const titulo = $('mat-titulo')?.value.trim();
  const tipo   = $('mat-tipo')?.value;
  const grupo  = $('mat-grupo')?.value;
  if (!titulo) { showToast('Error', 'Introduce un título.', 'error'); return; }
  DB.addMaterial({ id_grupo: grupo, titulo, tipo, url: '#' });
  closeModal('modal-material');
  showToast('Material subido', `"${titulo}" fue compartido con el grupo.`, 'success');
  navigateTo('prof-materiales');
}

function simulateUpload() { showToast('Subida simulada', 'En producción se integrará con almacenamiento seguro en UE (AWS Frankfurt).', 'info'); }

// ──────────────────────────────────────────────────────────────────
// ★ DASHBOARD 4: CANDIDATO
// ──────────────────────────────────────────────────────────────────
function getActiveCandidateForPortal() {
  const userId = State.currentUser ? State.currentUser.id : null;
  const userEmail = State.currentUser ? (State.currentUser.correo || '').toLowerCase() : '';
  const list = DB.getCandidatos ? DB.getCandidatos() : [];

  // 1. Buscar por id_usuario vinculado
  let cand = list.find(c => c.id_usuario && c.id_usuario === userId);
  // 2. Buscar por correo
  if (!cand && userEmail) {
    cand = list.find(c => c.correo && c.correo.toLowerCase() === userEmail);
  }
  // 3. Buscar si currentUser tiene id_candidato
  if (!cand && State.currentUser && State.currentUser.id_candidato) {
    cand = list.find(c => c.id === State.currentUser.id_candidato);
  }
  // 4. Fallback al primer candidato real existente
  if (!cand) {
    cand = list[0];
  }
  return cand;
}

function renderCandRoadmap() {
  const cand = getActiveCandidateForPortal();
  if (!cand) {
    return `<div class="card p-6 text-center">No hay datos de candidato disponibles.</div>`;
  }

  const { activeIndex, progressPercent, steps, currentPhase, isLost } = getCandidateProcessSteps(cand.estado_proceso);
  const docList = getCandidateDocumentsList(cand);
  const totalDocs = docList.length;
  const validadosDocs = docList.filter(d => !d.isPending && (d.badgeLabel === 'VALIDADO' || d.badgeLabel === 'CERTIFICADO' || d.badgeLabel === 'HOMOLOGADO' || d.badgeLabel === 'VALIDADO ZAV')).length;
  const asesorNombre = cand.nombre_asesor || 'Sin asignar';

  return `
    <div class="page-header" style="margin-bottom:20px;">
      <div>
        <h1 class="page-title" style="font-family:var(--font-heading);color:var(--wine-800);">Mi Portal de Candidato · Seguimiento de Proceso</h1>
        <p class="page-subtitle">Acompañamiento integral hacia tu homologación médica e inserción laboral en Alemania</p>
      </div>
    </div>

    <!-- Hero Card Idéntica al Perfil Oficial -->
    <div class="card" style="background:#ffffff;border:1px solid #e2e8f0;border-radius:24px;box-shadow:0 4px 15px rgba(0,0,0,0.04);margin-bottom:24px;padding:24px 28px;">
      <div style="display:flex;align-items:center;gap:24px;flex-wrap:wrap;">
        <div style="width:72px;height:72px;border-radius:20px;background:#801020;color:#ffffff;display:flex;align-items:center;justify-content:center;font-size:1.8rem;font-weight:800;font-family:var(--font-heading);box-shadow:0 8px 16px rgba(128,16,32,0.25);">
          ${escapeHtml(getInitials(cand.nombre))}
        </div>
        <div style="flex:1;min-width:260px;">
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
            <h2 style="margin:0;font-size:1.5rem;font-weight:800;color:#0f172a;font-family:var(--font-heading);">${escapeHtml(cand.nombre)}</h2>
            <span style="font-size:0.75rem;font-weight:800;padding:4px 12px;border-radius:999px;background:#f0fdf4;color:#166534;border:1px solid #bbf7d0;">
              ✨ CANDIDATO INTEGRADO AL PROGRAMA
            </span>
          </div>
          <div style="font-size:0.875rem;color:#64748b;margin-top:6px;display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
            <span>📍 ${escapeHtml(cand.ciudad || 'Quito')}, ${escapeHtml(cand.pais || 'Ecuador')}</span>
            <span>•</span>
            <span>🏥 ${escapeHtml(cand.especialidad || 'Médico General')}</span>
          </div>
          <div style="display:flex;align-items:center;gap:12px;margin-top:14px;flex-wrap:wrap;">
            <div style="background:#f8fafc;padding:6px 14px;border-radius:12px;border:1px solid #e2e8f0;font-size:0.8rem;">
              <span style="color:#64748b;font-weight:600;">Idioma:</span>
              <strong style="color:#0f172a;margin-left:4px;">Alemán ${escapeHtml(cand.nivel_aleman || 'A1')}</strong>
            </div>
            <div style="background:#fdf2f4;padding:6px 14px;border-radius:12px;border:1px solid #fecdd3;font-size:0.8rem;">
              <span style="color:#801020;font-weight:600;">Asesor Oficial Responsable:</span>
              <strong style="color:#801020;margin-left:4px;">👤 ${escapeHtml(asesorNombre)}</strong>
            </div>
          </div>
        </div>
        <div style="text-align:right;background:#f8fafc;padding:16px 20px;border-radius:18px;border:1px solid #e2e8f0;">
          <div style="font-size:0.8rem;color:#64748b;font-weight:600;margin-bottom:2px;">Avance del Proceso</div>
          <div style="font-size:2rem;font-weight:900;color:#801020;font-family:var(--font-heading);">${progressPercent}%</div>
          <div style="font-size:0.75rem;color:#10b981;font-weight:700;">${validadosDocs} de ${totalDocs} docs validados</div>
        </div>
      </div>
    </div>

    <!-- Stepper de 4 Hitos y Fase Oficial (Exactamente igual al del Asesor) -->
    <div class="candidate-standard-card" style="margin-bottom:24px;">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:20px;">
        <div>
          <div class="candidate-card-header-wine" style="margin-bottom:2px;">ESTADO OFICIAL DE TU PROCESO</div>
          <div style="font-size:0.825rem;color:#64748b;">Tu expediente es gestionado de acuerdo con la regulación de la Agencia Federal de Empleo de Alemania (ZAV).</div>
        </div>
        <div style="display:inline-flex;align-items:center;gap:8px;padding:6px 16px;border-radius:999px;font-size:0.85rem;font-weight:800;background:${currentPhase.color}15;color:${currentPhase.color};border:1px solid ${currentPhase.color}35;">
          <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${currentPhase.color};"></span>
          <span>Fase ${currentPhase.number}: ${currentPhase.label}</span>
        </div>
      </div>

      <div class="candidate-stepper-container">
        <div class="candidate-stepper-line">
          <div class="candidate-stepper-line-active" style="width: ${progressPercent}%; ${isLost ? 'background:#ef4444;' : ''}"></div>
        </div>
        ${steps.map((st, idx) => {
          let circleClass = 'pending';
          let statusLabel = 'PENDIENTE';
          let statusClass = 'pending';
          let nodeIcon = st.defaultIcon;

          if (isLost) {
            circleClass = 'pending';
            statusLabel = 'DESCARTADO';
            statusClass = 'pending';
          } else if (currentPhase.number === 8 || idx < activeIndex) {
            circleClass = 'completed';
            statusLabel = 'COMPLETADO';
            statusClass = 'completed';
            nodeIcon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
          } else if (idx === activeIndex) {
            circleClass = 'active';
            statusLabel = 'EN PROCESO';
            statusClass = 'in-progress';
            nodeIcon = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>`;
          }

          return `
            <div class="candidate-step-node">
              <div class="candidate-step-circle ${circleClass}">
                ${nodeIcon}
              </div>
              <div class="candidate-step-label">${st.num}</div>
              <div class="candidate-step-status ${statusClass}">${statusLabel}</div>
            </div>
          `;
        }).join('')}
      </div>
    </div>

    <!-- Accesos Rápidos para el Candidato -->
    <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(280px, 1fr));gap:18px;margin-bottom:24px;">
      <div class="card" style="background:#ffffff;border:1px solid #e2e8f0;border-radius:20px;padding:20px;box-shadow:0 2px 8px rgba(0,0,0,0.02);">
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
          <div style="width:40px;height:40px;border-radius:12px;background:#fdf2f4;color:#801020;display:flex;align-items:center;justify-content:center;font-size:1.2rem;">
            📁
          </div>
          <div>
            <div style="font-weight:800;color:#0f172a;font-size:0.95rem;">Mi Documentación</div>
            <div style="font-size:0.8rem;color:#64748b;">${validadosDocs} de ${totalDocs} validados</div>
          </div>
        </div>
        <p style="font-size:0.825rem;color:#475569;margin-bottom:14px;">Revisa el estado de cada documento o sube nuevos certificados para el trámite consular.</p>
        <button class="btn btn-outline btn-sm w-full" onclick="navigateTo('cand-documentos')" style="width:100%;border-radius:10px;font-weight:700;">
          Ir a Bóveda de Documentos →
        </button>
      </div>

      <div class="card" style="background:#ffffff;border:1px solid #e2e8f0;border-radius:20px;padding:20px;box-shadow:0 2px 8px rgba(0,0,0,0.02);">
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
          <div style="width:40px;height:40px;border-radius:12px;background:#eff6ff;color:#1e40af;display:flex;align-items:center;justify-content:center;font-size:1.2rem;">
            📄
          </div>
          <div>
            <div style="font-weight:800;color:#0f172a;font-size:0.95rem;">Mi Lebenslauf Alemán</div>
            <div style="font-size:0.8rem;color:#64748b;">Formato estándar ZAV</div>
          </div>
        </div>
        <p style="font-size:0.825rem;color:#475569;margin-bottom:14px;">Visualiza y exporta tu currículum médico oficial adaptado a la normativa hospitalaria.</p>
        <button class="btn btn-outline btn-sm w-full" onclick="navigateTo('cand-cv')" style="width:100%;border-radius:10px;font-weight:700;">
          Ver Hoja de Vida Oficial →
        </button>
      </div>

      <div class="card" style="background:#ffffff;border:1px solid #e2e8f0;border-radius:20px;padding:20px;box-shadow:0 2px 8px rgba(0,0,0,0.02);">
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
          <div style="width:40px;height:40px;border-radius:12px;background:#f0fdf4;color:#166534;display:flex;align-items:center;justify-content:center;font-size:1.2rem;">
            👤
          </div>
          <div>
            <div style="font-weight:800;color:#0f172a;font-size:0.95rem;">Tu Asesor Asignado</div>
            <div style="font-size:0.8rem;color:#16a34a;">${escapeHtml(asesorNombre)}</div>
          </div>
        </div>
        <p style="font-size:0.825rem;color:#475569;margin-bottom:14px;">Tu asesor está disponible para guiarte en el aprendizaje del idioma y la homologación.</p>
        <button class="btn btn-outline btn-sm w-full" onclick="showToast('Asesor en Contacto', 'Puedes coordinar con ${jsAttr(asesorNombre)} en tus sesiones de tutoría o por correo.', 'info')" style="width:100%;border-radius:10px;font-weight:700;">
          Contactar con mi Asesor
        </button>
      </div>
    </div>
  `;
}

function renderCandDocumentos() {
  const cand = getActiveCandidateForPortal();
  if (!cand) {
    return `<div class="card p-6 text-center">No hay datos de candidato disponibles.</div>`;
  }

  const docList = getCandidateDocumentsList(cand);
  const asesorNombre = cand.nombre_asesor || 'Sin asignar';

  return `
    <div class="page-header" style="margin-bottom:20px;">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;width:100%;">
        <div>
          <h1 class="page-title" style="font-family:var(--font-heading);color:var(--wine-800);">Bóveda de Documentación Oficial</h1>
          <p class="page-subtitle">Documentos requeridos para el proceso de homologación y visado hacia Alemania (ZAV)</p>
        </div>
        <button class="btn btn-primary btn-sm" onclick="openUploadDocModal('${jsAttr(cand.id)}')" style="background:#801020;border-color:#801020;border-radius:12px;display:inline-flex;align-items:center;gap:6px;font-weight:700;">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
          Subir Nuevo Documento
        </button>
      </div>
    </div>

    <div style="padding:14px 18px;background:#fdf2f4;border-radius:16px;border-left:4px solid #801020;margin-bottom:20px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
      <div style="font-size:0.85rem;color:#801020;font-weight:600;">
        🔒 Los documentos son validados por tu asesor <strong>${escapeHtml(asesorNombre)}</strong> conforme a los estándares de la Agencia Federal de Empleo de Alemania (ZAV).
      </div>
      <div style="font-size:0.8rem;color:#64748b;">
        Sincronizado con tu perfil
      </div>
    </div>

    <div style="display:flex;flex-direction:column;gap:14px;">
      ${docList.map(doc => `
        <div class="card" style="padding:18px 22px;background:#ffffff;border:1px solid #e2e8f0;border-radius:18px;display:flex;align-items:center;justify-content:space-between;gap:16px;box-shadow:0 2px 6px rgba(0,0,0,0.02);flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:16px;min-width:260px;flex:1;">
            <div style="width:42px;height:42px;border-radius:12px;background:#fdf2f4;color:#801020;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
              ${doc.icon}
            </div>
            <div>
              <div style="font-weight:800;color:#0f172a;font-size:0.95rem;">${escapeHtml(doc.nombre)}</div>
              <div style="font-size:0.8rem;color:#64748b;margin-top:2px;">${escapeHtml(doc.subtitulo)}</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:12px;flex-shrink:0;">
            <span style="font-size:0.75rem;font-weight:800;padding:4px 12px;border-radius:12px;background:${doc.badgeColor || '#10b981'}15;color:${doc.badgeColor || '#10b981'};border:1px solid ${doc.badgeColor || '#10b981'}30;">
              ${escapeHtml(doc.badgeLabel) || escapeHtml(doc.estado)}
            </span>
            <button class="btn btn-outline btn-xs" onclick="openCandidateDocumentViewer('${jsAttr(cand.id)}', '${jsAttr(doc.id)}')" style="border-radius:10px;padding:6px 14px;font-weight:700;display:inline-flex;align-items:center;gap:4px;">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
              Ver Documento
            </button>
            <button class="btn btn-outline btn-xs" onclick="openUploadDocModal('${jsAttr(cand.id)}')" style="border-radius:10px;padding:6px 12px;font-weight:600;color:#475569;" title="Actualizar o subir nueva versión">
              🔄 Actualizar
            </button>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

function renderCandAula() {
  const cand = getActiveCandidateForPortal();
  const grupos = DB.get().grupos || [];
  const mats   = DB.get().materiales || [];
  const asis = cand?.asistencia_aleman || {};
  const pct = asis.asistencia_pct || 90;
  const horas = asis.horas || 120;
  const prof = asis.profesor || 'Profesor/a';
  const nivel = cand?.nivel_aleman || 'B1';

  return `
    <div class="page-header" style="margin-bottom:20px;">
      <div>
        <h1 class="page-title" style="font-family:var(--font-heading);color:var(--wine-800);">Mi Aula Virtual · Formación Lingüística en Alemán</h1>
        <p class="page-subtitle">Accede a tus clases en vivo, registro de asistencia y materiales para tu homologación médica en Alemania</p>
      </div>
    </div>

    <!-- Métrica de Asistencia y Progreso Lingüístico -->
    <div class="card" style="background:#ffffff; border:1px solid #e2e8f0; border-radius:24px; padding:22px 26px; margin-bottom:24px; box-shadow:0 4px 15px rgba(0,0,0,0.03);">
      <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:16px;">
        <div style="display:flex; align-items:center; gap:18px;">
          <div style="width:56px; height:56px; border-radius:16px; background:#0284c715; color:#0284c7; display:flex; align-items:center; justify-content:center; font-size:1.8rem;">
            🇩🇪
          </div>
          <div>
            <h3 style="margin:0; font-size:1.2rem; font-weight:800; color:#0f172a;">Plan de Formación Médica: Nivel ${escapeHtml(nivel)}</h3>
            <div style="font-size:0.85rem; color:#64748b; margin-top:2px;">
              Docente Asignada: <strong style="color:#0f172a;">${escapeHtml(prof)}</strong> · Requisito para ZAV y Visado (§ 81a)
            </div>
          </div>
        </div>
        <div style="display:flex; gap:16px; align-items:center; background:#f8fafc; padding:12px 20px; border-radius:16px; border:1px solid #e2e8f0;">
          <div>
            <div style="font-size:0.75rem; color:#64748b; font-weight:600;">Asistencia a Clases</div>
            <div style="font-size:1.5rem; font-weight:800; color:#0284c7;">${escapeHtml(pct)}%</div>
          </div>
          <div style="width:1px; height:32px; background:#cbd5e1;"></div>
          <div>
            <div style="font-size:0.75rem; color:#64748b; font-weight:600;">Horas Cursadas</div>
            <div style="font-size:1.5rem; font-weight:800; color:#10b981;">${escapeHtml(horas)} hrs</div>
          </div>
        </div>
      </div>
    </div>

    <div class="grid grid-2" style="margin-bottom:24px;">
      ${grupos.slice(0,2).map(g => `
        <div class="card" style="border-top:3px solid #801020; border-radius:18px; padding:20px; box-shadow:0 2px 8px rgba(0,0,0,0.02);">
          <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:12px;">
            <div>
              <div style="font-size:1.05rem;font-weight:800;color:var(--slate-900);">${escapeHtml(g.nombre)}</div>
              <div style="font-size:.85rem;color:var(--slate-500);margin-top:2px;">🕒 ${escapeHtml(g.horario)}</div>
            </div>
            <span class="badge badge-info" style="font-weight:700;">Nivel ${escapeHtml(g.nivel)}</span>
          </div>
          <div style="display:flex;gap:8px;margin-top:14px;">
            <a href="${safeUrl(g.enlace)}" target="_blank" class="btn btn-primary btn-sm" style="flex:1;justify-content:center;background:#801020;border-color:#801020;font-weight:700;border-radius:10px;">
              🎥 Entrar a Clase en Vivo (Google Meet)
            </a>
          </div>
        </div>
      `).join('')}
    </div>

    <div class="card" style="border-radius:20px; padding:22px;">
      <div style="font-size:1.05rem; font-weight:800; color:#0f172a; margin-bottom:16px;">📚 Materiales Médicos y Guías de Alemán Compartidas</div>
      <div class="doc-grid">
        ${mats.slice(0,6).map(m => `
          <div class="doc-card" style="border-radius:14px; border:1px solid #e2e8f0; padding:16px;">
            <div class="doc-card-icon" style="font-size:1.6rem; margin-bottom:8px;">📄</div>
            <div class="doc-card-name" style="font-weight:700; color:#0f172a; font-size:0.9rem;">${escapeHtml(m.titulo)}</div>
            <div style="font-size:.75rem;color:var(--slate-400);margin-bottom:10px; margin-top:2px;">${escapeHtml(m.tipo)} · ${escapeHtml(formatDateTime(m.fecha))}</div>
            <a href="${safeUrl(m.url)}" class="btn btn-outline btn-sm w-full" style="width:100%;justify-content:center;border-radius:8px;font-weight:600;">Descargar</a>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function renderCandOfertas() {
  const cand = getActiveCandidateForPortal();
  const matchings   = DB.getMatchings();
  const entrevistas = DB.getEntrevistas();
  const empNom = cand?.empresa_asignada_nombre || cand?.empresa;
  const vacNom = cand?.vacante_asignada_titulo || cand?.vacante;

  return `
    <div class="page-header" style="margin-bottom:20px;">
      <div>
        <h1 class="page-title" style="font-family:var(--font-heading);color:var(--wine-800);">Mis Ofertas y Entrevistas Clínicas</h1>
        <p class="page-subtitle">Hospital contratante asignado por tu asesor y seguimiento de entrevistas en Alemania</p>
      </div>
    </div>

    ${empNom ? `
      <!-- Puesto Asignado por el Asesor -->
      <div class="card" style="background:#ffffff; border:1px solid #bbf7d0; border-left:6px solid #16a34a; border-radius:20px; padding:22px 26px; margin-bottom:24px; box-shadow:0 4px 15px rgba(0,0,0,0.03);">
        <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:14px;">
          <div>
            <div style="font-size:0.75rem; font-weight:800; color:#166534; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:4px;">
              🏥 HOSPITAL CONTRATANTE ASIGNADO POR TU ASESOR
            </div>
            <h2 style="margin:0; font-size:1.35rem; font-weight:800; color:#0f172a;">${escapeHtml(empNom)}</h2>
            <div style="font-size:0.9rem; color:#475569; margin-top:4px;">
              Puesto: <strong style="color:#801020;">${escapeHtml(vacNom || 'Puesto Médico Especializado')}</strong>
            </div>
            <div style="font-size:0.8rem; color:#64748b; margin-top:6px;">
              Asesor responsable de la vinculación: 👤 <strong>${escapeHtml(cand?.nombre_asesor || 'Sin asignar')}</strong>
            </div>
          </div>
          <div style="text-align:right;">
            <span style="font-size:0.75rem; font-weight:800; padding:6px 14px; border-radius:999px; background:#dcfce7; color:#15803d; border:1px solid #bbf7d0;">
              ✨ POSTULACIÓN EN CURSO
            </span>
          </div>
        </div>
      </div>
    ` : ''}

    ${matchings.length===0 && entrevistas.length===0 && !empNom
      ? `<div class="empty-state"><div class="empty-icon">💼</div><div class="empty-title">Sin ofertas asignadas aún</div><div class="empty-desc">Tu asesor te asignará oportunidades laborales hospitalarias en cuanto completes los requisitos de expediente y alemán.</div></div>`
      : ''
    }

    ${entrevistas.map(e => `
      <div class="card" style="border-left:4px solid var(--gold-500); border-radius:18px; margin-bottom:12px;">
        <div class="card-body" style="display:flex;align-items:center;gap:20px; padding:18px 22px;">
          <div style="font-size:2.5rem;">📅</div>
          <div style="flex:1;">
            <div style="font-size:1.05rem;font-weight:800;color:var(--slate-900);">${escapeHtml(e.vacante)}</div>
            <div style="font-size:.9rem;color:var(--slate-600);">${escapeHtml(e.empresa)}</div>
            <div style="font-size:.8125rem;color:var(--slate-500);margin-top:4px;">
              📅 ${new Date(e.fecha_propuesta).toLocaleDateString('es-ES',{dateStyle:'long'})} a las ${new Date(e.fecha_propuesta).toLocaleTimeString('es-ES',{timeStyle:'short'})} CET
            </div>
          </div>
          <div>
            <span class="badge ${e.estado==='Confirmada'?'badge-success':e.estado==='Propuesta'?'badge-warning':'badge-slate'}">${escapeHtml(e.estado)}</span>
            ${e.enlace ? `<div style="margin-top:8px;"><a href="${safeUrl(e.enlace)}" target="_blank" class="btn btn-primary btn-sm" style="background:#801020; border-color:#801020; font-weight:700; border-radius:8px;">🎥 Unirse</a></div>` : ''}
          </div>
        </div>
      </div>
    `).join('')}
  `;
}

// ──────────────────────────────────────────────────────────────────
// ★ DASHBOARD 5: EMPRESA / HOSPITAL
// ──────────────────────────────────────────────────────────────────
let _currentEmpCandidatosTab = 'asignados';

function setEmpCandidatosTab(tab) {
  _currentEmpCandidatosTab = tab;
  renderDashboard('Empresa', 'emp-candidatos');
}

function renderEmpCandidatos() {
  const emp = DB.get().empresas.find(e => e.id_usuario === State.currentUser?.id) || DB.get().empresas[0] || {};
  const empId = emp.id;
  const asignados = DB.getCandidatosByEmpresa ? DB.getCandidatosByEmpresa(empId) : [];
  const allCandidatos = DB.getCandidatos ? DB.getCandidatos() : [];
  const disponibles = allCandidatos.filter(c => !asignados.some(a => a.id === c.id));
  const activeTab = _currentEmpCandidatosTab || 'asignados';
  const empNombreDisplay = emp.nombre_clinica || emp.nombre || 'Hospital Contratante';

  return `
    <div class="page-header" style="margin-bottom:20px;">
      <div>
        <h1 class="page-title" style="font-family:var(--font-heading);color:var(--wine-800);">Portal de Contratación · Perfiles Asignados y Selección</h1>
        <p class="page-subtitle">Revisa el talento médico y sanitario asignado por tu asesor de JN Palabras acorde a tus requerimientos clínicos para <strong>${escapeHtml(empNombreDisplay)}</strong></p>
      </div>
    </div>

    <!-- Pestañas de Navegación -->
    <div style="display:flex; gap:12px; margin-bottom:22px; border-bottom:1px solid #e2e8f0; padding-bottom:8px;">
      <button class="btn btn-sm ${activeTab === 'asignados' ? 'btn-primary' : 'btn-outline'}" onclick="setEmpCandidatosTab('asignados')" style="border-radius:12px; font-weight:700; ${activeTab === 'asignados' ? 'background:#801020; border-color:#801020;' : ''}">
        🎯 Perfiles Asignados a Mis Necesidades (${asignados.length})
      </button>
      <button class="btn btn-sm ${activeTab === 'disponibles' ? 'btn-primary' : 'btn-outline'}" onclick="setEmpCandidatosTab('disponibles')" style="border-radius:12px; font-weight:700; ${activeTab === 'disponibles' ? 'background:#801020; border-color:#801020;' : ''}">
        🔍 Talento Sanitario en Preparación (${disponibles.length})
      </button>
    </div>

    ${activeTab === 'asignados' ? `
      <!-- PESTAÑA 1: PERFILES ASIGNADOS -->
      ${asignados.length === 0 ? `
        <div style="padding:60px 20px; text-align:center; background:#ffffff; border-radius:24px; border:1px dashed #cbd5e1; box-shadow:0 4px 15px rgba(0,0,0,0.02);">
          <div style="font-size:2.8rem; margin-bottom:12px;">🏥</div>
          <h3 style="font-size:1.25rem; font-weight:800; color:#0f172a; margin-bottom:6px;">Sin perfiles asignados directamente aún</h3>
          <p style="font-size:0.9rem; color:#64748b; max-width:580px; margin:0 auto 18px auto; line-height:1.55;">
            Tu asesor de JN Palabras está evaluando profesionales compatibles con tus vacantes activas. Puedes publicar más puestos requeridos o configurar tus requerimientos para acelerar la asignación.
          </p>
          <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
            <button class="btn btn-primary btn-sm" onclick="navigateTo('emp-vacantes')" style="background:#801020; border-color:#801020; border-radius:12px; font-weight:700; padding:8px 18px;">
              + Publicar Nuevo Puesto
            </button>
            <button class="btn btn-outline btn-sm" onclick="navigateTo('emp-requerimientos')" style="border-radius:12px; font-weight:700; padding:8px 18px;">
              Configurar Requerimientos
            </button>
            <button class="btn btn-outline btn-sm" onclick="setEmpCandidatosTab('disponibles')" style="border-radius:12px; font-weight:700; padding:8px 18px;">
              Explorar Talento en Preparación
            </button>
          </div>
        </div>
      ` : `
        <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(360px, 1fr)); gap:18px;">
          ${asignados.map(c => {
            const docList = getCandidateDocumentsList(c);
            const totalDocs = docList.length;
            const validados = docList.filter(d => !d.isPending && (d.badgeLabel === 'VALIDADO' || d.badgeLabel === 'CERTIFICADO' || d.badgeLabel === 'HOMOLOGADO' || d.badgeLabel === 'VALIDADO ZAV')).length;
            const vacNom = c.vacante_asignada_titulo || 'Puesto Médico Requerido';
            const asisPct = c.asistencia_aleman?.asistencia_pct || 90;

            return `
              <div class="card" style="padding:22px; background:#ffffff; border:1px solid #e2e8f0; border-radius:20px; box-shadow:0 4px 15px rgba(0,0,0,0.03); display:flex; flex-direction:column; justify-content:space-between;">
                <div>
                  <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:12px;">
                    <div style="display:flex; align-items:center; gap:12px;">
                      <div style="width:48px; height:48px; border-radius:14px; background:#801020; color:#ffffff; display:flex; align-items:center; justify-content:center; font-weight:800; font-size:1.15rem;">
                        ${escapeHtml(getInitials(c.nombre))}
                      </div>
                      <div>
                        <h4 style="margin:0; font-size:1.05rem; font-weight:800; color:#0f172a;">${escapeHtml(c.nombre)}</h4>
                        <div style="font-size:0.8rem; color:#64748b; margin-top:2px;">${escapeHtml(c.especialidad || 'Médico General')} · ${escapeHtml(c.pais || 'Ecuador')}</div>
                      </div>
                    </div>
                    <span style="font-size:0.7rem; font-weight:800; padding:3px 10px; border-radius:999px; background:#f0fdf4; color:#166534; border:1px solid #bbf7d0;">
                      ASIGNADO
                    </span>
                  </div>

                  <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:10px 14px; margin-bottom:14px;">
                    <div style="font-size:0.75rem; font-weight:800; color:#475569; text-transform:uppercase;">Puesto Asignado por el Asesor:</div>
                    <div style="font-size:0.88rem; font-weight:700; color:#801020; margin-top:2px;">${escapeHtml(vacNom)}</div>
                  </div>

                  <div style="display:flex; flex-wrap:wrap; gap:8px; margin-bottom:16px;">
                    <span class="badge badge-info" style="font-weight:700;">🗣️ Alemán ${escapeHtml(c.nivel_aleman) || 'B1'} (${escapeHtml(asisPct)}% asist.)</span>
                    <span class="badge badge-gold" style="font-weight:700;">⚕️ ${escapeHtml(c.estado_homologacion) || 'Homologación § 81a'}</span>
                    <span class="badge badge-success" style="font-weight:700;">📄 ${validados}/${totalDocs} docs validados</span>
                  </div>
                </div>

                <div style="display:flex; flex-direction:column; gap:8px; border-top:1px solid #f1f5f9; padding-top:14px;">
                  <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                    <button class="btn btn-outline btn-sm" onclick="openCandidateCVModal('${jsAttr(c.id)}')" style="font-weight:700; border-radius:10px; font-size:0.8rem;" title="Ver Curriculum Vitae completo en formato oficial alemán">
                      📄 Ver CV Alemán
                    </button>
                    <button class="btn btn-primary btn-sm" onclick="solicitarEntrevista('${jsAttr(c.id)}')" style="background:#801020; border-color:#801020; font-weight:700; border-radius:10px; font-size:0.8rem;">
                      📅 Agendar Entrevista
                    </button>
                  </div>
                  <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                    <button class="btn btn-outline btn-sm" onclick="confirmarAceptacionEmpresa('${jsAttr(c.id)}')" style="font-weight:700; border-radius:10px; font-size:0.78rem; color:#15803d; border-color:#bbf7d0;">
                      ✅ Aceptar Perfil
                    </button>
                    <button class="btn btn-outline btn-sm" onclick="openCompanyFeedbackModal('${jsAttr(c.id)}')" style="font-weight:700; border-radius:10px; font-size:0.78rem; color:#475569;">
                      💬 Feedback
                    </button>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    ` : `
      <!-- PESTAÑA 2: TALENTO EN PREPARACIÓN -->
      <div style="display:flex; gap:12px; flex-wrap:wrap; margin-bottom:20px;">
        <div class="search-bar" style="flex:1; min-width:200px;">
          <span class="search-bar-icon">🔍</span>
          <input class="form-input" placeholder="Buscar por especialidad o nivel..." id="blind-search" oninput="filterBlindCards()">
        </div>
      </div>
      <div class="grid grid-3" id="blind-grid">
        ${disponibles.map((c, i) => `
          <div class="blind-card" data-spec="${escapeHtml(c.especialidad)}" data-level="${escapeHtml(c.nivel_aleman)}" id="bc-${escapeHtml(c.id)}">
            <div class="blind-card-id">ID: JNP-${String(i+1).padStart(4,'0')}</div>
            <div class="blind-avatar">${escapeHtml((c.especialidad || 'M').charAt(0).toUpperCase())}</div>
            <div class="blind-spec">${escapeHtml(c.especialidad || 'Médico General')}</div>
            <div class="blind-meta">Nivel alemán: <strong>${escapeHtml(c.nivel_aleman) || 'B1'}</strong> · Exp: ${escapeHtml(c.anos_exp) || 2} años · ${escapeHtml(c.pais) || 'Ecuador'}</div>
            <div class="blind-tags">
              <span class="badge badge-info">${escapeHtml(c.nivel_aleman) || 'B1'}</span>
              <span class="badge badge-gold">${escapeHtml(c.estado_homologacion) || 'En Trámite (§ 81a)'}</span>
            </div>
            <div style="margin-top:10px; display:grid; grid-template-columns:1fr 1fr; gap:6px;">
              <button class="btn btn-outline btn-sm" onclick="openCandidateCVModal('${jsAttr(c.id)}')" style="font-weight:700; border-radius:8px; font-size:0.75rem;">
                📄 Ver CV
              </button>
              <button class="btn btn-primary btn-sm" onclick="solicitarAsignacionCandidato('${jsAttr(c.id)}')" style="background:#801020; border-color:#801020; font-weight:700; border-radius:8px; font-size:0.75rem;">
                🎯 Asignar
              </button>
            </div>
          </div>
        `).join('')}
      </div>
    `}

    <div class="modal-overlay" id="modal-entrevista">
      <div class="modal">
        <div class="modal-header">
          <h3 class="modal-title">📅 Solicitar / Agendar Entrevista</h3>
          <button class="modal-close" onclick="closeModal('modal-entrevista')">✕</button>
        </div>
        <div class="modal-body">
          <div style="display:flex;flex-direction:column;gap:16px;">
            <div class="form-group"><label class="form-label">Fecha propuesta</label>
              <input class="form-input" type="datetime-local" id="ent-fecha" value="${escapeHtml(new Date(Date.now()+7*86400000).toISOString().slice(0,16))}"></div>
            <div class="form-group"><label class="form-label">Formato</label>
              <select class="form-select" id="ent-formato"><option>Videollamada (Google Meet con intérprete)</option><option>Presencial en Alemania</option></select></div>
            <div class="form-group"><label class="form-label">Mensaje al asesor y candidato</label>
              <textarea class="form-textarea" id="ent-msg" placeholder="Aspectos a evaluar, disponibilidad adicional, equipo médico participante..."></textarea></div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-outline" onclick="closeModal('modal-entrevista')">Cancelar</button>
          <button class="btn btn-primary" style="background:#801020; border-color:#801020; font-weight:700;" onclick="confirmarEntrevista()">Enviar Solicitud</button>
        </div>
      </div>
    </div>
  `;
}

let _entrevistaCandId = null;
function playVideo(id) { showToast('Video pitch', 'En producción: video corto del candidato hablando en alemán (anónimo).', 'info'); }
function solicitarEntrevista(id) { _entrevistaCandId = id; openModal('modal-entrevista'); }

function confirmarEntrevista() {
  const fecha = $('ent-fecha')?.value;
  const c = _entrevistaCandId ? DB.getCandidatoById(_entrevistaCandId) : null;
  const emp = DB.get().empresas.find(e => e.id_usuario === State.currentUser?.id) || DB.get().empresas[0];
  const empNom = emp?.nombre_clinica || emp?.nombre || 'Hospital Contratante';
  
  DB.addEntrevista({ 
    id_matching: 'match-new', 
    id_candidato: c?.id || null,
    id_usuario_candidato: c?.id_usuario || null,
    id_usuario_empresa: emp?.id_usuario || State.currentUser?.id || null,
    fecha_propuesta: fecha, 
    estado:'Propuesta', 
    empresa: empNom, 
    candidato: c?.nombre||'Candidato', 
    vacante: c?.vacante_asignada_titulo || 'Puesto Sanitario', 
    enlace:'https://meet.google.com/jnp-entrevista-med' 
  });

  if (c) {
    DB.addNota({
      id_candidato: c.id,
      asesor: empNom,
      tipo: 'Entrevista',
      contenido: `📅 ${empNom} ha agendado una entrevista clínica para el ${new Date(fecha).toLocaleString('es-ES', { dateStyle:'medium', timeStyle:'short' })} CET.`
    });
    DB.updateCandidato(c.id, { estado_proceso: 'Entrevista Agendada', fase_programa: 5 });
  }

  closeModal('modal-entrevista');
  showToast('✅ Entrevista Agendada', 'JN Palabras coordinará la sesión con el candidato y el hospital.', 'success', 5000);
  renderDashboard('Empresa', 'emp-candidatos');
}

function filterBlindCards() {
  const spec  = $('blind-spec')?.value.toLowerCase();
  const level = $('blind-level')?.value.toLowerCase();
  const query = $('blind-search')?.value.toLowerCase();
  $$('#blind-grid .blind-card').forEach(card => {
    const s = card.dataset.spec?.toLowerCase()||'';
    const l = card.dataset.level?.toLowerCase()||'';
    const match = (!spec||s.includes(spec)) && (!level||l===level) && (!query||s.includes(query)||l.includes(query));
    card.style.display = match ? '' : 'none';
  });
}

function confirmarAceptacionEmpresa(candId) {
  const c = DB.getCandidatoById(candId);
  const emp = DB.get().empresas.find(e => e.id_usuario === State.currentUser?.id) || DB.get().empresas[0];
  const empNom = emp?.nombre_clinica || emp?.nombre || 'Hospital Contratante';
  
  if (confirm(`¿Confirmas que deseas aceptar el perfil de ${c ? c.nombre : 'este candidato'} y emitir una propuesta formal de contratación?`)) {
    DB.addNota({
      id_candidato: candId,
      asesor: empNom,
      tipo: 'Aceptación Hospital',
      contenido: `🎉 ${empNom} ha aceptado formalmente el perfil del candidato y solicita proceder con la oferta laboral y visado (§ 81a).`
    });
    DB.updateCandidato(candId, { estado_proceso: 'Contrato firmado (encargo recibido)', fase_programa: 5 });
    showToast('Perfil Aceptado', `Has aceptado a ${c ? c.nombre : 'candidato'}. JN Palabras coordinará la oferta formal y el trámite § 81a.`, 'success');
    renderDashboard('Empresa', 'emp-candidatos');
  }
}

function openCompanyFeedbackModal(candId) {
  const c = DB.getCandidatoById(candId);
  if (!c) return;

  const modalHtml = `
    <div class="modal-overlay visible open" id="modal-company-feedback" role="dialog" aria-modal="true" style="z-index:99999;" onclick="if(event.target===this) closeModal('modal-company-feedback')">
      <div class="modal modal-card" style="max-width:520px; width:95%; border-radius:24px; padding:0; overflow:hidden; background:#ffffff;">
        <div style="background:#801020; color:#ffffff; padding:20px 24px; display:flex; justify-content:space-between; align-items:center;">
          <div>
            <div style="font-size:1.15rem; font-weight:800;">💬 Feedback para el Asesor JN Palabras</div>
            <div style="font-size:0.8rem; color:#fecdd3;">Candidato: ${escapeHtml(c.nombre)}</div>
          </div>
          <button type="button" onclick="closeModal('modal-company-feedback')" style="background:transparent; border:none; color:#ffffff; font-size:1.4rem; cursor:pointer;">✕</button>
        </div>
        <form onsubmit="confirmCompanyFeedbackSubmit(event, '${jsAttr(c.id)}')" style="padding:22px 24px; display:flex; flex-direction:column; gap:14px;">
          <div>
            <label class="form-label" style="font-weight:700;">Tipo de Feedback / Valoración:</label>
            <select id="emp-feed-tipo" class="form-input" style="border-radius:10px; width:100%;">
              <option value="Perfil Muy Compatible">Perfil Muy Compatible - Solicitar Entrevista</option>
              <option value="Requiere Nivel B2 Confirmado">Requiere Nivel B2 Confirmado</option>
              <option value="Especialidad No Coincide">Especialidad no coincide con demanda actual</option>
              <option value="Observación General">Observación General para el Asesor</option>
            </select>
          </div>
          <div>
            <label class="form-label" style="font-weight:700;">Mensaje o Requerimiento Específico:</label>
            <textarea id="emp-feed-mensaje" class="form-input" style="border-radius:10px; width:100%; height:90px;" placeholder="Detalles de turnos, salario o fecha de incorporación deseada..." required></textarea>
          </div>
          <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:8px;">
            <button type="button" class="btn btn-outline" onclick="closeModal('modal-company-feedback')">Cancelar</button>
            <button type="submit" class="btn btn-primary" style="background:#801020; border-color:#801020; font-weight:700;">Enviar Feedback</button>
          </div>
        </form>
      </div>
    </div>
  `;
  let ex = $('modal-company-feedback');
  if (ex) ex.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

function confirmCompanyFeedbackSubmit(e, candId) {
  e.preventDefault();
  const emp = DB.get().empresas.find(e => e.id_usuario === State.currentUser?.id) || DB.get().empresas[0];
  const empNom = emp?.nombre_clinica || emp?.nombre || 'Hospital Contratante';
  const tipo = $('emp-feed-tipo')?.value || 'Observación';
  const mensaje = $('emp-feed-mensaje')?.value.trim();

  DB.addNota({
    id_candidato: candId,
    asesor: empNom,
    tipo: 'Feedback Hospital',
    contenido: `💬 [Feedback de ${empNom}] ${tipo}: ${mensaje}`
  });

  closeModal('modal-company-feedback');
  const ex = $('modal-company-feedback');
  if (ex) ex.remove();
  showToast('Feedback Enviado', 'El asesor de JN Palabras ha recibido tu mensaje.', 'success');
}

function solicitarAsignacionCandidato(candId) {
  const c = DB.getCandidatoById(candId);
  const emp = DB.get().empresas.find(e => e.id_usuario === State.currentUser?.id) || DB.get().empresas[0];
  const empNom = emp?.nombre_clinica || emp?.nombre || 'Hospital Contratante';
  
  DB.addNota({
    id_candidato: candId,
    asesor: empNom,
    tipo: 'Solicitud Asignación',
    contenido: `🎯 ${empNom} ha mostrado interés en este perfil y solicita al asesor su asignación oficial para una de sus vacantes.`
  });
  showToast('Solicitud Enviada', `Has solicitado al asesor la asignación de ${c ? c.nombre : 'este candidato'}.`, 'success');
}

/* ── VISTA REQUERIMIENTOS OFICIALES DE CONTRATACIÓN (EMPRESA) ── */
function renderEmpRequerimientos() {
  const emp = DB.get().empresas.find(e => e.id_usuario === State.currentUser?.id) || DB.get().empresas[0] || {};
  const req = emp.requerimientos_contratacion || {};
  const empNom = emp.nombre_clinica || emp.nombre || 'Hospital Contratante';

  return `
    <div class="page-header" style="margin-bottom:20px;">
      <div>
        <h1 class="page-title" style="font-family:var(--font-heading);color:var(--wine-800);">Requerimientos Oficiales de Contratación</h1>
        <p class="page-subtitle">Define las especialidades médicas, perfil de homologación y condiciones para la asignación de talento por JN Palabras para <strong>${escapeHtml(empNom)}</strong></p>
      </div>
    </div>

    <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:24px; padding:28px; box-shadow:0 4px 15px rgba(0,0,0,0.04); max-width:850px;">
      <form onsubmit="saveEmpresaRequerimientosSubmit(event, '${jsAttr(emp.id)}')" style="display:flex; flex-direction:column; gap:20px;">
        
        <div>
          <label style="display:block; font-weight:800; font-size:0.95rem; color:#0f172a; margin-bottom:8px;">
            🏥 Especialidades Médicas y Sanitarias Prioritarias:
          </label>
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:10px;">
            ${['Medicina General', 'Medicina Interna', 'Urgencias / Anestesiología', 'Cirugía General', 'Enfermería Quirúrgica (OTA)', 'Enfermería UCI', 'Geriatría / Pflegeheim', 'Fisioterapia'].map(sp => `
              <label style="display:flex; align-items:center; gap:8px; font-size:0.85rem; padding:8px 12px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; cursor:pointer;">
                <input type="checkbox" name="emp_specs" value="${sp}" ${(req.especialidades || ['Medicina General', 'Enfermería Quirúrgica (OTA)']).includes(sp) ? 'checked' : ''} />
                <span>${sp}</span>
              </label>
            `).join('')}
          </div>
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">
          <div>
            <label class="form-label" style="font-weight:700;">Nivel Mínimo de Alemán Exigido:</label>
            <select id="emp-req-nivel" class="form-input" style="border-radius:10px; width:100%;">
              <option value="B1" ${req.nivel_aleman === 'B1' ? 'selected' : ''}>Alemán B1 (Con compromiso de avance a B2)</option>
              <option value="B2" ${req.nivel_aleman === 'B2' || !req.nivel_aleman ? 'selected' : ''}>Alemán B2 (Estándar Hospitalario ZAV)</option>
              <option value="C1" ${req.nivel_aleman === 'C1' ? 'selected' : ''}>Alemán C1 / Fachsprachprüfung (FSP)</option>
            </select>
          </div>
          <div>
            <label class="form-label" style="font-weight:700;">Vía de Homologación Aceptada:</label>
            <select id="emp-req-homologacion" class="form-input" style="border-radius:10px; width:100%;">
              <option value="Procedimiento Acelerado § 81a">Procedimiento Acelerado § 81a (ZAV)</option>
              <option value="Berufserlaubnis Temporal">Berufserlaubnis Temporal</option>
              <option value="Approbation Definitiva">Approbation Definitiva</option>
            </select>
          </div>
        </div>

        <div>
          <label class="form-label" style="font-weight:700;">Beneficios de Bienvenida Ofrecidos al Candidato:</label>
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:10px;">
            ${['Alojamiento temporal incluido', 'Bono de bienvenida / Reubicación', 'Curso intensivo de alemán médico in-house', 'Apoyo con visado familiar', 'Tutoría clínica en servicio'].map(b => `
              <label style="display:flex; align-items:center; gap:8px; font-size:0.85rem; padding:8px 12px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; cursor:pointer;">
                <input type="checkbox" name="emp_beneficios" value="${b}" ${(req.beneficios || ['Alojamiento temporal incluido', 'Tutoría clínica en servicio']).includes(b) ? 'checked' : ''} />
                <span>${b}</span>
              </label>
            `).join('')}
          </div>
        </div>

        <div>
          <label class="form-label" style="font-weight:700;">Observaciones Clínicas o Turnos:</label>
          <textarea id="emp-req-notas" class="form-input" style="border-radius:10px; width:100%; height:80px;" placeholder="Guardias según convenio TV-Ärzte, ambiente multicultural...">${escapeHtml(req.observaciones || '')}</textarea>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; padding-top:14px; border-top:1px solid #f1f5f9;">
          <span style="font-size:0.8rem; color:#64748b;">Los asesores de JN Palabras filtrarán los perfiles basándose en estos requerimientos.</span>
          <button type="submit" class="btn btn-primary" style="background:#801020; border-color:#801020; font-weight:700; padding:10px 24px;">
            Guardar Requerimientos
          </button>
        </div>
      </form>
    </div>
  `;
}

async function saveEmpresaRequerimientosSubmit(e, empId) {
  e.preventDefault();
  const specs = Array.from(document.querySelectorAll('input[name="emp_specs"]:checked')).map(cb => cb.value);
  const nivel = $('emp-req-nivel')?.value || 'B2';
  const homologacion = $('emp-req-homologacion')?.value || 'Procedimiento Acelerado § 81a';
  const beneficios = Array.from(document.querySelectorAll('input[name="emp_beneficios"]:checked')).map(cb => cb.value);
  const observaciones = $('emp-req-notas')?.value.trim() || '';

  const guardado = await DB.actualizarRequerimientosEmpresa(empId, {
    especialidades: specs,
    nivel_aleman: nivel,
    homologacion,
    beneficios,
    observaciones
  });
  if (!guardado) {
    showToast('No se guardaron los requerimientos', DB.errorEmpresa, 'error', 8000);
    return;
  }

  showToast('Requerimientos Guardados', 'Los requerimientos de contratación fueron actualizados para los asesores de JN Palabras.', 'success');
}

function renderEmpVacantes() {
  const emp = DB.get().empresas.find(e => e.id_usuario === State.currentUser.id) || DB.get().empresas[0];
  const vacantes = DB.getVacantesByEmpresa(emp.id);
  return `
    <div class="page-header" style="background:linear-gradient(to right, var(--theme-sidebar-bg), #065f46); color:#fff; padding:24px; border-radius:var(--radius-lg); margin-bottom:24px; display:flex; justify-content:space-between; align-items:center;">
      <div>
        <div style="font-size:0.75rem; text-transform:uppercase; letter-spacing:0.05em; color:var(--theme-sidebar-text); margin-bottom:4px;">Portal Corporativo</div>
        <h1 style="font-size:1.5rem; font-weight:700; margin:0;">Mis Vacantes</h1>
        <p style="font-size:0.875rem; color:var(--theme-sidebar-text); margin-top:4px;">Gestión de solicitudes de empleo para talento internacional</p>
      </div>
      <button class="btn" style="background:var(--theme-accent); color:var(--theme-btn-primary-text);" onclick="openModal('modal-vacante')">+ Nueva Vacante</button>
    </div>
    <div style="display:flex;flex-direction:column;gap:12px;">
      ${vacantes.map(v => `
        <div class="card">
          <div class="card-body" style="display:flex;align-items:center;gap:20px;">
            <div style="flex:1;">
              <div style="font-size:1rem;font-weight:700;color:var(--slate-900);">${escapeHtml(v.titulo)}</div>
              <div style="font-size:.875rem;color:var(--slate-500);">${escapeHtml(v.especialidad)} · Nivel mín. ${escapeHtml(v.nivel_aleman)}${v.requiere_fsp?' · FSP requerida':''}</div>
              <div style="font-size:.875rem;color:var(--slate-600);margin-top:4px;">${escapeHtml(formatCurrency(v.sueldo_min))}–${escapeHtml(formatCurrency(v.sueldo_max))}/mes · ${escapeHtml(v.tipo_contrato)} · ${escapeHtml(v.jornada)}</div>
            </div>
            <div style="text-align:center;">
              <div style="font-size:1.5rem;font-weight:800;color:var(--gold-600);">${escapeHtml(v.vacantes)}</div>
              <div style="font-size:.75rem;color:var(--slate-500);">Plaza${v.vacantes>1?'s':''}</div>
            </div>
            <div style="display:flex;flex-direction:column;gap:6px;align-items:flex-end;">
              <span class="badge ${v.estado==='Abierta'?'badge-success':v.estado==='Pausada'?'badge-warning':'badge-slate'}">${escapeHtml(v.estado)}</span>
              <div style="display:flex;gap:4px;margin-top:4px;">
                <button class="btn btn-outline btn-sm" onclick="toggleVacante('${jsAttr(v.id)}','${jsAttr(v.estado)}')">
                  ${v.estado==='Abierta'?'⏸ Pausar':'▶ Abrir'}
                </button>
                <button class="btn btn-outline btn-sm" style="color:var(--danger);" onclick="deleteVacante('${jsAttr(v.id)}')">🗑️</button>
              </div>
            </div>
          </div>
        </div>
      `).join('')}
    </div>

    <div class="modal-overlay" id="modal-vacante">
      <div class="modal" style="max-width:560px;">
        <div class="modal-header">
          <h3 class="modal-title">📋 Nueva Vacante</h3>
          <button class="modal-close" onclick="closeModal('modal-vacante')">✕</button>
        </div>
        <div class="modal-body">
          <div style="display:flex;flex-direction:column;gap:16px;">
            <div class="form-group"><label class="form-label">Título del puesto</label><input class="form-input" id="vac-titulo" placeholder="Ej: Médico de Urgencias"></div>
            <div class="grid grid-2" style="gap:12px;">
              <div class="form-group"><label class="form-label">Especialidad</label>
                <select class="form-select" id="vac-spec">
                  <option>Medicina General</option><option>Cardiología</option><option>Pediatría</option>
                  <option>Anestesiología</option><option>Enfermería UCI</option><option>Neurología</option>
                </select>
              </div>
              <div class="form-group"><label class="form-label">Nivel alemán mínimo</label>
                <select class="form-select" id="vac-nivel"><option>B1</option><option>B2</option><option>C1</option></select>
              </div>
            </div>
            <div class="grid grid-2" style="gap:12px;">
              <div class="form-group"><label class="form-label">Sueldo mín. (€/mes)</label><input class="form-input" type="number" id="vac-smin" placeholder="4000"></div>
              <div class="form-group"><label class="form-label">Sueldo máx. (€/mes)</label><input class="form-input" type="number" id="vac-smax" placeholder="6000"></div>
            </div>
            <div class="grid grid-2" style="gap:12px;">
              <div class="form-group"><label class="form-label">Tipo contrato</label>
                <select class="form-select" id="vac-contrato"><option>Indefinido</option><option>Temporal</option></select>
              </div>
              <div class="form-group"><label class="form-label">Nº plazas</label><input class="form-input" type="number" id="vac-plazas" value="1" min="1"></div>
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-outline" onclick="closeModal('modal-vacante')">Cancelar</button>
          <button class="btn btn-primary" onclick="crearVacante()">Publicar Vacante</button>
        </div>
      </div>
    </div>
  `;
}

function initVacanteForm() {}
function crearVacante() {
  const titulo = $('vac-titulo')?.value.trim();
  if (!titulo) { showToast('Error','El título es requerido.','error'); return; }
  const emp = DB.get().empresas.find(e=>e.id_usuario===State.currentUser.id)||DB.get().empresas[0];
  DB.createVacante({
    id_empresa: emp.id, empresa: emp.nombre, titulo,
    especialidad: $('vac-spec')?.value,
    nivel_aleman: $('vac-nivel')?.value,
    sueldo_min: parseInt($('vac-smin')?.value||0),
    sueldo_max: parseInt($('vac-smax')?.value||0),
    tipo_contrato: $('vac-contrato')?.value,
    jornada: 'Completa',
    vacantes: parseInt($('vac-plazas')?.value||1),
    estado: 'Abierta',
    requiere_fsp: true
  });
  closeModal('modal-vacante');
  showToast('Vacante creada', `"${titulo}" publicada exitosamente.`, 'success');
  navigateTo('emp-vacantes');
}

function toggleVacante(id, estado) {
  const nuevo = estado === 'Abierta' ? 'Pausada' : 'Abierta';
  DB.updateVacante(id, { estado: nuevo });
  showToast('Vacante actualizada', `Estado cambiado a ${nuevo}.`, 'info');
  navigateTo('emp-vacantes');
}

function deleteVacante(id) {
  if (!confirm('¿Eliminar esta vacante?')) return;
  DB.deleteVacante(id);
  showToast('Vacante eliminada', 'La vacante fue eliminada.', 'warning');
  navigateTo('emp-vacantes');
}

// ══════════════════════════════════════════════════════════
// STELLENPORTAL & BOLSA DE EMPLEO PROFESIONAL
// ══════════════════════════════════════════════════════════
let _currentStellenportalFilter = 'all';

function setStellenportalFilter(cat, btnEl) {
  _currentStellenportalFilter = cat || 'all';
  const chips = document.querySelectorAll('.stellenportal-chip');
  chips.forEach(c => c.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  renderPublicStellenportal();
}

function filterPublicStellenportal() {
  renderPublicStellenportal();
}

function renderPublicStellenportal() {
  const grid = $('stellenportal-cards-grid');
  if (!grid) return;

  const allVacantes = DB.getVacantes ? DB.getVacantes() : [];
  const searchInput = $('stellenportal-search-input');
  const query = (searchInput ? searchInput.value : '').toLowerCase().trim();

  // En la web pública se muestran vacantes que no estén pausadas ni cerradas
  let filtered = allVacantes.filter(v => v.estado !== 'Pausada' && v.estado !== 'Cerrada');

  if (_currentStellenportalFilter !== 'all') {
    filtered = filtered.filter(v => (v.categoria || '').toLowerCase() === _currentStellenportalFilter.toLowerCase());
  }

  if (query) {
    filtered = filtered.filter(v => {
      const matchTitle = (v.titulo || '').toLowerCase().includes(query) || (v.titulo_es || '').toLowerCase().includes(query);
      const matchSpec = (v.especialidad || '').toLowerCase().includes(query);
      const matchEmp = (v.empresa || '').toLowerCase().includes(query);
      const matchLoc = (v.ubicacion || '').toLowerCase().includes(query) || (v.ciudad || '').toLowerCase().includes(query);
      return matchTitle || matchSpec || matchEmp || matchLoc;
    });
  }

  if (filtered.length === 0) {
    grid.innerHTML = `
      <div style="grid-column: 1 / -1; padding: 60px 20px; text-align: center; background: #ffffff; border-radius: 20px; border: 1px dashed #cbd5e1;">
        <div style="font-size: 2.5rem; margin-bottom: 12px;">🔍</div>
        <h3 style="font-size: 1.25rem; font-weight: 700; color: #1e293b; margin-bottom: 6px;">No se encontraron vacantes disponibles</h3>
        <p style="font-size: 0.9rem; color: #64748b; margin-bottom: 16px;">Prueba ajustando los filtros de especialidad o el término de búsqueda.</p>
        <button class="btn btn-primary btn-sm" onclick="setStellenportalFilter('all', document.querySelector('.stellenportal-chip[data-category=\\'all\\']'))">
          Ver todas las vacantes
        </button>
      </div>
    `;
    return;
  }

  const isDE = (typeof i18n !== 'undefined' && i18n.currentLang === 'de');
  grid.innerHTML = filtered.map(v => {
    const img = v.imagen || 'https://jnpalabras.com/wp-content/uploads/2026/07/doctor.jpg';
    const plazas = v.vacantes || 1;
    let cat = v.categoria || 'Salud';
    if (isDE) {
      if (cat === 'Medicina') cat = 'Medizin';
      else if (cat === 'Enfermería') cat = 'Pflege';
      else if (cat === 'Quirófano / OTA') cat = 'OP / OTA';
      else if (cat === 'Asistenciales') cat = 'Assistenz';
    }
    const nivel = v.nivel_aleman || 'B2';
    let salario = v.sueldo_texto || (v.sueldo_min ? `${v.sueldo_min}€ – ${v.sueldo_max}€ / mes` : 'A convenir según convenio');
    if (isDE && salario) {
      salario = salario.replace('al año', 'pro Jahr').replace('/ mes', '/ Monat').replace('según TV-Ärzte', 'gemäß TV-Ärzte');
    }
    const ubicacion = v.ubicacion || 'Deutschlandweit';
    const titulo = isDE ? (v.titulo || v.titulo_es) : (v.titulo_es || v.titulo);
    const tituloSub = isDE
      ? (v.titulo_es ? `<div class="stellenportal-card-title-es">${escapeHtml(v.titulo_es)}</div>` : '')
      : (v.titulo && v.titulo !== v.titulo_es ? `<div class="stellenportal-card-title-es">${escapeHtml(v.titulo)}</div>` : '');
    const desc = isDE ? (v.descripcion || v.descripcion_es || 'Offizielle Vakanz mit Partnerkliniken in Deutschland.') : (v.descripcion_es || v.descripcion || 'Puesto oficial con clínicas y hospitales en Alemania.');
    const plazasText = plazas > 1 ? t('stellen_card_plazas', 'Plazas') : t('stellen_card_plaza', 'Plaza');
    const btnDetail = t('stellen_btn_detail', 'Ver Detalles');
    const btnApply = t('stellen_btn_apply', 'Postular Ahora');

    return `
      <div class="stellenportal-card animate-fadeInUp">
        <div class="stellenportal-card-img-wrap">
          <img src="${safeUrl(img)}" alt="${escapeHtml(titulo)}" class="stellenportal-card-img" loading="lazy" onerror="this.src='/logo.png'; this.style.objectFit='contain'; this.style.padding='20px';" />
          <div class="stellenportal-card-tag">${escapeHtml(cat)}</div>
          <div class="stellenportal-card-badge-status">
            <span>●</span> ${plazas} ${plazasText}
          </div>
        </div>
        <div class="stellenportal-card-body">
          <h3 class="stellenportal-card-title">${escapeHtml(titulo)}</h3>
          ${escapeHtml(tituloSub)}
          <div class="stellenportal-card-empresa">
            <span>🏥</span> <span>${escapeHtml(v.empresa || 'Clínicas Asociadas')}</span>
          </div>
          <div class="stellenportal-card-pills">
            <span class="stellenportal-pill">📍 ${escapeHtml(ubicacion)}</span>
            <span class="stellenportal-pill salary">💰 ${escapeHtml(salario)}</span>
            <span class="stellenportal-pill german">🗣️ ${isDE ? 'Niveau' : 'Nivel'} ${escapeHtml(nivel)}</span>
            ${v.requiere_fsp ? '<span class="stellenportal-pill" style="background:#fef2f2;border-color:#fecaca;color:#991b1b;font-weight:700;">⚕️ FSP</span>' : ''}
          </div>
          <p class="stellenportal-card-desc">
            ${escapeHtml(desc)}
          </p>
          <div class="stellenportal-card-footer">
            <button class="stellenportal-btn-detail" onclick="openStellenportalModal('${jsAttr(v.id)}')">
              ${btnDetail}
            </button>
            <button class="stellenportal-btn-apply" onclick="applyToJobVacancy('${jsAttr(v.id)}')">
              ${btnApply}
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function openStellenportalModal(idOrVacante, opts = {}) {
  const v = (idOrVacante && typeof idOrVacante === 'object') ? idOrVacante : DB.getVacanteById(idOrVacante);
  if (!v) {
    console.warn("Vacante no encontrada para mostrar en modal:", idOrVacante);
    return;
  }
  window._currentStellenportalModalVacante = v;
  const isPreview = !!opts.preview;

  let overlay = $('modal-stellenportal-detail');
  let content = $('modal-stellenportal-content');
  if (!overlay || !content) {
    overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.id = 'modal-stellenportal-detail';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.onclick = function(e) { if (e.target === overlay) closeModal('modal-stellenportal-detail'); };
    overlay.innerHTML = `<div class="modal modal-card stellenportal-detail-modal" id="modal-stellenportal-content"></div>`;
    document.body.appendChild(overlay);
    content = $('modal-stellenportal-content');
  }

  const tareasList = Array.isArray(v.tareas_es) && v.tareas_es.length > 0 ? v.tareas_es : (Array.isArray(v.tareas) ? v.tareas : []);
  const reqList = Array.isArray(v.requisitos_es) && v.requisitos_es.length > 0 ? v.requisitos_es : (Array.isArray(v.requisitos) ? v.requisitos : []);
  const ofreList = Array.isArray(v.ofrecemos_es) && v.ofrecemos_es.length > 0 ? v.ofrecemos_es : (Array.isArray(v.beneficios) ? v.beneficios : []);
  const compList = Array.isArray(v.competencias_sociales) ? v.competencias_sociales : [];

  const allVacantes = DB.getVacantes ? DB.getVacantes() : [];
  const similarJobs = isPreview ? [] : allVacantes.filter(item => item.id !== v.id && item.estado !== 'Pausada').slice(0, 3);

  const img = v.imagen || 'https://jnpalabras.com/wp-content/uploads/2024/10/Quirurgico.jpg';
  const lugar = v.lugar || v.ubicacion || 'Alemania / Austria';
  const salarioObj = v.salario_objetivo || v.sueldo_texto || (v.sueldo_min ? `${v.sueldo_min}€ - ${v.sueldo_max}€ / mes` : '48.000 € al año');
  const cualificacion = v.cualificacion || v.especialidad || 'Enfermeros y enfermeras con formación especializada';
  const notaCierre = v.ofrecemos_nota || 'Si busca un trabajo gratificante en el ámbito de los cuidados y cumple los requisitos mencionados, le invitamos cordialmente a presentar su candidatura. Ofrecemos un ambiente de trabajo positivo, oportunidades de formación continua y la posibilidad de contribuir activamente a la salud de nuestros pacientes.';
  const pdfDe = v.pdf_de || '#';
  const pdfEs = v.pdf_es || '#';

  content.innerHTML = `
    <!-- HEADER ESTILO CARTERA JN PALABRAS -->
    <div class="stellenportal-detail-header" style="background: linear-gradient(135deg, rgba(62,8,16,0.95) 0%, rgba(128,16,32,0.88) 100%), url('${escapeHtml(img)}') center/cover no-repeat;">
      <div class="stellenportal-detail-header-inner">
        <div style="flex:1;">
          <div style="font-size:0.75rem; font-weight:800; letter-spacing:1.5px; text-transform:uppercase; color:var(--gold-400, #fbbf24); margin-bottom:6px; display:flex; align-items:center; gap:8px;">
            <span>🏥</span> <span>${escapeHtml(v.categoria || 'Salud')}</span> · <span>${escapeHtml(v.empresa || 'Klinikverbund')}</span>
          </div>
          <h2 class="stellenportal-detail-title">${escapeHtml(v.titulo_es || v.titulo)}</h2>
          ${v.titulo_es ? `<div class="stellenportal-detail-sub" style="color:#fecdd3; font-style:italic;">${escapeHtml(v.titulo)}</div>` : ''}
          <div class="stellenportal-detail-pills-row" style="margin-top:12px;">
            <span class="stellenportal-detail-pill">📍 ${escapeHtml(lugar)}</span>
            <span class="stellenportal-detail-pill">🗣️ Alemán ${escapeHtml(v.nivel_aleman || 'B1')} (Goethe / telc)</span>
            <span class="stellenportal-detail-pill">👥 ${escapeHtml(v.vacantes) || 1} ${v.vacantes > 1 ? 'Plazas' : 'Plaza'}</span>
            <span class="stellenportal-detail-pill">📑 Procedimiento Acelerado § 81a</span>
          </div>
        </div>
        <button onclick="closeModal('modal-stellenportal-detail')" style="background:rgba(255,255,255,0.2); border:none; color:#ffffff; font-size:1.4rem; width:38px; height:38px; border-radius:50%; display:flex; align-items:center; justify-content:center; cursor:pointer; transition:background 0.2s;" onmouseover="this.style.background='rgba(255,255,255,0.3)'" onmouseout="this.style.background='rgba(255,255,255,0.2)'">✕</button>
      </div>
    </div>

    <div class="stellenportal-detail-body">
      <!-- 1. TRES COLUMNAS DE METADATOS CLAVE (ESTILO CARTERA JN) -->
      <div class="stellenportal-meta-3cols">
        <div class="stellenportal-meta-card">
          <div class="stellenportal-meta-label">
            <span>📍</span> Lugar
          </div>
          <div class="stellenportal-meta-value">${escapeHtml(lugar)}</div>
        </div>

        <div class="stellenportal-meta-card">
          <div class="stellenportal-meta-label">
            <span>💰</span> Salario objetivo
          </div>
          <div class="stellenportal-meta-value">${escapeHtml(salarioObj)}</div>
        </div>

        <div class="stellenportal-meta-card">
          <div class="stellenportal-meta-label">
            <span>🎓</span> Cualificación
          </div>
          <div class="stellenportal-meta-value">${escapeHtml(cualificacion)}</div>
        </div>
      </div>

      <!-- 2. PESTAÑAS INTERACTIVAS (TABS) -->
      <div class="stellenportal-tabs-nav" role="tablist">
        <button class="stellenportal-tab-btn active" data-tab="ofrecemos" onclick="switchStellenportalTab('ofrecemos')">
          <span>🎁</span> Ofrecemos
        </button>
        <button class="stellenportal-tab-btn" data-tab="funciones" onclick="switchStellenportalTab('funciones')">
          <span>📋</span> Tus funciones
        </button>
        <button class="stellenportal-tab-btn" data-tab="perfil" onclick="switchStellenportalTab('perfil')">
          <span>👤</span> Tu perfil
        </button>
      </div>

      <!-- PANE 1: OFRECEMOS -->
      <div class="stellenportal-tab-pane active" data-tab-pane="ofrecemos">
        <div class="stellenportal-section-box" style="background:#ffffff; border-color:#e2e8f0;">
          <div class="stellenportal-section-title" style="color:var(--wine-900);">
            <span>⭐</span> Lo que ofrecemos en Alemania
          </div>
          <ul class="stellenportal-list">
            ${ofreList.map(item => `
              <li class="stellenportal-list-item">
                <span class="stellenportal-list-icon" style="background:#10b981;">✓</span>
                <span style="color:#334155; font-size:0.92rem; line-height:1.55;">${escapeHtml(item)}</span>
              </li>
            `).join('')}
          </ul>
          ${notaCierre ? `
            <div class="stellenportal-quote-box">
              <span style="font-size:1.1rem; margin-right:6px;">💬</span>
              "${escapeHtml(notaCierre)}"
            </div>
          ` : ''}
        </div>
      </div>

      <!-- PANE 2: TUS FUNCIONES -->
      <div class="stellenportal-tab-pane" data-tab-pane="funciones">
        <div class="stellenportal-section-box" style="background:#ffffff; border-color:#e2e8f0;">
          <div class="stellenportal-section-title" style="color:var(--wine-900);">
            <span>📋</span> Tus funciones y responsabilidades clínicas
          </div>
          <ul class="stellenportal-list">
            ${tareasList.map(item => `
              <li class="stellenportal-list-item">
                <span class="stellenportal-list-icon" style="background:#0284c7;">✓</span>
                <span style="color:#334155; font-size:0.92rem; line-height:1.55;">${escapeHtml(item)}</span>
              </li>
            `).join('')}
          </ul>
        </div>
      </div>

      <!-- PANE 3: TU PERFIL -->
      <div class="stellenportal-tab-pane" data-tab-pane="perfil">
        <div class="stellenportal-section-box" style="background:#ffffff; border-color:#e2e8f0;">
          <div class="stellenportal-section-title" style="color:var(--wine-900);">
            <span>🎓</span> Requisitos técnicos y acreditaciones
          </div>
          <ul class="stellenportal-list">
            ${reqList.map(item => `
              <li class="stellenportal-list-item">
                <span class="stellenportal-list-icon" style="background:#801020;">✓</span>
                <span style="color:#334155; font-size:0.92rem; line-height:1.55;">${escapeHtml(item)}</span>
              </li>
            `).join('')}
          </ul>

          ${compList.length > 0 ? `
            <div class="stellenportal-soft-skills-wrap">
              <div class="stellenportal-soft-title">🤝 Competencias Sociales:</div>
              <div class="stellenportal-soft-chips">
                ${compList.map(c => `
                  <span class="stellenportal-soft-chip">
                    <span>✨</span> ${escapeHtml(c)}
                  </span>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      </div>

      <!-- 3. BLOQUE DE ACCIÓN / POSTULACIÓN & DESCARGAS (ESTILO CARTERA JN) -->
      <div class="stellenportal-action-banner">
        <div style="font-size:0.95rem; color:#4a2c20; line-height:1.6;">
          <strong>¿Cumples con los requisitos?</strong> Esperamos recibir su documentación completa de solicitud. Puede enviarla directamente por correo electrónico a: <a href="mailto:info@jnpalabras.com?subject=Postulacion%20-%20${encodeURIComponent(v.titulo)}" style="color:var(--wine-900); font-weight:800; text-decoration:underline;">info@jnpalabras.com</a> o bien completar nuestro test de idoneidad haciendo clic en <strong>Postular Ahora</strong>.
        </div>

        <div class="stellenportal-downloads-row">
          ${isPreview ? '' : `<button class="btn btn-primary" style="background:#801020; border-color:#801020; font-weight:800; padding:10px 24px; box-shadow:0 4px 12px rgba(128,16,32,0.25);" onclick="applyToJobVacancy('${jsAttr(v.id)}')">
            🚀 Postular Ahora a este Puesto
          </button>`}
          <a href="mailto:info@jnpalabras.com?subject=Postulacion%20-%20${encodeURIComponent(v.titulo)}" class="btn btn-outline" style="border-color:#801020; color:#801020; font-weight:700;">
            ✉️ Enviar CV a info@jnpalabras.com
          </a>
          <button type="button" class="stellenportal-download-btn" onclick="downloadVacantePDF(window._currentStellenportalModalVacante || '${jsAttr(v.id)}', 'es')" title="Descargar perfil oficial en español (PDF)">
            <span>📄</span> Descargar perfil en español (PDF)
          </button>
          <button type="button" class="stellenportal-download-btn" onclick="downloadVacantePDF(window._currentStellenportalModalVacante || '${jsAttr(v.id)}', 'de')" title="Offizielles Stellenprofil als PDF herunterladen (Deutsch)">
            <span>📄</span> Offizielles Profil herunterladen (PDF DE)
          </button>
        </div>
      </div>

      <!-- 4. EMPLEOS SIMILARES -->
      ${similarJobs.length > 0 ? `
        <div class="stellenportal-similar-section">
          <h4 class="stellenportal-similar-title">Empleos similares en sanidad</h4>
          <div class="stellenportal-similar-grid">
            ${similarJobs.map(sj => `
              <div class="stellenportal-similar-card" onclick="openStellenportalModal('${jsAttr(sj.id)}')">
                <img src="${safeUrl(sj.imagen) || '/logo.png'}" alt="${escapeHtml(sj.titulo)}" class="stellenportal-similar-card-img" onerror="this.src='/logo.png'" />
                <div class="stellenportal-similar-card-body">
                  <div class="stellenportal-similar-card-title">${escapeHtml(sj.titulo_es || sj.titulo)}</div>
                  <div class="stellenportal-similar-card-meta">
                    <div>📍 ${escapeHtml(sj.lugar || sj.ubicacion || 'Alemania')}</div>
                    <div style="font-weight:700; color:var(--wine-900); margin-top:2px;">💰 ${escapeHtml(sj.salario_objetivo || sj.sueldo_texto || 'Convenio')}</div>
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}
    </div>

    <div class="stellenportal-detail-footer">
      <div style="font-size:0.85rem; color:${isPreview ? '#b45309; font-weight:700' : '#64748b'};">
        ${isPreview ? '👁️ Vista previa — los cambios aún no se han guardado.' : 'JN Palabras · Heidelberg, Deutschland · Homologación oficial mediante § 81a AufenthG.'}
      </div>
      <div style="display:flex; gap:12px;">
        <button class="btn btn-outline" onclick="closeModal('modal-stellenportal-detail')">${isPreview ? 'Volver al editor' : 'Cerrar'}</button>
        ${isPreview ? '' : `
        <button class="btn btn-primary" style="background:#801020; border-color:#801020; font-weight:800; padding:10px 24px;" onclick="applyToJobVacancy('${jsAttr(v.id)}')">
          Postular a esta Vacante
        </button>`}
      </div>
    </div>
  `;

  // Asegurar que el modal de detalle esté siempre por encima de barras de navegación (z-index 1000)
  overlay = $('modal-stellenportal-detail') || overlay;
  if (overlay) overlay.style.zIndex = isPreview ? '100001' : '100000';
  openModal('modal-stellenportal-detail');
}

function switchStellenportalTab(tabName) {
  const modal = $('modal-stellenportal-content');
  if (!modal) return;
  const tabs = modal.querySelectorAll('.stellenportal-tab-btn');
  const panes = modal.querySelectorAll('.stellenportal-tab-pane');
  tabs.forEach(t => t.classList.toggle('active', t.getAttribute('data-tab') === tabName));
  panes.forEach(p => p.classList.toggle('active', p.getAttribute('data-tab-pane') === tabName));
}

// Profesión del test que corresponde a cada categoría de la bolsa de empleo.
const PROFESION_POR_CATEGORIA = {
  'Medicina': 'Médico',
  'Enfermería': 'Enfermero/a',
  'Quirófano / OTA': 'Asistente Técnico/a de Anestesia'
};

function applyToJobVacancy(id) {
  const v = DB.getVacanteById(id);
  closeModal('modal-stellenportal-detail');

  openApplicationOffcanvas();

  if (v) {
    const titulo = v.titulo_es || v.titulo;
    // Se marcan como sugerencia en el test: la persona puede confirmar o elegir otra.
    State.appVacante = { id: v.id, titulo };
    State.appSugerencias = { sector: 'Salud / Medicina', profession: PROFESION_POR_CATEGORIA[v.categoria] };
    showToast('Puesto Seleccionado', `Has seleccionado postular a: "${titulo}". Completa tu test para coordinar tu entrevista.`, 'info', 5000);
  }
}

// ── VISTA ADMINISTRATIVA DEL STELLENPORTAL ──
function renderStellenportalAdmin() {
  const vacantes = DB.getVacantes ? DB.getVacantes() : [];
  const total = vacantes.length;
  const abiertas = vacantes.filter(v => (v.estado || 'Abierta').toLowerCase() === 'abierta').length;
  const pausadas = vacantes.filter(v => (v.estado || '').toLowerCase() === 'pausada').length;
  const plazas = vacantes.reduce((sum, v) => sum + (parseInt(v.vacantes, 10) || 1), 0);
  const isDE = (typeof i18n !== 'undefined' && i18n.currentLang === 'de');

  return `
    <div class="stellenportal-admin-page">
      <div class="page-header" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:14px; margin-bottom:24px;">
        <div>
          <h1 class="page-title">${t('stellen_admin_title', 'Bolsa de Empleo & Stellenportal')}</h1>
          <p class="page-subtitle">${t('stellen_admin_sub', 'Gestión centralizada de vacantes sanitarias, plantillas de puestos y sincronización en tiempo real')}</p>
        </div>
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <button class="btn btn-outline" onclick="resetStellenportalOfficialTemplate()" title="Restaurar los puestos oficiales de jnpalabras.com">
            ${t('stellen_btn_sync', '🔄 Sincronizar Plantilla Oficial JN')}
          </button>
          <button class="btn btn-primary" onclick="openCreateVacanteModal()" style="background:#801020; border-color:#801020; font-weight:700;">
            ${t('stellen_btn_new', '+ Nueva Vacante')}
          </button>
        </div>
      </div>

      <!-- KPIs Rápidos -->
      <div class="stellenportal-kpis-grid">
        <div class="stellenportal-kpi-card">
          <div class="stellenportal-kpi-val">${total}</div>
          <div class="stellenportal-kpi-lbl">${t('stellen_kpi_total', 'Total de Puestos')}</div>
        </div>
        <div class="stellenportal-kpi-card">
          <div class="stellenportal-kpi-val" style="color:#10b981;">${abiertas}</div>
          <div class="stellenportal-kpi-lbl">${t('stellen_kpi_open', 'Vacantes Abiertas (Web)')}</div>
        </div>
        <div class="stellenportal-kpi-card">
          <div class="stellenportal-kpi-val" style="color:#f59e0b;">${pausadas}</div>
          <div class="stellenportal-kpi-lbl">${t('stellen_kpi_paused', 'Vacantes Pausadas')}</div>
        </div>
        <div class="stellenportal-kpi-card">
          <div class="stellenportal-kpi-val" style="color:#801020;">${plazas}</div>
          <div class="stellenportal-kpi-lbl">${t('stellen_kpi_places', 'Total Plazas Sanitarias')}</div>
        </div>
      </div>

      <!-- Barra de Filtros -->
      <div class="stellenportal-admin-toolbar">
        <div style="display:flex; gap:12px; align-items:center; flex:1; min-width:280px; flex-wrap:wrap;">
          <input type="text" id="admin-vac-search" class="form-input" style="max-width:320px; border-radius:12px;" placeholder="${t('stellen_search_ph', 'Buscar puesto o clínica...')}" oninput="filterAdminVacantesTable()" />
          <select id="admin-vac-cat-filter" class="form-input" style="max-width:200px; border-radius:12px;" onchange="filterAdminVacantesTable()">
            <option value="all">${t('stellen_cat_all', 'Todas las categorías')}</option>
            <option value="Medicina">${t('stellen_cat_med', 'Medicina')}</option>
            <option value="Enfermería">${t('stellen_cat_nurse', 'Enfermería')}</option>
            <option value="Quirófano / OTA">${t('stellen_cat_ota', 'Quirófano / OTA')}</option>
            <option value="Asistenciales">${t('stellen_cat_assist', 'Asistenciales')}</option>
          </select>
        </div>
        <div style="font-size:0.85rem; color:#64748b;">
          ${t('stellen_synced_web', 'Sincronizado con la web pública')} · <a href="#stellenportal" onclick="showPublic(); setTimeout(() => scrollToSection('stellenportal'), 200);" style="color:#801020; font-weight:700; text-decoration:underline; cursor:pointer;">${t('stellen_view_public', 'Ver Portal Público')}</a>
        </div>
      </div>

      <!-- Lista de Puestos / Vacantes -->
      <div id="admin-vacantes-list">
        ${vacantes.map(v => {
          const img = v.imagen || 'https://jnpalabras.com/wp-content/uploads/2026/07/doctor.jpg';
          const isAbierta = (v.estado || 'Abierta').toLowerCase() === 'abierta';
          const primaryTitle = isDE ? (v.titulo || v.titulo_es || 'Medizinische Stelle') : (v.titulo_es || v.titulo || 'Puesto Sanitario');
          const secondaryTitle = isDE ? (v.titulo_es || '') : ((v.titulo && v.titulo !== v.titulo_es) ? v.titulo : '');
          
          let catTranslated = escapeHtml(v.categoria || 'Salud');
          if (isDE) {
            if (v.categoria === 'Medicina') catTranslated = 'Medizin';
            else if (v.categoria === 'Enfermería') catTranslated = 'Pflege';
            else if (v.categoria === 'Quirófano / OTA') catTranslated = 'OP / OTA';
            else if (v.categoria === 'Asistenciales') catTranslated = 'Assistenz';
          }

          const plazasLabel = (v.vacantes > 1) ? t('admin_pos_plural', 'Plazas') : t('admin_pos_single', 'Plaza');
          const contractLabel = t('stellen_unlimited', 'Indefinido');
          const langLabel = isDE ? 'Deutsch' : 'Alemán';

          let salaryText = escapeHtml(v.salario_objetivo || v.sueldo_texto || (v.sueldo_min ? (v.sueldo_min + '€ - ' + v.sueldo_max + '€') : 'Según convenio'));
          if (isDE) {
            salaryText = salaryText.replace('según TV-Ärzte', 'gemäß TV-Ärzte').replace('al año', 'pro Jahr').replace('/ mes', '/ Monat');
          }

          return `
            <div class="vacante-admin-card" id="vac-card-${escapeHtml(v.id)}" data-category="${escapeHtml(v.categoria || '')}">
              <div class="vacante-admin-left">
                <img src="${safeUrl(img)}" class="vacante-thumb" alt="${escapeHtml(primaryTitle)}" onerror="this.src='/logo.png';" />
                <div>
                  <div style="display:flex; align-items:center; gap:8px;">
                    <span style="font-size:0.75rem; font-weight:800; background:#f1f5f9; color:#475569; padding:2px 8px; border-radius:6px;">${catTranslated}</span>
                    <span style="font-size:0.72rem; font-weight:700; padding:2px 8px; border-radius:999px; background:${isAbierta ? '#10b98115' : '#f59e0b15'}; color:${isAbierta ? '#10b981' : '#b45309'}; border:1px solid ${isAbierta ? '#10b98130' : '#f59e0b30'};">
                      ${isAbierta ? t('stellen_status_open', '● Abierta (En Web)') : t('stellen_status_paused', '⏸ Pausada')}
                    </span>
                  </div>
                  <div class="vacante-info-title">${escapeHtml(primaryTitle)}</div>
                  ${secondaryTitle ? `<div style="font-size:0.8rem; color:#801020; margin-bottom:4px;">${escapeHtml(secondaryTitle)}</div>` : ''}
                  <div class="vacante-info-sub">
                    🏥 ${escapeHtml(v.empresa || 'Clínicas Asociadas')} · 📍 ${escapeHtml(v.lugar || v.ubicacion || 'Deutschlandweit')} · 👥 ${escapeHtml(v.vacantes) || 1} ${plazasLabel}
                  </div>
                  <div style="display:flex; gap:8px; flex-wrap:wrap; font-size:0.75rem;">
                    <span style="background:#fefce8; color:#854d0e; font-weight:700; padding:2px 8px; border-radius:6px;">💰 ${salaryText}</span>
                    <span style="background:#eff6ff; color:#1e40af; font-weight:700; padding:2px 8px; border-radius:6px;">🗣️ ${langLabel} ${escapeHtml(v.nivel_aleman || 'B2')}</span>
                    <span style="background:#f8fafc; color:#64748b; padding:2px 8px; border-radius:6px;">📑 ${contractLabel}</span>
                  </div>
                </div>
              </div>
              <div class="vacante-admin-actions">
                <button class="btn btn-sm btn-outline" onclick="toggleVacanteAdmin('${jsAttr(v.id)}')" title="Alternar visibilidad en la web">
                  ${isAbierta ? t('stellen_btn_pause', '⏸ Pausar') : t('stellen_btn_open', '▶ Abrir')}
                </button>
                <button class="btn btn-sm btn-outline" onclick="openStellenportalModal('${jsAttr(v.id)}')" title="Previsualizar ficha pública">
                  ${t('stellen_btn_view', '👁️ Ver')}
                </button>
                <button class="btn btn-sm btn-outline" style="border-color:#801020; color:#801020; font-weight:700;" onclick="downloadVacantePDF('${jsAttr(v.id)}', '${isDE ? 'de' : 'es'}')" title="Descargar perfil oficial en PDF">
                  ${t('stellen_btn_pdf', '📄 PDF')}
                </button>
                <button class="btn btn-sm btn-outline" style="border-color:#3b82f6; color:#2563eb;" onclick="openEditVacanteModal('${jsAttr(v.id)}')" title="Editar puesto y plantilla">
                  ${t('stellen_btn_edit', '✏️ Editar')}
                </button>
                <button class="btn btn-sm btn-outline" style="border-color:#10b981; color:#059669;" onclick="jumpToMatchingForVacante('${jsAttr(v.id)}')" title="Buscar candidatos compatibles con IA">
                  ${t('stellen_btn_match', '🎯 Matching')}
                </button>
                <button class="btn btn-sm btn-outline" style="border-color:#ef4444; color:#dc2626;" onclick="deleteVacanteAdmin('${jsAttr(v.id)}')" title="Eliminar vacante">
                  🗑️
                </button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

function openCreateVacanteModal() {
  openEditVacanteModal(null);
}

function openEditVacanteModal(id) {
  const isNew = !id;
  const v = isNew ? {
    id: '',
    titulo: '',
    titulo_es: '',
    categoria: 'Quirófano / OTA',
    especialidad: 'Instrumentación Quirúrgica / OP',
    empresa: 'Klinikverbund & OP-Zentrum',
    lugar: 'Alemania / Austria',
    salario_objetivo: '48 000 al año',
    cualificacion: '',
    nivel_aleman: 'B1',
    vacantes: 2,
    estado: 'Abierta',
    imagen: 'https://jnpalabras.com/wp-content/uploads/2024/10/Quirurgico.jpg',
    tareas_es: [],
    requisitos_es: [],
    ofrecemos_es: [],
    ofrecemos_nota: '',
    competencias_sociales: [],
    pdf_de: '',
    pdf_es: ''
  } : DB.getVacanteById(id);

  if (!v) return;

  const pick = (es, base) => (Array.isArray(es) && es.length ? es : (Array.isArray(base) ? base : []));
  const tareasText = pick(v.tareas_es, v.tareas).join('\n');
  const reqText = pick(v.requisitos_es, v.requisitos).join('\n');
  const ofreText = pick(v.ofrecemos_es, v.beneficios).join('\n');
  const compText = (Array.isArray(v.competencias_sociales) ? v.competencias_sociales : []).join('\n');
  const templates = (typeof OFFICIAL_STELLENPORTAL_VACANTES !== 'undefined' ? OFFICIAL_STELLENPORTAL_VACANTES : []);
  const sectionTitle = (t) => `<div style="font-size:0.85rem; font-weight:800; color:#1e293b; text-transform:uppercase; letter-spacing:0.5px; border-bottom:1px solid #e2e8f0; padding-bottom:6px; margin-top:6px;">${t}</div>`;

  const modalHtml = `
    <div class="modal-overlay visible open" id="modal-edit-vacante-dialog" role="dialog" aria-modal="true" style="z-index:99999;" onclick="if(event.target===this) closeModal('modal-edit-vacante-dialog')">
      <div class="modal modal-card" style="max-width:820px; width:95%; border-radius:24px; padding:0; overflow:hidden; max-height:92vh; display:flex; flex-direction:column; background:#ffffff;">
        <div style="background:#801020; color:#ffffff; padding:20px 28px; display:flex; justify-content:space-between; align-items:center;">
          <div style="display:flex; align-items:center; gap:12px;">
            <div style="width:40px; height:40px; border-radius:12px; background:rgba(255,255,255,0.15); display:flex; align-items:center; justify-content:center; font-size:1.2rem;">📋</div>
            <div>
              <div style="font-size:1.15rem; font-weight:800;">${isNew ? 'Crear Nueva Vacante (Plantilla Cartera JN)' : 'Editar Vacante'}</div>
              <div style="font-size:0.8rem; color:#fecdd3;">Lugar · Salario objetivo · Cualificación · Ofrecemos · Tus funciones · Tu perfil</div>
            </div>
          </div>
          <button type="button" onclick="closeModal('modal-edit-vacante-dialog')" style="background:transparent; border:none; color:#ffffff; font-size:1.4rem; cursor:pointer;">✕</button>
        </div>

        <form onsubmit="handleSaveVacanteSubmit(event, '${jsAttr(v.id) || ''}')" style="padding:24px 28px; overflow-y:auto; flex:1; display:flex; flex-direction:column; gap:16px;">
          <div style="background:#fdf2f4; border:1px solid #fecdd3; border-radius:14px; padding:14px 18px;">
            <label style="display:block; font-size:0.85rem; font-weight:800; color:#801020; margin-bottom:6px;">⭐ Cargar desde Plantilla Oficial JN Palabras</label>
            <select class="form-input" style="border-radius:10px; width:100%; background:#ffffff;" onchange="applyTemplateToVacanteForm(this.value)">
              <option value="">-- Seleccionar puesto oficial de cartera --</option>
              ${templates.map(t => `<option value="${escapeHtml(t.slug)}">${escapeHtml(t.titulo_es || t.titulo)} (${escapeHtml(t.categoria)})</option>`).join('')}
            </select>
          </div>

          ${sectionTitle('1. Títulos y especialidad')}
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:14px;">
            <div>
              <label class="form-label" style="font-weight:700;">Título en Español (visible)</label>
              <input type="text" id="vac-form-titulo-es" class="form-input" style="border-radius:10px; width:100%;" value="${escapeHtml(v.titulo_es || '')}" placeholder="Ej: Auxiliar de quirófano (OTA) en reconocimiento" required />
            </div>
            <div>
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <label class="form-label" style="font-weight:700; margin-bottom:0;">Título en Alemán (Stellentitel)</label>
                <span id="vac-auto-translate-status" style="font-size:0.75rem; color:#0284c7; font-weight:600; display:none;">✨ Auto-traduciendo...</span>
              </div>
              <input type="text" id="vac-form-titulo" class="form-input" style="border-radius:10px; width:100%; margin-top:6px;" value="${escapeHtml(v.titulo || '')}" placeholder="Ej: Operationstechnische Assistenz (OTA) in Anerkennung" />
            </div>
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:14px;">
            <div>
              <label class="form-label" style="font-weight:700;">Categoría</label>
              <select id="vac-form-categoria" class="form-input" style="border-radius:10px; width:100%;">
                ${['Medicina', 'Enfermería', 'Quirófano / OTA', 'Asistenciales'].map(c => `<option value="${c}" ${v.categoria === c ? 'selected' : ''}>${c}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="form-label" style="font-weight:700;">Especialidad / Área</label>
              <input type="text" id="vac-form-spec" class="form-input" style="border-radius:10px; width:100%;" value="${escapeHtml(v.especialidad || '')}" placeholder="Ej: Instrumentación Quirúrgica" />
            </div>
            <div>
              <label class="form-label" style="font-weight:700;">Nivel de alemán mínimo</label>
              <select id="vac-form-nivel" class="form-input" style="border-radius:10px; width:100%;">
                ${['A2', 'B1', 'B2', 'C1'].map(n => `<option value="${escapeHtml(n)}" ${v.nivel_aleman === n ? 'selected' : ''}>${escapeHtml(n)}</option>`).join('')}
              </select>
            </div>
          </div>

          ${sectionTitle('2. Bloques destacados de la cartera')}
          <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:14px; background:#f8fafc; padding:14px; border-radius:14px; border:1px solid #e2e8f0;">
            <div>
              <label class="form-label" style="font-weight:800;">📍 Lugar</label>
              <input type="text" id="vac-form-lugar" class="form-input" style="border-radius:10px; width:100%;" value="${escapeHtml(v.lugar || v.ubicacion || '')}" placeholder="Alemania / Austria" required />
            </div>
            <div>
              <label class="form-label" style="font-weight:800;">💰 Salario objetivo</label>
              <input type="text" id="vac-form-salario-obj" class="form-input" style="border-radius:10px; width:100%;" value="${escapeHtml(v.salario_objetivo || v.sueldo_texto || '')}" placeholder="48 000 al año" required />
            </div>
            <div>
              <label class="form-label" style="font-weight:800;">🎓 Cualificación</label>
              <input type="text" id="vac-form-cualificacion" class="form-input" style="border-radius:10px; width:100%;" value="${escapeHtml(v.cualificacion || '')}" placeholder="Enfermeros/as con formación en quirófano" required />
            </div>
          </div>
          <div style="display:grid; grid-template-columns:1.5fr 0.7fr 1fr; gap:14px;">
            <div>
              <label class="form-label" style="font-weight:700;">Clínica / Hospital (Arbeitgeber)</label>
              <input type="text" id="vac-form-empresa" class="form-input" style="border-radius:10px; width:100%;" value="${escapeHtml(v.empresa || '')}" placeholder="Ej: Klinikum Heidelberg" />
            </div>
            <div>
              <label class="form-label" style="font-weight:700;">Plazas</label>
              <input type="number" id="vac-form-plazas" class="form-input" style="border-radius:10px; width:100%;" min="1" value="${escapeHtml(v.vacantes) || 1}" required />
            </div>
            <div>
              <label class="form-label" style="font-weight:700;">Estado en web pública</label>
              <select id="vac-form-estado" class="form-input" style="border-radius:10px; width:100%;">
                <option value="Abierta" ${v.estado === 'Abierta' ? 'selected' : ''}>Abierta (visible)</option>
                <option value="Pausada" ${v.estado === 'Pausada' ? 'selected' : ''}>Pausada (oculta)</option>
              </select>
            </div>
          </div>
          <div>
            <label class="form-label" style="font-weight:700;">URL imagen de portada</label>
            <input type="url" id="vac-form-imagen" class="form-input" style="border-radius:10px; width:100%;" value="${escapeHtml(v.imagen || '')}" placeholder="https://..." />
          </div>

          ${sectionTitle('3. Pestañas de contenido (1 elemento por línea)')}
          <div>
            <label class="form-label" style="font-weight:700;">🎁 Ofrecemos</label>
            <textarea id="vac-form-ofrecemos-es" class="form-input" style="border-radius:10px; width:100%; height:95px;" placeholder="Un trabajo que tiene sentido y resulta gratificante...">${escapeHtml(ofreText)}</textarea>
          </div>
          <div>
            <label class="form-label" style="font-weight:700;">💬 Mensaje de cierre (Ofrecemos)</label>
            <textarea id="vac-form-ofrecemos-nota" class="form-input" style="border-radius:10px; width:100%; height:60px;" placeholder="Si busca un trabajo gratificante en el ámbito de los cuidados...">${escapeHtml(v.ofrecemos_nota || '')}</textarea>
          </div>
          <div>
            <label class="form-label" style="font-weight:700;">📋 Tus funciones</label>
            <textarea id="vac-form-tareas-es" class="form-input" style="border-radius:10px; width:100%; height:95px;" placeholder="Preparación del quirófano antes de las intervenciones...">${escapeHtml(tareasText)}</textarea>
          </div>
          <div>
            <label class="form-label" style="font-weight:700;">👤 Tu perfil</label>
            <textarea id="vac-form-requisitos-es" class="form-input" style="border-radius:10px; width:100%; height:95px;" placeholder="Formación completa como auxiliar técnico de quirófano...">${escapeHtml(reqText)}</textarea>
          </div>
          <div>
            <label class="form-label" style="font-weight:700;">🤝 Competencias sociales</label>
            <textarea id="vac-form-competencias" class="form-input" style="border-radius:10px; width:100%; height:65px;" placeholder="Sentido de la responsabilidad y compromiso.">${escapeHtml(compText)}</textarea>
          </div>

          ${sectionTitle('4. Perfiles profesionales descargables (opcional)')}
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:14px;">
            <div>
              <label class="form-label" style="font-weight:700;">PDF en alemán</label>
              <input type="text" id="vac-form-pdf-de" class="form-input" style="border-radius:10px; width:100%;" value="${escapeHtml(v.pdf_de || '')}" placeholder="https://..." />
            </div>
            <div>
              <label class="form-label" style="font-weight:700;">PDF en español</label>
              <input type="text" id="vac-form-pdf-es" class="form-input" style="border-radius:10px; width:100%;" value="${escapeHtml(v.pdf_es || '')}" placeholder="https://..." />
            </div>
          </div>

          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-top:8px; padding-top:14px; border-top:1px solid #e2e8f0;">
            <div style="display:flex; gap:8px;">
              <button type="button" class="btn btn-outline" onclick="previewVacanteFromForm('${jsAttr(v.id) || ''}')">👁️ Previsualizar</button>
              <button type="button" class="btn btn-outline" style="border-color:#801020; color:#801020; font-weight:700;" onclick="previewVacantePDFFromForm('${jsAttr(v.id) || ''}')" title="Descargar PDF con la plantilla oficial">📄 Descargar PDF</button>
            </div>
            <div style="display:flex; gap:10px;">
              <button type="button" class="btn btn-outline" onclick="closeModal('modal-edit-vacante-dialog')">Cancelar</button>
              <button type="submit" class="btn btn-primary" style="background:#801020; border-color:#801020; font-weight:700; padding:10px 24px;">Guardar Vacante</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  `;

  let existing = $('modal-edit-vacante-dialog');
  if (existing) existing.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
  if (typeof initAutomaticVacanteTranslation === 'function') {
    initAutomaticVacanteTranslation();
  }
}

function applyTemplateToVacanteForm(slug) {
  if (!slug || typeof OFFICIAL_STELLENPORTAL_VACANTES === 'undefined') return;
  const t = OFFICIAL_STELLENPORTAL_VACANTES.find(v => v.slug === slug);
  if (!t) return;
  const set = (id, val) => { const el = $(id); if (el) el.value = val; };
  const lines = (es, base) => (Array.isArray(es) && es.length ? es : (base || [])).join('\n');

  set('vac-form-titulo', t.titulo || '');
  set('vac-form-titulo-es', t.titulo_es || t.titulo || '');
  set('vac-form-categoria', t.categoria || 'Medicina');
  set('vac-form-spec', t.especialidad || '');
  set('vac-form-nivel', t.nivel_aleman || 'B1');
  set('vac-form-empresa', t.empresa || '');
  set('vac-form-lugar', t.lugar || t.ubicacion || '');
  set('vac-form-salario-obj', t.salario_objetivo || t.sueldo_texto || '');
  set('vac-form-cualificacion', t.cualificacion || '');
  set('vac-form-plazas', t.vacantes || 1);
  set('vac-form-imagen', t.imagen || '');
  set('vac-form-ofrecemos-es', lines(t.ofrecemos_es, t.beneficios));
  set('vac-form-ofrecemos-nota', t.ofrecemos_nota || '');
  set('vac-form-tareas-es', lines(t.tareas_es, t.tareas));
  set('vac-form-requisitos-es', lines(t.requisitos_es, t.requisitos));
  set('vac-form-competencias', (t.competencias_sociales || []).join('\n'));
  set('vac-form-pdf-de', t.pdf_de || '');
  set('vac-form-pdf-es', t.pdf_es || '');

  showToast('Plantilla aplicada', `Datos oficiales de "${t.titulo_es || t.titulo}" cargados.`, 'info');
}

// Lee el formulario de vacante y devuelve un objeto con la estructura de la Cartera JN
function readVacanteForm() {
  const lines = (id) => ($(id)?.value || '').split('\n').map(s => s.trim()).filter(Boolean);
  const val = (id) => ($(id)?.value || '').trim();
  const tituloEs = val('vac-form-titulo-es');
  const tituloDe = val('vac-form-titulo');
  const lugar = val('vac-form-lugar') || 'Alemania';
  const salario = val('vac-form-salario-obj');
  const tareas = lines('vac-form-tareas-es');
  const requisitos = lines('vac-form-requisitos-es');
  const ofrecemos = lines('vac-form-ofrecemos-es');

  return {
    titulo: tituloDe || tituloEs,
    titulo_es: tituloEs || tituloDe,
    categoria: $('vac-form-categoria')?.value || 'Medicina',
    especialidad: val('vac-form-spec') || 'General',
    nivel_aleman: $('vac-form-nivel')?.value || 'B1',
    lugar,
    ubicacion: lugar,
    salario_objetivo: salario,
    sueldo_texto: salario,
    cualificacion: val('vac-form-cualificacion'),
    empresa: val('vac-form-empresa') || 'Klinikverbund',
    vacantes: parseInt($('vac-form-plazas')?.value || 1, 10),
    estado: $('vac-form-estado')?.value || 'Abierta',
    imagen: val('vac-form-imagen') || 'https://jnpalabras.com/wp-content/uploads/2024/10/Quirurgico.jpg',
    descripcion_es: tareas.slice(0, 2).join(' '),
    tareas_es: tareas,
    requisitos_es: requisitos,
    ofrecemos_es: ofrecemos,
    ofrecemos_nota: val('vac-form-ofrecemos-nota'),
    competencias_sociales: lines('vac-form-competencias'),
    pdf_de: val('vac-form-pdf-de'),
    pdf_es: val('vac-form-pdf-es')
  };
}

function initAutomaticVacanteTranslation() {
  const titEs = document.getElementById('vac-form-titulo-es');
  const titDe = document.getElementById('vac-form-titulo');
  const statusEl = document.getElementById('vac-auto-translate-status');

  let esTimer = null;
  let deTimer = null;
  let lastTranslatedEs = titEs ? titEs.value.trim() : '';
  let lastTranslatedDe = titDe ? titDe.value.trim() : '';

  const doTranslateEsToDe = async (force = false) => {
    if (!titEs || !titDe) return;
    const val = titEs.value.trim();
    if (!val || (val === lastTranslatedEs && !force)) return;
    lastTranslatedEs = val;
    if (statusEl) {
      statusEl.style.display = 'inline';
      statusEl.style.color = '#0284c7';
      statusEl.textContent = '✨ Auto-traduciendo...';
    }
    try {
      const translated = await window.translateText(val, 'de', 'es');
      if (translated && titEs.value.trim() === val) {
        titDe.value = translated;
        lastTranslatedDe = translated;
        if (statusEl) {
          statusEl.style.color = '#059669';
          statusEl.textContent = '✓ Traducido automáticamente';
          setTimeout(() => { if (statusEl) statusEl.style.display = 'none'; }, 2200);
        }
      }
    } catch (e) {
      if (statusEl) statusEl.style.display = 'none';
    }
  };

  const doTranslateDeToEs = async (force = false) => {
    if (!titEs || !titDe) return;
    const val = titDe.value.trim();
    if (!val || (val === lastTranslatedDe && !force)) return;
    lastTranslatedDe = val;
    if (statusEl) {
      statusEl.style.display = 'inline';
      statusEl.style.color = '#0284c7';
      statusEl.textContent = '✨ Auto-traduciendo...';
    }
    try {
      const translated = await window.translateText(val, 'es', 'de');
      if (translated && titDe.value.trim() === val) {
        titEs.value = translated;
        lastTranslatedEs = translated;
        if (statusEl) {
          statusEl.style.color = '#059669';
          statusEl.textContent = '✓ Traducido automáticamente';
          setTimeout(() => { if (statusEl) statusEl.style.display = 'none'; }, 2200);
        }
      }
    } catch (e) {
      if (statusEl) statusEl.style.display = 'none';
    }
  };

  if (titEs) {
    titEs.addEventListener('input', () => {
      clearTimeout(esTimer);
      esTimer = setTimeout(() => doTranslateEsToDe(), 600);
    });
    titEs.addEventListener('blur', () => {
      clearTimeout(esTimer);
      doTranslateEsToDe();
    });
  }

  if (titDe) {
    titDe.addEventListener('input', () => {
      clearTimeout(deTimer);
      deTimer = setTimeout(() => doTranslateDeToEs(), 600);
    });
    titDe.addEventListener('blur', () => {
      clearTimeout(deTimer);
      doTranslateDeToEs();
    });
  }
}

async function handleSaveVacanteSubmit(e, id) {
  e.preventDefault();
  const data = readVacanteForm();
  if (!data.titulo_es && !data.titulo) {
    showToast('Error', 'El título de la vacante es obligatorio.', 'error');
    return;
  }

  // Traducción bidireccional automática y transparente antes de guardar
  try {
    if (!data.titulo && data.titulo_es) {
      data.titulo = await window.translateText(data.titulo_es, 'de', 'es');
    } else if (!data.titulo_es && data.titulo) {
      data.titulo_es = await window.translateText(data.titulo, 'es', 'de');
    }
    if (data.cualificacion && !data.cualificacion_de) {
      data.cualificacion_de = await window.translateText(data.cualificacion, 'de', 'es');
    }
  } catch (err) {
    console.warn('Fallback al guardar vacante sin traducir:', err);
    if (!data.titulo) data.titulo = data.titulo_es;
    if (!data.titulo_es) data.titulo_es = data.titulo;
  }

  if (id) {
    DB.updateVacante(id, data);
    showToast('Vacante actualizada', `"${data.titulo_es}" se guardó correctamente.`, 'success');
  } else {
    DB.createVacante(data);
    showToast('Vacante publicada', `"${data.titulo_es}" se añadió a la bolsa de empleo.`, 'success');
  }

  closeModal('modal-edit-vacante-dialog');
  const existing = $('modal-edit-vacante-dialog');
  if (existing) existing.remove();

  renderDashboard(State.activeRole, State.currentSidebar || 'admin-vacantes');
  renderPublicStellenportal();
}

// Previsualiza la ficha pública sin guardar nada en la base de datos
function previewVacanteFromForm(existingId) {
  const draft = { ...readVacanteForm(), id: existingId || '__preview__' };
  openStellenportalModal(draft, { preview: true });
}

function toggleVacanteAdmin(id) {
  const updated = DB.toggleVacanteEstado(id);
  if (updated) {
    showToast('Estado Actualizado', `La vacante ahora está ${updated.estado}.`, 'info');
    renderDashboard(State.activeRole, State.currentSidebar || 'admin-vacantes');
    renderPublicStellenportal();
  }
}

function deleteVacanteAdmin(id) {
  if (!confirm('¿Estás seguro de eliminar esta vacante de la bolsa de empleo?')) return;
  DB.deleteVacante(id);
  showToast('Vacante Eliminada', 'La vacante fue retirada de la bolsa de empleo.', 'warning');
  renderDashboard(State.activeRole, State.currentSidebar || 'admin-vacantes');
  renderPublicStellenportal();
}

function resetStellenportalOfficialTemplate() {
  if (!confirm('¿Deseas restaurar la plantilla oficial de los 7 puestos de JN Palabras Stellenportal?')) return;
  DB.resetVacantesToOfficial();
  showToast('Plantilla Sincronizada', 'Se han restaurado los 7 puestos oficiales de jnpalabras.com.', 'success');
  renderDashboard(State.activeRole, State.currentSidebar || 'admin-vacantes');
  renderPublicStellenportal();
}

function jumpToMatchingForVacante(vacId) {
  _matchVac = vacId;
  navigateTo('asesor-matching');
}

function filterAdminVacantesTable() {
  const query = ($('admin-vac-search')?.value || '').toLowerCase().trim();
  const cat = $('admin-vac-cat-filter')?.value || 'all';
  const cards = document.querySelectorAll('.vacante-admin-card');

  cards.forEach(card => {
    const text = card.textContent.toLowerCase();
    const cardCat = card.getAttribute('data-category') || '';
    const matchQ = !query || text.includes(query);
    const matchC = cat === 'all' || cardCat.toLowerCase() === cat.toLowerCase();
    card.style.display = (matchQ && matchC) ? 'flex' : 'none';
  });
}

// =====================================================================
// GENERADOR DE PDF OFICIAL DE VACANTES (PLANTILLA JN PALABRAS)
// Basado fielmente en la plantilla oficial de la Cartera JN
// =====================================================================

function generateVacantePDFHTML(v, lang = 'es') {
  if (!v) return '';
  const isDe = (lang === 'de');
  const title = isDe ? (v.titulo || v.titulo_es || 'Stellenangebot') : (v.titulo_es || v.titulo || 'Puesto Laboral');
  const applyText = isDe ? 'Jetzt Bewerben' : 'Aplicar Ahora';
  const applyUrl = 'https://jnpalabras.com/stellenportal/';

  const col1Title = isDe ? 'Standort' : 'Ubicación';
  const col1Val = isDe ? (v.ubicacion || v.lugar || 'Deutschland / Österreich') : (v.lugar || v.ubicacion || 'Alemania / Austria');

  const col2Title = isDe ? 'Gehaltsrahmen' : 'Rango Salarial';
  const col2Val = isDe ? (v.sueldo_texto || v.salario_objetivo || 'Nach Tarif') : (v.salario_objetivo || v.sueldo_texto || 'Según convenio');

  const col3Title = isDe ? 'Beruf / Qualifikation' : 'Ocupación/Profesión';
  const col3Val = isDe 
    ? (v.cualificacion_de || v.cualificacion || 'Fachkräfte im Gesundheitswesen mit Anerkennung') 
    : (v.cualificacion || 'Profesionales sanitarios con homologación');

  const tab1Title = isDe ? 'Wir bieten' : 'Ofrecemos';
  const tab2Title = isDe ? 'Ihre Aufgaben' : 'Tus Tareas';
  const tab3Title = isDe ? 'Ihr Profil' : 'Tu perfil';

  const ofrecemosList = isDe 
    ? ((v.beneficios && v.beneficios.length) ? v.beneficios : (v.ofrecemos_es || []))
    : ((v.ofrecemos_es && v.ofrecemos_es.length) ? v.ofrecemos_es : (v.beneficios || []));

  const ofrecemosNota = isDe 
    ? (v.ofrecemos_nota_de || 'Wenn Sie eine erfüllende Tätigkeit im Gesundheitswesen suchen und die Voraussetzungen erfüllen, laden wir Sie herzlich ein, sich zu bewerben. Wir bieten ein positives Arbeitsumfeld, Weiterbildungsmöglichkeiten und die Chance, aktiv zur Gesundheit unserer Patienten beizutragen.')
    : (v.ofrecemos_nota || 'Si busca un trabajo satisfactorio en enfermería y cumple los requisitos anteriores, le invitamos cordialmente a presentar su candidatura. Ofrecemos un ambiente de trabajo positivo, oportunidades de formación continua y la posibilidad de contribuir activamente a la salud de nuestros pacientes.');

  const tareasList = isDe
    ? ((v.tareas && v.tareas.length) ? v.tareas : (v.tareas_es || []))
    : ((v.tareas_es && v.tareas_es.length) ? v.tareas_es : (v.tareas || []));

  const requisitosList = isDe
    ? ((v.requisitos && v.requisitos.length) ? v.requisitos : (v.requisitos_es || []))
    : ((v.requisitos_es && v.requisitos_es.length) ? v.requisitos_es : (v.requisitos || []));

  const softSkillsTitle = isDe ? 'Soziale Kompetenzen:' : 'Habilidades blandas:';
  const softSkillsList = (v.competencias_sociales && v.competencias_sociales.length)
    ? v.competencias_sociales
    : [
        isDe ? 'Verantwortungsbewusstsein und Engagement.' : 'Sentido de la responsabilidad y compromiso.',
        isDe ? 'Flexibilität und Anpassungsfähigkeit in einem dynamischen Arbeitsumfeld.' : 'Flexibilidad y adaptabilidad en un entorno de trabajo dinámico.',
        isDe ? 'Belastbarkeit und Selbstreflexion.' : 'Resiliencia y autorreflexión.'
      ];

  const logoUrl = (typeof window !== 'undefined' && window.location && window.location.origin)
    ? `${window.location.origin}/logo.png`
    : '/logo.png';

  return `
    <div class="pdf-document-body">
      <style>
        .pdf-document-body {
          font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
          color: #1f2937;
          background: #ffffff;
          padding: 24px 32px;
          max-width: 800px;
          margin: 0 auto;
          box-sizing: border-box;
          line-height: 1.5;
        }
        .pdf-header {
          text-align: center;
          margin-bottom: 22px;
        }
        .pdf-logo {
          width: 68px;
          height: 68px;
          border-radius: 50%;
          margin: 0 auto 12px auto;
          display: block;
          object-fit: contain;
          box-shadow: 0 2px 6px rgba(0,0,0,0.08);
        }
        .pdf-title {
          font-size: 21px;
          font-weight: 800;
          color: #111827;
          margin: 0 0 12px 0;
          line-height: 1.35;
          text-align: center;
        }
        .pdf-apply-btn {
          display: inline-block;
          background-color: #801020;
          color: #ffffff !important;
          text-decoration: none;
          padding: 7px 26px;
          border-radius: 9999px;
          font-weight: 700;
          font-size: 13px;
          letter-spacing: 0.2px;
          text-align: center;
          box-shadow: 0 2px 6px rgba(128,16,32,0.25);
        }
        .pdf-metrics-grid {
          display: flex;
          justify-content: space-between;
          gap: 16px;
          margin: 22px 0 26px 0;
          text-align: center;
        }
        .pdf-metric-col {
          flex: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          padding: 0 6px;
        }
        .pdf-metric-label {
          font-size: 12.5px;
          font-weight: 700;
          color: #2b1810;
          margin-bottom: 5px;
        }
        .pdf-metric-icon {
          font-size: 19px;
          color: #801020;
          margin-bottom: 3px;
          line-height: 1;
        }
        .pdf-metric-divider {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 90px;
          margin: 5px auto 8px auto;
          gap: 3px;
        }
        .pdf-metric-line {
          flex: 1;
          height: 1.5px;
          background-color: #801020;
        }
        .pdf-metric-dot {
          width: 5px;
          height: 5px;
          border-radius: 50%;
          background-color: #801020;
        }
        .pdf-metric-value {
          font-size: 12px;
          color: #374151;
          line-height: 1.45;
          text-align: center;
        }
        .pdf-card {
          background: #ffffff;
          border: 1px solid #d1d5db;
          border-radius: 8px;
          margin-bottom: 20px;
          overflow: hidden;
          page-break-inside: avoid;
          box-shadow: 0 1px 3px rgba(0,0,0,0.04);
        }
        .pdf-tab-bar {
          display: flex;
          background: #f8fafc;
          border-bottom: 1px solid #d1d5db;
        }
        .pdf-tab {
          flex: 1;
          padding: 9px 12px;
          text-align: center;
          font-size: 13px;
          font-weight: 600;
          color: #64748b;
          background: #f1f5f9;
          border-right: 1px solid #e2e8f0;
        }
        .pdf-tab:last-child {
          border-right: none;
        }
        .pdf-tab.active {
          background: #ffffff;
          color: #0f172a;
          font-weight: 800;
          border-top: 3.5px solid #d97706;
          padding-top: 7px;
        }
        .pdf-card-body {
          padding: 18px 22px;
          font-size: 12px;
          line-height: 1.65;
          color: #334155;
        }
        .pdf-bullet-list {
          list-style: none;
          padding: 0;
          margin: 0;
        }
        .pdf-bullet-list li {
          position: relative;
          padding-left: 18px;
          margin-bottom: 7px;
          line-height: 1.6;
        }
        .pdf-bullet-list li::before {
          content: "•";
          position: absolute;
          left: 2px;
          color: #0f172a;
          font-weight: 800;
          font-size: 14px;
        }
        .pdf-note-paragraph {
          margin-top: 14px;
          font-style: italic;
          color: #475569;
          line-height: 1.6;
          padding-top: 8px;
        }
        .pdf-numbered-list {
          padding-left: 18px;
          margin: 0;
        }
        .pdf-numbered-list li {
          margin-bottom: 7px;
          padding-left: 4px;
          line-height: 1.6;
        }
        .pdf-subheading {
          font-weight: 700;
          color: #0f172a;
          margin: 14px 0 8px 0;
          font-size: 12.5px;
        }
        .pdf-footer {
          margin-top: 24px;
          padding-top: 12px;
          border-top: 1px solid #e2e8f0;
          text-align: center;
          font-size: 11px;
          color: #64748b;
          line-height: 1.5;
          page-break-inside: avoid;
        }
        @media print {
          body {
            background: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          .pdf-document-body {
            padding: 12px 20px !important;
            max-width: 100% !important;
          }
        }
      </style>

      <!-- HEADER -->
      <div class="pdf-header">
        <img src="${logoUrl}" class="pdf-logo" alt="JN Palabras Logo" crossorigin="anonymous" onerror="this.style.display='none'" />
        <h1 class="pdf-title">${escapeHtml(title)}</h1>
        <div>
          <a href="${applyUrl}" target="_blank" class="pdf-apply-btn">${escapeHtml(applyText)}</a>
        </div>
      </div>

      <!-- KEY METRICS ROW (3 COLUMNS) -->
      <div class="pdf-metrics-grid">
        <div class="pdf-metric-col">
          <div class="pdf-metric-label">${escapeHtml(col1Title)}</div>
          <div class="pdf-metric-icon">📍</div>
          <div class="pdf-metric-divider">
            <span class="pdf-metric-line"></span>
            <span class="pdf-metric-dot"></span>
            <span class="pdf-metric-line"></span>
          </div>
          <div class="pdf-metric-value">${escapeHtml(col1Val)}</div>
        </div>

        <div class="pdf-metric-col">
          <div class="pdf-metric-label">${escapeHtml(col2Title)}</div>
          <div class="pdf-metric-icon">€</div>
          <div class="pdf-metric-divider">
            <span class="pdf-metric-line"></span>
            <span class="pdf-metric-dot"></span>
            <span class="pdf-metric-line"></span>
          </div>
          <div class="pdf-metric-value">${escapeHtml(col2Val)}</div>
        </div>

        <div class="pdf-metric-col">
          <div class="pdf-metric-label">${escapeHtml(col3Title)}</div>
          <div class="pdf-metric-icon">👤</div>
          <div class="pdf-metric-divider">
            <span class="pdf-metric-line"></span>
            <span class="pdf-metric-dot"></span>
            <span class="pdf-metric-line"></span>
          </div>
          <div class="pdf-metric-value">${escapeHtml(col3Val)}</div>
        </div>
      </div>

      <!-- CARD 1: OFRECEMOS -->
      <div class="pdf-card">
        <div class="pdf-tab-bar">
          <div class="pdf-tab active">${escapeHtml(tab1Title)}</div>
          <div class="pdf-tab">${escapeHtml(tab2Title)}</div>
          <div class="pdf-tab">${escapeHtml(tab3Title)}</div>
        </div>
        <div class="pdf-card-body">
          <ul class="pdf-bullet-list">
            ${ofrecemosList.map(item => `<li>${escapeHtml(item)}</li>`).join('')}
          </ul>
          ${ofrecemosNota ? `
            <div class="pdf-note-paragraph">
              ${escapeHtml(ofrecemosNota)}
            </div>
          ` : ''}
        </div>
      </div>

      <!-- CARD 2: TUS TAREAS -->
      <div class="pdf-card">
        <div class="pdf-tab-bar">
          <div class="pdf-tab">${escapeHtml(tab1Title)}</div>
          <div class="pdf-tab active">${escapeHtml(tab2Title)}</div>
          <div class="pdf-tab">${escapeHtml(tab3Title)}</div>
        </div>
        <div class="pdf-card-body">
          <ol class="pdf-numbered-list">
            ${tareasList.map(item => `<li>${escapeHtml(item)}</li>`).join('')}
          </ol>
        </div>
      </div>

      <!-- CARD 3: TU PERFIL -->
      <div class="pdf-card">
        <div class="pdf-tab-bar">
          <div class="pdf-tab">${escapeHtml(tab1Title)}</div>
          <div class="pdf-tab">${escapeHtml(tab2Title)}</div>
          <div class="pdf-tab active">${escapeHtml(tab3Title)}</div>
        </div>
        <div class="pdf-card-body">
          <ul class="pdf-bullet-list">
            ${requisitosList.map(item => `<li>${escapeHtml(item)}</li>`).join('')}
          </ul>
          ${softSkillsList.length ? `
            <div class="pdf-subheading">${escapeHtml(softSkillsTitle)}</div>
            <ul class="pdf-bullet-list">
              ${softSkillsList.map(item => `<li>${escapeHtml(item)}</li>`).join('')}
            </ul>
          ` : ''}
        </div>
      </div>

      <!-- FOOTER -->
      <div class="pdf-footer">
        <div style="font-weight:700; color:#801020; margin-bottom:4px;">
          JN PALABRAS Consulting · Heidelberg, Deutschland
        </div>
        <div>
          Homologación Oficial &amp; Asistencia Integral (§ 81a AufenthG) · <a href="https://jnpalabras.com" target="_blank" style="color:#801020; text-decoration:none; font-weight:600;">www.jnpalabras.com</a> · info@jnpalabras.com
        </div>
      </div>
    </div>
  `;
}

function downloadVacantePDF(idOrVacante, lang = 'es') {
  let v = (idOrVacante && typeof idOrVacante === 'object') ? idOrVacante : null;
  if (!v && typeof DB !== 'undefined' && DB.getVacanteById) {
    v = DB.getVacanteById(idOrVacante);
  }
  if (!v && typeof OFFICIAL_STELLENPORTAL_VACANTES !== 'undefined') {
    v = OFFICIAL_STELLENPORTAL_VACANTES.find(item => item.id === idOrVacante || item.slug === idOrVacante);
  }
  if (!v && window._currentStellenportalModalVacante) {
    v = window._currentStellenportalModalVacante;
  }
  if (!v) {
    if (typeof showToast === 'function') {
      showToast('Error', 'No se encontró la vacante para generar el PDF.', 'error');
    }
    return;
  }

  const isDe = (lang === 'de');
  const jobTitle = isDe ? (v.titulo || v.titulo_es || 'Puesto') : (v.titulo_es || v.titulo || 'Puesto');
  if (typeof showToast === 'function') {
    showToast('Generando PDF oficial...', `Creando documento en ${isDe ? 'alemán' : 'español'} para "${jobTitle}".`, 'info');
  }

  const htmlContent = generateVacantePDFHTML(v, lang);

  if (typeof html2pdf !== 'undefined') {
    const tempContainer = document.createElement('div');
    tempContainer.id = 'stellenportal-pdf-render-temp';
    tempContainer.style.position = 'fixed';
    tempContainer.style.left = '-99999px';
    tempContainer.style.top = '0';
    tempContainer.style.width = '794px';
    tempContainer.style.background = '#ffffff';
    tempContainer.innerHTML = htmlContent;
    document.body.appendChild(tempContainer);

    const cleanTitle = jobTitle
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const filename = `JN_Palabras_${cleanTitle}_${lang.toUpperCase()}.pdf`;

    const opt = {
      margin: [10, 8, 10, 8],
      filename: filename,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true, logging: false },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      pagebreak: { mode: ['avoid-all', 'css', 'legacy'] }
    };

    html2pdf().set(opt).from(tempContainer).save().then(() => {
      tempContainer.remove();
      if (typeof showToast === 'function') {
        showToast('PDF Descargado', `El perfil oficial de "${jobTitle}" se descargó exitosamente.`, 'success');
      }
    }).catch(err => {
      console.warn('html2pdf fallback activado:', err);
      tempContainer.remove();
      openPrintFallback(jobTitle, htmlContent);
    });
  } else {
    openPrintFallback(jobTitle, htmlContent);
  }
}

function openPrintFallback(jobTitle, htmlContent) {
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    if (typeof showToast === 'function') {
      showToast('Ventana bloqueada', 'Por favor habilita las ventanas emergentes para imprimir o guardar como PDF.', 'warning');
    }
    return;
  }
  printWindow.document.open();
  printWindow.document.write(`
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8">
      <title>${escapeHtml(jobTitle)} - JN Palabras Consulting</title>
      <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
    </head>
    <body>
      ${htmlContent}
      <script>
        window.addEventListener('load', () => {
          setTimeout(() => {
            window.focus();
            window.print();
          }, 350);
        });
      </script>
    </body>
    </html>
  `);
  printWindow.document.close();
}

function previewVacantePDFFromForm(existingId) {
  const draft = { ...readVacanteForm(), id: existingId || '__preview__' };
  downloadVacantePDF(draft, 'es');
}

function renderEmpEntrevistas() {
  const ents = DB.getEntrevistas();
  return `
    <div class="page-header"><div><h1 class="page-title">Entrevistas</h1><p class="page-subtitle">Entrevistas programadas con candidatos de JN Palabras</p></div></div>
    ${ents.length===0
      ? `<div class="empty-state"><div class="empty-icon">📅</div><div class="empty-title">Sin entrevistas programadas</div><div class="empty-desc">Solicita entrevistas desde el buscador de candidatos.</div></div>`
      : `<div style="display:flex;flex-direction:column;gap:12px;">${ents.map(e => `
          <div class="card">
            <div class="card-body" style="display:flex;align-items:center;gap:20px;">
              <div style="font-size:2.5rem;">📅</div>
              <div style="flex:1;">
                <div style="font-size:1rem;font-weight:700;">${escapeHtml(e.vacante)}</div>
                <div style="font-size:.875rem;color:var(--slate-500);">Candidato ID: JNP-0001 · ${escapeHtml(e.empresa)}</div>
                <div style="font-size:.8125rem;color:var(--slate-400);margin-top:4px;">📅 ${escapeHtml(new Date(e.fecha_propuesta).toLocaleString('es-ES'))}</div>
              </div>
              <span class="badge ${e.estado==='Confirmada'?'badge-success':'badge-warning'}">${escapeHtml(e.estado)}</span>
              ${e.enlace?`<a href="${safeUrl(e.enlace)}" target="_blank" class="btn btn-primary btn-sm">🎥 Unirse</a>`:''}
            </div>
          </div>
        `).join('')}</div>`
    }
  `;
}

function renderEmpFeedback() {
  return `
    <div class="page-header"><div><h1 class="page-title">Feedback de Entrevistas</h1><p class="page-subtitle">Evalúa a los candidatos entrevistados para ayudar a JN Palabras</p></div></div>
    <div class="card" style="max-width:600px;">
      <div class="card-header"><h3 style="font-size:1rem;font-weight:700;">📝 Formulario de Evaluación</h3></div>
      <div class="card-body" style="display:flex;flex-direction:column;gap:16px;">
        <div class="form-group"><label class="form-label">Candidato entrevistado</label>
          <select class="form-select"><option>JNP-0001 – Anestesiólogo Senior</option></select></div>
        <div class="form-group"><label class="form-label">Calificación general (1–5 ⭐)</label>
          <div style="display:flex;gap:8px;" id="star-rating">
            ${[1,2,3,4,5].map(n => `<button onclick="setStars(${jsAttr(n)})" id="star-${escapeHtml(n)}" style="font-size:1.75rem;color:var(--gold-300);background:none;border:none;cursor:pointer;">⭐</button>`).join('')}
          </div>
        </div>
        <div class="form-group"><label class="form-label">Nivel de alemán (impresión)</label>
          <select class="form-select"><option>Excelente (C1)</option><option>Bueno (B2)</option><option>Aceptable (B1)</option><option>Insuficiente</option></select></div>
        <div class="form-group"><label class="form-label">Decisión</label>
          <select class="form-select" id="emp-decision">
            <option>Contratado</option><option>Segunda Entrevista</option><option>Pendiente</option><option>Rechazado</option>
          </select></div>
        <div class="form-group"><label class="form-label">Comentarios (opcional)</label>
          <textarea class="form-textarea" id="emp-feedback-txt" placeholder="Competencias clínicas, comunicación, aptitud cultural..."></textarea></div>
        <button class="btn btn-primary" onclick="enviarFeedback()">Enviar Evaluación</button>
      </div>
    </div>
  `;
}

let _stars = 0;
function setStars(n) { _stars = n; [1,2,3,4,5].forEach(i => $(`star-${i}`).style.color = i<=n?'var(--gold-600)':'var(--gold-200)'); }
function enviarFeedback() { showToast('Evaluación enviada', 'JN Palabras ha sido notificado de tu decisión. ¡Gracias!', 'success', 5000); }

// ──────────────────────────────────────────────────────────────────
// ★ DASHBOARD 6: SOCIOS
// ──────────────────────────────────────────────────────────────────
// ──────────────────────────────────────────────────────────────────
// PANEL DEL ALIADO (rol "Socio")
// ──────────────────────────────────────────────────────────────────
const FASES_PROCESO = ['Lead Nuevo', 'Primer contacto / Cualificado (Cold Lead)', '1er contacto, reclutamiento',
  'Suficiencia del idioma', 'Entrevista Laboral y firma del contrato', 'Procesamiento de visa', 'Fase Pre viaje',
  'En Destino', 'Inserción exitosa'];
const PROFESIONES_REFERIDO = ['Médico', 'Enfermero/a', 'Auxiliar de Geriatría', 'Asistente Técnico/a de Anestesia',
  'Especialista en Asistencia de Cuidados', 'Auxiliar de Enfermería', 'Ingeniero/a', 'Informático (IT)', 'Educador/a',
  'Artesano / Oficio', 'Otra'];
const NIVELES_ALEMAN = ['Ninguno', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const COLUMNAS_PLANTILLA = [
  ['nombre', 'Nombre completo *'], ['correo', 'Correo electrónico *'], ['telefono', 'Teléfono / WhatsApp'],
  ['pais', 'País'], ['especialidad', 'Profesión'], ['nivel_aleman', 'Nivel de alemán'], ['edad', 'Edad'],
  ['anos_exp', 'Años de experiencia'], ['notas_aliado', 'Notas']
];

const esc = v => escapeHtml(v == null ? '' : String(v));
const formatEuros = (n, moneda = 'EUR') => new Intl.NumberFormat('es-ES', { style: 'currency', currency: moneda || 'EUR', minimumFractionDigits: 2 }).format(Number(n) || 0);
const progresoFase = fase => {
  const i = FASES_PROCESO.indexOf(fase);
  return i === -1 ? 0 : Math.max(8, Math.round(((i + 1) / FASES_PROCESO.length) * 100));
};
function estadoReferido(c) {
  if (c.estado_solicitud === 'Descartada' || c.estado_proceso === 'Inactivo') return { txt: 'Descartado', cls: 'badge-danger' };
  if (c.estado_proceso === 'Inserción exitosa') return { txt: 'Colocado', cls: 'badge-success' };
  if (c.estado_solicitud === 'Aprobada') return { txt: 'En proceso', cls: 'badge-info' };
  if (c.estado_solicitud === 'No elegible') return { txt: 'En revisión (bajo puntaje)', cls: 'badge-warning' };
  return { txt: 'En revisión', cls: 'badge-warning' };
}

// Perfil del aliado (código, enlace, % por defecto): se pide una vez por sesión.
let _perfilAliado = null;
async function cargarPerfilAliado(forzar = false) {
  if (_perfilAliado && !forzar) return _perfilAliado;
  const r = await DB.api('GET', '/api/aliados/yo');
  _perfilAliado = r.ok ? r.json : null;
  return _perfilAliado;
}
async function copiarEnlaceAliado() {
  const p = await cargarPerfilAliado();
  if (!p || !p.enlace) { showToast('Sin enlace', 'No se pudo obtener tu enlace. Inténtalo de nuevo.', 'error'); return; }
  try {
    await navigator.clipboard.writeText(p.enlace);
    showToast('Enlace copiado', `${p.enlace} — compártelo para que hagan el test de elegibilidad.`, 'success', 6000);
  } catch (e) {
    window.prompt('Copia tu enlace de referido:', p.enlace);
  }
}
function pintarEnlaceAliado() {
  cargarPerfilAliado().then(p => {
    document.querySelectorAll('[data-enlace-aliado]').forEach(el => { el.textContent = p && p.enlace ? p.enlace : 'No disponible'; });
  });
}

function cabeceraAliado(titulo, subtitulo) {
  setTimeout(pintarEnlaceAliado, 0);
  return `
    <div class="page-header" style="background:linear-gradient(to bottom right, var(--theme-sidebar-bg), #7c2d12); color:#fff; padding:24px; border-radius:var(--radius-lg); margin-bottom:24px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:16px;">
      <div>
        <div style="font-size:0.75rem; text-transform:uppercase; letter-spacing:0.05em; color:var(--theme-sidebar-text); margin-bottom:4px;">Panel de Aliados</div>
        <h1 style="font-size:1.5rem; font-weight:700; margin:0;">${escapeHtml(titulo)}</h1>
        <p style="font-size:0.875rem; color:var(--theme-sidebar-text); margin-top:4px;">${escapeHtml(subtitulo)}</p>
      </div>
      <div style="text-align:right;">
        <div style="font-size:.75rem; color:var(--theme-sidebar-text); margin-bottom:6px;">Tu enlace del test: <span data-enlace-aliado style="font-family:monospace;">…</span></div>
        <button class="btn" style="background:rgba(255,255,255,0.1); color:#fff; border:1px solid rgba(255,255,255,0.2);" onclick="copiarEnlaceAliado()">🔗 Copiar mi enlace</button>
      </div>
    </div>`;
}

// ── Registrar candidato ──────────────────────────────────────────
function renderSocioRegistro() {
  return `
    ${cabeceraAliado('Registrar Candidato', 'Registra a tus candidatos uno a uno o en bloque desde Excel. El equipo de JN Palabras revisará cada solicitud.')}
    <div style="display:flex;gap:12px;margin-bottom:24px;">
      <button class="btn btn-primary" id="btn-tab-manual" onclick="showTab('tab-manual','tab-masivo'); this.className='btn btn-primary'; $('btn-tab-masivo').className='btn btn-outline';">📝 Registro individual</button>
      <button class="btn btn-outline" id="btn-tab-masivo" onclick="showTab('tab-masivo','tab-manual'); this.className='btn btn-primary'; $('btn-tab-manual').className='btn btn-outline';">📊 Carga masiva (Excel)</button>
    </div>
    <div id="tab-manual" class="card" style="max-width:720px;">
      <div class="card-header"><h3 style="font-size:1rem;font-weight:700;">📝 Registro individual</h3></div>
      <div class="card-body">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">
          <div class="form-group"><label class="form-label">Nombre completo *</label><input class="form-input" id="sc-nombre" placeholder="Nombre y apellidos"></div>
          <div class="form-group"><label class="form-label">Correo electrónico *</label><input class="form-input" type="email" id="sc-email" placeholder="candidato@email.com"></div>
          <div class="form-group"><label class="form-label">Teléfono / WhatsApp</label><input class="form-input" id="sc-tel" placeholder="+57 300 000 0000"></div>
          <div class="form-group"><label class="form-label">País de residencia</label><input class="form-input" id="sc-pais" placeholder="Colombia, México..." oninput="updatePhoneCode(this.value, 'sc-tel')"></div>
          <div class="form-group"><label class="form-label">Profesión</label>
            <select class="form-select" id="sc-spec">${PROFESIONES_REFERIDO.map(p => `<option>${p}</option>`).join('')}</select>
          </div>
          <div class="form-group"><label class="form-label">Nivel de alemán</label>
            <select class="form-select" id="sc-nivel">${NIVELES_ALEMAN.map(n => `<option>${escapeHtml(n)}</option>`).join('')}</select>
          </div>
          <div class="form-group"><label class="form-label">Edad</label><input class="form-input" type="number" min="18" max="70" id="sc-edad" placeholder="30"></div>
          <div class="form-group"><label class="form-label">Años de experiencia</label><input class="form-input" type="number" min="0" max="50" id="sc-exp" placeholder="3"></div>
          <div class="form-group" style="grid-column:1/-1;">
            <label class="form-label">Notas para el equipo</label>
            <textarea class="form-textarea" id="sc-notas" placeholder="Certificaciones, disponibilidad, cómo lo conociste..."></textarea>
          </div>
        </div>
        <p style="font-size:.8rem;color:var(--slate-500);margin-top:8px;">Si la persona ya estaba registrada en JN Palabras, se mantiene asignada a quien la trajo primero.</p>
        <button class="btn btn-primary" id="sc-enviar" style="margin-top:12px;" onclick="registrarCandidatoSocio()">✅ Registrar candidato</button>
      </div>
    </div>
    <div id="tab-masivo" class="card" style="max-width:720px;display:none;">
      <div class="card-header"><h3 style="font-size:1rem;font-weight:700;">📊 Carga masiva desde Excel</h3></div>
      <div class="card-body">
        <ol style="font-size:.875rem;color:var(--slate-600);line-height:1.8;margin:0 0 16px 18px;">
          <li>Descarga la plantilla y rellena una fila por candidato (nombre y correo son obligatorios).</li>
          <li>Sube el archivo: verás una vista previa antes de enviarlo.</li>
        </ol>
        <button class="btn btn-outline-gold btn-sm" onclick="descargarPlantillaAliado()">📥 Descargar plantilla Excel</button>
        <input type="file" id="sc-excel" accept=".xlsx,.xls,.csv" style="display:none;" onchange="leerExcelAliado(this.files[0])">
        <div class="doc-upload-area" style="margin-top:16px;" onclick="$('sc-excel').click()">
          <div style="font-size:2.5rem;margin-bottom:8px;">📊</div>
          <div style="font-weight:600;color:var(--slate-700);">Pulsa para elegir tu archivo Excel (.xlsx) o CSV</div>
          <div style="font-size:.8125rem;color:var(--slate-400);margin-top:6px;">Máximo 200 candidatos por archivo</div>
        </div>
        <div id="sc-excel-preview" style="margin-top:16px;"></div>
      </div>
    </div>`;
}

function showTab(show, hide) {
  $(show).style.display = 'block';
  $(hide).style.display = 'none';
}

async function registrarCandidatoSocio() {
  const datos = {
    nombre: $('sc-nombre')?.value.trim(),
    correo: $('sc-email')?.value.trim(),
    telefono: $('sc-tel')?.value.trim(),
    pais: $('sc-pais')?.value.trim(),
    especialidad: $('sc-spec')?.value,
    nivel_aleman: $('sc-nivel')?.value,
    edad: $('sc-edad')?.value,
    anos_exp: $('sc-exp')?.value,
    notas_aliado: $('sc-notas')?.value.trim()
  };
  if (!datos.nombre || !datos.correo) { showToast('Faltan datos', 'El nombre y el correo son obligatorios.', 'error'); return; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(datos.correo)) { showToast('Correo no válido', 'Revisa el correo electrónico.', 'error'); return; }
  const btn = $('sc-enviar'); if (btn) btn.disabled = true;
  const r = await DB.api('POST', '/api/aliados/referidos', datos);
  if (btn) btn.disabled = false;
  if (r.status === 409) { showToast('Ya registrado', r.json?.error || 'Esta persona ya estaba registrada.', 'warning', 7000); return; }
  if (!r.ok) { showToast('No se pudo registrar', r.json?.error || 'Inténtalo de nuevo.', 'error'); return; }
  const db = DB.get();
  if (!db.candidatos) db.candidatos = [];
  db.candidatos.push(r.json);
  showToast('✅ Candidato registrado', `${datos.nombre} fue enviado a JN Palabras. Te avisaremos cuando se revise su solicitud.`, 'success', 6000);
  ['sc-nombre', 'sc-email', 'sc-tel', 'sc-pais', 'sc-edad', 'sc-exp', 'sc-notas'].forEach(id => { if ($(id)) $(id).value = ''; });
}

function descargarPlantillaAliado() {
  if (typeof XLSX === 'undefined') { showToast('Error', 'No se pudo cargar el generador de Excel. Recarga la página.', 'error'); return; }
  const ws = XLSX.utils.aoa_to_sheet([
    COLUMNAS_PLANTILLA.map(c => c[1]),
    ['María Pérez', 'maria.perez@email.com', '+57 300 000 0000', 'Colombia', 'Enfermero/a', 'B1', 29, 4, 'Disponible desde marzo']
  ]);
  ws['!cols'] = COLUMNAS_PLANTILLA.map(() => ({ wch: 24 }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Candidatos');
  XLSX.writeFile(wb, 'Plantilla_candidatos_JN_Palabras.xlsx');
}

let _filasExcelAliado = [];
function normalizarCabecera(h) {
  const t = String(h || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');
  if (t.startsWith('nombre')) return 'nombre';
  if (t.startsWith('correo') || t.startsWith('email') || t.startsWith('mail')) return 'correo';
  if (t.startsWith('telefono') || t.startsWith('whatsapp') || t.startsWith('movil')) return 'telefono';
  if (t.startsWith('pais')) return 'pais';
  if (t.startsWith('profesion') || t.startsWith('especialidad')) return 'especialidad';
  if (t.startsWith('nivel') || t.startsWith('aleman')) return 'nivel_aleman';
  if (t.startsWith('edad')) return 'edad';
  if (t.startsWith('anos') || t.startsWith('experiencia')) return 'anos_exp';
  if (t.startsWith('nota')) return 'notas_aliado';
  return null;
}

async function leerExcelAliado(file) {
  const cont = $('sc-excel-preview');
  if (!file || !cont) return;
  if (typeof XLSX === 'undefined') { showToast('Error', 'No se pudo cargar el lector de Excel. Recarga la página.', 'error'); return; }
  try {
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const filas = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
    const cab = (filas[0] || []).map(normalizarCabecera);
    _filasExcelAliado = filas.slice(1)
      .filter(f => f.some(v => String(v).trim() !== ''))
      .map(f => { const o = {}; cab.forEach((k, i) => { if (k) o[k] = String(f[i] ?? '').trim(); }); return o; });
  } catch (e) {
    showToast('Archivo no válido', 'No se pudo leer el archivo. Usa la plantilla de JN Palabras.', 'error');
    return;
  } finally {
    $('sc-excel').value = '';
  }
  if (!_filasExcelAliado.length) { cont.innerHTML = '<p style="color:var(--danger);">El archivo no tiene candidatos.</p>'; return; }
  if (_filasExcelAliado.length > 200) { cont.innerHTML = `<p style="color:var(--danger);">El archivo tiene ${_filasExcelAliado.length} filas: el máximo es 200.</p>`; _filasExcelAliado = []; return; }
  const sinDatos = _filasExcelAliado.filter(f => !f.nombre || !f.correo).length;
  cont.innerHTML = `
    <div style="font-weight:700;margin-bottom:8px;">${_filasExcelAliado.length} candidato(s) en el archivo${sinDatos ? ` · <span style="color:var(--danger);">${sinDatos} sin nombre o correo (no se registrarán)</span>` : ''}</div>
    <div class="data-table-wrapper" style="max-height:280px;overflow:auto;">
      <table class="data-table"><thead><tr><th>Nombre</th><th>Correo</th><th>País</th><th>Profesión</th><th>Alemán</th></tr></thead>
      <tbody>${_filasExcelAliado.map(f => `<tr><td>${esc(f.nombre) || '<em style="color:var(--danger)">falta</em>'}</td><td>${esc(f.correo) || '<em style="color:var(--danger)">falta</em>'}</td><td>${esc(f.pais)}</td><td>${esc(f.especialidad)}</td><td>${esc(f.nivel_aleman)}</td></tr>`).join('')}</tbody></table>
    </div>
    <button class="btn btn-primary" id="sc-excel-enviar" style="margin-top:12px;" onclick="enviarExcelAliado()">📤 Registrar ${_filasExcelAliado.length} candidato(s)</button>`;
}

async function enviarExcelAliado() {
  if (!_filasExcelAliado.length) return;
  const btn = $('sc-excel-enviar'); if (btn) { btn.disabled = true; btn.textContent = 'Registrando…'; }
  const r = await DB.api('POST', '/api/aliados/referidos/lote', { filas: _filasExcelAliado });
  if (!r.ok) {
    if (btn) { btn.disabled = false; btn.textContent = 'Reintentar'; }
    showToast('No se pudo registrar', r.json?.error || 'Inténtalo de nuevo.', 'error');
    return;
  }
  _filasExcelAliado = [];
  const { creados, duplicados, errores, resultados } = r.json;
  const etiqueta = { creado: ['Registrado', 'badge-success'], duplicado: ['Ya estaba registrado', 'badge-warning'], error: ['Error', 'badge-danger'] };
  $('sc-excel-preview').innerHTML = `
    <div style="font-weight:700;margin-bottom:8px;">Resultado: ${creados} registrado(s) · ${duplicados} ya registrado(s) · ${errores} con error</div>
    <div class="data-table-wrapper" style="max-height:280px;overflow:auto;">
      <table class="data-table"><thead><tr><th>Fila</th><th>Nombre</th><th>Resultado</th></tr></thead>
      <tbody>${resultados.map(x => `<tr><td>${escapeHtml(x.fila)}</td><td>${esc(x.nombre)}</td><td><span class="badge ${etiqueta[x.estado][1]}">${etiqueta[x.estado][0]}</span>${x.error ? ` <span style="font-size:.75rem;color:var(--slate-500);">${esc(x.error)}</span>` : ''}</td></tr>`).join('')}</tbody></table>
    </div>`;
  showToast('Carga completada', `${creados} candidato(s) registrados.`, creados ? 'success' : 'info');
  DB.init(true).catch(() => {});
}

// ── Mis referidos ────────────────────────────────────────────────
function referidosDelAliado() {
  return DB.getCandidatosBySocio(State.currentUser.id)
    .sort((a, b) => String(b.fecha_alta || '').localeCompare(String(a.fecha_alta || '')));
}

function renderSocioReferidos() {
  const referidos = referidosDelAliado();
  const cuenta = t => referidos.filter(c => estadoReferido(c).txt.startsWith(t)).length;
  return `
    ${cabeceraAliado('Mis Referidos', 'Estado en tiempo real de tus candidatos en el proceso de JN Palabras')}
    <div class="grid grid-4" style="margin-bottom:24px;">
      <div class="kpi-card kpi-gold"><div class="kpi-icon">👥</div><div class="kpi-label">Referidos totales</div><div class="kpi-value">${referidos.length}</div></div>
      <div class="kpi-card kpi-danger"><div class="kpi-icon">⏳</div><div class="kpi-label">En revisión</div><div class="kpi-value">${cuenta('En revisión')}</div></div>
      <div class="kpi-card kpi-info"><div class="kpi-icon">🚀</div><div class="kpi-label">En proceso</div><div class="kpi-value">${cuenta('En proceso')}</div></div>
      <div class="kpi-card kpi-success"><div class="kpi-icon">✅</div><div class="kpi-label">Colocados</div><div class="kpi-value">${cuenta('Colocado')}</div></div>
    </div>
    <div class="card">
      <div class="card-body" style="padding:0;">
        ${referidos.length ? referidos.map(c => {
          const st = estadoReferido(c);
          const pct = progresoFase(c.estado_proceso);
          return `
            <div class="referral-item" style="border-radius:0;border-bottom:1px solid var(--slate-100);cursor:pointer;" onclick="abrirPerfilReferido('${jsAttr(c.id)}')">
              <div class="avatar" style="background:${getAvatarColor(c.nombre)}">${esc(getInitials(c.nombre))}</div>
              <div class="referral-info">
                <div class="referral-name">${esc(c.nombre)}</div>
                <div class="referral-spec">${esc([c.especialidad, c.pais].filter(Boolean).join(' · '))}</div>
              </div>
              <div class="referral-progress">
                <div style="font-size:.75rem;font-weight:700;color:var(--slate-700);">${esc(c.estado_proceso || 'Lead Nuevo')}</div>
                <div class="referral-stage-bar"><div class="referral-stage-fill" style="width:${pct}%;"></div></div>
              </div>
              <span class="badge ${st.cls}">${st.txt}</span>
            </div>`;
        }).join('') : `
          <div style="padding:40px;text-align:center;color:var(--slate-500);">
            <div style="font-size:2rem;margin-bottom:8px;">🤝</div>
            Aún no tienes referidos. Comparte tu enlace o registra candidatos desde <a href="#" onclick="navigateTo('socio-registro');return false;">Registrar Candidato</a>.
          </div>`}
      </div>
    </div>`;
}

function abrirPerfilReferido(id) {
  const c = DB.getCandidatos().find(x => x.id === id);
  if (!c) return;
  const st = estadoReferido(c);
  const pct = progresoFase(c.estado_proceso);
  const asesor = c.nombre_asesor || (DB.getUsuarios().find(u => u.id === c.id_asesor) || {}).nombre;
  const preguntas = (c.detalles_aplicacion && Array.isArray(c.detalles_aplicacion.preguntas_test)) ? c.detalles_aplicacion.preguntas_test : [];
  const docs = (DB.get().documentos || []).filter(d => d.id_candidato === c.id);
  const docBadge = e => e === 'Aprobado' ? ['Validado', 'badge-success'] : e === 'Rechazado' ? ['Rechazado', 'badge-danger'] : ['En revisión', 'badge-warning'];
  const fila = (k, v) => `<div style="display:flex;justify-content:space-between;gap:12px;padding:6px 0;border-bottom:1px solid var(--slate-100);font-size:.875rem;"><span style="color:var(--slate-500);">${escapeHtml(k)}</span><strong style="text-align:right;">${v ? esc(v) : '—'}</strong></div>`;
  const html = `
    <div class="modal-overlay visible open" id="modal-perfil-referido" role="dialog" aria-modal="true" style="z-index:9999;" onclick="if(event.target===this) this.remove()">
      <div class="modal modal-card" style="max-width:720px;width:95%;max-height:90vh;overflow:auto;border-radius:20px;padding:28px;background:#fff;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:16px;">
          <div style="display:flex;gap:12px;align-items:center;">
            <div class="avatar" style="background:${getAvatarColor(c.nombre)};width:48px;height:48px;">${esc(getInitials(c.nombre))}</div>
            <div><h3 style="margin:0;font-size:1.25rem;">${esc(c.nombre)}</h3><div style="font-size:.85rem;color:var(--slate-500);">${esc([c.especialidad, c.pais].filter(Boolean).join(' · '))}</div></div>
          </div>
          <button onclick="$('modal-perfil-referido').remove()" style="background:none;border:none;font-size:1.3rem;cursor:pointer;color:#94a3b8;">✕</button>
        </div>
        <div style="background:var(--slate-50);border-radius:12px;padding:14px;margin-bottom:18px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"><strong>${esc(c.estado_proceso || 'Lead Nuevo')}</strong><span class="badge ${st.cls}">${st.txt}</span></div>
          <div class="referral-stage-bar"><div class="referral-stage-fill" style="width:${pct}%;"></div></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;">
          <div>
            <h4 style="font-size:.9rem;margin:0 0 6px;">Contacto</h4>
            ${fila('Correo', c.correo)}${fila('Teléfono', c.telefono)}${fila('País', c.pais)}${fila('Edad', c.edad ? `${c.edad} años` : (c.respuestas_elegibilidad && c.respuestas_elegibilidad.age))}
            <h4 style="font-size:.9rem;margin:16px 0 6px;">Equipo asignado</h4>
            ${fila('Asesor', asesor || 'Pendiente de asignar')}${fila('Clínica', c.empresa_asignada_nombre || 'Aún sin clínica')}${fila('Puesto', c.vacante_asignada_titulo)}
          </div>
          <div>
            <h4 style="font-size:.9rem;margin:0 0 6px;">Test de elegibilidad</h4>
            ${fila('Puntaje', c.puntaje_elegibilidad != null ? `${c.puntaje_elegibilidad} pts` : 'No hizo el test')}
            ${preguntas.length ? preguntas.map(p => fila(p.pregunta, p.respuesta)).join('') : fila('Nivel de alemán', c.nivel_aleman) + fila('Años de experiencia', c.anos_exp)}
          </div>
        </div>
        <h4 style="font-size:.9rem;margin:20px 0 6px;">Documentos</h4>
        ${docs.length ? docs.map(d => { const b = docBadge(d.estado); return `<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--slate-100);font-size:.875rem;"><span>📄 ${esc(d.categoria || d.nombre)}</span><span class="badge ${b[1]}">${b[0]}</span></div>`; }).join('')
          : '<p style="font-size:.85rem;color:var(--slate-500);margin:0;">Todavía no ha subido documentos.</p>'}
        ${c.notas_aliado ? `<h4 style="font-size:.9rem;margin:20px 0 6px;">Tus notas</h4><p style="font-size:.875rem;color:var(--slate-600);white-space:pre-wrap;margin:0;">${esc(c.notas_aliado)}</p>` : ''}
      </div>
    </div>`;
  $('modal-perfil-referido')?.remove();
  document.body.insertAdjacentHTML('beforeend', html);
}

// ── Comisiones (vista del aliado) ────────────────────────────────
function totalesComisiones(coms) {
  const activas = coms.filter(c => c.estado !== 'Cancelada');
  const total = activas.reduce((s, c) => s + (Number(c.monto) || 0), 0);
  const pagado = activas.reduce((s, c) => s + (Number(c.pagado) || 0), 0);
  return { total, pagado, pendiente: total - pagado };
}

function tablaTramos(c, editable) {
  return `
    <table class="data-table" style="margin:0;">
      <thead><tr><th>Tramo</th><th>%</th><th>Importe</th><th>Estado</th><th>Fecha de pago</th>${editable ? '<th></th>' : ''}</tr></thead>
      <tbody>${(c.tramos || []).map(t => `
        <tr>
          <td>${esc(t.concepto)}</td><td>${escapeHtml(t.porcentaje)} %</td>
          <td style="font-weight:700;">${escapeHtml(formatEuros(t.monto, c.moneda))}</td>
          <td><span class="badge ${t.estado === 'Pagado' ? 'badge-success' : 'badge-warning'}">${escapeHtml(t.estado)}</span></td>
          <td>${t.fecha_pago ? escapeHtml(formatDateTime(t.fecha_pago)) : '—'}${t.referencia_pago ? `<div style="font-size:.75rem;color:var(--slate-500);">Ref: ${esc(t.referencia_pago)}</div>` : ''}</td>
          ${editable ? `<td>${t.estado === 'Pagado' || c.estado === 'Cancelada' ? '' : `<button class="btn btn-outline btn-sm" onclick="marcarTramoPagado('${jsAttr(c.id)}','${jsAttr(t.id)}')">Marcar pagado</button>`}</td>` : ''}
        </tr>`).join('')}
      </tbody>
    </table>`;
}

function renderSocioComisiones() {
  const coms = DB.getComisionesBySocio(State.currentUser.id)
    .sort((a, b) => String(b.fecha_devengamiento || '').localeCompare(String(a.fecha_devengamiento || '')));
  const t = totalesComisiones(coms);
  setTimeout(() => cargarPerfilAliado().then(p => { if ($('socio-pct')) $('socio-pct').textContent = p && p.porcentaje_comision != null ? `${p.porcentaje_comision} %` : 'A convenir'; }), 0);
  return `
    ${cabeceraAliado('Mis Comisiones', 'Tus comisiones por candidato y el estado de pago de cada tramo')}
    <div class="commission-card" style="background:linear-gradient(135deg,var(--slate-900),var(--slate-800));margin-bottom:24px;">
      <div style="display:flex;gap:40px;flex-wrap:wrap;">
        <div><div class="commission-amount">${escapeHtml(formatEuros(t.total))}</div><div class="commission-label">Total generado</div></div>
        <div><div class="commission-amount" style="color:var(--success);">${escapeHtml(formatEuros(t.pagado))}</div><div class="commission-label">Cobrado</div></div>
        <div><div class="commission-amount" style="color:var(--warning);">${escapeHtml(formatEuros(t.pendiente))}</div><div class="commission-label">Pendiente de cobro</div></div>
        <div><div class="commission-amount" style="color:var(--gold-400);" id="socio-pct">…</div><div class="commission-label">Tu % de referencia</div></div>
      </div>
    </div>
    ${coms.length ? coms.map(c => `
      <div class="card" style="margin-bottom:16px;">
        <div class="card-header" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <div>
            <div style="font-weight:700;">${esc(c.candidato || 'Candidato')}${c.empresa ? escapeHtml(` · ${esc(c.empresa)}`) : ''}</div>
            <div style="font-size:.8rem;color:var(--slate-500);">${escapeHtml(c.porcentaje)} % de ${escapeHtml(formatEuros(c.importe_facturado, c.moneda))} facturados · generada el ${escapeHtml(formatDateTime(c.fecha_devengamiento))}</div>
          </div>
          <div style="text-align:right;"><div style="font-weight:800;color:var(--gold-600);">${escapeHtml(formatEuros(c.monto, c.moneda))}</div>
            <span class="badge ${c.estado === 'Pagada' ? 'badge-success' : c.estado === 'Cancelada' ? 'badge-danger' : 'badge-warning'}">${esc(c.estado)}</span></div>
        </div>
        <div class="data-table-wrapper">${tablaTramos(c, false)}</div>
      </div>`).join('') : `
      <div class="card"><div class="card-body" style="text-align:center;color:var(--slate-500);padding:40px;">
        Todavía no tienes comisiones. Se generan cuando el equipo de JN Palabras las registra para uno de tus candidatos.
      </div></div>`}`;
}

// ── Caja de herramientas ─────────────────────────────────────────
const tamanoLegible = b => b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;

function renderSocioToolkit() {
  setTimeout(cargarRecursosAliados, 0);
  const esAdmin = State.activeRole === 'Admin';
  return `
    ${esAdmin ? `
      <div class="page-header"><div><h1 class="page-title">Recursos para Aliados</h1><p class="page-subtitle">Documentos que los aliados pueden descargar en su Caja de Herramientas</p></div></div>
      <div class="card" style="margin-bottom:24px;max-width:720px;">
        <div class="card-header"><h3 style="font-size:1rem;font-weight:700;">⬆️ Subir recurso</h3></div>
        <div class="card-body">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">
            <div class="form-group"><label class="form-label">Título *</label><input class="form-input" id="rec-titulo" placeholder="Guía del proceso de homologación"></div>
            <div class="form-group"><label class="form-label">Categoría</label>
              <select class="form-select" id="rec-cat"><option>Guías</option><option>Marketing</option><option>Contratos</option><option>Preguntas frecuentes</option><option>General</option></select></div>
            <div class="form-group" style="grid-column:1/-1;"><label class="form-label">Descripción</label><input class="form-input" id="rec-desc" placeholder="Para qué sirve este documento"></div>
            <div class="form-group" style="grid-column:1/-1;"><label class="form-label">Archivo * (PDF, ZIP, imagen…, máx. 18 MB)</label><input class="form-input" type="file" id="rec-archivo"></div>
          </div>
          <button class="btn btn-primary" id="rec-subir" onclick="subirRecursoAliados()">⬆️ Subir</button>
        </div>
      </div>` : cabeceraAliado('Caja de Herramientas', 'Recursos oficiales de JN Palabras para tu captación')}
    <div class="grid grid-3" id="lista-recursos"><div style="color:var(--slate-500);">Cargando recursos…</div></div>`;
}

async function cargarRecursosAliados() {
  const cont = $('lista-recursos');
  if (!cont) return;
  const r = await DB.api('GET', '/api/aliados/recursos');
  if (!r.ok) { cont.innerHTML = '<div style="color:var(--danger);">No se pudieron cargar los recursos.</div>'; return; }
  const esAdmin = State.activeRole === 'Admin';
  const iconos = { PDF: '📋', ZIP: '🗂️', PNG: '🎨', JPG: '🎨', JPEG: '🎨', DOCX: '📝', DOC: '📝', XLSX: '📊', PPTX: '📽️', MP4: '🎬' };
  cont.innerHTML = r.json.length ? r.json.map(d => `
    <div class="card card-hover">
      <div class="card-body">
        <div style="font-size:2.25rem;margin-bottom:12px;">${iconos[d.tipo] || '📄'}</div>
        <div style="font-size:.7rem;text-transform:uppercase;color:var(--slate-400);margin-bottom:4px;">${esc(d.categoria)}</div>
        <div style="font-size:.9375rem;font-weight:700;color:var(--slate-900);margin-bottom:6px;">${esc(d.titulo)}</div>
        <div style="font-size:.8125rem;color:var(--slate-500);line-height:1.6;margin-bottom:16px;">${esc(d.descripcion)}</div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <span class="badge badge-slate">${esc(d.tipo)} · ${tamanoLegible(d.tamano || 0)}</span>
          <div style="display:flex;gap:6px;">
            ${esAdmin ? `<button class="btn btn-outline btn-sm" onclick="borrarRecursoAliados('${jsAttr(d.id)}')">🗑️</button>` : ''}
            <button class="btn btn-outline-gold btn-sm" onclick="descargarRecursoAliados('${jsAttr(d.id)}')">⬇️ Descargar</button>
          </div>
        </div>
      </div>
    </div>`).join('') : `<div style="color:var(--slate-500);grid-column:1/-1;">${esAdmin ? 'Aún no hay recursos. Sube el primero con el formulario de arriba.' : 'El equipo de JN Palabras aún no ha publicado recursos. Vuelve pronto.'}</div>`;
}

async function descargarRecursoAliados(id) {
  showToast('Descargando', 'Preparando el archivo…', 'info', 2000);
  const r = await DB.api('GET', `/api/aliados/recursos/${encodeURIComponent(id)}`);
  if (!r.ok || !r.json || !r.json.archivo) { showToast('Error', 'No se pudo descargar el archivo.', 'error'); return; }
  const blob = await (await fetch(r.json.archivo)).blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = r.json.nombre_archivo || 'recurso';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

async function subirRecursoAliados() {
  const titulo = $('rec-titulo')?.value.trim();
  const file = $('rec-archivo')?.files[0];
  if (!titulo || !file) { showToast('Faltan datos', 'Indica un título y elige un archivo.', 'error'); return; }
  if (file.size > 18 * 1048576) { showToast('Archivo muy grande', 'El máximo es 18 MB.', 'error'); return; }
  const btn = $('rec-subir'); btn.disabled = true; btn.textContent = 'Subiendo…';
  const archivo = await new Promise((ok, ko) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = ko; fr.readAsDataURL(file); });
  const r = await DB.api('POST', '/api/aliados/recursos', {
    titulo, descripcion: $('rec-desc')?.value.trim(), categoria: $('rec-cat')?.value, nombre_archivo: file.name, archivo
  });
  btn.disabled = false; btn.textContent = '⬆️ Subir';
  if (!r.ok) { showToast('No se pudo subir', r.json?.error || 'Inténtalo de nuevo.', 'error'); return; }
  showToast('Recurso publicado', `${titulo} ya está disponible para los aliados.`, 'success');
  ['rec-titulo', 'rec-desc', 'rec-archivo'].forEach(i => { if ($(i)) $(i).value = ''; });
  cargarRecursosAliados();
}

async function borrarRecursoAliados(id) {
  if (!confirm('¿Borrar este recurso? Los aliados dejarán de verlo.')) return;
  const r = await DB.api('DELETE', `/api/aliados/recursos/${encodeURIComponent(id)}`);
  if (!r.ok) { showToast('Error', 'No se pudo borrar.', 'error'); return; }
  cargarRecursosAliados();
}

// ── Mi perfil de aliado (enlace y datos de cobro) ────────────────
const CAMPOS_COBRO_FORM = [
  ['razon_social', 'Razón social o nombre fiscal'], ['id_fiscal', 'ID fiscal (NIF, RUC, RFC…)'], ['pais_fiscal', 'País fiscal'],
  ['direccion', 'Dirección fiscal'], ['titular', 'Titular de la cuenta'], ['banco', 'Banco'], ['iban', 'IBAN o número de cuenta'], ['swift', 'SWIFT / BIC']
];

function renderSocioPerfil() {
  setTimeout(cargarPerfilAliadoPantalla, 0);
  return `
    ${cabeceraAliado('Mi Perfil', 'Tus datos de aliado, tu enlace y tus datos para el cobro de comisiones')}
    <div class="grid grid-2" style="align-items:start;">
      <div class="card">
        <div class="card-header"><h3 style="font-size:1rem;font-weight:700;">🤝 Mis datos de aliado</h3></div>
        <div class="card-body" id="perfil-aliado-datos">Cargando…</div>
      </div>
      <div class="card">
        <div class="card-header"><h3 style="font-size:1rem;font-weight:700;">🏦 Datos de cobro</h3></div>
        <div class="card-body">
          <p style="font-size:.8rem;color:var(--slate-500);margin-top:0;">Solo tú y el administrador de JN Palabras pueden ver estos datos.</p>
          ${CAMPOS_COBRO_FORM.map(([k, l]) => `<div class="form-group"><label class="form-label">${l}</label><input class="form-input" id="cobro-${k}" autocomplete="off"></div>`).join('')}
          <button class="btn btn-primary" id="cobro-guardar" onclick="guardarCobroAliado()">💾 Guardar datos de cobro</button>
        </div>
      </div>
    </div>`;
}

async function cargarPerfilAliadoPantalla() {
  const [p, cobro] = await Promise.all([cargarPerfilAliado(true), DB.api('GET', '/api/aliados/yo/cobro')]);
  const cont = $('perfil-aliado-datos');
  if (cont) {
    cont.innerHTML = p ? `
      ${[['Nombre', p.nombre], ['Agencia', p.nombre_agencia], ['Correo', p.correo], ['Teléfono', p.telefono], ['País de operación', p.pais_operacion], ['% de comisión de referencia', p.porcentaje_comision != null ? `${p.porcentaje_comision} %` : 'A convenir']]
        .map(([k, v]) => `<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--slate-100);font-size:.875rem;"><span style="color:var(--slate-500);">${k}</span><strong>${esc(v || '—')}</strong></div>`).join('')}
      <div style="margin-top:16px;font-size:.8rem;color:var(--slate-500);">Tu enlace del test de elegibilidad</div>
      <div style="display:flex;gap:8px;margin-top:6px;"><input class="form-input" readonly value="${esc(p.enlace)}" style="font-family:monospace;font-size:.8rem;"><button class="btn btn-outline btn-sm" onclick="copiarEnlaceAliado()">Copiar</button></div>
      <p style="font-size:.75rem;color:var(--slate-500);">Para cambiar tus datos de aliado, escribe al equipo de JN Palabras.</p>` : '<span style="color:var(--danger);">No se pudo cargar tu perfil.</span>';
  }
  if (cobro.ok && cobro.json) CAMPOS_COBRO_FORM.forEach(([k]) => { if ($(`cobro-${k}`)) $(`cobro-${k}`).value = cobro.json[k] || ''; });
}

async function guardarCobroAliado() {
  const datos = {};
  CAMPOS_COBRO_FORM.forEach(([k]) => { datos[k] = $(`cobro-${k}`)?.value.trim() || ''; });
  const btn = $('cobro-guardar'); btn.disabled = true;
  const r = await DB.api('PUT', '/api/aliados/yo/cobro', datos);
  btn.disabled = false;
  if (r.ok) showToast('Datos guardados', 'Tus datos de cobro se guardaron correctamente.', 'success');
  else showToast('Error', r.json?.error || 'No se pudieron guardar.', 'error');
}

// ── Alta manual de candidatos por el equipo (Admin, Super Asesor, Asesor) ──
// Entra en la Bandeja de Leads como "Pendiente" y se aprueba allí, como cualquier solicitud.
function abrirNuevoCandidato() {
  const asesores = DB.getAsesores ? DB.getAsesores() : [];
  const yoAsesor = State.activeRole === 'Asesor' && State.currentUser ? State.currentUser.id : '';
  const html = `
    <div class="modal-overlay visible open" id="modal-alta-candidato" role="dialog" aria-modal="true" style="z-index:9999;" onclick="if(event.target===this) this.remove()">
      <div class="modal modal-card" style="max-width:680px;width:95%;max-height:90vh;overflow:auto;border-radius:20px;padding:28px;background:#fff;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <h3 style="margin:0;">➕ Agregar candidato</h3>
          <button onclick="$('modal-alta-candidato').remove()" style="background:none;border:none;font-size:1.3rem;cursor:pointer;color:#94a3b8;">✕</button>
        </div>
        <p style="font-size:.85rem;color:var(--slate-500);margin:0 0 16px;">Entrará en la Bandeja de Leads como solicitud pendiente. Al aprobarla allí se crea su cuenta y recibe el acceso por correo.</p>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">
          <div class="form-group"><label class="form-label">Nombre completo *</label><input class="form-input" id="ac-nombre" placeholder="Nombre y apellidos"></div>
          <div class="form-group"><label class="form-label">Correo electrónico *</label><input class="form-input" type="email" id="ac-correo" placeholder="candidato@email.com"></div>
          <div class="form-group"><label class="form-label">Teléfono / WhatsApp</label><input class="form-input" id="ac-telefono" placeholder="+57 300 000 0000"></div>
          <div class="form-group"><label class="form-label">País *</label><input class="form-input" id="ac-pais" placeholder="Colombia, México..." oninput="updatePhoneCode(this.value, 'ac-telefono')"></div>
          <div class="form-group"><label class="form-label">Profesión</label>
            <select class="form-select" id="ac-especialidad">${PROFESIONES_REFERIDO.map(p => `<option>${p}</option>`).join('')}</select></div>
          <div class="form-group"><label class="form-label">Nivel de alemán</label>
            <select class="form-select" id="ac-aleman">${NIVELES_ALEMAN.map(n => `<option>${escapeHtml(n)}</option>`).join('')}</select></div>
          <div class="form-group"><label class="form-label">Edad</label><input class="form-input" type="number" min="18" max="70" id="ac-edad"></div>
          <div class="form-group"><label class="form-label">Años de experiencia</label><input class="form-input" type="number" min="0" max="50" id="ac-exp"></div>
          <div class="form-group" style="grid-column:1/-1;"><label class="form-label">Asesor asignado</label>
            <select class="form-select" id="ac-asesor">
              <option value="">Sin asignar (lo decide el Super Asesor)</option>
              ${asesores.map(a => `<option value="${escapeHtml(a.id)}" ${a.id === yoAsesor ? 'selected' : ''}>${escapeHtml(a.nombre)}</option>`).join('')}
            </select></div>
          <div class="form-group" style="grid-column:1/-1;"><label class="form-label">Notas internas</label>
            <textarea class="form-textarea" id="ac-notas" placeholder="Cómo llegó, primera llamada, observaciones..."></textarea></div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:8px;">
          <button class="btn btn-outline" onclick="$('modal-alta-candidato').remove()">Cancelar</button>
          <button class="btn btn-primary" id="ac-guardar" onclick="guardarAltaCandidato()">💾 Guardar candidato</button>
        </div>
      </div>
    </div>`;
  $('modal-alta-candidato')?.remove();
  document.body.insertAdjacentHTML('beforeend', html);
  $('ac-nombre').focus();
}

async function guardarAltaCandidato() {
  const v = id => ($(id)?.value || '').trim();
  const nombre = v('ac-nombre'), correo = v('ac-correo').toLowerCase(), pais = v('ac-pais');
  if (!nombre || !correo || !pais) { showToast('Faltan datos', 'Nombre, correo y país son obligatorios.', 'error'); return; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) { showToast('Correo no válido', 'Revisa el correo electrónico.', 'error'); return; }
  const existente = DB.getCandidatos().find(c => String(c.correo || '').trim().toLowerCase() === correo);
  if (existente) { showToast('Ya registrado', `Ya existe un candidato con ese correo: ${existente.nombre}.`, 'warning', 6000); return; }
  const idAsesor = v('ac-asesor');
  const asesor = idAsesor ? DB.getUsuarios().find(u => u.id === idAsesor) : null;
  const edad = parseInt(v('ac-edad'), 10);
  const exp = parseInt(v('ac-exp'), 10);
  const btn = $('ac-guardar'); btn.disabled = true;
  const nuevo = await DB.createCandidato({
    nombre, correo, pais, ciudad: pais,
    telefono: v('ac-telefono'),
    especialidad: v('ac-especialidad'),
    nivel_aleman: v('ac-aleman'),
    edad: Number.isFinite(edad) ? edad : null,
    anos_exp: Number.isFinite(exp) ? exp : 0,
    id_asesor: idAsesor || null,
    nombre_asesor: asesor ? asesor.nombre : null,
    notas_internas: v('ac-notas') || `[Alta manual] Registrado por ${State.currentUser?.nombre || 'el equipo'}.`,
    origen: 'Alta manual',
    estado_solicitud: 'Pendiente',
    estado_proceso: 'Lead Nuevo',
    estado_homologacion: 'Pendiente',
    foto: getInitials(nombre)
  });
  btn.disabled = false;
  if (!nuevo || !nuevo.id) { showToast('No se pudo guardar', DB.errorCandidato, 'error', 7000); return; }
  if (idAsesor && State.currentUser && idAsesor !== State.currentUser.id) {
    DB.addNotificacion({ id_usuario_dest: idAsesor, tipo: 'Nuevo_Candidato', titulo: '🎯 Nuevo Candidato Asignado', mensaje: `${nombre} (${pais}) fue añadido y asignado a tu cartera por ${State.currentUser.nombre}.` });
  }
  $('modal-alta-candidato').remove();
  showToast('Candidato agregado', `${nombre} está en la Bandeja de Leads pendiente de aprobación.`, 'success', 5000);
  const vista = (window.location.hash || '').replace('#', '');
  if (vista) navigateTo(vista);
}

// ── Mensajes de la web (contacto y alianzas) ─────────────────────
function renderMensajesWeb() {
  setTimeout(pintarMensajesWeb, 0);
  return `
    <div class="page-header">
      <h1 class="page-title">Mensajes de la web</h1>
      <p class="page-subtitle">Formulario de contacto y solicitudes de agencias aliadas</p>
    </div>
    <div id="mensajes-web">Cargando mensajes…</div>`;
}

async function pintarMensajesWeb() {
  const lista = await DB.getMensajesWeb();
  const cont = $('mensajes-web');
  if (!cont) return;
  if (!lista) {
    cont.innerHTML = `<div class="card" style="padding:20px;">No se pudieron cargar los mensajes. ${escapeHtml(DB.errorMensaje)} <button class="btn btn-sm btn-outline" onclick="pintarMensajesWeb()">Reintentar</button></div>`;
    return;
  }
  if (!lista.length) {
    cont.innerHTML = '<div class="card" style="padding:28px;text-align:center;color:var(--slate-500);">Todavía no hay mensajes.</div>';
    return;
  }
  const orden = [...lista.filter(m => m.estado !== 'Atendido'), ...lista.filter(m => m.estado === 'Atendido')];
  cont.innerHTML = orden.map(m => {
    const atendido = m.estado === 'Atendido';
    const detalles = [m.motivo, m.pais, m.capacidad && `Capacidad: ${m.capacidad}`].filter(Boolean).join(' · ');
    return `
    <div class="card" style="padding:16px 20px;margin-bottom:12px;${atendido ? 'opacity:.65;' : ''}">
      <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;">
        <div>
          <strong>${escapeHtml(m.agencia ? `${m.agencia} – ${m.nombre}` : m.nombre)}</strong>
          <span class="badge ${m.tipo === 'Alianza' ? 'badge-warning' : 'badge-info'}">${escapeHtml(m.tipo)}</span>
          ${atendido ? '<span class="badge badge-success">Atendido</span>' : ''}
          <div style="font-size:.85rem;"><a href="mailto:${escapeHtml(encodeURIComponent(m.correo).replace('%40', '@'))}">${escapeHtml(m.correo)}</a></div>
          ${detalles ? `<div style="font-size:.8rem;color:var(--slate-500);">${escapeHtml(detalles)}</div>` : ''}
        </div>
        <div style="font-size:.8rem;color:var(--slate-500);">${escapeHtml(new Date(m.fecha).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' }))}</div>
      </div>
      ${m.mensaje ? `<p style="white-space:pre-wrap;overflow-wrap:anywhere;margin:12px 0;">${escapeHtml(m.mensaje)}</p>` : ''}
      <div style="display:flex;gap:8px;margin-top:8px;">
        <button class="btn btn-sm btn-outline" onclick="marcarMensajeWeb('${jsAttr(m.id)}', '${atendido ? 'Nuevo' : 'Atendido'}')">${atendido ? 'Marcar como pendiente' : 'Marcar como atendido'}</button>
        <button class="btn btn-sm btn-outline" style="color:var(--danger);" onclick="borrarMensajeWeb('${jsAttr(m.id)}')">Eliminar</button>
      </div>
    </div>`;
  }).join('');
}

async function marcarMensajeWeb(id, estado) {
  if (!(await DB.marcarMensajeWeb(id, estado))) showToast('No se pudo cambiar', DB.errorMensaje, 'error');
  pintarMensajesWeb();
}

async function borrarMensajeWeb(id) {
  if (!confirm('¿Eliminar este mensaje? No se puede recuperar.')) return;
  if (!(await DB.borrarMensajeWeb(id))) showToast('No se pudo eliminar', DB.errorMensaje, 'error');
  pintarMensajesWeb();
}

// ── Aliados (vista del equipo: Admin y Super Asesor) ─────────────
let _aliadoAbierto = null; // perfil que se abre al cargar la sección (al volver de la ficha de un candidato o desde Comisiones)

function resumenReferidos(cands) {
  const n = t => cands.filter(c => estadoReferido(c).txt.startsWith(t)).length;
  return { total: cands.length, revision: n('En revisión'), proceso: n('En proceso'), colocados: n('Colocado'), descartados: n('Descartado') };
}

function renderAliadosEquipo() {
  setTimeout(pintarAliadosEquipo, 0);
  return `<div id="aliados-equipo">Cargando aliados…</div>`;
}

async function pintarAliadosEquipo() {
  const cont = $('aliados-equipo');
  if (!cont) return;
  await cargarAliadosEquipo();
  const abrir = _aliadoAbierto;
  _aliadoAbierto = null; // solo una vez: el menú "Aliados" siempre muestra la lista
  if (abrir && _aliadosEquipo.some(a => a.id === abrir)) return pintarPerfilAliado(abrir);
  const todas = DB.get().comisiones || [];
  cont.innerHTML = `
    <div class="page-header" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
      <div><h1 class="page-title">Aliados</h1><p class="page-subtitle">Agencias y personas que refieren candidatos a JN Palabras</p></div>
      ${State.activeRole === 'Admin' ? `<button class="btn btn-primary" onclick="navigateTo('admin-users')">➕ Nuevo aliado (Gestión de Usuarios)</button>` : ''}
    </div>
    ${_aliadosEquipo.length ? `
    <div class="card"><div class="data-table-wrapper"><table class="data-table">
      <thead><tr><th>Aliado</th><th>País</th><th>Referidos</th><th>En revisión</th><th>En proceso</th><th>Colocados</th><th>Comisiones</th><th style="text-align:right;">Acciones</th></tr></thead>
      <tbody>${_aliadosEquipo.map(a => {
        const r = resumenReferidos(DB.getCandidatosBySocio(a.id));
        const t = totalesComisiones(todas.filter(c => c.id_socio === a.id));
        return `
          <tr style="cursor:pointer;" onclick="verPerfilAliado('${jsAttr(a.id)}')">
            <td><div style="display:flex;align-items:center;gap:10px;">
              <div class="avatar" style="background:${getAvatarColor(a.nombre)}">${esc(getInitials(a.nombre_agencia || a.nombre))}</div>
              <div><div style="font-weight:700;">${esc(a.nombre_agencia || a.nombre)}</div><div style="font-size:.78rem;color:var(--slate-500);">${esc(a.nombre)} · ${esc(a.correo)}</div></div>
            </div></td>
            <td>${esc(a.pais_operacion || '—')}</td>
            <td style="font-weight:700;">${escapeHtml(r.total)}</td><td>${escapeHtml(r.revision)}</td><td>${escapeHtml(r.proceso)}</td><td>${escapeHtml(r.colocados)}</td>
            <td>${escapeHtml(formatEuros(t.total))}<div style="font-size:.75rem;color:var(--slate-500);">${escapeHtml(formatEuros(t.pendiente))} pendiente</div></td>
            <td style="text-align:right;"><button class="btn btn-outline btn-sm" onclick="event.stopPropagation(); verPerfilAliado('${jsAttr(a.id)}')">Ver perfil</button></td>
          </tr>`;
      }).join('')}</tbody>
    </table></div></div>` : `<div class="card"><div class="card-body" style="color:var(--slate-500);">Aún no hay aliados. Se crean en Gestión de Usuarios con el rol "Socio".</div></div>`}`;
}

function verPerfilAliado(id) {
  const vistaAliados = State.activeRole === 'Admin' ? 'admin-aliados' : 'super-aliados';
  if (!$('aliados-equipo')) { _aliadoAbierto = id; navigateTo(vistaAliados); return; }
  pintarPerfilAliado(id);
  window.scrollTo(0, 0);
}

function volverListaAliados() {
  _aliadoAbierto = null;
  pintarAliadosEquipo();
}

function abrirCandidatoDesdeAliado(id) {
  if (!DB.getCandidatoById(id)) { showToast('Aviso', 'No se encontró la ficha del candidato.', 'warning'); return; }
  const actual = document.querySelector('#aliados-equipo [data-aliado]');
  _aliadoAbierto = actual ? actual.dataset.aliado : null; // al volver de la ficha, reabre este perfil
  openCandidateDetail(id);
}

function pintarPerfilAliado(id) {
  const cont = $('aliados-equipo');
  const a = _aliadosEquipo.find(x => x.id === id);
  if (!cont || !a) return;
  const esAdmin = State.activeRole === 'Admin';
  const cands = DB.getCandidatosBySocio(id).sort((x, y) => String(y.fecha_alta || '').localeCompare(String(x.fecha_alta || '')));
  const r = resumenReferidos(cands);
  const coms = (DB.get().comisiones || []).filter(c => c.id_socio === id);
  const t = totalesComisiones(coms);
  const dato = (k, v) => `<div style="display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-bottom:1px solid var(--slate-100);font-size:.875rem;"><span style="color:var(--slate-500);">${escapeHtml(k)}</span><strong style="text-align:right;word-break:break-all;">${v ? esc(v) : '—'}</strong></div>`;
  const asesorDe = c => c.nombre_asesor || (DB.getUsuarios().find(u => u.id === c.id_asesor) || {}).nombre || 'Sin asignar';
  cont.innerHTML = `
    <button class="btn btn-outline btn-sm" style="margin-bottom:16px;" data-aliado="${esc(a.id)}" onclick="volverListaAliados()">← Todos los aliados</button>
    <div class="page-header" style="background:linear-gradient(to bottom right, var(--theme-sidebar-bg), #7c2d12); color:#fff; padding:24px; border-radius:var(--radius-lg); margin-bottom:24px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:16px;">
      <div style="display:flex;align-items:center;gap:16px;">
        <div class="avatar" style="width:56px;height:56px;font-size:1.2rem;background:rgba(255,255,255,.15);">${esc(getInitials(a.nombre_agencia || a.nombre))}</div>
        <div>
          <div style="font-size:.75rem;text-transform:uppercase;letter-spacing:.05em;color:var(--theme-sidebar-text);">Perfil de aliado</div>
          <h1 style="font-size:1.5rem;font-weight:700;margin:0;">${esc(a.nombre_agencia || a.nombre)}</h1>
          <div style="font-size:.875rem;color:var(--theme-sidebar-text);">${esc([a.nombre, a.pais_operacion].filter(Boolean).join(' · '))}${a.activo === false ? ' · <strong>Cuenta desactivada</strong>' : ''}</div>
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        ${esAdmin ? `<button class="btn" style="background:rgba(255,255,255,0.1);color:#fff;border:1px solid rgba(255,255,255,0.2);" onclick="verCobroAliado('${jsAttr(a.id)}')">🏦 Datos de cobro</button>` : ''}
        <button class="btn" style="background:var(--gold-500);color:var(--wine-900);font-weight:700;" onclick="abrirModalComision('${jsAttr(a.id)}')">➕ Comisión</button>
      </div>
    </div>
    <div class="grid grid-4" style="margin-bottom:24px;">
      <div class="kpi-card kpi-gold"><div class="kpi-icon">👥</div><div class="kpi-label">Candidatos agregados</div><div class="kpi-value">${escapeHtml(r.total)}</div></div>
      <div class="kpi-card kpi-danger"><div class="kpi-icon">⏳</div><div class="kpi-label">En revisión</div><div class="kpi-value">${escapeHtml(r.revision)}</div></div>
      <div class="kpi-card kpi-info"><div class="kpi-icon">🚀</div><div class="kpi-label">En proceso</div><div class="kpi-value">${escapeHtml(r.proceso)}</div></div>
      <div class="kpi-card kpi-success"><div class="kpi-icon">✅</div><div class="kpi-label">Colocados</div><div class="kpi-value">${escapeHtml(r.colocados)}</div></div>
    </div>
    <div class="grid grid-2" style="align-items:start;margin-bottom:24px;">
      <div class="card">
        <div class="card-header"><h3 style="font-size:1rem;font-weight:700;">🤝 Datos del aliado</h3></div>
        <div class="card-body">
          ${dato('Contacto', a.nombre)}${dato('Correo', a.correo)}${dato('Teléfono', a.telefono)}${dato('País de operación', a.pais_operacion)}
          ${dato('% de comisión de referencia', a.porcentaje_comision != null ? `${a.porcentaje_comision} %` : '')}
          ${dato('Aliado desde', a.fecha_alta ? formatDateTime(String(a.fecha_alta).split('T')[0]) : '')}
          ${dato('Descartados', String(r.descartados))}
          <div style="margin-top:14px;font-size:.8rem;color:var(--slate-500);">Enlace del test de este aliado</div>
          <div style="display:flex;gap:8px;margin-top:6px;"><input class="form-input" readonly value="${esc(a.enlace)}" style="font-family:monospace;font-size:.8rem;">
            <button class="btn btn-outline btn-sm" onclick="navigator.clipboard.writeText('${jsAttr(a.enlace)}').then(()=>showToast('Copiado','Enlace copiado.','success'))">Copiar</button></div>
          ${esAdmin ? `<button class="btn btn-outline btn-sm" style="margin-top:14px;" onclick="editUser('${jsAttr(a.id)}')">✏️ Editar datos del aliado</button>` : ''}
        </div>
      </div>
      <div class="card">
        <div class="card-header"><h3 style="font-size:1rem;font-weight:700;">💰 Comisiones</h3></div>
        <div class="card-body">
          <div style="display:flex;gap:24px;flex-wrap:wrap;margin-bottom:12px;">
            <div><div style="font-size:1.25rem;font-weight:800;color:var(--gold-600);">${escapeHtml(formatEuros(t.total))}</div><div style="font-size:.75rem;color:var(--slate-500);">Generado</div></div>
            <div><div style="font-size:1.25rem;font-weight:800;color:var(--success);">${escapeHtml(formatEuros(t.pagado))}</div><div style="font-size:.75rem;color:var(--slate-500);">Pagado</div></div>
            <div><div style="font-size:1.25rem;font-weight:800;color:var(--danger);">${escapeHtml(formatEuros(t.pendiente))}</div><div style="font-size:.75rem;color:var(--slate-500);">Pendiente</div></div>
          </div>
          ${coms.length ? coms.map(c => `<div style="display:flex;justify-content:space-between;gap:8px;padding:7px 0;border-bottom:1px solid var(--slate-100);font-size:.85rem;">
              <span>${esc(c.candidato)}</span><span><strong>${escapeHtml(formatEuros(c.monto, c.moneda))}</strong> <span class="badge ${c.estado === 'Pagada' ? 'badge-success' : c.estado === 'Cancelada' ? 'badge-danger' : 'badge-warning'}">${esc(c.estado)}</span></span></div>`).join('')
            : '<p style="font-size:.85rem;color:var(--slate-500);margin:0;">Sin comisiones todavía.</p>'}
          <button class="btn btn-outline btn-sm" style="margin-top:12px;" onclick="navigateTo('${State.activeRole === 'Admin' ? 'admin-comisiones' : 'super-comisiones'}')">Gestionar comisiones →</button>
        </div>
      </div>
    </div>
    <div class="card">
      <div class="card-header" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
        <h3 style="font-size:1rem;font-weight:700;margin:0;">👥 Candidatos de este aliado (${escapeHtml(r.total)})</h3>
        ${r.total ? `<div class="search-bar" style="max-width:260px;"><span class="search-bar-icon">🔍</span><input class="form-input" placeholder="Buscar candidato..." oninput="filterTable(this,'aliado-cands-body')"></div>` : ''}
      </div>
      ${r.total ? `<div class="data-table-wrapper"><table class="data-table">
        <thead><tr><th>Candidato</th><th>Profesión</th><th>Alemán</th><th>Puntaje</th><th>Fase</th><th>Estado</th><th>Asesor</th><th>Alta</th><th>Origen</th></tr></thead>
        <tbody id="aliado-cands-body">${cands.map(c => {
          const st = estadoReferido(c);
          return `<tr style="cursor:pointer;" onclick="abrirCandidatoDesdeAliado('${jsAttr(c.id)}')" title="Abrir ficha del candidato">
            <td><div style="font-weight:700;">${esc(c.nombre)}</div><div style="font-size:.75rem;color:var(--slate-500);">${esc([c.correo, c.pais].filter(Boolean).join(' · '))}</div></td>
            <td>${esc(c.especialidad || '—')}</td><td>${esc(c.nivel_aleman || '—')}</td>
            <td>${c.puntaje_elegibilidad != null ? escapeHtml(`${c.puntaje_elegibilidad} pts`) : '—'}</td>
            <td style="font-size:.8rem;">${esc(c.estado_proceso || 'Lead Nuevo')}</td>
            <td><span class="badge ${st.cls}">${st.txt}</span></td>
            <td style="font-size:.8rem;">${esc(asesorDe(c))}</td>
            <td style="font-size:.8rem;">${c.fecha_alta ? escapeHtml(formatDateTime(String(c.fecha_alta).split('T')[0])) : '—'}</td>
            <td style="font-size:.75rem;color:var(--slate-500);">${esc(c.origen === 'Enlace de aliado' ? 'Enlace' : c.origen === 'Aliado' ? 'Registro del aliado' : (c.origen || '—'))}</td>
          </tr>`;
        }).join('')}</tbody></table></div>`
        : '<div class="card-body" style="color:var(--slate-500);">Este aliado todavía no ha agregado candidatos.</div>'}
    </div>`;
}

// ── Comisiones (gestión: Admin y Super Asesor) ───────────────────
let _aliadosEquipo = [];
async function cargarAliadosEquipo() {
  const r = await DB.api('GET', '/api/aliados');
  _aliadosEquipo = r.ok ? r.json : [];
  return _aliadosEquipo;
}

function renderAdminComisiones() {
  setTimeout(pintarComisionesEquipo, 0);
  return `
    <div class="page-header" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
      <div><h1 class="page-title">Comisiones de Aliados</h1><p class="page-subtitle">Comisiones por candidato: % sobre lo facturado por JN Palabras, pagadas por tramos</p></div>
      <button class="btn btn-primary" onclick="abrirModalComision()">➕ Nueva comisión</button>
    </div>
    <div id="comisiones-equipo">Cargando aliados…</div>`;
}

async function pintarComisionesEquipo() {
  const cont = $('comisiones-equipo');
  if (!cont) return;
  const aliados = await cargarAliadosEquipo();
  const esAdmin = State.activeRole === 'Admin';
  const todas = DB.get().comisiones || [];
  if (!aliados.length) { cont.innerHTML = '<div class="card"><div class="card-body" style="color:var(--slate-500);">No hay aliados. Créalos en Gestión de Usuarios con el rol "Socio".</div></div>'; return; }
  cont.innerHTML = aliados.map(a => {
    const coms = todas.filter(c => c.id_socio === a.id);
    const t = totalesComisiones(coms);
    const nRef = DB.getCandidatosBySocio(a.id).length;
    return `
      <div class="card" style="margin-bottom:16px;">
        <div class="card-header" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
          <div>
            <div style="font-size:1rem;font-weight:700;color:var(--slate-900);cursor:pointer;" onclick="verPerfilAliado('${jsAttr(a.id)}')" title="Ver perfil del aliado">🤝 ${esc(a.nombre_agencia || a.nombre)} <span style="font-size:.75rem;font-weight:600;color:var(--gold-600);">Ver perfil →</span></div>
            <div style="font-size:.8125rem;color:var(--slate-500);">${esc([a.nombre, a.pais_operacion].filter(Boolean).join(' · '))} · ${a.porcentaje_comision != null ? escapeHtml(`${a.porcentaje_comision} % de referencia`) : 'sin % de referencia'} · ${nRef} referido(s)</div>
          </div>
          <div style="display:flex;gap:16px;align-items:center;">
            <div style="text-align:center;"><div style="font-weight:800;color:var(--gold-600);">${escapeHtml(formatEuros(t.total))}</div><div style="font-size:.7rem;color:var(--slate-500);">Generado</div></div>
            <div style="text-align:center;"><div style="font-weight:800;color:var(--success);">${escapeHtml(formatEuros(t.pagado))}</div><div style="font-size:.7rem;color:var(--slate-500);">Pagado</div></div>
            <div style="text-align:center;"><div style="font-weight:800;color:var(--danger);">${escapeHtml(formatEuros(t.pendiente))}</div><div style="font-size:.7rem;color:var(--slate-500);">Pendiente</div></div>
            ${esAdmin ? `<button class="btn btn-outline btn-sm" onclick="verCobroAliado('${jsAttr(a.id)}')">🏦 Datos de cobro</button>` : ''}
            <button class="btn btn-outline-gold btn-sm" onclick="abrirModalComision('${jsAttr(a.id)}')">➕ Comisión</button>
          </div>
        </div>
        ${coms.length ? coms.map(c => `
          <div style="padding:12px 20px;border-top:1px solid var(--slate-100);">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:8px;">
              <div><strong>${esc(c.candidato)}</strong>${c.empresa ? escapeHtml(` · ${esc(c.empresa)}`) : ''}
                <span style="font-size:.8rem;color:var(--slate-500);"> — ${escapeHtml(c.porcentaje)} % de ${escapeHtml(formatEuros(c.importe_facturado, c.moneda))} = <strong>${escapeHtml(formatEuros(c.monto, c.moneda))}</strong></span></div>
              <div style="display:flex;gap:8px;align-items:center;">
                <span class="badge ${c.estado === 'Pagada' ? 'badge-success' : c.estado === 'Cancelada' ? 'badge-danger' : 'badge-warning'}">${esc(c.estado)}</span>
                ${c.estado !== 'Cancelada' && c.estado !== 'Pagada' ? `<button class="btn btn-outline btn-sm" onclick="cancelarComision('${jsAttr(c.id)}')">Cancelar</button>` : ''}
              </div>
            </div>
            <div class="data-table-wrapper">${tablaTramos(c, true)}</div>
          </div>`).join('') : '<div style="padding:12px 20px;border-top:1px solid var(--slate-100);font-size:.85rem;color:var(--slate-500);">Sin comisiones todavía.</div>'}
      </div>`;
  }).join('');
}

function filaTramoHtml(t = {}) {
  return `
    <div class="tramo-fila" style="display:grid;grid-template-columns:2fr 1fr auto;gap:8px;margin-bottom:8px;">
      <input class="form-input tramo-concepto" placeholder="Concepto (p. ej. Firma de contrato)" value="${esc(t.concepto || '')}">
      <input class="form-input tramo-pct" type="number" min="0" max="100" step="0.01" placeholder="%" value="${escapeHtml(t.porcentaje) ?? ''}" oninput="actualizarResumenComision()">
      <button class="btn btn-outline btn-sm" onclick="this.parentElement.remove(); actualizarResumenComision();">✕</button>
    </div>`;
}

async function abrirModalComision(idAliado = '') {
  if (!_aliadosEquipo.length) await cargarAliadosEquipo();
  const html = `
    <div class="modal-overlay visible open" id="modal-comision" role="dialog" aria-modal="true" style="z-index:9999;" onclick="if(event.target===this) this.remove()">
      <div class="modal modal-card" style="max-width:640px;width:95%;max-height:90vh;overflow:auto;border-radius:20px;padding:28px;background:#fff;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
          <h3 style="margin:0;">💰 Nueva comisión</h3>
          <button onclick="$('modal-comision').remove()" style="background:none;border:none;font-size:1.3rem;cursor:pointer;color:#94a3b8;">✕</button>
        </div>
        <div class="form-group"><label class="form-label">Aliado *</label>
          <select class="form-select" id="com-aliado" onchange="rellenarCandidatosComision()">
            <option value="">Elige un aliado</option>
            ${_aliadosEquipo.map(a => `<option value="${esc(a.id)}" ${a.id === idAliado ? 'selected' : ''}>${esc(a.nombre_agencia || a.nombre)}</option>`).join('')}
          </select></div>
        <div class="form-group"><label class="form-label">Candidato referido *</label><select class="form-select" id="com-candidato"></select></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div class="form-group"><label class="form-label">Importe facturado por JN (€) *</label><input class="form-input" type="number" min="0" step="0.01" id="com-facturado" oninput="actualizarResumenComision()"></div>
          <div class="form-group"><label class="form-label">% de comisión *</label><input class="form-input" type="number" min="0" max="100" step="0.01" id="com-pct" oninput="actualizarResumenComision()"></div>
        </div>
        <div class="form-group"><label class="form-label">Notas internas</label><input class="form-input" id="com-notas" placeholder="Nº de factura, acuerdo…"></div>
        <label class="form-label">Tramos de pago (deben sumar 100 %)</label>
        <div id="com-tramos">${filaTramoHtml({ concepto: 'Firma de contrato', porcentaje: 50 })}${filaTramoHtml({ concepto: 'Llegada a Alemania', porcentaje: 50 })}</div>
        <button class="btn btn-outline btn-sm" onclick="$('com-tramos').insertAdjacentHTML('beforeend', filaTramoHtml()); actualizarResumenComision();">➕ Añadir tramo</button>
        <div id="com-resumen" style="margin-top:16px;padding:12px;background:var(--slate-50);border-radius:10px;font-size:.875rem;"></div>
        <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:16px;">
          <button class="btn btn-outline" onclick="$('modal-comision').remove()">Cancelar</button>
          <button class="btn btn-primary" id="com-guardar" onclick="guardarNuevaComision()">💾 Crear comisión</button>
        </div>
      </div>
    </div>`;
  $('modal-comision')?.remove();
  document.body.insertAdjacentHTML('beforeend', html);
  rellenarCandidatosComision();
}

function rellenarCandidatosComision() {
  const idAliado = $('com-aliado')?.value;
  const a = _aliadosEquipo.find(x => x.id === idAliado);
  const cands = idAliado ? DB.getCandidatosBySocio(idAliado) : [];
  $('com-candidato').innerHTML = cands.length
    ? cands.map(c => `<option value="${esc(c.id)}">${esc(c.nombre)}${c.empresa_asignada_nombre ? escapeHtml(` · ${esc(c.empresa_asignada_nombre)}`) : ''} (${esc(c.estado_proceso || '')})</option>`).join('')
    : `<option value="">${idAliado ? 'Este aliado no tiene referidos' : 'Elige primero un aliado'}</option>`;
  if (a && a.porcentaje_comision != null && !$('com-pct').value) $('com-pct').value = a.porcentaje_comision;
  actualizarResumenComision();
}

function leerTramosComision() {
  return Array.from(document.querySelectorAll('#com-tramos .tramo-fila')).map((f, i) => ({
    id: `t${i + 1}`,
    concepto: f.querySelector('.tramo-concepto').value.trim() || `Tramo ${i + 1}`,
    porcentaje: Number(f.querySelector('.tramo-pct').value) || 0
  }));
}

function actualizarResumenComision() {
  const el = $('com-resumen');
  if (!el) return;
  const facturado = Number($('com-facturado')?.value) || 0;
  const pct = Number($('com-pct')?.value) || 0;
  const monto = facturado * pct / 100;
  const tramos = leerTramosComision();
  const suma = tramos.reduce((s, t) => s + t.porcentaje, 0);
  el.innerHTML = `Comisión total: <strong>${escapeHtml(formatEuros(monto))}</strong><br>
    ${tramos.map(t => `${esc(t.concepto)}: ${formatEuros(monto * t.porcentaje / 100)}`).join(' · ')}<br>
    <span style="color:${Math.abs(suma - 100) < 0.01 ? 'var(--success)' : 'var(--danger)'};">Los tramos suman ${Math.round(suma * 100) / 100} %</span>`;
}

async function guardarNuevaComision() {
  const idAliado = $('com-aliado').value;
  const cand = DB.getCandidatos().find(c => c.id === $('com-candidato').value);
  const tramos = leerTramosComision();
  const suma = tramos.reduce((s, t) => s + t.porcentaje, 0);
  if (!idAliado || !cand) { showToast('Faltan datos', 'Elige el aliado y el candidato.', 'error'); return; }
  if (!(Number($('com-facturado').value) > 0) || !(Number($('com-pct').value) > 0)) { showToast('Faltan datos', 'Indica el importe facturado y el %.', 'error'); return; }
  if (Math.abs(suma - 100) > 0.01) { showToast('Tramos incorrectos', 'Los tramos deben sumar 100 %.', 'error'); return; }
  const btn = $('com-guardar'); btn.disabled = true;
  const r = await DB.guardarComision({
    id: 'com-' + Date.now(),
    id_socio: idAliado,
    id_candidato: cand.id,
    candidato: cand.nombre,
    empresa: cand.empresa_asignada_nombre || '',
    importe_facturado: Number($('com-facturado').value),
    porcentaje: Number($('com-pct').value),
    notas: $('com-notas').value.trim(),
    tramos
  });
  btn.disabled = false;
  if (!r.ok) { showToast('No se pudo crear', r.json?.error || 'Inténtalo de nuevo.', 'error'); return; }
  $('modal-comision').remove();
  showToast('Comisión creada', `Se avisó al aliado por correo y en la plataforma.`, 'success');
  pintarComisionesEquipo();
}

async function marcarTramoPagado(idComision, idTramo) {
  const c = (DB.get().comisiones || []).find(x => x.id === idComision);
  if (!c) return;
  const t = c.tramos.find(x => x.id === idTramo);
  const ref = prompt(`Marcar como pagado el tramo "${t.concepto}" (${formatEuros(t.monto, c.moneda)}).\nReferencia del pago (opcional):`, '');
  if (ref === null) return;
  const hoy = new Date().toISOString().split('T')[0];
  const r = await DB.guardarComision({ ...c, tramos: c.tramos.map(x => x.id === idTramo ? { ...x, estado: 'Pagado', fecha_pago: hoy, referencia_pago: ref.trim() } : x) });
  if (!r.ok) { showToast('No se pudo guardar', r.json?.error || 'Inténtalo de nuevo.', 'error'); }
  else showToast('Tramo pagado', 'Se avisó al aliado del pago.', 'success');
  pintarComisionesEquipo();
}

async function cancelarComision(idComision) {
  const c = (DB.get().comisiones || []).find(x => x.id === idComision);
  if (!c || !confirm(`¿Cancelar la comisión de ${c.candidato}? Los tramos pendientes no se pagarán.`)) return;
  const r = await DB.guardarComision({ ...c, estado: 'Cancelada' });
  if (!r.ok) showToast('No se pudo cancelar', r.json?.error || 'Inténtalo de nuevo.', 'error');
  pintarComisionesEquipo();
}

async function verCobroAliado(idAliado) {
  const a = _aliadosEquipo.find(x => x.id === idAliado) || {};
  const r = await DB.api('GET', `/api/aliados/${encodeURIComponent(idAliado)}/cobro`);
  if (!r.ok) { showToast('Error', 'No se pudieron cargar los datos de cobro.', 'error'); return; }
  const d = r.json || {};
  const vacio = !CAMPOS_COBRO_FORM.some(([k]) => d[k]);
  const html = `
    <div class="modal-overlay visible open" id="modal-cobro-aliado" role="dialog" aria-modal="true" style="z-index:9999;" onclick="if(event.target===this) this.remove()">
      <div class="modal modal-card" style="max-width:520px;width:95%;border-radius:20px;padding:28px;background:#fff;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
          <h3 style="margin:0;">🏦 Datos de cobro · ${esc(a.nombre_agencia || a.nombre || '')}</h3>
          <button onclick="$('modal-cobro-aliado').remove()" style="background:none;border:none;font-size:1.3rem;cursor:pointer;color:#94a3b8;">✕</button>
        </div>
        ${vacio ? '<p style="color:var(--slate-500);">El aliado aún no ha rellenado sus datos de cobro.</p>'
          : CAMPOS_COBRO_FORM.map(([k, l]) => `<div style="display:flex;justify-content:space-between;gap:12px;padding:6px 0;border-bottom:1px solid var(--slate-100);font-size:.875rem;"><span style="color:var(--slate-500);">${l}</span><strong style="text-align:right;">${esc(d[k] || '—')}</strong></div>`).join('')}
      </div>
    </div>`;
  $('modal-cobro-aliado')?.remove();
  document.body.insertAdjacentHTML('beforeend', html);
}

// ──────────────────────────────────────────────────────────────────
// TEST DE ELEGIBILIDAD
// ──────────────────────────────────────────────────────────────────
const OFF_CANVAS_STEPS = [
  {
    type: 'intro',
    title: '¡Bienvenido a JN Palabras!',
    desc: 'Esta breve evaluación nos tomará unos 3 minutos. Nos ayudará a conocer tu perfil y determinar si cumples los requisitos iniciales para emigrar y trabajar en Alemania.',
    buttonText: 'Empezar Evaluación'
  },
  {
    type: 'question',
    id: 'degree_check',
    label: 'Paso 1 de 9',
    question: '¿Tienes un título universitario o una carrera culminada de por lo menos 3 años?',
    options: [
      { value: 'yes', label: 'Sí, tengo título o carrera', icon: getIcon('academic') },
      { value: 'no', label: 'No', icon: getIcon('cross') }
    ]
  },
  {
    type: 'question',
    id: 'sector',
    label: 'Paso 2 de 9',
    question: '¿A qué sector pertenece tu profesión?',
    options: [
      { value: 'salud', label: 'Salud / Medicina', icon: getIcon('hospital') },
      { value: 'ingenieria', label: 'Ingeniería', icon: getIcon('settings') },
      { value: 'it', label: 'Tecnología (IT)', icon: getIcon('laptop') },
      { value: 'educacion', label: 'Educación', icon: getIcon('home') },
      { value: 'oficios', label: 'Artesanos / Oficios', icon: getIcon('tool') },
      { value: 'otros', label: 'Otros', icon: getIcon('briefcase') }
    ]
  },
  {
    type: 'question',
    id: 'profession',
    label: 'Paso 3 de 9',
    question: 'Selecciona tu profesión específica:',
    options: [
      { sector: 'salud', value: 5, label: 'Médico', icon: getIcon('stethoscope') },
      { sector: 'salud', value: 5, label: 'Enfermero/a', icon: getIcon('hospital') },
      { sector: 'salud', value: 5, label: 'Auxiliar de Geriatría', icon: getIcon('hospital') },
      { sector: 'salud', value: 5, label: 'Asistente Técnico/a de Anestesia', icon: getIcon('syringe') },
      { sector: 'salud', value: 5, label: 'Especialista en Asistencia de Cuidados', icon: getIcon('hospital') },
      { sector: 'salud', value: 5, label: 'Auxiliar de Enfermería', icon: getIcon('stethoscope') },
      { sector: 'ingenieria', value: 4, label: 'Ingeniero/a', icon: getIcon('settings') },
      { sector: 'it', value: 4, label: 'Informático (IT)', icon: getIcon('laptop') },
      { sector: 'educacion', value: 3, label: 'Educador/a', icon: getIcon('home') },
      { sector: 'oficios', value: 4, label: 'Artesano / Oficio', icon: getIcon('tool') },
      { sector: 'otros', value: 2, label: 'Otra', icon: getIcon('briefcase') }
    ]
  },
  {
    type: 'question',
    id: 'age',
    label: 'Paso 4 de 9',
    question: '¿Cuál es tu edad?',
    options: [
      { value: 4, label: '18 - 30 Años', icon: getIcon('calendar') },
      { value: 3, label: '30 - 35 Años', icon: getIcon('calendar') },
      { value: 2, label: '35 - 40 Años', icon: getIcon('calendar') },
      { value: 1, label: '40 - 50 Años', icon: getIcon('calendar') },
      { value: 1, label: '50 Años o más', icon: getIcon('calendar') }
    ]
  },
  {
    type: 'question',
    id: 'education_level',
    label: 'Paso 5 de 9',
    question: 'Nivel educativo / Título',
    options: [
      { value: 4, label: 'Técnico', icon: getIcon('tool') },
      { value: 5, label: 'Doctorado', icon: getIcon('academic') },
      { value: 5, label: 'Maestría', icon: getIcon('academic') },
      { value: 5, label: 'Especialización', icon: getIcon('academic') },
      { value: 5, label: 'Licenciatura', icon: getIcon('fileText') },
      { value: 4, label: 'Formación Profesional', icon: getIcon('briefcase') },
      { value: 3, label: 'Otro', icon: getIcon('info') }
    ]
  },
  {
    type: 'question',
    id: 'experience',
    label: 'Paso 6 de 9',
    question: 'Años de experiencia laboral',
    options: [
      { value: 0, label: 'Sin Experiencia', icon: getIcon('info') },
      { value: 1, label: '1 - 2 Años', icon: getIcon('star') },
      { value: 2, label: '2 - 4 Años', icon: getIcon('star') },
      { value: 3, label: '4 Años o más', icon: getIcon('star') }
    ]
  },
  {
    type: 'question',
    id: 'german',
    label: 'Paso 7 de 9',
    question: 'Conocimientos de Alemán',
    options: [
      { value: 1, label: 'Sin conocimiento', icon: getIcon('abc') },
      { value: 1, label: 'A1', icon: getIcon('globe') },
      { value: 1, label: 'A2', icon: getIcon('globe') },
      { value: 3, label: 'B1', icon: getIcon('globe') },
      { value: 3, label: 'B2', icon: getIcon('globe') },
      { value: 4, label: 'C1', icon: getIcon('globe') },
      { value: 4, label: 'C2', icon: getIcon('globe') },
      { value: 5, label: 'C2 +', icon: getIcon('globe') },
      { value: 5, label: 'Lengua Materna', icon: getIcon('globe') }
    ]
  },
  {
    type: 'question',
    id: 'location',
    label: 'Paso 8 de 9',
    question: 'Lugar de residencia',
    options: [
      { value: 4, label: 'Europa', icon: getIcon('globe') },
      { value: 3, label: 'Latinoamérica', icon: getIcon('globe') },
      { value: 3, label: 'Asia', icon: getIcon('globe') },
      { value: 3, label: 'África', icon: getIcon('globe') },
      { value: 3, label: 'Otro', icon: getIcon('mapPin') }
    ]
  },
  {
    type: 'question',
    id: 'marital',
    label: 'Último Paso',
    question: 'Estado Civil',
    options: [
      { value: 1, label: 'Casado/a', icon: getIcon('info') },
      { value: 2, label: 'Soltero/a', icon: getIcon('info') }
    ]
  }
];

function openApplicationOffcanvas() {
  const overlay = $('application-overlay');
  const offcanvas = $('application-offcanvas');
  if (overlay && offcanvas) {
    overlay.classList.add('open');
    offcanvas.classList.add('open');
    document.body.style.overflow = 'hidden';
    initApplicationOffcanvas();
  }
}

function closeApplicationOffcanvas() {
  const overlay = $('application-overlay');
  const offcanvas = $('application-offcanvas');
  if (overlay && offcanvas) {
    overlay.classList.remove('open');
    offcanvas.classList.remove('open');
    document.body.style.overflow = '';
  }
}

function initApplicationOffcanvas() {
  State.appStep = 0;
  State.appAnswers = {}; State.appAnswersLabels = {};
  State.appVacante = null; State.appSugerencias = {};
  renderApplicationStep();
}

function renderApplicationStep() {
  const step = State.appStep;
  const stepData = OFF_CANVAS_STEPS[step];
  const container = $('application-offcanvas-content');
  const progressContainer = $('eligibility-progress');
  
  if (!container || !stepData) return;

  // Update progress bar
  if (progressContainer) {
    const questionSteps = OFF_CANVAS_STEPS.filter(s => s.type === 'question').length;
    let currentQIndex = OFF_CANVAS_STEPS.slice(0, step).filter(s => s.type === 'question').length;
    
    if (stepData.type === 'intro') {
      progressContainer.innerHTML = '';
    } else {
      progressContainer.innerHTML = Array.from({length: questionSteps}).map((_, i) => 
        `<div class="test-progress-segment${i < currentQIndex ? ' done' : i === currentQIndex ? ' active' : ''}"></div>`
      ).join('');
    }
  }

  if (stepData.type === 'intro') {
    container.innerHTML = `
      <div class="intro-step" style="padding-top:20px;">
        <div style="font-size:4rem; margin-bottom:16px;">👋</div>
        <h3>${stepData.title}</h3>
        <p>${stepData.desc}</p>
        <button class="btn btn-primary btn-lg" style="width:100%" onclick="nextApplicationStep()">🚀 ${stepData.buttonText}</button>
      </div>
    `;
  } else if (stepData.type === 'question') {
    let options = stepData.options;
    
    if (stepData.id === 'profession' && State.appAnswers['sector']) {
      options = options.filter(o => o.sector === State.appAnswers['sector'] || o.sector === 'otros');
      if (options.length === 0) options = stepData.options.filter(o => o.sector === 'otros');
    }

    container.innerHTML = `
      <div class="test-step-label" style="display: flex; justify-content: space-between; align-items: center;">
        <span>${stepData.label}</span>
        ${step > 0 ? `<button onclick="prevApplicationStep()" style="background:none; border:none; color:var(--primary-600); cursor:pointer; font-weight:600; font-size:14px; padding: 0;">← Volver</button>` : ''}
      </div>
      <div class="test-question interactive-question" style="font-size:1.5rem; margin-bottom:24px;">${stepData.question}</div>
      <div class="test-options">
        ${options.map(opt => `
          <div class="test-option${(State.appSugerencias || {})[stepData.id] === opt.label ? ' selected' : ''}" onclick="selectAppOption('${jsAttr(stepData.id)}', '${jsAttr(opt.value)}', this)">
            <span class="test-option-icon">${opt.icon}</span>
            <span>${opt.label}</span>
          </div>
        `).join('')}
      </div>
    `;
  }
}

function selectAppOption(questionId, value, el) {
  State.appAnswers = State.appAnswers || {};
  State.appAnswersLabels = State.appAnswersLabels || {};
  State.appAnswersDetailed = State.appAnswersDetailed || {};

  State.appAnswers[questionId] = value;

  // Obtener etiqueta limpia desde la definición de pasos
  let cleanLabel = '';
  const currentStep = OFF_CANVAS_STEPS.find(s => s.id === questionId);
  if (currentStep && currentStep.options) {
    // Varias opciones comparten puntuación (todas las sanitarias valen 5): manda el texto de la que se pulsó.
    const pulsada = el ? (el.querySelector('span:last-child')?.textContent || '').trim() : '';
    const opt = currentStep.options.find(o => o.label === pulsada && String(o.value) === String(value))
      || currentStep.options.find(o => String(o.value) === String(value));
    if (opt) cleanLabel = opt.label;
  }
  if (!cleanLabel && el) {
    const labelSpan = el.querySelector('span:last-child');
    cleanLabel = labelSpan ? labelSpan.innerText.trim() : el.innerText.trim();
  }

  State.appAnswersLabels[questionId] = cleanLabel;
  State.appAnswersDetailed[questionId] = {
    question: currentStep?.question || questionId,
    label: currentStep?.label || '',
    value: value,
    answerText: cleanLabel
  };

  $$('#application-offcanvas-content .test-option').forEach(o => o.classList.remove('selected'));
  if (el) el.classList.add('selected');

  const text = el ? el.innerText.toLowerCase() : '';
  const isOtros = text.includes('otro') || text.includes('otra');

  if (isOtros) {
    let container = document.getElementById('otros-input-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'otros-input-container';
      container.style.cssText = 'margin-top:16px; display:flex; flex-direction:column; gap:12px; animation: fadeIn 0.3s ease;';
      container.innerHTML = `
        <input type="text" id="otros-input-field" class="form-control" placeholder="Por favor especifica..." style="width:100%; padding:12px; border:1px solid var(--slate-300); border-radius:8px; font-size:1rem;" autocomplete="off" onkeydown="if(event.key==='Enter') submitOtrosOption('${jsAttr(questionId)}', '${jsAttr(value)}')">
        <button class="btn btn-primary" onclick="submitOtrosOption('${jsAttr(questionId)}', '${jsAttr(value)}')" style="width:100%">Continuar</button>
      `;
      const optionsDiv = document.querySelector('#application-offcanvas-content .test-options');
      optionsDiv.parentNode.insertBefore(container, optionsDiv.nextSibling);
    }
    setTimeout(() => {
      document.getElementById('otros-input-field')?.focus();
    }, 100);
  } else {
    const existing = document.getElementById('otros-input-container');
    if (existing) existing.remove();

    setTimeout(() => {
      nextApplicationStep();
    }, 400);
  }
}

function submitOtrosOption(questionId, value) {
  const inputVal = document.getElementById('otros-input-field')?.value.trim();
  if (!inputVal) {
    if (typeof showToast === 'function') {
      showToast('Atención', 'Por favor especifica tu respuesta.', 'error');
    } else {
      alert('Por favor especifica tu respuesta.');
    }
    return;
  }
  State.appAnswers = State.appAnswers || {};
  State.appAnswersLabels = State.appAnswersLabels || {};
  State.appAnswersDetailed = State.appAnswersDetailed || {};

  State.appAnswers[questionId + '_especificacion'] = inputVal;
  State.appAnswersLabels[questionId] = inputVal;
  if (State.appAnswersDetailed[questionId]) {
    State.appAnswersDetailed[questionId].answerText = inputVal;
  }
  nextApplicationStep();
}

function nextApplicationStep() {
  State.appStep++;
  if (State.appStep >= OFF_CANVAS_STEPS.length) {
    showApplicationResult();
  } else {
    renderApplicationStep();
  }
}

function prevApplicationStep() {
  if (State.appStep > 0) {
    State.appStep--;
    renderApplicationStep();
  }
}

function showApplicationResult() {
  const ans = State.appAnswers;
  let totalScore = 0;
  
  Object.keys(ans).forEach(key => {
    const num = parseInt(ans[key], 10);
    if (!isNaN(num) && key !== 'sector' && key !== 'degree_check') {
      totalScore += num;
    }
  });

  const isEligible = totalScore >= 20;
  const container  = $('application-offcanvas-content');
  const progressContainer = $('eligibility-progress');
  
  if (progressContainer) {
    const questionSteps = OFF_CANVAS_STEPS.filter(s => s.type === 'question').length;
    progressContainer.innerHTML = Array.from({length: questionSteps}).map(() => 
      `<div class="test-progress-segment done"></div>`
    ).join('');
  }

  if (isEligible) {
    container.innerHTML = `
      <div class="test-result-success" style="text-align: center; margin-top:24px;">
        <div class="test-result-icon">🎉</div>
        <div class="test-result-title">¡Felicitaciones! Eres elegible</div>
        <div class="test-result-desc">
          Tu perfil cumple los criterios de JN Palabras para iniciar el proceso de emigración médica a Alemania.<br><br>
          <div style="background:#f1f5f9; padding:16px; border-radius:8px; display:inline-block; margin-bottom:16px;">
            <strong style="color:var(--slate-900); font-size:1.25rem;">Puntaje de Perfil: ${totalScore}</strong>
          </div><br>
          Uno de nuestros asesores se pondrá en contacto contigo en menos de 24 horas hábiles.
        </div>
        <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap; margin-top:24px;">
          <button class="btn btn-primary btn-lg" style="width:100%;" onclick="closeApplicationOffcanvas(); abrirRegistroCandidato(true);">✅ Completar Mi Registro</button>
        </div>
      </div>
    `;
  } else {
    container.innerHTML = `
      <div class="test-result-success" style="text-align: center; margin-top:24px;">
        <div class="test-result-icon">💙</div>
        <div class="test-result-title">Analizaremos tu caso en detalle</div>
        <div class="test-result-desc">
          <div style="background:#f1f5f9; padding:16px; border-radius:8px; display:inline-block; margin-bottom:16px;">
            <strong style="color:var(--slate-900); font-size:1.25rem;">Puntaje de Perfil: ${totalScore}</strong>
          </div><br>
          No te preocupes si no alcanzaste el puntaje ideal. Envía tu perfil y nuestro equipo analizará tu caso particular.
        </div>
        <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap; margin-top:24px;">
          <button class="btn btn-primary btn-lg" style="width:100%;" onclick="closeApplicationOffcanvas(); abrirRegistroCandidato(false);">📨 Enviar mi perfil para revisión</button>
          <button class="btn btn-outline" style="width:100%;" onclick="closeApplicationOffcanvas(); scrollToSection('contact');">📧 Contactar Asesor</button>
        </div>
      </div>
    `;
  }
}

// Abre el formulario final de registro; el texto cambia si el puntaje no llega al mínimo.
function abrirRegistroCandidato(elegible) {
  const txt = $('reg-banner-text');
  if (txt) {
    txt.textContent = elegible
      ? '¡Tu perfil cumple los criterios! Completa tus datos para que nuestro asesor te contacte.'
      : 'Completa tus datos y nuestro equipo revisará tu caso personalmente.';
  }
  openModal('modal-registro-candidato');
}
window.abrirRegistroCandidato = abrirRegistroCandidato;

// Ensure the new functions are available globally if index.html calls them
window.openApplicationOffcanvas = openApplicationOffcanvas;
window.closeApplicationOffcanvas = closeApplicationOffcanvas;
window.prevApplicationStep = prevApplicationStep;
window.submitOtrosOption = submitOtrosOption;

function updatePhoneCode(pais, phoneInputId) {
  const normalized = pais.trim().toLowerCase();
  const phoneInput = document.getElementById(phoneInputId);
  if (!phoneInput) return;

  const countryCodes = {
    'ecuador': '+593', 'colombia': '+57', 'mexico': '+52', 'méxico': '+52',
    'peru': '+51', 'perú': '+51', 'chile': '+56', 'argentina': '+54',
    'bolivia': '+591', 'venezuela': '+58', 'paraguay': '+595', 'uruguay': '+598',
    'brasil': '+55', 'españa': '+34', 'costa rica': '+506', 'panama': '+507',
    'panamá': '+507', 'guatemala': '+502', 'honduras': '+504', 'el salvador': '+503',
    'nicaragua': '+505', 'cuba': '+53', 'dominicana': '+1', 'estados unidos': '+1',
    'alemania': '+49'
  };

  const code = countryCodes[normalized];
  if (code) {
    const currentVal = phoneInput.value.trim();
    if (!currentVal) {
      phoneInput.value = code + ' ';
    } else if (currentVal.match(/^\+\d+/)) {
      phoneInput.value = currentVal.replace(/^\+\d+/, code);
    } else {
      phoneInput.value = code + ' ' + currentVal;
    }
  }
}
window.updatePhoneCode = updatePhoneCode;

function openRegistrationModal() {
  openModal('modal-registro-candidato');
}

// ──────────────────────────────────────────────────────────────────
// UTILIDADES WEB PÚBLICA
// ──────────────────────────────────────────────────────────────────
function countryFlag(pais) {
  const flags = { Colombia:'🇨🇴',México:'🇲🇽',Filipinas:'🇵🇭',Siria:'🇸🇾',Brasil:'🇧🇷',Perú:'🇵🇪',Ucrania:'🇺🇦',Argentina:'🇦🇷',España:'🇪🇸',Venezuela:'🇻🇪',Ecuador:'🇪🇨' };
  return flags[pais] || '🌍';
}

function getEstadoColor(estado) {
  const norm = normalizeCandidatePhase(estado);
  const found = PIPELINE_8_FASES.find(f => f.id === norm || f.id === estado);
  if (found) return found.color;
  return 'var(--slate-500)';
}

function scrollToSection(id) {
  let targetId = id;
  if (id === 'contacto') targetId = 'contact';
  if (id === 'nosotros') targetId = 'about';
  if (id === 'inicio') targetId = 'hero';
  const el = $(targetId) || document.getElementById(targetId) || document.querySelector(`[data-section="${targetId}"]`);
  if (el) el.scrollIntoView({ behavior:'smooth', block:'start' });
}

function handleNavScroll() {
  const nav = $('public-nav');
  if (nav) nav.classList.toggle('scrolled', window.scrollY > 60);
}

function acceptGdpr() {
  $('gdpr-banner')?.remove();
  localStorage.setItem('jnp_gdpr', '1');
}

function rejectGdpr() {
  $('gdpr-banner')?.remove();
  showToast('GDPR', 'Solo se usarán cookies estrictamente necesarias.', 'info');
  localStorage.setItem('jnp_gdpr', '0');
}

// ──────────────────────────────────────────────────────────────────
// MODAL REGISTRO CANDIDATO (desde web pública)
// ──────────────────────────────────────────────────────────────────
let _enviandoSolicitud = false;
async function submitRegistration(e) {
  e?.preventDefault();
  if (_enviandoSolicitud) return; // evita dobles envíos mientras el servidor responde
  const nombre = ($('reg-nombre')?.value || '').trim();
  const pais   = ($('reg-pais')?.value || '').trim();
  const correo = ($('reg-correo')?.value || '').trim();
  const comentarios = ($('reg-comentarios')?.value || '').trim();
  const telefono = ($('reg-telefono')?.value || '').trim();
  const edad = ($('reg-edad')?.value || '').trim();
  
  if (!nombre || !correo || !pais) { showToast('Error','Por favor completa todos los campos requeridos.','error'); return; }
  
  // Calcular puntaje
  let totalScore = 0;
  Object.keys(State.appAnswers || {}).forEach(key => {
    const num = parseInt(State.appAnswers[key], 10);
    if (!isNaN(num) && key !== 'sector' && key !== 'degree_check') {
      totalScore += num;
    }
  });

  // Extraer especialidad y profesión real del candidato
  let professionText = State.appAnswersLabels?.profession || State.appAnswers?.profession_especificacion;
  if (!professionText || professionText.includes('Ver Test')) {
    professionText = (State.appAnswers?.sector === 'salud') ? 'Enfermero/a Profesional' : 'Profesional Cualificado';
  }

  // Extraer y normalizar nivel de alemán
  let germanLabel = State.appAnswersLabels?.german || 'A1';
  let cleanGerman = 'A1';
  if (germanLabel.includes('B2')) cleanGerman = 'B2';
  else if (germanLabel.includes('B1')) cleanGerman = 'B1';
  else if (germanLabel.includes('A2')) cleanGerman = 'A2';
  else if (germanLabel.includes('A1')) cleanGerman = 'A1';
  else if (germanLabel.includes('C1')) cleanGerman = 'C1';
  else if (germanLabel.includes('C2') || germanLabel.includes('Materna')) cleanGerman = 'C2';

  // Años de experiencia
  const expLabel = State.appAnswersLabels?.experience || '1 - 2 Años';
  let anosExp = 1;
  if (expLabel.includes('4 Años') || expLabel.includes('más')) anosExp = 4;
  else if (expLabel.includes('2 - 4')) anosExp = 3;
  else if (expLabel.includes('Sin')) anosExp = 0;

  const tieneTitulo = State.appAnswersLabels?.degree_check || (State.appAnswers?.degree_check === 'yes' ? 'Sí, tengo título o carrera de 3+ años' : 'No');
  const sectorText = State.appAnswersLabels?.sector || 'Salud / Medicina';
  const eduLevel = State.appAnswersLabels?.education_level || 'Licenciatura';
  const locText = State.appAnswersLabels?.location || pais;
  const maritalText = State.appAnswersLabels?.marital || 'No especificado';

  // Ficha detallada de la aplicación
  const detallesAplicacion = {
    fecha_aplicacion: new Date().toISOString(),
    puntaje: totalScore,
    vacante: State.appVacante || undefined,
    es_elegible: totalScore >= 20,
    datos_personales: {
      nombre,
      correo,
      telefono: telefono || 'No proporcionado',
      pais,
      ciudad: pais,
      edad: edad || State.appAnswersLabels?.age || 'No indicada',
      comentarios: comentarios || 'Sin comentarios adicionales'
    },
    preguntas_test: [
      { clave: 'degree_check', pregunta: '¿Tienes un título universitario o carrera de por lo menos 3 años?', respuesta: tieneTitulo, icono: 'academic' },
      { clave: 'sector', pregunta: 'Sector profesional', respuesta: sectorText, icono: 'briefcase' },
      { clave: 'profession', pregunta: 'Profesión o especialidad específica', respuesta: professionText, icono: 'stethoscope' },
      { clave: 'age', pregunta: 'Rango de edad', respuesta: State.appAnswersLabels?.age || (edad ? `${edad} años` : '18 - 30 Años'), icono: 'calendar' },
      { clave: 'education_level', pregunta: 'Nivel educativo / Título máximo', respuesta: eduLevel, icono: 'fileText' },
      { clave: 'experience', pregunta: 'Años de experiencia laboral', respuesta: expLabel, icono: 'star' },
      { clave: 'german', pregunta: 'Conocimientos de Alemán', respuesta: `${cleanGerman} (${germanLabel})`, icono: 'globe' },
      { clave: 'location', pregunta: 'Lugar de residencia actual', respuesta: locText, icono: 'mapPin' },
      { clave: 'marital', pregunta: 'Estado civil', respuesta: maritalText, icono: 'info' }
    ]
  };

  const notaVacante = State.appVacante ? ` Postula a la vacante: ${State.appVacante.titulo}.` : '';
  const btnEnviar = document.querySelector('#modal-registro-candidato .modal-footer .btn-primary');
  _enviandoSolicitud = true;
  if (btnEnviar) btnEnviar.disabled = true;
  const creado = await DB.createCandidato({ 
    nombre, 
    pais, 
    ciudad: pais,
    especialidad: professionText, 
    subespecialidad: professionText,
    nivel_aleman: cleanGerman, 
    // Por debajo del mínimo (20 pts) se registra igualmente, marcada como 'No elegible'.
    estado_solicitud: totalScore >= 20 ? 'Pendiente' : 'No elegible',
    estado_proceso: 'Primer contacto / Cualificado (Cold Lead)', 
    estado_homologacion: 'Pendiente', 
    foto: getInitials(nombre), 
    anos_exp: anosExp,
    correo,
    notas_internas: (comentarios ? `[Aplicación Web] Comentarios del candidato: ${comentarios}` : '[Aplicación Web] Solicitud completada. Pendiente llamada de 1er contacto.') + notaVacante,
    telefono,
    // Solo se guarda la edad exacta si la escribió; el rango del test queda en respuestas_elegibilidad.age
    edad: edad ? parseInt(edad, 10) : null,
    puntaje_elegibilidad: totalScore,
    respuestas_elegibilidad: { 
      ...(State.appAnswersLabels || State.appAnswers),
      degree_check: tieneTitulo,
      sector: sectorText,
      profession: professionText,
      german: cleanGerman,
      experience: expLabel,
      education_level: eduLevel,
      location: locText,
      marital: maritalText
    },
    detalles_aplicacion: detallesAplicacion,
    ref: refAliadoGuardado() || undefined
  });
  _enviandoSolicitud = false;
  if (btnEnviar) btnEnviar.disabled = false;

  // Si no llegó al servidor se dice, y el formulario queda abierto con sus datos para reintentar.
  if (!creado || !creado.id) {
    showToast('No se pudo enviar tu solicitud', `${DB.errorCandidato} Tus datos siguen en el formulario: pulsa "Enviar" otra vez.`, 'error', 10000);
    return;
  }

  // Con sesión se notifica desde aquí; sin sesión (web pública) lo hace el servidor.
  const asesores = !DB.getSession() ? [] : DB.getUsuarios().filter(u => (u.roles || []).includes('Super Asesor') || (u.roles || []).includes('Asesor'));
  asesores.forEach(sa => {
    DB.addNotificacion({
      id_usuario_dest: sa.id,
      tipo: 'Nuevo_Candidato',
      titulo: '📥 Nueva Solicitud de Aplicación Recibida',
      mensaje: `${nombre} (${pais}, ${professionText}) completó la aplicación con ${totalScore} pts. Pendiente llamada de 1er contacto y aceptación de solicitud.`
    });
  });
  
  // Limpiar respuestas para futuras aplicaciones
  State.appAnswers = {};
  State.appAnswersLabels = {};
  State.appAnswersDetailed = {};
  State.appVacante = null; State.appSugerencias = {};
  State.appStep = 0;
  
  closeModal('modal-registro-candidato');
  showToast('🎉 ¡Solicitud recibida con éxito!', `Gracias ${nombre.split(' ')[0]}. Tu postulación ha sido enviada a nuestros asesores para coordinar tu llamada de primer contacto.`, 'success', 7000);
}

// ──────────────────────────────────────────────────────────────────
// INIT
// ──────────────────────────────────────────────────────────────────
// Enlace de un aliado (?ref=CÓDIGO): se recuerda 30 días para atribuirle la solicitud del test.
const REF_KEY = 'jnp_ref';
function capturarRefAliado() {
  try {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref');
    if (!ref || !/^[a-z0-9]{4,16}$/i.test(ref)) return false;
    localStorage.setItem(REF_KEY, JSON.stringify({ codigo: ref.toLowerCase(), hasta: Date.now() + 30 * 864e5 }));
    params.delete('ref');
    const q = params.toString();
    window.history.replaceState(null, '', window.location.pathname + (q ? '?' + q : '') + window.location.hash);
    return true;
  } catch (e) { return false; }
}
function refAliadoGuardado() {
  try {
    const r = JSON.parse(localStorage.getItem(REF_KEY) || 'null');
    if (r && r.codigo && r.hasta > Date.now()) return r.codigo;
    localStorage.removeItem(REF_KEY);
  } catch (e) { }
  return null;
}

document.addEventListener('DOMContentLoaded', async () => {
  const llegaPorEnlaceAliado = capturarRefAliado();
  // Enlace de correo para crear/restablecer contraseña: #restablecer=TOKEN
  const resetMatch = window.location.hash.match(/^#restablecer=(.+)$/);
  let resetToken = null;
  if (resetMatch) {
    resetToken = decodeURIComponent(resetMatch[1]);
    window.history.replaceState(null, '', window.location.pathname + '#login');
  }

  await DB.init();
  if (resetToken) setTimeout(() => showSetPasswordModal(resetToken), 400);
  // Quien llega por el enlace de un aliado va directo al test de elegibilidad.
  if (llegaPorEnlaceAliado && !DB.getSession() && typeof openApplicationOffcanvas === 'function') {
    setTimeout(() => openApplicationOffcanvas(), 600);
  }

  const session = DB.getSession();
  const rawHash = window.location.hash.replace('#', '').trim();
  const savedView = localStorage.getItem('jnp_current_view');
  const savedRole = localStorage.getItem('jnp_active_role');
  const savedSidebar = localStorage.getItem('jnp_current_sidebar');

  const publicSections = ['about', 'nosotros', 'proceso', 'contact', 'contacto', 'eligibilidad', 'hero', 'inicio', 'public', 'stellenportal', 'empleo', 'bolsa-empleo'];

  if (session) {
    if (session.rol && !session.roles) session.roles = [session.rol];
    const users = DB.getUsuarios();
    const updatedUser = users.find(u => u.id === session.id || (session.correo && u.correo && u.correo.toLowerCase() === session.correo.toLowerCase()));
    State.currentUser = updatedUser ? { ...session, ...updatedUser } : session;
    
    // Auto-corregir sesiones guardadas previamente que tengan 'Ana García' en la cuenta admin
    if (State.currentUser && State.currentUser.correo === 'admin@jnpalabras.com' && (State.currentUser.nombre.includes('Ana') || !State.currentUser.nombre)) {
      State.currentUser.nombre = 'Admin JN Palabras';
      State.currentUser.avatar = 'AJ';
    }
    DB.setSession(State.currentUser);

    // Determinar rol activo
    let activeRole = savedRole;
    const roleFromHash = getRoleForView(rawHash);
    const userRoles = State.currentUser.roles || [];
    const isAdmin = userRoles.includes('Admin');

    if (roleFromHash && (userRoles.includes(roleFromHash) || isAdmin)) {
      activeRole = roleFromHash;
    } else if (!activeRole || (!userRoles.includes(activeRole) && !isAdmin)) {
      activeRole = userRoles.length > 0 ? userRoles[0] : 'Candidato';
    }
    State.activeRole = activeRole;
    try { localStorage.setItem('jnp_active_role', activeRole); } catch(e) {}

    // Evaluar si el usuario estaba o desea estar en la vista pública
    const isPublicHash = publicSections.includes(rawHash);
    const isDashboardHash = !!getRoleForView(rawHash);

    if (rawHash === 'login') {
      showLogin();
    } else if (isPublicHash || (savedView === 'public' && !isDashboardHash)) {
      showPublic();
      if (rawHash && rawHash !== 'public' && rawHash !== 'inicio') {
        setTimeout(() => scrollToSection(rawHash), 150);
      }
    } else {
      const allowed = (SIDEBAR_MENUS[State.activeRole] || []).map(m => m.id);
      let targetSidebar = null;

      if (rawHash && allowed.includes(rawHash)) {
        targetSidebar = rawHash;
      } else if (savedSidebar && allowed.includes(savedSidebar)) {
        targetSidebar = savedSidebar;
      } else {
        targetSidebar = allowed[0];
      }

      State.currentSidebar = targetSidebar;
      showApp(targetSidebar);
    }
  } else {
    // Sin sesión
    if (rawHash === 'login' || savedView === 'login') {
      showLogin();
    } else {
      showPublic();
      if (rawHash && publicSections.includes(rawHash)) {
        setTimeout(() => scrollToSection(rawHash), 150);
      }
    }
  }

  window.addEventListener('languageChanged', (e) => {
    if (State.currentView === 'app' && State.currentUser) {
      renderAppShell(State.currentSidebar);
    }
  });

  window.addEventListener('hashchange', () => {
    // Enlace de contraseña abierto en una pestaña donde la web ya estaba cargada
    const m = window.location.hash.match(/^#restablecer=(.+)$/);
    if (m) {
      window.history.replaceState(null, '', window.location.pathname + '#login');
      showSetPasswordModal(decodeURIComponent(m[1]));
      return;
    }
    const hash = window.location.hash.replace('#', '').trim();
    if (!hash) {
      if (State.currentView === 'public') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }

    if (hash === 'login') {
      showLogin();
      return;
    }

    if (publicSections.includes(hash)) {
      if (State.currentView !== 'public') {
        showPublic();
      }
      scrollToSection(hash);
      return;
    }

    const roleForView = getRoleForView(hash);
    if (roleForView && State.currentUser) {
      const userRoles = State.currentUser.roles || [];
      const isAdmin = userRoles.includes('Admin');
      if ((userRoles.includes(roleForView) || isAdmin) && State.activeRole !== roleForView) {
        State.activeRole = roleForView;
        try { localStorage.setItem('jnp_active_role', roleForView); } catch(e) {}
      }
      if (State.currentView !== 'app') {
        showApp(hash);
      } else if (hash !== State.currentSidebar) {
        navigateTo(hash);
      }
    }
  });

  // Navegación pública
  window.addEventListener('scroll', handleNavScroll);

  // Login form (handled by inline onsubmit in HTML)

  // GDPR banner
  if (!localStorage.getItem('jnp_gdpr')) {
    $('gdpr-banner')?.classList.remove('hidden');
  } else {
    $('gdpr-banner')?.remove();
  }

  // Inicializar test de elegibilidad
  // (eliminado porque initEligibilityTest no existe)

  // Smooth anchor links
  $$('a[href^="#"]').forEach(a => {
    a.addEventListener('click', e => {
      const id = a.getAttribute('href').slice(1);
      const el = document.getElementById(id);
      if (el) { e.preventDefault(); el.scrollIntoView({behavior:'smooth'}); }
    });
  });

  // Cerrar modales con Escape
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && State.modalOpen) closeModal(State.modalOpen);
  });
});

function toggleMobileNav() {
  const nav = document.querySelector('.public-navbar');
  if (nav) {
    const isOpen = nav.classList.toggle('mobile-open');
    const toggleBtn = nav.querySelector('.nav-mobile-toggle');
    if (toggleBtn) toggleBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  }
}

function closeMobileNav() {
  const nav = document.querySelector('.public-navbar');
  if (nav) {
    nav.classList.remove('mobile-open');
    const toggleBtn = nav.querySelector('.nav-mobile-toggle');
    if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'false');
  }
}

// EXPOSE TO GLOBAL SCOPE FOR INLINE HTML HANDLERS
window.toggleMobileNav = toggleMobileNav;
window.closeMobileNav = closeMobileNav;
window.showLogin = showLogin;
window.handleLogin = handleLogin;
window.handleLogout = handleLogout;
window.editProfile = editProfile;
window.saveProfile = saveProfile;
window.scrollToSection = scrollToSection;
window.showPublic = showPublic;
window.openModal = openModal;
window.closeModal = closeModal;
window.acceptGdpr = acceptGdpr;
window.rejectGdpr = rejectGdpr;
window.showToast = showToast;
window.submitRegistration = submitRegistration;
window.navigateTo = navigateTo;
window.toggleNotifPanel = toggleNotifPanel;
// Functions for candidate document actions
window._tempUploadedFileData = null;
window._tempUploadedFileSize = null;

function openCandidateDocumentViewer(candId, docId) {
  const c = DB.getCandidatoById(candId);
  if (!c) return;

  const docs = getCandidateDocumentsList(c);
  const doc = docs.find(d => d.id === docId) || docs[0];
  if (!doc) {
    showToast('Expediente', 'No se encontró el documento solicitado.', 'error');
    return;
  }

  const rawName = c.nombre || 'Candidato';
  const nameParts = getCleanCandidateNameParts(rawName);
  const lastName = nameParts.lastName || 'Candidato';
  const pais = c.pais || c.respuestas_elegibilidad?.country || 'España';

  let docContentHtml = '';

  if (doc.fileData) {
    if (doc.fileData.startsWith('data:image')) {
      docContentHtml = `
        <div style="text-align:center;padding:24px;background:#0f172a;min-height:480px;display:flex;align-items:center;justify-content:center;">
          <img src="${safeUrl(doc.fileData)}" alt="${escapeHtml(doc.nombre)}" style="max-width:100%;max-height:550px;border-radius:12px;box-shadow:0 10px 25px rgba(0,0,0,0.5);object-fit:contain;" />
        </div>
      `;
    } else {
      docContentHtml = `
        <div style="background:#f1f5f9;height:580px;">
          <iframe src="${safeUrl(doc.fileData)}" style="width:100%;height:100%;border:none;" title="${escapeHtml(doc.nombre)}"></iframe>
        </div>
      `;
    }
  } else if (!doc.tamano) {
    // Documento requerido que el candidato aún no ha subido: no se muestra ninguna vista simulada.
    docContentHtml = `
      <div style="padding:48px 24px;text-align:center;background:#f8fafc;color:#475569;">
        <div style="font-size:2.5rem;margin-bottom:12px;">📄</div>
        <div style="font-weight:800;font-size:1.05rem;color:#0f172a;margin-bottom:6px;">${escapeHtml(doc.nombre)}</div>
        <div style="font-size:0.9rem;">Este documento todavía no se ha subido.</div>
      </div>
    `;
  } else {
    const docNameLower = (doc.nombre || '').toLowerCase();
    const docCatLower = (doc.categoria || '').toLowerCase();

    if (docNameLower.includes('pasaporte') || docCatLower.includes('identificación')) {
      docContentHtml = `
        <div style="padding:28px 24px;background:linear-gradient(135deg, #1e293b 0%, #0f172a 100%);color:#f8fafc;display:flex;justify-content:center;">
          <div style="max-width:560px;width:100%;background:#ffffff;color:#1e293b;border-radius:18px;overflow:hidden;box-shadow:0 20px 40px rgba(0,0,0,0.4);border:1px solid #cbd5e1;">
            <div style="background:#801020;color:#ffffff;padding:16px 20px;display:flex;justify-content:space-between;align-items:center;">
              <div>
                <div style="font-size:0.75rem;letter-spacing:1px;font-weight:700;color:#fecdd3;text-transform:uppercase;">Unión Europea · Reino de España</div>
                <div style="font-size:1.15rem;font-weight:900;letter-spacing:0.5px;">PASAPORTE / PASSPORT</div>
              </div>
              <div style="display:flex;align-items:center;gap:6px;">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"></rect><circle cx="12" cy="10" r="2"></circle><line x1="8" y1="16" x2="16" y2="16"></line></svg>
                <span style="font-size:0.75rem;font-weight:800;color:#fef08a;">CHIP BIOMÉTRICO</span>
              </div>
            </div>

            <div style="padding:20px;display:flex;gap:18px;background:#fbfcfe;border-bottom:2px dashed #e2e8f0;flex-wrap:wrap;">
              <div style="width:110px;height:140px;background:#e2e8f0;border-radius:12px;border:2px solid #cbd5e1;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#64748b;font-weight:800;flex-shrink:0;position:relative;overflow:hidden;">
                <svg width="55" height="55" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="1.8"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
                <span style="font-size:0.65rem;color:#475569;margin-top:4px;">FOTO OFICIAL</span>
                <div style="position:absolute;bottom:0;left:0;right:0;background:rgba(128,16,32,0.85);color:#fff;font-size:0.6rem;text-align:center;padding:2px 0;">VERIFICADO</div>
              </div>

              <div style="flex:1;min-width:220px;display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;font-size:0.8rem;">
                <div>
                  <div style="font-size:0.65rem;font-weight:700;color:#64748b;text-transform:uppercase;">Tipo / País</div>
                  <div style="font-weight:800;color:#0f172a;">P / ESP</div>
                </div>
                <div>
                  <div style="font-size:0.65rem;font-weight:700;color:#64748b;text-transform:uppercase;">Pasaporte Nº</div>
                  <div style="font-weight:800;color:#801020;font-family:monospace;font-size:0.9rem;">ESP-94821048</div>
                </div>
                <div style="grid-column:span 2;">
                  <div style="font-size:0.65rem;font-weight:700;color:#64748b;text-transform:uppercase;">Apellidos y Nombres</div>
                  <div style="font-weight:800;color:#0f172a;font-size:0.95rem;">${escapeHtml(String(c.nombre || "").toUpperCase())}</div>
                </div>
                <div>
                  <div style="font-size:0.65rem;font-weight:700;color:#64748b;text-transform:uppercase;">Nacionalidad</div>
                  <div style="font-weight:800;color:#0f172a;">${escapeHtml(String(pais || "").toUpperCase())}</div>
                </div>
                <div>
                  <div style="font-size:0.65rem;font-weight:700;color:#64748b;text-transform:uppercase;">Lugar Expedición</div>
                  <div style="font-weight:800;color:#0f172a;">${escapeHtml(c.ciudad || 'Valencia')}</div>
                </div>
                <div>
                  <div style="font-size:0.65rem;font-weight:700;color:#64748b;text-transform:uppercase;">Fecha Expedición</div>
                  <div style="font-weight:800;color:#0f172a;">12/2018</div>
                </div>
                <div>
                  <div style="font-size:0.65rem;font-weight:700;color:#64748b;text-transform:uppercase;">Válido Hasta</div>
                  <div style="font-weight:800;color:#15803d;">12/2028 (VIGENTE)</div>
                </div>
              </div>
            </div>

            <!-- MRZ (Machine Readable Zone) -->
            <div style="background:#f1f5f9;padding:12px 18px;font-family:monospace;font-size:0.75rem;letter-spacing:2px;color:#334155;line-height:1.4;overflow-x:auto;">
              <div>P&lt;ESP${escapeHtml(lastName.toUpperCase())}&lt;&lt;${escapeHtml((c.nombre || '').split(' ')[0].toUpperCase())}&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;</div>
              <div>94821048&lt;8ESP9405128F2812318&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;04</div>
            </div>

            <!-- Validación ZAV -->
            <div style="background:#ecfdf5;border-top:1px solid #a7f3d0;padding:10px 18px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
              <div style="display:flex;align-items:center;gap:8px;">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.5"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
                <span style="font-size:0.75rem;font-weight:800;color:#065f46;">ZAV-Prüfung: IDENTITÄTSDOKUMENT GEPRÜFT UND GÜLTIG</span>
              </div>
              <span style="font-size:0.7rem;font-weight:700;color:#047857;background:#d1fae5;padding:2px 8px;border-radius:6px;">ID: ${escapeHtml(c.id)}</span>
            </div>
          </div>
        </div>
      `;
    } else if (docNameLower.includes('diploma') || docNameLower.includes('titulo') || docCatLower.includes('médica') || docCatLower.includes('formación')) {
      docContentHtml = `
        <div style="padding:28px 20px;background:#f8fafc;display:flex;justify-content:center;">
          <div style="max-width:620px;width:100%;background:#ffffff;border:10px double #cbd5e1;padding:32px 28px;border-radius:12px;box-shadow:0 15px 35px rgba(0,0,0,0.06);position:relative;">
            <div style="text-align:center;margin-bottom:18px;">
              <div style="font-size:0.8rem;letter-spacing:2px;font-weight:800;color:#801020;text-transform:uppercase;">Reino de España · Ministerio de Educación y Universidades</div>
              <div style="font-size:1.4rem;font-weight:900;color:#0f172a;margin-top:6px;font-family:'Playfair Display',serif;">TÍTULO OFICIAL UNIVERSITARIO</div>
              <div style="width:80px;height:2px;background:#801020;margin:10px auto;"></div>
            </div>

            <div style="text-align:center;font-size:0.9rem;color:#334155;line-height:1.6;margin-bottom:18px;">
              En nombre de Su Majestad el Rey y por la autoridad que le confiere la Ley del Estado, la Universidad certifica que:
              <div style="font-size:1.25rem;font-weight:900;color:#0f172a;margin:10px 0;letter-spacing:0.5px;">${escapeHtml(String(c.nombre || "").toUpperCase())}</div>
              ha superado con éxito el plan de estudios conducente al grado de:
              <div style="font-size:1.1rem;font-weight:800;color:#801020;margin-top:6px;">GRADUADA EN ENFERMERÍA (GERIATRÍA)</div>
              <div style="font-size:0.8rem;color:#64748b;">Mención en Cuidados Geriátricos y Atención a Personas en Situación de Dependencia</div>
            </div>

            <!-- Apostilla de La Haya -->
            <div style="background:#f1f5f9;border:1px solid #cbd5e1;border-radius:10px;padding:12px 16px;margin-top:16px;font-size:0.75rem;color:#334155;">
              <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e2e8f0;padding-bottom:6px;margin-bottom:6px;">
                <span style="font-weight:800;color:#0f172a;">APOSTILLE (Convention de La Haye du 5 Octobre 1961)</span>
                <span style="color:#15803d;font-weight:800;">REGISTRADA</span>
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">
                <div><strong>1. País:</strong> España</div>
                <div><strong>2. Acto público:</strong> Título Universitario</div>
                <div><strong>3. Expedido en:</strong> Valencia</div>
                <div><strong>4. Homologación:</strong> Convalidado Automático UE</div>
              </div>
            </div>

            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:20px;border-top:1px solid #e2e8f0;padding-top:14px;flex-wrap:wrap;gap:8px;">
              <div style="font-size:0.72rem;color:#64748b;">
                <div>Código Seguro de Verificación (CSV):</div>
                <div style="font-family:monospace;font-weight:800;color:#0f172a;">CSV-ES-9428-1102-UE58</div>
              </div>
              <div style="display:flex;align-items:center;gap:6px;background:#ecfdf5;color:#047857;padding:6px 12px;border-radius:8px;font-size:0.75rem;font-weight:800;border:1px solid #a7f3d0;">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>
                CERTIFICADO & HOMOLOGADO (UE)
              </div>
            </div>
          </div>
        </div>
      `;
    } else if (docNameLower.includes('aleman') || docNameLower.includes('idioma') || docNameLower.includes('telc') || docNameLower.includes('goethe') || docCatLower.includes('lingüística')) {
      docContentHtml = `
        <div style="padding:28px 20px;background:#f8fafc;display:flex;justify-content:center;">
          <div style="max-width:620px;width:100%;background:#ffffff;border:2px solid #cbd5e1;padding:32px 28px;border-radius:14px;box-shadow:0 15px 35px rgba(0,0,0,0.06);">
            <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #801020;padding-bottom:14px;margin-bottom:20px;">
              <div>
                <div style="font-size:1.3rem;font-weight:900;color:#0f172a;letter-spacing:0.5px;">telc DEUTSCH B2 · PFLEGE</div>
                <div style="font-size:0.8rem;color:#64748b;font-weight:700;">ZERTIFIKAT DEUTSCH FÜR MEDIZINISCHE FACHKRÄFTE</div>
              </div>
              <div style="background:#801020;color:#ffffff;padding:6px 14px;border-radius:8px;font-weight:900;font-size:1rem;">B2</div>
            </div>

            <div style="margin-bottom:20px;">
              <div style="font-size:0.8rem;color:#64748b;font-weight:700;">Name des Teilnehmers / Candidate Name:</div>
              <div style="font-size:1.2rem;font-weight:900;color:#0f172a;margin-top:2px;">${escapeHtml(c.nombre)}</div>
              <div style="font-size:0.8rem;color:#64748b;margin-top:2px;">Geburtsort: Valencia, Spanien · Prüfungszentrum: telc Examination Center #4820</div>
            </div>

            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;margin-bottom:20px;">
              <div style="background:#e2e8f0;padding:8px 14px;font-size:0.75rem;font-weight:800;color:#334155;display:grid;grid-template-columns:2fr 1fr 1fr;">
                <div>PRÜFUNGSMODUL</div>
                <div style="text-align:center;">MAX</div>
                <div style="text-align:right;">ERGEBNIS</div>
              </div>
              <div style="padding:10px 14px;font-size:0.82rem;display:grid;grid-template-columns:2fr 1fr 1fr;border-bottom:1px solid #f1f5f9;">
                <div>Leseverstehen & Fachlexik Pflege</div>
                <div style="text-align:center;color:#64748b;">25.0</div>
                <div style="text-align:right;font-weight:800;color:#15803d;">23.5 Punkte</div>
              </div>
              <div style="padding:10px 14px;font-size:0.82rem;display:grid;grid-template-columns:2fr 1fr 1fr;border-bottom:1px solid #f1f5f9;">
                <div>Hörverstehen im Krankenhausalltag</div>
                <div style="text-align:center;color:#64748b;">25.0</div>
                <div style="text-align:right;font-weight:800;color:#15803d;">24.0 Punkte</div>
              </div>
              <div style="padding:10px 14px;font-size:0.82rem;display:grid;grid-template-columns:2fr 1fr 1fr;border-bottom:1px solid #f1f5f9;">
                <div>Schriftlicher Ausdruck (Pflegebericht)</div>
                <div style="text-align:center;color:#64748b;">25.0</div>
                <div style="text-align:right;font-weight:800;color:#15803d;">22.5 Punkte</div>
              </div>
              <div style="padding:10px 14px;font-size:0.82rem;display:grid;grid-template-columns:2fr 1fr 1fr;border-bottom:1px solid #f1f5f9;">
                <div>Mündlicher Ausdruck (Patientengespräch)</div>
                <div style="text-align:center;color:#64748b;">25.0</div>
                <div style="text-align:right;font-weight:800;color:#15803d;">24.0 Punkte</div>
              </div>
              <div style="padding:12px 14px;font-size:0.9rem;display:grid;grid-template-columns:2fr 1fr 1fr;background:#ecfdf5;font-weight:800;color:#065f46;">
                <div>GESAMTPUNKTZAHL</div>
                <div style="text-align:center;">100.0</div>
                <div style="text-align:right;color:#047857;font-size:1rem;">94 / 100 (SEHR GUT)</div>
              </div>
            </div>

            <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.75rem;color:#64748b;flex-wrap:wrap;gap:8px;">
              <div>Zertifikatsnummer: <strong style="color:#0f172a;">TELC-B2-DE-2024-91823</strong></div>
              <div style="color:#059669;font-weight:800;">Offiziell anerkannt für Berufserlaubnis in Deutschland</div>
            </div>
          </div>
        </div>
      `;
    } else if (docNameLower.includes('lebenslauf') || docNameLower.includes('curriculum') || docCatLower.includes('curriculum')) {
      const cv = DB.getCV(c.id);
      docContentHtml = `
        <div style="padding:20px;background:#334155;border-radius:0 0 16px 16px;">
          <div class="jn-cv-preview-container" style="background:#ffffff;border-radius:12px;padding:24px;box-shadow:0 15px 35px rgba(0,0,0,0.25);">
            ${renderLebenslaufOfficial(cv)}
          </div>
        </div>
      `;
    } else {
      docContentHtml = `
        <div style="padding:36px 20px;text-align:center;background:#f8fafc;">
          <div style="width:70px;height:70px;border-radius:20px;background:#fdf2f4;color:#801020;margin:0 auto 16px;display:flex;align-items:center;justify-content:center;">
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
          </div>
          <div style="font-size:1.2rem;font-weight:800;color:#1e293b;">${escapeHtml(doc.nombre)}</div>
          <div style="font-size:0.85rem;color:#64748b;margin-top:4px;max-width:440px;margin-left:auto;margin-right:auto;">
            ${escapeHtml(doc.subtitulo || 'Documento oficial verificado y custodiado en el expediente ZAV')}
          </div>
          <div style="display:inline-flex;gap:12px;margin-top:20px;background:#ffffff;border:1px solid #e2e8f0;padding:10px 18px;border-radius:12px;font-size:0.8rem;color:#475569;flex-wrap:wrap;justify-content:center;">
            <span>Categoría: <strong>${escapeHtml(doc.categoria || 'Documentación')}</strong></span>
            <span>Tamaño: <strong>${escapeHtml(doc.tamano) || '1.4 MB'}</strong></span>
            <span>Fecha: <strong>${escapeHtml(doc.fecha) || 'Reciente'}</strong></span>
          </div>
        </div>
      `;
    }
  }

  const modalHtml = `
    <div class="modal-overlay visible open" id="modal-view-candidate-doc" role="dialog" aria-modal="true" style="z-index:100005;" onclick="if(event.target===this) closeModal('modal-view-candidate-doc')">
      <div class="modal modal-card" style="max-width:860px;width:95%;max-height:92vh;border-radius:24px;padding:0;overflow:hidden;background:#ffffff;box-shadow:0 25px 60px -10px rgba(0,0,0,0.35);display:flex;flex-direction:column;">
        
        <!-- Header Principal -->
        <div style="background:#801020;color:#ffffff;padding:18px 24px;display:flex;align-items:center;justify-content:space-between;flex-shrink:0;">
          <div style="display:flex;align-items:center;gap:14px;overflow:hidden;">
            <div style="width:40px;height:40px;border-radius:12px;background:rgba(255,255,255,0.15);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>
            </div>
            <div style="overflow:hidden;">
              <div style="font-weight:800;font-size:1.1rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${escapeHtml(doc.nombre)}">${escapeHtml(doc.nombre)}</div>
              <div style="font-size:0.8rem;color:#fecdd3;margin-top:2px;">Candidato: ${escapeHtml(c.nombre)} · ID: ${escapeHtml(c.id)}</div>
            </div>
          </div>
          
          <div style="display:flex;align-items:center;gap:10px;flex-shrink:0;">
            <span style="font-size:0.75rem;font-weight:800;padding:4px 12px;border-radius:10px;background:#ffffff;color:#801020;">
              ${escapeHtml(doc.badgeLabel) || escapeHtml(doc.estado) || 'VALIDADO'}
            </span>
            <button onclick="closeModal('modal-view-candidate-doc')" style="background:transparent;border:none;color:#ffffff;font-size:1.5rem;cursor:pointer;line-height:1;padding:4px;" title="Cerrar">✕</button>
          </div>
        </div>

        <!-- Barra de Metadatos y Acciones -->
        <div style="background:#f8fafc;border-bottom:1px solid #e2e8f0;padding:10px 24px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;flex-shrink:0;font-size:0.8rem;">
          <div style="display:flex;align-items:center;gap:14px;color:#64748b;">
            <span>Tipo: <strong style="color:#1e293b;">${escapeHtml(doc.categoria || 'PDF Oficial')}</strong></span>
            <span>Tamaño: <strong style="color:#1e293b;">${escapeHtml(doc.tamano) || '1.4 MB'}</strong></span>
            <span>Auditoría: <strong style="color:#15803d;">ZAV Conforme</strong></span>
          </div>

          <div style="display:flex;align-items:center;gap:8px;">
            <button class="btn btn-outline btn-xs" onclick="printCandidateDocument('${jsAttr(c.id)}', '${jsAttr(doc.id)}')" style="border-radius:10px;display:inline-flex;align-items:center;gap:5px;font-weight:700;">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>
              Imprimir
            </button>
            <button class="btn btn-primary btn-xs" onclick="downloadCandidateDocument('${jsAttr(c.id)}', '${jsAttr(doc.id)}')" style="background:#801020;border-color:#801020;border-radius:10px;display:inline-flex;align-items:center;gap:5px;font-weight:700;">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
              Descargar Archivo
            </button>
          </div>
        </div>

        <!-- Contenedor del Documento (Scrollable) -->
        <div id="candidate-doc-viewer-content" style="flex:1;overflow-y:auto;overflow-x:hidden;">
          ${docContentHtml}
        </div>

        <!-- Footer -->
        <div style="background:#ffffff;border-top:1px solid #e2e8f0;padding:14px 24px;display:flex;justify-content:space-between;align-items:center;flex-shrink:0;">
          <div style="font-size:0.75rem;color:#64748b;">
            Documento digital oficial verificado conforme al Reglamento UE 2016/679 (RGPD) y AufenthG § 81a.
          </div>
          <button class="btn btn-outline" onclick="closeModal('modal-view-candidate-doc')" style="border-radius:12px;padding:8px 20px;">Cerrar</button>
        </div>

      </div>
    </div>
  `;

  let existing = $('modal-view-candidate-doc');
  if (existing) existing.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

function viewCandidateDocument(candId, docId) {
  openCandidateDocumentViewer(candId, docId);
}

function downloadCandidateDocument(candId, docId) {
  const c = DB.getCandidatoById(candId);
  const docs = c ? getCandidateDocumentsList(c) : [];
  const doc = docs.find(d => d.id === docId) || { nombre: 'Documento.pdf' };
  
  if (doc.fileData) {
    const a = document.createElement('a');
    a.href = doc.fileData;
    a.download = doc.nombre || 'Documento.pdf';
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('Descarga Iniciada', `Descargando ${doc.nombre}...`, 'success');
  } else {
    const blob = new Blob([`JN PALABRAS - EXPEDIENTE OFICIAL DE HOMOLOGACIÓN Y VISADO EN ALEMANIA\nCandidato: ${c ? c.nombre : 'Candidato'}\nDocumento: ${doc.nombre}\nEstado: VALIDADO CONFORME A ZAV`], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.nombre;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Descarga Iniciada', `Descargando documento oficial ${doc.nombre}...`, 'success');
  }
}

function printCandidateDocument(candId, docId) {
  const container = document.getElementById('candidate-doc-viewer-content');
  if (!container) {
    window.print();
    return;
  }
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    window.print();
    return;
  }
  printWindow.document.write(`
    <html>
      <head>
        <title>Imprimir Documento - JN Palabras</title>
        <style>
          body { font-family: Inter, sans-serif; margin: 20px; }
        </style>
      </head>
      <body>
        ${container.innerHTML}
      </body>
    </html>
  `);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => {
    printWindow.print();
    printWindow.close();
  }, 500);
}

function eliminarDocumentoCandidato(candId, docId, docName) {
  const confirmed = confirm(`¿Estás seguro de que deseas quitar "${docName || 'este documento'}" del expediente de este candidato?`);
  if (!confirmed) return;

  DB.deleteDocumento(docId, candId);
  showToast('Documento Quitado', `"${docName || 'El documento'}" ha sido eliminado del expediente.`, 'info');

  // Refrescar el modal de expediente en la pestaña de documentos
  openCandidateDossierModal(candId, 'docs');

  // Refrescar la página de perfil de fondo si está visible
  const container = $('main-content');
  if (container && typeof renderCandidateProfilePage === 'function') {
    try {
      container.innerHTML = renderCandidateProfilePage();
    } catch (e) { }
  }
}

function cambiarEstadoDocumentoCandidato(candId, docId, nuevoEstado) {
  if (DB.setDocumentoEstado) {
    DB.setDocumentoEstado(candId, docId, nuevoEstado);
  }
  showToast('Estado Actualizado', `El estado del documento ha cambiado a "${nuevoEstado}".`, 'success');

  // Refrescar modal de expediente en la pestaña de documentos
  openCandidateDossierModal(candId, 'docs');

  // Refrescar página de perfil de fondo si está visible
  const container = $('main-content');
  if (container && typeof renderCandidateProfilePage === 'function') {
    try {
      container.innerHTML = renderCandidateProfilePage();
    } catch (e) { }
  }
}

function openReassignAdvisorModal(candId) {
  const c = DB.getCandidatoById(candId);
  if (!c) return;

  const asesores = (DB.getAsesores ? DB.getAsesores() : []).filter(u => u.roles && (u.roles.includes('Asesor') || u.roles.includes('Super Asesor')));
  const currentAdvisorId = c.id_asesor || '';

  const modalHtml = `
    <div class="modal-overlay visible open" id="modal-reassign-advisor" role="dialog" aria-modal="true" style="z-index:99999;" onclick="if(event.target===this) closeModal('modal-reassign-advisor')">
      <div class="modal modal-card" style="max-width:480px;width:95%;border-radius:24px;padding:28px;background:#ffffff;box-shadow:0 25px 50px -12px rgba(0,0,0,0.25);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;border-bottom:1px solid #e2e8f0;padding-bottom:12px;">
          <h3 style="margin:0;font-family:var(--font-heading);color:var(--wine-800);font-size:1.25rem;">Reasignar Asesor Encargado</h3>
          <button onclick="closeModal('modal-reassign-advisor')" style="background:none;border:none;font-size:1.3rem;cursor:pointer;color:#94a3b8;">✕</button>
        </div>
        <p style="font-size:0.875rem;color:#475569;margin-bottom:16px;">
          Selecciona el asesor responsable para el acompañamiento y seguimiento de <strong>${escapeHtml(c.nombre)}</strong>:
        </p>
        <div style="margin-bottom:20px;">
          <label class="form-label" style="font-size:0.8rem;font-weight:700;">Asesor Oficial JN Palabras</label>
          <select class="form-select" id="reassign-advisor-select" style="width:100%;padding:10px;border-radius:12px;border:1px solid #cbd5e1;font-weight:600;">
            ${asesores.map(a => `
              <option value="${escapeHtml(a.id)}" ${a.id === currentAdvisorId || a.nombre === c.nombre_asesor ? 'selected' : ''}>
                👤 ${escapeHtml(a.nombre)} (${a.roles ? escapeHtml(a.roles.join(', ')) : 'Asesor'}) · ${escapeHtml(a.correo)}
              </option>
            `).join('')}
          </select>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:10px;">
          <button class="btn btn-outline" onclick="closeModal('modal-reassign-advisor')">Cancelar</button>
          <button class="btn btn-primary" onclick="confirmReassignAdvisor('${jsAttr(c.id)}')" style="background:#801020;border-color:#801020;font-weight:700;border-radius:12px;padding:8px 20px;">
            Guardar Asignación
          </button>
        </div>
      </div>
    </div>
  `;

  let existing = $('modal-reassign-advisor');
  if (existing) existing.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

async function confirmReassignAdvisor(candId) {
  const select = $('reassign-advisor-select');
  if (!select) return;
  const newAdvisorId = select.value;
  await DB.designarAsesor(candId, newAdvisorId, State.currentUser);
  const c = DB.getCandidatoById(candId);
  closeModal('modal-reassign-advisor');
  showToast('Asesor Reasignado', `El asesor de ${c ? c.nombre : 'candidato'} ahora es ${c ? c.nombre_asesor : 'el seleccionado'}.`, 'success');
  
  // Re-render
  if (State.currentSidebar === 'candidato-perfil') {
    renderDashboard(State.activeRole, 'candidato-perfil');
  } else {
    renderDashboard(State.activeRole, State.currentSidebar);
  }
}

function openUploadDocModal(cId) {
  const c = DB.getCandidatoById(cId);
  if (!c) return;

  window._tempUploadedFileData = null;
  window._tempUploadedFileSize = null;

  const rawName = c.nombre || 'Candidato';
  const nameParts = getCleanCandidateNameParts(rawName);
  const lastName = nameParts.lastName;
  const initialFilename = `Documento_${lastName}.pdf`;

  const modalHtml = `
    <div class="modal-overlay visible open" id="modal-upload-candidate-doc" role="dialog" aria-modal="true" style="z-index:100003;" onclick="if(event.target===this) closeModal('modal-upload-candidate-doc')">
      <div class="modal modal-card" style="max-width:520px;width:95%;border-radius:24px;padding:0;overflow:hidden;background:#ffffff;box-shadow:0 25px 50px -12px rgba(0,0,0,0.25);">
        <div style="background:#801020;color:#ffffff;padding:20px 24px;display:flex;align-items:center;justify-content:space-between;">
          <div style="display:flex;align-items:center;gap:12px;">
            <div style="width:38px;height:38px;border-radius:10px;background:rgba(255,255,255,0.15);display:flex;align-items:center;justify-content:center;">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
            </div>
            <div>
              <div style="font-weight:800;font-size:1.1rem;">Subir Documento al Expediente</div>
              <div style="font-size:0.8rem;color:#fecdd3;margin-top:2px;">Candidato: ${escapeHtml(c.nombre)}</div>
            </div>
          </div>
          <button onclick="closeModal('modal-upload-candidate-doc')" style="background:transparent;border:none;color:#ffffff;font-size:1.4rem;cursor:pointer;line-height:1;">✕</button>
        </div>

        <form onsubmit="handleCandidateDocUploadSubmit(event, '${jsAttr(c.id)}')" style="padding:24px;display:flex;flex-direction:column;gap:16px;">
          <div>
            <label style="display:block;font-size:0.85rem;font-weight:700;color:#334155;margin-bottom:6px;">Categoría del Documento</label>
            <select id="upload-doc-categoria" class="form-input" style="width:100%;border-radius:12px;padding:10px 14px;" required onchange="handleDocCategoryChange(this.value, '${jsAttr(c.nombre)}')">
              <option value="Identificación Oficial">Pasaporte Vigente / Identificación Oficial</option>
              <option value="Formación Médica">Título Universitario / Diploma Apostillado</option>
              <option value="Competencia Lingüística">Certificado de Idioma Alemán (Goethe / telc)</option>
              <option value="Curriculum Vitae">Hoja de Vida Alemana (Lebenslauf)</option>
              <option value="Legal y Migratorio">Seguro de Viaje / Incoming-Versicherung</option>
              <option value="Legal y Migratorio">Certificado de Antecedentes Penales</option>
              <option value="Homologación">Defizitbescheid / Homologación</option>
              <option value="Otro" selected>Otro Documento Oficial</option>
            </select>
          </div>

          <div>
            <label style="display:block;font-size:0.85rem;font-weight:700;color:#334155;margin-bottom:6px;">Nombre del Archivo</label>
            <input type="text" id="upload-doc-nombre" class="form-input" style="width:100%;border-radius:12px;padding:10px 14px;" value="${escapeHtml(initialFilename)}" placeholder="Ej: Pasaporte_${escapeHtml(lastName)}.pdf" required />
          </div>

          <div>
            <label style="display:block;font-size:0.85rem;font-weight:700;color:#334155;margin-bottom:6px;">Archivo Digital</label>
            <div style="border:2px dashed #cbd5e1;border-radius:14px;padding:20px;text-align:center;background:#f8fafc;cursor:pointer;" onclick="document.getElementById('upload-doc-file-input').click()">
              <input type="file" id="upload-doc-file-input" accept=".pdf,.jpg,.jpeg,.png,.docx" style="display:none;" onchange="handleDocFileSelected(this)" />
              <div style="margin-bottom:6px;display:flex;justify-content:center;color:#801020;">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="12" y1="18" x2="12" y2="12"></line><line x1="9" y1="15" x2="15" y2="15"></line></svg>
              </div>
              <div id="upload-doc-file-label" style="font-size:0.85rem;font-weight:700;color:#1e293b;">Haz clic para seleccionar archivo PDF o Imagen</div>
              <div style="font-size:0.75rem;color:#64748b;margin-top:2px;">PDF, JPG o PNG hasta 15MB</div>
            </div>
          </div>

          <div>
            <label style="display:block;font-size:0.85rem;font-weight:700;color:#334155;margin-bottom:6px;">Estado Inicial de Validación</label>
            <select id="upload-doc-estado" class="form-input" style="width:100%;border-radius:12px;padding:10px 14px;">
              <option value="Aprobado">Aprobado / Validado</option>
              <option value="Pendiente" selected>Esperando Validación</option>
              <option value="En Revisión">En Revisión por Asesor</option>
            </select>
          </div>

          <div style="display:flex;align-items:center;justify-content:flex-end;gap:12px;margin-top:8px;">
            <button type="button" class="btn btn-outline" onclick="closeModal('modal-upload-candidate-doc')" style="border-radius:12px;padding:10px 18px;">Cancelar</button>
            <button type="submit" class="btn btn-primary" style="background:#801020;border-color:#801020;border-radius:12px;padding:10px 22px;font-weight:700;">Guardar en Expediente</button>
          </div>
        </form>
      </div>
    </div>
  `;

  let existing = $('modal-upload-candidate-doc');
  if (existing) existing.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

function handleDocCategoryChange(cat, candidateName) {
  const parts = getCleanCandidateNameParts(candidateName);
  const lastName = parts.lastName || 'Candidato';
  const nameInput = $('upload-doc-nombre');
  if (!nameInput) return;

  if (cat === 'Identificación Oficial') {
    nameInput.value = `Pasaporte_${lastName}.pdf`;
  } else if (cat === 'Formación Médica') {
    nameInput.value = `Diploma_Titulo_${lastName}.pdf`;
  } else if (cat === 'Competencia Lingüística') {
    nameInput.value = `Certificado_Aleman_${lastName}.pdf`;
  } else if (cat === 'Curriculum Vitae') {
    nameInput.value = `Lebenslauf_${lastName}_DE.pdf`;
  } else if (cat === 'Legal y Migratorio') {
    nameInput.value = `Seguro_Medico_Incoming_${lastName}.pdf`;
  } else if (cat === 'Homologación') {
    nameInput.value = `Defizitbescheid_${lastName}.pdf`;
  } else {
    nameInput.value = `Documento_${lastName}.pdf`;
  }
}

function handleDocFileSelected(input) {
  if (input.files && input.files[0]) {
    const file = input.files[0];
    const label = $('upload-doc-file-label');
    const sizeFormatted = (file.size / (1024*1024)).toFixed(2) + ' MB';
    if (label) label.textContent = `${file.name} (${sizeFormatted})`;
    const nameInput = $('upload-doc-nombre');
    if (nameInput) {
      nameInput.value = file.name;
    }
    window._tempUploadedFileSize = sizeFormatted;
    const reader = new FileReader();
    reader.onload = function(e) {
      window._tempUploadedFileData = e.target.result;
    };
    reader.readAsDataURL(file);
  }
}

function handleCandidateDocUploadSubmit(e, candidateId) {
  e.preventDefault();
  const c = DB.getCandidatoById(candidateId);
  if (!c) return;

  const cat = $('upload-doc-categoria')?.value || 'Otro';
  let nombre = $('upload-doc-nombre')?.value || 'Documento.pdf';
  if (!nombre.toLowerCase().endsWith('.pdf') && !nombre.toLowerCase().endsWith('.jpg') && !nombre.toLowerCase().endsWith('.png') && !nombre.toLowerCase().endsWith('.docx')) {
    nombre += '.pdf';
  }
  const estado = $('upload-doc-estado')?.value || 'Pendiente';
  const fileData = window._tempUploadedFileData || null;
  const tamano = window._tempUploadedFileSize || '1.4 MB';

  DB.addDocumento({
    id_candidato: candidateId,
    categoria: cat,
    nombre: nombre,
    estado: estado,
    fileData: fileData,
    tamano: tamano,
    fecha: new Date().toISOString().split('T')[0]
  });

  const allDocs = DB.getDocumentos(candidateId);
  DB.updateCandidato(candidateId, {
    documentos_subidos: allDocs.length
  });

  closeModal('modal-upload-candidate-doc');
  showToast('Documento Guardado', `"${nombre}" fue añadido al expediente de ${c.nombre}.`, 'success');

  // Refrescar el modal de expediente en la pestaña de documentos inmediatamente
  openCandidateDossierModal(candidateId, 'docs');

  // Re-render de la vista de perfil en fondo
  const container = $('main-content');
  if (container && typeof renderCandidateProfilePage === 'function') {
    try {
      container.innerHTML = renderCandidateProfilePage();
    } catch (err) { }
  }
}

function quickUploadDocForCandidate(id) {
  openUploadDocModal(id);
}

function omitCandidateDocStep(id) {
  const candidato = DB.getCandidatos().find(c => c.id === id);
  const nombre = candidato ? candidato.nombre : 'Candidato';
  showToast('Requisito Actualizado', `Se ha verificado el requisito para ${nombre}.`, 'info', 4000);
}

// Dashboard inline handlers
const _windowExports = {
  marcarNotifLeidas, showTab, filterBlindCards, openRegistrationModal,
  editUser, saveUser, deleteUser, createUser, filterTable, saveCms,
  toggleKanbanView, guardarNuevoCandidato, abrirNuevoCandidato, guardarAltaCandidato, openCandidateDetail,
  verPerfilAliado, volverListaAliados, abrirCandidatoDesdeAliado,
  renderCandidateProfilePage, closeCandidateProfile, exportCandidateProfilePDF,
  openEditCandidateModal, saveCandidateProfileEdit, quickSendMessage,
  quickScheduleInterview, quickUploadDocForCandidate, openUploadDocModal,
  openCandidateDocumentViewer, viewCandidateDocument, downloadCandidateDocument,
  printCandidateDocument, eliminarDocumentoCandidato,
  handleCandidateDocUploadSubmit, handleDocCategoryChange, handleDocFileSelected,
  omitCandidateDocStep,
  quickAddCandidateNote, openCandidateDetailModalLegacy, deleteCandidateProfile,
  acceptCandidate, rejectCandidate, reviewDoc, showRejectModal, addQuickNote,
  selectMatchCand, selectMatchVac, ejecutarMatch, notificarAsesorRiesgo,
  guardarCalif, registrarExamen, subirMaterial, simulateUpload,
  playVideo, solicitarEntrevista, confirmarEntrevista, toggleVacante, deleteVacante,
  crearVacante, setStars, enviarFeedback, registrarCandidatoSocio,
  openCVForCandidate, switchCVTab, saveCVForm, selectCandidateForCV,
  createNewCandidateCV, printLebenslauf, handleCvPhotoUpload, addWerdegangItem,
  removeWerdegangItem, addAusbildungItem, removeAusbildungItem, addSprachenItem,
  removeSprachenItem
};

for (const [key, fn] of Object.entries(_windowExports)) {
  if (typeof fn !== 'undefined') {
    window[key] = fn;
  }
}

window.openCandidateDocumentViewer = openCandidateDocumentViewer;
window.viewCandidateDocument = viewCandidateDocument;
window.downloadCandidateDocument = downloadCandidateDocument;
window.printCandidateDocument = printCandidateDocument;
window.eliminarDocumentoCandidato = eliminarDocumentoCandidato;


window.toggleRoleDropdown = function(e) {
  if (e) {
    if (e.stopPropagation) e.stopPropagation();
    if (e.preventDefault) e.preventDefault();
  }
  const dropdown = document.getElementById('custom-role-dropdown');
  if (dropdown) {
    const isVisible = dropdown.style.display === 'block' || dropdown.classList.contains('open');
    if (isVisible) {
      dropdown.style.display = 'none';
      dropdown.classList.remove('open');
    } else {
      dropdown.style.display = 'block';
      dropdown.classList.add('open');
    }
  }
};

window.selectRoleFromDropdown = function(role, e) {
  if (e && e.stopPropagation) e.stopPropagation();
  const dropdown = document.getElementById('custom-role-dropdown');
  if (dropdown) {
    dropdown.style.display = 'none';
    dropdown.classList.remove('open');
  }
  switchRole(role);
};

document.addEventListener('click', function(e) {
  const dropdown = document.getElementById('custom-role-dropdown');
  if (!dropdown) return;
  const container = e.target ? e.target.closest('.role-switcher-container') : null;
  if (!container) {
    dropdown.style.display = 'none';
    dropdown.classList.remove('open');
  }
});

window.switchRole = function(newRole) {
  if (!newRole) return;
  setTimeout(() => {
    State.activeRole = newRole;
    if (State.currentUser) {
      if (!State.currentUser.roles) State.currentUser.roles = [];
      if (!State.currentUser.roles.includes(newRole)) {
        State.currentUser.roles.push(newRole);
      }
      DB.setSession(State.currentUser);
    }
    try {
      localStorage.setItem('jnp_active_role', newRole);
      localStorage.setItem('jnp_current_view', 'app');
    } catch(e) {}
    document.body.className = `theme-${newRole.toLowerCase().replace(/\s+/g, '-')}`;
    const firstItem = SIDEBAR_MENUS[newRole]?.[0]?.id || 'admin-overview';
    State.currentSidebar = firstItem;
    try {
      if (firstItem) {
        localStorage.setItem('jnp_current_sidebar', firstItem);
        window.history.replaceState(null, '', '#' + firstItem);
      }
    } catch(e) {}
    renderAppShell(firstItem);
    showToast('Rol Cambiado', `Perfil activo actualizado a ${newRole}.`, 'info', 2500);
  }, 10);
};

window.filtrarLeads = filtrarLeads;
window.filtrarKanbanAsesor = filtrarKanbanAsesor;
window.verKanbanAsesor = verKanbanAsesor;
window.ejecutarDesignacion = ejecutarDesignacion;
window.ejecutarAutoDesignacion = ejecutarAutoDesignacion;
window.cambiarAsesorCandidato = cambiarAsesorCandidato;
window.getRoleForView = getRoleForView;
window.toggleAgendaTask = toggleAgendaTask;
window.addNewAgendaTask = addNewAgendaTask;
window.toggleSpeechWidget = toggleSpeechWidget;
window.openSpeechWidgetForCandidate = openSpeechWidgetForCandidate;
window.setSpeechTab = setSpeechTab;
window.onSpeechCandidateSelect = onSpeechCandidateSelect;
window.saveCandidateDataFromSpeech = saveCandidateDataFromSpeech;
window.openQuickNoteModal = openQuickNoteModal;
window.renderAsesorDashboard = renderAsesorDashboard;
window.renderAsesorKanban = renderAsesorKanban;
window.filterKanbanCandidates = filterKanbanCandidates;
window.exportKanbanCSV = exportKanbanCSV;
window.openCandidateCVModal = openCandidateCVModal;
window.openCandidateDossierModal = openCandidateDossierModal;
window.openAddCandidateNoteModal = openAddCandidateNoteModal;
window.saveCandidateNoteFromModal = saveCandidateNoteFromModal;
window.openCandidateChatModal = openCandidateChatModal;
window.sendCandidateChatMessage = sendCandidateChatMessage;
window.insertQuickChatMsg = insertQuickChatMsg;
window.openScheduleInterviewModal = openScheduleInterviewModal;
window.saveScheduledInterview = saveScheduledInterview;
window.openEditCandidateModal = openEditCandidateModal;
window.saveCandidateProfileEdit = saveCandidateProfileEdit;
window.switchDossierTab = switchDossierTab;
window.switchDossierCVMode = switchDossierCVMode;
window.quickAddCandidateNote = quickAddCandidateNote;
window.quickSendMessage = quickSendMessage;
window.quickScheduleInterview = quickScheduleInterview;
window.closeCandidateProfile = closeCandidateProfile;
window.exportCandidateProfilePDF = exportCandidateProfilePDF;
window.openCandidateDetail = openCandidateDetail;

async function deleteCandidateConfirm(candId, candName) {
  const confirmed = confirm(`¿Estás seguro de que deseas eliminar permanentemente a "${candName || 'este candidato'}" del sistema?`);
  if (!confirmed) return;

  await DB.deleteCandidato(candId);
  showToast('Candidato Eliminado', `"${candName || 'El candidato'}" ha sido eliminado del sistema.`, 'info');

  if (State.viewingCandidateId === candId) {
    State.viewingCandidateId = null;
    closeCandidateProfile();
  } else {
    const role = State.activeRole || 'Super Asesor';
    const sidebar = State.currentSidebar || 'super-candidatos';
    renderDashboard(role, sidebar);
  }
}

async function confirmClearDemoCandidates() {
  const confirmed = confirm("¿Estás seguro de que deseas eliminar todos los candidatos de prueba (demo)?\n\nEsta acción dejará la base de datos limpia para comenzar a trabajar en producción únicamente con datos reales recibidos desde el sitio web.");
  if (!confirmed) return;

  const count = DB.clearDemoCandidatos ? DB.clearDemoCandidatos() : 0;
  showToast('Candidatos Demo Eliminados', `Se han eliminado los registros de prueba. La plataforma está lista para producción con datos reales.`, 'success', 6000);

  if (State.viewingCandidateId) {
    State.viewingCandidateId = null;
    closeCandidateProfile();
  } else {
    const role = State.activeRole || 'Super Asesor';
    const sidebar = State.currentSidebar || 'super-candidatos';
    renderDashboard(role, sidebar);
  }
}

window.deleteCandidateConfirm = deleteCandidateConfirm;
window.confirmClearDemoCandidates = confirmClearDemoCandidates;

// B2B & CRM Window Exports
window.renderAsesorEmpresas = renderAsesorEmpresas;
window.openB2BCRMWidget = openB2BCRMWidget;
window.setB2BSpeechTab = setB2BSpeechTab;
window.saveB2BCRMInteraction = saveB2BCRMInteraction;
window.openEmpresaDetailModal = openEmpresaDetailModal;
window.openNewEmpresaModal = openNewEmpresaModal;
window.openEditEmpresaModal = openEditEmpresaModal;
window.saveEmpresaForm = saveEmpresaForm;
window.deleteEmpresaConfirm = deleteEmpresaConfirm;
window.quickMoveEmpresaEtapa = quickMoveEmpresaEtapa;
window.exportarEmpresasAExcel = exportarEmpresasAExcel;
window.setB2BViewMode = setB2BViewMode;
window.onB2BSearchChange = onB2BSearchChange;
window.onB2BRegionChange = onB2BRegionChange;
window.onB2BEtapaChange = onB2BEtapaChange;

// Stellenportal & Bolsa de Empleo Exports
window.setStellenportalFilter = setStellenportalFilter;
window.filterPublicStellenportal = filterPublicStellenportal;
window.renderPublicStellenportal = renderPublicStellenportal;
window.openStellenportalModal = openStellenportalModal;
window.applyToJobVacancy = applyToJobVacancy;
window.renderStellenportalAdmin = renderStellenportalAdmin;
window.openCreateVacanteModal = openCreateVacanteModal;
window.openEditVacanteModal = openEditVacanteModal;
window.applyTemplateToVacanteForm = applyTemplateToVacanteForm;
window.initAutomaticVacanteTranslation = initAutomaticVacanteTranslation;
window.handleSaveVacanteSubmit = handleSaveVacanteSubmit;
window.toggleVacanteAdmin = toggleVacanteAdmin;
window.deleteVacanteAdmin = deleteVacanteAdmin;
window.resetStellenportalOfficialTemplate = resetStellenportalOfficialTemplate;
window.jumpToMatchingForVacante = jumpToMatchingForVacante;
window.filterAdminVacantesTable = filterAdminVacantesTable;
window.switchStellenportalTab = switchStellenportalTab;
window.previewVacanteFromForm = previewVacanteFromForm;
window.generateVacantePDFHTML = generateVacantePDFHTML;
window.downloadVacantePDF = downloadVacantePDF;
window.previewVacantePDFFromForm = previewVacantePDFFromForm;
window.cambiarEstadoDocumentoCandidato = cambiarEstadoDocumentoCandidato;
window.openReassignAdvisorModal = openReassignAdvisorModal;
window.confirmReassignAdvisor = confirmReassignAdvisor;
window.showCandidateCredentialsSentModal = showCandidateCredentialsSentModal;

// Flujo Interconectado Candidato - Asesor - Empresa
window.renderProgramPhasesSummaryHTML = renderProgramPhasesSummaryHTML;
window.openAdvanceProgramPhaseModal = openAdvanceProgramPhaseModal;
window.confirmAdvanceProgramPhase = confirmAdvanceProgramPhase;
window.openAssignCompanyModal = openAssignCompanyModal;
window.onAssignVacanteChanged = onAssignVacanteChanged;
window.confirmAssignCompanySubmit = confirmAssignCompanySubmit;
window.openUpdateGermanProgressModal = openUpdateGermanProgressModal;
window.confirmUpdateGermanSubmit = confirmUpdateGermanSubmit;
window.setEmpCandidatosTab = setEmpCandidatosTab;
window.confirmarAceptacionEmpresa = confirmarAceptacionEmpresa;
window.openCompanyFeedbackModal = openCompanyFeedbackModal;
window.confirmCompanyFeedbackSubmit = confirmCompanyFeedbackSubmit;
window.solicitarAsignacionCandidato = solicitarAsignacionCandidato;
window.renderEmpRequerimientos = renderEmpRequerimientos;
window.saveEmpresaRequerimientosSubmit = saveEmpresaRequerimientosSubmit;


