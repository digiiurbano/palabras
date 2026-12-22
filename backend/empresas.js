/**
 * JN PALABRAS - EMPRESAS / CLÍNICAS (B2B)
 *
 * Con PostgreSQL la ficha vive en la tabla `empresas`: las columnas clásicas (COLUMNAS) más el
 * resto en `datos` (JSONB). Sin PostgreSQL, en data.json (desarrollo local).
 * Los errores de la base de datos se propagan: nunca se da por guardado algo que no lo está.
 */
const crypto = require('crypto');
const { isPostgresConfigured, query } = require('./db/pool');
const { ConflictoVersion, asegurarEsquema } = require('./store');
const DB = require('./database.js');

const ETAPA_INICIAL = 'Lead B2B Nuevo';

// Campos de texto admitidos y su longitud máxima.
const TEXTOS = {
  nombre_clinica: 300, tipo_centro: 150, region_alemania: 150, ciudad: 150, direccion: 500,
  contacto_nombre: 200, correo_contacto: 255, telefono: 100, sitio_web: 500,
  contacto_cargo: 200, nivel_aleman_solicitado: 100, etapa_b2b: 100, origen_lead: 150, urgencia: 150,
  alojamiento: 500, asesor_asignado: 200, etiqueta: 200, notas: 10000
};
const ENTEROS = ['numero_camas', 'plazas_solicitadas'];
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const COLUMNAS = ['id_usuario', 'nombre_clinica', 'tipo_centro', 'region_alemania', 'ciudad', 'direccion', 'contacto_nombre',
  'correo_contacto', 'telefono', 'sitio_web', 'numero_camas', 'activo'];

// Lo que una empresa puede cambiar de su propia ficha (el resto lo gestiona el equipo).
const EDITABLE_POR_EMPRESA = ['tipo_centro', 'region_alemania', 'ciudad', 'direccion', 'contacto_nombre', 'contacto_cargo',
  'correo_contacto', 'telefono', 'sitio_web', 'numero_camas', 'requerimientos_contratacion'];

class DatosNoValidos extends Error {}

const esObjeto = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const clave = e => `${String(e.nombre_clinica || e.nombre || '').trim().toLowerCase()}|${String(e.ciudad || '').trim().toLowerCase()}`;

/** Deja solo los campos conocidos, con su tipo. Lanza DatosNoValidos si algo no se puede guardar. */
function limpiar(entrada) {
  if (!esObjeto(entrada)) throw new DatosNoValidos('Datos de empresa no válidos');
  const out = {};
  if (entrada.nombre_clinica === undefined && entrada.nombre !== undefined) entrada = { ...entrada, nombre_clinica: entrada.nombre };
  // Cuenta de la clínica: solo la vincula el equipo (ver EDITABLE_POR_EMPRESA y crearSolicitud).
  if (entrada.id_usuario !== undefined) {
    out.id_usuario = entrada.id_usuario || null;
    if (out.id_usuario && (typeof out.id_usuario !== 'string' || (isPostgresConfigured() && !UUID.test(out.id_usuario)))) {
      throw new DatosNoValidos('La cuenta de usuario indicada no es válida');
    }
  }
  for (const [k, max] of Object.entries(TEXTOS)) {
    if (entrada[k] === undefined) continue;
    const v = entrada[k] === null ? '' : entrada[k];
    if (typeof v !== 'string' && typeof v !== 'number') throw new DatosNoValidos(`El campo "${k}" no es válido`);
    const t = String(v).replace(/\u0000/g, '').trim();
    if (t.length > max) throw new DatosNoValidos(`El campo "${k}" es demasiado largo (máximo ${max} caracteres)`);
    out[k] = t;
  }
  for (const k of ENTEROS) {
    if (entrada[k] === undefined) continue;
    const n = parseInt(entrada[k], 10);
    if (n > 1000000 || n < 0) throw new DatosNoValidos(`El campo "${k}" no es válido`);
    out[k] = Number.isFinite(n) ? n : (k === 'numero_camas' ? null : 0);
  }
  if (entrada.especialidades_requeridas !== undefined) {
    const lista = Array.isArray(entrada.especialidades_requeridas) ? entrada.especialidades_requeridas : [entrada.especialidades_requeridas];
    out.especialidades_requeridas = lista.filter(s => typeof s === 'string' && s.trim()).slice(0, 50).map(s => s.trim().slice(0, 150));
  }
  if (entrada.requerimientos_contratacion !== undefined) {
    const r = entrada.requerimientos_contratacion;
    if (!esObjeto(r) || JSON.stringify(r).length > 20000) throw new DatosNoValidos('Requerimientos no válidos');
    out.requerimientos_contratacion = r;
  }
  if (typeof entrada.activo === 'boolean') out.activo = entrada.activo;
  if (out.nombre_clinica === '') throw new DatosNoValidos('El nombre de la clínica es obligatorio');
  return out;
}

