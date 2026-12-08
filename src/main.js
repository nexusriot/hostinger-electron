'use strict';

const { app, BrowserWindow, ipcMain, Menu, shell, clipboard } = require('electron');
const path = require('path');
const { HostingerClient } = require('./hostinger-client');
const { OPERATIONS, SPEC_VERSION } = require('./api-catalog');
const { OpsLog } = require('./ops-log');
const { ConfigStore } = require('./config');
const { webURL, sshCommand } = require('./links');

let cfg, client, win;

const opsLog = new OpsLog();

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 980, minHeight: 620,
    title: 'Hostinger', backgroundColor: '#0f0a1e',
    // The preload only needs contextBridge + ipcRenderer, both available to a
    // sandboxed renderer — so the renderer gets no Node access at all.
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  // The window only ever shows the bundled UI. API responses are rendered as
  // text, but nothing they contain may open a window or navigate this one;
  // genuine links go through util:openExternal, which only accepts http(s).
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  // `--dev` opens devtools; either flag mirrors renderer diagnostics into the
  // terminal, so script errors are visible even when devtools are not.
  const dev = process.argv.includes('--dev');
  if (dev) win.webContents.openDevTools({ mode: 'detach' });
  if (dev || process.env.HOSTINGER_DEBUG) {
    win.webContents.on('console-message', (_e, level, message, line, source) => {
      process.stdout.write(`[renderer:${level}] ${source}:${line} ${message}\n`);
    });
    win.webContents.on('render-process-gone', (_e, details) => {
      process.stdout.write(`[renderer] process gone: ${details.reason}\n`);
    });
  }
}

function buildMenu() {
  const isMac = process.platform === 'darwin';
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(isMac ? [{ role: 'appMenu' }] : []),
    { label: 'File', submenu: [
      { label: 'Settings…', accelerator: 'CmdOrCtrl+,', click: () => win && win.webContents.send('open-settings') },
      { type: 'separator' }, isMac ? { role: 'close' } : { role: 'quit' },
    ] },
    { role: 'editMenu' },
    { label: 'View', submenu: [
      { label: 'Refresh', accelerator: 'CmdOrCtrl+R', click: () => win && win.webContents.send('refresh') },
      { role: 'toggleDevTools' }, { type: 'separator' },
      { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' },
    ] },
    { role: 'help', submenu: [
      { label: 'Hostinger panel', click: () => shell.openExternal('https://hpanel.hostinger.com') },
      { label: 'API tokens (get token)', click: () => shell.openExternal('https://hpanel.hostinger.com/profile/api') },
    ] },
  ]));
}

app.whenReady().then(() => {
  cfg = new ConfigStore(app.getPath('userData'));
  client = new HostingerClient({ tokenProvider: () => cfg.token, baseURLProvider: () => cfg.baseURL });
  buildMenu();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

// callable() resolves a dispatched name to a client method. Only the client's
// own API surface is reachable: no private helpers, and nothing inherited from
// Object.prototype (`constructor`, `toString`, …), which are functions too but
// are not part of the API.
function callable(method) {
  if (!client) return null;
  if (typeof method !== 'string' || !method || method.startsWith('_')) return null;
  if (method in Object.prototype) return null;
  const fn = client[method];
  return typeof fn === 'function' ? fn : null;
}

// generic dispatch: window.api.call(method, ...args)
ipcMain.handle('h:call', async (_evt, method, args) => {
  args = Array.isArray(args) ? args : [];
  const fn = callable(method);
  if (!fn) return { ok: false, error: 'unknown method: ' + method };
  try {
    const data = await fn.apply(client, args);
    opsLog.record(method, args, 'ok');
    return { ok: true, data, rate: client.rateLimit };
  } catch (e) {
    opsLog.record(method, args, 'ERROR: ' + e.message);
    return { ok: false, error: e.message, status: e.status, rate: client.rateLimit };
  }
});

// The renderer builds its forms and its API console from the same catalogue
// the client is generated from, so it never hard-codes an endpoint shape.
ipcMain.handle('api:catalog', async () => ({ ok: true, data: { specVersion: SPEC_VERSION, operations: OPERATIONS } }));

ipcMain.handle('config:get', async () => ({ ok: true, data: cfg.publicView() }));
ipcMain.handle('config:save', async (_e, partial) => {
  try { cfg.save(partial); return { ok: true, data: cfg.publicView() }; }
  catch (e) { return { ok: false, error: e.message }; }
});
ipcMain.handle('ops:list', async () => ({ ok: true, data: opsLog.list() }));

ipcMain.handle('ssh:command', async (_e, vmID, host) => {
  const o = cfg.sshFor(vmID, host);
  return { ok: true, data: sshCommand(o, host) };
});
ipcMain.handle('util:openExternal', async (_e, url) => {
  const href = webURL(url);
  if (!href) return { ok: false, error: 'refused: not an http(s) URL' };
  await shell.openExternal(href);
  return { ok: true };
});
ipcMain.handle('util:clipboard', async (_e, text) => { if (text) clipboard.writeText(String(text)); return { ok: true }; });
