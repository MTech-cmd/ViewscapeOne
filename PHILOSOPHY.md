# Viewscape One — Philosophy

Viewscape One is a holographic data field: every page is a window, every window is yours.
These are the ideas the project keeps coming back to. When a feature and a principle disagree, the principle wins.

## 1. Show data neatly
- Few strong sections beat many weak ones. Lead with a summary, then numbers and charts, then detail, then sources.
- Write real, specific content. Never present invented facts as real — label fictional or estimated numbers.
- Keep facts, observations and unverified details visibly apart (Holo Print's *Verified · Note · Caution · Important* panels exist for this).
- The look supports the information; it never buries it.

## 2. A page is a folder
- `pages/<tab>/<slug>/` with a `page.json` (or its own HTML) is the whole contract. No database, no build step.
- Anything that can be a page — a dashboard, a game, a note, an AI-written briefing — can live on the field.
- Tabs are owners: **Fatiha** opens the field, **Operator** is yours, **Community** is what you ship with it, **Holo** is the app suite, **System** keeps the machinery.

## 3. Build-free, dependency-free, readable
- Vanilla HTML, CSS and JavaScript. Open a file and you can read what it does.
- No runtime packages. If a feature needs a library, write the small part you need.
- Static hosting is enough: GitHub Pages, a USB stick, a local folder served by anything.
- The desktop app wraps the same files; it adds a door, not a second codebase. Its tools (Electron) are for building the installer, never for the pages.

## 4. Your data stays yours
- Drafts live in the browser that made them until you export them. Nothing is uploaded anywhere.
- Hover previews, maps and prints are made on your device from your pages.
- No accounts, no tracking, no telemetry.
- In the desktop app, pages you add live in your own library folder, in plain files you can open, copy and back up.

## 5. Navigation is a gesture
- The radial wheel carries every action; the statusbar only shows state.
- Hover (or long-press) to look before you go. Everything that points somewhere can be previewed.
- Colour always means something — and the screen says what.

## 6. Light on the device
- Lite mode is automatic on weak hardware; it is a first-class experience, not a fallback.
- Pause what nobody is looking at. Never trade stability for a flourish.

## 7. The Holo ecosystem
- **Holo Studio** — make pages by hand: notes, links, cards, media.
- **Holo Map** — see how everything connects, five ways (Reactor, Neural, Globe, Radar, Lite).
- **Holo Print** — turn any page into a designed document. A print in Paper mode is a **Holopaper**: it assumes it will be read away from a screen, so every link and video is written out.
- Holo apps share one visual language and one rule: they work on your pages, in your browser.

## 8. Public by design
- Viewscape One is a public project. Personal material belongs in your own tabs and drafts, never in the framework.
- Documents produced by Viewscape One name only Viewscape One, Holo Print and Holopaper.

## 9. Made for everyone, not just its developer
- The desktop app is for people who never open a code editor. Anything you can do to your field, you do inside the interface: make, save, add, share, hide, remove, restore, print.
- A page travels as a zip. Drop it on the field and it is installed; share it and anyone with Viewscape One can drop it on theirs. No unzipping, no folders, no terminal.
- What ships with the app is read-only. Your additions sit on top in your library, so an update never eats your pages and a mistake is always one *Restore* away.
- Everything that comes in is checked: pages are validated, paths are confined to their own folder, oversized or malformed zips are refused, and you're told why.
- Pages never get the keys to the computer. They can ask the app for a few named things (save this page, save this PDF); the app decides, and links to the outside world open in your own browser.
- The website stays first-class. Where the app installs, the site still offers the zip and the command; the same page works in both.
