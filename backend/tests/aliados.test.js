/**
 * Pruebas del perfil de aliado (rol "Socio"): enlace de referido, registro manual y por lote,
 * duplicados, lo que ve de sus referidos, comisiones por tramos, datos de cobro, recursos
 * y correos. Arranca el servidor real sin PostgreSQL y con un Resend simulado.
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const SECRET = crypto.randomBytes(32).toString('hex');
process.env.AUTH_SECRET = SECRET;
const { createToken } = require('../auth');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'jnp-aliados-'));
let BASE = '';
let child = null;
let resend = null;
const correos = [];

const admin = createToken({ id: 'u-admin', correo: 'admin@test.local', roles: ['Admin'] });
const superA = createToken({ id: 'u-super', correo: 'super@test.local', roles: ['Super Asesor'] });
const asesor = createToken({ id: 'u-asesor', correo: 'asesor@test.local', roles: ['Asesor'] });
const ids = {};
const tok = {};

async function api(token, method, url, body) {
  const res = await fetch(BASE + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  let json = null;
  try { json = await res.json(); } catch (e) { }
  return { status: res.status, json };
}
const libre = async () => {
  const srv = require('node:net').createServer();
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  await new Promise(r => srv.close(r));
  return port;
};
const esperar = ms => new Promise(r => setTimeout(r, ms));
const correosA = dest => correos.filter(c => [].concat(c.to).includes(dest));

before(async () => {
  // Resend simulado: guarda cada correo recibido.
  const portResend = await libre();
  resend = http.createServer((req, res) => {
    let b = '';
    req.on('data', d => { b += d; });
    req.on('end', () => { try { correos.push(JSON.parse(b)); } catch (e) { } res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"id":"mock"}'); });
  });
  await new Promise(r => resend.listen(portResend, '127.0.0.1', r));

  const port = await libre();
  BASE = `http://127.0.0.1:${port}`;
  const env = {
    ...process.env, PORT: String(port), AUTH_SECRET: SECRET, STORE_FILE: path.join(TMP, 'registros.json'),
    DATA_FILE: path.join(TMP, 'data.json'), FRONTEND_URL: 'http://localhost', APP_URL: 'https://app.test',
    RESEND_API_KEY: 're_test', EMAIL_FROM: 'JN <no-reply@test.local>', RESEND_API_URL: `http://127.0.0.1:${portResend}`
  };
  ['DATABASE_URL', 'PGHOST', 'PGDATABASE', 'PGUSER', 'PGPASSWORD', 'PGPORT'].forEach(k => delete env[k]);
  // Con TEST_DATABASE_URL (una base de datos de prueba, nunca la de producción) se prueba la ruta de PostgreSQL.
  if (process.env.TEST_DATABASE_URL) env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env, cwd: TMP, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch (e) { }
    await esperar(100);
  }
  // Dos aliados creados por el Admin (sin contraseña: reciben correo para crearla).
  for (const [k, correo, agencia] of [['a', 'aliado.a@test.local', 'Agencia A'], ['b', 'aliado.b@test.local', 'Agencia B']]) {
    const r = await api(admin, 'POST', '/api/users', {
      nombre: `Aliado ${k.toUpperCase()}`, correo, roles: ['Socio'],
      socio_data: { nombre_agencia: agencia, pais_operacion: 'Colombia', porcentaje_comision: 12 }
    });
    assert.equal(r.status, 201);
    ids[k] = r.json.id;
    ids[`envio_${k}`] = r.json._correo_acceso;
    tok[k] = createToken({ id: r.json.id, correo, roles: ['Socio'] });
    await esperar(20);
  }
});

after(async () => {
  if (child) await new Promise(r => { child.once('exit', r); child.kill(); });
  if (resend) await new Promise(r => resend.close(r));
  fs.rmSync(TMP, { recursive: true, force: true });
});

test('el Admin crea un aliado y este recibe su acceso y su enlace', async () => {
  assert.equal(ids.envio_a && ids.envio_a.enviado, true);
  const c = correosA('aliado.a@test.local').find(m => /aliado/i.test(m.subject));
  assert.ok(c, 'llega el correo de acceso');
  assert.match(c.html, /#restablecer=/);
  const yo = await api(tok.a, 'GET', '/api/aliados/yo');
  assert.equal(yo.status, 200);
  assert.equal(yo.json.nombre_agencia, 'Agencia A');
  assert.equal(yo.json.porcentaje_comision, 12);
  assert.equal(yo.json.enlace, `https://app.test/?ref=${yo.json.codigo}`);
  assert.ok(c.html.includes(yo.json.enlace), 'el correo incluye el enlace de referido');
  ids.codigoA = yo.json.codigo;
  // Un Asesor no puede crear aliados.
  assert.equal((await api(asesor, 'POST', '/api/users', { nombre: 'X', correo: 'x@test.local', roles: ['Socio'] })).status, 403);
});

test('quien hace el test con el enlace queda como referido del aliado y el aliado recibe aviso', async () => {
  const r = await api(null, 'POST', '/api/candidatos', { nombre: 'Lucía Enlace', correo: 'lucia@test.local', pais: 'Perú', especialidad: 'Enfermero/a', ref: ids.codigoA });
  assert.equal(r.status, 201);
  assert.equal(r.json.id_socio, ids.a);
  ids.lucia = r.json.id;
  await esperar(300);
  assert.ok(correosA('aliado.a@test.local').some(m => /Nuevo referido/.test(m.subject)));
  const n = (await api(tok.a, 'GET', '/api/notificaciones')).json;
  assert.ok(n.some(x => x.tipo === 'Nuevo_Referido'));
  // Un código inventado no asigna a nadie.
  const sin = await api(null, 'POST', '/api/candidatos', { nombre: 'Sin Ref', correo: 'sinref@test.local', ref: 'zzzzzzzz' });
  assert.equal(sin.json.id_socio ?? null, null);
});

test('un candidato que ya existía se queda con quien lo trajo primero', async () => {
  // Llegó directo (sin aliado) y luego usa el enlace del aliado B: no se le atribuye a B.
  const yoB = (await api(tok.b, 'GET', '/api/aliados/yo')).json;
  const r = await api(null, 'POST', '/api/candidatos', { nombre: 'Sin Ref', correo: 'sinref@test.local', ref: yoB.codigo });
  assert.equal(r.json.id_socio ?? null, null);
  await esperar(300);
  assert.ok((await api(tok.b, 'GET', '/api/notificaciones')).json.some(x => x.tipo === 'Referido_Duplicado'));
  // El aliado B intenta registrar a una referida del aliado A: se rechaza.
  const dup = await api(tok.b, 'POST', '/api/aliados/referidos', { nombre: 'Lucía', correo: 'LUCIA@test.local' });
  assert.equal(dup.status, 409);
  assert.equal((await api(tok.b, 'GET', '/api/candidatos')).json.length, 0);
});

test('registro manual y carga masiva del aliado', async () => {
  const sinCorreo = await api(tok.a, 'POST', '/api/aliados/referidos', { nombre: 'Sin correo' });
  assert.equal(sinCorreo.status, 400);
  const r = await api(tok.a, 'POST', '/api/aliados/referidos', {
    nombre: 'Pedro Manual', correo: 'pedro@test.local', telefono: '+57 1', pais: 'Colombia', especialidad: 'Médico',
    nivel_aleman: 'B1', edad: '31', notas_aliado: 'Disponible', estado_solicitud: 'Aprobada', id_asesor: 'u-asesor'
  });
  assert.equal(r.status, 201);
  assert.equal(r.json.id_socio, ids.a);
  assert.equal(r.json.estado_solicitud, 'Pendiente', 'no puede saltarse la revisión');
  assert.equal(r.json.id_asesor ?? null, null, 'no puede asignar asesor');
  assert.equal(r.json.edad, 31);
  ids.pedro = r.json.id;
  // Por la ruta general también aplica la regla del aliado.
  const general = await api(tok.a, 'POST', '/api/candidatos', { nombre: 'Pedro bis', correo: 'pedro@test.local' });
  assert.equal(general.status, 409);

  const lote = await api(tok.a, 'POST', '/api/aliados/referidos/lote', { filas: [
    { nombre: 'Lote Uno', correo: 'uno@test.local', pais: 'México' },
    { nombre: 'Lote Dos', correo: 'uno@test.local' },
    { nombre: 'Lote Tres' },
    { nombre: 'Lote Cuatro', correo: 'pedro@test.local' }
  ] });
  assert.equal(lote.status, 200);
  assert.deepEqual(lote.json.resultados.map(x => x.estado), ['creado', 'duplicado', 'error', 'duplicado']);
  assert.equal(lote.json.resultados[0].fila, 2);
  const demasiadas = await api(tok.a, 'POST', '/api/aliados/referidos/lote', { filas: Array.from({ length: 201 }, (_, i) => ({ nombre: 'x', correo: `x${i}@t.local` })) });
  assert.equal(demasiadas.status, 400);
});

test('el aliado ve el perfil de sus referidos, sin notas internas ni archivos', async () => {
  await api(asesor, 'PUT', `/api/candidatos/${ids.pedro}`, { notas_internas: 'Secreto del equipo', id_asesor: 'u-asesor', nombre_asesor: 'Asesora Uno', empresa_asignada_nombre: 'Klinik Test' });
  await api(asesor, 'PUT', '/api/colecciones/documentos/doc-pedro', { id_candidato: ids.pedro, categoria: 'Pasaporte', estado: 'Aprobado', fileData: 'data:application/pdf;base64,AAAA' });
  const lista = (await api(tok.a, 'GET', '/api/candidatos')).json;
  assert.deepEqual(lista.map(c => c.nombre).sort(), ['Lote Uno', 'Lucía Enlace', 'Pedro Manual']);
  const p = lista.find(c => c.id === ids.pedro);
  assert.equal(p.correo, 'pedro@test.local');
  assert.equal(p.nombre_asesor, 'Asesora Uno');
  assert.equal(p.empresa_asignada_nombre, 'Klinik Test');
  assert.ok(!('notas_internas' in p));
  const db = (await api(tok.a, 'GET', '/api/db')).json;
  assert.ok(!db.candidatos.some(c => 'notas_internas' in c));
  const doc = db.documentos.find(d => d.id === 'doc-pedro');
  assert.equal(doc.estado, 'Aprobado');
  assert.ok(!('fileData' in doc), 'no recibe el archivo');
  const col = (await api(tok.a, 'GET', '/api/colecciones/documentos')).json;
  assert.ok(col.every(d => !('fileData' in d)));
  // El aliado B no ve nada de esto.
  assert.equal((await api(tok.b, 'GET', `/api/candidatos/${ids.pedro}`)).status, 404);
  assert.ok(!(await api(tok.b, 'GET', '/api/db')).json.documentos.some(d => d.id === 'doc-pedro'));
  // Ni puede subir documentos a sus referidos ni editarlos.
  assert.equal((await api(tok.a, 'PUT', '/api/colecciones/documentos/doc-falso', { id_candidato: ids.pedro, categoria: 'X' })).status, 403);
  assert.equal((await api(tok.a, 'PUT', `/api/candidatos/${ids.pedro}`, { estado_proceso: 'Inserción exitosa' })).status, 403);
});

test('avisos al aliado: aprobado, cambio de fase y descartado', async () => {
  const antes = correosA('aliado.a@test.local').length;
  await api(asesor, 'PUT', `/api/candidatos/${ids.pedro}`, { estado_solicitud: 'Aprobada', estado_proceso: 'Primer contacto / Cualificado (Cold Lead)' });
  await api(asesor, 'PUT', `/api/candidatos/${ids.pedro}`, { estado_proceso: 'Suficiencia del idioma' });
  await api(asesor, 'PUT', `/api/candidatos/${ids.lucia}`, { estado_solicitud: 'Descartada', estado_proceso: 'Inactivo' });
  await api(asesor, 'PUT', `/api/candidatos/${ids.pedro}`, { telefono: '+57 2' }); // sin cambio de estado: sin aviso
  await esperar(400);
  const nuevos = correosA('aliado.a@test.local').slice(antes).map(m => m.subject);
  assert.equal(nuevos.length, 3, nuevos.join(' | '));
  assert.ok(nuevos.some(s => /aprobado/i.test(s)));
  assert.ok(nuevos.some(s => /nueva fase/i.test(s)));
  assert.ok(nuevos.some(s => /Actualización sobre Lucía/.test(s)));
});

test('comisiones: solo Admin y Super Asesor, importes recalculados por tramos y avisos', async () => {
  const base = { id_socio: ids.a, id_candidato: ids.pedro, candidato: 'Pedro Manual', importe_facturado: 5000, porcentaje: 10,
    tramos: [{ id: 't1', concepto: 'Contrato', porcentaje: 40 }, { id: 't2', concepto: 'Llegada', porcentaje: 60 }], monto: 999999 };
  assert.equal((await api(asesor, 'PUT', '/api/colecciones/comisiones/com-1', base)).status, 403);
  assert.equal((await api(tok.a, 'PUT', '/api/colecciones/comisiones/com-1', base)).status, 403);
  const mal = await api(superA, 'PUT', '/api/colecciones/comisiones/com-1', { ...base, tramos: [{ concepto: 'Todo', porcentaje: 90 }] });
  assert.equal(mal.status, 400);
  const antes = correosA('aliado.a@test.local').length;
  const r = await api(superA, 'PUT', '/api/colecciones/comisiones/com-1', base);
  assert.equal(r.status, 201);
  assert.equal(r.json.monto, 500);
  assert.deepEqual(r.json.tramos.map(t => t.monto), [200, 300]);
  assert.equal(r.json.estado, 'Pendiente');
  const pagar = await api(admin, 'PUT', '/api/colecciones/comisiones/com-1', {
    ...r.json, tramos: r.json.tramos.map(t => t.id === 't1' ? { ...t, estado: 'Pagado', referencia_pago: 'TRF-1' } : t)
  });
  assert.equal(pagar.status, 200);
  assert.equal(pagar.json.estado, 'Parcialmente pagada');
  assert.equal(pagar.json.pagado, 200);
  assert.equal(pagar.json.pendiente, 300);
  await esperar(400);
  const nuevos = correosA('aliado.a@test.local').slice(antes).map(m => m.subject);
  assert.ok(nuevos.some(s => /Nueva comisión/.test(s)));
  assert.ok(nuevos.some(s => /Pago de comisión/.test(s)));
  // El aliado A la ve; el B no.
  assert.equal((await api(tok.a, 'GET', '/api/colecciones/comisiones')).json.length, 1);
  assert.equal((await api(tok.b, 'GET', '/api/colecciones/comisiones')).json.length, 0);
  assert.equal((await api(tok.a, 'DELETE', '/api/colecciones/comisiones/com-1')).status, 403);
});

test('datos de cobro: solo el aliado y el Admin', async () => {
  const g = await api(tok.a, 'PUT', '/api/aliados/yo/cobro', { razon_social: 'Agencia A SAS', iban: 'de89 3704 0044 0532 0130 00', extra: 'x' });
  assert.ok([200, 201].includes(g.status));
  assert.equal((await api(tok.a, 'GET', '/api/aliados/yo/cobro')).json.iban, 'DE89370400440532013000');
  assert.equal((await api(admin, 'GET', `/api/aliados/${ids.a}/cobro`)).json.razon_social, 'Agencia A SAS');
  assert.equal((await api(superA, 'GET', `/api/aliados/${ids.a}/cobro`)).status, 403);
  assert.equal((await api(tok.b, 'GET', `/api/aliados/${ids.a}/cobro`)).status, 403);
  assert.deepEqual((await api(tok.b, 'GET', '/api/aliados/yo/cobro')).json, {});
  // Nunca viajan en el estado general.
  assert.ok(!JSON.stringify((await api(admin, 'GET', '/api/db')).json).includes('DE89370400440532013000'));
});

test('caja de herramientas: el Admin sube, los aliados descargan', async () => {
  const archivo = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4 prueba').toString('base64');
  assert.equal((await api(tok.a, 'POST', '/api/aliados/recursos', { titulo: 'X', nombre_archivo: 'x.pdf', archivo })).status, 403);
  const r = await api(admin, 'POST', '/api/aliados/recursos', { titulo: 'Guía', descripcion: 'Proceso', nombre_archivo: 'guia.pdf', archivo });
  assert.equal(r.status, 201);
  assert.equal(r.json.tipo, 'PDF');
  assert.ok(!('archivo' in r.json));
  const lista = (await api(tok.a, 'GET', '/api/aliados/recursos')).json;
  assert.equal(lista.length, 1);
  assert.ok(!('archivo' in lista[0]));
  assert.equal((await api(tok.b, 'GET', `/api/aliados/recursos/${r.json.id}`)).json.archivo, archivo);
  assert.equal((await api(asesor, 'GET', '/api/aliados/recursos')).status, 403);
  // Un archivo grande (más de 100 KB) también entra.
  const grande = 'data:application/pdf;base64,' + Buffer.alloc(400 * 1024, 1).toString('base64');
  assert.equal((await api(admin, 'POST', '/api/aliados/recursos', { titulo: 'Grande', nombre_archivo: 'g.pdf', archivo: grande })).status, 201);
  assert.equal((await api(admin, 'DELETE', `/api/aliados/recursos/${r.json.id}`)).status, 200);
});

test('lista de aliados para el equipo', async () => {
  const l = await api(superA, 'GET', '/api/aliados');
  assert.equal(l.status, 200);
  assert.deepEqual(l.json.map(a => a.nombre_agencia).sort(), ['Agencia A', 'Agencia B']);
  assert.equal((await api(asesor, 'GET', '/api/aliados')).status, 403);
  assert.equal((await api(tok.a, 'GET', '/api/aliados')).status, 403);
});
