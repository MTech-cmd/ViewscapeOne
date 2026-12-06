/* Viewscape One Desktop — the page library.
 * The app ships its built-in pages read-only (webRoot). Everything you add lives in your library (libRoot, in the
 * user's app-data folder). Requests are answered from the library first, then from the built-in pages, and every
 * pages/<tab>/index.json is the merge of both — so installing, hiding or removing a page never touches the app files.
 * Plain Node, no Electron: the same code serves the window and the tests.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { readZip, writeZip } = require('./zip');

const SLUG = /^[a-z0-9][a-z0-9-]{0,48}$/;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.m4v': 'video/mp4', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4',
  '.pdf': 'application/pdf', '.csv': 'text/csv; charset=utf-8', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.zip': 'application/zip'
};
const mime = f => MIME[path.extname(f).toLowerCase()] || 'application/octet-stream';
const isFile = f => { try { return fs.statSync(f).isFile(); } catch { return false; } };
const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };

class Library {
  constructor({ webRoot, libRoot }) {
    this.web = path.resolve(webRoot); this.lib = path.resolve(libRoot);
    fs.mkdirSync(path.join(this.lib, 'pages'), { recursive: true });
    this.statePath = path.join(this.lib, 'state.json');
    this.V = require(path.join(this.web, 'assets/js/vs.validate.js'));
  }

  /* ---------- state: what you hid or removed from the built-in pages ---------- */
  state() { return { removed: [], hidden: [], ...readJSON(this.statePath, {}) }; }
  saveState(s) { fs.writeFileSync(this.statePath, JSON.stringify({ removed: [...new Set(s.removed)], hidden: [...new Set(s.hidden)] }, null, 2)); }
  config() { return readJSON(path.join(this.lib, 'viewscape.config.json'), null) || readJSON(path.join(this.web, 'viewscape.config.json'), { sources: [] }); }
  sources() { return this.config().sources.map(s => s.id); }
  index(root, src) { const j = readJSON(path.join(root, 'pages', src, 'index.json'), { pages: [] }); return (j.pages || []).map(p => typeof p === 'string' ? { slug: p } : p).filter(p => p && SLUG.test(p.slug || '')); }
  userPageDir(src, slug) { return path.join(this.lib, 'pages', src, slug); }
  isUserPage(src, slug) { return this.index(this.lib, src).some(p => p.slug === slug) && isFile(path.join(this.userPageDir(src, slug), 'page.json')); }
  isBuiltIn(src, slug) { return this.index(this.web, src).some(p => p.slug === slug); }

  mergedIndex(src) {
    const st = this.state(), seen = new Set(), pages = [];
    for (const e of [...this.index(this.web, src), ...this.index(this.lib, src)]) {
      if (seen.has(e.slug)) continue; seen.add(e.slug);
      const ref = `${src}/${e.slug}`;
      if (st.removed.includes(ref)) continue;
      pages.push(st.hidden.includes(ref) || e.hidden ? { slug: e.slug, hidden: true } : e.slug);
    }
    return { pages };
  }

  /* ---------- answering vs://app/<path> ---------- */
  resolve(urlPath) {
    let p; try { p = decodeURIComponent(String(urlPath).split(/[?#]/)[0]); } catch { return { status: 400 }; }
    p = p.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!p || p.endsWith('/')) p += 'index.html';
    const norm = path.posix.normalize(p);
    if (norm.startsWith('..') || norm.startsWith('/') || norm.includes('\0')) return { status: 403 };
    if (/^(desktop|node_modules|\.git)(\/|$)/.test(norm) || /(^|\/)\.[^/]/.test(norm)) return { status: 404 };   // app internals and dot-files are never served
    let m;
    if ((m = norm.match(/^pages\/([a-z0-9-]+)\/index\.json$/))) return { status: 200, type: MIME['.json'], body: JSON.stringify(this.mergedIndex(m[1]), null, 2) + '\n' };
    if (norm === 'viewscape.config.json' && isFile(path.join(this.lib, norm))) return { status: 200, type: MIME['.json'], file: path.join(this.lib, norm) };
    if ((m = norm.match(/^pages\/([a-z0-9-]+)\/([a-z0-9-]+)\//))) {
      const lf = path.join(this.lib, norm);
      if (isFile(lf)) return { status: 200, type: mime(lf), file: lf };
      if (this.state().removed.includes(`${m[1]}/${m[2]}`)) return { status: 404 };
    }
    const wf = path.join(this.web, norm);
    if (isFile(wf)) return { status: 200, type: mime(wf), file: wf };
    return { status: 404 };
  }

  /* ---------- installing pages (from Holo Studio, AI Studio or a dropped zip) ---------- */
  /** @param {Record<string, Buffer|Uint8Array|string>} files paths like pages/<tab>/<slug>/<file>; anything before "pages/" is ignored */
  install(files) {
    const known = new Set(this.sources()), pages = new Map(), errors = [];
    for (let [k, v] of Object.entries(files || {})) {
      k = String(k).replace(/\\/g, '/');
      const at = k.indexOf('pages/'); if (at < 0) continue;
      k = k.slice(at);
      if (/(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db)(\/|$)/.test(k)) continue;
      const parts = k.split('/');
      if (parts.length < 4) continue;                                     // pages/<tab>/index.json is rebuilt by the library
      const [, src, slug, ...rest] = parts;
      if (!SLUG.test(src) || !SLUG.test(slug) || rest.some(s => !s || s === '.' || s === '..' || s.includes('\0'))) { errors.push(`Skipped unsafe path: ${k}`); continue; }
      const ref = `${src}/${slug}`;
      if (!pages.has(ref)) pages.set(ref, { src, slug, files: [] });
      pages.get(ref).files.push([rest.join('/'), Buffer.isBuffer(v) ? v : Buffer.from(v instanceof Uint8Array ? v : String(v))]);
    }
    const installed = [];
    for (const [ref, pg] of pages) {
      if (!known.has(pg.src)) { errors.push(`${ref}: there is no "${pg.src}" tab in this Viewscape`); continue; }
      const pj = pg.files.find(([f]) => f === 'page.json');
      if (!pj) { errors.push(`${ref}: no page.json`); continue; }
      let meta; try { meta = JSON.parse(pj[1].toString('utf8')); } catch (e) { errors.push(`${ref}: page.json is not valid JSON (${e.message})`); continue; }
      const r = this.V.page(meta);
      if (!r.ok) { errors.push(`${ref}: ${r.errors.join('; ')}`); continue; }
      const entry = meta.entry || 'index.html';
      if (!pg.files.some(([f]) => f === entry)) {
        if (meta.type === 'custom') { errors.push(`${ref}: custom page without ${entry}`); continue; }
        const tpl = fs.readFileSync(path.join(this.web, 'templates/page/index.html'), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, x) => ({ TITLE: meta.title, SOURCE: pg.src, DATE: new Date().toISOString().slice(0, 10) })[x] ?? '');
        pg.files.push(['index.html', Buffer.from(tpl)]);
      }
      const dir = this.userPageDir(pg.src, pg.slug), tmp = dir + '.incoming-' + process.pid;
      fs.rmSync(tmp, { recursive: true, force: true });
      for (const [f, data] of pg.files) { const out = path.join(tmp, f); if (!out.startsWith(tmp + path.sep)) continue; fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, data); }
      fs.rmSync(dir, { recursive: true, force: true }); fs.renameSync(tmp, dir);                 // replace atomically-ish
      const ixf = path.join(this.lib, 'pages', pg.src, 'index.json'), ix = readJSON(ixf, { pages: [] });
      if (!ix.pages.some(p => (typeof p === 'string' ? p : p.slug) === pg.slug)) ix.pages.push(pg.slug);
      fs.writeFileSync(ixf, JSON.stringify(ix, null, 2) + '\n');
      const st = this.state(); st.removed = st.removed.filter(x => x !== ref); this.saveState(st);
      installed.push(ref);
    }
    if (!installed.length && !errors.length) errors.push('No pages found — a page is a folder pages/<tab>/<slug>/ with a page.json');
    return { installed, errors };
  }
  importZip(buf) { const files = {}; for (const e of readZip(buf)) files[e.name] = e.data; return this.install(files); }

  /* ---------- managing ---------- */
  remove(src, slug) {
    const ref = `${src}/${slug}`; let user = false;
    if (this.index(this.lib, src).some(p => p.slug === slug)) {
      user = true;
      fs.rmSync(this.userPageDir(src, slug), { recursive: true, force: true });
      const ixf = path.join(this.lib, 'pages', src, 'index.json'), ix = readJSON(ixf, { pages: [] });
      ix.pages = ix.pages.filter(p => (typeof p === 'string' ? p : p.slug) !== slug); fs.writeFileSync(ixf, JSON.stringify(ix, null, 2) + '\n');
    }
    const st = this.state();
    if (this.isBuiltIn(src, slug)) st.removed.push(ref);                 // built-in pages are only hidden from view, never deleted
    st.hidden = st.hidden.filter(x => x !== ref); this.saveState(st);
    return { removed: ref, builtIn: this.isBuiltIn(src, slug), user };
  }
  restore(ref) { const st = this.state(); st.removed = st.removed.filter(x => x !== ref); this.saveState(st); return { restored: ref }; }
  setHidden(src, slug, hidden) { const ref = `${src}/${slug}`, st = this.state(); st.hidden = st.hidden.filter(x => x !== ref); if (hidden) st.hidden.push(ref); this.saveState(st); return { ref, hidden: !!hidden }; }
  list() {
    const user = [];
    for (const src of this.sources()) for (const p of this.index(this.lib, src)) user.push(`${src}/${p.slug}`);
    const st = this.state();
    return { user, removed: st.removed, hidden: st.hidden, libRoot: this.lib };
  }
  /** a page as a zip anyone can drop into their Viewscape */
  exportPage(src, slug) {
    const ref = `${src}/${slug}`, base = isFile(path.join(this.userPageDir(src, slug), 'page.json')) ? this.userPageDir(src, slug) : path.join(this.web, 'pages', src, slug);
    if (!isFile(path.join(base, 'page.json'))) throw new Error(`No page ${ref}`);
    const files = {};
    const walk = (dir, rel) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, e.name), r = rel ? rel + '/' + e.name : e.name; if (e.isDirectory()) walk(f, r); else files[`pages/${src}/${slug}/${r}`] = fs.readFileSync(f); } };
    walk(base, '');
    files['_INSTALL.txt'] = `Viewscape One page: ${ref}\n\nViewscape One desktop: drop this zip on the window.\nWebsite: unzip into the project folder and add "${slug}" to pages/${src}/index.json.\n`;
    return writeZip(files);
  }
}

module.exports = { Library, mime };
