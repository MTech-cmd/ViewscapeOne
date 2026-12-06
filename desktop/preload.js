/* Viewscape One Desktop — the only door between the pages and the computer. Pages see window.vsDesktop; nothing else. */
'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const call = (ch, ...a) => ipcRenderer.invoke(ch, ...a).then(r => { if (!r || !r.ok) throw new Error((r && r.error) || 'Desktop action failed'); delete r.ok; return r; });

contextBridge.exposeInMainWorld('vsDesktop', {
  platform: process.platform,
  installFiles: files => call('lib:install', files),          // { 'pages/<tab>/<slug>/<file>': string | Uint8Array } → { installed, errors }
  importZip: bytes => call('lib:importZip', bytes),           // Uint8Array of a .zip → { installed, errors }
  pickZip: () => call('lib:pickZip'),                         // file dialog → { installed, errors, canceled }
  removePage: (src, slug) => call('lib:remove', src, slug),
  restorePage: ref => call('lib:restore', ref),
  setHidden: (src, slug, hidden) => call('lib:setHidden', src, slug, hidden),
  listLibrary: () => call('lib:list'),
  exportPage: (src, slug) => call('lib:exportPage', src, slug),
  revealLibrary: () => call('lib:reveal'),
  savePdf: opts => call('pdf:save', opts),                    // { name, size, ref } → { path }
  info: () => call('app:info')
});
