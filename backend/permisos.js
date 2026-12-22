/**
 * JN PALABRAS - ALCANCE DE DATOS POR ROL
 *
 * El equipo (Admin, Super Asesor, Asesor) ve y edita todo. El resto solo lo suyo:
 * - Candidato: su ficha, sus documentos, sus inscripciones, matchings y entrevistas.
 * - Empresa:   su empresa, sus vacantes y los candidatos presentados a ella.
 * - Socio:     su ficha de socio, sus comisiones, los candidatos que refirió (sin notas internas)
 *              y el estado de los documentos de esos candidatos (sin los archivos).
 * - Profesor:  candidatos (solo lectura), grupos, materiales, inscripciones y calificaciones.
 * De los usuarios, quien no es del equipo solo ve su propia cuenta y el nombre del equipo.
 */
const { STAFF_ROLES, hasRole } = require('./auth');

const esStaff = req => hasRole(req, ...STAFF_ROLES);
const yo = req => (req.auth && req.auth.sub) || null;
const miCorreo = req => String((req.auth && req.auth.correo) || '').trim().toLowerCase();
const texto = v => String(v || '').trim().toLowerCase();

// Lo mínimo de un miembro del equipo para mostrar su nombre y poder enviarle avisos.
function usuarioBasico(u) {
  return { id: u.id, nombre: u.nombre, roles: u.roles, avatar: u.avatar };
}

// Colecciones por registro que cada rol (fuera del equipo) puede crear o editar, siempre dentro de su alcance.
const ESCRITURA = {
  Profesor: ['grupos', 'materiales', 'inscripciones', 'calificaciones'],
  Candidato: ['documentos', 'entrevistas'],
  Empresa: ['entrevistas']
};

// Campos de la ficha que el propio candidato no puede cambiar (los decide el equipo).
const CAMPOS_CANDIDATO_SOLO_EQUIPO = [
  'id', 'id_usuario', 'correo', 'estado_solicitud', 'estado_proceso', 'estado_homologacion',
  'id_asesor', 'nombre_asesor', 'aprobado_por', 'fecha_aprobacion', 'puntaje_elegibilidad',
  'respuestas_elegibilidad', 'detalles_aplicacion', 'id_socio', 'id_empresa_asignada',
  'empresa_asignada_nombre', 'id_vacante_asignada', 'vacante_asignada_titulo', 'notas_internas',
  '_documentos_status', '_documentos_eliminados', 'certificado_idioma'
];

/**
 * Calcula, para quien hace la petición, qué candidatos, empresas, vacantes y registros le pertenecen.
 * `estado` = { usuarios, candidatos, empresas, vacantes }; `col` = función async que lista una colección.
 */
