/*!
 * Viewscape One — vs.holo.js
 * Shared by Holo Studio and the draft viewer.
 *   VS.holo.files   attached files for drafts (IndexedDB — localStorage can't hold binary)
 *   VS.holo.toPage  draft → page.json (the same format a page folder uses)
 *   VS.holo.links   [[Title]] resolution against drafts + live pages
 *   VS.holo.packDrafts / packPage / exportZip   drafts or a live page → page files → zip (the wheel's Export zip)
 *   VS.holo.copyDraft   duplicate a draft with its files (drafts as templates)
 *   VS.holo.zip     minimal ZIP writer (store, no compression)
 * Load after vs.core.js and vs.validate.js.
 */
(function () {
  'use strict';
  const VS = window.VS;
  const H = VS.holo = {};
  const slugify = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
  H.slugify = slugify;
  H.uid = (p = 'd') => p + Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 7);
  H.today = () => new Date().toISOString().slice(0, 10);

  /* ---------- attached files (IndexedDB) ---------- */
  let _db;
  const db = () => _db ||= new Promise((res, rej) => {
    const r = indexedDB.open('viewscape', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('files', mode), s = t.objectStore('files'), out = fn(s); t.oncomplete = () => res(out && out.result); t.onerror = () => rej(t.error); }); };
  H.files = {
    put: (draftId, fileId, file) => tx('readwrite', s => s.put({ name: file.name, type: file.type, blob: file }, draftId + '/' + fileId)),
    get: (draftId, fileId) => tx('readonly', s => s.get(draftId + '/' + fileId)),
    remove: (draftId, fileId) => tx('readwrite', s => s.delete(draftId + '/' + fileId)),
    async removeAll(draftId) { const keys = await tx('readonly', s => s.getAllKeys()); await Promise.all((keys || []).filter(k => String(k).startsWith(draftId + '/')).map(k => tx('readwrite', s => s.delete(k)))); }
  };
  /** object URLs for a draft's attached files — call release() when done */
  H.fileUrls = async draft => {
    const map = new Map(), urls = [];
    for (const b of draft.blocks || []) if (b.kind === 'media' && b.fileId) {
      try { const f = await H.files.get(draft.id, b.fileId); if (f) { const u = URL.createObjectURL(f.blob); urls.push(u); map.set(b.fileId, u); } } catch { /* missing file: shown as its name */ }
    }
    return { get: id => map.get(id), release: () => urls.forEach(u => URL.revokeObjectURL(u)) };
  };

  /* ---------- links: [[Title]] / [[Title|text]] / [[source/slug]] / plain URL ---------- */
  const WIKI = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
  H.WIKI = WIKI;
  H.wikiTargets = text => { const out = []; let m; const re = new RegExp(WIKI.source, 'g'); while ((m = re.exec(text || ''))) out.push(m[1].trim()); return out; };
  /** index of everything a link can point at: drafts + live pages (registry) */
  H.linkIndex = (reg) => {
    const byTitle = new Map(), byRef = new Map();
    const add = (title, ref, draftId) => { const v = { title, ref, draftId }; byRef.set(ref, v); if (title && !byTitle.has(title.toLowerCase())) byTitle.set(title.toLowerCase(), v); };
    VS.drafts.all().forEach(d => add(d.title, d.source + '/' + d.slug, d.id));                     // drafts first: they are what you're editing
    (reg && reg.pages || []).forEach(p => { if (!p.draft) add(p.meta.title || p.slug, p.ref, null); });
    return { resolve(t) { t = String(t || '').trim(); if (!t) return null; return byRef.get(t) || byTitle.get(t.toLowerCase()) || null; }, titles: () => [...byTitle.values()].map(v => v.title) };
  };
  H.isUrl = s => /^(https?:)?\/\//i.test(String(s || '').trim()) || /^mailto:/i.test(String(s || '').trim());

  /* ---------- media type from a URL or file ---------- */
  H.mediaType = (url, mime) => {
    if (mime) return mime.startsWith('image/') ? 'image' : mime.startsWith('video/') ? 'video' : mime.startsWith('audio/') ? 'audio' : 'file';
    const u = String(url || ''), clean = u.split(/[?#]/)[0].toLowerCase();
    if (/youtu\.be\/|youtube\.com\/|vimeo\.com\//.test(u) || /\.(mp4|webm|mov|m4v)$/.test(clean)) return 'video';
    if (/\.(jpe?g|png|gif|webp|svg|avif)$/.test(clean)) return 'image';
    if (/\.(mp3|wav|ogg|m4a)$/.test(clean)) return 'audio';
    if (/\.(pdf|zip|docx?|xlsx?|pptx?|csv|txt)$/.test(clean)) return 'file';
    return 'link';
  };

  /* ---------- draft → page.json ----------
     ctx.index   link index (H.linkIndex)
     ctx.src(b)  source for a media block (object URL for viewing, file name for export)
     ctx.mode    'preview' (unresolved links become "create" links) | 'view' | 'export'
     ctx.onLink(info)  callback for every resolved/unresolved link (export warnings) */
  const CARD_MIN = { s: 180, m: 250, l: 340 };
  H.toPage = (d, ctx) => {
    const idx = ctx.index, mode = ctx.mode || 'view', note = ctx.onLink || (() => { });
    const linkText = text => String(text || '').replace(new RegExp(WIKI.source, 'g'), (_, t, label) => {
      const target = t.trim(), lbl = (label || target).trim(), r = idx.resolve(target);
      note({ target, resolved: r });
      if (r) return `[[${r.ref}|${lbl}]]`;
      return mode === 'preview' ? `[${lbl}](holo-new:${encodeURIComponent(target)})` : lbl;
    });
    const linkTo = (target, item) => {
      target = String(target || '').trim(); if (!target) return item;
      if (H.isUrl(target)) return { ...item, href: target };
      const r = idx.resolve(target); note({ target, resolved: r });
      return r ? { ...item, page: r.ref } : item;
    };
    const blocks = [];
    for (const b of d.blocks || []) {
      switch (b.kind) {
        case 'heading': if (b.text) blocks.push({ type: 'heading', text: b.text, level: 2 }); break;
        case 'note': if ((b.text || '').trim()) blocks.push({ type: 'text', text: linkText(b.text) }); break;
        case 'cards': {
          const items = (b.items || []).filter(c => c.title || c.text || c.image).map(c => linkTo(c.link, { title: c.title || '', text: c.text ? linkText(c.text) : undefined, image: c.image || undefined, color: c.color || undefined, labels: VS.labels.of(c).length ? VS.labels.of(c) : undefined }));
          if (items.length) blocks.push({ type: 'cards', label: b.title || undefined, min: CARD_MIN[b.size || 'm'], items });
          break;
        }
        case 'media': {
          const src = ctx.src(b); if (!src) break;
          const t = b.type || 'link';
          if (t === 'link') blocks.push({ type: 'link', href: src, title: b.caption || src });
          else if (t === 'file') blocks.push({ type: 'file', src, title: b.caption || b.fileName || src.split('/').pop() });
          else blocks.push({ type: t, src, caption: b.caption || undefined });
          break;
        }
        case 'links': {
          const items = (b.items || []).filter(i => i.link).map(i => { const r = !H.isUrl(i.link) && idx.resolve(i.link); return linkTo(i.link, { title: i.label || (r ? r.title : i.link), text: i.text || undefined }); }).filter(i => i.page || i.href);
          if (items.length) blocks.push({ type: 'links', label: b.title || undefined, items });
          break;
        }
        case 'data': { const items = (b.rows || []).filter(r => r.key || r.value).map(r => ({ key: r.key || '', value: r.value || '' })); if (items.length) blocks.push({ type: 'kv', label: b.title || undefined, items }); break; }
        case 'callout': if (b.text || b.title) blocks.push({ type: 'callout', tone: b.tone || 'info', title: b.title || undefined, text: linkText(b.text || '') }); break;
        case 'quote': if (b.text) blocks.push({ type: 'quote', text: b.text, author: b.author || undefined }); break;
        case 'divider': blocks.push({ type: 'divider' }); break;
      }
    }
    // headings start sections (they become jump targets in the wheel)
    const sections = []; let cur = null;
    for (const bl of blocks) {
      if (bl.type === 'heading') { cur = { title: bl.text, blocks: [] }; sections.push(cur); continue; }
      if (!cur) { cur = { blocks: [] }; sections.push(cur); }
      cur.blocks.push(bl);
    }
    const page = { title: d.title || 'Untitled page', subtitle: d.subtitle || undefined, icon: d.icon || undefined, accent: d.accent || 'turquoise', tags: (d.tags || []).length ? d.tags : undefined, author: d.source, updated: d.updated || H.today() };
    if (sections.some(s => s.title)) page.sections = sections; else page.blocks = blocks;
    return page;
  };

  /* ---------- drafts → page files (Holo Studio export, the draft wheel's Export zip) ---------- */
  const refsOf = d => { const out = []; (d.blocks || []).forEach(b => { if (b.text) out.push(...H.wikiTargets(b.text)); (b.items || []).forEach(i => { if (i.link) out.push(i.link); if (i.text) out.push(...H.wikiTargets(i.text)); }); }); return out; };
  H.refsOf = refsOf;
  /** a draft plus every draft it links to (so the links keep working after export) */
  H.closure = (start, reg) => {
    const idx = H.linkIndex(reg), seen = new Map([[start.id, start]]), queue = [start];
    while (queue.length) { const d = queue.shift(); refsOf(d).forEach(t => { const r = idx.resolve(t); if (r && r.draftId && !seen.has(r.draftId)) { const x = VS.drafts.get(r.draftId); if (x) { seen.set(x.id, x); queue.push(x); } } }); }
    return [...seen.values()];
  };
  H.packDrafts = async (list, reg, label = 'page') => {
    const V = VS.validate, ids = new Set(list.map(d => d.id)), idx = H.linkIndex(reg), out = {}, bySrc = {}, unsaved = new Map(), dangling = new Set(), missing = [], errors = [];
    const tpl = await VS.fetchText(VS.root + 'templates/page/index.html');
    for (const d of list) {
      const page = H.toPage(d, { index: idx, mode: 'export', src: b => b.fileId ? b.fileName : b.url,
        onLink: ({ target, resolved }) => { if (!resolved) dangling.add(target); else if (resolved.draftId && !ids.has(resolved.draftId)) unsaved.set(resolved.draftId, resolved.title); } });
      const r = V.page(page);
      if (!r.ok) { r.errors.forEach(er => errors.push(`${d.title}: ${er}`)); continue; }
      const root = `pages/${d.source}/${d.slug}/`, vars = { TITLE: d.title, SOURCE: d.source, DATE: H.today() };
      out[root + 'index.html'] = tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? '');
      out[root + 'page.json'] = JSON.stringify(page, null, 2) + '\n';
      for (const b of d.blocks) if (b.kind === 'media' && b.fileId) {
        const f = await H.files.get(d.id, b.fileId).catch(() => null);
        if (f) out[root + b.fileName] = new Uint8Array(await f.blob.arrayBuffer()); else missing.push(`${d.title}: ${b.fileName}`);
      }
      (bySrc[d.source] ||= []).push(d.slug);
    }
    for (const [src, slugs] of Object.entries(bySrc)) out[`pages/${src}/index.json`] = await indexWith(src, slugs);
    const done = list.filter(d => (bySrc[d.source] || []).includes(d.slug));
    out['_INSTALL.txt'] = `Viewscape One — Holo Studio export\n\nDesktop app: drop this zip on the window.\nWebsite: unzip into the project folder, merge folders, commit and push.\n\nPages:\n${done.map(d => `  pages/${d.source}/${d.slug}/  (${d.title})`).join('\n')}\n`;
    const name = done.length === 1 ? `viewscape-${done[0].source}-${done[0].slug}.zip` : `viewscape-${label}-${H.today()}.zip`;
    return { out, done, unsaved, dangling, missing, errors, name };
  };
  async function indexWith(src, slugs) {
    let j; try { j = await VS.fetchJSON(`${VS.pagesRoot}${src}/index.json`, { cache: false }); } catch { j = { pages: [] }; }
    const have = new Set(j.pages.map(p => typeof p === 'string' ? p : p.slug));
    slugs.forEach(s => { if (!have.has(s)) j.pages.push(s); });
    return JSON.stringify(j, null, 2) + '\n';
  }

  /* ---------- a live page → zip: its folder, found by following what it references ---------- */
  H.packPage = async pg => {
    const folder = new URL(VS.pagesRoot + pg.ref + '/', location.href).href, root = `pages/${pg.ref}/`, out = {}, missing = [], seen = new Set(), queue = [];
    const rel = (u, from = '') => { u = String(u || '').trim(); if (!u || /^(data|blob|mailto|tel|javascript|https?):|^\/\/|^#|^\{/i.test(u)) return null; try { const a = new URL(u, folder + from).href.split(/[?#]/)[0]; return a.startsWith(folder) && a.length > folder.length ? decodeURIComponent(a.slice(folder.length)) : null; } catch { return null; } };
    const want = (r, soft) => { if (r && !seen.has(r)) { seen.add(r); queue.push([r, soft]); } };
    const TEXT = /\.(html?|css|m?js|json|txt|md|svg|csv|xml)$/i, FILE = /^[^\s"'<>]+\.[a-z0-9]{2,5}$/i;
    want('page.json', pg.meta.type === 'custom'); want(pg.entry || 'index.html');
    while (queue.length) {
      const [r, soft] = queue.shift(), dir = r.includes('/') ? r.slice(0, r.lastIndexOf('/') + 1) : '';
      let body;
      try { const res = await fetch(folder + r.split('/').map(encodeURIComponent).join('/'), { cache: 'no-cache' }); if (!res.ok) throw 0; body = TEXT.test(r) ? await res.text() : new Uint8Array(await res.arrayBuffer()); }
      catch { if (!soft) missing.push(r); continue; }
      out[root + r] = body;
      if (typeof body !== 'string') continue;
      if (/\.json$/i.test(r)) {
        const walk = v => { if (typeof v === 'string') { if (FILE.test(v)) want(rel(v, dir), true); (v.match(/\]\(([^)\s]+)\)/g) || []).forEach(m => want(rel(m.slice(2, -1), dir), true)); } else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
        try { walk(JSON.parse(body)); } catch { }
      } else if (/\.html?$/i.test(r)) body.replace(/<!--[\s\S]*?-->/g, '').replace(/\b(?:src|href|poster|data-vs-json)\s*=\s*["']([^"']+)["']/gi, (_, u) => want(rel(u, dir)));
      else if (/\.css$/i.test(r)) body.replace(/url\(\s*["']?([^"')]+)["']?\s*\)/gi, (_, u) => want(rel(u, dir), true));
      else if (/\.m?js$/i.test(r)) body.replace(/["'`]((?:\.\/)?[\w\-./]+\.(?:json|csv|png|jpe?g|webp|gif|svg|mp4|webm|mp3|css|m?js|txt|md))["'`]/gi, (_, u) => want(rel(u, dir), true));
    }
    out[`pages/${pg.source}/index.json`] = await indexWith(pg.source, [pg.slug]);
    out['_INSTALL.txt'] = `Viewscape One — page\n\nDesktop app: drop this zip on the window.\nWebsite: unzip into the project folder, merge folders, commit and push.\n\nPage: ${root}  (${pg.meta.title || pg.slug})\n`;
    return { out, missing, name: `viewscape-${pg.source}-${pg.slug}.zip` };
  };
  /** the wheel's Export zip, for any page or draft */
  H.exportZip = async (ref, { reg } = {}) => {
    reg = reg || await VS.registry();
    const pg = reg.pages.find(p => p.ref === ref); if (!pg) return VS.fx.toast('Nothing to export here', 'zap');
    try {
      if (pg.draft) {
        const d = VS.drafts.get(pg.draftId), r = await H.packDrafts(H.closure(d, reg), reg, 'linked');
        if (!r.done.length) return VS.fx.toast(r.errors[0] || 'Could not export', 'zap');
        H.download(r.name, H.zip(r.out));
        VS.fx.toast(`Zip with ${r.done.length} page${r.done.length > 1 ? 's' : ''} downloaded${r.missing.length ? ' — ' + r.missing.length + ' attached file missing' : ''}`, 'download');
        return r;
      }
      if (VS.desktop && VS.desktop.exportPage) { const r = await VS.desktop.exportPage(pg.source, pg.slug); if (r && r.path) VS.fx.toast('Saved ' + r.path, 'download'); return r; }
      const r = await H.packPage(pg);
      H.download(r.name, H.zip(r.out));
      VS.fx.toast(r.missing.length ? `Zip downloaded — could not include: ${r.missing.slice(0, 3).join(', ')}` : 'Zip downloaded', 'download');
      return r;
    } catch (e) { VS.fx.toast('Could not export: ' + e.message, 'zap'); }
  };
  /** copy a draft (blocks and attached files) — drafts work as templates */
  H.copyDraft = async (d, { title, source, slug } = {}) => {
    const id = H.uid(), map = new Map();
    const blocks = JSON.parse(JSON.stringify(d.blocks || [])).map(b => ({ ...b, id: H.uid('b') }));
    for (const b of blocks) if (b.kind === 'media' && b.fileId) {
      const f = await H.files.get(d.id, b.fileId).catch(() => null), nf = map.get(b.fileId) || H.uid('f');
      if (f) await H.files.put(id, nf, new File([f.blob], f.name || b.fileName || 'file', { type: f.type || f.blob.type })).catch(() => { });
      map.set(b.fileId, nf); b.fileId = nf;
    }
    const copy = { ...JSON.parse(JSON.stringify(d)), id, title: title || d.title, source: source || d.source, slug: slug || d.slug, blocks, created: H.today(), updated: H.today(), copiedFrom: d.id };
    delete copy.exportedAt; delete copy.slugLocked;
    VS.drafts.save(copy);
    return copy;
  };

  /* ---------- minimal ZIP writer (store) ---------- */
  const enc = new TextEncoder();
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  H.zip = files => {
    const parts = [], cd = []; let off = 0; const d = new Date();
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    for (const [name, content] of Object.entries(files)) {
      const nb = enc.encode(name), data = typeof content === 'string' ? enc.encode(content) : content, crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30)); lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(10, time, true); lh.setUint16(12, date, true); lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, nb.length, true);
      parts.push(lh.buffer, nb, data);
      const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(12, time, true); ch.setUint16(14, date, true); ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, nb.length, true); ch.setUint32(42, off, true);
      cd.push(ch.buffer, nb); off += 30 + nb.length + data.length;
    }
    const size = cd.reduce((a, b) => a + (b.byteLength ?? b.length), 0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, Object.keys(files).length, true); end.setUint16(10, Object.keys(files).length, true); end.setUint32(12, size, true); end.setUint32(16, off, true);
    return new Blob([...parts, ...cd, end.buffer], { type: 'application/zip' });
  };
  H.download = (name, blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800); };
})();
