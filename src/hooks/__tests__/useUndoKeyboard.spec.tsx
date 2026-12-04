import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';

const undo = vi.hoisted(() => ({ canUndo: true, canRedo: true, undo: vi.fn(), redo: vi.fn() }));
vi.mock('@/store/useUndoStore', () => ({ useUndoStore: { getState: () => undo } }));
vi.mock('sonner', () => ({ toast: { info: vi.fn() } }));
vi.mock('@/store/useProjectStore', () => ({ useProjectStore: { getState: () => ({}) } }));
vi.mock('@/data/effectsLibraries/resolveEffect', () => ({ findEffectById: () => undefined }));

import { useUndoKeyboard } from '../useUndoKeyboard';
import { claimKeyEvent } from '@/lib/editorKeyActions';

const press = (init: KeyboardEventInit) => window.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, ...init }));

describe('useUndoKeyboard', () => {
  beforeEach(() => { undo.undo.mockClear(); undo.redo.mockClear(); });

  it('undoes on Ctrl+Z and redoes on Ctrl+Shift+Z (key reported as "Z")', () => {
    const { unmount } = renderHook(() => useUndoKeyboard());
    press({ key: 'z', ctrlKey: true });
    expect(undo.undo).toHaveBeenCalledTimes(1);
    press({ key: 'Z', ctrlKey: true, shiftKey: true });
    expect(undo.redo).toHaveBeenCalledTimes(1);
    unmount();
  });

  it('skips the global undo when a scoped editor already claimed the press', () => {
    const { unmount } = renderHook(() => useUndoKeyboard());
    const claim = (e: KeyboardEvent) => { claimKeyEvent(e); };
    window.addEventListener('keydown', claim, true);
    press({ key: 'z', ctrlKey: true });
    window.removeEventListener('keydown', claim, true);
    expect(undo.undo).not.toHaveBeenCalled();
    unmount();
  });
});
