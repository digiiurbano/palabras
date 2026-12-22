/**
 * Mensajes de la web (contacto y alianzas) e importación de candidatos desde Excel.
 * Mismo modo de uso que registros.test.js (TEST_DATABASE_URL para PostgreSQL de pruebas).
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
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'jnp-mensajes-'));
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

before(arrancar);
after(async () => { await parar(); fs.rmSync(TMP, { recursive: true, force: true }); });

const contacto = (extra = {}) => ({ nombre: `Ana ${RUN}`, correo: 'ana@test.local', motivo: 'hospital', mensaje: 'Hola,\nnecesito <b>info</b>', ...extra });

test('contacto y alianza llegan a la bandeja del equipo y siguen ahí tras reiniciar', async () => {
  assert.equal((await api(null, 'POST', '/api/contacto', contacto({ estado: 'Atendido', id: 'elegido' }))).status, 201);
  assert.equal((await api(null, 'POST', '/api/alianzas', { agencia: `Agencia ${RUN}`, nombre: 'Leo', correo: 'leo@test.local', capacidad: '50' })).status, 201);
  await parar(); await arrancar();

  const lista = (await api(asesorA, 'GET', '/api/mensajes')).json;
  const c = lista.find(m => m.nombre === `Ana ${RUN}`);
  assert.deepEqual([c.tipo, c.motivo, c.estado, c.mensaje], ['Contacto', 'Empresa / Hospital', 'Nuevo', contacto().mensaje]);
  assert.notEqual(c.id, 'elegido');
  assert.equal(lista.find(m => m.agencia === `Agencia ${RUN}`).tipo, 'Alianza');

  assert.equal((await api(asesorA, 'PATCH', `/api/mensajes/${c.id}`, { estado: 'Atendido' })).json.estado, 'Atendido');
  assert.equal((await api(asesorA, 'PATCH', `/api/mensajes/${c.id}`, { estado: 'x' })).status, 400);
  assert.equal((await api(asesorA, 'DELETE', `/api/mensajes/${c.id}`)).status, 200);
  assert.equal((await api(asesorA, 'DELETE', `/api/mensajes/${c.id}`)).status, 404);
});

test('nadie de fuera del equipo lee los mensajes', async () => {
  for (const [token, estado] of [[null, 401], [candidato, 403]]) {
    assert.equal((await api(token, 'GET', '/api/mensajes')).status, estado);
    assert.equal((await api(token, 'DELETE', '/api/mensajes/x')).status, estado);
  }
  assert.equal((await api(asesorA, 'GET', '/api/colecciones/mensajes_web')).status, 404);
  assert.equal((await api(candidato, 'GET', '/api/db')).json.mensajes_web, undefined);
});

test('los formularios públicos validan los datos y tienen límite', async () => {
  assert.equal((await api(null, 'POST', '/api/contacto', contacto({ correo: 'mal' }))).status, 400);
  assert.equal((await api(null, 'POST', '/api/contacto', contacto({ mensaje: ' ' }))).status, 400);
  assert.equal((await api(null, 'POST', '/api/contacto', contacto({ mensaje: 'x'.repeat(5001) }))).status, 400);
  let r;
  for (let i = 0; i < 6; i++) r = await api(null, 'POST', '/api/alianzas', {});
  assert.equal(r.status, 429);
});

test('importar candidatos: guarda, omite repetidos y explica los errores', async () => {
  const tel = `+57 ${parseInt(crypto.randomBytes(5).toString('hex'), 16)}`;
  const filas = [
    { nombre: `Uno ${RUN}`, correo: `UNO-${RUN}@test.local`, nivel_aleman: 'B2 Pflege (en curso)', anos_exp: '3', profesion: 'Enfermería' },
    { nombre: '', correo: 'x@test.local' },
    { nombre: `Dos ${RUN}`, telefono: tel, estado_proceso: 'Suficiencia del idioma' },
    { nombre: `Repe ${RUN}`, correo: `uno-${RUN}@test.local` },
    { nombre: `Sin contacto ${RUN}` }
  ];
  const r = await api(asesorA, 'POST', '/api/candidatos/lote', { candidatos: filas });
  assert.equal(r.status, 201);
  assert.deepEqual([r.json.creados.length, r.json.omitidos, r.json.errores.map(e => e.fila)], [2, 1, [1, 4]]);
  const otra = await api(asesorB, 'POST', '/api/candidatos/lote', { candidatos: filas });
  assert.deepEqual([otra.json.creados.length, otra.json.omitidos], [0, 3]);
  assert.equal(new Set(r.json.creados.map(c => c.id)).size, 2);

  await parar(); await arrancar();
  const todos = (await api(asesorA, 'GET', '/api/candidatos')).json;
  const uno = todos.find(c => c.nombre === `Uno ${RUN}`);
  assert.deepEqual([uno.nivel_aleman, uno.especialidad, uno.estado_solicitud, uno.anos_exp], ['B2', 'Enfermería', 'Pendiente', 3]);
  assert.equal(todos.find(c => c.nombre === `Dos ${RUN}`).estado_solicitud, 'Aprobada');
  assert.equal((await api(candidato, 'POST', '/api/candidatos/lote', { candidatos: filas })).status, 403);
});
