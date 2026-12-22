/** JN PALABRAS - Alta masiva de candidatos por el equipo (Excel). */
const DB = require('./database.js');
const Email = require('./email');

const MAX_LOTE = 100;
const TEXTOS = { nombre: 200, correo: 254, telefono: 30, pais: 100, especialidad: 150, profesion: 150, estado_proceso: 100, notas_internas: 10000 };
const telefonoLimpio = t => String(t || '').replace(/\D/g, '');

function limpiar(fila) {
  const f = {};
  for (const [k, max] of Object.entries(TEXTOS)) {
    const v = fila && fila[k] != null ? String(fila[k]).replace(/\u0000/g, '').trim() : '';
    if (v.length > max) return { error: `"${k}" es demasiado largo (máximo ${max} caracteres)` };
    if (v) f[k] = v;
  }
  if (!f.nombre) return { error: 'Falta el nombre' };
  if (f.correo && !Email.correoValido(f.correo)) return { error: 'El correo no es válido' };
  if (!f.correo && !f.telefono) return { error: 'Falta el correo o el teléfono' };
  if (f.correo) f.correo = f.correo.toLowerCase();
  const nivel = String((fila && fila.nivel_aleman) || '').toUpperCase().match(/\b(A1|A2|B1|B2|C1|C2|FSP)\b/);
  f.nivel_aleman = nivel ? nivel[1] : 'Ninguno';
  for (const k of ['edad', 'anos_exp']) {
    const n = parseInt(fila && fila[k], 10);
    if (n >= 0 && n <= 100) f[k] = n;
  }
  return { ficha: f };
}

/** Omite a quien ya está (mismo correo o mismo teléfono) y explica las filas que no se pueden guardar. */
async function importar(filas, autor) {
  const correos = new Set();
  const telefonos = new Set();
  const anotar = c => {
    if (c.correo) correos.add(String(c.correo).trim().toLowerCase());
    const t = telefonoLimpio(c.telefono);
    if (t.length >= 7) telefonos.add(t);
  };
  ((await DB.getCandidatosAsync()) || []).forEach(anotar);

  const r = { creados: [], omitidos: 0, errores: [] };
  for (const [i, fila] of filas.entries()) {
    const { ficha, error } = limpiar(fila);
    if (error) { r.errores.push({ fila: i, error }); continue; }
    if ((ficha.correo && correos.has(ficha.correo)) || telefonos.has(telefonoLimpio(ficha.telefono))) { r.omitidos++; continue; }
    const estado = ficha.estado_proceso || 'Lead Nuevo';
    // Un lead nuevo pasa por la Bandeja, como el alta manual; quien ya está en una fase posterior ya fue admitido.
    const nuevo = estado.toLowerCase() === 'lead nuevo';
    r.creados.push(await DB.createCandidatoAsync({
      ...ficha,
      especialidad: ficha.especialidad || ficha.profesion || '',
      estado_proceso: estado,
      estado_homologacion: 'Pendiente',
      origen: 'Importación Excel',
      ...(nuevo ? { estado_solicitud: 'Pendiente' }
        : { estado_solicitud: 'Aprobada', aprobado_por: autor, fecha_aprobacion: new Date().toISOString() })
    }));
    anotar(ficha);
  }
  return r;
}

module.exports = { importar, MAX_LOTE };
