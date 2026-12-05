import { test, expect, inApp } from './fixtures';

const STORE = '/src/store/useProjectStore.ts';
const SCENE = '/src/store/useSceneStore.ts';

test('the editor opens with a live 3D view and no page errors', async ({ editor, pageErrors }) => {
  await expect(editor.locator('[data-sky-canvas] canvas').first()).toBeVisible();
  await editor.waitForTimeout(2000);
  expect(pageErrors).toEqual([]);
});

test('Ctrl+Z / Ctrl+Shift+Z undo and redo a scenic model', async ({ editor }) => {
  await inApp(editor, SCENE, `m.useSceneStore.getState().addSiteModel({ id: 'e2e-stage', name: 'Palco', url: 'blob:none', position: [0,0,0], rotation: [0,0,0], scale: 1, visible: false, source: 'e2e' });`);
  const count = () => inApp<number>(editor, SCENE, `return m.useSceneStore.getState().siteModels.length;`);
  expect(await count()).toBe(1);
  await editor.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => {});
  await editor.keyboard.press('Control+z');
  await expect.poll(count).toBe(0);
  await expect(editor.getByText('Desfeito: Adicionar modelo 3D')).toBeVisible();
  await editor.keyboard.press('Control+Shift+z');
  await expect.poll(count).toBe(1);
});

test('a cue resize follows the pointer and Escape puts it back', async ({ editor }) => {
  await inApp(editor, STORE, `
    const s = m.useProjectStore.getState();
    s.setDuration(60);
    s.addTimelineItem({ id: 'e2e-cue', effectId: 'mort-01', startTime: 4, trackIndex: 0, position: { x: 0, y: 0, z: 0 } });
  `);
  const handle = editor.getByRole('separator', { name: /Ajustar duração de Chrysanthemum/ }).first();
  // The timeline may start collapsed.
  if (!(await handle.isVisible().catch(() => false))) await editor.getByRole('button', { name: 'Timeline', exact: true }).click();
  await expect(handle).toBeVisible();
  const box = (await handle.boundingBox())!;
  const override = () => inApp<number | null>(editor, STORE, `return m.useProjectStore.getState().timelineItems.find(i => i.id === 'e2e-cue').durationOverride ?? null;`);
  const before = await override();

  await editor.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await editor.mouse.down();
  for (let i = 1; i <= 8; i++) await editor.mouse.move(box.x + box.width / 2 + i * 10, box.y + box.height / 2);
  await expect.poll(override).not.toBe(before);
  await editor.keyboard.press('Escape');
  await editor.mouse.up();
  await expect.poll(override).toBe(before);
});
