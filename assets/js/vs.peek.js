/*!
 * Viewscape One — vs.peek.js  ·  hover to view
 * Hover (mouse), focus (keyboard) or long-press (touch) anything that points at a page — field tiles, [[links]],
 * link/card blocks, the pager, graph nodes — and a holographic preview opens beside it: title, tab, what's inside,
 * and a live mini window of the page. External links get a link card (site, kind, address).
 *   VS.peek.show({ ref } | { url }, rect)   VS.peek.hide()   — for canvases (graph) that have no DOM targets
 * Loaded automatically by vs.page.js. Display wheel → "Hover view" / "Live window" switch it.
 */
(function () {
  'use strict';
  const VS = window.VS; if (!VS || VS.peek) return;
  const { el, esc, icon } = VS, html = document.documentElement;
  const P = VS.peek = {};
  const DELAY = 360, LINGER = 240;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const enabled = () => VS.prefs.get('peek') !== false && !html.classList.contains('vs-peek');
  const liveOk = () => VS.prefs.get('peekLive') !== false && !html.classList.contains('vs-lite') && innerWidth >= 560;
  const ACC = { magenta: '#ff2bd6', red: '#ff2a55', violet: '#9b6bff', turquoise: '#2ef2e0', sky: '#9fd8ff', mint: '#a8ffd0' };

  let card = null, showT = 0, hideT = 0, key = null, viaTouch = false, swallowClick = false;
  let regP = null; const reg = () => regP ||= VS.registry().catch(() => null);
  VS.on && VS.on('drafts', () => { regP = null; });

  /* ---------- what is under the pointer? ---------- */
  const SEL = '[data-peek-ref],[data-peek-url],a[data-vs-page],.vs-tile[data-ref],a[href^="http"]';
  function targetOf(node) {
    if (!node || !node.closest || node.closest('.vs-peekcard,.vs-wheel,.vs-status,.vs-palette')) return null;
    const n = node.closest(SEL); if (!n) return null;
    const ref = n.dataset.peekRef || n.dataset.vsPage || n.dataset.ref;
    if (ref && /^[a-z0-9-]+\/[a-z0-9-]+$/.test(ref)) return { n, ref };
    const url = n.dataset.peekUrl || (n.tagName === 'A' && /^https?:/i.test(n.getAttribute('href') || '') ? n.href : null);
    if (url && !url.startsWith(location.origin)) return { n, url };
    return null;
  }

  /* ---------- card ---------- */
  function ensureCard() {
    if (card) return card;
    card = el('div', { class: 'vs-peekcard', role: 'tooltip', 'aria-live': 'polite' });
    card.addEventListener('pointerenter', () => clearTimeout(hideT));
    card.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') scheduleHide(); });
    card.addEventListener('click', e => { if (e.target.closest('[data-pk-close]')) return P.hide(); const go = card._go; if (go) { P.hide(); go(); } });
    document.body.append(card);
    return card;
  }
  function place(rect) {
    const c = card, vw = innerWidth, vh = innerHeight, w = c.offsetWidth, h = c.offsetHeight, gap = 18;
    let x = rect.right + gap, y = rect.top;
    if (x + w > vw - 8) x = rect.left - w - gap;                         // flip to the left
    if (x < 8) { x = Math.min(Math.max(8, rect.left + rect.width / 2 - w / 2), vw - w - 8); y = rect.bottom + gap; if (y + h > vh - 8) y = rect.top - h - gap; }
    y = Math.min(Math.max(8, y), vh - h - 8);
    c.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }
  const kindOfUrl = u => {
    const s = u.toLowerCase().split(/[?#]/)[0];
    if (/youtu\.be\/|youtube\.com\/|vimeo\.com\//.test(u)) return ['video', 'film', '#ff2a55'];
    if (/\.(mp4|webm|mov|m4v)$/.test(s)) return ['video', 'film', '#ff2a55'];
    if (/\.(jpe?g|png|gif|webp|svg|avif)$/.test(s)) return ['image', 'eye', '#a8ffd0'];
    if (/\.pdf$/.test(s)) return ['pdf', 'book', '#ffd37a'];
    if (/\.(mp3|wav|ogg|m4a)$/.test(s)) return ['audio', 'wave', '#9b6bff'];
    if (/github\.com/.test(u)) return ['code', 'github', '#9b6bff'];
    return ['web', 'external', '#9fd8ff'];
  };
  function countBlocks(blocks, acc) {
    (blocks || []).forEach(b => {
      if (!b || typeof b !== 'object') { acc.blocks++; return; }
      acc.blocks++;
      const s = JSON.stringify(b); (s.match(/\[\[[a-z0-9-]+\/[a-z0-9-]+/g) || []).forEach(() => acc.links++); (s.match(/"page":"[a-z0-9-]+\/[a-z0-9-]+"/g) || []).forEach(() => acc.links++);
      if (/^(image|gallery|video|audio|embed|file)$/.test(b.type)) acc.media++;
      (b.items || []).forEach(i => i && i.blocks && countBlocks(i.blocks, acc)); (b.columns || []).forEach(c => countBlocks(c.blocks, acc));
    });
    return acc;
  }

  async function fill(t) {
    const c = ensureCard();
    c._go = null; c.classList.toggle('touch', viaTouch);
    const closeBtn = viaTouch ? el('button', { class: 'pk-x', 'data-pk-close': '', 'aria-label': 'Close preview', html: icon('close', 16) }) : null;
    if (t.url) {
      const [kind, ic, col] = kindOfUrl(t.url); let host = t.url; try { host = new URL(t.url).hostname.replace(/^www\./, ''); } catch { }
      const yt = t.url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{6,})/);
      const thumb = kind === 'image' ? t.url : yt ? `https://i.ytimg.com/vi/${yt[1]}/mqdefault.jpg` : null;
      c.style.setProperty('--pk', col); c.dataset.kind = 'url';
      c.replaceChildren(corners(), closeBtn || '',
        el('div', { class: 'pk-head' }, el('span', { class: 'pk-hex', html: icon(ic, 22) }), el('div', { class: 'pk-ttl' }, el('small', { text: kind + ' · external' }), el('b', { text: host }))),
        thumb && liveOk() ? el('div', { class: 'pk-thumb' }, el('img', { src: thumb, alt: '', referrerpolicy: 'no-referrer' })) : '',
        el('p', { class: 'pk-url', text: t.url }),
        el('div', { class: 'pk-foot' }, el('span', { html: icon('external', 13) + ' opens in a new tab' })));
      c._go = () => window.open(t.url, '_blank', 'noopener');
      return;
    }
    const r = await reg(); if (key !== keyOf(t)) return;
    const pg = r && r.pages.find(p => p.ref === t.ref);
    const m = (pg && pg.meta) || { title: t.ref.split('/')[1] }, src = r && r.config.sources.find(s => s.id === (pg ? pg.source : t.ref.split('/')[0]));
    const col = ACC[m.accent] || ACC[(src || {}).accent] || ACC.magenta;
    c.style.setProperty('--pk', col); c.dataset.kind = pg && pg.draft ? 'draft' : 'page';
    const stats = el('div', { class: 'pk-stats' }, el('span', { class: 'pk-dim', text: 'scanning…' }));
    const iconHtml = m.icon && VS.icons.includes(m.icon) ? icon(m.icon, 22) : `<span>${esc(m.icon || '✦')}</span>`;
    const liveBox = pg && liveOk() ? el('div', { class: 'pk-live' }, el('span', { class: 'pk-load', text: 'linking…' })) : null;
    c.replaceChildren(corners(), closeBtn || '',
      el('div', { class: 'pk-head' }, el('span', { class: 'pk-hex', html: iconHtml }),
        el('div', { class: 'pk-ttl' }, el('small', { text: `${(src && src.label) || t.ref.split('/')[0]}${pg && pg.draft ? ' · draft' : m.type === 'custom' ? ' · app' : ''}` }), el('b', { text: m.title || t.ref }))),
      liveBox || '',
      m.subtitle || m.description ? el('p', { class: 'pk-sub', text: m.subtitle || m.description }) : '',
      stats,
      (m.tags || []).length ? el('div', { class: 'pk-tags' }, ...m.tags.slice(0, 4).map(x => el('span', { class: 'vs-tag', text: x }))) : '',
      el('div', { class: 'pk-foot' }, el('span', { html: icon('next', 13) + (viaTouch ? ' tap to open' : ' click to open') }), el('span', { class: 'pk-ref', text: t.ref })));
    c._go = () => VS.nav.open(t.ref);
    if (!pg) { stats.replaceChildren(el('span', { class: 'pk-dim', text: 'page not found' })); return; }
    // live mini window
    if (liveBox) {
      const base = pg.url || `${VS.pagesRoot}${pg.ref}/${pg.entry}`;
      const f = el('iframe', { class: 'pk-frame', tabindex: '-1', 'aria-hidden': 'true', loading: 'eager', src: base + (base.includes('?') ? '&' : '?') + 'lite=1&peek=1' });
      f.addEventListener('load', () => liveBox.classList.add('on'), { once: true });
      liveBox.prepend(f);
    }
    // what's inside
    let info;
    if (pg.draft) { const d = VS.drafts.get(pg.draftId); info = d ? { blocks: d.blocks.length, media: d.blocks.filter(b => b.kind === 'media').length, links: JSON.stringify(d.blocks).split('[[').length - 1, sections: d.blocks.filter(b => b.kind === 'heading').length } : null; }
    else if (m.type !== 'custom') { try { const j = await VS.fetchJSON(`${VS.pagesRoot}${pg.ref}/page.json`); const secs = j.sections || [{ blocks: j.blocks }]; info = countBlocks(secs.flatMap(s => s.blocks || []), { blocks: 0, links: 0, media: 0 }); info.sections = (j.sections || []).length; } catch { } }
    if (key !== keyOf(t)) return;
    const bits = info ? [[info.sections, 'section'], [info.blocks, 'block'], [info.links, 'link'], [info.media, 'media']].filter(([n]) => n).map(([n, w]) => `${n} ${w}${n > 1 && w !== 'media' ? 's' : ''}`) : [m.type === 'custom' ? 'interactive app' : ''];
    stats.replaceChildren(...bits.filter(Boolean).map(b => el('span', { text: b })), m.updated ? el('span', { class: 'pk-dim', text: (pg.draft ? 'edited ' : 'updated ') + m.updated }) : '');
    requestAnimationFrame(() => card && card._rect && place(card._rect));
  }
  const corners = () => el('i', { class: 'pk-c' });
  const keyOf = t => t.ref || t.url;

  /* ---------- show / hide ---------- */
  P.show = async function (t, rect) {
    if (!enabled() || !t) return;
    clearTimeout(hideT); clearTimeout(showT);
    const k = keyOf(t);
    if (key === k && card && card.classList.contains('in')) { card._rect = rect; place(rect); return; }
    key = k; ensureCard(); card.classList.remove('in'); card._rect = rect;
    await fill(t); if (key !== k) return;
    const lb = card.querySelector('.pk-live'); if (lb) lb.style.setProperty('--pkw', lb.offsetWidth || 340);
    place(rect); requestAnimationFrame(() => card && key === k && card.classList.add('in'));
  };
  P.hide = function () {
    clearTimeout(showT); clearTimeout(hideT); key = null; viaTouch = false;
    if (!card) return; const c = card; card = null;
    c.classList.remove('in'); setTimeout(() => c.remove(), 220);
  };
  function scheduleShow(t, rect) { clearTimeout(showT); clearTimeout(hideT); showT = setTimeout(() => P.show(t, rect), DELAY); }
  function scheduleHide() { clearTimeout(showT); clearTimeout(hideT); hideT = setTimeout(P.hide, LINGER); }
  P.scheduleShow = scheduleShow; P.scheduleHide = scheduleHide;

  /* ---------- mouse ---------- */
  let overN = null;
  document.addEventListener('pointerover', e => {
    if (e.pointerType !== 'mouse' || !enabled()) return;
    const t = targetOf(e.target);
    if (!t) { if (overN && !(card && card.contains(e.target))) { overN = null; scheduleHide(); } return; }
    if (t.n === overN) return;
    overN = t.n; scheduleShow(t, t.n.getBoundingClientRect());
  }, true);
  document.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && !(card && card.contains(e.target))) P.hide(); }, true);
  addEventListener('scroll', () => { if (card && !viaTouch) P.hide(); }, { passive: true, capture: true });
  addEventListener('blur', () => P.hide());

  /* ---------- keyboard ---------- */
  document.addEventListener('focusin', e => { if (!enabled()) return; const t = targetOf(e.target); if (t && e.target.matches(':focus-visible')) scheduleShow(t, t.n.getBoundingClientRect()); });
  document.addEventListener('focusout', () => scheduleHide());
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && card) P.hide(); });

  /* ---------- touch: long-press to preview, the next tap on the same thing is not a navigation ---------- */
  let pressT = 0, pressAt = null;
  document.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' || !enabled()) return;
    if (card && !card.contains(e.target)) P.hide();
    const t = targetOf(e.target); if (!t) return;
    pressAt = [e.clientX, e.clientY];
    pressT = setTimeout(() => { viaTouch = true; swallowClick = true; VS.haptic && VS.haptic(10); P.show(t, t.n.getBoundingClientRect()); }, 520);
  }, true);
  const cancelPress = e => { if (pressAt && e.type === 'pointermove' && Math.hypot(e.clientX - pressAt[0], e.clientY - pressAt[1]) < 10) return; clearTimeout(pressT); pressAt = null; };
  document.addEventListener('pointermove', cancelPress, true); document.addEventListener('pointercancel', cancelPress, true);
  document.addEventListener('pointerup', () => { clearTimeout(pressT); pressAt = null; if (swallowClick) setTimeout(() => { swallowClick = false; }, 450); }, true);
  document.addEventListener('click', e => { if (swallowClick && !(card && card.contains(e.target))) { swallowClick = false; e.preventDefault(); e.stopPropagation(); } }, true);
  document.addEventListener('contextmenu', e => { if (swallowClick || pressAt) e.preventDefault(); }, true);

  void finePointer;
})();
