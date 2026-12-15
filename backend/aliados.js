/**
 * JN PALABRAS - ALIADOS (rol "Socio")
 *
 * - Enlace propio: cada aliado tiene un código (?ref=CÓDIGO); las solicitudes que llegan
 *   por ese enlace quedan asignadas a él.
 * - Duplicados: un candidato se atribuye siempre a quien lo trajo primero (o a nadie si
 *   llegó directo). Al aliado que llega después se le avisa.
 * - Avisos (notificación + correo) al aliado: referido nuevo por su enlace, solicitud
 *   aprobada o descartada, cambio de fase, comisión generada y tramo pagado.
 * - Comisiones: % sobre lo que factura JN, repartido en tramos que fija el equipo.
 */
const DB = require('./database.js');
const store = require('./store');
const Email = require('./email');

const ROL = 'Socio';
const MAX_LOTE = 200;
const texto = v => String(v == null ? '' : v).trim();
const parseRoles = r => Array.isArray(r) ? r : (typeof r === 'string' ? (() => { try { return JSON.parse(r); } catch (e) { return [r]; } })() : []);
const esAliado = u => Boolean(u) && u.activo !== false && parseRoles(u.roles).includes(ROL);
const redondear = n => Math.round(Number(n) * 100) / 100;

/** Código del enlace de referido: estable, derivado del id del usuario. */
function codigoDe(idUsuario) {
  const limpio = String(idUsuario || '').replace(/[^a-z0-9]/gi, '').toLowerCase();
  // Ids cortos (modo local, p. ej. 'u-1797…') completos; UUID: 12 primeros caracteres hex.
  return limpio.length <= 16 ? limpio : limpio.slice(0, 12);
}
function enlaceDe(idUsuario) {
  return `${Email.appUrl()}/?ref=${codigoDe(idUsuario)}`;
}

async function usuarios() {
  return (await DB.getAllUsuariosAsync()) || [];
}
async function aliadoPorId(id) {
  return (await usuarios()).find(u => u.id === id && esAliado(u)) || null;
}
async function aliadoPorCodigo(codigo) {
  const c = texto(codigo).toLowerCase();
  if (!/^[a-z0-9]{4,16}$/.test(c)) return null;
  return (await usuarios()).find(u => esAliado(u) && codigoDe(u.id) === c) || null;
}
async function listarAliados() {
  return (await usuarios()).filter(esAliado);
}

// ── AVISOS ───────────────────────────────────────────────────────
/** Notificación en la plataforma + correo al aliado. Nunca lanza: un aviso no debe romper la operación. */
async function avisar(idAliado, { tipo, titulo, mensaje, asunto, parrafos }) {
  try {
    const u = await aliadoPorId(idAliado);
    if (!u) return;
    await store.asegurarEsquema();
    await store.notificaciones.insert({
      id_usuario_dest: u.id, tipo, titulo, mensaje, leida: false, fecha: new Date().toISOString()
    }, null);
    if (Email.correoValido(u.correo)) {
      await Email.correoAvisoAliado({ correo: u.correo, nombre: u.nombre, asunto, titulo, parrafos: parrafos || [mensaje] });
    }
  } catch (e) {
    console.warn('Aviso al aliado:', e.message);
  }
}

/** Avisa al equipo (Asesores y Super Asesores) de una solicitud nueva y confirma al candidato. */
function avisarEquipoNuevaSolicitud(cand) {
  DB.notificarNuevaSolicitudAsync(cand).catch(e => console.warn('Aviso de notificación:', e.message));
  if (Email.correoValido(cand.correo)) Email.correoConfirmacionSolicitud(cand).catch(() => {});
  usuarios().then(lista => {
    const equipo = lista
      .filter(u => u.activo !== false && parseRoles(u.roles).some(r => r === 'Asesor' || r === 'Super Asesor'))
      .map(u => u.correo);
    return Email.correoAvisoEquipo(equipo, cand);
  }).catch(e => console.warn('Aviso por correo al equipo:', e.message));
}