async function alcance(req, estado, col) {
  const staff = esStaff(req);
  const me = yo(req);
  const correo = miCorreo(req);
  const roles = (req.auth && req.auth.roles) || [];
  const tiene = r => roles.includes(r);
  const candidatos = estado.candidatos || [];
  const empresas = estado.empresas || [];
  const vacantes = estado.vacantes || [];
  const yoUsuario = (estado.usuarios || []).find(u => u.id === me) || {};

  const a = { staff, me, roles, propios: new Set(), empresaVe: new Set(), socioVe: new Set(),
    empresasPropias: new Set(), vacantesPropias: new Set(), sociosPropios: new Set(), empresasVisibles: new Set() };
  if (staff) return a;

  if (tiene('Candidato')) {
    candidatos.forEach(c => {
      if ((c.id_usuario && c.id_usuario === me) || (correo && texto(c.correo) === correo) || (yoUsuario.id_candidato && yoUsuario.id_candidato === c.id)) {
        a.propios.add(c.id);
        if (c.id_empresa_asignada) a.empresasVisibles.add(c.id_empresa_asignada);
      }
    });
  }

  if (tiene('Socio')) {
    a.sociosPropios.add(me);
    (await col('socios')).forEach(s => { if (s.id_usuario === me) a.sociosPropios.add(s.id); });
    candidatos.forEach(c => { if (c.id_socio && a.sociosPropios.has(c.id_socio)) a.socioVe.add(c.id); });
  }

  if (tiene('Empresa')) {
    const propias = empresas.filter(e => e.id_usuario === me);
    propias.forEach(e => { a.empresasPropias.add(e.id); a.empresasVisibles.add(e.id); });
    const nombres = propias.map(e => texto(e.nombre || e.nombre_clinica)).filter(Boolean);
    vacantes.forEach(v => {
      const nv = texto(v.empresa);
      if ((v.id_empresa && a.empresasPropias.has(v.id_empresa)) || (nv && nombres.some(n => nv.includes(n) || n.includes(nv)))) {
        a.vacantesPropias.add(v.id);
      }
    });
    const matchings = a.vacantesPropias.size ? await col('matchings') : [];
    candidatos.forEach(c => {
      const nombreAsignada = texto(c.empresa_asignada_nombre);
      if ((c.id_empresa_asignada && a.empresasPropias.has(c.id_empresa_asignada))
        || (nombreAsignada && nombres.some(n => nombreAsignada.includes(n)))
        || (c.id_vacante_asignada && a.vacantesPropias.has(c.id_vacante_asignada))
        || matchings.some(m => m.id_candidato === c.id && a.vacantesPropias.has(m.id_vacante))) {
        a.empresaVe.add(c.id);
      }
    });
  }
  return a;
}

function veCandidato(a, c) {
  if (!c) return false;
  if (a.staff || a.roles.includes('Profesor')) return true;
  return a.propios.has(c.id) || a.empresaVe.has(c.id) || a.socioVe.has(c.id);
}

// Lo que un aliado ve de sus referidos: contacto, test, fase, asesor y clínica (sin notas internas).
const CAMPOS_VISTA_ALIADO = [
  'id', 'nombre', 'correo', 'telefono', 'pais', 'edad', 'especialidad', 'nivel_aleman', 'anos_exp', 'foto',
  'estado_solicitud', 'estado_proceso', 'estado_homologacion', 'puntaje_elegibilidad', 'respuestas_elegibilidad',
  'id_asesor', 'nombre_asesor', 'id_empresa_asignada', 'empresa_asignada_nombre', 'vacante_asignada_titulo',
  'fecha_alta', 'fecha_aprobacion', 'id_socio', 'origen', 'notas_aliado', 'detalles_aplicacion', '_documentos_status'
];

/** Recorta la ficha según quién la mira (el candidato propio y el equipo la ven completa). */
function vistaCandidato(a, c) {
  if (!c || a.staff || a.propios.has(c.id) || a.empresaVe.has(c.id) || a.roles.includes('Profesor')) return c;
  if (!a.socioVe.has(c.id)) return c;
  const out = {};
  CAMPOS_VISTA_ALIADO.forEach(k => { if (c[k] !== undefined) out[k] = c[k]; });
  return out;
}

// De los documentos de un referido, el aliado ve el estado, nunca el archivo.
const CAMPOS_DOC_ALIADO = ['id', 'id_candidato', 'nombre', 'categoria', 'tipo', 'estado', 'fecha', 'version'];

/** Recorta un registro de colección según quién lo mira. */
function vistaRegistro(a, col, r) {
  if (!r || a.staff || col !== 'documentos' || a.propios.has(r.id_candidato)) return r;
  const out = {};
  CAMPOS_DOC_ALIADO.forEach(k => { if (r[k] !== undefined) out[k] = r[k]; });
  return out;
}

function veEmpresa(a, e) {
  return Boolean(e) && (a.staff || a.empresasVisibles.has(e.id));
}

