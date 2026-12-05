import { test, expect } from './fixtures';
import type { Page, Locator } from '@playwright/test';

/** The element's centre is on screen and a click there reaches it. */
async function reachable(page: Page, target: Locator) {
  const box = await target.boundingBox();
  expect(box, 'element has a box').not.toBeNull();
  const vp = page.viewportSize()!;
  const cx = box!.x + box!.width / 2, cy = box!.y + box!.height / 2;
  expect(cx).toBeGreaterThanOrEqual(0); expect(cy).toBeGreaterThanOrEqual(0);
  expect(cx).toBeLessThanOrEqual(vp.width); expect(cy).toBeLessThanOrEqual(vp.height);
  const hit = await target.evaluate((el, [x, y]) => { const h = document.elementFromPoint(x, y); return !!h && (h === el || el.contains(h)); }, [cx, cy]);
  expect(hit, 'nothing covers it').toBe(true);
}

test.describe('short laptop screen (1093×520, like 1366×768 at 125 % zoom)', () => {
  test.use({ viewport: { width: 1093, height: 520 } });

  test('the Joi assistant fits the screen and closes with its X', async ({ editor }) => {
    await editor.getByRole('button', { name: 'Abrir assistente Joi' }).click();
    const panel = editor.getByRole('dialog', { name: 'Assistente Joi' });
    await expect(panel).toBeVisible();
    const box = (await panel.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(520);
    const close = editor.getByRole('button', { name: 'Fechar JOI' });
    await reachable(editor, close);
    await close.click();
    await expect(panel).toHaveCount(0);
  });

  test('a tall dialog fits the screen and keeps its X on screen while scrolled', async ({ editor }) => {
    await editor.locator('button[title="Formations"]').first().click();
    const dialog = editor.getByRole('dialog').first();
    await expect(dialog).toBeVisible();
    const box = (await dialog.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(520);
    await dialog.locator('[data-dialog-box]').evaluate((el) => { el.scrollTop = el.scrollHeight; });
    const close = dialog.getByRole('button', { name: 'Fechar' }).last();
    await reachable(editor, close);
    await close.click();
    await expect(editor.getByRole('dialog')).toHaveCount(0);
  });
});

test.describe('small phone (iPhone SE)', () => {
  test.use({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true });

  test('the Joi X sits in its header, clear of the main-menu button', async ({ editor }) => {
    await editor.getByRole('button', { name: 'Abrir assistente Joi' }).click();
    const close = editor.getByRole('button', { name: 'Fechar JOI' });
    await expect(close).toBeVisible();
    await reachable(editor, close);
    await expect(editor.getByRole('button', { name: 'Abrir menu principal' })).toBeHidden();
    await close.click();
    await expect(editor.getByRole('dialog', { name: 'Assistente Joi' })).toHaveCount(0);
    await expect(editor.getByRole('button', { name: 'Abrir menu principal' })).toBeVisible();
  });
});
