/* node --test desktop/test  — the page library and zip code, against the real built-in pages */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { Library } = require('../library');
const { readZip, writeZip } = require('../zip');

const WEB = path.join(__dirname, '..', '..');
const fresh = () => new Library({ webRoot: WEB, libRoot: fs.mkdtempSync(path.join(os.tmpdir(), 'vs-lib-')) });
const page = (title, extra = {}) => JSON.stringify({ title, accent: 'mint', author: 'operator', updated: '2026-12-06', blocks: [{ type: 'text', text: 'Hello [[fatiha/welcome|home]]' }], ...extra });
const json = r => JSON.parse(r.body);

test('zip: write → read round trip (stored + deflated, unicode names)', () => {
  const big = 'x'.repeat(5000), z = writeZip({ 'a.txt': 'hi', 'dir/ü-ñ.json': big, 'bin.png': Buffer.from([0, 1, 2, 255]) });
  const back = Object.fromEntries(readZip(z).map(e => [e.name, e.data]));
  assert.equal(back['a.txt'].toString(), 'hi'); assert.equal(back['dir/ü-ñ.json'].toString(), big); assert.deepEqual([...back['bin.png']], [0, 1, 2, 255]);
  assert.throws(() => readZip(Buffer.from('not a zip at all, sorry')), /not a zip/);
});

test('serves built-in files and merges indexes', () => {
  const L = fresh();
  assert.equal(L.resolve('/index.html').status, 200);
  assert.equal(L.resolve('/').file, path.join(WEB, 'index.html'));
  assert.deepEqual(json(L.resolve('/pages/fatiha/index.json')).pages, ['welcome', 'sample-intel', 'custom-lab']);
  assert.equal(L.resolve('/pages/holo/print/print.js').status, 200);
  assert.equal(L.resolve('/nope.txt').status, 404);
});

test('refuses to leave its folders', () => {
  const L = fresh();
  for (const p of ['/desktop/main.js', '/.git/config', '/../package.json', '/pages/../../etc/passwd', '/%2e%2e/%2e%2e/x', '/pages/fatiha/welcome/../../../../desktop/main.js']) {
    const r = L.resolve(p); assert.ok(r.status === 403 || r.status === 404 || (r.file && r.file.startsWith(WEB)), p);
    if (r.file) assert.ok(!r.file.includes('desktop'), 'never serves the desktop folder via ..: ' + p);
  }
});

test('installs a Holo Studio export: page goes live, index merges, template added', () => {
  const L = fresh();
  const r = L.install({ 'pages/community/my-phones/page.json': page('My phones'), 'pages/community/my-phones/photo.png': Buffer.from([137, 80, 78, 71]), 'pages/community/index.json': '{"pages":["my-phones"]}', '_INSTALL.txt': 'x' });
  assert.deepEqual(r, { installed: ['community/my-phones'], errors: [] });
  assert.deepEqual(json(L.resolve('/pages/community/index.json')).pages, ['my-phones']);
  assert.equal(L.resolve('/pages/community/my-phones/index.html').status, 200, 'data page gets the page template');
  assert.match(fs.readFileSync(L.resolve('/pages/community/my-phones/index.html').file, 'utf8'), /<title>My phones<\/title>/);
  assert.equal(L.resolve('/pages/community/my-phones/photo.png').type, 'image/png');
  assert.deepEqual(L.list().user, ['community/my-phones']);
});

test('imports a dropped zip, even with a wrapping folder', () => {
  const L = fresh();
  const z = writeZip({ 'Downloads/viewscape-page/pages/operator/notes/page.json': page('Notes'), 'Downloads/viewscape-page/pages/operator/notes/index.html': '<!doctype html><title>Notes</title>', '__MACOSX/._junk': 'x' });
  assert.deepEqual(L.importZip(z), { installed: ['operator/notes'], errors: [] });
  assert.deepEqual(json(L.resolve('/pages/operator/index.json')).pages, ['welcome', 'notes']);
});