function aLista(v) {
  if (typeof v === 'string' && v.trim().startsWith('[')) {
    try { return JSON.parse(v); } catch (e) { return []; }
  }
  return v;
}

/** Fila de PostgreSQL → objeto de la web. */
function aFicha(fila) {
  if (!fila) return null;
  const { datos, ...columnas } = fila;
  const ficha = { ...columnas, ...(esObjeto(datos) ? datos : {}) };
  ['id', 'version', 'fecha_creacion', ...COLUMNAS].forEach(k => { ficha[k] = columnas[k]; });
  ficha.historial_crm = aLista(ficha.historial_crm) || [];
  if (ficha.contactos) ficha.contactos = aLista(ficha.contactos);
  return ficha;
}

function separar(campos) {
  const cols = {};
  const datos = {};
  Object.entries(campos).forEach(([k, v]) => { (COLUMNAS.includes(k) ? cols : datos)[k] = v; });
  return { cols, datos };
}

async function listar() {
  if (!isPostgresConfigured()) return (DB.get().empresas || []);
  await asegurarEsquema();
  return (await query('SELECT * FROM empresas ORDER BY fecha_creacion DESC;')).rows.map(aFicha);
}

async function obtener(id) {
  if (!isPostgresConfigured()) return (DB.get().empresas || []).find(e => e.id === id) || null;
  await asegurarEsquema();
  return aFicha((await query('SELECT * FROM empresas WHERE id::text = $1 LIMIT 1;', [String(id)])).rows[0]);
}

function interaccionNueva(i, asesor) {
  const texto = (v, max, defecto) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : defecto);
  return {
    id: 'crm-' + crypto.randomUUID(),
    fecha: new Date().toISOString(),
    asesor: texto(asesor, 200, 'Asesor JN Palabras'),
    tipo: texto(i.tipo, 100, 'Llamada Telefónica'),
    resultado: texto(i.resultado, 200, 'Contacto realizado'),
    notas: texto(i.notas, 10000, ''),
    proxima_cita: texto(i.proxima_cita, 40, null)
  };
}

async function crear(entrada, { interaccion = null } = {}) {
  const limpio = limpiar(entrada);
  if (!limpio.nombre_clinica) throw new DatosNoValidos('El nombre de la clínica es obligatorio');
  const ahora = new Date().toISOString();
  const ficha = {
    tipo_centro: 'Klinikum', nivel_aleman_solicitado: 'B2', plazas_solicitadas: 0, especialidades_requeridas: [],
    activo: true, ...limpio,
    etapa_b2b: limpio.etapa_b2b || ETAPA_INICIAL,
    historial_crm: interaccion ? [interaccion] : [],
    fecha_ultimo_contacto: ahora
  };
  const id = crypto.randomUUID();
  if (!isPostgresConfigured()) {
    const db = DB.get();
    if (!Array.isArray(db.empresas)) db.empresas = [];
    const nueva = { id_usuario: null, ...ficha, id, version: 1, fecha_creacion: ahora };
    db.empresas.unshift(nueva);
    DB.save(db);
    return nueva;
  }
  await asegurarEsquema();
  const { cols, datos } = separar(ficha);
  const nombres = ['id', ...Object.keys(cols), 'datos', 'fecha_creacion'];
  const valores = [id, ...Object.values(cols), JSON.stringify(datos), ahora];
  const res = await query(
    `INSERT INTO empresas (${nombres.join(', ')}) VALUES (${nombres.map((_, i) => '$' + (i + 1)).join(', ')}) RETURNING *;`, valores);
  return aFicha(res.rows[0]);
}

