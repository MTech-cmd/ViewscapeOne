/* Viewscape One Desktop — Electron main process.
 * Serves the app from a private vs://app/ scheme (fetch works, unlike file://), answers from your library first
 * (library.js), and gives the pages a small, explicit bridge (preload.js): install / import / remove pages, save PDFs.
 * No Node in the pages, no remote content with privileges, external links open in your browser.
 */
'use strict';
const { app, BrowserWindow, protocol, ipcMain, dialog, shell, Menu } = require('electron');
const fs = require('fs');
const path = require('path');
const { Library } = require('./library');

protocol.registerSchemesAsPrivileged([{ scheme: 'vs', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);

const WEB = app.isPackaged ? path.join(process.resourcesPath, 'web') : path.join(__dirname, '..');
const HOME = 'vs://app/index.html';
let lib = null;

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });

const prefs = () => ({ preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true, spellcheck: true });
function createWindow(url = HOME, opts = {}) {
  const w = new BrowserWindow({ width: 1440, height: 920, minWidth: 980, minHeight: 640, backgroundColor: '#05030a', title: 'Viewscape One', autoHideMenuBar: true, show: opts.show !== false,
    icon: path.join(WEB, 'assets/icons/icon-512.png'), webPreferences: prefs() });
  w.webContents.setWindowOpenHandler(({ url: u }) => {
    if (u.startsWith('vs://app/')) return { action: 'allow', overrideBrowserWindowOptions: { backgroundColor: '#05030a', autoHideMenuBar: true, webPreferences: prefs() } };   // pop-out / new window
    if (/^(https?:|mailto:)/i.test(u)) shell.openExternal(u);
    return { action: 'deny' };
  });
  w.webContents.on('will-navigate', (e, u) => { if (!u.startsWith('vs://app/')) { e.preventDefault(); if (/^(https?:|mailto:)/i.test(u)) shell.openExternal(u); } });
  w.loadURL(url);
  return w;
}

