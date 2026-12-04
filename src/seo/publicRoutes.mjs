/**
 * Public sitemap registry. Only explicitly approved, currently reachable
 * public routes belong here; a public React route is not automatically
 * suitable for search indexing.
 * Keep SITE_ORIGIN aligned with index.html and public/robots.txt.
 */
export const SITE_ORIGIN = 'https://fxkontrol.com';
export const PUBLIC_ROUTES = [{ path: '/auth' }];

const escapeXml = value => String(value)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&apos;');

export function buildSitemapXml(routes = PUBLIC_ROUTES, origin = SITE_ORIGIN) {
  const base = new URL(origin);
  if (base.protocol !== 'https:' || base.username || base.password || base.pathname !== '/' || base.search || base.hash) {
    throw new Error('Sitemap origin must be an HTTPS origin');
  }
  const seen = new Set();
  const entries = routes.map(({ path }) => {
    if (typeof path !== 'string' || !/^\/(?!\/)[a-zA-Z0-9/_-]*$/.test(path)) {
      throw new Error('Invalid sitemap path');
    }
    const url = new URL(path, base).href;
    if (seen.has(url)) throw new Error('Duplicate sitemap URL: ' + path);
    seen.add(url);
    return '  <url>\n    <loc>' + escapeXml(url) + '</loc>\n  </url>';
  });
  return ['<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries, '</urlset>', ''].join('\n');
}
