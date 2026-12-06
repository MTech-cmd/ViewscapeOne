# Changelog — Viewscape One

Period One is the **v1.1** line. Patch numbers mark approved milestones inside it.

## v1.1.7 — Card labels (awaiting the Operator's test)
- **Every card can have labels** — `"labels": ["Apple", "phones"]` in page.json, or the ◇ *Labels* field on each card in Holo Studio (with suggestions from labels already in use). Labels show as chips on the card; clicking one opens the Holo Map on that label.
- **Holo Map**: each label is an orb (mint, circle) linked to every page with a card that carries it; the panel shows how many cards on each page. *Card labels* toggle; pages list their labels; `focus=label:<name>`.
- **Holo Print**: print a label as a collection (`#ref=label:<name>`, the picker, or *Print this label* on the map) — whole pages, or **only the labelled cards**. Labels print on the cards, can be left out one by one or all, and go into the metadata block (`{labels}`).
- Validator warns when `labels` isn't a list of words. `HANDOVER.json` block spec updated.

## v1.1.6 — Print collections, map prints, wheel actions, templates (2026-12-06, approved)
- **Holo Print — tags**: a *Tags* panel lists the tags of what you print; tap one to leave it out (remembered). Show them on the title, in the metadata block (a *Tags* line), or both; `{tags}` and `{count}` fill-ins.
- **Holo Print — collections**: print **Everything**, a whole **tab** or every page with a **tag** as one document — cover, contents with page numbers, each page starting on its own sheet. Apps can be left out; editors (Holo Studio, Holo Print, AI Studio) never print.
- **Holo Map prints**: select an orb → *Print* (page), *Print this tab*, *Print this tag*; the Viewscape core → **Print everything**. The map as it looks right then goes into the print as a picture (switchable).
- **Map from every wheel**: every page, draft and Holo app wheel has **Map**, which opens the Holo Map with that point selected. The map's address takes any orb: `focus=core`, `tab:<id>`, `tag:<name>` or a page.
- **Page & draft wheel**: first ring is now Home · Sections · Previous · Next · **Print** · **Map** · **Export zip** · Window (Display moved into Window; a page's own actions sit with its sections). Export zip packs a page's folder (found by following what it references); a draft exports with the drafts it links to. In the desktop app it uses the save dialog.
- **Drafts as templates**: **Duplicate** in Holo Studio (and the draft wheel) copies a draft with its attached files; *Start from* in New page builds a new page from any draft.
- Draft export logic moved into `vs.holo.js` (shared by Holo Studio and the wheel).

## v1.1.5 — Desktop app (2026-12-06, approved with v1.1.6 — the Electron app itself is still to be run by the Operator)
- **Viewscape One Desktop** (`desktop/`, Electron): the field, wheel and Holo apps as an app for Windows, macOS and Linux, packaged for public use (`npm run dist` → installers). See `desktop/README.md`.
- **Everything inside the interface** — no source folders, no unzipping, no terminal:
  - Holo Studio **Save this page / Save with linked pages / Save all drafts** installs straight into your library — live on the field at once. **Share as zip** still makes a zip for others.
  - AI Studio **Install page** (bundles) and **Create page** (new page); **Manage** gets Hide/Show, **Share zip**, **Remove** and a *Put away* list with **Restore**, plus *Add pages from zip…* and *Open library folder*.
  - **Drop zips on the field** (or wheel → Create → **Add pages**, `Ctrl/⌘+O`) to add pages someone sent you; folders wrapped around `pages/` are fine.
  - Holo Print **Save PDF** goes through a save dialog (Chromium's PDF engine, same sheets as the preview).
- **Your library**: pages you add live in the app's user-data folder, merged with the built-in pages, which are never modified. Every page is validated, paths are confined, zips are size-checked, writes are atomic.
- Safe by default: context isolation, sandbox, no Node in pages, one small bridge (`window.vsDesktop` / `VS.desktop`), external links open in your browser.
- Web: pages refresh when the library changes in another window; the web build shows CLI/zip instructions only where they apply (`.web-only` / `.desktop-only`).
- `PHILOSOPHY.md` §9 *Made for everyone*.

## v1.1.4 — Holo Print (2026-12-06, approved)
- **Holo Print** (`pages/holo/print/`): any page as a designed, paginated PDF in the Viewscape document language — A4 or Letter, persistent header and footer, page numbers, document ID, cropped circles and grid, glass panels with colour labels.
  - Quick settings: **Dark** (default, digital) and **Simple** (paper + black & white). Advanced: theme Dark / Light / Paper × Colourful / Black & white, paper size, contents list, section numbers, decorations, pictures, header and footer text.
  - **Metadata block** at the start or end (or off) in a colourful terminal / matrix style. You choose the fields and values; fill-ins like `{title}` `{author}` `{date}` `{pages}` are completed per print.
  - **Preview first**: the preview is the document — the same sheets become the PDF.
  - Digital prints keep links and videos as clickable links and pictures fitted to the page. A **Holopaper** (Paper mode) writes every link out, numbers it and lists it under *Links in this Holopaper*.
  - Prints every kind of page: data pages, drafts (with their attached pictures) and interactive apps (their visible text, tables, pictures and canvas snapshots).
- **Print everywhere**: a **Print** slot on every page's wheel (Colour moved into Window), **Ctrl/⌘+P** opens Holo Print for the page you're on (Shift keeps the browser's own print), Holo Studio and Holo Map link to it.
- **Holo tab**: Holo Studio (`holo/studio`), Holo Map (`holo/map`) and Holo Print (`holo/print`) now live together in their own tab. System keeps AI Studio, About and GitHub.
- `PHILOSOPHY.md` — the principles the project follows.

## v1.1.3 — Holo Map + hover to view (2026-12-06)
Approved by the Operator.

- **Holo Map** (`pages/system/graph/`): every tab, page (live + drafts), tag and external link/media as a browsable map. Views: **Reactor** (arc-reactor HUD, pages orbit their tab), **Neural** (live physics, drag nodes), **Globe** (3D holographic sphere, a cluster per tab), **Radar** (distance from the centre = how recently a page changed, sweep beam) and **Lite** (flat 2D, no glow or animation — the default on low-power devices).
- **Colour has a meaning you choose**: Tab · Type (data page, app, draft, system, tag, video, image, document) · Freshness (this week → older) · Connections (1 → hub), always with a legend. Size = connections, dashed = draft.
- Browse it: hover a node for a preview, click for details and its connections (links to / linked from / tab / tags / media — each clickable), double-click or **Open** to go there, search with `/`, **Focus** to see only one node's neighbourhood, broken links are counted. `#view=globe&color=fresh&focus=<tab/page>` deep links.
- **Hover to view** (`assets/js/vs.peek.js`), everywhere: hover (mouse), focus (keyboard) or long-press (touch) any field tile, `[[link]]`, link/card block, pager or map node → holographic preview with what's inside and a live mini window of the page; external links get a link card. Display wheel → *Hover view* / *Live window*. The live window is off in lite mode.
- Wheel: home **Map** slot (About + GitHub grouped under **Info**); every page's Window menu → **On the map**; Holo Studio → **Map**.
- Fixes: the Welcome page's "AI page" wheel button still pointed at `ai/sample-intel` (left from v1.1.1, found by the map's broken-link count); home's `VS.nav.open` dropped its second argument.

## v1.1.2 — Holo Studio (2026-12-06)
Approved by the Operator.

- **Holo Studio** (`pages/system/holo-studio/`): build a page in any tab without code — notes with `[[Page title]]` links (click to open or create), headings (sections), cards, media (link or attached file), link lists, data rows, callouts, quotes, dividers. Live preview, backlinks ("Linked from"), renaming keeps links.
- **Drafts on the field**: new pages are saved in the browser (text in localStorage, attached files in IndexedDB) and appear in their tab as **draft** tiles that open like any page. Once the exported page is live, the draft tile steps aside.
- **Export**: this page / with linked pages / all drafts → zip of page folders + merged `index.json`, validated before download.
- **Field**: every tab shows a **+ New page** tile; wheel **Create** → New page · Holo Studio · AI Studio.
- **AI Studio**: the former Studio (`system/studio` → `system/ai-studio`).
- Fixes: references left on `sys/` after the rename (home wheel, About, GitHub viewer, Welcome); CSS custom properties dropped by the `el()` helper (tag/stat/timeline/card colours); attached images on draft pages stayed blank.
- Cards block: optional per-card `color`.

## v1.1.1 — Four tabs (2026-12-06)
- Tabs (sources) are **Fatiha** (opening), **Operator** (yours, the default for new pages), **Community**, **System**.
- New Operator welcome page; author tags are `operator` or `system`; documentation and CLI messages follow the new names.
- Removed pages listed in the Community and Operator indexes after the 2026-12-06 cleanup.

## v1.1.0 — Period One
- Statusbar replaces the navbar; all navigation in the radial wheel; touch (edge swipe), command palette (`/`), split view, pop-out, cast, fullscreen, installable PWA with service worker, lite mode, System pages (About, GitHub viewer, Studio).
