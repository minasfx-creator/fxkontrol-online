/**
 * PositionBeacons — every position stays findable.
 *
 * The 3D pins can hide behind terrain or water, shrink to nothing far away,
 * or leave the screen. This layer draws, on a 2D canvas above the 3D view:
 *  - a constant-size ring at every position on screen, never occluded, with
 *    its name (all names when there are few, else only selected/hovered);
 *  - for positions off screen or behind the camera, an arrow at the edge of
 *    the free viewport area in their direction, with a count. Tapping an
 *    arrow frames every position.
 * A tap or click near a ring (within a finger's width) selects it, so far or
 * tiny pins are easy to pick on a phone.
 *
 * <PositionBeaconsDriver/> runs inside the R3F canvas (it needs the camera);
 * <PositionBeaconsLayer/> is the DOM layer, placed next to the canvas.
 */
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useProjectStore } from '@/store/useProjectStore';
import type { Position } from '@/types/projectTypes';
import { isGizmoHot } from '@/lib/viewport/gizmoState';

const COLORS: Record<string, string> = {
  pyro: '#FF6B35',
  'drone-pad': '#00B4D8',
  light: '#FACC15',
  fountain: '#38BDF8',
};
const LABEL_ALL_BELOW = 40;
const PICK_RADIUS_PX = 22;
const EDGE_PAD = 18;
const SECTORS = 8;

interface Beacon { id: string; x: number; y: number; on: boolean }

/** Shared between the R3F driver and the DOM layer. */
const layer: {
  canvas: HTMLCanvasElement | null;
  arrows: (HTMLButtonElement | null)[];
  beacons: Beacon[];
  hoverId: string | null;
} = { canvas: null, arrows: [], beacons: [], hoverId: null };

/** Free part of the viewport (not under toolbars, docks or the timeline). */
function safeRect(canvasRect: DOMRect): { l: number; t: number; r: number; b: number } {
  const el = document.querySelector('[data-viewport-safe-area]') as HTMLElement | null;
  const s = el?.getBoundingClientRect();
  // The tool strip along the viewport's left edge hides what is under it.
  const dock = (document.querySelector('[data-viewport-dock]') as HTMLElement | null)?.getBoundingClientRect();
  const l = Math.max(canvasRect.left, s ? s.left : canvasRect.left, dock && dock.width > 0 ? dock.right - EDGE_PAD + 4 : -Infinity) - canvasRect.left;
  const t = Math.max(canvasRect.top, s ? s.top : canvasRect.top) - canvasRect.top;
  const r = Math.min(canvasRect.right, s ? s.right : canvasRect.right) - canvasRect.left;
  const b = Math.min(canvasRect.bottom, s ? s.bottom : canvasRect.bottom) - canvasRect.top;
  return { l: l + EDGE_PAD, t: t + EDGE_PAD, r: r - EDGE_PAD, b: b - EDGE_PAD };
}

const _v = new THREE.Vector3();
const _camSpace = new THREE.Vector3();

/** Positions whose ring is on screen, in canvas pixels (for box selection). */
export function visibleBeacons(): readonly Beacon[] {
  return layer.beacons.filter(b => b.on);
}

/** The position whose ring is under (x, y), in canvas pixels, if any. */
export function beaconAt(x: number, y: number, radius = 14): string | null {
  let best: string | null = null;
  let bestD = radius;
  for (const b of layer.beacons) {
    if (!b.on) continue;
    const d = Math.hypot(b.x - x, b.y - y);
    if (d < bestD) { bestD = d; best = b.id; }
  }
  return best;
}

