# Viewscape One — Desktop

Viewscape One as an app for Windows, macOS and Linux (Electron). It is the same field, wheel and Holo apps as the website; only the way pages get in changes.

## Using it

| Goal | How |
|---|---|
| Make a page | **+ New page** on the field → Holo Studio → **Save this page**. It is on the field straight away. |
| Make a page with AI | System → AI Studio → paste the bundle → **Install page**. |
| Add pages someone sent you | Drop their `.zip` anywhere on the field, or wheel → Create → **Add pages**, or `Ctrl/⌘+O`. |
| Share a page | Holo Studio → **Share as zip**, or AI Studio → Manage → **Share zip**. |
| Hide, remove, restore | AI Studio → Manage. Your own pages are deleted; built-in pages are only put away and can be restored. |
| Save a PDF | Holo Print → **Save PDF** — saved through a normal save dialog. |

No source folders, no terminal, no unzipping.

## Where your pages live

Pages you add are kept in your **library**, in the app's user-data folder (File → *Open library folder*):

- Windows `%APPDATA%\Viewscape One\library`
- macOS `~/Library/Application Support/Viewscape One/library`
- Linux `~/.config/Viewscape One/library`

The library has the same shape as the project (`pages/<tab>/<slug>/` + `index.json`) plus `state.json` (what you hid or put away). The app's built-in pages are never modified. A page in the library with the same address as a built-in page replaces it on your field; removing it brings the built-in one back.

Drafts (Holo Studio) and settings stay in the app's own browser storage, as on the website.

## Building it (maintainers)

```bash
cd desktop
npm install        # Electron + electron-builder
npm start          # run from source (serves the project folder above)
npm test           # library + zip tests (plain Node, no Electron needed)
npm run dist       # installers for this OS → desktop/dist/
```

`npm run dist:win`, `dist:mac`, `dist:linux` build for one platform. The installer bundles the web files (`index.html`, `assets/`, `pages/`, `templates/`, config and docs) as `resources/web`.

## How it is put together

| File | Job |
|---|---|
| `main.js` | Window, menu, the `vs://app` protocol that serves pages (library first, then built-in), the bridge handlers, PDF saving (hidden window + `printToPDF`). |
| `preload.js` | Exposes `window.vsDesktop` — the only thing pages can reach. Pages in frames use `window.top.vsDesktop` (the web code calls it `VS.desktop`). |
| `library.js` | Install / import zip / remove / restore / hide / list / export, and serving. Validates every page with `assets/js/vs.validate.js`, refuses unsafe paths, writes each page atomically. |
| `zip.js` | Small zip reader/writer on Node's zlib, with zip-bomb limits. |

Security: `contextIsolation`, `sandbox`, no Node in pages, bridge calls accepted only from `vs://app`, external links open in your browser, navigation away from the app is blocked.

## Known limits

- Fonts come from Google Fonts on the website; offline the app falls back to system fonts.
- The service worker is not used in the app (it isn't needed: everything is local).
