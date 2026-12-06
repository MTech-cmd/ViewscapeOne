/* Viewscape One — Holo Map: the whole field as a living, browsable graph.
 * Nodes: core · tabs · pages (live + drafts) · tags · card labels (◇, kind 'tag' + lab) · external links & media.   Edges: membership · [[links]] / card / wheel links · tags · media.
 * Views: Reactor · Neural · Globe · Radar (holographic) and Lite (flat 2D).    Colour has a meaning you pick: tab · type · freshness · connections.
 * Hover a node → hover-to-view preview. Click → details + connections. Double-click / Open → go there.
 * Hash: #view=globe&color=fresh&focus=fatiha/welcome   (focus also takes core · tab:<id> · tag:<name> · label:<card label>)
 * Print: any orb → Holo Print (a page, a tab, a tag; the core prints everything), carrying a snapshot of the map as it looks now.
 */
(function () {
  'use strict';
  const VS = window.VS, { $, el, esc, icon } = VS, html = document.documentElement;
  const TAU = Math.PI * 2;
  const ACC = { magenta: '#ff2bd6', red: '#ff2a55', violet: '#9b6bff', turquoise: '#2ef2e0', sky: '#9fd8ff', mint: '#a8ffd0' };
  const C = { gold: '#ffd37a', white: '#f1ecff', dim: '#6d6584', red: '#ff2a55', mint: '#a8ffd0', tur: '#2ef2e0', sky: '#9fd8ff', vio: '#9b6bff', mag: '#ff2bd6', nodate: '#4a435c' };
  const hexA = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
  const lerp = (a, b, k) => a + (b - a) * k, ease = k => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3);
  const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };

  VS.status && VS.status.mount({ title: 'Holo Map', state: 'MAPPING' });
  if (VS.nav.embedded) html.classList.add('vs-embedded');
  VS.accent.set('violet');

  const st = { view: 'reactor', color: 'tab', show: { tags: true, clabels: true, ext: true, drafts: true, system: true, labels: true }, focus: false, sel: null, hov: null };
  const isLite = () => html.classList.contains('vs-lite') || html.classList.contains('vs-reduce');
  let G = null, reg = null, nb = new Set(), hl = new Set();

  /* ======================= DATA ======================= */
  const REF = /^[a-z0-9-]+\/[a-z0-9-]+$/, WIKI = /\[\[([a-z0-9-]+\/[a-z0-9-]+)(?:\|[^\]]*)?\]\]/g, MDURL = /\]\((https?:\/\/[^)\s]+)\)/g;
  function scan(o, out, type) {
    if (o == null) return;
    if (typeof o === 'string') { o = o.replace(/`[^`]*`/g, ''); let m; WIKI.lastIndex = 0; while ((m = WIKI.exec(o))) out.refs.add(m[1]); MDURL.lastIndex = 0; while ((m = MDURL.exec(o))) out.urls.set(m[1], 'link'); return; }
    if (Array.isArray(o)) { o.forEach(x => scan(x, out, type)); return; }
    if (typeof o !== 'object') return;
    const t = o.type || type;
    if (typeof o.page === 'string' && REF.test(o.page)) out.refs.add(o.page);
    if (typeof o.ref === 'string' && REF.test(o.ref)) out.refs.add(o.ref);
    for (const k of ['href', 'url', 'src', 'image', 'cover', 'poster']) if (typeof o[k] === 'string' && /^https?:\/\//i.test(o[k])) out.urls.set(o[k], k === 'image' || k === 'poster' ? 'image' : t);
    for (const [k, v] of Object.entries(o)) if ((v && typeof v === 'object') || (typeof v === 'string' && /^(text|subtitle|description|caption|title|paragraphs)$/.test(k))) scan(v, out, t);
  }
  const MEDIA = { video: [C.red, 'Video'], image: [C.mint, 'Image'], file: [C.gold, 'Document'], audio: [C.vio, 'Audio'], web: [C.sky, 'Web link'] };
  function urlKind(u, type) {
    const s = u.toLowerCase().split(/[?#]/)[0];
    if (type === 'video' || /youtu\.be\/|youtube\.com\/|vimeo\.com\//.test(u) || /\.(mp4|webm|mov|m4v)$/.test(s)) return 'video';
    if (type === 'image' || type === 'gallery' || /\.(jpe?g|png|gif|webp|svg|avif)$/.test(s)) return 'image';
    if (type === 'audio' || /\.(mp3|wav|ogg|m4a)$/.test(s)) return 'audio';
    if (type === 'file' || /\.(pdf|zip|docx?|xlsx?|pptx?|csv)$/.test(s)) return 'file';
    return 'web';
  }
  const shortUrl = u => { try { const x = new URL(u); return x.hostname.replace(/^www\./, '') + (x.pathname.length > 1 ? x.pathname.replace(/\/$/, '').slice(0, 22) + (x.pathname.length > 23 ? '…' : '') : ''); } catch { return u.slice(0, 30); } };

  async function build(progress) {
    VS.registry.reset && VS.registry.reset(); reg = await VS.registry();
    const cfg = reg.config, nodes = [], links = [], byId = new Map(), seen = new Set();
    const add = n => { const ex = byId.get(n.id); if (ex) return ex; Object.assign(n, { deg: 0, ls: [], seed: hash(n.id) }); nodes.push(n); byId.set(n.id, n); return n; };
    const link = (a, b, kind) => {
      if (!a || !b || a === b) return;
      if (kind === 'ref') { const back = links.find(l => l.kind === 'ref' && l.a === b && l.b === a); if (back) { back.both = true; return; } }
      const k = kind + ':' + (kind === 'ref' ? a.id + '>' + b.id : [a.id, b.id].sort().join('|')); if (seen.has(k)) return; seen.add(k);
      const l = { a, b, kind, seed: hash(k) }; links.push(l); a.ls.push(l); b.ls.push(l); if (kind !== 'core') { a.deg++; b.deg++; }
    };
    const core = add({ id: 'core', kind: 'core', label: cfg.name || 'Viewscape One' });
    cfg.sources.forEach((s, i) => link(core, add({ id: 'tab:' + s.id, kind: 'tab', label: s.label || s.id, source: s.id, accent: s.accent, icon: s.icon, i }), 'core'));
    const pages = reg.pages.filter(p => !p.hidden);
    pages.forEach(p => {
      const m = p.meta;
      link(byId.get('tab:' + p.source), add({ id: 'page:' + p.ref, kind: 'page', ref: p.ref, label: m.title || p.slug, sub: m.subtitle || m.description || '', source: p.source, accent: m.accent, icon: m.icon, draft: !!p.draft, draftId: p.draftId, app: m.type === 'custom', updated: m.updated, tags: m.tags || [] }), 'member');
    });
    let done = 0;
    for (const p of pages) {
      const n = byId.get('page:' + p.ref), out = { refs: new Set(), urls: new Map() };
      let json = p.meta;
      if (p.draft && VS.holo) { const d = VS.drafts.get(p.draftId); if (d) json = VS.holo.toPage(d, { index: VS.holo.linkIndex(reg), mode: 'view', src: b => b.fileId ? '' : b.url }); }
      scan(json, out);
      out.refs.forEach(r => { const t = byId.get('page:' + r); if (t) link(n, t, 'ref'); else n.broken = (n.broken || 0) + 1; });
      (p.meta.tags || []).forEach(tg => link(n, add({ id: 'tag:' + String(tg).toLowerCase(), kind: 'tag', label: '#' + String(tg).toLowerCase() }), 'tag'));
      // card labels: one orb per label, linked to every page with a card that carries it
      VS.labels.inPage(json).forEach(l => { const ln = add({ id: 'label:' + l.key, kind: 'tag', lab: true, key: l.key, label: '◇ ' + l.label, cards: 0, per: {}, forms: [] }); ln.cards += l.cards; ln.forms.push(l.label); ln.label = '◇ ' + VS.labels.display(ln.forms); ln.per[p.ref] = l.cards; link(n, ln, 'tag'); });
      let k = 0; out.urls.forEach((type, u) => { if (k++ < 24) { const kind = urlKind(u, type); link(n, add({ id: 'ext:' + u, kind: 'ext', url: u, label: shortUrl(u), media: kind }), 'ext'); } });
      progress && progress(++done / pages.length, p.meta.title || p.slug);
    }
    return { nodes, links, byId, core };
  }

  /* ======================= COLOUR = MEANING ======================= */
  const DAY = 864e5, ageDays = n => n.updated && !isNaN(Date.parse(n.updated)) ? Math.max(0, (Date.now() - Date.parse(n.updated)) / DAY) : null;
  const tabCol = id => { const s = reg && reg.config.sources.find(x => x.id === id); return ACC[s && s.accent] || C.vio; };
  const FRESH = [[7, C.mint, 'This week'], [31, C.tur, 'This month'], [92, C.sky, 'Last 3 months'], [366, C.vio, 'This year'], [Infinity, C.mag, 'Older']];
  const HEAT = [[1, '#5b4a99', '0–1 connections'], [3, C.vio, '2–3'], [6, C.mag, '4–6'], [Infinity, C.gold, '7+ · hub']];
  const COLOR = {
    tab: { label: 'Tab', hint: 'which tab a page lives in',
      of: n => n.kind === 'core' ? '#ffffff' : (n.kind === 'tab' || n.kind === 'page') ? tabCol(n.source) : n.kind === 'tag' ? (n.lab ? C.mint : C.white) : C.dim,
      name: n => n.kind === 'page' || n.kind === 'tab' ? (reg.config.sources.find(s => s.id === n.source) || {}).label : n.kind === 'tag' ? (n.lab ? 'Card label' : 'Tag') : n.kind === 'ext' ? 'Link / media' : 'Core',
      legend: () => [...reg.config.sources.map(s => [ACC[s.accent] || C.vio, s.label || s.id]), [C.white, 'Tag'], [C.dim, 'Link / media']] },
    type: { label: 'Type', hint: 'what kind of thing each node is',
      of: n => n.kind === 'core' ? '#ffffff' : n.kind === 'tab' ? C.mag : n.kind === 'tag' ? (n.lab ? C.mint : C.white) : n.kind === 'ext' ? MEDIA[n.media][0] : n.draft ? C.gold : n.source === 'system' ? C.sky : n.app ? C.vio : C.tur,
      name: n => n.kind === 'core' ? 'Core' : n.kind === 'tab' ? 'Tab' : n.kind === 'tag' ? (n.lab ? 'Card label' : 'Tag') : n.kind === 'ext' ? MEDIA[n.media][1] : n.draft ? 'Draft' : n.source === 'system' ? 'System' : n.app ? 'App' : 'Data page',
      legend: () => [[C.tur, 'Data page'], [C.vio, 'App'], [C.gold, 'Draft'], [C.sky, 'System'], [C.mag, 'Tab'], [C.white, 'Tag'], [C.red, 'Video'], [C.mint, 'Image'], ['#ffd37a', 'Document']] },
    fresh: { label: 'Freshness', hint: 'when a page was last updated',
      of: n => { if (n.kind !== 'page') return n.kind === 'core' ? '#ffffff' : C.dim; const a = ageDays(n); return a == null ? C.nodate : FRESH.find(f => a <= f[0])[1]; },
      name: n => { if (n.kind !== 'page') return '—'; const a = ageDays(n); return a == null ? 'No date' : FRESH.find(f => a <= f[0])[2]; },
      legend: () => [...FRESH.map(f => [f[1], f[2]]), [C.nodate, 'No date']] },
    links: { label: 'Connections', hint: 'how connected a node is',
      of: n => n.kind === 'core' ? '#ffffff' : HEAT.find(h => n.deg <= h[0])[1],
      name: n => n.deg + ' connection' + (n.deg === 1 ? '' : 's'),
      legend: () => HEAT.map(h => [h[1], h[2]]) }
  };
  const colorOf = n => COLOR[st.color].of(n);
  const baseR = n => n.kind === 'core' ? 20 : n.kind === 'tab' ? 13 : n.kind === 'page' ? 6.5 + Math.min(7, Math.sqrt(n.deg) * 2.1) : n.kind === 'tag' ? 3.8 : 3.4;

  /* ======================= VISIBILITY / NEIGHBOURS ======================= */
  function computeVis() {
    const s = st.show;
    G.nodes.forEach(n => {
      n.vis = !(n.kind === 'tag' && !(n.lab ? s.clabels : s.tags)) && !(n.kind === 'ext' && !s.ext) && !(n.draft && !s.drafts) && !(!s.system && n.source === 'system')
        && !(st.view === 'radar' && (n.kind === 'tag' || n.kind === 'ext'));
    });
    G.nodes.forEach(n => { if (n.vis && (n.kind === 'tag' || n.kind === 'ext')) n.vis = n.ls.some(l => (l.a === n ? l.b : l.a).vis && (l.a === n ? l.b : l.a).kind === 'page'); });
    if (st.focus && st.sel) { const keep = new Set([st.sel, ...neighbours(st.sel), G.core]); G.nodes.forEach(n => { n.vis = n.vis && keep.has(n); }); }
    G.vis = G.nodes.filter(n => n.vis); G.vlinks = G.links.filter(l => l.a.vis && l.b.vis);
  }
  const other = (l, n) => l.a === n ? l.b : l.a;
  const neighbours = n => n ? n.ls.map(l => other(l, n)) : [];
  function refreshHL() { const f = st.hov || st.sel; hl = new Set(f ? [f, ...neighbours(f)] : []); }

  /* ======================= CANVAS ======================= */
  const cv = $('#gm-canvas'), ctx = cv.getContext('2d');
  let W = 0, Hh = 0, S = 600, dpr = 1, cam = { x: 0, y: 0, k: 1 }, morph = 1, dirty = true, userCam = false;
  function fitTo(xs, ys) {   // camera that shows every visible node, leaving room for the HUD
    if (!xs.length) return { x: 0, y: 0, k: 1 };
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), side = W > 980 ? 330 : 30;
    const ct = cv.getBoundingClientRect().top, top = Math.max(60, ($('.gm-top') ? $('.gm-top').getBoundingClientRect().bottom - ct : 120) + 10);
    const sideEl = $('.gm-side'), bottom = W <= 980 && sideEl && sideEl.offsetParent ? sideEl.getBoundingClientRect().top - ct - 10 : Hh - 50;
    const availH = Math.max(120, bottom - top), k = Math.max(.1, Math.min(1.5, Math.min((W - side * 2) / (x1 - x0 + 90), availH / (y1 - y0 + 90))));
    return { x: -(x0 + x1) / 2 * k, y: -(y0 + y1) / 2 * k + ((top + bottom) / 2 - Hh / 2), k };
  }
  function follow(target, s = .06) { if (userCam || camAnim || st.hov) return; cam.x = lerp(cam.x, target.x, s); cam.y = lerp(cam.y, target.y, s); cam.k = lerp(cam.k, target.k, s); }
  function resize() {
    const r = cv.getBoundingClientRect(); W = r.width; Hh = r.height; S = Math.min(W, Hh * 1.15);
    dpr = Math.min(devicePixelRatio || 1, st.view === 'lite' ? 1.5 : 2); cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); dirty = true;
    if (G && VIEWS[st.view].layout) VIEWS[st.view].layout();
  }
  addEventListener('resize', resize);
  const cx = () => W / 2 + cam.x, cy = () => Hh / 2 + cam.y;
  const glowCache = new Map();
  function glow(col) {
    let c = glowCache.get(col); if (c) return c;
    c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, hexA(col, .85)); gr.addColorStop(.22, hexA(col, .38)); gr.addColorStop(.55, hexA(col, .1)); gr.addColorStop(1, hexA(col, 0));
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); glowCache.set(col, c); return c;
  }
  const FONT = (w, s) => `${w} ${s}px Rajdhani, "Segoe UI", system-ui, sans-serif`, MONO = s => `${s}px "Share Tech Mono", ui-monospace, monospace`;
  function label(txt, x, y, col, size = 12, align = 'center', weight = 600, alpha = 1) {
    ctx.globalAlpha = alpha; ctx.font = FONT(weight, size); ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(5,3,10,.85)'; ctx.strokeText(txt, x, y); ctx.fillStyle = col; ctx.fillText(txt, x, y); ctx.globalAlpha = 1;
  }

  /* ---- node + link drawing (holographic) ---- */
  let T = 0;
  function drawNode(n, x, y, r, a, flat) {
    const col = colorOf(n), on = hl.has(n), sel = st.sel === n;
    n.sx = x; n.sy = y; n.sr = r;
    ctx.globalAlpha = a;
    if (!flat) { ctx.globalCompositeOperation = 'lighter'; const g = glow(col), s = r * (on ? 6.5 : 4.6); ctx.drawImage(g, x - s, y - s, s * 2, s * 2); ctx.globalCompositeOperation = 'source-over'; }
    if (n.kind === 'core' && !flat) { drawCore(x, y, r, a); ctx.globalAlpha = 1; return; }
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
    if (flat) { ctx.fillStyle = col; ctx.fill(); if (n.draft) { ctx.setLineDash([3, 2]); ctx.lineWidth = 2; ctx.strokeStyle = '#05030a'; ctx.stroke(); ctx.setLineDash([]); } }
    else {
      ctx.fillStyle = n.kind === 'page' ? 'rgba(10,5,20,.92)' : hexA(col, .3); ctx.fill();
      ctx.lineWidth = n.kind === 'tab' ? 2.2 : 1.6; ctx.strokeStyle = col; if (n.draft) ctx.setLineDash([3, 3]); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(x, y, r * (n.kind === 'page' ? .42 : .5), 0, TAU); ctx.fillStyle = col; ctx.fill();
      if (n.kind === 'tab') { ctx.lineWidth = 1.2; ctx.strokeStyle = hexA(col, .75); ctx.beginPath(); ctx.arc(x, y, r + 6, T * 1.1 + n.seed * 6, T * 1.1 + n.seed * 6 + 4.2); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, r + 10, -T * .7, -T * .7 + 1.3); ctx.stroke(); }
    }
    if (on || sel) {
      ctx.globalAlpha = Math.min(1, a + .3); ctx.lineWidth = 1.3; ctx.strokeStyle = sel ? '#ffffff' : hexA(col, .9);
      ctx.setLineDash([4, 4]); ctx.lineDashOffset = -T * 22; ctx.beginPath(); ctx.arc(x, y, r + (sel ? 9 : 6), 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      if (sel && !flat) { for (let i = 0; i < 4; i++) { const an = T * 1.6 + i * TAU / 4; ctx.beginPath(); ctx.moveTo(x + Math.cos(an) * (r + 13), y + Math.sin(an) * (r + 13)); ctx.lineTo(x + Math.cos(an) * (r + 19), y + Math.sin(an) * (r + 19)); ctx.stroke(); } }
    }
    ctx.globalAlpha = 1;
  }
  function drawCore(x, y, r, a) {
    ctx.save(); ctx.translate(x, y); ctx.globalAlpha = a;
    const c1 = '#ffffff', c2 = ACC.turquoise;
    ctx.beginPath(); ctx.arc(0, 0, r * .55, 0, TAU); ctx.fillStyle = c1; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = hexA(c2, .95); ctx.beginPath(); ctx.arc(0, 0, r * .85, 0, TAU); ctx.stroke();
    for (let i = 0; i < 10; i++) { const a0 = T * .9 + i * TAU / 10; ctx.lineWidth = 3; ctx.strokeStyle = hexA(c2, .8); ctx.beginPath(); ctx.arc(0, 0, r * 1.25, a0, a0 + .38); ctx.stroke(); }
    ctx.lineWidth = 1; ctx.strokeStyle = hexA('#ffffff', .5); ctx.setLineDash([2, 5]); ctx.lineDashOffset = T * 12; ctx.beginPath(); ctx.arc(0, 0, r * 1.65, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    ctx.restore(); ctx.globalAlpha = 1;
  }
  function linkAlpha(l) { const f = st.hov || st.sel; if (!f) return 1; return (l.a === f || l.b === f) ? 1.6 : .18; }
  function drawLink(l, ax, ay, bx, by, alpha, curve, flat) {
    const k = l.kind, ca = colorOf(l.a), cb = colorOf(l.b), m = linkAlpha(l);
    let base = k === 'core' ? .5 : k === 'member' ? .16 : k === 'ref' ? .55 : .22; base = Math.min(1, base * m) * alpha;
    if (base < .01) return;
    ctx.globalAlpha = base; ctx.lineWidth = k === 'ref' ? 1.5 : k === 'core' ? 1.4 : 1;
    if (flat) ctx.strokeStyle = k === 'ref' ? '#b9b2d6' : '#4a4360';
    else { const g = ctx.createLinearGradient(ax, ay, bx, by); g.addColorStop(0, ca); g.addColorStop(1, cb); ctx.strokeStyle = g; }
    if (k === 'tag' || k === 'ext') ctx.setLineDash([2, 4]);
    ctx.beginPath(); ctx.moveTo(ax, ay);
    let qx = null, qy = null;
    if (curve) { const mx = (ax + bx) / 2, my = (ay + by) / 2; qx = lerp(mx, curve[0], curve[2]); qy = lerp(my, curve[1], curve[2]); ctx.quadraticCurveTo(qx, qy, bx, by); } else ctx.lineTo(bx, by);
    ctx.stroke(); ctx.setLineDash([]);
    if (!flat && (k === 'ref' || k === 'core') && base > .05) {   // data pulse travelling along the link
      const p = (T * (k === 'ref' ? .32 : .22) + l.seed) % 1, u = 1 - p;
      const px = qx == null ? lerp(ax, bx, p) : u * u * ax + 2 * u * p * qx + p * p * bx, py = qx == null ? lerp(ay, by, p) : u * u * ay + 2 * u * p * qy + p * p * by;
      ctx.globalAlpha = Math.min(1, base * 1.8); ctx.globalCompositeOperation = 'lighter'; const g = glow(cb); ctx.drawImage(g, px - 7, py - 7, 14, 14); ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
  }
  function nodeAlpha(n) { const f = st.hov || st.sel; return !f || hl.has(n) ? 1 : .22; }
  function showLabel(n, zoomOK) {
    if (!st.show.labels) return hl.has(n) && n.kind !== 'ext';
    if (n.kind === 'core' || n.kind === 'tab') return true;
    if (hl.has(n)) return true;
    if (n.kind === 'page') return zoomOK;
    return false;
  }
  function drawLabels(list, zoomOK, flat) {
    list.forEach(n => {
      if (!showLabel(n, zoomOK)) return;
      const a = nodeAlpha(n), big = n.kind === 'tab' || n.kind === 'core';
      label(n.kind === 'tab' ? n.label.toUpperCase() : n.label, n.sx, n.sy + n.sr + (big ? 16 : 11), big ? colorOf(n) : (flat ? '#e9e4ff' : '#f4f0ff'), big ? 12.5 : 11.5, 'center', big ? 700 : 600, a);
    });
  }

  /* ---- HUD scenery helpers ---- */
  function ring(r, col, alpha, dash, speed, width = 1) {
    ctx.globalAlpha = alpha; ctx.strokeStyle = col; ctx.lineWidth = width; if (dash) { ctx.setLineDash(dash); ctx.lineDashOffset = T * speed; }
    ctx.beginPath(); ctx.arc(cx(), cy(), r, 0, TAU); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
  }
  function ticks(r, n, len, col, alpha, rot = 0) {
    ctx.globalAlpha = alpha; ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.beginPath();
    for (let i = 0; i < n; i++) { const a = rot + i * TAU / n, L = i % 10 === 0 ? len * 2.2 : i % 5 === 0 ? len * 1.5 : len; ctx.moveTo(cx() + Math.cos(a) * r, cy() + Math.sin(a) * r); ctx.lineTo(cx() + Math.cos(a) * (r + L), cy() + Math.sin(a) * (r + L)); }
    ctx.stroke(); ctx.globalAlpha = 1;
  }
  function sweep(r, ang, col, width = .55, alpha = .22) {
    if (ctx.createConicGradient) {
      const g = ctx.createConicGradient(ang - width, cx(), cy()); g.addColorStop(0, hexA(col, 0)); g.addColorStop(width / TAU, hexA(col, alpha)); g.addColorStop(width / TAU + .001, hexA(col, 0)); g.addColorStop(1, hexA(col, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx(), cy()); ctx.arc(cx(), cy(), r, ang - width, ang + .002); ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = alpha * 2.2; ctx.strokeStyle = col; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(cx(), cy()); ctx.lineTo(cx() + Math.cos(ang) * r, cy() + Math.sin(ang) * r); ctx.stroke(); ctx.globalAlpha = 1;
  }
  function backdrop(flat) {
    ctx.clearRect(0, 0, W, Hh);
    if (flat) return;
    const g = ctx.createRadialGradient(cx(), cy(), 0, cx(), cy(), S * .75); g.addColorStop(0, 'rgba(155,107,255,.10)'); g.addColorStop(.5, 'rgba(46,242,224,.035)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, Hh);
  }
  function hexGrid(alpha, scale = 1) {
    const s = 34 * scale * cam.k, h = s * Math.sqrt(3) / 2; if (s < 10) return;
    ctx.globalAlpha = alpha; ctx.strokeStyle = '#9b6bff'; ctx.lineWidth = .6; ctx.beginPath();
    const ox = (cx() % (s * 3)) - s * 3, oy = (cy() % (h * 2)) - h * 2;
    for (let y = oy, row = 0; y < Hh + h; y += h, row++) for (let x = ox + (row % 2 ? s * 1.5 : 0); x < W + s * 3; x += s * 3) {
      for (let i = 0; i < 6; i++) { const a = i * TAU / 6, b = (i + 1) * TAU / 6; ctx.moveTo(x + Math.cos(a) * s * .5, y + Math.sin(a) * s * .5); ctx.lineTo(x + Math.cos(b) * s * .5, y + Math.sin(b) * s * .5); }
    }
    ctx.stroke(); ctx.globalAlpha = 1;
  }

  /* ---- shared placement helpers ---- */
  const tabsVis = () => G.vis.filter(n => n.kind === 'tab');
  const members = tab => tab.ls.filter(l => l.kind === 'member').map(l => other(l, tab)).filter(n => n.vis);
  const owners = n => n.ls.map(l => other(l, n)).filter(m => m.kind === 'page' && m.vis);
  function circMean(angles) { if (!angles.length) return 0; let x = 0, y = 0; angles.forEach(a => { x += Math.cos(a); y += Math.sin(a); }); return Math.atan2(y, x); }
  function spreadAngles(list, gap) {   // keep nodes on the same ring from piling up
    list.sort((a, b) => a.ang - b.ang);
    for (let pass = 0; pass < 3; pass++) for (let i = 1; i < list.length; i++) if (list[i].ang - list[i - 1].ang < gap) list[i].ang = list[i - 1].ang + gap;
  }
  function sectorLayout() {   // angles: tabs evenly; pages within their tab's sector; tags/ext near their pages
    const tabs = tabsVis(), Tn = Math.max(1, tabs.length);
    tabs.forEach((t, i) => { t.ang = -Math.PI / 2 + i * TAU / Tn; const ps = members(t), span = TAU / Tn * .74; ps.forEach((p, j) => { p.ang = t.ang + (ps.length === 1 ? 0 : -span / 2 + span * j / (ps.length - 1)); p.j = j; p.cnt = ps.length; }); });
    const outer = G.vis.filter(n => n.kind === 'tag' || n.kind === 'ext');
    outer.forEach(n => { n.ang = circMean(owners(n).map(p => p.ang)) + (n.seed - .5) * .25; });
    spreadAngles(outer.filter(n => n.kind === 'tag'), .07); spreadAngles(outer.filter(n => n.kind === 'ext'), .06);
  }
  function morphPos(n, x, y) { if (morph < 1 && n.px != null) { const k = ease(morph); return [lerp(n.px, x, k), lerp(n.py, y, k)]; } return [x, y]; }

  /* ======================= VIEWS ======================= */
  let rot = 0;
  const VIEWS = {
    /* ---------- REACTOR: arc-reactor HUD, orbits per tab ---------- */
    reactor: {
      label: 'Reactor', key: '1', desc: 'tabs orbit the core, pages orbit their tab',
      layout() { sectorLayout(); },
      frame(dt) {
        if (!st.hov && !st.sel && !drag) rot += dt * .025;
        const R1 = S * .16, R2 = S * .32, R3 = S * .43, R4 = S * .48, k = cam.k;
        backdrop(); hexGrid(.05, .9);
        ctx.save(); ctx.translate(cx(), cy()); ctx.scale(k, k); ctx.translate(-cx(), -cy());
        ring(R1, C.tur, .25, [2, 6], 8); ring(R2, C.vio, .22, [10, 6, 2, 6], -10); ring(R3, C.mag, .16, [1, 3], 5); ring(R4 + S * .045, C.sky, .2, null, 0, .7);
        ticks(R4 + S * .045, 120, 4, C.sky, .35, -rot * .5); ticks(R1 * .62, 60, 3, C.tur, .4, T * .4);
        sweep(R4 + S * .04, T * .55, C.tur, .7, .1);
        tabsVis().forEach(t => {   // tab sector arcs + names
          const Tn = tabsVis().length, half = TAU / Tn / 2 - .05, a = t.ang + rot;
          ctx.globalAlpha = nodeAlpha(t) * .85; ctx.strokeStyle = colorOf(t); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx(), cy(), R2 + S * .055, a - half, a + half); ctx.stroke();
          ctx.globalAlpha = .25; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(cx(), cy(), R2 + S * .055, a - half, a - half + .04); ctx.stroke(); ctx.globalAlpha = 1;
        });
        ctx.restore();
        const P = (r, a) => [cx() + Math.cos(a + rot) * r * k, cy() + Math.sin(a + rot) * r * k];
        const pos = n => n.kind === 'core' ? [cx(), cy()] : n.kind === 'tab' ? P(R1, n.ang) : n.kind === 'page' ? P(R2 + (n.cnt > 8 ? (n.j % 2 ? 1 : -1) * S * .03 : 0), n.ang) : n.kind === 'tag' ? P(R3, n.ang) : P(R4, n.ang);
        G.vis.forEach(n => { [n.wx, n.wy] = morphPos(n, ...pos(n)); });
        G.vlinks.forEach(l => drawLink(l, l.a.wx, l.a.wy, l.b.wx, l.b.wy, 1, l.kind === 'ref' ? [cx(), cy(), .55] : null));
        G.vis.forEach(n => drawNode(n, n.wx, n.wy, baseR(n) * Math.sqrt(k), nodeAlpha(n)));
        drawLabels(G.vis, G.vis.length < 70 || k > 1.2);
      }
    },

    /* ---------- NEURAL: live physics, Obsidian-style ---------- */
    neural: {
      label: 'Neural', key: '2', desc: 'live physics — drag nodes, scroll to zoom', pan: true, dragNodes: true,
      heat: 1,
      layout() {
        G.nodes.forEach(n => { if (n.nx == null) { const a = (n.ang ?? n.seed * TAU), r = n.kind === 'core' ? 0 : n.kind === 'tab' ? S * .15 : S * (.3 + n.seed * .15); n.nx = Math.cos(a) * r; n.ny = Math.sin(a) * r; n.vx = n.vy = 0; } });
        this.heat = 1;
      },
      step() {
        const vis = G.vis, k = S * .085, heat = this.heat;
        for (let i = 0; i < vis.length; i++) {
          const a = vis[i];
          for (let j = i + 1; j < vis.length; j++) {
            const b = vis[j]; let dx = a.nx - b.nx, dy = a.ny - b.ny; const d2 = dx * dx + dy * dy + 1; if (d2 > k * k * 36) continue;
            const d = Math.sqrt(d2), f = (k * k / d) * .06; dx /= d; dy /= d; a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f;
          }
        }
        G.vlinks.forEach(l => {
          const L = { core: k * 1.9, member: k * 1.05, ref: k * 1.6, tag: k * .7, ext: k * .6 }[l.kind], s = l.kind === 'ref' ? .012 : .035;
          const dx = l.b.nx - l.a.nx, dy = l.b.ny - l.a.ny, d = Math.hypot(dx, dy) || 1, f = (d - L) * s, fx = dx / d * f, fy = dy / d * f;
          l.a.vx += fx; l.a.vy += fy; l.b.vx -= fx; l.b.vy -= fy;
        });
        vis.forEach(n => {
          if (n.kind === 'core') { n.nx = n.ny = 0; n.vx = n.vy = 0; return; }
          n.vx -= n.nx * .002; n.vy -= n.ny * .002;
          if (n === dragN || n === st.hov) { n.vx = n.vy = 0; return; }   // what you hold or hover stays put
          n.vx *= .78; n.vy *= .78; const sp = Math.hypot(n.vx, n.vy); if (sp > 24) { n.vx *= 24 / sp; n.vy *= 24 / sp; }
          n.nx += n.vx * heat; n.ny += n.vy * heat;
          n.nx += Math.sin(T * .7 + n.seed * 40) * .06; n.ny += Math.cos(T * .6 + n.seed * 30) * .06;   // breathing
        });
        this.heat = Math.max(.25, heat * .994);
      },
      frame() {
        this.step();
        follow(fitTo(G.vis.map(n => n.nx), G.vis.map(n => n.ny)));
        backdrop(); hexGrid(.07, 1);
        const k = cam.k, X = n => cx() + n.nx * k, Y = n => cy() + n.ny * k;
        G.vis.forEach(n => { [n.wx, n.wy] = morphPos(n, X(n), Y(n)); });
        G.vlinks.forEach(l => drawLink(l, l.a.wx, l.a.wy, l.b.wx, l.b.wy, 1, null));
        G.vis.forEach(n => drawNode(n, n.wx, n.wy, baseR(n) * Math.max(.6, Math.sqrt(k)), nodeAlpha(n)));
        drawLabels(G.vis, k > .85);
      },
      toWorld(x, y) { return [(x - cx()) / cam.k, (y - cy()) / cam.k]; },
      moveNode(n, x, y) { const [wx, wy] = this.toWorld(x, y); n.nx = wx; n.ny = wy; this.heat = Math.max(this.heat, .6); },
      center(n) { return [-n.nx * cam.k, -n.ny * cam.k]; }
    },

    /* ---------- GLOBE: 3D holographic sphere, a cluster per tab ---------- */
    globe: {
      label: 'Globe', key: '3', desc: '3D constellation — drag to spin', spin: true,
      yaw: .4, pitch: -.25, ty: null, tp: null,
      layout() {
        const tabs = tabsVis(), Tn = Math.max(1, tabs.length), unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
        tabs.forEach((t, i) => {   // fibonacci directions
          const y = Tn === 1 ? 0 : 1 - (i + .5) / Tn * 2, r = Math.sqrt(1 - y * y), th = i * 2.39996 + .6;
          t.d = unit([Math.cos(th) * r, y * .8, Math.sin(th) * r]); t.g = t.d.map(v => v * .58);
          const up = Math.abs(t.d[1]) > .9 ? [1, 0, 0] : [0, 1, 0];
          const u = unit([t.d[1] * up[2] - t.d[2] * up[1], t.d[2] * up[0] - t.d[0] * up[2], t.d[0] * up[1] - t.d[1] * up[0]]);
          const v = [t.d[1] * u[2] - t.d[2] * u[1], t.d[2] * u[0] - t.d[0] * u[2], t.d[0] * u[1] - t.d[1] * u[0]];
          members(t).forEach((p, j, arr) => { const ph = j * 2.39996, rr = .55 * Math.sqrt((j + .5) / arr.length); p.d = unit([t.d[0] + (u[0] * Math.cos(ph) + v[0] * Math.sin(ph)) * rr, t.d[1] + (u[1] * Math.cos(ph) + v[1] * Math.sin(ph)) * rr, t.d[2] + (u[2] * Math.cos(ph) + v[2] * Math.sin(ph)) * rr]); p.g = p.d; });
        });
        G.vis.filter(n => n.kind === 'tag' || n.kind === 'ext').forEach(n => {
          const os = owners(n); let d = [0, 0, 0]; os.forEach(p => { d = d.map((x, i) => x + (p.d ? p.d[i] : 0)); });
          d = unit([d[0] + (n.seed - .5) * .9, d[1] + (hash(n.id + 'y') - .5) * .9, d[2] + (hash(n.id + 'z') - .5) * .9]); n.g = d.map(x => x * (n.kind === 'tag' ? 1.32 : 1.17));
        });
        G.core.g = [0, 0, 0];
      },
      proj(p) {
        const cyw = Math.cos(this.yaw), syw = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
        const x1 = p[0] * cyw + p[2] * syw, z1 = -p[0] * syw + p[2] * cyw, y1 = p[1] * cp - z1 * sp, z2 = p[1] * sp + z1 * cp;
        const f = 3.2, s = f / (f - z2), R = S * .33 * cam.k;
        return [cx() + x1 * R * s, cy() + y1 * R * s, z2, s];
      },
      frame(dt) {
        if (!drag && !st.hov) this.yaw += dt * (st.sel ? .03 : .11);
        if (this.ty != null) { this.yaw = lerp(this.yaw, this.ty, .08); this.pitch = lerp(this.pitch, this.tp, .08); if (Math.abs(this.yaw - this.ty) < .002) this.ty = this.tp = null; }
        backdrop();
        const R = S * .33 * cam.k;
        // atmosphere
        const g = ctx.createRadialGradient(cx(), cy(), R * .85, cx(), cy(), R * 1.25); g.addColorStop(0, 'rgba(46,242,224,0)'); g.addColorStop(.35, 'rgba(46,242,224,.10)'); g.addColorStop(1, 'rgba(155,107,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx(), cy(), R * 1.25, 0, TAU); ctx.fill();
        // wireframe: latitudes + meridians, back faces faint
        const seg = (pts) => { for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; ctx.globalAlpha = .05 + .22 * Math.max(0, (a[2] + b[2]) / 2 + .2); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); } };
        ctx.strokeStyle = C.tur; ctx.lineWidth = .7;
        for (let lat = -60; lat <= 60; lat += 30) { const pts = [], y = Math.sin(lat * Math.PI / 180), r = Math.cos(lat * Math.PI / 180); for (let i = 0; i <= 48; i++) { const a = i / 48 * TAU; pts.push(this.proj([Math.cos(a) * r, y, Math.sin(a) * r])); } seg(pts); }
        for (let lon = 0; lon < 180; lon += 30) { const pts = [], a0 = lon * Math.PI / 180; for (let i = 0; i <= 48; i++) { const a = i / 48 * TAU; pts.push(this.proj([Math.cos(a) * Math.cos(a0), Math.sin(a), Math.cos(a) * Math.sin(a0)])); } seg(pts); }
        // tilted orbit ring with satellites
        ctx.strokeStyle = C.mag; const orb = []; for (let i = 0; i <= 64; i++) { const a = i / 64 * TAU; orb.push(this.proj([Math.cos(a) * 1.5, Math.sin(a) * .42, Math.sin(a) * 1.42])); } seg(orb);
        for (let i = 0; i < 3; i++) { const a = T * .4 + i * TAU / 3, p = this.proj([Math.cos(a) * 1.5, Math.sin(a) * .42, Math.sin(a) * 1.42]); ctx.globalAlpha = .4 + .5 * Math.max(0, p[2]); ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(glow(C.mag), p[0] - 9, p[1] - 9, 18, 18); ctx.globalCompositeOperation = 'source-over'; }
        ctx.globalAlpha = 1;
        // nodes
        G.vis.forEach(n => { const p = this.proj(n.g || [0, 0, 0]); n.z = p[2]; n.ps = p[3]; [n.wx, n.wy] = morphPos(n, p[0], p[1]); });
        const depthA = n => .22 + .78 * Math.min(1, Math.max(0, (n.z + 1.35) / 2.4));
        G.vlinks.forEach(l => {
          const a = Math.min(depthA(l.a), depthA(l.b));
          if (l.kind === 'ref' && l.a.g && l.b.g) { const m = l.a.g.map((v, i) => (v + l.b.g[i]) / 2), ml = Math.hypot(...m) || 1, mp = this.proj(m.map(v => v / ml * 1.28)); drawLink(l, l.a.wx, l.a.wy, l.b.wx, l.b.wy, a, [mp[0], mp[1], 1]); }
          else drawLink(l, l.a.wx, l.a.wy, l.b.wx, l.b.wy, a * .8, null);
        });
        const order = [...G.vis].sort((a, b) => a.z - b.z);
        order.forEach(n => drawNode(n, n.wx, n.wy, baseR(n) * (n.ps || 1) * Math.sqrt(cam.k), nodeAlpha(n) * depthA(n)));
        drawLabels(order.filter(n => n.z > -.15 || hl.has(n)), true);
      },
      face(n) { const d = n.g || [0, 0, 1]; this.ty = Math.atan2(-d[0], d[2]); const k = Math.round((this.yaw - this.ty) / TAU); this.ty += k * TAU; this.tp = Math.max(-1.1, Math.min(1.1, Math.atan2(d[1], Math.hypot(d[0], d[2])))); }
    },

    /* ---------- RADAR: distance = how long ago a page changed ---------- */
    radar: {
      label: 'Radar', key: '4', desc: 'closer to the centre = updated more recently',
      layout() { sectorLayout(); },
      rOf(n) { const a = ageDays(n); return a == null ? 1 : .2 + .74 * Math.min(1, Math.log1p(a) / Math.log1p(730)); },
      frame() {
        const R = S * .44 * cam.k, sw = (T * .9) % TAU;
        backdrop(); hexGrid(.04, .8);
        // range rings with their meaning
        [[0, 'today'], [7, '1 week'], [30, '1 month'], [90, '3 months'], [365, '1 year'], [730, '2 years']].forEach(([d, t], i) => {
          const r = R * (.2 + .74 * Math.min(1, Math.log1p(d) / Math.log1p(730)));
          ring(r, i % 2 ? C.vio : C.tur, i === 0 ? .35 : .18, i === 0 ? null : [3, 5], i % 2 ? 4 : -4);
          ctx.font = MONO(10); ctx.fillStyle = hexA(C.tur, .7); ctx.textAlign = 'left'; ctx.fillText(t.toUpperCase(), cx() + 6, cy() - r - 4);
        });
        ring(R * .98, C.dim, .35, [1, 4], 0); ctx.font = MONO(10); ctx.fillStyle = hexA(C.dim, .9); ctx.fillText('NO DATE', cx() + 6, cy() - R * .98 - 4);
        ticks(R * 1.04, 72, 4, C.sky, .3, 0);
        ctx.globalAlpha = .18; ctx.strokeStyle = C.tur; ctx.lineWidth = .8; ctx.beginPath(); ctx.moveTo(cx() - R * 1.05, cy()); ctx.lineTo(cx() + R * 1.05, cy()); ctx.moveTo(cx(), cy() - R * 1.05); ctx.lineTo(cx(), cy() + R * 1.05); ctx.stroke(); ctx.globalAlpha = 1;
        // sector dividers + tab names on the rim
        const tabs = tabsVis(), Tn = Math.max(1, tabs.length);
        tabs.forEach(t => {
          const a0 = t.ang - TAU / Tn / 2; ctx.globalAlpha = .25; ctx.strokeStyle = colorOf(t); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx(), cy()); ctx.lineTo(cx() + Math.cos(a0) * R * 1.04, cy() + Math.sin(a0) * R * 1.04); ctx.stroke();
          ctx.globalAlpha = .9 * nodeAlpha(t); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx(), cy(), R * 1.04, a0 + .03, a0 + TAU / Tn - .03); ctx.stroke(); ctx.globalAlpha = 1;
        });
        sweep(R * 1.02, sw, C.mint, .9, .16);
        const pos = n => n.kind === 'core' ? [cx(), cy()] : n.kind === 'tab' ? [cx() + Math.cos(n.ang) * R * 1.13, cy() + Math.sin(n.ang) * R * 1.13] : [cx() + Math.cos(n.ang) * R * this.rOf(n), cy() + Math.sin(n.ang) * R * this.rOf(n)];
        G.vis.forEach(n => { [n.wx, n.wy] = morphPos(n, ...pos(n)); });
        G.vlinks.filter(l => l.kind === 'ref').forEach(l => drawLink(l, l.a.wx, l.a.wy, l.b.wx, l.b.wy, .9, [cx(), cy(), .35]));
        G.vis.forEach(n => {
          let a = nodeAlpha(n);
          if (n.kind === 'page') { const d = ((sw - n.ang) % TAU + TAU) % TAU, ping = d < .7 ? 1 - d / .7 : 0; if (ping > 0) { ctx.globalAlpha = ping * .9; ctx.globalCompositeOperation = 'lighter'; const g = glow(colorOf(n)), s = baseR(n) * 9 * ping; ctx.drawImage(g, n.wx - s, n.wy - s, s * 2, s * 2); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; } a = Math.max(a * .55, Math.min(1, a * (.55 + ping))); }
          drawNode(n, n.wx, n.wy, baseR(n) * (n.kind === 'tab' ? .75 : 1), a);
        });
        drawLabels(G.vis, true);
      }
    },

    /* ---------- LITE: flat 2D, no glow, no animation ---------- */
    lite: {
      label: 'Lite', key: '5', desc: 'flat and simple — easy on any device', pan: true, dragNodes: true, flat: true, still: true,
      layout() {   // settle the same physics as Neural once, then freeze it and draw only when something changes
        const vis = G.vis, N = VIEWS.neural, keep = vis.map(n => [n.nx, n.ny, n.vx, n.vy]), heat = N.heat;
        vis.forEach(n => { n.nx = null; }); N.layout(); for (let i = 0; i < 320; i++) N.step();
        vis.forEach((n, i) => { n.lx = n.nx; n.ly = n.ny; [n.nx, n.ny, n.vx, n.vy] = keep[i]; }); N.heat = heat;
        if (!userCam) cam = fitTo(vis.map(n => n.lx), vis.map(n => n.ly));
        dirty = true;
      },
      frame() {
        if (!dirty && morph >= 1) return; dirty = false;
        backdrop(true);
        const k = cam.k; G.vis.forEach(n => { [n.wx, n.wy] = morphPos(n, cx() + n.lx * k, cy() + n.ly * k); });
        G.vlinks.forEach(l => drawLink(l, l.a.wx, l.a.wy, l.b.wx, l.b.wy, 1, null, true));
        const rk = Math.max(.55, Math.min(1, Math.sqrt(cam.k) * 1.25));   // zoomed far out (small screens): smaller dots, less overlap
        G.vis.forEach(n => drawNode(n, n.wx, n.wy, baseR(n) * .9 * rk, nodeAlpha(n), true));
        drawLabels(G.vis, true, true);
      },
      toWorld(x, y) { return [(x - cx()) / cam.k, (y - cy()) / cam.k]; },
      moveNode(n, x, y) { const [wx, wy] = this.toWorld(x, y); n.lx = wx; n.ly = wy; dirty = true; },
      center(n) { return [-n.lx * cam.k, -n.ly * cam.k]; }
    }
  };

  /* ======================= LOOP ======================= */
  let last = performance.now(), fpsN = 0, fpsT = 0, fps = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    if (!G || document.hidden) { last = now; return; }
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    const V = VIEWS[st.view];
    if (!V.still) T += dt;
    if (morph < 1) { morph += dt / .7; dirty = true; }
    if (camAnim) { cam.x = lerp(cam.x, camAnim[0], .12); cam.y = lerp(cam.y, camAnim[1], .12); dirty = true; if (Math.hypot(cam.x - camAnim[0], cam.y - camAnim[1]) < .5) camAnim = null; }
    V.frame(dt);
    if (ptr && !drag && !V.still && (now - ptrT) > 120) { ptrT = now; setHover(pick(ptr[0], ptr[1])); }   // nodes drift under a resting cursor
    fpsN++; fpsT += dt; if (fpsT > .5) { fps = Math.round(fpsN / fpsT); fpsN = fpsT = 0; readout(); }
  }

  /* ======================= INPUT ======================= */
  let drag = null, dragN = null, camAnim = null, lastClick = { n: null, t: 0 }, pressT = 0, ptr = null, ptrT = 0;
  const pointers = new Map();
  function pick(x, y) {
    let best = null, bd = 1e9;
    for (const n of G.vis) { if (n.sx == null) continue; const d = Math.hypot(n.sx - x, n.sy - y), lim = Math.max(n.sr + 6, 12); if (d < lim && (d - (n.z || 0) * 4) < bd) { bd = d - (n.z || 0) * 4; best = n; } }
    return best;
  }
  const rectOf = n => { const b = cv.getBoundingClientRect(), r = Math.max(n.sr, 8); return { left: b.left + n.sx - r, right: b.left + n.sx + r, top: b.top + n.sy - r, bottom: b.top + n.sy + r, width: r * 2, height: r * 2 }; };
  const peekTarget = n => n && (n.kind === 'page' ? { ref: n.ref } : n.kind === 'ext' ? { url: n.url } : null);
  function setHover(n) {
    if (st.hov === n) return; st.hov = n; refreshHL(); dirty = true;
    cv.style.cursor = n ? 'pointer' : (VIEWS[st.view].pan || VIEWS[st.view].spin ? 'grab' : 'default');
    const t = peekTarget(n); if (VS.peek) { if (t) VS.peek.scheduleShow(t, rectOf(n)); else VS.peek.scheduleHide(); }
    tip(n);
  }
  function tip(n) {
    const t = $('#gm-tip');
    if (!n || n.kind === 'page' || n.kind === 'ext') { t.hidden = true; return; }
    t.hidden = false; t.style.setProperty('--c', colorOf(n));
    t.innerHTML = `<b>${esc(n.label)}</b><small>${n.kind === 'tab' ? members(n).length + ' pages · click to focus' : n.kind === 'tag' ? (n.lab ? `${n.cards} card${n.cards === 1 ? '' : 's'} on ${owners(n).length} page${owners(n).length === 1 ? '' : 's'}` : owners(n).length + ' pages tagged') : 'the whole field'}</small>`;
    const b = cv.getBoundingClientRect(); t.style.transform = `translate(${Math.round(b.left + n.sx + n.sr + 12)}px, ${Math.round(b.top + n.sy - 14)}px)`;
  }
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId); pointers.set(e.pointerId, [e.offsetX, e.offsetY]);
    const n = pick(e.offsetX, e.offsetY);
    drag = { x: e.offsetX, y: e.offsetY, n, moved: false, cam: { ...cam }, yaw: VIEWS.globe.yaw, pitch: VIEWS.globe.pitch, pinch: pointers.size === 2 ? pinchDist() : 0, k0: cam.k };
    if (n && VIEWS[st.view].dragNodes) dragN = n;
    if (n && e.pointerType !== 'mouse') pressT = setTimeout(() => { const t = peekTarget(n); if (t && VS.peek) VS.peek.show(t, rectOf(n)); }, 520);
    cv.style.cursor = n ? 'grabbing' : 'grabbing';
  });
  const pinchDist = () => { const p = [...pointers.values()]; return p.length < 2 ? 0 : Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]); };
  cv.addEventListener('pointermove', e => {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (e.pointerType === 'mouse') ptr = [e.offsetX, e.offsetY];
    if (!drag) { setHover(pick(e.offsetX, e.offsetY)); return; }
    const dx = e.offsetX - drag.x, dy = e.offsetY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) > 4) { drag.moved = true; clearTimeout(pressT); VS.peek && VS.peek.hide(); }
    if (!drag.moved) return;
    if (pointers.size === 2 && drag.pinch) { userCam = true; cam.k = Math.max(.35, Math.min(4, drag.k0 * pinchDist() / drag.pinch)); dirty = true; return; }
    const V = VIEWS[st.view];
    if (dragN && V.moveNode) { V.moveNode(dragN, e.offsetX, e.offsetY); return; }
    if (st.view === 'globe') { VIEWS.globe.yaw = drag.yaw + dx * .008; VIEWS.globe.pitch = Math.max(-1.2, Math.min(1.2, drag.pitch + dy * .008)); VIEWS.globe.ty = null; return; }
    if (st.view === 'reactor') { rot = (drag.rot ??= rot) + dx * .006; return; }
    cam.x = drag.cam.x + dx; cam.y = drag.cam.y + dy; camAnim = null; userCam = true; dirty = true;
  });
  const endDrag = e => {
    pointers.delete(e.pointerId); clearTimeout(pressT);
    if (!drag) return; const d = drag; drag = null; dragN = null;
    if (!d.moved) {
      const n = d.n, now = performance.now();
      if (n && lastClick.n === n && now - lastClick.t < 380) { open(n); lastClick = { n: null, t: 0 }; return; }
      lastClick = { n, t: now }; select(n);
    }
    cv.style.cursor = st.hov ? 'pointer' : 'grab';
  };
  cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);
  cv.addEventListener('pointerleave', e => {
    if (e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('.vs-peekcard')) return;   // moving onto the preview keeps the node lit
    ptr = null; if (e.pointerType === 'mouse' && !drag) setHover(null);
  });
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    const k0 = cam.k, k1 = Math.max(.35, Math.min(4, k0 * Math.exp(-e.deltaY * .0015))), mx = e.offsetX - W / 2, my = e.offsetY - Hh / 2;
    if (VIEWS[st.view].pan) { cam.x = mx - (mx - cam.x) * k1 / k0; cam.y = my - (my - cam.y) * k1 / k0; }
    cam.k = k1; userCam = true; dirty = true; VS.peek && VS.peek.hide(); readout();
  }, { passive: false });

  /* ======================= SELECTION + PANEL ======================= */
  function select(n, { fly = true } = {}) {
    st.sel = n; refreshHL(); dirty = true;
    if (st.focus) { computeVis(); VIEWS[st.view].layout && VIEWS[st.view].layout(); }
    panel(); if (n && fly) flyTo(n);
    if (n && n.kind !== 'ext') history.replaceState(null, '', '#' + params({ focus: n.kind === 'page' ? n.ref : n.id }));
  }
  /** a focus=… value from the address → its node (pages by ref; core / tab:x / tag:x by id), made visible if a filter hid it */
  function nodeFor(f) {
    if (!f || !G) return null;
    const n = G.byId.get(f) || G.byId.get('page:' + f) || (/^label:/.test(f) ? G.byId.get('label:' + VS.labels.key(f.slice(6))) : G.byId.get('tag:' + String(f).replace(/^tag:#?/, '').toLowerCase()));
    if (n && !n.vis) { st.show.tags = st.show.ext = st.show.drafts = st.show.system = true; st.focus = false; computeVis(); VIEWS[st.view].layout && VIEWS[st.view].layout(); syncToggles(); }
    return n || null;
  }
  /* ---------- printing from the map ---------- */
  const printTarget = n => !n || n.kind === 'core' ? '*' : n.kind === 'page' ? n.ref : n.kind === 'tab' ? 'tab:' + n.source : n.kind === 'tag' ? n.id : null;
  const printLabel = n => !n || n.kind === 'core' ? 'Print everything' : n.kind === 'tab' ? 'Print this tab' : n.kind === 'tag' ? (n.lab ? 'Print this label' : 'Print this tag') : 'Print';
  function printNode(n) {
    const target = printTarget(n); if (!target) return VS.fx.toast('Links and media print with the pages that use them', 'info');
    try {   // the map as it looks right now goes into the print
      const k = Math.min(1, 1600 / cv.width), c = document.createElement('canvas'); c.width = Math.round(cv.width * k); c.height = Math.round(cv.height * k);
      const g = c.getContext('2d'); g.fillStyle = '#06030d'; g.fillRect(0, 0, c.width, c.height); g.drawImage(cv, 0, 0, c.width, c.height);
      const caption = `Holo Map · ${VIEWS[st.view].label} view · colour by ${COLOR[st.color].label.toLowerCase()}${n && n.kind !== 'core' ? ' · ' + n.label : ''}`;
      localStorage.setItem('vs.print.snap', JSON.stringify({ ref: target, src: c.toDataURL('image/jpeg', .86), caption, at: Date.now() }));
    } catch { }
    VS.nav.open('holo/print', 'ref=' + encodeURIComponent(target));
  }
  function flyTo(n) {
    const V = VIEWS[st.view];
    if (V.center) camAnim = V.center(n);
    if (st.view === 'globe') VIEWS.globe.face(n);
  }
  function open(n) {
    if (!n) return;
    if (n.kind === 'page') return VS.nav.open(n.ref);
    if (n.kind === 'ext') return window.open(n.url, '_blank', 'noopener');
    if (n.kind === 'tab') { st.focus = true; select(n); computeVis(); VIEWS[st.view].layout && VIEWS[st.view].layout(); syncToggles(); }
  }
  function chip(n, extra) {
    const b = el('button', { class: 'gm-li', type: 'button', style: { '--c': colorOf(n) }, onclick: () => select(n), 'data-peek-ref': n.kind === 'page' ? n.ref : null, 'data-peek-url': n.kind === 'ext' ? n.url : null },
      el('i'), el('span', { text: n.label }), extra ? el('small', { text: extra }) : null);
    return b;
  }
  function panel() {
    const p = $('#gm-panel'), n = st.sel;
    if (!n) { p.hidden = true; html.classList.remove('gm-has-panel'); return; }
    p.hidden = false; html.classList.add('gm-has-panel');
    const col = colorOf(n), M = COLOR[st.color];
    const kindLbl = n.kind === 'page' ? (n.draft ? 'draft page' : n.app ? 'app' : 'page') : n.kind === 'ext' ? MEDIA[n.media][1] : n.lab ? 'card label' : n.kind;
    const outRef = n.ls.filter(l => l.kind === 'ref' && (l.a === n || l.both)).map(l => other(l, n)), inRef = n.ls.filter(l => l.kind === 'ref' && (l.b === n || l.both)).map(l => other(l, n));
    const tagish = n.ls.filter(l => l.kind === 'tag').map(l => other(l, n)), tags = tagish.filter(x => !x.lab), cardLbls = tagish.filter(x => x.lab), ext = n.ls.filter(l => l.kind === 'ext').map(l => other(l, n));
    const mem = n.ls.filter(l => l.kind === 'member').map(l => other(l, n)), coreL = n.ls.filter(l => l.kind === 'core').map(l => other(l, n));
    const group = (title, list, extra) => list.length ? el('div', { class: 'gm-grp' }, el('h4', { text: `${title} · ${list.length}` }), el('div', { class: 'gm-list' }, ...list.slice(0, 40).map(x => chip(x, extra && extra(x))))) : null;
    const age = ageDays(n);
    p.style.setProperty('--c', col);
    p.replaceChildren(...[
      el('button', { class: 'gm-x', type: 'button', 'aria-label': 'Close', html: icon('close', 16), onclick: () => select(null) }),
      el('div', { class: 'gm-ph' }, el('span', { class: 'gm-dot' }), el('div', {}, el('small', { text: kindLbl + (n.source && n.kind !== 'tab' ? ' · ' + ((reg.config.sources.find(s => s.id === n.source) || {}).label || n.source) : '') }), el('h3', { text: n.label }))),
      n.sub ? el('p', { class: 'gm-sub', text: n.sub }) : null,
      n.url ? el('p', { class: 'gm-url', text: n.url }) : null,
      el('div', { class: 'gm-mean' }, el('span', { text: 'Colour · ' + M.label }), el('b', { text: M.name(n) || '—' })),
      el('div', { class: 'gm-nums' },
        el('span', { html: `<b>${n.deg}</b> connections` }),
        n.lab ? el('span', { html: `<b>${n.cards}</b> card${n.cards === 1 ? '' : 's'}` }) : null,
        n.kind === 'page' ? el('span', { html: `<b>${outRef.length}</b> out · <b>${inRef.length}</b> in` }) : null,
        n.kind === 'page' && age != null ? el('span', { html: `updated <b>${n.updated}</b>` }) : null,
        n.broken ? el('span', { class: 'warn', html: `<b>${n.broken}</b> broken link${n.broken > 1 ? 's' : ''}` }) : null),
      el('div', { class: 'gm-acts' },
        n.kind === 'page' ? el('button', { class: 'vs-btn sm', type: 'button', html: icon('next', 14) + ' Open page', onclick: () => open(n) }) : null,
        n.kind === 'ext' ? el('button', { class: 'vs-btn sm', type: 'button', html: icon('external', 14) + ' Open link', onclick: () => open(n) }) : null,
        n.draft ? el('button', { class: 'vs-btn ghost sm', type: 'button', html: icon('code', 14) + ' Edit', onclick: () => VS.nav.open(VS.drafts.STUDIO, 'edit=' + n.draftId) }) : null,
        n.kind !== 'ext' ? el('button', { class: 'vs-btn ' + (n.kind === 'core' || n.kind === 'tag' ? '' : 'ghost ') + 'sm', type: 'button', html: icon('print', 14) + ' ' + printLabel(n), onclick: () => printNode(n) }) : null,
        n.kind !== 'core' ? el('button', { class: 'vs-btn ghost sm', type: 'button', text: st.focus ? 'Show everything' : 'Only its connections', onclick: () => { st.focus = !st.focus; computeVis(); VIEWS[st.view].layout && VIEWS[st.view].layout(); syncToggles(); panel(); dirty = true; } }) : null),
      group('Links to', outRef), group('Linked from', inRef), group(n.kind === 'tab' ? 'Pages' : 'Tab', n.kind === 'tab' ? mem : mem.filter(x => x.kind === 'tab')),
      n.kind === 'tag' ? null : group('Tags', tags), n.kind === 'tag' ? null : group('Card labels', cardLbls), group('Links & media', ext, x => MEDIA[x.media][1]), group(n.kind === 'tag' ? (n.lab ? 'Pages with these cards' : 'Pages') : n.kind === 'ext' ? 'Used on' : '', n.kind === 'tag' || n.kind === 'ext' ? owners(n) : [], n.lab ? x => (n.per[x.ref] || 0) + ' card' + (n.per[x.ref] === 1 ? '' : 's') : undefined),
      n.kind === 'core' ? group('Tabs', coreL) : null].filter(Boolean));
  }

  /* ======================= HUD ======================= */
  function params(extra = {}) { const q = new URLSearchParams({ view: st.view, color: st.color, ...extra }); return q.toString(); }
  function setView(v, { silent } = {}) {
    if (!VIEWS[v]) return;
    G && G.vis && G.vis.forEach(n => { n.px = n.wx; n.py = n.wy; });
    morph = G && G.vis ? 0 : 1;
    st.view = v; cam = { x: 0, y: 0, k: 1 }; camAnim = null; userCam = false;
    html.dataset.gmView = v; dirty = true;
    if (G) { computeVis(); resize(); VIEWS[v].layout && VIEWS[v].layout(); if (st.sel) flyTo(st.sel); }
    document.querySelectorAll('#gm-views button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    $('#gm-viewdesc').textContent = VIEWS[v].desc;
    if (!silent) history.replaceState(null, '', '#' + params(st.sel && st.sel.ref ? { focus: st.sel.ref } : {}));
    readout();
  }
  function setColor(c) {
    if (!COLOR[c]) return; st.color = c; dirty = true;
    document.querySelectorAll('#gm-colorby button').forEach(b => b.classList.toggle('on', b.dataset.c === c));
    legend(); panel(); history.replaceState(null, '', '#' + params(st.sel && st.sel.ref ? { focus: st.sel.ref } : {}));
  }
  function legend() {
    const M = COLOR[st.color];
    $('#gm-legend').replaceChildren(el('div', { class: 'gm-lh' }, el('b', { text: 'Colour = ' + M.label }), el('small', { text: M.hint })),
      el('ul', {}, ...M.legend().map(([c, t]) => el('li', { style: { '--c': c } }, el('i'), el('span', { text: t })))),
      el('div', { class: 'gm-lh2', text: 'Size = connections · dashed = draft' }));
  }
  function syncToggles() { document.querySelectorAll('#gm-toggles button').forEach(b => b.classList.toggle('on', b.dataset.t === 'focus' ? st.focus : !!st.show[b.dataset.t])); }
  function readout() {
    if (!G) return;
    const pages = G.vis.filter(n => n.kind === 'page').length, refs = G.vlinks.filter(l => l.kind === 'ref').length;
    $('#gm-stats').innerHTML = `<span><b>${G.vis.length}</b> nodes</span><span><b>${G.vlinks.length}</b> links</span><span><b>${pages}</b> pages</span><span><b>${refs}</b> page links</span>`;
    $('#gm-readout').textContent = `${VIEWS[st.view].label.toUpperCase()} · ZOOM ${cam.k.toFixed(2)} · ${VIEWS[st.view].still ? 'STILL' : fps + ' FPS'}`;
  }
  function buildHud() {
    $('#gm-views').replaceChildren(...Object.entries(VIEWS).map(([id, v]) => el('button', { type: 'button', 'data-v': id, title: v.desc + ' · key ' + v.key, onclick: () => setView(id) }, el('kbd', { text: v.key }), v.label)));
    $('#gm-colorby').replaceChildren(el('span', { class: 'lb', text: 'Colour by' }), ...Object.entries(COLOR).map(([id, c]) => el('button', { type: 'button', 'data-c': id, onclick: () => setColor(id) }, c.label)),
      el('button', { type: 'button', class: 'gm-more', 'aria-expanded': 'false', text: 'Legend', onclick: e => { const o = $('.gm-side').classList.toggle('open'); e.currentTarget.setAttribute('aria-expanded', o); if (VIEWS[st.view].layout && st.view === 'lite') VIEWS.lite.layout(); } }));
    const tg = [['tags', 'Tags'], ['clabels', 'Card labels'], ['ext', 'Links & media'], ['drafts', 'Drafts'], ['system', 'System'], ['labels', 'Names'], ['focus', 'Focus']];
    $('#gm-toggles').replaceChildren(...tg.map(([id, l]) => el('button', { type: 'button', 'data-t': id, onclick: () => {
      if (id === 'focus') { st.focus = !st.focus; if (st.focus && !st.sel) VS.fx.toast('Pick a node first — Focus shows only its connections', 'info'); }
      else st.show[id] = !st.show[id];
      computeVis(); VIEWS[st.view].layout && VIEWS[st.view].layout(); syncToggles(); readout(); dirty = true;
    } }, l)));
    syncToggles(); legend();
    // search
    const q = $('#gm-q'), res = $('#gm-res'); let hits = [], on = 0;
    const paint = () => { res.replaceChildren(...hits.slice(0, 8).map((n, i) => el('li', { class: i === on ? 'on' : '' }, chip(n, n.kind === 'page' ? ((reg.config.sources.find(s => s.id === n.source) || {}).label) : n.kind)))); res.hidden = !hits.length; };
    q.addEventListener('input', () => { const s = q.value.trim().toLowerCase(); hits = s ? G.nodes.filter(n => n.kind !== 'core' && (n.label.toLowerCase().includes(s) || (n.ref || '').includes(s) || (n.sub || '').toLowerCase().includes(s))) : []; on = 0; paint(); });
    q.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { on = Math.min(on + 1, Math.min(hits.length, 8) - 1); paint(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { on = Math.max(0, on - 1); paint(); e.preventDefault(); }
      else if (e.key === 'Enter' && hits[on]) { const n = hits[on]; if (!n.vis) { st.show.tags = st.show.ext = st.show.drafts = st.show.system = true; st.focus = false; computeVis(); VIEWS[st.view].layout && VIEWS[st.view].layout(); syncToggles(); } select(n); q.blur(); res.hidden = true; }
      else if (e.key === 'Escape') { q.value = ''; hits = []; paint(); q.blur(); }
    });
    res.addEventListener('click', () => { res.hidden = true; q.value = ''; });
  }
  document.addEventListener('keydown', e => {
    const t = e.target; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    const v = Object.entries(VIEWS).find(([, x]) => x.key === e.key); if (v) { setView(v[0]); return; }
    if (e.key === '/') { e.preventDefault(); $('#gm-q').focus(); }
    else if (e.key === 'Escape') { if (st.focus) { st.focus = false; computeVis(); VIEWS[st.view].layout && VIEWS[st.view].layout(); syncToggles(); } else select(null); }
    else if (e.key === 'Enter' && st.sel) open(st.sel);
    else if (e.key === 'c' || e.key === 'C') { const ks = Object.keys(COLOR); setColor(ks[(ks.indexOf(st.color) + 1) % ks.length]); }
    else if (e.key === '0') { resetCam(); }
  });

  function resetCam() { userCam = false; camAnim = null; if (!VIEWS[st.view].pan) cam = { x: 0, y: 0, k: 1 }; else if (st.view === 'lite') VIEWS.lite.layout(); dirty = true; }

  /* read-only hook (tests, other tools): where is each node on screen right now */
  VS.map = { state: st, nodes: () => (G && G.vis ? G.vis.map(n => ({ id: n.id, kind: n.kind, label: n.label, x: n.sx, y: n.sy, r: n.sr })) : []), select: id => G && select(G.byId.get(id) || null) };

  /* ======================= WHEEL ======================= */
  VS.wheel.create({ title: 'Holo Map', slots: [
    { id: 'home', label: 'Home', icon: 'home', hint: 'back to field', onSelect: () => VS.nav.home() },
    { id: 'views', label: 'View', icon: 'cube', hint: () => VIEWS[st.view].label, children: Object.entries(VIEWS).map(([id, v]) => ({ id, label: v.label, icon: { reactor: 'sparkle', neural: 'wave', globe: 'cube', radar: 'search', lite: 'grid' }[id], hint: 'key ' + v.key, onSelect: () => setView(id) })) },
    { id: 'colour', label: 'Colour by', icon: 'palette', hint: () => COLOR[st.color].label, children: Object.entries(COLOR).map(([id, c]) => ({ id, label: c.label, icon: 'palette', hint: c.hint, onSelect: () => setColor(id) })) },
    { id: 'find', label: 'Find', icon: 'search', hint: 'key /', onSelect: () => $('#gm-q').focus() },
    { id: 'open', label: 'Open', icon: 'next', hint: () => st.sel ? st.sel.label : 'select a node', onSelect: () => st.sel ? open(st.sel) : VS.fx.toast('Select a node first', 'info') },
    { id: 'reset', label: 'Reset', icon: 'top', hint: 'zoom · focus', onSelect: () => { resetCam(); st.focus = false; select(null); computeVis(); VIEWS[st.view].layout && VIEWS[st.view].layout(); syncToggles(); } },
    { id: 'print', label: 'Print', icon: 'print', hint: () => st.sel && st.sel.kind !== 'ext' ? printLabel(st.sel).replace('Print ', '').replace(/^Print$/, st.sel.label) : 'everything', onSelect: () => printNode(st.sel && st.sel.kind !== 'ext' ? st.sel : null) },
    VS.wheel.display()
  ] });

  /* ======================= BOOT ======================= */
  (async () => {
    const q = new URLSearchParams(location.hash.slice(1));
    st.view = VIEWS[q.get('view')] ? q.get('view') : (isLite() ? 'lite' : 'reactor');
    if (COLOR[q.get('color')]) st.color = q.get('color');
    const log = $('#gm-boot-log'), bar = $('#gm-boot i');
    try {
      G = await build((p, t) => { bar.style.transform = `scaleX(${p})`; log.textContent = 'indexing · ' + t; });
    } catch (e) {
      log.textContent = location.protocol === 'file:' ? 'open through a web server' : 'mapping failed · ' + e.message; $('#gm-boot').classList.add('err'); return;
    }
    buildHud(); setColor(st.color); computeVis(); resize(); setView(st.view, { silent: true }); morph = 1;
    if (q.get('focus')) { const n = nodeFor(q.get('focus')); if (n) setTimeout(() => select(n), 400); }
    VS.status && VS.status.set && VS.status.set({ state: G.nodes.length + ' NODES' });
    $('#gm-boot').classList.add('out'); setTimeout(() => $('#gm-boot').remove(), 900);
    requestAnimationFrame(loop);
    if (VS.nav.embedded) parent.postMessage({ vs: 'ready', title: 'Holo Map' }, '*');
    // the field changed (draft edited elsewhere) → rebuild, keep view + selection
    let rt; addEventListener('storage', e => { if (e.key !== 'vs.drafts') return; clearTimeout(rt); rt = setTimeout(async () => { const keep = st.sel && st.sel.id; G = await build(); computeVis(); VIEWS[st.view].layout && VIEWS[st.view].layout(); st.sel = keep ? G.byId.get(keep) || null : null; refreshHL(); panel(); readout(); dirty = true; }, 500); });
    VS.on('perf', () => { dirty = true; });
    addEventListener('hashchange', () => {
      const h = new URLSearchParams(location.hash.slice(1));
      if (COLOR[h.get('color')] && h.get('color') !== st.color) setColor(h.get('color'));
      if (VIEWS[h.get('view')] && h.get('view') !== st.view) setView(h.get('view'), { silent: true });
      const f = nodeFor(h.get('focus')); if (f && f !== st.sel) select(f);
    });
  })();
})();
