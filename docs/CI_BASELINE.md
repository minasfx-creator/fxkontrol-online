# CI baseline and sitemap recovery

Verified run: https://github.com/minasfx-creator/fxkontrol-online/actions/runs/47446836306
- npm clean install, audit fixture, local import report, 88 Vitest test files and production build passed.
- Audit: 871 source files; 24 unresolved local references: 5 SkyCanvas V2, 14 SwarmGPT, 5 VVIZ. Report mode is intentionally not a zero-error gate yet.
- Build warning: src/seo/publicRoutes.mjs missing after historical revert. Reintroduced a conservative registry based on the actual App routes; only /auth, already included in the old sitemap, is retained. The protected root and obsolete routes are excluded. No new page is advertised and no access setting changes. Origin chosen to match index.html canonical and robots.txt (.com), not independently verified as the production host. No fabricated lastmod date. The generator avoids rewriting identical content.
- Datadog run https://github.com/minasfx-creator/fxkontrol-online/actions/runs/47446836304 failed because API/application keys were unavailable. Configure authorized DD_API_KEY and DD_APP_KEY in GitHub Actions secrets if Datadog is intended to run. Never put secret values into source. The monitor remains unchanged and failure is not suppressed.
- The new sitemap tests are added to the existing repository-audit command. New CI results are required before merging. No production deployment or physical-control changes.
