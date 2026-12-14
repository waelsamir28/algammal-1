const { app, BrowserWindow, dialog, shell } = require('electron');
const { spawn } = require('node:child_process');
const path = require('node:path');
const net = require('node:net');
const http = require('node:http');
const fs = require('node:fs');

let server;
let quitting = false;
const lock = app.requestSingleInstanceLock();
if (!lock) app.quit();
app.on('second-instance', () => { const win = BrowserWindow.getAllWindows()[0]; if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

function freePort() {
  return new Promise((resolve, reject) => {
    const socket = net.createServer();
    socket.on('error', reject);
    socket.listen(0, '127.0.0.1', () => { const port = socket.address().port; socket.close(() => resolve(port)); });
  });
}
function runInit(script, env, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script], { env, cwd, windowsHide: true });
    let output = '';
    child.stdout.on('data', chunk => output += chunk);
    child.stderr.on('data', chunk => output += chunk);
    child.on('error', reject);
    child.on('exit', code => code === 0 ? resolve() : reject(new Error(`Database initialization failed (${code}):\n${output}`)));
  });
}
function waitForServer(port, child) {
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + 90000;
    let ended = false;
    child.once('exit', code => { ended = true; reject(new Error(`Local server exited (${code}).`)); });
    function check() {
      if (ended) return;
      if (Date.now() > deadline) return reject(new Error('Local server did not start in time.'));
      const req = http.get(`http://127.0.0.1:${port}/api/health`, res => {
        res.resume();
        if (res.statusCode === 200) resolve(); else setTimeout(check, 500);
      });
      req.on('error', () => setTimeout(check, 500));
      req.setTimeout(3000, () => req.destroy());
    }
    check();
  });
}
async function start() {
  const serverDir = path.join(process.resourcesPath, 'server');
  const dataDir = path.join(app.getPath('userData'), 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  const port = await freePort();
  const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1', NODE_ENV: 'production', HOSTNAME: '127.0.0.1', PORT: String(port), ALGAMMAL_DATA_DIR: dataDir, ALGAMMAL_MIGRATIONS_DIR: path.join(process.resourcesPath, 'drizzle') };
  await runInit(path.join(serverDir, 'init.cjs'), env, serverDir);
  server = spawn(process.execPath, [path.join(serverDir, 'server.js')], { env, cwd: serverDir, windowsHide: true });
  let errorOutput = '';
  server.stderr.on('data', chunk => { errorOutput = (errorOutput + chunk).slice(-10000); });
  server.on('error', err => { if (!quitting) dialog.showErrorBox('Algammal Print', err.message); });
  server.on('exit', () => { if (!quitting) { dialog.showErrorBox('Algammal Print', `The local server stopped unexpectedly.\n${errorOutput}`); app.quit(); } });
  await waitForServer(port, server);
  const win = new BrowserWindow({ width: 1440, height: 900, minWidth: 900, minHeight: 600, autoHideMenuBar: true, webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, plugins: true } });
  const origin = `http://127.0.0.1:${port}`;
  win.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      // Permit only our own PDF viewer in a sandboxed child window.
      if (parsed.origin === origin && parsed.pathname === '/api/files') {
        return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, plugins: true } } };
      }
      if (['http:', 'https:'].includes(parsed.protocol) && parsed.origin !== origin) shell.openExternal(url);
    } catch { /* Invalid URL: deny. */ }
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => { if (new URL(url).origin !== origin) event.preventDefault(); });
  await win.loadURL(origin);
}
if (lock) app.whenReady().then(start).catch(err => { dialog.showErrorBox('Algammal Print', `Could not start the application.\n${err.message}`); app.quit(); });
app.on('before-quit', () => { quitting = true; if (server) server.kill(); });
app.on('window-all-closed', () => app.quit());
