/**
 * Comprobaciones del frontend que no necesitan navegador:
 * - los datos se escapan al pintarlos (nadie puede inyectar código desde el formulario público),
 * - no quedan variables usadas sin declarar (una así dejó sin abrir la pantalla de Empresas),
 * - una solicitud que no llega al servidor nunca se da por creada.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const JS = path.join(__dirname, '..', '..', 'frontend', 'public', 'js');
const leer = f => fs.readFileSync(path.join(JS, f), 'utf8');
const MAIN = leer('main.js');

function funcion(nombre) {
  const i = MAIN.indexOf(`function ${nombre}(`);
  assert.notEqual(i, -1, `no existe ${nombre}`);
  return MAIN.slice(i, MAIN.indexOf('\n}\n', i) + 2);
}
const util = vm.createContext({});
vm.runInContext(['escapeHtml', 'jsAttr', 'safeUrl'].map(funcion).join('\n'), util);

test('escapeHtml neutraliza HTML y conserva el cero', () => {
  assert.equal(util.escapeHtml('<img src=x onerror="a">'), '&lt;img src=x onerror=&quot;a&quot;&gt;');
  assert.equal(util.escapeHtml(0), '0');
  assert.equal(util.escapeHtml(null), '');
  assert.equal(util.escapeHtml(undefined), '');
});

test('jsAttr no deja salir de la cadena de un onclick y conserva el valor', () => {
  for (const v of ["x');alert(1);//", `O'Neil "Cía" & <b>`, 'a\\', 'dos\nlíneas']) {
    const escapado = util.jsAttr(v);
    assert.doesNotMatch(escapado, /['"<>&`\n]/);
    assert.equal(vm.runInNewContext(`'${escapado}'`), v);
  }
});

test('safeUrl bloquea javascript: y admite los enlaces normales', () => {
  for (const u of ['javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'java\nscript:alert(1)', 'vbscript:x']) assert.equal(util.safeUrl(u), '#');
  for (const u of ['https://meet.google.com/abc', '/img/a.png', 'data:application/pdf;base64,AA', '#']) assert.equal(util.safeUrl(u), u);
});

test('las plantillas no pintan datos de personas sin escapar', () => {
  const crudo = /\$\{\s*(c|cand|n|nota|d|doc|e|emp|v|a|u|t|m)\??\.(nombre|correo|telefono|pais|ciudad|especialidad|contenido|mensaje|titulo|comentario|notas_internas|nombre_clinica|contacto_nombre)\s*(\|\|[^}]*)?\}[^`]*<\//;
  const malas = MAIN.split('\n').map((l, i) => [i + 1, l]).filter(([, l]) => crudo.test(l)).map(([i, l]) => `${i}: ${l.trim().slice(0, 120)}`);
  assert.deepEqual(malas, []);
});

test('el estado de la pantalla de Empresas y de postular a una vacante está declarado', () => {
  const usadas = new Set(MAIN.match(/\b_(?:b2b|currentB2B)\w+/g));
  assert.ok(usadas.size >= 8);
  for (const v of usadas) assert.match(MAIN, new RegExp(`\\b(let|const|var) ${v}\\b`), `${v} se usa sin declarar`);
  assert.doesNotMatch(MAIN, /\bselectProfession\(/);
});

function dbCon(fetchFalso) {
  const ctx = { console: { log() { }, warn() { }, error() { } }, setTimeout, clearTimeout, Headers, localStorage: { getItem: () => null, setItem() { }, removeItem() { } }, location: { hostname: 'x.test', hash: '' }, alert() { } };
  ctx.window = ctx;
  ctx.fetch = fetchFalso;
  vm.createContext(ctx);
  for (const f of ['db.js', 'mockData.js']) vm.runInContext(leer(f), ctx);
  return vm.runInContext('DB', ctx);
}

test('createCandidato devuelve null y explica el motivo si no llega al servidor', async () => {
  const datos = { nombre: 'Prueba', correo: 'p@test.local' };
  const sinRed = dbCon(async () => { throw new Error('sin red'); });
  assert.equal(await sinRed.createCandidato(datos), null);
  assert.match(sinRed.errorCandidato, /conexión/);

  const limite = dbCon(async () => new Response(JSON.stringify({ error: 'Demasiados intentos.' }), { status: 429 }));
  assert.equal(await limite.createCandidato(datos), null);
  assert.equal(limite.errorCandidato, 'Demasiados intentos.');

  const caido = dbCon(async () => new Response('<html>', { status: 502 }));
  assert.equal(await caido.createCandidato(datos), null);
  assert.match(caido.errorCandidato, /servidor/);
});
