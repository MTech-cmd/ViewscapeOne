/* Viewscape One — Holo Studio: build pages as drafts (saved in this browser), preview them live, export real page folders. */
(function () {
  'use strict';
  const VS = window.VS, { $, $$, el, esc, icon } = VS, H = VS.holo, V = VS.validate;
  VS.fx.ambient(document.body, { particles: true });
  VS.status && VS.status.mount({ title: 'Holo Studio', state: '' });
  if (VS.nav.embedded) document.documentElement.classList.add('vs-embedded');
  VS.accent.set('turquoise');

  let reg = null, cfg = { sources: [] }, cur = null, files = new Map(), pvTimer;
  const curRef = () => cur ? cur.source + '/' + cur.slug : '';
  const index = () => H.linkIndex(reg);

  /* ---------------- block kinds ---------------- */
  const newCard = () => ({ title: '', text: '', color: '', image: '', link: '', labels: [] });
  const KINDS = {
    note: { label: 'Note', icon: 'book', make: () => ({ text: '' }) },
    heading: { label: 'Heading', icon: 'list', make: () => ({ text: '' }) },
    cards: { label: 'Cards', icon: 'grid', make: () => ({ title: '', size: 'm', items: [newCard()] }) },
    media: { label: 'Media', icon: 'film', make: () => ({ type: 'link', url: '', caption: '' }) },
    links: { label: 'Links', icon: 'link', make: () => ({ title: '', items: [{ link: '', label: '' }] }) },
    data: { label: 'Data', icon: 'chart', make: () => ({ title: '', rows: [{ key: '', value: '' }] }) },
    callout: { label: 'Callout', icon: 'info', make: () => ({ tone: 'info', title: '', text: '' }) },
    quote: { label: 'Quote', icon: 'star', make: () => ({ text: '', author: '' }) },
    divider: { label: 'Divider', icon: 'more', make: () => ({}) }
  };
  const newBlock = kind => ({ id: H.uid('b'), kind, ...KINDS[kind].make() });

  /* ---------------- helpers ---------------- */
  const defaultSource = () => (cfg.sources.find(s => s.id === 'operator') || cfg.sources[0] || { id: 'operator' }).id;
  const srcLabel = id => (cfg.sources.find(s => s.id === id) || {}).label || id;
  function uniqueSlug(source, base, selfId, list = VS.drafts.all()) {
    base = base || 'page';
    const taken = new Set([...(reg ? reg.pages.filter(p => !p.draft && p.source === source).map(p => p.slug) : []),
      ...list.filter(d => d.source === source && d.id !== selfId).map(d => d.slug)]);
    if (!taken.has(base)) return base;
    for (let i = 2; ; i++) { const s = (base.slice(0, 44) + '-' + i); if (!taken.has(s)) return s; }
  }
  const liveHere = d => reg && reg.pages.some(p => !p.draft && p.ref === d.source + '/' + d.slug);
  function save() { if (!cur) return; VS.drafts.save(cur); $('#ho-head-ref').textContent = curRef(); renderList(); schedulePreview(); }
  function field(label, input, cls) { return el('label', { class: cls || '' }, label, input); }
  function inp(obj, key, attrs = {}, after) {
    const tag = attrs.tag || 'input'; delete attrs.tag;
    const n = el(tag, { ...attrs, oninput: e => { obj[key] = e.target.value; after && after(e); save(); } });
    n.value = obj[key] ?? '';
    return n;
  }
  function sel(obj, key, options, after) {
    const n = el('select', { onchange: e => { obj[key] = e.target.value; after && after(e); save(); } }, ...options.map(([v, t]) => el('option', { value: v, text: t })));
    n.value = obj[key] ?? options[0][0];
    return n;
  }
  const rmBtn = (title, fn) => el('button', { class: 'ho-ib', type: 'button', title, 'aria-label': title, html: icon('close', 14), onclick: fn });

  /* ---------------- list ---------------- */
  function renderList() {
    const box = $('#ho-list'); box.innerHTML = '';
    const all = VS.drafts.all();
    if (!all.length) { box.append(el('p', { class: 'vs-cap', text: 'No drafts yet.' })); }
    cfg.sources.forEach(s => {
      const ds = all.filter(d => d.source === s.id); if (!ds.length) return;
      box.append(el('div', { class: 'ho-grp' }, el('span', { html: icon(s.icon || 'layers', 13) + esc(s.label || s.id) }),
        el('button', { class: 'ho-ib', type: 'button', title: 'New page in ' + (s.label || s.id), html: '+', onclick: () => startNew(s.id) })));
      ds.forEach(d => box.append(el('button', { class: 'ho-item' + (cur && d.id === cur.id ? ' on' : ''), type: 'button', onclick: () => openDraft(d.id) },
        el('b', { text: d.title || 'Untitled page' }), el('small', { text: `${d.source}/${d.slug}${d.exportedAt ? ' · exported' : ''}${liveHere(d) ? ' · live' : ''}` }))));
    });
    const dl = $('#ho-targets'); dl.innerHTML = ''; index().titles().forEach(t => dl.append(el('option', { value: t })));
    const from = $('#ho-new-from'), keep = from.value;   // any draft can be the starting point of a new one
    from.replaceChildren(el('option', { value: '', text: 'Blank page' }), ...cfg.sources.map(s => { const ds = all.filter(d => d.source === s.id); return ds.length ? el('optgroup', { label: s.label || s.id }, ...ds.map(d => el('option', { value: d.id, text: 'Copy of ' + (d.title || 'Untitled page') }))) : null; }).filter(Boolean));
    from.value = all.some(d => d.id === keep) ? keep : '';
  }

  /* ---------------- new page ---------------- */
  function startNew(source) { $('#ho-new-src').value = source || defaultSource(); const t = $('#ho-new-title'); t.focus(); t.select(); $('#ho-new').classList.add('flash'); setTimeout(() => $('#ho-new').classList.remove('flash'), 900); }
  function create(source, title, { open = true } = {}) {
    title = (title || '').trim() || 'Untitled page';
    const s = cfg.sources.find(x => x.id === source) || {};
    const d = { id: H.uid(), source, slug: uniqueSlug(source, H.slugify(title)), title, subtitle: '', icon: 'book', accent: s.accent || 'turquoise', tags: [], created: H.today(), blocks: [newBlock('note')] };
    VS.drafts.save(d);
    if (open) openDraft(d.id); else renderList();
    return d;
  }
  $('#ho-new').addEventListener('submit', async e => {
    e.preventDefault(); const t = $('#ho-new-title'), from = VS.drafts.get($('#ho-new-from').value);
    if (!t.value.trim()) { t.focus(); return VS.fx.toast('Give the page a title', 'zap'); }
    if (from) await duplicate(from, { title: t.value.trim(), source: $('#ho-new-src').value }); else create($('#ho-new-src').value, t.value);
    t.value = ''; $('#ho-new-from').value = ''; VS.fx.toast(from ? `Made from "${from.title}" — on the field as a draft` : 'Page created — it is on the field as a draft', 'sparkle');
  });
  /** drafts as templates: a full copy (blocks + attached files) under a new title */
  async function duplicate(d, { title, source } = {}) {
    source = source || d.source; title = (title || '').trim() || (d.title || 'Untitled page') + ' (copy)';
    const copy = await H.copyDraft(d, { title, source, slug: uniqueSlug(source, H.slugify(title)) });
    await openDraft(copy.id); return copy;
  }
  $('#ho-dup').onclick = async () => { if (!cur) return; const c = await duplicate(cur); VS.fx.toast(`Copied — now editing "${c.title}"`, 'copy'); };
  $('#ho-print').onclick = () => cur && VS.nav.open('holo/print', 'ref=' + curRef());

  /* ---------------- editor ---------------- */
  async function openDraft(id) {
    const d = VS.drafts.get(id); if (!d) return;
    files.forEach(u => URL.revokeObjectURL(u)); files = new Map();
    cur = d;
    for (const b of cur.blocks) if (b.kind === 'media' && b.fileId) { try { const f = await H.files.get(cur.id, b.fileId); if (f) files.set(b.fileId, URL.createObjectURL(f.blob)); } catch { } }
    $('#ho-empty').hidden = true; $('#ho-edit').hidden = false;
    fillSettings(); renderBlocks(); renderList(); renderBack(); $('#ho-report').innerHTML = '';
    schedulePreview();
    if (!VS.nav.embedded) history.replaceState(null, '', '#edit=' + id);
  }
  function closeEditor() { cur = null; $('#ho-empty').hidden = false; $('#ho-edit').hidden = true; $('#ho-preview').innerHTML = ''; renderList(); }

  function fillSettings() {
    const live = liveHere(cur);
    const lv = $('#ho-live'); lv.hidden = !live;
    if (live) lv.innerHTML = `<span class="ic">${icon('check', 20)}</span><div><b>This page is live in the project.</b> Edits here stay a draft until you export again.</div>`;
    $('#ho-head-title').textContent = cur.title || 'Untitled page'; $('#ho-head-ref').textContent = curRef();
    $('#ho-title').value = cur.title; $('#ho-subtitle').value = cur.subtitle || ''; $('#ho-source').value = cur.source; $('#ho-slug').value = cur.slug;
    $('#ho-accent').value = cur.accent || 'turquoise'; $('#ho-icon').value = cur.icon || 'book'; $('#ho-tags').value = (cur.tags || []).join(', ');
  }
  let titleBefore = null;
  $('#ho-title').addEventListener('focus', () => { titleBefore = cur && cur.title; });
  $('#ho-title').addEventListener('input', e => {
    cur.title = e.target.value; $('#ho-head-title').textContent = cur.title || 'Untitled page';
    if (!cur.slugLocked) { cur.slug = uniqueSlug(cur.source, H.slugify(cur.title), cur.id); $('#ho-slug').value = cur.slug; }
    save();
  });
  $('#ho-title').addEventListener('change', () => { if (titleBefore && cur && titleBefore !== cur.title) renameLinks(titleBefore, cur.title); titleBefore = cur && cur.title; });
  $('#ho-subtitle').addEventListener('input', e => { cur.subtitle = e.target.value; save(); });
  $('#ho-source').addEventListener('change', e => { cur.source = e.target.value; cur.slug = uniqueSlug(cur.source, cur.slug, cur.id); $('#ho-slug').value = cur.slug; save(); fillSettings(); });
  $('#ho-slug').addEventListener('input', e => { cur.slugLocked = true; });
  $('#ho-slug').addEventListener('change', e => { cur.slug = uniqueSlug(cur.source, H.slugify(e.target.value) || H.slugify(cur.title), cur.id); e.target.value = cur.slug; save(); fillSettings(); });
  $('#ho-accent').addEventListener('change', e => { cur.accent = e.target.value; save(); });
  $('#ho-icon').addEventListener('change', e => { cur.icon = e.target.value; save(); });
  $('#ho-tags').addEventListener('input', e => { cur.tags = e.target.value.split(',').map(t => t.trim()).filter(Boolean).slice(0, 8); save(); });

  /* renaming a page keeps links to it working, like Obsidian */
  function renameLinks(from, to) {
    const reEsc = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), re = new RegExp('\\[\\[\\s*' + reEsc + '\\s*(\\|[^\\]]*)?\\]\\]', 'gi');
    let n = 0;
    const all = VS.drafts.all().map(d => {
      if (d.id === cur.id) return cur;
      const fix = s => (s || '').replace(re, (_, lab) => { n++; return '[[' + to + (lab || '') + ']]'; });
      (d.blocks || []).forEach(b => {
        if (typeof b.text === 'string') b.text = fix(b.text);
        (b.items || []).forEach(i => { if (typeof i.text === 'string') i.text = fix(i.text); if (i.link && i.link.trim().toLowerCase() === from.toLowerCase()) { i.link = to; n++; } });
      });
      return d;
    });
    if (n) { VS.drafts.write(all); VS.fx.toast(`Updated ${n} link${n > 1 ? 's' : ''} to "${to}"`, 'link'); renderBack(); }
  }

  /* ---------------- blocks ---------------- */
  function renderBlocks() {
    const box = $('#ho-blocks'); box.innerHTML = '';
    if (!cur.blocks.length) box.append(el('p', { class: 'vs-cap ho-hint', text: 'Empty page. Add a note, cards, media or links below.' }));
    cur.blocks.forEach((b, i) => box.append(blockEditor(b, i)));
  }
  function move(i, d) { const j = i + d; if (j < 0 || j >= cur.blocks.length) return; [cur.blocks[i], cur.blocks[j]] = [cur.blocks[j], cur.blocks[i]]; save(); renderBlocks(); }
  function addBlock(kind, at) {
    const b = newBlock(kind); at == null ? cur.blocks.push(b) : cur.blocks.splice(at, 0, b); save(); renderBlocks();
    const n = $(`[data-bid="${b.id}"]`); if (n) { n.scrollIntoView({ behavior: 'smooth', block: 'center' }); const f = n.querySelector('textarea,input:not([type=color]):not([type=file])'); f && f.focus({ preventScroll: true }); }
  }
  function removeBlock(b) {
    if (b.kind !== 'divider' && JSON.stringify(b).length > 80 && !confirm('Remove this ' + KINDS[b.kind].label.toLowerCase() + ' block?')) return;
    cur.blocks = cur.blocks.filter(x => x !== b); if (b.fileId) { H.files.remove(cur.id, b.fileId).catch(() => { }); }
    save(); renderBlocks();
  }
  Object.entries(KINDS).forEach(([k, v]) => $('#ho-addbar').append(el('button', { class: 'vs-chip', type: 'button', html: icon(v.icon, 14) + esc(v.label), onclick: () => cur && addBlock(k) })));

  function blockEditor(b, i) {
    const K = KINDS[b.kind] || { label: b.kind, icon: 'dot' };
    const body = el('div', { class: 'ho-bbody' });
    const card = el('div', { class: 'ho-block k-' + b.kind, 'data-bid': b.id },
      el('div', { class: 'ho-bhead' }, el('span', { class: 'k', html: icon(K.icon, 14) + esc(K.label) }),
        el('div', { class: 'act' },
          el('button', { class: 'ho-ib', type: 'button', title: 'Move up', html: icon('top', 14), disabled: i === 0 ? '' : null, onclick: () => move(i, -1) }),
          el('button', { class: 'ho-ib flip', type: 'button', title: 'Move down', html: icon('top', 14), disabled: i === cur.blocks.length - 1 ? '' : null, onclick: () => move(i, 1) }),
          rmBtn('Remove block', () => removeBlock(b)))),
      body);
    (EDITORS[b.kind] || (() => { }))(b, body);
    return card;
  }

  const EDITORS = {
    note(b, box) {
      const ta = inp(b, 'text', { tag: 'textarea', class: 'ho-text', rows: 6, spellcheck: 'true', placeholder: 'Write here. Link another page with [[Page title]] — it is created when you click it in the preview.' });
      box.append(toolbar(ta, b), ta);
    },
    heading(b, box) { box.append(inp(b, 'text', { class: 'ho-in ho-hin', placeholder: 'Section title (also becomes a jump point in the wheel)' })); },
    callout(b, box) {
      box.append(el('div', { class: 'ho-row2' }, sel(b, 'tone', [['info', 'Info'], ['ok', 'Good'], ['warn', 'Warning'], ['hot', 'Important']]), inp(b, 'title', { class: 'ho-in', placeholder: 'Title (optional)' })));
      const ta = inp(b, 'text', { tag: 'textarea', class: 'ho-text', rows: 3, placeholder: 'Callout text' }); box.append(ta);
    },
    quote(b, box) { box.append(inp(b, 'text', { tag: 'textarea', class: 'ho-text', rows: 2, placeholder: 'Quote' }), inp(b, 'author', { class: 'ho-in', placeholder: 'Who said it (optional)' })); },
    divider(b, box) { box.append(el('div', { class: 'ho-divline' })); },
    cards(b, box) {
      box.append(el('div', { class: 'ho-row2' }, inp(b, 'title', { class: 'ho-in', placeholder: 'Cards heading (optional), e.g. Specs' }),
        sel(b, 'size', [['s', 'Small cards'], ['m', 'Medium cards'], ['l', 'Large cards']])));
      const rows = el('div', { class: 'ho-rows' });
      const draw = () => {
        rows.innerHTML = '';
        b.items.forEach(c => {
          const r = el('div', { class: 'ho-cardrow', style: { '--rc': c.color || 'var(--glass-brd)' } },
            inp(c, 'title', { class: 'ho-in', placeholder: 'Card title' }),
            inp(c, 'text', { class: 'ho-in', placeholder: 'Text or data, e.g. 256 GB' }),
            colorPick(c, () => r.style.setProperty('--rc', c.color || 'var(--glass-brd)')),
            inp(c, 'image', { class: 'ho-in', placeholder: 'Image URL (optional)' }),
            inp(c, 'link', { class: 'ho-in', list: 'ho-targets', placeholder: 'Opens: a page title or https:// link (optional)' }),
            rmBtn('Remove card', () => { b.items = b.items.filter(x => x !== c); save(); draw(); }),
            labelsIn(c));
          rows.append(r);
        });
      };
      draw();
      box.append(rows, el('div', { class: 'ho-row' },
        el('button', { class: 'vs-btn ghost sm', type: 'button', text: '+ Card', onclick: () => { b.items.push(newCard()); save(); draw(); rows.lastChild.querySelector('input').focus(); } }),
        el('button', { class: 'vs-btn ghost sm', type: 'button', text: '+ Card with its own page', title: 'Adds a card and a new draft page it opens', onclick: () => {
          const t = prompt('Title of the new page this card opens:'); if (!t || !t.trim()) return;
          const d = create(cur.source, t, { open: false }); b.items.push({ ...newCard(), title: d.title, link: d.title }); save(); draw(); VS.fx.toast(`Created "${d.title}" — click its card in the preview to open it`, 'sparkle');
        } })));
    },
    links(b, box) {
      box.append(inp(b, 'title', { class: 'ho-in', placeholder: 'Links heading (optional)' }));
      const rows = el('div', { class: 'ho-rows' });
      const draw = () => {
        rows.innerHTML = '';
        b.items.forEach(it => rows.append(el('div', { class: 'ho-linkrow' },
          inp(it, 'link', { class: 'ho-in', list: 'ho-targets', placeholder: 'A page title or https:// link' }),
          inp(it, 'label', { class: 'ho-in', placeholder: 'Shown as (optional)' }),
          rmBtn('Remove link', () => { b.items = b.items.filter(x => x !== it); save(); draw(); }))));
      };
      draw();
      box.append(rows, el('button', { class: 'vs-btn ghost sm', type: 'button', text: '+ Link', onclick: () => { b.items.push({ link: '', label: '' }); save(); draw(); rows.lastChild.querySelector('input').focus(); } }));
    },
    data(b, box) {
      box.append(inp(b, 'title', { class: 'ho-in', placeholder: 'Data heading (optional), e.g. Specifications' }));
      const rows = el('div', { class: 'ho-rows' });
      const draw = () => {
        rows.innerHTML = '';
        b.rows.forEach(r => rows.append(el('div', { class: 'ho-kvrow' },
          inp(r, 'key', { class: 'ho-in', placeholder: 'Name, e.g. Battery' }), inp(r, 'value', { class: 'ho-in', placeholder: 'Value, e.g. 4,422 mAh' }),
          rmBtn('Remove row', () => { b.rows = b.rows.filter(x => x !== r); save(); draw(); }))));
      };
      draw();
      box.append(rows, el('button', { class: 'vs-btn ghost sm', type: 'button', text: '+ Row', onclick: () => { b.rows.push({ key: '', value: '' }); save(); draw(); rows.lastChild.querySelector('input').focus(); } }));
    },
    media(b, box) {
      const badge = el('span', { class: 'ho-type', text: b.type || 'link' });
      const setType = () => { badge.textContent = b.type || 'link'; };
      if (b.fileId) {
        box.append(el('div', { class: 'ho-row2 ho-mrow' }, badge, el('span', { class: 'ho-fname', html: icon('download', 14) + esc(b.fileName || 'file') }),
          inp(b, 'caption', { class: 'ho-in', placeholder: 'Caption (optional)' })));
        if (!files.has(b.fileId)) box.append(el('p', { class: 'vs-cap ho-warn', text: 'This file is missing from this browser — attach it again.' }));
      } else {
        box.append(el('div', { class: 'ho-row2 ho-mrow' }, badge,
          inp(b, 'url', { class: 'ho-in', placeholder: 'Paste a link: picture, video, YouTube/Vimeo, PDF, web page…' }, () => { b.type = H.mediaType(b.url); setType(); }),
          inp(b, 'caption', { class: 'ho-in', placeholder: 'Caption (optional)' })));
      }
      const pick = el('input', { type: 'file', hidden: '', accept: 'image/*,video/*,audio/*,application/pdf' });
      pick.addEventListener('change', async () => {
        const f = pick.files[0]; if (!f) return;
        const fid = H.uid('f'), used = new Set(cur.blocks.filter(x => x.fileName && x !== b).map(x => x.fileName));
        let name = f.name.replace(/[^a-z0-9._-]+/gi, '-').replace(/^-+/, '') || 'file', k = 2;
        while (used.has(name)) name = name.replace(/(\.[^.]*)?$/, m => `-${k++}${m}`);
        try { await H.files.put(cur.id, fid, f); } catch (e) { return VS.fx.toast('Could not store the file: ' + e.message, 'zap'); }
        if (b.fileId) H.files.remove(cur.id, b.fileId).catch(() => { });
        Object.assign(b, { fileId: fid, fileName: name, type: H.mediaType(null, f.type), url: '' }); if (!b.caption) b.caption = '';
        files.set(fid, URL.createObjectURL(f)); save(); renderBlocks();
      });
      box.append(el('div', { class: 'ho-row' }, el('button', { class: 'vs-btn ghost sm', type: 'button', text: b.fileId ? 'Replace file' : 'Attach a file instead', onclick: () => pick.click() }),
        b.fileId ? el('button', { class: 'vs-btn ghost sm', type: 'button', text: 'Use a link instead', onclick: () => { H.files.remove(cur.id, b.fileId).catch(() => { }); delete b.fileId; delete b.fileName; b.type = 'link'; save(); renderBlocks(); } }) : null, pick));
    }
  };

  /** card labels: comma separated, suggestions from every label already in use */
  function labelsIn(c) {
    const n = el('input', { class: 'ho-in ho-labels', list: 'ho-labels', placeholder: '◇ Labels, e.g. Apple, phones (optional)', 'aria-label': 'Card labels',
      oninput: e => { c.labels = e.target.value.split(',').map(s => s.trim()).filter(Boolean).slice(0, 12); save(); },
      onchange: e => { e.target.value = (c.labels || []).join(', '); fillLabelList(); } });
    n.value = VS.labels.of(c).join(', ');
    return n;
  }
  function fillLabelList() {
    const dl = $('#ho-labels'); if (!dl) return;
    const all = new Map(); (reg ? reg.pages : []).forEach(p => VS.labels.ofPage(p).forEach(l => all.set(l.key, l.label)));
    VS.drafts.all().forEach(d => (d.blocks || []).forEach(b => (b.items || []).forEach(it => VS.labels.of(it).forEach(l => all.set(VS.labels.key(l), l)))));
    dl.replaceChildren(...[...all.values()].sort((a, b) => a.localeCompare(b)).map(v => el('option', { value: v })));
  }
  function colorPick(c, after) {
    const swatch = el('input', { type: 'color', title: 'Card colour', value: c.color || '#2ef2e0', oninput: e => { c.color = e.target.value; after(); save(); } });
    return el('div', { class: 'ho-color' }, swatch, el('button', { class: 'ho-ib sm', type: 'button', title: 'No colour', text: '∅', onclick: () => { c.color = ''; after(); save(); } }));
  }

  function toolbar(ta, b) {
    const tb = el('div', { class: 'ho-toolbar' });
    [['h', 'H', 'Heading line'], ['b', '<b>B</b>', 'Bold'], ['i', '<i>I</i>', 'Italic'], ['mark', '==', 'Highlight'], ['ul', '• List', 'Bullet list'], ['ol', '1. List', 'Numbered list'], ['quote', '❝', 'Quote'], ['url', icon('external', 13) + ' URL', 'Web link'], ['wiki', '[[ Page ]]', 'Link a page (select a word first)']]
      .forEach(([f, h, t]) => tb.append(el('button', { class: 'vs-chip', type: 'button', title: t, html: h, 'data-fmt': f })));
    tb.addEventListener('click', e => {
      const bt = e.target.closest('[data-fmt]'); if (!bt) return;
      const s = ta.selectionStart, en = ta.selectionEnd, v = ta.value, selT = v.slice(s, en), ls = v.lastIndexOf('\n', s - 1) + 1;
      let out, c0, c1;
      const wrap = (a, z, ph) => { const t = selT || ph; out = v.slice(0, s) + a + t + z + v.slice(en); c0 = s + a.length; c1 = c0 + t.length; };
      const pre = p => { out = v.slice(0, ls) + p + v.slice(ls); c0 = s + p.length; c1 = en + p.length; };
      switch (bt.dataset.fmt) {
        case 'h': pre('### '); break; case 'b': wrap('**', '**', 'bold'); break; case 'i': wrap('*', '*', 'italic'); break;
        case 'mark': wrap('==', '==', 'highlight'); break; case 'ul': pre('- '); break; case 'ol': pre('1. '); break; case 'quote': pre('> '); break;
        case 'url': { const u = prompt('Link address (https://…):', 'https://'); if (!u) return; wrap('[', '](' + u.trim() + ')', 'link text'); break; }
        case 'wiki': wrap('[[', ']]', 'Page title'); break;
      }
      ta.value = out; b.text = out; save(); ta.focus(); ta.setSelectionRange(c0, c1);
    });
    return tb;
  }

  /* ---------------- backlinks ---------------- */
  function refsOf(d) {
    const out = [];
    (d.blocks || []).forEach(b => { if (b.text) out.push(...H.wikiTargets(b.text)); (b.items || []).forEach(i => { if (i.link) out.push(i.link); if (i.text) out.push(...H.wikiTargets(i.text)); }); });
    return out;
  }
  function renderBack() {
    const box = $('#ho-backlinks'); box.innerHTML = ''; if (!cur) return;
    const idx = index(), me = curRef();
    const back = VS.drafts.all().filter(d => d.id !== cur.id && refsOf(d).some(t => { const r = idx.resolve(t); return r && r.ref === me; }));
    if (!back.length) return box.append(el('p', { class: 'vs-cap', text: 'No other page links here yet.' }));
    back.forEach(d => box.append(el('button', { class: 'vs-chip', type: 'button', html: icon('link', 13) + esc(d.title), onclick: () => openDraft(d.id) })));
  }

  /* ---------------- live preview ---------------- */
  function schedulePreview() { clearTimeout(pvTimer); pvTimer = setTimeout(renderPreview, 160); }
  async function renderPreview() {
    const host = $('#ho-preview'); if (!cur) { host.innerHTML = ''; return; }
    const page = H.toPage(cur, { index: index(), mode: 'preview', src: b => b.fileId ? files.get(b.fileId) : b.url });
    const frag = el('div', { class: 'ho-pv', 'data-accent': page.accent });
    frag.append(el('header', { class: 'vs-pagehero' }, el('div', { class: 'in' },
      el('div', { class: 'vs-eyebrow', text: '✦ ' + srcLabel(cur.source) + ' · draft' }), el('h1', { class: 'vs-title', text: page.title }),
      page.subtitle ? el('p', { class: 'vs-sub', html: VS.md.inline(page.subtitle) }) : null,
      page.tags ? el('div', { class: 'vs-meta' }, ...page.tags.map(t => el('span', { class: 'vs-tag', text: t }))) : null)));
    const secs = page.sections || [{ blocks: page.blocks }];
    for (const [i, s] of secs.entries()) {
      const sec = el('section', { class: 'vs-section' });
      if (s.title) sec.append(el('header', { class: 'vs-sechead' }, el('span', { class: 'idx', text: String(i + 1).padStart(2, '0') }), el('div', {}, el('h2', { text: s.title }))));
      const inner = el('div', { class: 'vs-secbody' }); sec.append(inner); frag.append(sec);
      await VS.blocks.render(s.blocks || [], inner, { base: location.href });
    }
    if (!(page.sections || page.blocks).some(s => (s.blocks || [s]).length)) frag.append(el('p', { class: 'vs-cap', text: 'Your page appears here as you write.' }));
    frag.querySelectorAll('[data-reveal]').forEach(n => n.classList.add('is-in'));
    host.replaceChildren(frag);
  }
  $('#ho-preview').addEventListener('click', e => {
    const a = e.target.closest('a'); if (!a) return;
    const href = a.getAttribute('href') || '';
    if (href.includes('holo-new:')) {
      e.preventDefault(); e.stopPropagation();
      const t = decodeURIComponent(href.slice(href.indexOf('holo-new:') + 9));
      const d = create(cur.source, t); VS.fx.toast(`Created "${d.title}" in ${srcLabel(d.source)}`, 'sparkle'); return;
    }
    const ref = a.dataset.vsPage;
    if (ref) { e.preventDefault(); e.stopPropagation(); const d = VS.drafts.byRef(ref); if (d) openDraft(d.id); else VS.nav.open(ref); }
  }, true);

  /* ---------------- export ---------------- */
  const closure = start => H.closure(start, reg);
  async function exportDrafts(list, label, how = 'auto') {
    const rep = $('#ho-report'); rep.innerHTML = '';
    const line = (cls, t) => rep.append(el('div', { class: cls, text: t }));
    if (!list.length) return line('wn', 'Nothing to export.');
    let pack; try { pack = await H.packDrafts(list, reg, label); } catch (e) { return line('er', 'Could not load templates/page/index.html — ' + e.message); }
    const { out, done, unsaved, dangling, missing, name } = pack;
    pack.errors.forEach(m => line('er', m));
    if (!done.length) return line('er', 'Nothing exported — fix the errors above.');
    const toLibrary = VS.desktop && how !== 'zip';
    if (toLibrary) {   // desktop app: straight into the library — no zip, no project folder
      let r; try { r = await VS.desktop.installFiles(out); } catch (e) { return line('er', 'Could not save: ' + e.message); }
      r.errors.forEach(m => line('er', m));
      if (!r.installed.length) return;
      VS.library.changed(r); try { reg = await VS.registry(); } catch { }
    } else H.download(name, H.zip(out));
    const now = new Date().toISOString();
    const all = VS.drafts.all().map(d => done.some(x => x.id === d.id) ? { ...d, exportedAt: now } : d); VS.drafts.write(all);
    if (cur) cur.exportedAt = all.find(d => d.id === cur.id)?.exportedAt || cur.exportedAt;
    line('ok', toLibrary ? `Saved ${done.length} page${done.length > 1 ? 's' : ''} to your library — live on the field now` : `Exported ${done.length} page${done.length > 1 ? 's' : ''} → ${name}`);
    done.forEach(d => line('ok', `pages/${d.source}/${d.slug}/`));
    if (cur && toLibrary) fillSettings();
    if (unsaved.size) line('wn', `Links to draft${unsaved.size > 1 ? 's' : ''} not in this export: ${[...unsaved.values()].join(', ')}. They work here, but will be broken online until you export ${unsaved.size > 1 ? 'them' : 'it'} too — use "Export with linked pages".`);
    if (dangling.size) line('wn', `Links to pages that don't exist yet were saved as plain text: ${[...dangling].join(', ')}.`);
    missing.forEach(m => line('wn', `Missing attached file (attach it again): ${m}`));
    renderList();
  }
  $('#ho-x-one').onclick = () => cur && exportDrafts([cur], 'page');
  $('#ho-x-linked').onclick = () => cur && exportDrafts(closure(cur), 'linked');
  $('#ho-x-all').onclick = () => exportDrafts(VS.drafts.all(), 'all-drafts');
  $('#ho-x-share').onclick = () => cur && exportDrafts(closure(cur), 'linked', 'zip');
  if (VS.desktop) { $('#ho-x-one').textContent = 'Save this page'; $('#ho-x-linked').textContent = 'Save with linked pages'; $('#ho-x-all').textContent = 'Save all drafts'; }
  $('#ho-view').onclick = () => { if (!cur) return; liveHere(cur) ? (location.href = VS.drafts.url(cur.id)) : VS.nav.open(curRef()); };
  $('#ho-delete').onclick = async () => {
    if (!cur || !confirm(`Delete the draft "${cur.title}"? ${cur.exportedAt ? 'You exported it before, so your zip still has it.' : 'It has not been exported.'}`)) return;
    const id = cur.id; VS.drafts.remove(id); H.files.removeAll(id).catch(() => { }); closeEditor(); VS.fx.toast('Draft deleted', 'close');
  };

  /* ---------------- one-time move of notes from the old Studio "Notes" tab ---------------- */
  function migrateNotes() {
    let old; try { old = JSON.parse(localStorage.getItem('vs.studio.notes') || 'null'); } catch { }
    if (!Array.isArray(old) || !old.length) return 0;
    const list = VS.drafts.all();
    for (const o of old) {
      const source = cfg.sources.some(s => s.id === o.source) ? o.source : defaultSource(), blocks = [];
      if (o.body) blocks.push({ id: H.uid('b'), kind: 'note', text: o.body });
      if ((o.cards || []).length) blocks.push({ id: H.uid('b'), kind: 'cards', title: o.cardsTitle || '', size: o.cardsSize || 'm', items: o.cards.map(c => ({ title: c.title || '', text: c.text || '', color: c.color || '', image: c.image || '', link: c.link || '' })) });
      (o.media || []).filter(m => !m.local && m.url).forEach(m => blocks.push({ id: H.uid('b'), kind: 'media', type: m.type || H.mediaType(m.url), url: m.url, caption: m.caption || '' }));
      const title = o.title || 'Untitled page';
      list.push({ id: H.uid(), source, slug: uniqueSlug(source, o.slug || H.slugify(title), null, list), title, subtitle: '', icon: 'book', accent: o.accent || 'turquoise', tags: [], created: H.today(), updated: H.today(), blocks });
    }
    if (VS.drafts.write(list)) localStorage.removeItem('vs.studio.notes');
    return old.length;
  }

  /* ---------------- routing (#new=<tab>, #edit=<id>[&export=1]) ---------------- */
  function route() {
    const q = new URLSearchParams(location.hash.slice(1));
    if (q.get('new')) { startNew(q.get('new')); return; }
    if (q.get('copy') && VS.drafts.get(q.get('copy'))) { const src = VS.drafts.get(q.get('copy')); history.replaceState(null, '', '#'); duplicate(src).then(c => VS.fx.toast(`Copied — now editing "${c.title}"`, 'copy')); return; }
    if (q.get('edit') && VS.drafts.get(q.get('edit'))) {
      openDraft(q.get('edit')).then(() => { if (q.get('export')) { const x = $('#ho-export'); x.scrollIntoView({ behavior: 'smooth', block: 'center' }); x.classList.add('flash'); setTimeout(() => x.classList.remove('flash'), 1400); } });
      return;
    }
    if (!cur) { const last = VS.drafts.all().slice(-1)[0]; if (last) openDraft(last.id); }
  }
  addEventListener('hashchange', route);
  addEventListener('storage', e => { if (e.key === 'vs.drafts') { renderList(); renderBack(); if (cur && !VS.drafts.get(cur.id)) closeEditor(); } });

  /* ---------------- wheel ---------------- */
  VS.wheel.create({ title: 'Holo Studio', slots: [
    { id: 'home', label: 'Home', icon: 'home', hint: 'back to field', onSelect: () => VS.nav.home() },
    { id: 'new', label: 'New page', icon: 'sparkle', onSelect: () => startNew(cur ? cur.source : defaultSource()) },
    { id: 'add', label: 'Add block', icon: 'layers', children: Object.entries(KINDS).map(([k, v]) => ({ id: k, label: v.label, icon: v.icon, onSelect: () => cur ? addBlock(k) : VS.fx.toast('Open a page first', 'zap') })) },
    { id: 'view', label: 'Open page', icon: 'eye', onSelect: () => $('#ho-view').click() },
    { id: 'export', label: 'Export', icon: 'download', hint: 'save · zip · copy', children: [
      { id: 'one', label: VS.desktop ? 'Save page' : 'Export page', icon: 'download', hint: VS.desktop ? 'to your library' : 'page folder zip', onSelect: () => $('#ho-x-one').click() },
      { id: 'zip', label: 'Export zip', icon: 'layers', hint: 'with linked pages', onSelect: () => cur ? exportDrafts(closure(cur), 'linked', 'zip') : VS.fx.toast('Open a page first', 'zap') },
      { id: 'dup', label: 'Duplicate', icon: 'copy', hint: 'use as template', onSelect: () => $('#ho-dup').click() }] },
    { id: 'print', label: 'Print', icon: 'print', hint: 'Holo Print', onSelect: () => cur ? $('#ho-print').click() : VS.nav.open('holo/print') },
    { id: 'map', label: 'Map', icon: 'cube', hint: 'select it on the Holo Map', onSelect: () => VS.nav.open('holo/map', cur ? 'focus=' + curRef() : '') },
    VS.wheel.display()
  ] });

  /* ---------------- boot ---------------- */
  (async () => {
    try { reg = await VS.registry(); cfg = reg.config; }
    catch (e) { cfg = { sources: [{ id: 'operator', label: 'Operator' }] }; $('#ho-report').append(el('div', { class: 'er', text: 'Serve over http(s) — ' + e.message })); }
    const srcOpts = cfg.sources.map(s => el('option', { value: s.id, text: s.label || s.id }));
    $('#ho-new-src').append(...srcOpts); $('#ho-source').append(...srcOpts.map(o => o.cloneNode(true)));
    $('#ho-new-src').value = defaultSource();
    VS.ACCENTS.forEach(a => $('#ho-accent').append(el('option', { value: a, text: a })));
    VS.icons.forEach(n => $('#ho-icon').append(el('option', { value: n, text: n })));
    $('#ho-empty .ic').innerHTML = icon('sparkle', 34);
    const moved = migrateNotes(); if (moved) VS.fx.toast(`Moved ${moved} note${moved > 1 ? 's' : ''} from the old Notes tab into drafts`, 'book');
    renderList(); route(); fillLabelList();
  })();
})();
