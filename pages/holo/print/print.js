/* Viewscape One — Holo Print: any page as a designed, paginated PDF.
 * Dark (default, digital) · Simple (paper + black & white) quick presets; Dark / Light / Paper × colourful / black & white in Advanced.
 * A print in Paper mode is a Holopaper: links can't be clicked on paper, so they are written out and numbered.
 * The preview IS the document: the same sheets are what the browser (or the desktop app) turns into the PDF.
 * Hash: #ref=<tab>/<page>  ·  collections: #ref=*  (everything) · #ref=tab:<tab> · #ref=tag:<tag> · #ref=label:<card label>
 * The Holo Map leaves a snapshot of what it shows (localStorage vs.print.snap) so a print started there carries the map as it looked.
 */
(function () {
  'use strict';
  const VS = window.VS, { $, $$, el, esc } = VS, H = VS.holo, html = document.documentElement;
  html.classList.add('vs-holo-print');
  VS.status && VS.status.mount({ title: 'Holo Print', state: '' });
  if (VS.nav.embedded) html.classList.add('vs-embedded');
  VS.accent.set('magenta');

  /* ======================= settings ======================= */
  const STORE = 'vs.print.settings';
  const FIELDS = () => [
    { k: 'Title', v: '{title}' }, { k: 'Author', v: '{author}' }, { k: 'Date', v: '{date} {time}' },
    { k: 'Platform', v: 'Viewscape One' }, { k: 'Source', v: '{tab} · {ref}' }, { k: 'Generator', v: 'Holo Print · {mode}' }, { k: 'Pages', v: '{pages}' }
  ];
  const DEF = { theme: 'dark', color: 'color', size: 'a4', meta: 'end', toc: true, numbers: true, deco: true, images: true, ident: '', foot: '', fields: FIELDS(), lastRef: '',
    tagsTitle: true, tagsMeta: true, tagHide: [], apps: true, snap: true, cardLabels: true, labelHide: [], labelOnly: false };
  const PRESETS = { dark: { theme: 'dark', color: 'color' }, simple: { theme: 'paper', color: 'bw' } };
  let S = (() => { try { return { ...DEF, ...JSON.parse(localStorage.getItem(STORE) || '{}') }; } catch { return { ...DEF }; } })();
  if (!Array.isArray(S.fields)) S.fields = FIELDS();
  if (!Array.isArray(S.tagHide)) S.tagHide = [];
  if (!Array.isArray(S.labelHide)) S.labelHide = [];
  const LK = VS.labels.key, shownLabels = ls => ls.filter(l => !S.labelHide.includes(LK(l)));
  const persist = () => { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch { } };
  const preset = () => Object.entries(PRESETS).find(([, p]) => p.theme === S.theme && p.color === S.color)?.[0] || null;
  const paper = () => S.theme === 'paper';
  const modeName = () => `${paper() ? 'Holopaper' : S.theme === 'light' ? 'Light' : 'Dark'}${S.color === 'bw' ? ' · black & white' : ''}`;

  /* ======================= small helpers ======================= */
  const today = () => new Date().toISOString().slice(0, 10), now = () => new Date().toTimeString().slice(0, 5);
  const pad = n => String(n).padStart(2, '0');
  const absUrl = (u, base) => { try { return new URL(u, base).href; } catch { return u || ''; } };
  const appUrl = ref => VS.root + 'index.html#/' + ref;
  const shortUrl = u => { try { const x = new URL(u); const s = x.hostname.replace(/^www\./, '') + x.pathname.replace(/\/(index\.html)?$/, '') + (x.hash.length > 2 ? x.hash : ''); return s.length > 56 ? s.slice(0, 54) + '…' : s; } catch { return u; } };
  const COLS = ['tur', 'vio', 'mag', 'sky', 'gold'];
  const TONE = { info: ['sky', 'Note'], ok: ['tur', 'Verified'], warn: ['gold', 'Caution'], hot: ['mag', 'Important'] };
  const tagKey = x => String(x || '').trim().replace(/^#/, '').toLowerCase();
  const shownTags = tags => (tags || []).filter(x => !S.tagHide.includes(tagKey(x)));
  const ytId = u => (String(u).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{6,})/) || [])[1];

  /* ======================= links (digital: clickable · Holopaper: written out + numbered) ======================= */
  function linkCtx() { return { refs: [], byUrl: new Map() }; }
  function refNo(ctx, url, title) { if (!ctx.byUrl.has(url)) { ctx.refs.push({ url, title }); ctx.byUrl.set(url, ctx.refs.length); } return ctx.byUrl.get(url); }
  function linkNode(text, url, ctx, { block = false } = {}) {
    if (!url || /^(blob:|javascript:|data:)/i.test(url)) return el('span', { text });
    const ext = !url.startsWith(VS.root);
    if (!paper()) return el('a', { href: url, class: ext ? 'ext' : null, target: '_blank', rel: 'noopener', text });
    const n = refNo(ctx, url, text);
    return el('span', { class: 'hp-wl' }, text, el('sup', { text: ` [${n}]` }), block ? el('div', { class: 'u', text: url }) : el('span', { class: 'u', text: ' ' + shortUrl(url) }));
  }
  function fixLinks(root, ctx) {
    root.querySelectorAll('a').forEach(a => {
      const url = a.dataset.vsPage ? appUrl(a.dataset.vsPage) : absUrl(a.getAttribute('href'), ctx.base);
      a.replaceWith(linkNode(a.textContent, url, ctx));
    });
    return root;
  }
  const inline = (t, ctx) => fixLinks(el('span', { html: VS.md.inline(t || '', { base: ctx.base }) }), ctx);
  /** markdown → atoms (paragraphs, list items, headings… each one can move to the next page on its own) */
  function mdAtoms(text, ctx) {
    const box = el('div', { html: VS.md.block(text || '', { base: ctx.base }) }), out = [];
    [...box.children].forEach(n => {
      if (n.tagName === 'UL' || n.tagName === 'OL') [...n.children].forEach((li, i) => out.push(el('div', { class: 'hp-li', 'data-n': n.tagName === 'OL' ? String(i + 1) : null, html: li.innerHTML })));
      else out.push(n);
    });
    out.forEach(n => fixLinks(n, ctx));
    return out;
  }

  /* ======================= building blocks ======================= */
  function panel(c, lbl, title, atoms, opt = {}) {
    return el('div', { class: `hp-panel c-${c}${opt.cls ? ' ' + opt.cls : ''}` }, el('i', { class: 'dot' }),
      lbl ? el('div', { class: 'lbl', text: lbl }) : null,
      title ? el('h3', {}, typeof title === 'string' ? title : title) : null,
      el('div', { class: 'body hp-atoms' + (opt.bodyCls ? ' ' + opt.bodyCls : '') }, ...atoms));
  }
  function figure(src, caption, ctx) {
    if (!S.images) return null;
    const img = el('img', { src, alt: caption || '', loading: 'eager', decoding: 'sync' });
    ctx.imgs.push(img);
    return el('figure', { class: 'hp-fig' }, img, caption ? el('figcaption', {}, inline(caption, ctx)) : null);
  }
  function mediaPanel(kind, b, ctx) {
    const raw = b.src || b.url || '', url = /^blob:/.test(raw) ? '' : absUrl(raw, ctx.base), c = { video: 'mag', audio: 'vio', embed: 'sky' }[kind] || 'sky';
    const yt = ytId(raw), thumb = kind === 'video' && yt && S.images ? `https://i.ytimg.com/vi/${yt}/hqdefault.jpg` : null;
    if (thumb) { const im = el('img', { src: thumb, alt: '' }); ctx.imgs.push(im); }
    const verb = { video: 'Watch', audio: 'Listen', embed: 'Open' }[kind];
    return panel(c, kind === 'embed' ? 'Embedded page' : kind, b.caption ? inline(b.caption, ctx) : null, [el('div', { class: 'hp-media' },
      el('div', { class: 'th' }, thumb ? ctx.imgs[ctx.imgs.length - 1] : null, el('b', { text: kind === 'audio' ? '♪' : '▶' })),
      el('div', { class: 'tx' }, url ? linkNode(`${verb}: ${shortUrl(url)}`, url, ctx, { block: paper() }) : el('span', { text: 'Attached to the draft — export the page to keep the file.' }),
        el('span', { class: 'u', text: paper() ? 'A Holopaper can’t play media — open the link above on any device.' : 'The PDF keeps this as a link.' })))]);
  }
  const unsupported = (b) => [el('div', { class: 'hp-prose' }, el('p', { class: 'hp-chip', text: `${b.type || 'block'} — not printable` }))];

  /** one page block → one or more units (things the paginator places) */
  async function units(b, ctx) {
    if (typeof b === 'string') b = { type: 'text', text: b };
    if (!b || typeof b !== 'object') return [];
    const C = () => COLS[ctx.ci++ % COLS.length];
    const items = b.items || (Array.isArray(b.data) ? b.data : (b.data && (b.data.items || b.data.rows))) || [];
    switch (b.type) {
      case 'text': case 'paragraph': case 'md': {
        let t = b.paragraphs ? b.paragraphs.join('\n\n') : b.text;
        if (t == null && b.src) { try { t = await VS.fetchText(absUrl(b.src, ctx.base)); } catch { t = ''; } }
        const atoms = mdAtoms(t, ctx); if (!atoms.length) return [];
        return [el('div', { class: 'hp-prose hp-atoms' }, ...(b.label ? [el('div', { class: 'hp-sec-lbl', text: b.label })] : []), ...atoms)];
      }
      case 'heading': return [el('div', { class: 'hp-h hp-keep' }, inline(b.text || b.title, ctx))];
      case 'hero': {
        const cta = (b.cta || []).map(x => el('div', { class: 'hp-lrow' }, el('span', { class: 'ic', text: '→' }), linkNode(x.label, x.page ? appUrl(x.page) : absUrl(x.href, ctx.base), ctx)));
        return [panel('vio', b.eyebrow || 'Overview', inline(b.title, ctx), [b.subtitle ? el('p', {}, inline(b.subtitle, ctx)) : null, b.tags ? el('div', { class: 'hp-tags' }, ...b.tags.map(t => el('span', { class: 'hp-chip', text: t }))) : null, ...cta].filter(Boolean))];
      }
      case 'callout': { const [c, l] = TONE[b.tone] || TONE.info; return [panel(c, l, b.title ? inline(b.title, ctx) : null, mdAtoms(b.paragraphs ? b.paragraphs.join('\n\n') : b.text, ctx))]; }
      case 'quote': return [panel('vio', 'Quote', null, [el('div', { class: 'hp-quote' }, el('blockquote', {}, inline(b.text, ctx)), b.author || b.role ? el('footer', { text: [b.author, b.role].filter(Boolean).join(' · ') }) : null)])];
      case 'list': return [el('div', { class: 'hp-prose hp-atoms' }, ...items.map((i, n) => el('div', { class: 'hp-li', 'data-n': b.ordered ? String(n + 1) : null }, inline(typeof i === 'string' ? i : i.text, ctx))))];
      case 'tags': return [el('div', { class: 'hp-tags' }, ...items.map(t => el('span', { class: 'hp-chip', text: typeof t === 'string' ? t : t.label })))];
      case 'kv': {
        const rows = b.data && !Array.isArray(b.data) && !b.data.items ? Object.entries(b.data).map(([key, value]) => ({ key, value })) : items;
        return [panel(C(), b.label || 'Data', b.title || null, rows.map(r => el('div', { class: 'hp-kvr' }, el('b', { text: r.key ?? r.label }), el('span', {}, inline(String(r.value ?? ''), ctx)))))];
      }
      case 'stats': return [el('div', { class: 'hp-grid3 hp-atoms' }, ...items.map((s, i) => el('div', { class: `hp-stat c-${COLS[i % COLS.length]}` }, el('div', { class: 'k', text: s.label }),
        el('div', { class: 'v' }, s.prefix ? el('small', { text: s.prefix }) : null, typeof s.value === 'number' ? s.value.toLocaleString() : String(s.value ?? ''), s.suffix ? el('small', { text: s.suffix }) : null),
        s.delta != null ? el('div', { class: 'dl', text: String(s.delta) }) : null, s.note ? el('div', { class: 'nt', text: s.note }) : null)))];
      case 'cards': {
        const grid = el('div', { class: 'hp-grid2 hp-atoms' }, ...items.map((it, i) => {
          const c = COLS[(ctx.ci + i) % COLS.length], url = it.page ? appUrl(it.page) : it.href ? absUrl(it.href, ctx.base) : null;
          const img = it.image ? figureImg(absUrl(it.image, ctx.base), ctx) : null;
          return el('div', { class: `hp-card c-${c}`, style: it.color && S.color !== 'bw' ? { '--c': it.color } : null }, el('i', { class: 'dot' }),
            img ? el('div', { class: 'cv' }, img) : null, el('div', { class: 'lbl', text: it.tag || it.meta || `${b.label || 'Card'} ${pad(i + 1)}` }),
            el('h4', {}, inline(it.title || '', ctx)), it.text ? el('p', {}, inline(it.text, ctx)) : null,
            S.cardLabels && shownLabels(VS.labels.of(it)).length ? el('div', { class: 'hp-lbls' }, ...shownLabels(VS.labels.of(it)).map(l => el('span', { text: l }))) : null,
            url ? el('div', { class: 'go' }, linkNode(it.page ? 'Open page' : 'Open link', url, ctx, { block: paper() })) : null);
        }));
        ctx.ci += items.length;
        return b.label ? [el('div', { class: 'hp-h hp-keep', text: b.label }), grid] : [grid];
      }
      case 'links': case 'link': {
        const list = b.type === 'link' ? [b] : items;
        return [panel(C(), b.label || (b.type === 'link' ? 'Link' : 'Links'), b.title && b.type === 'links' ? b.title : null, list.map(it => {
          const url = it.page ? appUrl(it.page) : absUrl(it.href || it.url, ctx.base);
          return el('div', { class: 'hp-lrow' }, el('span', { class: 'ic', text: it.page ? 'page' : 'web' }), linkNode(it.title || it.label || it.page || shortUrl(url), url, ctx), it.text ? el('span', { class: 'd' }, inline(it.text, ctx)) : null, paper() ? null : el('span', { class: 'u', text: shortUrl(url) }));
        }))];
      }
      case 'file': {
        const url = /^blob:/.test(b.src || '') ? '' : absUrl(b.src, ctx.base), ext = (String(b.src || '').split('.').pop() || 'file').toUpperCase().slice(0, 5);
        return [panel('gold', 'File · ' + ext, null, [el('div', { class: 'hp-lrow' }, el('span', { class: 'ic', text: ext }), url ? linkNode(b.title || b.src.split('/').pop(), url, ctx, { block: paper() }) : el('span', { text: (b.title || 'Attached file') + ' — export the page to keep it.' }), b.text ? el('span', { class: 'd', text: b.text }) : null)])];
      }
      case 'image': { const f = figure(absUrl(b.src, ctx.base), b.caption, ctx); return f ? [f] : [panel('mint', 'Picture', null, [el('div', { class: 'hp-lrow' }, el('span', { class: 'ic', text: 'img' }), linkNode(b.caption || shortUrl(b.src), absUrl(b.src, ctx.base), ctx))])]; }
      case 'gallery': {
        if (!S.images) return [];
        const its = items.map(i => typeof i === 'string' ? { src: i } : i);
        return [el('div', { class: 'hp-grid2 hp-gal hp-atoms' }, ...its.map(i => figure(absUrl(i.src, ctx.base), i.caption, ctx)).filter(Boolean))];
      }
      case 'video': case 'audio': case 'embed': return [mediaPanel(b.type, b, ctx)];
      case 'table': {
        let rows = b.rows || items, cols = b.columns;
        if (rows.length && !Array.isArray(rows[0])) { cols = cols || Object.keys(rows[0]); const keys = cols.map(c => typeof c === 'string' ? c : c.key); rows = rows.map(r => keys.map(k => r[k])); cols = cols.map(c => typeof c === 'string' ? c : (c.label || c.key)); }
        else if (!cols && rows.length) { cols = rows[0]; rows = rows.slice(1); }
        cols = (cols || []).map(c => typeof c === 'string' ? c : c.label);
        const c = C();
        return [el('div', { class: `hp-panel c-${c}` }, el('i', { class: 'dot' }), el('div', { class: 'lbl', text: b.label || b.caption || 'Table' }),
          el('table', { class: 'hp-table' }, el('thead', {}, el('tr', {}, ...cols.map(x => el('th', { text: x })))),
            el('tbody', { class: 'hp-atoms' }, ...rows.map(r => el('tr', {}, ...r.map(v => el('td', {}, inline(typeof v === 'number' ? v.toLocaleString() : String(v ?? ''), ctx))))))))];
      }
      case 'chart': {
        try { const node = await VS.blocks.renderBlock({ ...b, label: null, title: null }, { base: ctx.base, render: () => { } }); node.querySelectorAll('.vs-chart').forEach(f => f.classList.add('go')); node.removeAttribute('data-reveal'); return [panel(C(), b.label || 'Chart', b.title || null, [el('div', { class: 'hp-chart' }, node)])]; }
        catch { return unsupported(b); }
      }
      case 'timeline': return [panel(C(), b.label || 'Timeline', b.title || null, items.map((t, i) => el('div', { class: `hp-tl c-${COLS[i % COLS.length]}` }, el('time', { text: t.date || t.when || '' }), el('b', {}, inline(t.title || '', ctx)), t.text ? el('p', {}, inline(t.text, ctx)) : null)))];
      case 'progress': { const its = items.length ? items : [b]; return [panel(C(), b.label || 'Progress', null, its.map((p, i) => { const pct = Math.max(0, Math.min(100, (p.value / (p.max || 100)) * 100)); return el('div', { class: `hp-pr c-${COLS[i % COLS.length]}` }, el('span', { text: p.label || '' }), el('span', { class: 'vl', text: p.display || Math.round(pct) + '%' }), el('div', { class: 'bar' }, el('i', { style: { width: pct + '%' } }))); }))]; }
      case 'code': case 'json': {
        let code = b.code ?? b.text ?? '';
        if (b.type === 'json') { let d = b.data; if (d == null && b.src) { try { d = await VS.fetchJSON(absUrl(b.src, ctx.base)); } catch { d = null; } } code = JSON.stringify(d, null, 2) || ''; }
        const lines = String(code).split('\n').slice(0, 600);
        return [panel('tur', b.title || (b.type === 'json' ? 'Data · JSON' : 'Code' + (b.lang ? ' · ' + b.lang : '')), null, lines.map(l => el('div', { class: 'hp-line', text: l || ' ' })))];
      }
      case 'html': { const t = el('div', { html: b.html || '' }).textContent.trim(); return t ? [el('div', { class: 'hp-prose hp-atoms' }, el('p', { text: t }))] : []; }
      case 'divider': return [el('div', { class: 'hp-rule' })];
      case 'spacer': return [];
      case 'include': {
        try { const url = absUrl(b.src, ctx.base), data = await VS.fetchJSON(url); const blocks = Array.isArray(data) ? data : data.blocks || (data.sections ? data.sections.flatMap(s => s.blocks || []) : []);
          const sub = { ...ctx, base: url }, out = []; for (const x of blocks) out.push(...await units(x, sub)); ctx.ci = sub.ci; return out; } catch { return unsupported(b); }
      }
      case 'tabs': case 'accordion': { const out = []; for (const it of b.items || []) { out.push(el('div', { class: 'hp-h hp-keep', text: it.title || '' })); for (const x of it.blocks || []) out.push(...await units(x, ctx)); } return out; }
      case 'columns': { const out = []; for (const c of b.columns || []) for (const x of c.blocks || []) out.push(...await units(x, ctx)); return out; }
      default: return unsupported(b);
    }
  }
  function figureImg(src, ctx) { if (!S.images) return null; const i = el('img', { src, alt: '' }); ctx.imgs.push(i); return i; }

  /* ======================= what to print: one page, or a collection ======================= */
  let reg = null;
  const TOOLS = new Set(['holo/print', 'holo/studio', 'system/ai-studio']);   // editors: their screens are not content
  const tabOf = id => ((reg && reg.config.sources.find(s => s.id === id)) || {}).label || id;
  const inOrder = ps => reg.config.sources.flatMap(s => ps.filter(p => p.source === s.id));
  function resolveTarget(ref) {
    if (!ref || !reg) return null;
    const live = p => !p.hidden && !TOOLS.has(p.ref);
    let set = null;
    if (ref === '*') set = { kind: 'all', label: 'Everything', title: 'Everything', pages: inOrder(reg.pages.filter(live)) };
    else if (ref.startsWith('tab:')) { const s = reg.config.sources.find(x => x.id === ref.slice(4)); if (s) set = { kind: 'tab', label: 'Tab', title: s.label || s.id, source: s.id, desc: s.description, pages: reg.pages.filter(p => live(p) && p.source === s.id) }; }
    else if (ref.startsWith('tag:')) { const k = tagKey(ref.slice(4)); set = { kind: 'tag', label: 'Tag', title: '#' + k, pages: inOrder(reg.pages.filter(p => live(p) && (p.meta.tags || []).some(x => tagKey(x) === k))) }; }
    else if (ref.startsWith('label:')) {
      const k = LK(decodeURIComponent(ref.slice(6))), hits = reg.pages.filter(live).map(p => [p, VS.labels.ofPage(p).find(l => l.key === k)]).filter(x => x[1]);
      set = { kind: 'label', label: 'Card label', key: k, title: '◇ ' + (VS.labels.display(hits.map(x => x[1].label)) || k), cards: hits.reduce((a, x) => a + x[1].cards, 0), pages: inOrder(hits.map(x => x[0])) };
    }
    if (set) return set.pages.length ? { ...set, set: true, ref, slug: ref.replace(/\W+/g, '-'), source: set.source || 'viewscape', meta: { title: set.title } } : null;
    return reg.pages.find(p => p.ref === ref) || null;
  }
  const mapFocus = t => !t ? '' : !t.set ? t.ref : t.kind === 'all' ? 'core' : t.ref;
  /** reading is the slow part (apps open invisibly) — keep it while only the look changes */
  const cache = new Map();
  const read = p => { if (p.draft) return readPage(p); if (!cache.has(p.ref)) cache.set(p.ref, readPage(p).catch(e => { cache.delete(p.ref); throw e; })); return cache.get(p.ref); };
  const SNAP = 'vs.print.snap';
  const snapFor = ref => { try { const s = JSON.parse(localStorage.getItem(SNAP) || 'null'); return s && s.ref === ref && s.src ? s : null; } catch { return null; } };

  /* ======================= reading a page ======================= */
  async function readPage(pg) {
    if (pg.draft) {
      const d = VS.drafts.get(pg.draftId), files = await H.fileUrls(d);
      const meta = H.toPage(d, { index: H.linkIndex(reg), mode: 'view', src: b => b.fileId ? (files.get(b.fileId) || '') : b.url });
      return { meta, secs: meta.sections || [{ blocks: meta.blocks || [] }], base: VS.drafts.url(d.id), kind: 'Draft', release: files.release };
    }
    if (pg.meta.type !== 'custom') {
      const meta = await VS.fetchJSON(`${VS.pagesRoot}${pg.ref}/page.json`, { cache: false }).catch(() => pg.meta);
      return { meta, secs: meta.sections || [{ blocks: meta.blocks || [] }], base: `${VS.pagesRoot}${pg.ref}/`, kind: 'Page' };
    }
    return readApp(pg);
  }
  /** interactive apps: open them invisibly and harvest what they show (text, tables, pictures, canvases) */
  async function readApp(pg) {
    const url = pg.url || `${VS.pagesRoot}${pg.ref}/${pg.entry}`;
    const f = el('iframe', { class: 'hp-probe', src: url + (url.includes('?') ? '&' : '?') + 'peek=1&lite=1', tabindex: '-1', 'aria-hidden': 'true' });
    document.body.append(f);
    await new Promise(r => { f.addEventListener('load', r, { once: true }); setTimeout(r, 9000); });
    await VS.sleep(1800);
    const secs = [{ blocks: [{ type: 'callout', tone: 'info', title: 'Interactive app', text: `This page is an app. Holo Print captured what it shows; open it in Viewscape One for the live version: [${pg.meta.title || pg.ref}](${appUrl(pg.ref)})` }] }];
    try {
      const d = f.contentDocument, w = f.contentWindow, base = w.location.href;
      const roots = [...d.querySelectorAll('[data-vs-section]')];
      (roots.length ? roots.map(r => ({ title: r.dataset.vsSection, r })) : [{ title: '', r: d.querySelector('main') || d.body }]).forEach(s => secs.push({ title: s.title || '', blocks: harvest(s.r, base, w, pg.meta.title) }));
    } catch (e) { secs.push({ blocks: [{ type: 'callout', tone: 'warn', title: 'Could not read this app', text: e.message }] }); }
    f.remove();
    return { meta: pg.meta, secs, base: url, kind: 'App' };
  }
  function harvest(root, base, w, title) {
    const TXT = 'h1,h2,h3,h4,p,li,table,pre,blockquote', SEL = TXT + ',img,canvas,video,iframe';
    const skip = n => n.closest('.vs-wheel,.vs-status,.vs-peekcard,script,style,noscript,button,select,textarea,.vs-boot,.vs-scrollbar,nav,.gm-boot');
    const vis = n => n.getClientRects().length && w.getComputedStyle(n).visibility !== 'hidden';
    const asMd = n => { const c = n.cloneNode(true); c.querySelectorAll('a[href]').forEach(a => a.replaceWith(`[${a.textContent.trim()}](${absUrl(a.getAttribute('href'), base)})`)); c.querySelectorAll('code').forEach(x => x.replaceWith('`' + x.textContent + '`')); return c.textContent.replace(/\s+/g, ' ').trim(); };
    const out = []; let list = null;
    [...root.querySelectorAll(SEL)].forEach(n => {
      if (out.length > 220 || skip(n) || !vis(n)) return;
      if (n.matches(TXT) && n.parentElement && n.parentElement.closest(TXT) && n.parentElement.closest(TXT) !== root) return;
      if (!n.matches('li')) list = null;
      if (/^H[1-4]$/.test(n.tagName)) { const t = n.textContent.trim(); if (t && t.toLowerCase() !== String(title || '').toLowerCase()) out.push({ type: 'heading', text: t }); }
      else if (n.tagName === 'P') { const t = asMd(n); if (t) out.push({ type: 'text', text: t }); }
      else if (n.tagName === 'LI') { const t = asMd(n); if (!t) return; if (!list) { list = { type: 'list', items: [] }; out.push(list); } list.items.push(t); }
      else if (n.tagName === 'TABLE') out.push({ type: 'table', rows: [...n.rows].map(r => [...r.cells].map(c => c.textContent.trim())) });
      else if (n.tagName === 'PRE') out.push({ type: 'code', code: n.textContent });
      else if (n.tagName === 'BLOCKQUOTE') out.push({ type: 'quote', text: n.textContent.trim() });
      else if (n.tagName === 'IMG') { if (n.naturalWidth > 48) out.push({ type: 'image', src: n.currentSrc || n.src, caption: n.alt || '' }); }
      else if (n.tagName === 'CANVAS') { if (n.width > 140 && n.height > 80) { try { out.push({ type: 'image', src: n.toDataURL('image/png'), caption: 'Snapshot of the live view' }); } catch { } } }
      else if (n.tagName === 'VIDEO') out.push({ type: 'video', src: n.currentSrc || n.src });
      else if (n.tagName === 'IFRAME') { const s = n.getAttribute('src'); if (s) out.push({ type: 'embed', src: absUrl(s, base) }); }
    });
    return out;
  }

  /* ======================= document units ======================= */
  function tokens(v, info) {
    return String(v || '').replace(/\{(\w+)\}/g, (m, k) => k === 'pages' ? '\u0000pages\u0000' : (info[k] ?? m));
  }
  function metaUnit(info) {
    let fields = S.fields.filter(f => (f.k || '').trim() || (f.v || '').trim());
    if (S.tagsMeta && !fields.some(f => /\{tags\}/.test(f.v || ''))) fields = [...fields, { k: 'Tags', v: '{tags}' }];
    if (S.tagsMeta && S.cardLabels && info.hasLabels && !fields.some(f => /\{labels\}/.test(f.v || ''))) fields = [...fields, { k: 'Labels', v: '{labels}' }];
    const rain = el('div', { class: 'rain', 'aria-hidden': 'true', style: { backgroundImage: `url(${rainImage(info.id)})` } });
    const lines = fields.map((f, i) => { const v = el('span', { class: 'v' }); const t = tokens(f.v, info); t.split('\u0000').forEach((part, j) => v.append(j % 2 ? el('span', { 'data-token': part, text: '…' }) : part)); return el('div', { class: 'kv k' + (i % 6) }, el('span', { class: 'k', text: f.k }), v); });
    return el('div', { class: 'hp-term' }, rain,
      el('div', { class: 'bar' }, el('i'), el('i'), el('i'), el('span', { text: 'holo-print — metadata' })),
      el('div', { class: 'scr' },
        el('div', { class: 'pl', html: `<b>vs1@holo</b>:<i>~/print</i>$ <em>holo-print --meta ${esc(info.id.toLowerCase())}</em>` }),
        ...lines,
        el('div', { class: 'pl', html: `<span class="ok">✔ ${fields.length} field${fields.length === 1 ? '' : 's'} · ${esc(info.mode)}</span>` }),
        el('div', { class: 'pl', html: '<b>vs1@holo</b>:<i>~/print</i>$ <span class="cur"></span>' })));
  }
  /** the matrix rain behind the metadata, painted once per document (seeded, so every print of a page looks the same) */
  function rainImage(id) {
    let seed = 7; for (const ch of id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296), G = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄ01010110<>/=*+#:VS1HOLO';
    const pal = S.color === 'bw' ? [S.theme === 'dark' ? '#ffffff' : '#000000'] : paper() ? ['#07857b', '#b8107f', '#5c2bd9', '#000000'] : ['#2ef28a', '#2ef28a', '#2ef2e0', '#ff2bd6', '#9b6bff'];
    const c = document.createElement('canvas'); c.width = 1200; c.height = 520; const g = c.getContext('2d');
    g.font = '22px "Share Tech Mono", Consolas, monospace'; g.textAlign = 'center';
    for (let x = 14; x < c.width; x += 30) {
      const col = pal[Math.floor(rnd() * pal.length)], len = 10 + Math.floor(rnd() * 14), y0 = Math.floor(rnd() * 8) * 22;
      for (let k = 0; k < len; k++) { g.globalAlpha = Math.max(.15, 1 - k / len); g.fillStyle = k === len - 1 ? '#ffffff' : col; if (S.color === 'bw' || paper()) g.fillStyle = col; g.fillText(G[Math.floor(rnd() * G.length)], x, y0 + k * 22); }
    }
    return c.toDataURL('image/png');
  }
  function titleUnit(src, pg, info) {
    const m = src.meta, chips = [];
    if (S.tagsTitle) shownTags(m.tags).slice(0, 12).forEach(t => chips.push(el('span', { class: 'hp-chip', text: t })));
    if (m.updated) chips.push(el('span', { class: 'hp-chip', text: (pg.draft ? 'edited ' : 'updated ') + m.updated }));
    if (m.author) chips.push(el('span', { class: 'hp-chip', text: 'by ' + m.author }));
    if (pg.draft) chips.push(el('span', { class: 'hp-chip on', text: 'draft' }));
    if (paper()) chips.push(el('span', { class: 'hp-chip on', text: 'Holopaper' }));
    return el('div', { class: 'hp-title' },
      el('div', { class: 'hp-sec-lbl', text: `${info.tab} / ${src.kind}` }),
      el('h1', { text: m.title || pg.slug }),
      m.subtitle ? el('p', { class: 'sub' }, inline(m.subtitle, { ...ctxBase, base: src.base })) : null,
      m.description && m.description !== m.subtitle ? el('p', { class: 'desc' }, inline(m.description, { ...ctxBase, base: src.base })) : null,
      el('div', { class: 'hp-bars' }, el('i'), el('i')),
      chips.length ? el('div', { class: 'hp-chips' }, ...chips) : null);
  }
  /** the first page of a collection */
  function coverUnit(set, srcs, info) {
    const tabs = [...new Set(srcs.map(x => x.pg.source))], chips = tabs.map(id => el('span', { class: 'hp-chip', text: `${tabOf(id)} · ${srcs.filter(x => x.pg.source === id).length}` }));
    if (S.tagsTitle && set.kind !== 'tag') info.tagList.slice(0, 12).forEach(t => chips.push(el('span', { class: 'hp-chip', text: t })));
    if (paper()) chips.push(el('span', { class: 'hp-chip on', text: 'Holopaper' }));
    const n = srcs.length, what = set.kind === 'all' ? `across ${tabs.length} tab${tabs.length === 1 ? '' : 's'}` : set.kind === 'tag' ? 'tagged ' + set.title
      : set.kind === 'label' ? `· ${set.cards} card${set.cards === 1 ? '' : 's'} labelled ${set.title.slice(2)}${S.labelOnly ? ' — only those cards' : ''}` : 'in this tab';
    const desc = set.kind === 'all' ? (reg.config.description || '') : set.desc || '';
    return el('div', { class: 'hp-title cover' },
      el('div', { class: 'hp-sec-lbl', text: `Viewscape One / ${set.label}` }),
      el('h1', { text: set.kind === 'all' ? (reg.config.name || 'Viewscape One') : set.title }),
      el('p', { class: 'sub', text: `${n} page${n === 1 ? '' : 's'} ${what}` }),
      desc ? el('p', { class: 'desc', text: desc }) : null,
      el('div', { class: 'hp-bars' }, el('i'), el('i')),
      chips.length ? el('div', { class: 'hp-chips' }, ...chips) : null);
  }
  let ctxBase = linkCtx();

  /* ======================= pagination ======================= */
  const PAT = [   // circles per page, in % of page width / height — like the reference, never the same twice in a row
    [['v', 58, 62, -11], ['t', 34, -19, 63], ['m', 38, 66, 80]],
    [['v', 52, 66, -14], ['t', 28, -14, 57], ['m', 33, 72, 84]],
    [['v', 44, -22, -8], ['m', 34, 78, 40], ['t', 44, 56, 86]]
  ];
  function sheetEl(i, info) {
    const p = PAT[i % PAT.length];
    return el('section', { class: 'hp-sheet' },
      S.deco ? el('div', { class: 'hp-bg' }, ...p.map(([c, w, x, y]) => el('i', { class: 'hp-circ ' + c, style: { width: w + '%', left: x + '%', top: y + '%' } })), el('i', { class: 'hp-gridz' }), el('i', { class: 'hp-scan' })) : null,
      el('i', { class: 'hp-edge' }), el('i', { class: 'hp-corner tl' }), el('i', { class: 'hp-corner tr' }), el('i', { class: 'hp-corner bl' }), el('i', { class: 'hp-corner br' }),
      el('header', { class: 'hp-head' }, el('span', { class: 'l', text: info.ident }), el('span', { class: 'r', text: info.edition })),
      el('div', { class: 'hp-flow' }),
      el('footer', { class: 'hp-foot' }, el('span', { text: info.footer }), el('span', { class: 'id', text: info.id }), el('span', { class: 'pg' })));
  }
  function paginate(stage, list, info) {
    stage.replaceChildren(); const sheets = [];
    const mk = () => { const s = sheetEl(sheets.length, info); stage.append(s); sheets.push(s); return s.querySelector('.hp-flow'); };
    let flow = mk();
    const over = () => flow.scrollHeight > flow.clientHeight + 1;
    const fresh = () => { const prev = flow; flow = mk(); const last = prev.lastElementChild; if (last && last.classList.contains('hp-keep') && prev.children.length > 1) flow.append(last); };
    const shrink = u => { const free = flow.clientHeight - (flow.scrollHeight - u.offsetHeight); if (u.offsetHeight > 0) u.style.zoom = Math.max(.3, Math.min(1, free / u.offsetHeight)).toFixed(3); };
    const atomsOf = u => u.classList.contains('hp-atoms') ? u : u.querySelector('.hp-atoms');
    const place = u => {
      if (u.classList.contains('hp-break') && !u._broke && flow.children.length) { u._broke = true; fresh(); }   // each page of a collection starts on a new sheet
      flow.append(u); if (!over()) return;
      const host = atomsOf(u);
      if (host && host.children.length > 1) {   // split: what fits stays, the rest continues on the next page
        const clone = u.cloneNode(true), ch = atomsOf(clone); clone.classList.add('cont'); ch.replaceChildren();
        while (over() && host.children.length > 1) ch.prepend(host.lastElementChild);
        const total = host.children.length + ch.children.length;
        if (!over() && total >= 3 && ch.children.length === 1) ch.prepend(host.lastElementChild);          // no widow: never carry a single line over
        if (!over() && !u._moved && total >= 3 && host.children.length === 1 && flow.children.length > 1) {   // no orphan: don't leave a single line behind
          while (ch.firstChild) host.append(ch.firstChild); u.remove(); u._moved = true; fresh(); return place(u);
        }
        if (over()) {
          if (flow.children.length > 1 && !u._moved) { while (ch.firstChild) host.append(ch.firstChild); u.remove(); u._moved = true; fresh(); return place(u); }
          shrink(u); if (!ch.children.length) return;
        }
        if (ch.children.length) { fresh(); place(clone); }
        return;
      }
      if (flow.children.length > 1 && !u._moved) { u.remove(); u._moved = true; fresh(); flow.append(u); if (!over()) return; }
      shrink(u);
    };
    list.forEach(place);
    return sheets;
  }

  /* ======================= build ======================= */
  let job = 0, pg = null, built = null;
  const stage = $('#hp-stage');
  let lastTags = [], lastLabels = [];
  /** a label collection can print just the cards that carry the label */
  function onlyLabelled(src, k) {
    const keep = b => b.type === 'cards' ? { ...b, items: (b.items || []).filter(it => VS.labels.of(it).some(l => LK(l) === k)) } : null;
    const secs = src.secs.map(s => ({ ...s, blocks: (s.blocks || []).map(keep).filter(b => b && b.items.length) })).filter(s => s.blocks.length);
    return { ...src, secs: secs.length ? secs : [{ blocks: [{ type: 'callout', tone: 'info', title: 'Labelled cards are inside', text: 'The cards with this label sit inside tabs or other blocks on this page — open it in Viewscape One.' }] }] };
  }
  async function build() {
    const my = ++job;
    if (!pg) { stage.replaceChildren(el('div', { class: 'hp-empty', text: 'Pick a page to print.' })); return; }
    status('rendering', true); window.__hpReady = false;   // the desktop app waits for this before printing
    const srcs = [], release = () => srcs.forEach(x => x.src.release && x.src.release());
    try {
      if (built && built.release) built.release();
      const items = pg.set ? pg.pages.filter(p => S.apps || p.meta.type !== 'custom') : [pg];
      for (const [i, p] of items.entries()) {
        if (pg.set) status(`reading ${i + 1} / ${items.length} · ${p.meta.title || p.slug}`, true);
        let s;
        try { s = await read(p); }
        catch (e) { if (!pg.set) throw e; s = { meta: p.meta, secs: [{ blocks: [{ type: 'callout', tone: 'warn', title: 'Could not read this page', text: e.message }] }], base: `${VS.pagesRoot}${p.ref}/`, kind: 'Page' }; }
        if (pg.set && pg.kind === 'label' && S.labelOnly) s = onlyLabelled(s, pg.key);
        srcs.push({ pg: p, src: s });
        if (my !== job) return release();
      }
      if (!srcs.length) throw new Error('nothing to print here — try with apps switched on');
      const one = pg.set ? null : srcs[0].src;
      const tagList = [...new Map(srcs.flatMap(x => x.src.meta.tags || []).map(x => [tagKey(x), String(x).trim()])).values()];
      const labelList = [...new Map(srcs.flatMap(x => VS.labels.inPage(x.src.secs)).map(l => [l.key, l.label])).values()];
      lastTags = tagList; lastLabels = labelList; drawTags();
      const shown = shownTags(tagList);
      const tab = pg.set ? (pg.kind === 'tab' ? pg.title : pg.label) : tabOf(pg.source);
      const id = `VS1-HP-${pg.set ? (pg.kind === 'all' ? 'ALL' : pg.ref) : pg.source + '-' + pg.slug}`.toUpperCase().replace(/[^A-Z0-9]+/g, '-').slice(0, 48);
      const info = {
        title: pg.set ? (pg.kind === 'all' ? 'Viewscape One — Everything' : pg.kind === 'tab' ? pg.title + ' tab' : pg.kind === 'label' ? 'Label ' + pg.title.slice(2) : 'Tag ' + pg.title) : (one.meta.title || pg.slug),
        author: pg.set ? [...new Set(srcs.map(x => x.src.meta.author || x.pg.source))].join(', ') : (one.meta.author || pg.source),
        date: today(), time: now(), ref: pg.ref, tab, mode: modeName(), id, url: pg.set ? VS.root + 'index.html' : appUrl(pg.ref), platform: 'Viewscape One',
        tags: shown.join(' · ') || '—', tagList: shown, count: String(srcs.length), labels: shownLabels(labelList).join(' · ') || '—', hasLabels: shownLabels(labelList).length > 0,
        ident: (S.ident || 'Viewscape One / Holo Print') + (paper() ? ' / Holopaper' : ''),
        edition: `${tab} // ${today()}`,
        footer: S.foot || ('Viewscape One · Holo Print' + (paper() ? ' · Holopaper' : ''))
      };
      const ctx = { ...linkCtx(), base: srcs[0].src.base, imgs: [], ci: 0 };
      ctxBase = ctx;
      const list = [pg.set ? coverUnit(pg, srcs, info) : titleUnit(one, pg, info)];
      const snap = S.snap && snapFor(pg.ref);
      if (snap) list.push(figure(snap.src, snap.caption || 'Holo Map', ctx));
      let toc = null;
      const row = (n, label, attr) => el('div', { class: 'hp-toc-r', ...attr }, el('span', { class: 'n', text: pad(n) }), el('span', { text: label }), el('span', { class: 'dots' }), el('span', { class: 'pg', text: '··' }));
      if (S.toc && pg.set && srcs.length >= 2) toc = panel('vio', 'Contents', null, srcs.map((x, i) => row(i + 1, (x.src.meta.title || x.pg.slug) + (pg.kind !== 'tab' ? ' · ' + tabOf(x.pg.source) : ''), { 'data-part': String(i) })));
      else if (S.toc && !pg.set) { const named = one.secs.filter(s => s.title); if (named.length >= 2) toc = panel('vio', 'Contents', null, named.map((s, i) => row(i + 1, s.title, { 'data-sec': '0.' + one.secs.indexOf(s) }))); }
      if (toc) list.push(toc);
      if (S.meta === 'start') list.push(metaUnit(info));
      for (const [pi, x] of srcs.entries()) {
        ctx.base = x.src.base;
        if (pg.set) { const t = titleUnit(x.src, x.pg, { ...info, tab: tabOf(x.pg.source) }); t.classList.add('part', 'hp-break'); t.dataset.part = String(pi); list.push(t); }
        let n = 0;
        for (const [i, s] of x.src.secs.entries()) {
          if (s.title) list.push(el('div', { class: 'hp-sec hp-keep', 'data-sec': pi + '.' + i }, el('span', { class: 'n', text: S.numbers ? `Section / ${pad(++n)}` : 'Section' }), el('h2', { text: s.title })));
          for (const b of s.blocks || []) list.push(...await units(b, ctx));
          if (my !== job) return release();
        }
      }
      if (paper() && ctx.refs.length) list.push(panel('mag', 'References', 'Links in this Holopaper', ctx.refs.map((r, i) => el('div', { class: 'hp-lrow' }, el('span', { class: 'hp-rn', text: `[${i + 1}]` }), el('span', { class: 't', text: r.title || shortUrl(r.url) }), el('span', { class: 'u', text: r.url })))));
      if (S.meta === 'end') list.push(metaUnit(info));
      // wait for pictures + fonts so the page breaks are measured on the real thing
      await Promise.all(ctx.imgs.map(im => im.complete ? 0 : new Promise(r => { im.addEventListener('load', r, { once: true }); im.addEventListener('error', () => { im.closest('.hp-fig, .cv, .th') && im.remove(); r(); }, { once: true }); setTimeout(r, 7000); })));
      try { await document.fonts.ready; } catch { }
      if (my !== job) return release();
      stage.className = `hp-doc ${S.theme}${S.color === 'bw' ? ' bw' : ''} size-${S.size}`;
      $('#hp-page-size').textContent = `@page { size: ${S.size === 'letter' ? 'letter' : 'A4'} portrait; margin: 0; }`;
      stage.style.zoom = 1;
      const sheets = paginate(stage, list.filter(Boolean), info);
      sheets.forEach((s, i) => { s.querySelector('.pg').textContent = `${pad(i + 1)} / ${pad(sheets.length)}`; });
      stage.querySelectorAll('[data-token="pages"]').forEach(t => { t.textContent = String(sheets.length); });
      if (toc) stage.querySelectorAll('.hp-toc-r').forEach(r => { const h = r.dataset.part != null ? stage.querySelector(`.hp-title.part[data-part="${r.dataset.part}"]`) : stage.querySelector(`.hp-sec[data-sec="${r.dataset.sec}"]`); const sh = h && h.closest('.hp-sheet'); r.querySelector('.pg').textContent = sh ? pad(sheets.indexOf(sh) + 1) : '··'; });
      built = { pages: sheets.length, docs: srcs.length, links: stage.querySelectorAll('a[href]').length + ctx.refs.length, refs: ctx.refs.length, pics: stage.querySelectorAll('.hp-sheet img').length, info, release, snap: !!snap };
      summary(); zoomFit(false); status(`${sheets.length} page${sheets.length === 1 ? '' : 's'} · ${modeName()}`);
      VS.status && VS.status.set && VS.status.set({ title: 'Holo Print', state: sheets.length + ' PAGES' });
      window.__hpReady = true;
    } catch (e) { release(); console.error(e); window.__hpReady = true; status('could not render: ' + e.message); stage.replaceChildren(el('div', { class: 'hp-empty', text: 'Could not render this — ' + e.message })); }
  }
  let bt; const rebuild = (ms = 180) => { window.__hpReady = false; clearTimeout(bt); bt = setTimeout(build, ms); };

  /* ======================= UI ======================= */
  const status = (t, busy) => { const s = $('#hp-st'); s.textContent = t; s.classList.toggle('busy', !!busy); };
  function summary() {
    const b = built || {};
    $('#hp-sum').replaceChildren(...[
      el('div', {}, el('b', { text: b.pages || '—' }), el('small', { text: 'pages' })),
      el('div', {}, el('b', { text: b.pics ?? '—' }), el('small', { text: 'pictures' })),
      el('div', {}, el('b', { text: b.links ?? '—' }), el('small', { text: paper() ? 'written links' : 'live links' })),
      el('div', {}, el('b', { text: S.size === 'letter' ? 'Letter' : 'A4' }), el('small', { text: modeName() })),
      b.docs > 1 ? el('div', { class: 'wide' }, el('b', { text: b.docs }), el('small', { text: 'pages of Viewscape One in this print' })) : null,
      paper() ? el('div', { class: 'holo', text: '◆ This print is a Holopaper — links and videos are written out and listed at the end, so they work from paper.' }) : null].filter(Boolean));
    $('#hp-hint').textContent = VS.desktop && VS.desktop.savePdf ? 'Save PDF writes the file directly.'
      : 'Save PDF opens the print panel — choose “Save as PDF” as the destination.' + (paper() ? ' This is a Holopaper: links are written out for reading on paper.' : ' Links stay clickable in the PDF.');
  }
  function syncUI() {
    $$('#hp-quick [data-preset]').forEach(b => b.classList.toggle('on', b.dataset.preset === preset()));
    $$('.hp-seg').forEach(s => s.querySelectorAll('button').forEach(b => b.classList.toggle('on', S[s.dataset.opt] === b.dataset.v)));
    $$('[data-chk]').forEach(c => { c.checked = !!S[c.dataset.chk]; });
    $('#hp-ident').value = S.ident || ''; $('#hp-foot').value = S.foot || '';
    $('#hp-snaprow').hidden = !(pg && snapFor(pg.ref)); $('#hp-appsrow').hidden = !(pg && pg.set); $('#hp-onlyrow').hidden = !(pg && pg.set && pg.kind === 'label');
    drawFields();
  }
  function set(patch, ms) { Object.assign(S, patch); persist(); syncUI(); summary(); rebuild(ms); }
  $$('#hp-quick [data-preset]').forEach(b => b.addEventListener('click', () => set({ ...PRESETS[b.dataset.preset] })));
  $$('.hp-seg').forEach(s => s.addEventListener('click', e => { const b = e.target.closest('button'); if (b) set({ [s.dataset.opt]: b.dataset.v }); }));
  $$('[data-chk]').forEach(c => c.addEventListener('change', () => set({ [c.dataset.chk]: c.checked })));
  $('#hp-ident').addEventListener('input', e => set({ ident: e.target.value }, 500));
  $('#hp-foot').addEventListener('input', e => set({ foot: e.target.value }, 500));
  function drawFields() {
    const box = $('#hp-mrows'); if (box.contains(document.activeElement)) return;   // don't redraw under the cursor
    box.replaceChildren(...S.fields.map((f, i) => el('div', { class: 'hp-mrow' },
      el('input', { value: f.k, placeholder: 'Field', 'aria-label': 'Field name', oninput: e => { S.fields[i].k = e.target.value; persist(); rebuild(500); } }),
      el('input', { value: f.v, placeholder: 'Value or {fill-in}', 'aria-label': 'Field value', oninput: e => { S.fields[i].v = e.target.value; persist(); rebuild(500); } }),
      el('button', { class: 'hp-x', type: 'button', title: 'Remove field', text: '×', onclick: () => { S.fields.splice(i, 1); persist(); drawFields(); rebuild(); } }))));
    if (!S.fields.length) box.append(el('p', { class: 'hp-tok', text: 'No fields — the block will only show the command line.' }));
  }
  /* tags: the ones on the page(s), each can be left out (remembered) */
  function drawTags() {
    const box = $('#hp-tags'), off = lastTags.filter(x => S.tagHide.includes(tagKey(x))).length, loff = lastLabels.filter(x => S.labelHide.includes(LK(x))).length;
    $('#hp-tagn').textContent = (lastTags.length ? `${lastTags.length - off}/${lastTags.length} tags` : 'no tags') + (lastLabels.length ? ` · ${lastLabels.length - loff}/${lastLabels.length} labels` : '');
    const chip = (x, list, key, lab) => el('button', { type: 'button', class: (S[list].includes(key(x)) ? 'off' : '') + (lab ? ' lab' : ''), 'aria-pressed': String(!S[list].includes(key(x))), title: (lab ? 'Card label' : 'Tag') + ' — show / leave out', text: x,
      onclick: () => { const k = key(x); S[list] = S[list].includes(k) ? S[list].filter(y => y !== k) : [...S[list], k]; persist(); drawTags(); rebuild(); } });
    box.replaceChildren(...lastTags.map(x => chip(x, 'tagHide', tagKey)));
    if (!lastTags.length) box.append(el('p', { class: 'hp-tok', text: 'This print has no tags.' }));
    const lb = $('#hp-labels'); lb.replaceChildren(...lastLabels.map(x => chip(x, 'labelHide', LK, true)));
    if (!lastLabels.length) lb.append(el('p', { class: 'hp-tok', text: 'No card labels in this print.' }));
  }
  $('#hp-tagall').onclick = () => { S.tagHide = S.tagHide.filter(k => !lastTags.some(x => tagKey(x) === k)); S.labelHide = S.labelHide.filter(k => !lastLabels.some(x => LK(x) === k)); persist(); drawTags(); rebuild(); };
  $('#hp-tagnone').onclick = () => { S.tagHide = [...new Set([...S.tagHide, ...lastTags.map(tagKey)])]; S.labelHide = [...new Set([...S.labelHide, ...lastLabels.map(LK)])]; persist(); drawTags(); rebuild(); };
  $('#hp-madd').onclick = () => { S.fields.push({ k: 'Field', v: '' }); persist(); drawFields(); const r = $('#hp-mrows').lastElementChild; r && r.querySelector('input').select(); if (S.meta === 'off') set({ meta: 'end' }); };
  $('#hp-mreset').onclick = () => { S.fields = FIELDS(); persist(); drawFields(); rebuild(); };
  $$('.hp-tok code').forEach(c => c.addEventListener('click', () => { const a = document.activeElement; if (a && a.closest && a.closest('.hp-mrow')) { a.setRangeText(c.textContent, a.selectionStart, a.selectionEnd, 'end'); a.dispatchEvent(new Event('input')); } else navigator.clipboard && navigator.clipboard.writeText(c.textContent); }));

  /* zoom */
  let zoom = 1, fitted = true;
  const sheetPx = () => (S.size === 'letter' ? 215.9 : 210) * 96 / 25.4;
  function applyZoom() { stage.style.zoom = zoom.toFixed(3); $('#hp-zl').textContent = Math.round(zoom * 100) + '%'; }
  function zoomFit(force = true) { if (!force && !fitted) return applyZoom(); fitted = true; const w = $('#hp-view').clientWidth - 64; zoom = Math.max(.3, Math.min(1.25, w / sheetPx())); applyZoom(); }
  $('#hp-zin').onclick = () => { fitted = false; zoom = Math.min(2, zoom + .1); applyZoom(); };
  $('#hp-zout').onclick = () => { fitted = false; zoom = Math.max(.25, zoom - .1); applyZoom(); };
  $('#hp-zfit').onclick = () => zoomFit(true);
  addEventListener('resize', () => fitted && zoomFit(true));

  /* page picker */
  function fillPicker() {
    const sel = $('#hp-page'); sel.replaceChildren(el('option', { value: '', text: '— pick a page —' }));
    const tags = [...new Set(reg.pages.filter(p => !p.hidden).flatMap(p => (p.meta.tags || []).map(tagKey)))].sort();
    sel.append(el('optgroup', { label: 'Collections' }, el('option', { value: '*', text: '◆ Everything — all of Viewscape One' }),
      ...reg.config.sources.filter(s => resolveTarget('tab:' + s.id)).map(s => el('option', { value: 'tab:' + s.id, text: `▣ ${s.label || s.id} — whole tab` })),
      ...tags.map(k => el('option', { value: 'tag:' + k, text: `# ${k} — every page tagged` })),
      ...[...new Map(reg.pages.filter(p => !p.hidden).flatMap(p => VS.labels.ofPage(p)).map(l => [l.key, l.label])).entries()].sort((a, b) => a[0].localeCompare(b[0]))
        .map(([k, l]) => el('option', { value: 'label:' + k, text: `◇ ${l} — pages with cards labelled` }))));
    reg.config.sources.forEach(s => {
      const ps = reg.pages.filter(p => p.source === s.id && !p.hidden && p.ref !== 'holo/print'); if (!ps.length) return;
      sel.append(el('optgroup', { label: s.label || s.id }, ...ps.map(p => el('option', { value: p.ref, text: (p.meta.title || p.slug) + (p.draft ? '  · draft' : p.meta.type === 'custom' ? '  · app' : '') }))));
    });
    sel.value = pg ? pg.ref : '';
  }
  $('#hp-page').addEventListener('change', e => choose(e.target.value));
  function choose(ref) {
    pg = resolveTarget(ref); S.lastRef = pg ? pg.ref : S.lastRef; persist(); cache.clear(); syncUI();
    $('#hp-page').value = pg ? pg.ref : '';
    if (!VS.nav.embedded) history.replaceState(null, '', pg ? '#ref=' + pg.ref : '#');
    build();
  }

  /* save / print */
  const fileName = () => `${(built && built.info.title || 'viewscape').replace(/[^\p{L}\p{N} _.-]+/gu, '').trim().replace(/\s+/g, ' ') || 'viewscape'}${paper() ? ' (Holopaper)' : ''}.pdf`;
  async function save(physical) {
    if (!built) return VS.fx.toast('Nothing to print yet', 'zap');
    if (!physical && VS.desktop && VS.desktop.savePdf) {   // the desktop app renders #ref=… again in a hidden window
      status('saving PDF', true);
      try { const r = await VS.desktop.savePdf({ name: fileName(), size: S.size, ref: pg.ref }); status(r && r.path ? 'saved · ' + r.path : 'not saved'); if (r && r.path) VS.fx.toast('PDF saved', 'download'); }
      catch (e) { status('could not save: ' + e.message); }
      return;
    }
    const t = document.title; document.title = fileName().replace(/\.pdf$/, '');
    const z = stage.style.zoom; stage.style.zoom = 1;
    window.print();
    setTimeout(() => { document.title = t; stage.style.zoom = z; }, 500);
  }
  $('#hp-save').onclick = () => save(false);
  $('#hp-print').onclick = () => save(true);
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'p') { e.preventDefault(); save(false); } });

  /* wheel */
  VS.wheel.create({ title: 'Holo Print', slots: [
    { id: 'home', label: 'Home', icon: 'home', hint: 'back to field', onSelect: () => VS.nav.home() },
    { id: 'page', label: 'Page', icon: 'book', hint: () => pg ? pg.meta.title : 'pick one', onSelect: () => $('#hp-page').focus() },
    { id: 'dark', label: 'Dark', icon: 'eye', hint: 'default · digital', onSelect: () => set({ ...PRESETS.dark }) },
    { id: 'simple', label: 'Simple', icon: 'print', hint: 'Holopaper · b&w', onSelect: () => set({ ...PRESETS.simple }) },
    { id: 'save', label: 'Save PDF', icon: 'download', hint: () => built ? built.pages + ' pages' : '—', onSelect: () => save(false) },
    { id: 'open', label: 'Open page', icon: 'next', hint: () => pg ? (pg.set ? pg.title : pg.ref) : '—', onSelect: () => pg && (pg.set ? VS.nav.open('holo/map', 'focus=' + mapFocus(pg)) : VS.nav.open(pg.ref)) },
    { id: 'map', label: 'Map', icon: 'cube', hint: 'select it on the Holo Map', onSelect: () => VS.nav.open('holo/map', pg ? 'focus=' + mapFocus(pg) : '') },
    VS.wheel.display()
  ] });

  /* ======================= boot ======================= */
  addEventListener('hashchange', () => { const r = new URLSearchParams(location.hash.slice(1)).get('ref'); if (r && (!pg || r !== pg.ref)) choose(r); });
  addEventListener('storage', e => {
    if (e.key === SNAP && pg && snapFor(pg.ref)) { syncUI(); rebuild(300); }
    if (e.key === 'vs.drafts' && pg && (pg.draft || pg.set)) { VS.registry.reset(); VS.registry().then(r => { reg = r; pg = resolveTarget(pg.ref); fillPicker(); rebuild(400); }); }
  });
  (async () => {
    syncUI(); summary();
    try { reg = await VS.registry(); } catch (e) { stage.replaceChildren(el('div', { class: 'hp-empty', text: 'Serve over http(s) — ' + e.message })); return; }
    const want = new URLSearchParams(location.hash.slice(1)).get('ref');
    pg = resolveTarget(want) || resolveTarget(S.lastRef) || reg.pages.find(p => !p.hidden && p.source !== 'system' && p.source !== 'holo') || null;
    fillPicker(); syncUI(); build();
    if (VS.nav.embedded) parent.postMessage({ vs: 'ready', title: 'Holo Print' }, '*');
  })();
})();
