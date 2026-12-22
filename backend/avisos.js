/** JN PALABRAS - Avisos internos: notificación en la plataforma + correo al equipo. */
const DB = require('./database.js');
const store = require('./store');

const parseRoles = r => {
  if (Array.isArray(r)) return r;
  try { return [].concat(JSON.parse(r)); } catch (e) { return r ? [r] : []; }
};

/**
 * Avisa a los usuarios activos con alguno de `roles`. `correo(destinatarios)` envía el correo.
 * No lanza: cuando se llama, los datos ya están guardados.
 */
async function avisarEquipo({ roles, tipo, titulo, mensaje, correo }) {
  try {
    const equipo = ((await DB.getAllUsuariosAsync()) || []).filter(u => u.activo !== false && parseRoles(u.roles).some(r => roles.includes(r)));
    await store.asegurarEsquema();
    for (const u of equipo) {
      await store.notificaciones.insert({ id_usuario_dest: u.id, tipo, titulo, mensaje, leida: false, fecha: new Date().toISOString() }, null);
    }
    await correo(equipo.map(u => u.correo));
  } catch (e) {
    console.warn(`Aviso al equipo (${tipo}):`, e.message);
  }
}

module.exports = { avisarEquipo };
