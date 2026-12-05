/**
 * FX KONTROL — Electron main process.
 *
 * The Vite build (dist/, built with --base ./) is served from a private
 * app://fxkontrol origin instead of file://. A real origin lets the page run
 * with web security ON: module scripts, fetch and storage follow the normal
 * browser rules, and nothing needs `webSecurity: false`.
 *
 * Hardening:
 *  - The GPU process keeps its sandbox. The GPU blocklist is still
 *    bypassed, as before: on a blocklisted driver Chromium would turn WebGL
 *    off and the 3D editor would stay blank.
 *  - New windows: http(s)/mailto open in the system browser; blank windows
 *    (print sheets) open sandboxed without the preload; anything else is
 *    refused. The app window cannot be navigated away from the app.
 */
const { app, BrowserWindow, shell, Menu, protocol, net } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

const SCHEME = 'app';
const HOST = 'fxkontrol';
const ORIGIN = `${SCHEME}://${HOST}`;

// Must run before app.ready.
protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

// WebGPU where Chromium does not enable it by default (Linux); GPU raster.
app.commandLine.appendSwitch('enable-unsafe-webgpu');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('ignore-gpu-blocklist');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.ico': 'image/x-icon', '.avif': 'image/avif', '.ktx2': 'image/ktx2',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream',
  '.hdr': 'application/octet-stream', '.exr': 'application/octet-stream',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml',
};

/** Maps an app:// request to a file inside dist/, or null if it is outside. */
function resolveDistFile(distRoot, requestUrl) {
  const url = new URL(requestUrl);
  if (url.host !== HOST) return null;
  let rel;
  try { rel = decodeURIComponent(url.pathname); } catch { return null; }
  // Routes (no extension) are the single-page app.
  if (rel === '/' || path.extname(rel) === '') rel = '/index.html';
  const file = path.normalize(path.join(distRoot, rel));
  return file.startsWith(distRoot + path.sep) ? file : null;
}

function serveApp() {
  const distRoot = path.join(app.getAppPath(), 'dist');
  protocol.handle(SCHEME, async (request) => {
    const file = resolveDistFile(distRoot, request.url);
    if (!file) return new Response('Not found', { status: 404 });
    const res = await net.fetch(pathToFileURL(file).toString());
    if (!res.ok) return new Response('Not found', { status: 404 });
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    return new Response(res.body, { status: 200, headers: { 'content-type': type } });
  });
}

const isExternal = (url) => /^(https?:|mailto:)/i.test(url);
const isApp = (url) => url === ORIGIN || url.startsWith(`${ORIGIN}/`);

/** Same rules for every window the app opens. */
function guardContents(contents) {
  contents.setWindowOpenHandler(({ url }) => {
    if (isExternal(url)) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    // Print sheets (labels, rack charts) are written into a blank window.
    if (url === '' || url === 'about:blank') {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          autoHideMenuBar: true,
          webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
        },
      };
    }
    return { action: 'deny' };
  });
  contents.on('will-navigate', (event, url) => {
    if (isApp(url)) return;
    event.preventDefault();
    if (isExternal(url)) shell.openExternal(url);
  });
  contents.on('will-attach-webview', (event) => event.preventDefault());
}

app.on('web-contents-created', (_e, contents) => guardContents(contents));

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1600,
    height: 960,
    minWidth: 1280,
    minHeight: 720,
    title: 'FX KONTROL',
    icon: path.join(app.getAppPath(), 'dist', 'pwa-icon-512.png'), // public/ is not packaged; Vite copies it to dist/
    backgroundColor: '#0a0a0f',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
    show: false,
    frame: true,
    titleBarStyle: 'default',
  });

  mainWindow.loadURL(`${ORIGIN}/index.html`);

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    mainWindow.focus();
  });

  mainWindow.on('closed', () => { mainWindow = null; });
}

Menu.setApplicationMenu(null);

app.whenReady().then(() => {
  serveApp();
  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

module.exports = { resolveDistFile };