const describir = c => [c.especialidad, c.pais].filter(Boolean).join(' · ');

/** Tras cambiar un candidato: avisa a su aliado si fue aprobado, descartado o cambió de fase. */
async function alCambiarCandidato(antes, despues) {
  if (!antes || !despues || !despues.id_socio) return;
  const nombre = despues.nombre || 'Tu referido';
  if (despues.estado_solicitud !== antes.estado_solicitud && despues.estado_solicitud === 'Aprobada') {
    return avisar(despues.id_socio, {
      tipo: 'Referido_Aprobado', titulo: '✅ Referido aprobado',
      mensaje: `La solicitud de ${nombre} ha sido aprobada y comienza el proceso con JN Palabras.`,
      asunto: `${nombre} ha sido aprobado/a`
    });
  }
  if (despues.estado_solicitud !== antes.estado_solicitud && despues.estado_solicitud === 'Descartada') {
    return avisar(despues.id_socio, {
      tipo: 'Referido_Descartado', titulo: 'Solicitud de referido descartada',
      mensaje: `La solicitud de ${nombre} ha sido revisada y no continuará en el programa por ahora.`,
      asunto: `Actualización sobre ${nombre}`
    });
  }
  if (despues.estado_proceso && despues.estado_proceso !== antes.estado_proceso) {
    return avisar(despues.id_socio, {
      tipo: 'Referido_Fase', titulo: '📈 Tu referido avanzó de fase',
      mensaje: `${nombre} pasó a la fase "${despues.estado_proceso}".`,
      asunto: `${nombre}: nueva fase del proceso`
    });
  }
}

// ── REFERIDOS ────────────────────────────────────────────────────
// Lo que un aliado puede indicar al registrar a alguien (el resto lo decide el equipo).
const CAMPOS_REFERIDO = ['nombre', 'correo', 'telefono', 'pais', 'especialidad', 'nivel_aleman', 'edad', 'anos_exp', 'notas_aliado'];

function limpiarReferido(datos) {
  const out = {};
  CAMPOS_REFERIDO.forEach(k => {
    if (datos[k] === undefined || datos[k] === null || datos[k] === '') return;
    out[k] = typeof datos[k] === 'string' ? datos[k].trim().slice(0, k === 'notas_aliado' ? 2000 : 200) : datos[k];
  });
  if (out.edad !== undefined) { const n = parseInt(out.edad, 10); out.edad = Number.isFinite(n) ? n : null; }
  if (out.anos_exp !== undefined) { const n = parseInt(out.anos_exp, 10); out.anos_exp = Number.isFinite(n) ? n : 0; }
  if (out.correo) out.correo = String(out.correo).toLowerCase();
  return out;
}

/**
 * Un aliado registra a un candidato (formulario o carga masiva).
 * Devuelve { creado } o { duplicado: true } o { error }.
 */
async function registrarReferido(idAliado, datos) {
  const ficha = limpiarReferido(datos || {});
  if (!ficha.nombre) return { error: 'Falta el nombre' };
  if (!Email.correoValido(ficha.correo)) return { error: 'Falta un correo válido' };
  if (await DB.getCandidatoPorCorreoAsync(ficha.correo)) return { duplicado: true };
  const creado = await DB.createCandidatoAsync({
    ...ficha,
    id_socio: idAliado,
    origen: 'Aliado',
    estado_solicitud: 'Pendiente',
    estado_proceso: 'Lead Nuevo',
    estado_homologacion: 'Pendiente'
  });
  avisarEquipoNuevaSolicitud(creado);
  return { creado };
}

