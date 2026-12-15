/**
 * Pruebas de persistencia por registro (notas, notificaciones, colecciones).
 * Arranca el servidor real como proceso hijo, simula varios usuarios y lo reinicia.
 *
 *   npm test                                   → modo fichero (sin PostgreSQL)
 *   TEST_DATABASE_URL=postgres://… npm test    → contra un PostgreSQL de pruebas (¡nunca producción!)
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const SECRET = crypto.randomBytes(32).toString('hex');
process.env.AUTH_SECRET = SECRET;
const { createToken } = require('../auth');

let PORT = 0;
let BASE = '';
// Puerto libre que asigna el sistema (evita choques al correr las pruebas en paralelo).
async function puertoLibre() {
  const srv = require('node:net').createServer();
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const { port } = srv.address();
  await new Promise(r => srv.close(r));
  return port;
}
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'jnp-registros-'));
const PG_URL = process.env.TEST_DATABASE_URL || '';

const asesorA = createToken({ id: 'user-asesor-a', correo: 'a@test.local', roles: ['Asesor'] });
const asesorB = createToken({ id: 'user-asesor-b', correo: 'b@test.local', roles: ['Super Asesor'] });
const candidato = createToken({ id: 'user-cand-c', correo: 'c@test.local', roles: ['Candidato'] });

let child = null;
async function arrancar() {
  if (!PORT) { PORT = await puertoLibre(); BASE = `http://127.0.0.1:${PORT}`; }
  const env = { ...process.env, PORT: String(PORT), AUTH_SECRET: SECRET, STORE_FILE: path.join(TMP, 'registros.json'), DATA_FILE: path.join(TMP, 'data.json'), FRONTEND_URL: 'http://localhost' };
  ['DATABASE_URL', 'PGHOST', 'PGDATABASE', 'PGUSER', 'PGPASSWORD', 'PGPORT'].forEach(k => delete env[k]);
  if (PG_URL) env.DATABASE_URL = PG_URL;
  // cwd = carpeta temporal: dotenv no debe leer un backend/.env con datos reales.
  child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env, cwd: TMP, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  child.stdout.on('data', d => { log += d; });
  child.stderr.on('data', d => { log += d; });
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${BASE}/api/health`)).ok) return; } catch (e) { }
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error('El servidor no arrancó:\n' + log);
}
async function parar() {
  if (!child) return;
  const c = child; child = null;
  await new Promise(r => { c.once('exit', r); c.kill(); });
}
async function api(token, method, url, body) {
  const res = await fetch(BASE + url, {
    method,
    headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  let json = null;
  try { json = await res.json(); } catch (e) { }
  return { status: res.status, json };
}

const RUN = Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
// Ficha real del candidato de prueba (enlazada por correo): solo en ella puede escribir.
let CAND = `cand-test-${RUN}`;

before(async () => {
  await arrancar();
  const ficha = await api(asesorB, 'POST', '/api/candidatos', { nombre: 'Candidata Registros', correo: 'c@test.local' });
  if (ficha.status === 201 && ficha.json && ficha.json.id) CAND = ficha.json.id;
});
after(async () => { await parar(); fs.rmSync(TMP, { recursive: true, force: true }); });

test('sin sesión no se puede leer ni escribir', async () => {
  assert.equal((await api(null, 'GET', '/api/notas')).status, 401);
  assert.equal((await api(null, 'POST', '/api/notificaciones', { id_usuario_dest: 'x' })).status, 401);
  assert.equal((await api(null, 'GET', '/api/colecciones/documentos')).status, 401);
});

test('dos asesores crean notas a la vez y ninguna se pierde', async () => {
  const peticiones = [];
  for (let i = 0; i < 10; i++) {
    peticiones.push(api(asesorA, 'POST', '/api/notas', { id: `n-${RUN}-a${i}`, id_candidato: CAND, autor: 'A', contenido: `nota A ${i}` }));
    peticiones.push(api(asesorB, 'POST', '/api/notas', { id: `n-${RUN}-b${i}`, id_candidato: CAND, autor: 'B', contenido: `nota B ${i}` }));
  }
  const res = await Promise.all(peticiones);
  res.forEach(r => assert.equal(r.status, 201));
  const lista = await api(asesorA, 'GET', `/api/notas?id_candidato=${CAND}`);
  assert.equal(lista.json.length, 20);
  // Reintento con el mismo id: idempotente, no duplica.
  const rep = await api(asesorA, 'POST', '/api/notas', { id: `n-${RUN}-a0`, id_candidato: CAND, contenido: 'otra vez' });
  assert.equal(rep.status, 200);
  assert.equal(rep.json.contenido, 'nota A 0');
});

test('editar con una versión antigua da 409 y no pisa el cambio del otro', async () => {
  const id = `n-${RUN}-a1`;
  const v1 = (await api(asesorA, 'GET', `/api/notas/${id}`)).json;
  assert.equal(v1.version, 1);
  const okA = await api(asesorA, 'PUT', `/api/notas/${id}`, { contenido: 'editada por A', version: 1 });
  assert.equal(okA.status, 200);
  assert.equal(okA.json.version, 2);
  // B (Super Asesor, puede editar) trabaja sobre la versión 1 que cargó antes.
  const tarde = await api(asesorB, 'PUT', `/api/notas/${id}`, { contenido: 'editada por B', version: 1 });
  assert.equal(tarde.status, 409);
  assert.equal(tarde.json.actual.contenido, 'editada por A');
  assert.equal((await api(asesorA, 'PUT', `/api/notas/${id}`, { contenido: 'sin versión' })).status, 428);
  // Ediciones simultáneas sobre la misma versión: exactamente una gana.
  const carrera = await Promise.all([
    api(asesorA, 'PUT', `/api/notas/${id}`, { contenido: 'carrera A', version: 2 }),
    api(asesorB, 'PUT', `/api/notas/${id}`, { contenido: 'carrera B', version: 2 })
  ]);
  assert.deepEqual(carrera.map(r => r.status).sort(), [200, 409]);
});

test('permisos de notas por rol', async () => {
  // Un Asesor no puede editar la nota de otro; un candidato no ve las notas internas.
  const idB = `n-${RUN}-b0`;
  const vB = (await api(asesorA, 'GET', `/api/notas/${idB}`)).json;
  assert.equal((await api(asesorA, 'PUT', `/api/notas/${idB}`, { contenido: 'x', version: vB.version })).status, 403);
  assert.equal((await api(candidato, 'GET', `/api/notas?id_candidato=${CAND}`)).json.length, 0);
  assert.equal((await api(candidato, 'GET', `/api/notas/${idB}`)).status, 404);
  const propia = await api(candidato, 'POST', '/api/notas', { id_candidato: CAND, contenido: 'nota del candidato' });
  assert.equal(propia.status, 201);
  assert.equal(propia.json.creado_por, 'user-cand-c');
  assert.equal((await api(candidato, 'GET', `/api/notas?id_candidato=${CAND}`)).json.length, 1);
});

test('notificaciones: cada usuario solo ve y marca las suyas', async () => {
  const env = await api(asesorA, 'POST', '/api/notificaciones', [
    { id: `notif-${RUN}-1`, id_usuario_dest: 'user-asesor-b', titulo: 'Hola B', mensaje: 'm', leida: true },
    { id: `notif-${RUN}-2`, id_usuario_dest: 'user-asesor-b', titulo: 'Hola B 2', mensaje: 'm' }
  ]);
  assert.equal(env.status, 201);
  assert.equal(env.json[0].leida, false, 'siempre nace sin leer');
  const deB = (await api(asesorB, 'GET', '/api/notificaciones')).json.filter(n => n.id.includes(RUN));
  assert.equal(deB.length, 2);
  assert.equal((await api(asesorA, 'GET', '/api/notificaciones')).json.filter(n => n.id.includes(RUN)).length, 0);
  assert.equal((await api(asesorA, 'PATCH', `/api/notificaciones/notif-${RUN}-1`, { leida: true })).status, 404);
  assert.equal((await api(asesorB, 'PATCH', `/api/notificaciones/notif-${RUN}-1`, { leida: true })).json.leida, true);
  assert.equal((await api(asesorB, 'POST', '/api/notificaciones/leer-todas')).json.success, true);
  const leidas = (await api(asesorB, 'GET', '/api/notificaciones')).json.filter(n => n.id.includes(RUN));
  assert.ok(leidas.every(n => n.leida));
});

test('colecciones genéricas: alta, edición con versión y documento grande', async () => {
  const id = `d-${RUN}`;
  const fileData = 'data:application/pdf;base64,' + Buffer.alloc(1024 * 1024, 7).toString('base64'); // ~1,4 MB
  const alta = await api(candidato, 'PUT', `/api/colecciones/documentos/${id}`, { id_candidato: CAND, nombre: 'cv.pdf', estado: 'Pendiente', fileData });
  assert.equal(alta.status, 201);
  const ed = await api(asesorA, 'PUT', `/api/colecciones/documentos/${id}`, { ...alta.json, estado: 'Aprobado' });
  assert.equal(ed.status, 200);
  assert.equal(ed.json.estado, 'Aprobado');
  assert.equal((await api(asesorB, 'PUT', `/api/colecciones/documentos/${id}`, { ...alta.json, estado: 'Rechazado' })).status, 409);
  assert.equal((await api(asesorA, 'GET', '/api/colecciones/no-existe')).status, 404);
  const g = await api(asesorA, 'PUT', `/api/colecciones/grupos/g-${RUN}`, { nombre: 'B2 mañana' });
  assert.equal(g.status, 201);
  assert.equal((await api(candidato, 'DELETE', `/api/colecciones/grupos/g-${RUN}`)).status, 403);
});

test('GET /api/db incluye los registros y POST /api/db (cliente antiguo) no los pisa', async () => {
  const antes = await api(asesorA, 'GET', '/api/db');
  assert.equal(antes.status, 200);
  assert.ok(antes.json.notas.some(n => n.id === `n-${RUN}-b3`));
  const post = await api(asesorA, 'POST', '/api/db', { usuarios: [], notas: [], notificaciones: [], documentos: [] });
  assert.equal(post.status, 200);
  const despues = await api(asesorA, 'GET', `/api/notas?id_candidato=${CAND}`);
  assert.equal(despues.json.length, 21);
});

test('los datos sobreviven a un reinicio del servidor', async () => {
  await parar();
  await arrancar();
  assert.equal((await api(asesorA, 'GET', `/api/notas?id_candidato=${CAND}`)).json.length, 21);
  assert.equal((await api(asesorB, 'GET', '/api/notificaciones')).json.filter(n => n.id.includes(RUN)).length, 2);
  const doc = (await api(asesorA, 'GET', '/api/colecciones/documentos')).json.find(d => d.id === `d-${RUN}`);
  assert.equal(doc.estado, 'Aprobado');
});

test('borrar un candidato borra sus notas y documentos', { skip: PG_URL ? 'en PostgreSQL candidatos exige un usuario real' : false }, async () => {
  const cand = await api(asesorB, 'POST', '/api/candidatos', { nombre: 'Prueba Cascada', correo: 'cascada@test.local' });
  assert.equal(cand.status, 201);
  const cid = cand.json.id;
  await api(asesorA, 'POST', '/api/notas', { id: `n-${RUN}-casc`, id_candidato: cid, contenido: 'x' });
  await api(asesorA, 'PUT', `/api/colecciones/documentos/d-${RUN}-casc`, { id_candidato: cid, nombre: 'p.pdf' });
  assert.equal((await api(asesorB, 'DELETE', `/api/candidatos/${cid}`)).status, 200);
  assert.equal((await api(asesorA, 'GET', `/api/notas?id_candidato=${cid}`)).json.length, 0);
  assert.ok(!(await api(asesorA, 'GET', '/api/colecciones/documentos')).json.some(d => d.id_candidato === cid));
  // Las notas de otros candidatos siguen ahí.
  assert.equal((await api(asesorA, 'GET', `/api/notas?id_candidato=${CAND}`)).json.length, 21);
});
