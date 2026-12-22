/**
 * Empresas / clínicas: guardado real, conflictos, importación y formulario público de hospitales.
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
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'jnp-empresas-'));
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
const ficha = (extra = {}) => ({ nombre_clinica: `Klinik ${RUN}`, tipo_centro: 'Klinikum Regional', ciudad: 'Köln', telefono: '+49 221 000000 ext. 12345678901234567890', plazas_solicitadas: '4', numero_camas: '', especialidades_requeridas: ['UCI', 'Geriatría'], ...extra });
const solicitud = (extra = {}) => ({ nombre_clinica: `Hospital Web ${RUN}`, ciudad: 'Bonn', contacto_nombre: 'Dra. Prueba', correo_contacto: 'rrhh@test.local', telefono: '+49 1', plazas_solicitadas: 'Más de 15 plazas', ...extra });

before(arrancar);
after(async () => { await parar(); fs.rmSync(TMP, { recursive: true, force: true }); });

test('una empresa creada, editada y con llamadas sigue ahí tras reiniciar', async () => {
  const alta = await api(asesorA, 'POST', '/api/empresas', ficha());
  assert.equal(alta.status, 201);
  const { id } = alta.json;
  assert.equal(alta.json.plazas_solicitadas, 4);
  assert.equal(alta.json.numero_camas, null);

  const ed = await api(asesorA, 'PUT', `/api/empresas/${id}`, { ciudad: 'Essen', alojamiento: 'Residencia', version: alta.json.version });
  assert.equal(ed.status, 200);
  const ll = await api(asesorB, 'POST', `/api/empresas/${id}/interacciones`, { notas: 'Quieren 7 plazas', nueva_etapa: 'Reunión de Diagnóstico', plazas_solicitadas: 7 });
  assert.equal(ll.status, 201);

  await parar(); await arrancar();
  for (const url of ['/api/empresas', '/api/db']) {
    const r = (await api(asesorB, 'GET', url)).json;
    const e = (Array.isArray(r) ? r : r.empresas).find(x => x.id === id);
    assert.ok(e, `falta en ${url}`);
    assert.equal(e.ciudad, 'Essen');
    assert.equal(e.alojamiento, 'Residencia');
    assert.equal(e.telefono, ficha().telefono);
    assert.equal(e.etapa_b2b, 'Reunión de Diagnóstico');
    assert.equal(e.plazas_solicitadas, 7);
    assert.deepEqual(e.especialidades_requeridas, ['UCI', 'Geriatría']);
    assert.equal(e.historial_crm[0].notas, 'Quieren 7 plazas');
  }

  assert.equal((await api(asesorA, 'DELETE', `/api/empresas/${id}`)).status, 200);
  assert.equal((await api(asesorA, 'GET', `/api/empresas/${id}`)).status, 404);
  assert.equal((await api(asesorA, 'DELETE', `/api/empresas/${id}`)).status, 404);
  assert.equal((await api(asesorA, 'PUT', `/api/empresas/${id}`, { ciudad: 'X' })).status, 404);
});

test('dos asesores no se pisan: versión antigua → 409, y las llamadas simultáneas se conservan todas', async () => {
  const { json: e } = await api(asesorA, 'POST', '/api/empresas', ficha({ nombre_clinica: `Conflicto ${RUN}` }));
  assert.equal((await api(asesorA, 'PUT', `/api/empresas/${e.id}`, { ciudad: 'A', version: e.version })).status, 200);
  const tarde = await api(asesorB, 'PUT', `/api/empresas/${e.id}`, { ciudad: 'B', version: e.version });
  assert.equal(tarde.status, 409);
  assert.equal(tarde.json.actual.ciudad, 'A');
  const rs = await Promise.all([1, 2, 3, 4].map(n => api(asesorA, 'POST', `/api/empresas/${e.id}/interacciones`, { notas: `n${n}` })));
  assert.deepEqual(rs.map(r => r.status), [201, 201, 201, 201]);
  const final = (await api(asesorA, 'GET', `/api/empresas/${e.id}`)).json;
  assert.deepEqual(final.historial_crm.map(h => h.notas).sort(), ['n1', 'n2', 'n3', 'n4']);
});

test('datos no válidos se rechazan con el motivo', async () => {
  assert.equal((await api(asesorA, 'POST', '/api/empresas', { ciudad: 'X' })).status, 400);
  const largo = await api(asesorA, 'POST', '/api/empresas', ficha({ ciudad: 'x'.repeat(200) }));
  assert.equal(largo.status, 400);
  assert.match(largo.json.error, /demasiado largo/);
});

test('importar: guarda, omite las repetidas y señala las filas sin nombre', async () => {
  const filas = [ficha({ nombre_clinica: `Lote1 ${RUN}` }), { ciudad: 'Sin nombre' }, ficha({ nombre_clinica: `Lote2 ${RUN}` }), ficha({ nombre_clinica: `LOTE1 ${RUN}` })];
  const r = await api(asesorA, 'POST', '/api/empresas/lote', { empresas: filas });
  assert.equal(r.status, 201);
  assert.deepEqual([r.json.creadas.length, r.json.omitidas, r.json.errores.map(e => e.fila)], [2, 1, [1]]);
  const otra = await api(asesorA, 'POST', '/api/empresas/lote', { empresas: filas });
  assert.equal(otra.json.creadas.length, 0);
  assert.equal((await api(candidato, 'POST', '/api/empresas/lote', { empresas: filas })).status, 403);
});

test('el formulario público llega al equipo sin poder fijar campos internos, y tiene límite', async () => {
  assert.equal((await api(null, 'POST', '/api/empresas', ficha())).status, 401);
  assert.equal((await api(null, 'GET', '/api/empresas')).status, 401);
  assert.equal((await api(null, 'POST', '/api/empresas/solicitudes', solicitud({ telefono: ' ' }))).status, 400);
  assert.equal((await api(null, 'POST', '/api/empresas/solicitudes', solicitud({ correo_contacto: 'no-es-correo' }))).status, 400);
  const r = await api(null, 'POST', '/api/empresas/solicitudes', solicitud({
    requisitos: 'Turno de noche', fecha_reunion: '2027-01-10T10:00',
    etapa_b2b: 'Convenio Firmado', asesor_asignado: 'Yo', id: 'elegido', id_usuario: 'user-cand-c', historial_crm: [{ notas: 'falso' }]
  }));
  assert.equal(r.status, 201);
  assert.deepEqual(Object.keys(r.json).sort(), ['ok', 'referencia']);

  const e = (await api(asesorA, 'GET', '/api/empresas')).json.find(x => x.nombre_clinica === `Hospital Web ${RUN}`);
  assert.equal(e.etapa_b2b, 'Lead B2B Nuevo');
  assert.equal(e.id_usuario, null);
  assert.notEqual(e.id, 'elegido');
  assert.ok(!e.asesor_asignado);
  assert.match(e.notas, /Más de 15 plazas.*Turno de noche/);
  assert.equal(e.plazas_solicitadas, 15);
  assert.equal(e.historial_crm.length, 1);
  assert.equal(e.historial_crm[0].proxima_cita, '2027-01-10T10:00');

  // Aviso al equipo (Jonathan Urbano es Super Asesor en los datos iniciales del modo fichero).
  if (!PG_URL) {
    const jefe = createToken({ id: 'd973ef09-e8ea-4181-9919-5e9393c221e7', correo: 'x@test.local', roles: ['Super Asesor'] });
    let aviso;
    for (let i = 0; i < 20 && !aviso; i++) {
      aviso = (await api(jefe, 'GET', '/api/notificaciones')).json.find(n => n.tipo === 'Nuevo_Lead_B2B');
      if (!aviso) await new Promise(ok => setTimeout(ok, 50));
    }
    assert.match(aviso.mensaje, /Hospital Web/);
  }

  let ultimo;
  for (let i = 0; i < 5; i++) ultimo = await api(null, 'POST', '/api/empresas/solicitudes', solicitud({ telefono: '' }));
  assert.equal(ultimo.status, 429);
});

test('fuera del equipo no se ven las empresas ajenas ni las notas internas', async () => {
  assert.deepEqual((await api(candidato, 'GET', '/api/empresas')).json, []);
  const { vistaEmpresa } = require('../permisos');
  const e = { id: 'e1', nombre_clinica: 'K', correo_contacto: 'x@y.z', notas: 'interno', historial_crm: [{}], etapa_b2b: 'Lead', asesor_asignado: 'A' };
  const propia = vistaEmpresa({ staff: false, empresasPropias: new Set(['e1']) }, e);
  assert.deepEqual(Object.keys(propia).sort(), ['correo_contacto', 'id', 'nombre_clinica']);
  assert.deepEqual(Object.keys(vistaEmpresa({ staff: false, empresasPropias: new Set() }, e)).sort(), ['id', 'nombre_clinica']);
});
