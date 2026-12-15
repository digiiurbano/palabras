/**
 * Prueba de extremo a extremo del guardado por registro del frontend:
 * carga el frontend/public/js/db.js real en dos "navegadores" (contextos vm con su propio
 * localStorage) contra un servidor real, y comprueba que no se pisan entre ellos.
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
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
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'jnp-front-'));
const JS = path.join(__dirname, '..', '..', 'frontend', 'public', 'js');
const RUN = Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
const CAND = `cand-front-${RUN}`;

let child;
async function arrancar() {
  if (!PORT) { PORT = await puertoLibre(); BASE = `http://127.0.0.1:${PORT}`; }
  const env = { ...process.env, PORT: String(PORT), AUTH_SECRET: SECRET, STORE_FILE: path.join(TMP, 'registros.json'), DATA_FILE: path.join(TMP, 'data.json'), FRONTEND_URL: 'http://localhost' };
  ['DATABASE_URL', 'PGHOST', 'PGDATABASE', 'PGUSER', 'PGPASSWORD', 'PGPORT'].forEach(k => delete env[k]);
  if (process.env.TEST_DATABASE_URL) env.DATABASE_URL = process.env.TEST_DATABASE_URL;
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

function navegador(usuario, localInicial = {}) {
  const store = new Map(Object.entries(localInicial));
  const localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k)
  };
  store.set('jnp_api_url', BASE);
  store.set('jnpalabras_session', JSON.stringify({ ...usuario, token: createToken(usuario) }));
  const ctx = {
    console: { log() { }, warn() { }, error: console.error },
    setTimeout, clearTimeout, Headers, JSON, Date, Math, Promise, Set, Map,
    localStorage,
    alert: () => { throw new Error('alert inesperado (¿401?)'); },
    location: { hostname: 'app.jnpalabras.test', hash: '', reload() { } }
  };
  ctx.window = ctx;
  ctx.fetch = fetch;
  vm.createContext(ctx);
  for (const f of ['db.js', 'mockData.js']) vm.runInContext(fs.readFileSync(path.join(JS, f), 'utf8'), ctx, { filename: f });
  vm.runInContext('globalThis.DB = DB;', ctx);
  ctx.store = store;
  return ctx;
}
const esperar = ms => new Promise(r => setTimeout(r, ms));
async function sincronizado(nav) { await esperar(200); await nav.DB._sync(); }

const A = { id: 'u-front-a', nombre: 'Asesora A', correo: 'a@test.local', roles: ['Asesor'] };
const B = { id: 'u-front-b', nombre: 'Asesor B', correo: 'b@test.local', roles: ['Super Asesor'] };

before(arrancar);
after(() => { child.kill(); fs.rmSync(TMP, { recursive: true, force: true }); });

test('dos navegadores guardan notas a la vez sin pisarse', async () => {
  const navA = navegador(A);
  const navB = navegador(B);
  await navA.DB.init();
  await navB.DB.init();
  navA.DB.addNota({ id: `n-${RUN}-A`, id_candidato: CAND, autor: A.nombre, contenido: 'Llamada de A' });
  navB.DB.addNota({ id: `n-${RUN}-B`, id_candidato: CAND, autor: B.nombre, contenido: 'Llamada de B' });
  await Promise.all([sincronizado(navA), sincronizado(navB)]);

  // Un tercer navegador (o A al recargar) ve las dos.
  const navA2 = navegador(A);
  await navA2.DB.init();
  const ids = [...navA2.DB.getNotas(CAND).map(n => n.id)].sort();
  assert.deepEqual(Array.from(ids), [`n-${RUN}-A`, `n-${RUN}-B`]);
});

test('notificaciones llegan al destinatario y "marcar leídas" se guarda', async () => {
  const navA = navegador(A);
  await navA.DB.init();
  navA.DB.addNotificacion({ id_usuario_dest: B.id, tipo: 'Sistema', titulo: `Aviso ${RUN}`, mensaje: 'Hola B' });
  await sincronizado(navA);
  assert.equal(navA.DB.getNotificaciones(B.id).length, 0, 'la de B no se queda en el navegador de A');

  const navB = navegador(B);
  await navB.DB.init();
  assert.equal(navB.DB.getNotificaciones(B.id).filter(n => n.titulo === `Aviso ${RUN}`).length, 1);
  assert.ok(navB.DB.getNotifNoLeidas(B.id) >= 1);
  navB.DB.marcarTodasLeidas(B.id);
  await sincronizado(navB);

  const navB2 = navegador(B);
  await navB2.DB.init();
  assert.equal(navB2.DB.getNotifNoLeidas(B.id), 0);
});

test('edición concurrente: la segunda recibe la versión del otro en vez de pisarla', async () => {
  const navA = navegador(A);
  const navB = navegador(B);
  await navA.DB.init();
  await navB.DB.init();
  navA.DB.addDocumento({ id: `d-${RUN}`, id_candidato: CAND, nombre: 'Pasaporte.pdf' });
  await sincronizado(navA);
  await navB.DB.init(true);
  // Los dos tienen la versión 1; A guarda primero.
  navA.DB.updateDocumento(`d-${RUN}`, { estado: 'Aprobado' });
  await sincronizado(navA);
  navB.DB.updateDocumento(`d-${RUN}`, { estado: 'Rechazado', comentario: 'borroso' });
  await sincronizado(navB);
  assert.equal(navB.DB.getDocumentoById(`d-${RUN}`).estado, 'Aprobado', 'B ve el cambio de A');

  const nav3 = navegador(B);
  await nav3.DB.init();
  assert.equal(nav3.DB.getDocumentoById(`d-${RUN}`).estado, 'Aprobado');
});

test('las notas que solo estaban en el localStorage (guardado fallido antiguo) se suben', async () => {
  const viejo = { notas: [{ id: `n-${RUN}-huerfana`, id_candidato: CAND, autor: A.nombre, contenido: 'nota que nunca llegó', fecha: '2026-12-01' }] };
  const navA = navegador(A, { jnp_local_db_v2: JSON.stringify(viejo) });
  await navA.DB.init();
  await sincronizado(navA);
  const navB = navegador(B);
  await navB.DB.init();
  assert.ok(navB.DB.getNotas(CAND).some(n => n.id === `n-${RUN}-huerfana`));
});

test('borrar una nota en un navegador no la resucita otro con copia local antigua', async () => {
  const navA = navegador(A);
  await navA.DB.init();
  const copiaLocal = navA.store.get('jnp_local_db_v2');
  const copiaSync = navA.store.get('jnp_sync_v1');
  const navB = navegador(B);
  await navB.DB.init();
  navB.DB.get().notas = navB.DB.get().notas.filter(n => n.id !== `n-${RUN}-A`);
  navB.DB.save(navB.DB.get());
  await sincronizado(navB);
  // A recarga con su localStorage antiguo (aún contiene la nota borrada).
  const navA2 = navegador(A, { jnp_local_db_v2: copiaLocal, jnp_sync_v1: copiaSync });
  await navA2.DB.init();
  await sincronizado(navA2);
  assert.ok(!navA2.DB.getNotas(CAND).some(n => n.id === `n-${RUN}-A`));
});