/** Guarda `campos` (ya limpios) solo si la ficha sigue en `version`; devuelve null si ya no lo está. */
async function guardarSi(actual, campos) {
  const version = actual.version || 1;
  if (!isPostgresConfigured()) {
    const db = DB.get();
    const i = db.empresas.findIndex(e => e.id === actual.id);
    if (i === -1 || (db.empresas[i].version || 1) !== version) return null;
    db.empresas[i] = { ...db.empresas[i], ...campos, version: version + 1 };
    DB.save(db);
    return db.empresas[i];
  }
  const { cols, datos } = separar(campos);
  const vals = Object.values(cols);
  const sets = Object.keys(cols).map((c, i) => `${c} = $${i + 1}`);
  vals.push(JSON.stringify(datos)); sets.push(`datos = datos || $${vals.length}::jsonb`, 'version = version + 1');
  vals.push(String(actual.id), version);
  const res = await query(
    `UPDATE empresas SET ${sets.join(', ')} WHERE id::text = $${vals.length - 1} AND version = $${vals.length} RETURNING *;`, vals);
  return aFicha(res.rows[0]);
}

/**
 * Lee, calcula los cambios y guarda. Con `version`, si otra persona editó antes → ConflictoVersion.
 * Sin ella (mover de etapa, anotar una llamada) se reintenta sobre la ficha más reciente.
 */
async function modificar(id, version, calcular) {
  for (let intento = 0; intento < 5; intento++) {
    const actual = await obtener(id);
    if (!actual) return null;
    if (version != null && Number(version) !== (actual.version || 1)) throw new ConflictoVersion(actual);
    const guardada = await guardarSi(actual, calcular(actual));
    if (guardada) return guardada;
  }
  throw new ConflictoVersion(await obtener(id));
}

function actualizar(id, entrada, { version, soloEmpresa = false } = {}) {
  let campos = limpiar(entrada);
  if (soloEmpresa) campos = Object.fromEntries(Object.entries(campos).filter(([k]) => EDITABLE_POR_EMPRESA.includes(k)));
  return modificar(id, version, () => ({ ...campos, fecha_actualizacion: new Date().toISOString() }));
}

/** Anota una llamada o reunión y, si procede, cambia etapa y plazas en la misma operación. */
function anotar(id, entrada, asesor) {
  if (!esObjeto(entrada) || typeof entrada.notas !== 'string' || !entrada.notas.trim()) throw new DatosNoValidos('Escribe una nota sobre la llamada');
  const cambios = {};
  if (entrada.nueva_etapa) cambios.etapa_b2b = entrada.nueva_etapa;
  if (entrada.plazas_solicitadas !== undefined) cambios.plazas_solicitadas = entrada.plazas_solicitadas;
  const campos = limpiar(cambios);
  const nueva = interaccionNueva(entrada, asesor);
  return modificar(id, null, actual => ({
    ...campos, historial_crm: [nueva, ...(actual.historial_crm || [])], fecha_ultimo_contacto: nueva.fecha
  }));
}