// Lo que ve de la clínica un candidato asignado; la propia empresa ve además su contacto y su demanda.
// Las notas, el historial de llamadas y la etapa comercial son internos del equipo.
const CAMPOS_EMPRESA_PUBLICOS = ['id', 'nombre', 'nombre_clinica', 'tipo_centro', 'region_alemania', 'ciudad', 'direccion', 'sitio_web', 'numero_camas', 'activo'];
const CAMPOS_EMPRESA_PROPIA = [...CAMPOS_EMPRESA_PUBLICOS, 'id_usuario', 'contacto_nombre', 'contacto_cargo', 'correo_contacto',
  'telefono', 'especialidades_requeridas', 'plazas_solicitadas', 'nivel_aleman_solicitado', 'urgencia', 'alojamiento',
  'requerimientos_contratacion', 'fecha_creacion', 'version'];
function vistaEmpresa(a, e) {
  if (!e || a.staff) return e;
  const out = {};
  (a.empresasPropias.has(e.id) ? CAMPOS_EMPRESA_PROPIA : CAMPOS_EMPRESA_PUBLICOS).forEach(k => { if (e[k] !== undefined) out[k] = e[k]; });
  return out;
}

/** ¿Puede ver este registro de la colección? */
function veRegistro(a, col, r) {
  if (!r) return false;
  if (a.staff) return true;
  const profesor = a.roles.includes('Profesor');
  const candidatoPropio = r.id_candidato && a.propios.has(r.id_candidato);
  switch (col) {
    case 'documentos': return Boolean(candidatoPropio) || Boolean(r.id_candidato && a.socioVe.has(r.id_candidato));
    case 'grupos':
    case 'materiales': return profesor || a.roles.includes('Candidato');
    case 'inscripciones':
    case 'calificaciones': return profesor || Boolean(candidatoPropio);
    case 'matchings': return Boolean(candidatoPropio) || a.vacantesPropias.has(r.id_vacante);
    case 'entrevistas':
      return Boolean(candidatoPropio) || (r.id_usuario_candidato && r.id_usuario_candidato === a.me)
        || (r.id_usuario_empresa && r.id_usuario_empresa === a.me)
        || (a.roles.includes('Empresa') && r.id_candidato && a.empresaVe.has(r.id_candidato));
    case 'socios': return a.sociosPropios.has(r.id) && r.id_usuario === a.me;
    case 'comisiones': return Boolean(r.id_socio) && a.sociosPropios.has(r.id_socio);
    default: return false;
  }
}

/** ¿Puede crear o editar este registro? `anterior` es el registro guardado (o null si es nuevo). */
function puedeEscribirRegistro(a, col, anterior, nuevo) {
  if (a.staff) return true;
  const permitido = a.roles.some(r => (ESCRITURA[r] || []).includes(col));
  if (!permitido) return false;
  if (anterior && !veRegistro(a, col, anterior)) return false;
  // Un aliado ve los documentos de sus referidos, pero solo el propio candidato los sube.
  if (col === 'documentos' && !a.propios.has((nuevo && nuevo.id_candidato) || (anterior && anterior.id_candidato))) return false;
  return veRegistro(a, col, { ...(anterior || {}), ...nuevo });
}

/** Usuarios que puede ver quien pregunta (ya sin contraseñas). */
function usuariosVisibles(a, usuarios) {
  if (a.staff) return usuarios;
  return usuarios
    .filter(u => u.id === a.me || (Array.isArray(u.roles) && u.roles.some(r => STAFF_ROLES.includes(r))))
    .map(u => (u.id === a.me ? u : usuarioBasico(u)));
}

/** Quita de los cambios del candidato los campos que solo decide el equipo. */
function cambiosPermitidosCandidato(a, cambios) {
  if (a.staff) return cambios;
  const limpio = { ...cambios };
  CAMPOS_CANDIDATO_SOLO_EQUIPO.forEach(k => delete limpio[k]);
  return limpio;
}

module.exports = {
  esStaff, yo, alcance, veCandidato, vistaCandidato, vistaRegistro, CAMPOS_VISTA_ALIADO, veEmpresa, vistaEmpresa, veRegistro, puedeEscribirRegistro,
  usuariosVisibles, usuarioBasico, cambiosPermitidosCandidato, CAMPOS_CANDIDATO_SOLO_EQUIPO
};
