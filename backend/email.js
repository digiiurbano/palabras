/**
 * JN PALABRAS - ENVÍO DE CORREOS (Resend, https://resend.com)
 * Usa la API HTTP de Resend con fetch (sin dependencias).
 *
 * Variables de entorno:
 *   RESEND_API_KEY  Clave API de Resend (re_...). Sin ella no se envía nada.
 *   EMAIL_FROM      Remitente verificado, ej: "JN Palabras <no-reply@jnpalabras.com>"
 *   EMAIL_REPLY_TO  (opcional) Dirección para respuestas, ej: info@jnpalabras.com
 *   APP_URL         URL pública de la plataforma para los enlaces, ej: https://jnpalabras.com
 */

const RESEND_URL = process.env.RESEND_API_URL || 'https://api.resend.com/emails';

function emailConfigurado() {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

if (!emailConfigurado()) {
  console.warn('⚠️ Correo desactivado: faltan RESEND_API_KEY y/o EMAIL_FROM. Los correos se omitirán.');
}

function appUrl() {
  const url = process.env.APP_URL || (process.env.FRONTEND_URL || '').split(',')[0] || 'https://jnpalabras.com';
  return url.trim().replace(/\/$/, '');
}

function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function correoValido(c) {
  return typeof c === 'string' && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(c.trim()) && c.length <= 254;
}

/**
 * Envía un correo. Nunca lanza: devuelve { enviado, motivo }.
 */
async function enviarCorreo({ to, subject, html, text }) {
  const destinatarios = (Array.isArray(to) ? to : [to]).filter(correoValido);
  if (!destinatarios.length) return { enviado: false, motivo: 'sin_destinatario' };
  if (!emailConfigurado()) {
    console.log(`✉️ [correo omitido, sin configurar] "${subject}" → ${destinatarios.length} destinatario(s)`);
    return { enviado: false, motivo: 'no_configurado' };
  }
  try {
    const body = { from: process.env.EMAIL_FROM, to: destinatarios, subject, html, text };
    if (process.env.EMAIL_REPLY_TO) body.reply_to = process.env.EMAIL_REPLY_TO;
    const res = await fetch(RESEND_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (!res.ok) {
      const detalle = await res.text().catch(() => '');
      console.error(`❌ Resend respondió ${res.status} al enviar "${subject}": ${detalle.slice(0, 300)}`);
      return { enviado: false, motivo: 'error_proveedor' };
    }
    return { enviado: true };
  } catch (err) {
    console.error(`❌ Error enviando correo "${subject}":`, err.message);
    return { enviado: false, motivo: 'error_red' };
  }
}

// ── Plantilla base ───────────────────────────────────────────────
function layout(titulo, cuerpoHtml) {
  return `<!DOCTYPE html><html lang="es"><body style="margin:0;padding:0;background:#f4f1ee;font-family:Arial,Helvetica,sans-serif;color:#1e293b;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ee;padding:24px 0;"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;">
<tr><td style="background:#5c0b17;padding:20px 28px;color:#ffffff;font-size:20px;font-weight:bold;">JN Palabras</td></tr>
<tr><td style="padding:28px;font-size:15px;line-height:1.6;">
<h1 style="margin:0 0 16px;font-size:20px;color:#5c0b17;">${esc(titulo)}</h1>
${cuerpoHtml}
</td></tr>
<tr><td style="padding:16px 28px;background:#f8fafc;font-size:12px;color:#64748b;">
JN Palabras · Heidelberg, Alemania · Este es un mensaje automático.
</td></tr>
</table></td></tr></table></body></html>`;
}

function boton(url, texto) {
  return `<p style="margin:24px 0;"><a href="${esc(url)}" style="background:#5c0b17;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:bold;display:inline-block;">${esc(texto)}</a></p>
<p style="font-size:12px;color:#64748b;">Si el botón no funciona, copia este enlace en tu navegador:<br>${esc(url)}</p>`;
}

// ── Correos concretos ────────────────────────────────────────────

/** 1. Confirmación al candidato tras enviar el formulario de la web. */
function correoConfirmacionSolicitud(cand) {
  const nombre = cand.nombre || cand.nombre_completo || '';
  return enviarCorreo({
    to: cand.correo,
    subject: 'Hemos recibido tu solicitud – JN Palabras',
    html: layout('¡Gracias por tu solicitud!', `
<p>Hola ${esc(nombre)},</p>
<p>Hemos recibido correctamente tu solicitud para el programa de reconocimiento profesional e inserción laboral en Alemania.</p>
<p>Un asesor de nuestro equipo la revisará y se pondrá en contacto contigo para una llamada de primer contacto.</p>
<p>Si tienes cualquier pregunta, puedes responder a este correo.</p>
<p>Un saludo,<br>El equipo de JN Palabras</p>`),
    text: `Hola ${nombre},\n\nHemos recibido tu solicitud. Un asesor la revisará y se pondrá en contacto contigo.\n\nEl equipo de JN Palabras`
  });
}

/** 2. Aviso al equipo (asesores) de una solicitud nueva. */
function correoAvisoEquipo(destinatarios, cand) {
  const nombre = cand.nombre || cand.nombre_completo || 'Nuevo candidato';
  const detalles = [cand.pais || cand.pais_origen, cand.especialidad || cand.especialidad_medica].filter(Boolean).join(' · ');
  return enviarCorreo({
    to: destinatarios,
    subject: `Nueva solicitud: ${nombre}`,
    html: layout('Nueva solicitud recibida', `
<p>Ha llegado una nueva solicitud desde la web:</p>
<p style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px 16px;">
<strong>${esc(nombre)}</strong>${detalles ? `<br>${esc(detalles)}` : ''}${cand.puntaje_elegibilidad ? `<br>Puntuación: ${esc(cand.puntaje_elegibilidad)}` : ''}
</p>
<p>Está pendiente de la llamada de primer contacto y de su aceptación.</p>
${boton(appUrl() + '/#login', 'Abrir la plataforma')}`),
    text: `Nueva solicitud: ${nombre}${detalles ? ' (' + detalles + ')' : ''}. Revísala en ${appUrl()}`
  });
}

/** 2b. Aviso al equipo de una solicitud enviada por un hospital desde la web. */
function correoAvisoHospital(destinatarios, emp) {
  const lineas = [
    [emp.ciudad, emp.region_alemania].filter(Boolean).join(', '),
    `Contacto: ${[emp.contacto_nombre, emp.contacto_cargo].filter(Boolean).join(' · ')}`,
    `${emp.correo_contacto} · ${emp.telefono}`,
    `Plazas: ${emp.plazas_solicitadas || 'por definir'} (${(emp.especialidades_requeridas || []).join(', ') || 'sin especificar'})`
  ].filter(Boolean);
  return enviarCorreo({
    to: destinatarios,
    subject: `Nueva solicitud de hospital: ${emp.nombre_clinica}`,
    html: layout('Nueva solicitud de hospital', `
<p>Un hospital ha enviado una solicitud desde la web:</p>
<p style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px 16px;">
<strong>${esc(emp.nombre_clinica)}</strong><br>${lineas.map(esc).join('<br>')}
</p>
<p>La ficha está en "Empresas &amp; Clínicas", en la etapa "Lead B2B Nuevo".</p>
${boton(appUrl() + '/#login', 'Abrir la plataforma')}`),
    text: `Nueva solicitud de hospital: ${emp.nombre_clinica}\n${lineas.join('\n')}\n\n${appUrl()}`
  });
}

/** 2c. Aviso al equipo de un mensaje de contacto o una solicitud de alianza. */
function correoAvisoMensaje(destinatarios, titulo, m) {
  const lineas = [
    m.agencia && `Agencia: ${m.agencia}`,
    `De: ${m.nombre} · ${m.correo}`,
    m.motivo && `Motivo: ${m.motivo}`,
    m.pais && `País: ${m.pais}`,
    m.capacidad && `Capacidad anual: ${m.capacidad}`
  ].filter(Boolean);
  return enviarCorreo({
    to: destinatarios,
    subject: `${titulo.replace(/^\S+ /, '')}: ${m.agencia || m.nombre}`,
    html: layout(titulo, `
<p style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px 16px;">${lineas.map(esc).join('<br>')}</p>
<p style="white-space:pre-wrap;">${esc(m.mensaje || 'Sin mensaje.')}</p>
<p>Para contestar, escribe a <strong>${esc(m.correo)}</strong> (no respondas a este aviso).</p>
${boton(appUrl() + '/#login', 'Abrir la plataforma')}`),
    text: `${titulo}\n${lineas.join('\n')}\n\n${m.mensaje || 'Sin mensaje.'}\n\nPara contestar, escribe a ${m.correo}`
  });
}

/** 3. Acceso del candidato aprobado. Si es cuenta nueva, enlace para crear su contraseña. */
function correoAccesoCandidato({ correo, nombre, asesor, enlaceContrasena }) {
  const cuerpoAcceso = enlaceContrasena
    ? `<p>Para entrar, crea tu contraseña con el siguiente botón. El enlace es personal y caduca en 7 días.</p>
${boton(enlaceContrasena, 'Crear mi contraseña')}
<p>Tu usuario es: <strong>${esc(correo)}</strong></p>`
    : `<p>Puedes entrar con tu cuenta habitual (<strong>${esc(correo)}</strong>).</p>
${boton(appUrl() + '/#login', 'Entrar al portal')}`;
  return enviarCorreo({
    to: correo,
    subject: '¡Tu solicitud ha sido aprobada! Acceso a tu portal – JN Palabras',
    html: layout('¡Bienvenido/a a JN Palabras!', `
<p>Hola ${esc(nombre)},</p>
<p>Tu solicitud al programa ha sido <strong>aprobada</strong>. Desde tu portal podrás seguir tu proceso en tiempo real.</p>
${cuerpoAcceso}
${asesor ? `<p>Tu asesor asignado es <strong>${esc(asesor)}</strong>.</p>` : ''}
<p>Un saludo,<br>El equipo de JN Palabras</p>`),
    text: `Hola ${nombre},\n\nTu solicitud ha sido aprobada.\n${enlaceContrasena ? 'Crea tu contraseña aquí (caduca en 7 días): ' + enlaceContrasena : 'Entra con tu cuenta en ' + appUrl()}\n${asesor ? 'Tu asesor: ' + asesor : ''}\n\nEl equipo de JN Palabras`
  });
}

/** 4. Recuperar contraseña. */
function correoRecuperarContrasena({ correo, nombre, enlace }) {
  return enviarCorreo({
    to: correo,
    subject: 'Restablecer tu contraseña – JN Palabras',
    html: layout('Restablecer contraseña', `
<p>Hola ${esc(nombre)},</p>
<p>Hemos recibido una solicitud para restablecer la contraseña de tu cuenta. El enlace caduca en 1 hora y solo puede usarse una vez.</p>
${boton(enlace, 'Crear nueva contraseña')}
<p>Si no lo has solicitado tú, ignora este correo: tu contraseña no cambiará.</p>`),
    text: `Hola ${nombre},\n\nPara restablecer tu contraseña abre este enlace (caduca en 1 hora):\n${enlace}\n\nSi no lo has solicitado, ignora este correo.`
  });
}

/** 5. Acceso de un aliado (lo crea el Admin). */
function correoAccesoAliado({ correo, nombre, enlaceContrasena, enlaceReferido }) {
  return enviarCorreo({
    to: correo,
    subject: 'Tu acceso como aliado de JN Palabras',
    html: layout('¡Bienvenido/a como aliado!', `
<p>Hola ${esc(nombre)},</p>
<p>Ya tienes tu cuenta de <strong>aliado</strong> en JN Palabras. Desde tu panel podrás registrar candidatos, seguir su proceso y consultar tus comisiones.</p>
<p>Para entrar, crea tu contraseña con el siguiente botón. El enlace es personal y caduca en 7 días.</p>
${boton(enlaceContrasena, 'Crear mi contraseña')}
<p>Tu usuario es: <strong>${esc(correo)}</strong></p>
${enlaceReferido ? `<p>Tu enlace personal para compartir el test de elegibilidad es:<br><a href="${esc(enlaceReferido)}">${esc(enlaceReferido)}</a></p>` : ''}
<p>Un saludo,<br>El equipo de JN Palabras</p>`),
    text: `Hola ${nombre},\n\nYa tienes tu cuenta de aliado en JN Palabras.\nCrea tu contraseña aquí (caduca en 7 días): ${enlaceContrasena}\nUsuario: ${correo}\n${enlaceReferido ? 'Tu enlace de referido: ' + enlaceReferido + '\n' : ''}\nEl equipo de JN Palabras`
  });
}

/** 6. Aviso al aliado sobre sus referidos o sus comisiones. */
function correoAvisoAliado({ correo, nombre, asunto, titulo, parrafos = [] }) {
  return enviarCorreo({
    to: correo,
    subject: `${asunto} – JN Palabras`,
    html: layout(titulo, `
<p>Hola ${esc(nombre)},</p>
${parrafos.map(p => `<p>${esc(p)}</p>`).join('\n')}
${boton(appUrl() + '/#login', 'Abrir mi panel de aliado')}
<p>Un saludo,<br>El equipo de JN Palabras</p>`),
    text: `Hola ${nombre},\n\n${parrafos.join('\n')}\n\nPanel: ${appUrl()}/#login\n\nEl equipo de JN Palabras`
  });
}

module.exports = {
  correoAccesoAliado,
  correoAvisoAliado,
  appUrl,
  correoValido,
  emailConfigurado,
  enviarCorreo,
  correoConfirmacionSolicitud,
  correoAvisoEquipo,
  correoAvisoHospital,
  correoAvisoMensaje,
  correoAccesoCandidato,
  correoRecuperarContrasena
};
