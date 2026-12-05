/**
 * Box selection: drag a rectangle over the 3D view to select positions.
 *
 *  - Mouse, in select mode: left-drag on empty space draws the box (the
 *    camera orbits with the right button). Shift or Ctrl adds to the
 *    selection; Alt+drag is left to the camera.
 *  - Touch: one finger orbits the camera, so the box needs the "Caixa"
 *    toggle (useBoxSelectStore); with it on, one finger draws the box.
 *
 * It selects exactly the position rings drawn on screen (PositionBeacons),
 * so what the operator sees inside the box is what gets selected.
 */
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { useProjectStore } from '@/store/useProjectStore';
import { useDisplayStore } from '@/store/useDisplayStore';
import { beaconAt, visibleBeacons } from './PositionBeacons';
import { isGizmoDragging, isGizmoHot } from '@/lib/viewport/gizmoState';

export const useBoxSelectStore = create<{ touchBox: boolean; setTouchBox: (on: boolean) => void }>(set => ({
  touchBox: false,
  setTouchBox: (on) => set({ touchBox: on }),
}));

const DEAD_ZONE = 6;

interface Rect { x1: number; y1: number; x2: number; y2: number }

export default function BoxSelectOverlay() {
  const [rect, setRect] = useState<Rect | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; additive: boolean; active: boolean } | null>(null);

  useEffect(() => {
    const canvasEl = () => document.querySelector('[data-sky-canvas] canvas') as HTMLCanvasElement | null;
    // Freezes the camera while a box is drawn (OrbitControls read this flag).
    const setControls = (boxing: boolean) => useDisplayStore.getState().setBoxSelectActive(boxing);

    const onDown = (e: PointerEvent) => {
      const canvas = canvasEl();
      if (!canvas || e.target !== canvas) return;
      if (useProjectStore.getState().editorMode !== 'select') return;
      const touchLike = e.pointerType !== 'mouse';
      if (touchLike ? !useBoxSelectStore.getState().touchBox : (e.button !== 0 || e.altKey)) return;
      if (touchLike && !e.isPrimary) return;
      const r = canvas.getBoundingClientRect();
      // Grabbing a gizmo handle or a position (to move it) is not a box.
      if (isGizmoHot()) return;
      if (beaconAt(e.clientX - r.left, e.clientY - r.top)) return;
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, additive: e.shiftKey || e.ctrlKey || e.metaKey, active: false };
      if (touchLike) setControls(true);
    };

    const onMove = (e: PointerEvent) => {
      const d = drag.current;
      if (!d || e.pointerId !== d.id) return;
      // A touch can land on a handle before the gizmo knows it (no hover):
      // once the gizmo drags, this was never a box.
      if (isGizmoDragging()) {
        drag.current = null;
        setControls(false);
        setRect(null);
        return;
      }
      if (!d.active) {
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < DEAD_ZONE) return;
        d.active = true;
        setControls(true);
      }
      setRect({ x1: d.x, y1: d.y, x2: e.clientX, y2: e.clientY });
    };

    const finish = (e: PointerEvent) => {
      const d = drag.current;
      if (!d || e.pointerId !== d.id) return;
      drag.current = null;
      setControls(false);
      setRect(null);
      if (!d.active) return;
      const canvas = canvasEl();
      if (!canvas) return;
      const r = canvas.getBoundingClientRect();
      const left = Math.min(d.x, e.clientX) - r.left, right = Math.max(d.x, e.clientX) - r.left;
      const top = Math.min(d.y, e.clientY) - r.top, bottom = Math.max(d.y, e.clientY) - r.top;
      const inside = visibleBeacons().filter(b => b.x >= left && b.x <= right && b.y >= top && b.y <= bottom).map(b => b.id);
      const store = useProjectStore.getState();
      const ids = d.additive ? Array.from(new Set([...store.selectedPositionIds, ...inside])) : inside;
      if (store.selectionMode === 'both' && ids.length > 0) store.selectMultiplePositionsAndLinkedEvents(ids);
      else store.selectMultiplePositions(ids);
    };

    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
    };
  }, []);

  if (!rect) return null;
  const left = Math.min(rect.x1, rect.x2), top = Math.min(rect.y1, rect.y2);
  const width = Math.abs(rect.x2 - rect.x1), height = Math.abs(rect.y2 - rect.y1);
  return (
    <div
      className="fixed pointer-events-none z-[45] border-2 border-primary bg-primary/10 rounded-[3px] shadow-[0_0_0_1px_rgba(0,0,0,0.4)]"
      style={{ left, top, width, height }}
      aria-hidden
    />
  );
}