/** Borra la ficha. Devuelve { vacantes: n } sin borrar nada si tiene vacantes (se borrarían en cascada). */
async function borrar(id) {
  if (!isPostgresConfigured()) {
    const db = DB.get();
    if (!(db.empresas || []).some(e => e.id === id)) return null;
    const n = (db.vacantes || []).filter(v => v.id_empresa === id).length;
    if (n) return { vacantes: n };
    db.empresas = db.empresas.filter(e => e.id !== id);
    DB.save(db);
    return { borrada: true };
  }
  await asegurarEsquema();
  const res = await query(
    `DELETE FROM empresas e WHERE e.id::text = $1
       AND NOT EXISTS (SELECT 1 FROM vacantes v WHERE v.id_empresa::text = e.id::text);`, [String(id)]);
  if (res.rowCount) return { borrada: true };
  const n = (await query('SELECT count(*)::int AS n FROM vacantes WHERE id_empresa::text = $1;', [String(id)])).rows[0].n;
  return n ? { vacantes: n } : null;
}

/** Alta masiva (Excel). Omite las que ya existen (mismo nombre y ciudad) y explica las que no se pueden guardar. */
async function importar(filas) {
  const vistas = new Set((await listar()).map(clave));
  const r = { creadas: [], omitidas: 0, errores: [] };
  for (const [i, f] of filas.entries()) {
    try {
      const limpia = limpiar(f);
      if (vistas.has(clave(limpia))) { r.omitidas++; continue; }
      r.creadas.push(await crear({ ...limpia, origen_lead: 'Importación Excel' }));
      vistas.add(clave(limpia));
    } catch (e) {
      if (!(e instanceof DatosNoValidos)) throw e;
      r.errores.push({ fila: i, error: e.message });
    }
  }
  return r;
}

/** Solicitud pública: solo los campos del formulario; etapa, origen y notas los pone el servidor. */
function crearSolicitud(b) {
  if (!esObjeto(b)) throw new DatosNoValidos('Solicitud no válida');
  for (const k of ['nombre_clinica', 'ciudad', 'contacto_nombre', 'correo_contacto', 'telefono']) {
    if (typeof b[k] !== 'string' || !b[k].trim()) throw new DatosNoValidos('Faltan datos: institución, ciudad, persona de contacto, correo y teléfono son obligatorios');
  }
  const permitidos = ['nombre_clinica', 'tipo_centro', 'region_alemania', 'ciudad', 'numero_camas', 'especialidades_requeridas',
    'plazas_solicitadas', 'nivel_aleman_solicitado', 'urgencia', 'alojamiento', 'contacto_nombre', 'contacto_cargo', 'correo_contacto', 'telefono'];
  const datos = {};
  permitidos.forEach(k => { if (b[k] !== undefined) datos[k] = b[k]; });
  const requisitos = typeof b.requisitos === 'string' ? b.requisitos.trim() : '';
  if (requisitos.length > 5000) throw new DatosNoValidos('Los requisitos son demasiado largos (máximo 5000 caracteres)');
  const reunion = typeof b.fecha_reunion === 'string' && !Number.isNaN(Date.parse(b.fecha_reunion)) ? b.fecha_reunion.slice(0, 40) : null;
  // El formulario ofrece rangos ("Más de 15"): se guarda el primer número y el texto completo en las notas.
  const plazas = String(b.plazas_solicitadas ?? '').trim().slice(0, 100);
  datos.plazas_solicitadas = (plazas.match(/\d{1,5}/) || [0])[0];
  datos.notas = `Solicitud vía web. Plazas: ${plazas || 'sin indicar'}. Preferencia reunión: ${reunion || 'A convenir'}. Requisitos: ${requisitos || 'Ninguno'}.`;
  datos.origen_lead = 'Formulario Web Hospitales';
  datos.etapa_b2b = ETAPA_INICIAL;
  const interaccion = reunion ? interaccionNueva({
    tipo: 'Solicitud Web', resultado: 'Reunión Solicitada por Hospital',
    notas: `El hospital solicitó reunión para: ${reunion}.`, proxima_cita: reunion
  }, 'Sistema Web') : null;
  return crear(datos, { interaccion });
}

module.exports = { listar, obtener, crear, actualizar, anotar, borrar, importar, crearSolicitud, aFicha, DatosNoValidos };
