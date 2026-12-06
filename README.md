# ◈ Viewscape One

A build-free, GitHub-Pages-ready **holographic data framework**. The home page is a field of tiles; each tile is a folder that holds its own page. Each page is a folder — hand-built, AI-built (any site, any framework), or JSON-driven — shown inside a hologram box, with a GTA-style radial wheel on the right edge.

## Run it

```bash
node tools/vs.mjs serve        # → http://localhost:8080
# or: python3 -m http.server
```
Opening `index.html` straight from disk won't work (browsers block `fetch` on `file://`). On GitHub Pages it just works — push the folder (the `.nojekyll` file is already there).

**Desktop app:** `cd desktop && npm install && npm start` (installers: `npm run dist`). In the app you add, save, share and remove pages from the interface — see [desktop/README.md](desktop/README.md).

## Structure

```
viewscape-one/
├─ index.html                  home field (boot loader, tiles, hologram viewer)
├─ viewscape.config.json       names + styles the source folders (tabs)
├─ HANDOVER.json               ← give this to AI
├─ assets/                     the framework library — don't edit per page
│  ├─ css/ theme · glass · holo · wheel · blocks · home
│  └─ js/  validate · core · fx · blocks · wheel · page · home
├─ pages/
│  ├─ fatiha/, operator/, community/, holo/, system/   each tab: index.json + <slug>/…
├─ templates/  page/ (data) · custom/ (hand-built)
└─ (pages/holo/ = Holo Studio · Holo Map · Holo Print · pages/system/ai-studio = AI import)
├─ tools/vs.mjs   CLI
└─ desktop/       the desktop app (Electron)
```

A page = `pages/<source>/<slug>/` containing `page.json` (+ `index.html`, + any media/data). The slug must be listed in `pages/<source>/index.json`.

## Add / remove pages

| Goal | How |
|---|---|
| AI builds a site | Paste `HANDOVER.json` into your AI (it follows `site_brief`) → it returns the files for `pages/operator/<slug>/` → save them there, add the slug to `pages/operator/index.json` (or `node tools/vs.mjs new operator <slug> --custom` first, then overwrite the files) |
| JSON data page (optional) | AI Studio → Import, or `node tools/vs.mjs import bundle.json` |
| New empty page | `node tools/vs.mjs new operator my-page --title "My Page"` (add `--custom` for own HTML/CSS/JS) or the **+ New page** tile on the field (Holo Studio) |
| Hide a page | `node tools/vs.mjs hide operator my-page` |
| Delete a page | `node tools/vs.mjs remove operator my-page --yes` |
| New source folder | `node tools/vs.mjs source add friends --label Friends --icon user` |
| Check everything | `node tools/vs.mjs validate` |
| Without Node | copy `templates/page/` into `pages/<source>/<slug>/`, add the slug to `pages/<source>/index.json` (delete = reverse) |

## Pages

- **Data page** (default): `page.json` → `sections[] → blocks[]`. 30+ block types: text/paragraphs, video (mp4 or YouTube/Vimeo), image, gallery, audio, embed, links to pages/files, stats, charts (bar/line/area/donut/radar), sortable tables, timeline, tabs, accordion, columns, code, JSON viewer… See `HANDOVER.json` for every prop.
- **Custom page**: `"type":"custom"` — own `index.html/page.css/page.js`, still gets wheel + ambience, and can call `VS.blocks.render([...], el)`. A completely separate framework also works: put its build in the folder and set `"entry"` in `page.json`.
- Link between pages with `[[ai/sample-intel|label]]` in text or `"page":"ai/sample-intel"` in link items. Files are linked relative to the page folder.

## Versions

Period One is the **v1.1** line — current release **v1.1.6** (Holo Print, desktop app, print collections and map prints). See [CHANGELOG.md](CHANGELOG.md).

## v1.1 — statusbar, touch, windows, fullscreen

- **Statusbar** replaces the navbar (title, clock, network, battery, linked windows, install, fullscreen). **All navigation is in the wheel** — Search (also `/`), Sources, Random, Create (New page · Holo Studio · AI Studio), About, GitHub, Window, Display.
- **Touch:** swipe in from the right edge to open the wheel; the orb dims while you read; *Display ▸ Orb height* moves it into thumb reach; 44px targets; haptics; safe-area aware.
- **Fullscreen / app mode:** key `F` or the statusbar button. Install it (Chrome/Edge button, or iOS *Share ▸ Add to Home Screen*) and it launches true fullscreen via `manifest.webmanifest`; `sw.js` makes it work offline (network-first, so pushes show immediately).
- **Multi-window:** *Window ▸ Split view* (two pages side by side), *Pop out*, *Other screen* (multi-monitor, where supported), *Cast* to another Viewscape window; prefs/accent sync across windows.
- **Resource-friendly:** auto *lite mode* (low-core/low-memory, data saver, battery < 20%), animation pauses when hidden/idle/covered, capped particle fps. Override in *Display ▸ Performance*.
- **Holo apps** (`pages/holo/`): *Holo Studio*, *Holo Map*, *Holo Print* — see below.
- **System pages** (`pages/system/`): *AI Studio*, *About*, *GitHub* (renders the repo's README, files and commits inside the hologram — GitHub can't be framed — set `"github": "owner/repo"` in `viewscape.config.json`; auto-detected on GitHub Pages).
- **Card labels**: any card can carry `"labels": ["Apple", "phones"]` (Holo Studio: the ◇ Labels field on a card). Labels show on the card; clicking one opens the Holo Map on that label, where it is an orb linked to every page with such a card. Holo Print prints a label as a collection — whole pages, or only the labelled cards.
- **Holo Studio** (`pages/holo/studio/`): make a page in any tab without code — notes with `[[Page title]]` links (clicking one opens or creates that page), headings, cards, media (links or attached files), link lists, data rows, callouts, quotes. Drafts are saved in the browser (text in localStorage, attached files in IndexedDB) and show on the field as **draft** tiles. **Export** downloads the page folder(s) + updated `index.json` to drop into the repo; once the page is live, its draft tile steps aside.
- **Holo Print** (`pages/holo/print/`): turn any page into a PDF. **Dark** (default) or **Simple** (paper, black & white — a *Holopaper*), more in Advanced; an optional metadata terminal with your own fields; preview first, then *Save PDF*. From any page: wheel → **Print**, or Ctrl/⌘+P.
- **Holo Map** (`pages/holo/map/`): the whole field as a map — Reactor, Neural, Globe, Radar and Lite views; colour by tab, type, freshness or connections. Hover a node to preview, click for its connections, double-click to open. From any page: wheel → Window → *On the map*.
- **Hover to view**: hover (or long-press on touch) any tile or link to a page for a preview with a live mini window. Switch it in Display → *Hover view* / *Live window*.
- **AI Studio** (`pages/system/ai-studio/`): copy the handover + prompt for your AI, paste its JSON back, validate, preview, download the zip.

## The wheel

Orb on the right edge of every page. **Hold → drag → release**, or tap then tap a wedge, or press **W** (arrows + Enter / 1-8 also work). Built-ins: Home · Sections · Prev/Next · Page extras · Colour · Share · Display. Add up to 8 of your own per page through `wheel.extras` in `page.json`. Wedges with a dot open sub-wheels.

## Extend

```js
VS.blocks.register('countdown', (block, ctx) => { const n = document.createElement('div'); n.textContent = block.to; return n; });
```
Add it from a page's own JS, or put it in `assets/js/` and load it in the templates for every page.

Accents: `magenta · red · violet · turquoise · sky · mint` (set per page with `"accent"`).