test('rejects bad pages with a reason, keeps the good ones', () => {
  const L = fresh();
  const r = L.install({
    'pages/operator/good/page.json': page('Good'),
    'pages/operator/bad/page.json': '{ not json',
    'pages/operator/empty/page.json': JSON.stringify({ title: 'x' }),
    'pages/nowhere/thing/page.json': page('Thing'),
    'pages/operator/../evil/page.json': page('Evil'),
    'pages/operator/noentry/page.json': page('App', { type: 'custom' })
  });
  assert.deepEqual(r.installed, ['operator/good']);
  assert.equal(r.errors.length, 5, r.errors.join('\n'));
  assert.ok(r.errors.some(e => /not valid JSON/.test(e)) && r.errors.some(e => /no "nowhere" tab/.test(e)) && r.errors.some(e => /unsafe path/i.test(e)) && r.errors.some(e => /custom page without/.test(e)));
});

test('a library page overrides a built-in page with the same address', () => {
  const L = fresh();
  L.install({ 'pages/fatiha/welcome/page.json': page('My welcome'), 'pages/fatiha/welcome/index.html': '<!doctype html><title>mine</title>' });
  assert.equal(JSON.parse(fs.readFileSync(L.resolve('/pages/fatiha/welcome/page.json').file)).title, 'My welcome');
  assert.deepEqual(json(L.resolve('/pages/fatiha/index.json')).pages, ['welcome', 'sample-intel', 'custom-lab'], 'no duplicate slugs');
});

test('remove: your pages are deleted, built-in pages are only hidden and can be restored', () => {
  const L = fresh();
  L.install({ 'pages/operator/notes/page.json': page('Notes') });
  assert.equal(L.remove('operator', 'notes').user, true);
  assert.equal(fs.existsSync(L.userPageDir('operator', 'notes')), false);
  assert.deepEqual(json(L.resolve('/pages/operator/index.json')).pages, ['welcome']);
  const r = L.remove('fatiha', 'custom-lab');
  assert.equal(r.builtIn, true);
  assert.deepEqual(json(L.resolve('/pages/fatiha/index.json')).pages, ['welcome', 'sample-intel']);
  assert.equal(L.resolve('/pages/fatiha/custom-lab/page.json').status, 404);
  assert.ok(fs.existsSync(path.join(WEB, 'pages/fatiha/custom-lab/page.json')), 'app files untouched');
  L.restore('fatiha/custom-lab');
  assert.deepEqual(json(L.resolve('/pages/fatiha/index.json')).pages, ['welcome', 'sample-intel', 'custom-lab']);
});

test('hide / show', () => {
  const L = fresh();
  L.setHidden('fatiha', 'sample-intel', true);
  assert.deepEqual(json(L.resolve('/pages/fatiha/index.json')).pages, ['welcome', { slug: 'sample-intel', hidden: true }, 'custom-lab']);
  L.setHidden('fatiha', 'sample-intel', false);
  assert.deepEqual(json(L.resolve('/pages/fatiha/index.json')).pages, ['welcome', 'sample-intel', 'custom-lab']);
});

test('export a page as a zip → import it into another library', () => {
  const A = fresh(), B = fresh();
  A.install({ 'pages/community/my-phones/page.json': page('My phones'), 'pages/community/my-phones/data/specs.json': '{"ram":"16GB"}' });
  const z = A.exportPage('community', 'my-phones');
  assert.ok(readZip(z).some(e => e.name === 'pages/community/my-phones/data/specs.json'));
  assert.deepEqual(B.importZip(z).installed, ['community/my-phones']);
  assert.equal(B.resolve('/pages/community/my-phones/data/specs.json').status, 200);
  assert.deepEqual(readZip(A.exportPage('fatiha', 'welcome')).filter(e => e.name.endsWith('page.json')).length, 1, 'built-in pages export too');
});

test('zip bomb guard', () => {
  const huge = Buffer.alloc(40 * 1024 * 1024, 0), z = writeZip({ 'pages/operator/x/page.json': huge });
  assert.throws(() => readZip(z), /Suspicious compression/);
});