async function registrarLote(idAliado, filas) {
  if (!Array.isArray(filas) || !filas.length) return { error: 'El archivo no tiene filas' };
  if (filas.length > MAX_LOTE) return { error: `Máximo ${MAX_LOTE} candidatos por archivo` };
  const resultados = [];
  const vistos = new Set();
  for (let i = 0; i < filas.length; i++) {
    const fila = filas[i] && typeof filas[i] === 'object' ? filas[i] : {};
    const correo = texto(fila.correo).toLowerCase();
    if (correo && vistos.has(correo)) { resultados.push({ fila: i + 2, estado: 'duplicado', nombre: fila.nombre }); continue; }
    if (correo) vistos.add(correo);
    const r = await registrarReferido(idAliado, fila);
    resultados.push({
      fila: i + 2, // fila 1 = cabecera del Excel
      nombre: texto(fila.nombre),
      estado: r.creado ? 'creado' : r.duplicado ? 'duplicado' : 'error',
      error: r.error
    });
  }
  return {
    resultados,
    creados: resultados.filter(r => r.estado === 'creado').length,
    duplicados: resultados.filter(r => r.estado === 'duplicado').length,
    errores: resultados.filter(r => r.estado === 'error').length
  };
}

/**
 * Solicitud pública que llega con ?ref=CÓDIGO. Devuelve el id_socio que corresponde:
 * el del aliado, salvo que el correo ya existiera (entonces se respeta al primero).
 */
async function atribuirSolicitudPublica(ref, correo) {
  const aliado = ref ? await aliadoPorCodigo(ref) : null;
  const existente = correo ? await DB.getCandidatoPorCorreoAsync(correo) : null;
  if (existente) {
    if (aliado && existente.id_socio !== aliado.id) {
      avisar(aliado.id, {
        tipo: 'Referido_Duplicado', titulo: 'Referido ya registrado',
        mensaje: `${correo} completó el test con tu enlace, pero ya estaba registrado/a en JN Palabras antes, así que no cuenta como referido tuyo.`,
        asunto: 'Una persona de tu enlace ya estaba registrada'
      });
    }
    return { id_socio: existente.id_socio || null, aliado: null };
  }
  return { id_socio: aliado ? aliado.id : null, aliado };
}

/** Tras crear un candidato por el enlace de un aliado. */
function avisarNuevoReferido(aliado, cand) {
  if (!aliado || !cand) return;
  avisar(aliado.id, {
    tipo: 'Nuevo_Referido', titulo: '📥 Nuevo referido recibido',
    mensaje: `${cand.nombre || 'Una persona'}${describir(cand) ? ` (${describir(cand)})` : ''} completó el test de elegibilidad con tu enlace. El equipo revisará su solicitud.`,
    asunto: 'Nuevo referido por tu enlace'
  });
}

// ── COMISIONES ───────────────────────────────────────────────────
/** Recalcula importes en el servidor: comisión = facturado × %; cada tramo = comisión × % del tramo. */
function normalizarComision(c) {
  const facturado = Math.max(0, Number(c.importe_facturado) || 0);
  const porcentaje = Math.min(100, Math.max(0, Number(c.porcentaje) || 0));
  const monto = redondear(facturado * porcentaje / 100);
  const tramos = (Array.isArray(c.tramos) ? c.tramos : []).slice(0, 12).map((t, i) => {
    const pct = Math.min(100, Math.max(0, Number(t && t.porcentaje) || 0));
    const pagado = t && t.estado === 'Pagado';
    return {
      id: texto(t && t.id) || `t${i + 1}`,
      concepto: texto(t && t.concepto).slice(0, 120) || `Tramo ${i + 1}`,
      porcentaje: pct,
      monto: redondear(monto * pct / 100),
      estado: pagado ? 'Pagado' : 'Pendiente',
      fecha_pago: pagado ? (texto(t.fecha_pago) || new Date().toISOString().split('T')[0]) : null,
      referencia_pago: texto(t && t.referencia_pago).slice(0, 120) || null
    };
  });
  const pagado = redondear(tramos.filter(t => t.estado === 'Pagado').reduce((s, t) => s + t.monto, 0));
  const estado = c.estado === 'Cancelada' ? 'Cancelada'
    : (tramos.length && tramos.every(t => t.estado === 'Pagado')) ? 'Pagada'
      : pagado > 0 ? 'Parcialmente pagada' : 'Pendiente';
  return {
    ...c,
    importe_facturado: facturado,
    porcentaje,
    monto,
    moneda: texto(c.moneda) || 'EUR',
    tramos,
    pagado,
    pendiente: estado === 'Cancelada' ? 0 : redondear(monto - pagado),
    estado,
    fecha_devengamiento: c.fecha_devengamiento || new Date().toISOString().split('T')[0]
  };
}

