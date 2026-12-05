import { describe, expect, it } from 'vitest';
import { resolveViewportShortcut } from '../viewportShortcuts';

function key(key: string, init: KeyboardEventInit = {}) {
  return new KeyboardEvent('keydown', { key, cancelable: true, ...init });
}
describe('visual viewport shortcuts', () => {
  it('distinguishes framing, maximize and cancel', () => {
    expect(resolveViewportShortcut(key('f'), false, false)).toBe('frame-selection-or-all');
    expect(resolveViewportShortcut(key('F', { shiftKey: true }), false, false)).toBe('maximize');
    expect(resolveViewportShortcut(key('Home'), false, false)).toBe('frame-all');
    expect(resolveViewportShortcut(key('Escape'), false, false)).toBe('cancel-view');
  });
  it('does not steal modified, repeated or already handled keys', () => {
    for (const init of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { repeat: true }, { isComposing: true }]) {
      expect(resolveViewportShortcut(key('f', init), false, false)).toBeNull();
    }
    const event = key('f');
    event.preventDefault();
    expect(resolveViewportShortcut(event, false, false)).toBeNull();
  });
  it('leaves active panels and pointer-lock navigation alone', () => {
    expect(resolveViewportShortcut(key('f'), true, false)).toBeNull();
    expect(resolveViewportShortcut(key('Home'), false, true)).toBeNull();
    expect(resolveViewportShortcut(key('Escape'), false, true)).toBeNull();
  });
  it('preserves native form and dialog interactions', () => {
    const container = document.createElement('div');
    container.innerHTML = '<select></select><div contenteditable="true"><span></span></div><div role="dialog"><button></button></div><input>';
    for (const selector of ['select', 'span', 'button', 'input']) {
      const el = container.querySelector(selector)!;
      let result: unknown = 'not-called';
      el.addEventListener('keydown', event => { result = resolveViewportShortcut(event as KeyboardEvent, false, false); });
      el.dispatchEvent(key('Home'));
      expect(result).toBeNull();
    }
  });
});
