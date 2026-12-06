/*!
 * Viewscape One — vs.page.js
 * Boots a page: loads page.json → renders hero + sections + blocks, mounts ambience, loader and the wheel.
 *
 *  Data page   : <body data-vs-page>          (page.json drives everything)
 *  Custom page : <body data-vs-page data-vs-mode="custom">  (your own HTML/CSS/JS; gets wheel + ambience)
 *  Manual      : VS.mount({ title, accent, wheel:{extras:[…]} })
 */
(function () {
  'use strict';
  const VS = window.VS, { el, esc, icon, $ } = VS;
  const base = new URL('./', location.href).href;
  const P = VS.page = { base };

  /* ---------- hover-to-view (vs.peek.js) on every page that loads vs.page.js; ?peek=1 = shown inside a preview ---------- */
  if (new URLSearchParams(location.search).has('peek')) document.documentElement.classList.add('vs-peek');
  VS.use = VS.use || (name => (VS._use ||= {})[name] ||= new Promise((res, rej) => document.head.append(el('script', { src: VS.root + 'assets/js/' + name, onload: res, onerror: rej }))));
  VS.ready(() => { if (!document.documentElement.classList.contains('vs-peek')) VS.use('vs.peek.js').catch(() => { }); });

  /* ---------- Ctrl/⌘+P anywhere → Holo Print for what you are looking at (Shift keeps the browser's own print) ---------- */
  document.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'p') return;
    const h = document.documentElement; if (h.classList.contains('vs-holo-print') || h.classList.contains('vs-peek')) return;
    e.preventDefault();
    const ref = (VS.home && VS.home.current && VS.home.current()) || P.ref || refFromUrl();
    VS.nav.open('holo/print', ref ? 'ref=' + ref : '');
  });

  /* ---------- wheel helpers shared with home ---------- */
  const cyc = (k, o) => () => VS.prefs.set(k, o[(o.indexOf(VS.prefs.get(k)) + 1) % o.length]);
  VS.wheel.display = () => ({
    id: 'display', label: 'Display', icon: 'eye', hint: 'fx · perf · orb', children: [
      { id: 'fx', label: 'Particles', icon: 'sparkle', keepOpen: true, hint: () => VS.prefs.get('fx') ? 'ON' : 'OFF', onSelect: () => VS.prefs.toggle('fx') },
      { id: 'scan', label: 'Scanlines', icon: 'wave', keepOpen: true, hint: () => VS.prefs.get('scan') ? 'ON' : 'OFF', onSelect: () => VS.prefs.toggle('scan') },
      { id: 'motion', label: 'Motion', icon: 'zap', keepOpen: true, hint: () => VS.prefs.get('motion') ? 'ON' : 'OFF', onSelect: () => VS.prefs.toggle('motion') },
      { id: 'perf', label: 'Performance', icon: 'cube', keepOpen: true, hint: () => VS.prefs.get('perf') + (VS.perf && VS.perf.level === 'lite' ? ' · lite' : ''), onSelect: cyc('perf', ['auto', 'high', 'lite']) },
      { id: 'wy', label: 'Orb height', icon: 'top', keepOpen: true, hint: () => VS.prefs.get('wheelY'), onSelect: cyc('wheelY', ['mid', 'low', 'high']) },
      { id: 'hap', label: 'Haptics', icon: 'wave', keepOpen: true, hint: () => VS.prefs.get('haptic') ? 'ON' : 'OFF', onSelect: () => VS.prefs.toggle('haptic') },
      { id: 'peek', label: 'Hover view', icon: 'eye', keepOpen: true, hint: () => VS.prefs.get('peek') ? 'ON' : 'OFF', onSelect: () => VS.prefs.toggle('peek') },
      { id: 'peekLive', label: 'Live window', icon: 'columns', keepOpen: true, hint: () => VS.prefs.get('peekLive') ? 'ON' : 'OFF', onSelect: () => VS.prefs.toggle('peekLive') },
      VS.wakeSupported ? { id: 'awake', label: 'Stay awake', icon: 'eye', keepOpen: true, hint: () => VS.prefs.get('awake') ? 'ON' : 'OFF', onSelect: () => VS.prefs.toggle('awake') } : null
    ].filter(Boolean)
  });
  VS.wheel.accentSlot = () => ({ id: 'accent', label: 'Colour', icon: 'palette', keepOpen: true, hint: () => VS.accent.get(), onSelect: () => VS.accent.cycle() });

  /* ---------- loader overlay ---------- */
  function loader(title) {
    const o = el('div', { class: 'vs-boot mini' },
      el('div', { class: 'vs-boot-core' }, el('div', { class: 'vs-boot-logo', html: '<span class="vs-glitch" data-text="VIEWSCAPE">VIEWSCAPE</span><b>ONE</b>' }),
        el('div', { class: 'vs-boot-sub', text: title ? 'loading · ' + title : 'loading' }), el('div', { class: 'vs-bar' }, el('i'))));
    document.body.append(o);
    const bar = o.querySelector('.vs-bar i'); let v = 0;
    const t = setInterval(() => { v += (1 - v) * .12; bar.style.transform = `scaleX(${v})`; }, 60);
    return async () => { clearInterval(t); bar.style.transform = 'scaleX(1)'; await VS.sleep(220); o.classList.add('out'); setTimeout(() => o.remove(), 700); };
  }

  function fail(err, url) {
    const file = location.protocol === 'file:';
    document.body.append(el('main', { class: 'vs-wrap' }, el('div', { class: 'vs-callout vs-tone-hot' },
      el('span', { class: 'ic', html: icon('zap', 20) }), el('div', {},
        el('b', { text: file ? 'Open this through a web server' : 'Could not load this page' }),
        el('p', { html: file ? 'Browsers block <code>fetch()</code> on <code>file://</code>. Run <code>node tools/vs.mjs serve</code> (or <code>python3 -m http.server</code>) in the project folder, or just push to GitHub Pages.' : esc(err.message) + '<br><small>' + esc(url || '') + '</small>' })))));
  }

  /* ---------- wheel construction ---------- */
  function buildWheel(meta, sections, ctx) {
    const extras = (meta.wheel && meta.wheel.extras || []).map(x => ({ id: x.id || x.label, label: x.label, icon: x.icon || 'star', hint: x.hint, onSelect: () => VS.wheel.runAction(x.action, { base }) }));
    const secSlots = [{ id: 'top', label: 'Top', icon: 'top', onSelect: () => scrollTo({ top: 0, behavior: 'smooth' }) },
      ...sections.map(s => ({ id: s.id, label: s.label, icon: s.icon || 'dot', onSelect: () => { const n = document.getElementById(s.id); n && n.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }))];
    const exportZip = () => (VS.holo && VS.holo.exportZip ? Promise.resolve() : VS.use('vs.holo.js')).then(() => VS.holo.exportZip(ctx.ref)).catch(e => VS.fx.toast('Could not export: ' + (e && e.message || 'load failed'), 'zap'));
    // every page and draft: Print · Map · Export zip on the first ring; a page's own actions sit with its sections
    const slots = [
      { id: 'home', label: 'Home', icon: 'home', hint: 'back to field', onSelect: () => VS.nav.home() },
      extras.length ? { id: 'extras', label: meta.wheel.label || 'Page', icon: 'star', hint: extras.length + ' actions · sections', children: [...extras, ...secSlots] }
        : { id: 'sections', label: 'Sections', icon: 'list', hint: sections.length ? sections.length + ' sections' : 'jump', children: secSlots.length > 1 ? secSlots : null, onSelect: () => scrollTo({ top: 0, behavior: 'smooth' }) },
      { id: 'prev', label: 'Previous', icon: 'prev', hint: '—', onSelect: () => { } },
      { id: 'next', label: 'Next', icon: 'next', hint: '—', onSelect: () => { } },
      { id: 'print', label: 'Print', icon: 'print', hint: 'PDF · Holo Print', onSelect: () => VS.nav.open('holo/print', ctx.ref ? 'ref=' + ctx.ref : '') },
      { id: 'map', label: 'Map', icon: 'cube', hint: 'select it on the Holo Map', onSelect: () => VS.nav.open('holo/map', ctx.ref ? 'focus=' + ctx.ref : '') },
      { id: 'zip', label: 'Export zip', icon: 'download', hint: VS.desktop ? 'share this page' : 'page folder · zip', onSelect: () => ctx.ref ? exportZip() : VS.fx.toast('Nothing to export here', 'zap') },
      {
        id: 'window', label: 'Window', icon: 'columns', hint: () => (VS.win && VS.win.count() > 1 ? VS.win.count() + ' windows' : 'split · pop · display'), children: [
          { id: 'fs', label: 'Fullscreen', icon: 'expand', hint: 'key F', onSelect: () => VS.full.toggle() },
          VS.nav.embedded ? { id: 'split', label: 'Split view', icon: 'columns', hint: 'open beside', onSelect: () => parent.postMessage({ vs: 'split' }, '*') } : null,
          { id: 'pop', label: 'Pop out', icon: 'external', hint: 'new window', onSelect: () => VS.win.popout(ctx.ref) },
          { id: 'cast', label: 'Cast', icon: 'cast', hint: 'to other window', onSelect: () => VS.win.cast(ctx.ref) },
          VS.wheel.accentSlot(),
          { id: 'copy', label: 'Copy link', icon: 'copy', onSelect: () => { navigator.clipboard && navigator.clipboard.writeText(ctx.ref ? VS.root + 'index.html#/' + ctx.ref : location.href); VS.fx.toast('Link copied', 'link'); } },
          VS.wheel.display()
        ].filter(Boolean)
      }
    ];
    const w = VS.wheel.create({ title: meta.title || 'Viewscape', slots });
    // prev / next from registry (lazy)
    VS.registry().then(reg => {
      const list = reg.pages.filter(p => !p.hidden); const i = list.findIndex(p => p.ref === ctx.ref);
      if (i < 0) return;
      const pv = list[(i - 1 + list.length) % list.length], nx = list[(i + 1) % list.length];
      slots[2] = { id: 'prev', label: 'Previous', icon: 'prev', hint: pv.meta.title, onSelect: () => VS.nav.open(pv.ref) };
      slots[3] = { id: 'next', label: 'Next', icon: 'next', hint: nx.meta.title, onSelect: () => VS.nav.open(nx.ref) };
      w.setSlots(slots); ctx.pager && ctx.pager(pv, nx, list.length);
    }).catch(() => { });
    return w;
  }

  /* ---------- derive ref (source/slug) from the URL ---------- */
  function refFromUrl() { const m = location.pathname.match(/\/pages\/([a-z0-9-]+)\/([a-z0-9-]+)\//); return m ? m[1] + '/' + m[2] : null; }

  /* ---------- main boot ---------- */
  P.boot = async function (opts = {}) {
    const html = document.documentElement, body = document.body;
    const custom = opts.custom ?? body.dataset.vsMode === 'custom';
    html.classList.add('vs-page'); if (VS.nav.embedded) html.classList.add('vs-embedded');
    const ref = opts.ref || refFromUrl(); const ctx = { ref }; P.ref = ref;
    const jsonUrl = VS.resolve(base, body.dataset.vsJson || 'page.json');
    let meta = opts.meta || {};
    const done = VS.nav.embedded ? async () => { } : loader(document.title.split('·')[0].trim());
    if (!opts.meta) { try { meta = await VS.fetchJSON(jsonUrl, { cache: false }); } catch (e) { if (!custom) { await done(); return fail(e, jsonUrl); } } }
    VS.fx.ambient(body, { particles: true });
    VS.status && VS.status.mount({ title: meta.title || document.title.split('·')[0].trim(), state: '' });
    VS.accent.set(meta.accent || body.dataset.vsAccent || 'magenta');
    document.title = (meta.title || document.title || 'Page') + ' · Viewscape One';
    const lb = VS.fx.loadbar(); lb.start();

    let sections = [];
    if (!custom) {
      const app = $('#vs-app') || body.appendChild(el('main', { id: 'vs-app' }));
      app.classList.add('vs-wrap');
      VS.status && VS.status.mount({ title: meta.title, state: '' });
      // hero
      if (meta.hero !== false) {
        const cover = meta.cover ? (/\.(mp4|webm)$/i.test(meta.cover) ? el('video', { src: VS.resolve(base, meta.cover), autoplay: '', muted: '', loop: '', playsinline: '' }) : el('img', { src: VS.resolve(base, meta.cover), alt: '' })) : null;
        if (cover && cover.tagName === 'VIDEO') cover.muted = true;
        app.append(el('header', { class: 'vs-pagehero' }, cover ? el('div', { class: 'cover' }, cover) : null,
          el('div', { class: 'in' },
            el('div', { class: 'vs-eyebrow', html: `${meta.icon && !VS.icons.includes(meta.icon) ? esc(meta.icon) + ' ' : '✦ '}${esc(meta.eyebrow || (ref ? ref.split('/')[0] : 'data page'))}` }),
            el('h1', { class: 'vs-title', 'data-text': meta.title }, meta.title || 'Untitled'),
            meta.subtitle ? el('p', { class: 'vs-sub', html: VS.md.inline(meta.subtitle, { base }) }) : null,
            meta.description ? el('p', { class: 'vs-desc', html: VS.md.inline(meta.description, { base }) }) : null,
            el('div', { class: 'vs-meta' },
              ...(meta.tags || []).map(t => el('span', { class: 'vs-tag', text: t })),
              meta.updated ? el('span', { class: 'vs-chip static', html: icon('zap', 14) + 'updated ' + esc(meta.updated) }) : null,
              meta.author ? el('span', { class: 'vs-chip static', html: icon(meta.author === 'system' ? 'settings' : 'user', 14) + esc(meta.author) }) : null))));
      }
      // sections
      const secs = meta.sections || (meta.blocks ? [{ id: 'main', blocks: meta.blocks }] : []);
      await Promise.all(secs.map(async (s, i) => {
        const id = 'sec-' + (s.id || i + 1);
        const sec = el('section', { class: 'vs-section', id });
        if (s.title) sec.append(el('header', { class: 'vs-sechead', 'data-reveal': '' }, el('span', { class: 'idx', text: String(i + 1).padStart(2, '0') }), el('div', {}, el('h2', { text: s.title }), s.description ? el('p', { html: VS.md.inline(s.description, { base }) }) : null)));
        const inner = el('div', { class: 'vs-secbody' }); sec.append(inner);
        s._node = sec; s._inner = inner;
        sections[i] = { id, label: s.title || 'Section ' + (i + 1), icon: s.icon };
      }));
      secs.forEach(s => app.append(s._node));
      await Promise.all(secs.map(s => VS.blocks.render(s.blocks || [], s._inner, { base })));
      VS.fx.reveal(app, '.vs-sechead,.vs-pagehero');
      // pager (filled when registry arrives)
      const pager = el('footer', { class: 'vs-pager' }); app.append(pager, el('div', { class: 'vs-foot', html: '<span>◈ VIEWSCAPE ONE</span><span>' + esc(meta.footer || 'holographic data framework') + '</span>' }));
      ctx.pager = (pv, nx, n) => { if (n < 2) return; [['prev', pv], ['next', nx]].forEach(([d, p]) => pager.append(el('a', { class: 'vs-card vs-card-link ' + d, href: VS.pageUrl(p.ref), 'data-vs-page': p.ref, html: `<span class="dir">${d === 'prev' ? '◂ previous' : 'next ▸'}</span><b>${esc(p.meta.title)}</b><small>${esc(p.meta.subtitle || p.meta.description || '')}</small>` }))); };
    } else {
      // custom page: discover [data-vs-section]
      $$('[data-vs-section]').forEach((n, i) => { n.id = n.id || 'cs-' + i; sections.push({ id: n.id, label: n.dataset.vsSection || n.textContent.trim().slice(0, 18), icon: n.dataset.vsIcon }); });
      VS.fx.reveal(document, '[data-reveal]');
    }

    const wheel = buildWheel(meta, sections, ctx); P.wheel = wheel;
    // scroll progress
    const sp = el('div', { class: 'vs-scrollbar' }, el('i')); body.append(sp);
    const upd = () => { const h = document.documentElement; const m = h.scrollHeight - h.clientHeight; sp.firstChild.style.transform = `scaleX(${m > 0 ? h.scrollTop / m : 0})`; };
    addEventListener('scroll', upd, { passive: true }); upd();
    lb.done(); await done();
    if (location.hash && document.querySelector(location.hash)) document.querySelector(location.hash).scrollIntoView();
    if (VS.nav.embedded) parent.postMessage({ vs: 'ready', ref, title: meta.title, accent: VS.accent.get() }, '*');
    VS.emit('page:ready', { meta, sections });
    return { meta, wheel };
  };
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* manual mount for fully custom pages */
  VS.mount = opts => P.boot({ custom: true, meta: opts || {} });

  VS.ready(() => { if (document.body.hasAttribute('data-vs-page')) P.boot(); });
})();