function validarComision(c) {
  if (!texto(c.id_socio)) return 'Elige el aliado';
  if (!texto(c.id_candidato)) return 'Elige el candidato';
  if (!(Number(c.importe_facturado) > 0)) return 'Indica el importe facturado';
  if (!(Number(c.porcentaje) > 0)) return 'Indica el % de comisión';
  if (!Array.isArray(c.tramos) || !c.tramos.length) return 'Añade al menos un tramo';
  const suma = c.tramos.reduce((s, t) => s + (Number(t && t.porcentaje) || 0), 0);
  if (Math.abs(suma - 100) > 0.01) return `Los tramos deben sumar 100 % (ahora suman ${redondear(suma)} %)`;
  return null;
}

const euros = (n, moneda = 'EUR') => `${Number(n || 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${moneda === 'EUR' ? '€' : moneda}`;

/** Tras guardar una comisión: avisa de la comisión nueva y de cada tramo que pasa a pagado. */
async function alCambiarComision(antes, despues) {
  if (!despues || !despues.id_socio) return;
  if (!antes) {
    return avisar(despues.id_socio, {
      tipo: 'Comision_Generada', titulo: '💰 Nueva comisión generada',
      mensaje: `Se ha generado una comisión de ${euros(despues.monto, despues.moneda)} por ${despues.candidato || 'tu referido'}, en ${despues.tramos.length} tramo(s).`,
      asunto: 'Nueva comisión generada'
    });
  }
  const pagadosAntes = new Set((antes.tramos || []).filter(t => t.estado === 'Pagado').map(t => t.id));
  for (const t of despues.tramos || []) {
    if (t.estado === 'Pagado' && !pagadosAntes.has(t.id)) {
      await avisar(despues.id_socio, {
        tipo: 'Comision_Pagada', titulo: '✅ Tramo de comisión pagado',
        mensaje: `Se ha pagado el tramo "${t.concepto}" de ${euros(t.monto, despues.moneda)} por ${despues.candidato || 'tu referido'}.`,
        asunto: 'Pago de comisión realizado'
      });
    }
  }
}

// ── DATOS DE COBRO ───────────────────────────────────────────────
const CAMPOS_COBRO = ['razon_social', 'id_fiscal', 'pais_fiscal', 'direccion', 'titular', 'iban', 'swift', 'banco'];
function limpiarCobro(body) {
  const out = {};
  CAMPOS_COBRO.forEach(k => { if (body && typeof body[k] === 'string') out[k] = body[k].trim().slice(0, 200); });
  if (out.iban) out.iban = out.iban.replace(/\s+/g, '').toUpperCase();
  if (out.swift) out.swift = out.swift.replace(/\s+/g, '').toUpperCase();
  return out;
}

module.exports = {
  ROL, MAX_LOTE, codigoDe, enlaceDe, esAliado, aliadoPorId, aliadoPorCodigo, listarAliados,
  avisar, avisarEquipoNuevaSolicitud, alCambiarCandidato, registrarReferido, registrarLote,
  atribuirSolicitudPublica, avisarNuevoReferido, normalizarComision, validarComision,
  alCambiarComision, limpiarCobro, CAMPOS_COBRO
};
