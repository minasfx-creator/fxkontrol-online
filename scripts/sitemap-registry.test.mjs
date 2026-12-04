import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSitemapXml, PUBLIC_ROUTES, SITE_ORIGIN } from '../src/seo/publicRoutes.mjs';

test('sitemap is deterministic, matches committed XML and uses the canonical origin', () => {
  const xml = buildSitemapXml();
  assert.equal(xml, buildSitemapXml());
  assert.equal(xml, readFileSync(new URL('../public/sitemap.xml', import.meta.url), 'utf8'));
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const robots = readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8');
  assert.ok(html.includes('rel="canonical" href="' + SITE_ORIGIN + '/"'));
  assert.ok(robots.includes('Sitemap: ' + SITE_ORIGIN + '/sitemap.xml'));
  assert.deepEqual(PUBLIC_ROUTES.map(r => r.path), ['/auth']);
});
test('rejects duplicate URLs and external or malformed paths', () => {
  for (const path of ['//other.example', '/a/../b', '/a?x=1', '/a#x']) {
    assert.throws(() => buildSitemapXml([{ path }]));
  }
  assert.throws(() => buildSitemapXml([{ path: '/auth' }, { path: '/auth' }]));
  assert.throws(() => buildSitemapXml([], 'http://example.com'));
});
