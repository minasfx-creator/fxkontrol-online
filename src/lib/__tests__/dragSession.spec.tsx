import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { startDrag, useDragSession, type DragEndReason } from '../dragSession';

const ptr = (type: string, x = 0) => {
  const e = new MouseEvent(type, { clientX: x, bubbles: true }) as unknown as PointerEvent;
  window.dispatchEvent(e as unknown as Event);
};

function track() {
  const moves: number[] = [];
  const ends: DragEndReason[] = [];
  return { moves, ends, gesture: { move: (e: PointerEvent) => moves.push(e.clientX), end: (r: DragEndReason) => ends.push(r) } };
}

describe('drag session', () => {
  it('follows the pointer and ends once on pointer up', () => {
    const t = track();
    startDrag(t.gesture);
    ptr('pointermove', 5); ptr('pointermove', 9); ptr('pointerup', 9);
    ptr('pointermove', 50); ptr('pointerup', 50);
    expect(t.moves).toEqual([5, 9]);
    expect(t.ends).toEqual(['up']);
  });

  it.each([
    ['pointercancel', () => ptr('pointercancel'), 'cancel'],
    ['window blur', () => window.dispatchEvent(new Event('blur')), 'cancel'],
    ['Escape', () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })), 'escape'],
  ])('is ended by %s and stops listening', (_n, fire, reason) => {
    const t = track();
    startDrag(t.gesture);
    (fire as () => void)();
    ptr('pointermove', 3);
    expect(t.ends).toEqual([reason]);
    expect(t.moves).toEqual([]);
  });

  it('a drag running when its component unmounts is ended', () => {
    const t = track();
    const { result, unmount } = renderHook(() => useDragSession());
    result.current(t.gesture);
    unmount();
    ptr('pointermove', 7);
    expect(t.ends).toEqual(['cancel']);
    expect(t.moves).toEqual([]);
  });

  it('starting a new drag ends the previous one', () => {
    const a = track(), b = track();
    const { result } = renderHook(() => useDragSession());
    result.current(a.gesture);
    result.current(b.gesture);
    ptr('pointerup', 1);
    expect(a.ends).toEqual(['cancel']);
    expect(b.ends).toEqual(['up']);
    vi.restoreAllMocks();
  });
});
