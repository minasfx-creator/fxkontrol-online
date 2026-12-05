/**
 * One drag gesture (move a cue, resize it, draw a marquee…), for mouse, pen
 * and touch alike, that always cleans up.
 *
 * A drag ends on pointer up, and is also ended — never left dangling with
 * listeners attached and half-drawn state — when the browser cancels the
 * pointer (touch turned into a scroll), the window loses focus, Escape is
 * pressed, or the component that started it unmounts. Escape tells the
 * gesture to put things back as they were.
 */
import { useCallback, useEffect, useRef } from 'react';

export type DragEndReason = 'up' | 'cancel' | 'escape';

export interface DragGesture {
  move(e: PointerEvent): void;
  end(reason: DragEndReason, e: PointerEvent | null): void;
}

/** Starts tracking; returns a function that cancels the drag. */
export function startDrag(gesture: DragGesture): () => void {
  let done = false;
  const onMove = (e: PointerEvent) => { if (!done) gesture.move(e); };
  const onUp = (e: PointerEvent) => finish('up', e);
  const onCancel = (e: PointerEvent) => finish('cancel', e);
  const onBlur = () => finish('cancel', null);
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    finish('escape', null);
  };
  function finish(reason: DragEndReason, e: PointerEvent | null) {
    if (done) return;
    done = true;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
    window.removeEventListener('blur', onBlur);
    window.removeEventListener('keydown', onKey, true);
    gesture.end(reason, e);
  }
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onCancel);
  window.addEventListener('blur', onBlur);
  window.addEventListener('keydown', onKey, true);
  return () => finish('cancel', null);
}

/** startDrag bound to a component: a drag still running at unmount is ended. */
export function useDragSession(): (gesture: DragGesture) => void {
  const cancel = useRef<(() => void) | null>(null);
  useEffect(() => () => { cancel.current?.(); }, []);
  return useCallback((gesture: DragGesture) => {
    cancel.current?.();
    const stop = startDrag({
      move: gesture.move,
      end: (reason, e) => {
        if (cancel.current === stop) cancel.current = null;
        gesture.end(reason, e);
      },
    });
    cancel.current = stop;
  }, []);
}
