/**
 * Pruebas del alcance de datos por rol: un candidato, una empresa o un socio solo ven y
 * editan lo suyo; el equipo lo ve todo. Arranca el servidor real sin PostgreSQL.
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

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'jnp-permisos-'));
let BASE = '';
let child = null;

const asesor = createToken({ id: 'u-asesor', correo: 'asesor@test.local', roles: ['Asesor'] });
const candA = createToken({ id: 'u-cand-a', correo: 'ana@test.local', roles: ['Candidato'] });
const empresa = createToken({ id: 'u-emp', correo: 'clinica@test.local', roles: ['Empresa'] });
const socio = createToken({ id: 'u-socio', correo: 'socio@test.local', roles: ['Socio'] });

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

const ids = {};

before(async () => {
  const srv = require('node:net').createServer();
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  await new Promise(r => srv.close(r));
  BASE = `http://127.0.0.1:${port}`;
  const env = { ...process.env, PORT: String(port), AUTH_SECRET: SECRET, STORE_FILE: path.join(TMP, 'registros.json'), DATA_FILE: path.join(TMP, 'data.json'), FRONTEND_URL: 'http://localhost' };
  ['DATABASE_URL', 'PGHOST', 'PGDATABASE', 'PGUSER', 'PGPASSWORD', 'PGPORT', 'RESEND_API_KEY'].forEach(k => delete env[k]);
  child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env, cwd: TMP, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch (e) { }
    await new Promise(r => setTimeout(r, 100));
  }
  // Datos: dos candidatas, una clínica con su usuario y un candidato referido por el socio.
  const emp = await api(asesor, 'POST', '/api/empresas', { nombre: 'Clínica Norte', id_usuario: 'u-emp' });
  const otraEmp = await api(asesor, 'POST', '/api/empresas', { nombre: 'Clínica Sur' });
  ids.emp = emp.json.id;
  ids.otraEmp = otraEmp.json.id;
  ids.ana = (await api(asesor, 'POST', '/api/candidatos', { nombre: 'Ana Propia', correo: 'ana@test.local', estado_solicitud: 'Aprobada' })).json.id;
  ids.beto = (await api(asesor, 'POST', '/api/candidatos', { nombre: 'Beto Ajeno', correo: 'beto@test.local', id_empresa_asignada: ids.emp })).json.id;
  ids.ref = (await api(asesor, 'POST', '/api/candidatos', { nombre: 'Referido Socio', correo: 'ref@test.local', id_socio: 'u-socio' })).json.id;
  await api(asesor, 'PUT', `/api/colecciones/documentos/doc-beto`, { id_candidato: ids.beto, nombre: 'pasaporte-beto.pdf' });
});
after(async () => {
  if (child) await new Promise(r => { child.once('exit', r); child.kill(); });
  fs.rmSync(TMP, { recursive: true, force: true });
});

test('un candidato solo ve su propia ficha', async () => {
  const lista = await api(candA, 'GET', '/api/candidatos');
  assert.deepEqual(lista.json.map(c => c.id), [ids.ana]);
  assert.equal((await api(candA, 'GET', `/api/candidatos/${ids.beto}`)).status, 404);
  assert.equal((await api(candA, 'GET', `/api/candidatos/${ids.ana}`)).status, 200);

  const db = (await api(candA, 'GET', '/api/db')).json;
  assert.deepEqual(db.candidatos.map(c => c.id), [ids.ana]);
  assert.equal(db.empresas.length, 0);
  assert.ok(!db.documentos.some(d => d.id === 'doc-beto'), 'no ve documentos ajenos');
  // Del equipo solo ve nombre y rol; nunca el correo ni datos de otros candidatos.
  assert.ok(db.usuarios.every(u => u.id === 'u-cand-a' || !('correo' in u)));
  assert.ok(Array.isArray(db.vacantes));

  const docs = (await api(candA, 'GET', '/api/colecciones/documentos')).json;
  assert.ok(!docs.some(d => d.id === 'doc-beto'));
  assert.equal((await api(candA, 'GET', '/api/empresas')).json.length, 0);
});

test('un candidato no puede editar fichas ajenas ni los campos del proceso', async () => {
  assert.equal((await api(candA, 'PUT', `/api/candidatos/${ids.beto}`, { telefono: '1' })).status, 403);
  const propia = await api(candA, 'PUT', `/api/candidatos/${ids.ana}`, { telefono: '+57 1', estado_solicitud: 'Pendiente', id_asesor: 'u-cand-a', puntaje_elegibilidad: 99 });
  assert.equal(propia.status, 200);
  const ficha = (await api(asesor, 'GET', `/api/candidatos/${ids.ana}`)).json;
  assert.equal(ficha.telefono, '+57 1');
  assert.equal(ficha.estado_solicitud, 'Aprobada');
  assert.notEqual(ficha.id_asesor, 'u-cand-a');
  assert.notEqual(ficha.puntaje_elegibilidad, 99);
});

test('un candidato solo sube documentos a su ficha y no toca los ajenos', async () => {
  assert.equal((await api(candA, 'PUT', '/api/colecciones/documentos/doc-ana', { id_candidato: ids.ana, nombre: 'cv.pdf' })).status, 201);
  assert.equal((await api(candA, 'PUT', '/api/colecciones/documentos/doc-falso', { id_candidato: ids.beto, nombre: 'x.pdf' })).status, 403);
  assert.equal((await api(candA, 'PUT', '/api/colecciones/documentos/doc-beto', { id_candidato: ids.ana, nombre: 'robado', version: 1 })).status, 404);
  assert.equal((await api(candA, 'DELETE', '/api/colecciones/documentos/doc-beto')).status, 404);
  assert.equal((await api(candA, 'PUT', '/api/colecciones/comisiones/c-1', { id_socio: 'u-cand-a', importe: 1000 })).status, 403);
  assert.equal((await api(candA, 'POST', '/api/notas', { id_candidato: ids.beto, contenido: 'x' })).status, 403);
});

test('solo el equipo guarda el estado completo y nadie cambia roles por esa vía', async () => {
  assert.equal((await api(candA, 'POST', '/api/db', { usuarios: [], candidatos: [] })).status, 403);
  assert.equal((await api(empresa, 'POST', '/api/db', { usuarios: [] })).status, 403);
  const antes = (await api(asesor, 'GET', '/api/users')).json;
  const alterados = antes.map(u => ({ ...u, roles: ['Admin'] }));
  assert.equal((await api(asesor, 'POST', '/api/db', { usuarios: alterados })).status, 200);
  const despues = (await api(asesor, 'GET', '/api/users')).json;
  assert.deepEqual(despues.map(u => u.roles), antes.map(u => u.roles));
});

test('la lista de usuarios fuera del equipo solo incluye la cuenta propia y el equipo', async () => {
  const lista = (await api(candA, 'GET', '/api/users')).json;
  assert.ok(lista.every(u => u.id === 'u-cand-a' || (u.roles || []).some(r => ['Admin', 'Super Asesor', 'Asesor'].includes(r))));
  assert.ok(lista.filter(u => u.id !== 'u-cand-a').every(u => !('correo' in u)));
});

test('una solicitud con sesión de candidato no puede saltarse la revisión', async () => {
  const r = await api(candA, 'POST', '/api/candidatos', { nombre: 'Colado', correo: 'col@test.local', estado_solicitud: 'Aprobada', id_asesor: 'u-asesor', aprobado_por: 'yo' });
  assert.equal(r.status, 201);
  assert.equal(r.json.estado_solicitud, 'Pendiente');
  assert.ok(!r.json.id_asesor);
  assert.ok(!r.json.aprobado_por);
});

test('una empresa solo ve su ficha y los candidatos presentados a ella', async () => {
  assert.deepEqual((await api(empresa, 'GET', '/api/empresas')).json.map(e => e.id), [ids.emp]);
  assert.deepEqual((await api(empresa, 'GET', '/api/candidatos')).json.map(c => c.id), [ids.beto]);
  assert.equal((await api(empresa, 'PUT', `/api/empresas/${ids.otraEmp}`, { nombre: 'x' })).status, 403);
  const propia = await api(empresa, 'PUT', `/api/empresas/${ids.emp}`, { telefono: '123', id_usuario: 'u-otro' });
  assert.equal(propia.status, 200);
  assert.equal((await api(asesor, 'GET', `/api/empresas/${ids.emp}`)).json.id_usuario, 'u-emp');
  assert.equal((await api(empresa, 'PUT', `/api/candidatos/${ids.beto}`, { estado_proceso: 'Contratado' })).status, 403);
  assert.ok(!(await api(empresa, 'GET', '/api/colecciones/documentos')).json.length);
});

test('un socio solo ve a sus referidos y lo que refiere queda a su nombre', async () => {
  assert.deepEqual((await api(socio, 'GET', '/api/candidatos')).json.map(c => c.id), [ids.ref]);
  const nuevo = await api(socio, 'POST', '/api/candidatos', { nombre: 'Nuevo Referido', correo: 'nr@test.local', id_socio: 'u-otro-socio' });
  assert.equal(nuevo.json.id_socio, 'u-socio');
  assert.equal((await api(socio, 'GET', '/api/empresas')).json.length, 0);
});

test('el equipo sigue viéndolo todo', async () => {
  const todos = (await api(asesor, 'GET', '/api/candidatos')).json.map(c => c.id);
  [ids.ana, ids.beto, ids.ref].forEach(id => assert.ok(todos.includes(id)));
  assert.ok((await api(asesor, 'GET', '/api/colecciones/documentos')).json.some(d => d.id === 'doc-beto'));
  assert.equal((await api(asesor, 'GET', '/api/empresas')).json.length >= 2, true);
});