/* ---------- vs://app/… → library first, then the built-in pages; Range requests so videos can seek ---------- */
async function serve(req) {
  const u = new URL(req.url);
  if (u.hostname !== 'app') return new Response('Not found', { status: 404 });
  const r = lib.resolve(u.pathname);
  if (r.status !== 200) return new Response(r.status === 403 ? 'Forbidden' : 'Not found', { status: r.status, headers: { 'content-type': 'text/plain' } });
  const headers = { 'content-type': r.type, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' };
  if (r.body != null) return new Response(r.body, { headers });
  const size = (await fs.promises.stat(r.file)).size, range = req.headers.get('range');
  const m = range && /^bytes=(\d*)-(\d*)$/.exec(range);
  if (m) {
    const start = m[1] ? +m[1] : Math.max(0, size - +m[2]), end = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1;
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
    const fh = await fs.promises.open(r.file, 'r'), buf = Buffer.alloc(end - start + 1);
    try { await fh.read(buf, 0, buf.length, start); } finally { await fh.close(); }
    return new Response(buf, { status: 206, headers: { ...headers, 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': String(buf.length) } });
  }
  return new Response(await fs.promises.readFile(r.file), { headers: { ...headers, 'accept-ranges': 'bytes', 'content-length': String(size) } });
}

/* ---------- the bridge: every call returns { ok, … } or { ok:false, error } ---------- */
const handle = (ch, fn) => ipcMain.handle(ch, async (e, ...a) => {
  if (!e.senderFrame || !e.senderFrame.url.startsWith('vs://app/')) return { ok: false, error: 'Not allowed' };
  try { return { ok: true, ...(await fn(e, ...a)) }; } catch (err) { return { ok: false, error: err.message }; }
});
const toFiles = files => Object.fromEntries(Object.entries(files || {}).map(([k, v]) => [k, typeof v === 'string' ? v : Buffer.from(v)]));
const winOf = e => BrowserWindow.fromWebContents(e.sender);

function registerBridge() {
  handle('lib:install', (e, files) => lib.install(toFiles(files)));
  handle('lib:importZip', (e, bytes) => lib.importZip(Buffer.from(bytes)));
  handle('lib:pickZip', async e => {
    const r = await dialog.showOpenDialog(winOf(e), { title: 'Add pages to Viewscape One', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Viewscape pages', extensions: ['zip'] }] });
    const out = { installed: [], errors: [] };
    if (!r.canceled) for (const f of r.filePaths) { try { const x = lib.importZip(await fs.promises.readFile(f)); out.installed.push(...x.installed); out.errors.push(...x.errors.map(m => `${path.basename(f)}: ${m}`)); } catch (err) { out.errors.push(`${path.basename(f)}: ${err.message}`); } }
    return { ...out, canceled: r.canceled };
  });
  handle('lib:remove', (e, src, slug) => lib.remove(src, slug));
  handle('lib:restore', (e, ref) => lib.restore(ref));
  handle('lib:setHidden', (e, src, slug, hidden) => lib.setHidden(src, slug, hidden));
  handle('lib:list', () => lib.list());
  handle('lib:reveal', async () => { await shell.openPath(lib.lib); return {}; });
  handle('lib:exportPage', async (e, src, slug) => {
    const buf = lib.exportPage(src, slug);
    const r = await dialog.showSaveDialog(winOf(e), { title: 'Share page', defaultPath: path.join(app.getPath('documents'), `viewscape-${src}-${slug}.zip`), filters: [{ name: 'Zip', extensions: ['zip'] }] });
    if (r.canceled) return { path: null };
    await fs.promises.writeFile(r.filePath, buf); return { path: r.filePath };
  });
  /* PDFs: Holo Print may live inside the field's viewer frame, so the document is rendered in its own hidden window
     (same settings — they live in this app's storage), printed there at real size, then saved where you choose. */
  handle('pdf:save', async (e, o = {}) => {
    const url = `vs://app/pages/holo/print/index.html#ref=${encodeURIComponent(o.ref || '')}&render=1`;
    const w = createWindow(url, { show: false });
    try {
      const t0 = Date.now();
      while (Date.now() - t0 < 180000) {   /* a whole collection (apps included) can take a while */ if (await w.webContents.executeJavaScript('window.__hpReady === true').catch(() => false)) break; await new Promise(r => setTimeout(r, 250)); }
      const data = await w.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true, margins: { marginType: 'none' } });
      const name = String(o.name || 'viewscape.pdf').replace(/[\\/:*?"<>|]+/g, '').slice(0, 120) || 'viewscape.pdf';
      const r = await dialog.showSaveDialog(winOf(e), { title: 'Save PDF', defaultPath: path.join(app.getPath('documents'), name), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
      if (r.canceled) return { path: null };
      await fs.promises.writeFile(r.filePath, data); return { path: r.filePath };
    } finally { w.destroy(); }
  });
  handle('app:info', () => ({ version: app.getVersion(), library: lib.lib, platform: process.platform }));
}

function buildMenu() {
  const send = js => { const w = BrowserWindow.getFocusedWindow(); w && w.webContents.executeJavaScript(js).catch(() => { }); };
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
    { label: 'File', submenu: [
      { label: 'Add pages from zip…', accelerator: 'CmdOrCtrl+O', click: () => send('window.VS && VS.desktopImport && VS.desktopImport()') },
      { label: 'New window', accelerator: 'CmdOrCtrl+N', click: () => createWindow() },
      { label: 'Open library folder', click: () => shell.openPath(lib.lib) },
      { type: 'separator' }, process.platform === 'darwin' ? { role: 'close' } : { role: 'quit' }] },
    { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
    { role: 'windowMenu' },
    { label: 'Help', submenu: [{ label: 'Viewscape One on GitHub', click: () => shell.openExternal('https://github.com/MTech-cmd/ViewscapeOne') }] }
  ]));
}

app.whenReady().then(() => {
  lib = new Library({ webRoot: WEB, libRoot: path.join(app.getPath('userData'), 'library') });
  protocol.handle('vs', serve);
  registerBridge(); buildMenu(); createWindow();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
