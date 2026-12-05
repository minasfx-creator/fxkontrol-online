const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { resolveDistFile, isApp, windowOpenDecision } = require('./appProtocol');

const dist = path.resolve('/opt/fxk/dist');

test('serves files inside dist and routes to index.html', () => {
  assert.equal(resolveDistFile(dist, 'app://fxkontrol/index.html'), path.join(dist, 'index.html'));
  assert.equal(resolveDistFile(dist, 'app://fxkontrol/assets/a.js'), path.join(dist, 'assets/a.js'));
  assert.equal(resolveDistFile(dist, 'app://fxkontrol/'), path.join(dist, 'index.html'));
  assert.equal(resolveDistFile(dist, 'app://fxkontrol/editor'), path.join(dist, 'index.html'));
});

test('refuses traversal, other hosts and other schemes', () => {
  assert.equal(resolveDistFile(dist, 'app://fxkontrol/..%2F..%2Fetc%2Fpasswd.txt'), null);
  // The URL parser already folds %2e%2e segments at the root, so this stays inside dist.
  assert.equal(resolveDistFile(dist, 'app://fxkontrol/%2e%2e/a.json'), path.join(dist, 'a.json'));
  assert.equal(resolveDistFile(dist, 'app://fxkontrol/a/..%2f..%2f..%2fx.json'), null);
  assert.equal(resolveDistFile(dist, 'app://other/index.html'), null);
  assert.equal(resolveDistFile(dist, 'file:///etc/passwd'), null);
  assert.equal(resolveDistFile(dist, 'app://fxkontrol/%E0%A4%A.js'), null);
  assert.equal(resolveDistFile(dist, 'not a url'), null);
});

test('only the app origin counts as the app', () => {
  assert.equal(isApp('app://fxkontrol/editor'), true);
  assert.equal(isApp('app://fxkontrol'), true);
  assert.equal(isApp('app://fxkontrol.evil/x'), false);
  assert.equal(isApp('https://fxkontrol/x'), false);
});

test('new windows: browser for web links, sandboxed blank for print, nothing else', () => {
  assert.equal(windowOpenDecision('https://example.com'), 'external');
  assert.equal(windowOpenDecision('mailto:a@b.c'), 'external');
  assert.equal(windowOpenDecision('about:blank'), 'blank');
  assert.equal(windowOpenDecision(''), 'blank');
  assert.equal(windowOpenDecision('file:///C:/Windows/system32'), 'deny');
  assert.equal(windowOpenDecision('app://fxkontrol/index.html'), 'deny');
  assert.equal(windowOpenDecision('javascript:alert(1)'), 'deny');
});