export function PositionBeaconsDriver() {
  const { camera, gl } = useThree();
  const frame = useRef(0);

  // Tap/click near a ring selects that position (Shift adds to the selection).
  useEffect(() => {
    const el = gl.domElement;
    let downX = 0, downY = 0, downAt = 0;
    const onDown = (e: PointerEvent) => { downX = e.clientX; downY = e.clientY; downAt = performance.now(); };
    const onUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6 || performance.now() - downAt > 600) return;
      const store = useProjectStore.getState();
      if (store.editorMode !== 'select' || e.button !== 0 || isGizmoHot()) return;
      const rect = el.getBoundingClientRect();
      const mx = e.clientX - rect.left, my = e.clientY - rect.top;
      let best: Beacon | null = null;
      let bestD = PICK_RADIUS_PX;
      for (const b of layer.beacons) {
        if (!b.on) continue;
        const d = Math.hypot(b.x - mx, b.y - my);
        if (d < bestD) { bestD = d; best = b; }
      }
      if (!best) return;
      const id = best.id;
      // After the 3D handlers (which may have cleared the selection on a near miss).
      setTimeout(() => {
        const s = useProjectStore.getState();
        if (e.shiftKey) { if (!s.selectedPositionIds.includes(id)) s.togglePositionSelection(id); }
        else if (s.selectedPositionIds.length !== 1 || s.selectedPositionIds[0] !== id) s.selectPosition(id);
      }, 0);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const rect = el.getBoundingClientRect();
      const mx = e.clientX - rect.left, my = e.clientY - rect.top;
      let hit: string | null = null;
      for (const b of layer.beacons) if (b.on && Math.hypot(b.x - mx, b.y - my) < 12) { hit = b.id; break; }
      layer.hoverId = hit;
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointermove', onMove);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointermove', onMove);
    };
  }, [gl]);

  useFrame(() => {
    const canvas = layer.canvas;
    if (!canvas) return;
    const rect = gl.domElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(rect.width * dpr), h = Math.round(rect.height * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    frame.current++;

    const { positions, selectedPositionIds } = useProjectStore.getState();
    const safe = safeRect(rect);
    const cx = (safe.l + safe.r) / 2, cy = (safe.t + safe.b) / 2;
    const counts = new Array(SECTORS).fill(0);
    const beacons: Beacon[] = [];
    const labelAll = positions.length <= LABEL_ALL_BELOW;
    camera.updateMatrixWorld();

    const labels: { p: Position; x: number; y: number; sel: boolean }[] = [];
    for (const p of positions) {
      _v.set(p.x, p.y || 0, p.z);
      _camSpace.copy(_v).applyMatrix4(camera.matrixWorldInverse);
      const behind = _camSpace.z > -0.1;
      _v.project(camera);
      let sx = (_v.x + 1) / 2 * rect.width;
      let sy = (1 - _v.y) / 2 * rect.height;
      if (behind) { sx = rect.width - sx; sy = rect.height - sy; }
      const on = !behind && sx >= safe.l - EDGE_PAD && sx <= safe.r + EDGE_PAD && sy >= safe.t - EDGE_PAD && sy <= safe.b + EDGE_PAD;
      beacons.push({ id: p.id, x: sx, y: sy, on });
      if (!on) {
        const a = Math.atan2(sy - cy, sx - cx);
        counts[((Math.round(a / (Math.PI * 2 / SECTORS)) % SECTORS) + SECTORS) % SECTORS]++;
        continue;
      }
      const sel = selectedPositionIds.includes(p.id);
      const color = COLORS[p.type] ?? p.color ?? '#FF6B35';
      const r = sel ? 7 : 5;
      ctx.beginPath();
      ctx.arc(sx, sy, r + 2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.lineWidth = sel ? 3 : 2;
      ctx.strokeStyle = sel ? '#FFFFFF' : color;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx, sy, sel ? 3 : 2, 0, Math.PI * 2);
      ctx.fillStyle = sel ? color : '#FFFFFF';
      ctx.fill();
      if (labelAll || sel || layer.hoverId === p.id) labels.push({ p, x: sx, y: sy, sel });
    }

    ctx.font = '600 10px Inter, system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    // Selected names first; a name that would overlap one already drawn is skipped.
    labels.sort((a, b) => Number(b.sel) - Number(a.sel));
    const placed: [number, number, number, number][] = [];
    for (const l of labels) {
      const text = l.p.name;
      const tw = ctx.measureText(text).width;
      const lx = l.x + 10, ly = l.y - 12;
      const box: [number, number, number, number] = [lx - 4, ly - 8, lx + tw + 4, ly + 8];
      if (placed.some(o => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1])) continue;
      placed.push(box);
      ctx.fillStyle = l.sel ? 'rgba(255,107,53,0.92)' : 'rgba(8,10,16,0.78)';
      ctx.beginPath();
      ctx.roundRect(lx - 4, ly - 8, tw + 8, 16, 4);
      ctx.fill();
      ctx.fillStyle = l.sel ? '#0A0C12' : 'rgba(255,255,255,0.92)';
      ctx.fillText(text, lx, ly);
    }
    layer.beacons = beacons;

    // Edge arrows: one per direction, placed on the border of the safe area.
    for (let i = 0; i < SECTORS; i++) {
      const btn = layer.arrows[i];
      if (!btn) continue;
      if (counts[i] === 0) { btn.style.display = 'none'; continue; }
      const a = i * (Math.PI * 2 / SECTORS);
      const dx = Math.cos(a), dy = Math.sin(a);
      const hw = (safe.r - safe.l) / 2, hh = (safe.b - safe.t) / 2;
      const k = Math.min(Math.abs(dx) > 1e-6 ? hw / Math.abs(dx) : Infinity, Math.abs(dy) > 1e-6 ? hh / Math.abs(dy) : Infinity);
      btn.style.display = 'flex';
      btn.style.transform = `translate(${cx + dx * k}px, ${cy + dy * k}px) translate(-50%, -50%)`;
      const arrow = btn.firstElementChild as HTMLElement | null;
      if (arrow) arrow.style.transform = `rotate(${a}rad)`;
      const label = btn.lastElementChild as HTMLElement | null;
      if (label && label.textContent !== String(counts[i])) label.textContent = String(counts[i]);
    }
  });

  return null;
}

export function PositionBeaconsLayer() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    layer.canvas = canvasRef.current;
    return () => { layer.canvas = null; layer.beacons = []; };
  }, []);

  return (
    <>
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none z-[5]" aria-hidden />
      {Array.from({ length: SECTORS }, (_, i) => (
        <button
          key={i}
          ref={el => { layer.arrows[i] = el; }}
          onClick={() => window.dispatchEvent(new Event('viewport-frame-all'))}
          title="Posições fora da tela — enquadrar todas (F)"
          aria-label="Enquadrar posições fora da tela"
          className="absolute left-0 top-0 z-[6] hidden items-center gap-1 h-7 pl-1.5 pr-2 rounded-full bg-black/70 border border-primary/50 text-primary text-[11px] font-bold shadow-lg backdrop-blur-sm hover:bg-primary hover:text-primary-foreground transition-colors"
        >
          <span className="inline-block leading-none text-[13px]">➜</span>
          <span>0</span>
        </button>
      ))}
    </>
  );
}
