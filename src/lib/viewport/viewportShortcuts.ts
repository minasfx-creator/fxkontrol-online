/** Visual viewport shortcuts only. Do not intercept native form or modal input. */
export type ViewportShortcut = 'frame-selection-or-all' | 'frame-all' | 'maximize' | 'cancel-view';

export function resolveViewportShortcut(event: KeyboardEvent, activePanel: boolean, pointerLocked: boolean): ViewportShortcut | null {
  if (event.defaultPrevented || event.isComposing || event.repeat || event.ctrlKey || event.metaKey || event.altKey || pointerLocked || activePanel) return null;
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest('input, textarea, select, [role="textbox"], [role="combobox"], [contenteditable]:not([contenteditable="false"]), [role="dialog"], [aria-modal="true"]')) return null;
  const key = event.key.toLowerCase();
  if (key === 'f') return event.shiftKey ? 'maximize' : 'frame-selection-or-all';
  if (event.shiftKey) return null;
  if (key === 'home') return 'frame-all';
  if (key === 'escape') return 'cancel-view';
  return null;
}
