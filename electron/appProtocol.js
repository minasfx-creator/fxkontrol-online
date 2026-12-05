/**
 * The desktop app's origin and window rules, kept free of `require('electron')`
 * so they can be tested with plain Node (see appProtocol.test.cjs).
 */
const path = require('path');

const SCHEME = 'app';
const HOST = 'fxkontrol';
const ORIGIN = `${SCHEME}://${HOST}`;

/** Maps an app:// request to a file inside dist/, or null if it is outside. */
function resolveDistFile(distRoot, requestUrl) {
  let url;
  try { url = new URL(requestUrl); } catch { return null; }
  if (url.protocol !== `${SCHEME}:` || url.host !== HOST) return null;
  let rel;
  try { rel = decodeURIComponent(url.pathname); } catch { return null; }
  // Routes (no extension) are the single-page app.
  if (rel === '/' || path.extname(rel) === '') rel = '/index.html';
  const file = path.normalize(path.join(distRoot, rel));
  return file.startsWith(distRoot + path.sep) ? file : null;
}

const isExternal = (url) => /^(https?:|mailto:)/i.test(url);
const isApp = (url) => url === ORIGIN || url.startsWith(`${ORIGIN}/`);

/**
 * What a window.open / target=_blank request becomes:
 * 'external' (system browser), 'blank' (sandboxed print sheet) or 'deny'.
 */
function windowOpenDecision(url) {
  if (isExternal(url)) return 'external';
  if (url === '' || url === 'about:blank') return 'blank';
  return 'deny';
}

module.exports = { SCHEME, HOST, ORIGIN, resolveDistFile, isExternal, isApp, windowOpenDecision };
