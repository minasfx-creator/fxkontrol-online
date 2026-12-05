import { test as base, expect, type Page } from '@playwright/test';
import fs from 'node:fs';

/** The project ref the app's Supabase client uses, from the committed .env. */
function supabaseRef(): string {
  const env = fs.readFileSync('.env', 'utf8');
  const url = /VITE_SUPABASE_URL\s*=\s*"?([^"\n]+)"?/.exec(env)?.[1] ?? '';
  return new URL(url).host.split('.')[0];
}

function fakeSession() {
  const now = Math.floor(Date.now() / 1000);
  return {
    access_token: 'x.eyJzdWIiOiIxIn0.x', token_type: 'bearer', expires_in: 86400, expires_at: now + 86400, refresh_token: 'e2e',
    user: {
      id: '00000000-0000-0000-0000-000000000001', aud: 'authenticated', role: 'authenticated',
      email: 'e2e@example.com', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString(),
    },
  };
}

type Fixtures = {
  /** Uncaught page errors seen during the test. */
  pageErrors: string[];
  /** The editor, signed in with a stub session, past the world picker. */
  editor: Page;
};

export const test = base.extend<Fixtures>({
  pageErrors: async ({ page }, provide) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
    await provide(errors);
  },
  editor: async ({ page, context, pageErrors: _errors }, provide) => {
    const ref = supabaseRef();
    await context.addInitScript(([key, session]) => {
      localStorage.setItem(key, JSON.stringify(session));
    }, [`sb-${ref}-auth-token`, fakeSession()] as const);
    await context.route(/supabase\.co/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
    await context.route((u) => !/^http:\/\/127\.0\.0\.1/.test(u.toString()) && !/supabase\.co/.test(u.toString()), (r) => r.abort());
    await page.goto('/editor');
    await expect(page.locator('[data-sky-canvas] canvas').first()).toBeVisible({ timeout: 60_000 });
    const generic = page.getByText('Mundo Genérico');
    if (await generic.isVisible().catch(() => false)) await generic.click();
    await provide(page);
  },
});

export { expect };

/** Runs code against an app module through the dev server (same instance as the app). */
export function inApp<T>(page: Page, modulePath: string, body: string, arg?: unknown): Promise<T> {
  return page.evaluate(async ([path, src, a]) => {
    const mod = await import(/* @vite-ignore */ path as string);
    return new Function('m', 'arg', `return (async () => { ${src} })();`)(mod, a);
  }, [modulePath, body, arg] as const) as Promise<T>;
}
