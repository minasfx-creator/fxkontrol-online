/**
 * DraggableFloatingPanel — Generic draggable wrapper with localStorage persistence
 * Glassmorphism FUI style, grip handle, minimize, bounds checking, auto-dodge
 */
import { useState, useRef, useCallback, useEffect, type ReactNode } from 'react';
import { GripVertical, Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { haptics } from '@/lib/haptics';
import { boundMobilePanel } from '@/lib/viewport/floatingMenuLayout';

interface Props {
  panelId: string;
  initialX: number;
  initialY: number;
  children: ReactNode;
  minimizable?: boolean;
  className?: string;
  /** Reserved space at the bottom (e.g. for MobileTabBar) */
  bottomOffset?: number;
}

// Static registry for auto-dodge collision detection
const panelRegistry = new Map<string, { x: number; y: number; w: number; h: number }>();

function getStoredPos(id: string, fallback: { x: number; y: number }) {
  try {
    const raw = localStorage.getItem(`dfp-${id}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Number.isFinite(parsed?.x) && Number.isFinite(parsed?.y)) return parsed;
    }
  } catch {}
  return fallback;
}

function dodgeCollisions(id: string, x: number, y: number, w: number, h: number): { x: number; y: number } {
  let finalY = y;
  for (const [pid, rect] of panelRegistry) {
    if (pid === id) continue;
    const overlap = !(x + w < rect.x || x > rect.x + rect.w || finalY + h < rect.y || finalY > rect.y + rect.h);
    if (overlap) {
      finalY = rect.y + rect.h + 8;
    }
  }
  return { x, y: finalY };
}

export default function DraggableFloatingPanel({
  panelId,
  initialX,
  initialY,
  children,
  minimizable = true,
  className,
  bottomOffset = 0,
}: Props) {
  const [pos, setPos] = useState(() => getStoredPos(panelId, { x: initialX, y: initialY }));
  const [minimized, setMinimized] = useState(false);
  const [dragging, setDragging] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const current = useRef(pos);
  const session = useRef<{ id: number; x: number; y: number; origin: { x: number; y: number } } | null>(null);
  const move = useCallback((x: number, y: number, persist = false) => {
    const el = panelRef.current;
    const next = boundMobilePanel({ x, y }, { width: window.innerWidth, height: window.innerHeight },
      { width: el?.offsetWidth ?? 48, height: el?.offsetHeight ?? 48 }, bottomOffset);
    current.current = next;
    panelRegistry.set(panelId, { ...next, w: el?.offsetWidth ?? 48, h: el?.offsetHeight ?? 48 });
    setPos(prev => prev.x === next.x && prev.y === next.y ? prev : next);
    if (persist) {
      try { localStorage.setItem(`dfp-${panelId}`, JSON.stringify(next)); } catch {}
    }
  }, [bottomOffset, panelId]);

  const onPointerDown = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || session.current) return;
    e.preventDefault();
    e.stopPropagation();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { return; }
    session.current = { id: e.pointerId, x: e.clientX, y: e.clientY, origin: current.current };
    setDragging(true);
    haptics.dragStart();
  }, []);

  const onPointerMove = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
    const d = session.current;
    if (!d || d.id !== e.pointerId) return;
    move(d.origin.x + e.clientX - d.x, d.origin.y + e.clientY - d.y);
  }, [move]);

  const finish = useCallback((e: React.PointerEvent<HTMLButtonElement>, cancelled = false) => {
    const d = session.current;
    if (!d || d.id !== e.pointerId) return;
    session.current = null;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    haptics.dragEnd();
    if (cancelled) { move(d.origin.x, d.origin.y, true); return; }
    const raw = current.current;
    const el = panelRef.current;
    const final = dodgeCollisions(panelId, raw.x, raw.y, el?.offsetWidth ?? 48, el?.offsetHeight ?? 48);
    move(final.x, final.y, true);
  }, [move, panelId]);

  const handleMinimize = useCallback(() => {
    haptics.panelToggle();
    setMinimized(p => !p);
  }, []);

  useEffect(() => {
    const fit = () => move(current.current.x, current.current.y);
    fit();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    if (panelRef.current) observer?.observe(panelRef.current);
    window.addEventListener('resize', fit);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', fit);
      panelRegistry.delete(panelId);
    };
  }, [move, panelId, minimized]);

  return (
    <div ref={panelRef} className={cn("fixed z-40 flex flex-col items-center", dragging && "select-none", className)}
      style={{ left: pos.x, top: pos.y, maxWidth: '100vw', maxHeight: `max(44px, calc(100dvh - ${Math.max(0, Number.isFinite(bottomOffset) ? bottomOffset : 0)}px))` }}>
      <div className="flex shrink-0 items-center rounded-t-md border border-b-0 border-border/50 bg-card">
        <button type="button" aria-label="Mover painel" title="Mover painel com as setas"
          className="flex min-h-[44px] min-w-[44px] touch-none cursor-grab items-center justify-center text-muted-foreground hover:text-foreground active:cursor-grabbing"
          onPointerDown={onPointerDown} onPointerMove={onPointerMove}
          onPointerUp={e => finish(e)} onPointerCancel={e => finish(e, true)} onLostPointerCapture={e => finish(e)}
          onKeyDown={e => {
            const delta: Record<string, [number, number]> = { ArrowLeft: [-8,0], ArrowRight: [8,0], ArrowUp: [0,-8], ArrowDown: [0,8] };
            const step = delta[e.key];
            if (!step) return;
            e.preventDefault(); e.stopPropagation();
            move(current.current.x + step[0], current.current.y + step[1], true);
          }}>
          <GripVertical className="h-4 w-4" />
        </button>
        {minimizable && <button type="button" onClick={handleMinimize} aria-expanded={!minimized}
          aria-label={minimized ? 'Expandir painel' : 'Recolher painel'}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center text-muted-foreground hover:text-foreground">
          {minimized ? <Plus className="h-4 w-4" /> : <Minus className="h-4 w-4" />}
        </button>}
      </div>

      {/* Content */}
      {!minimized && (
        <div className="min-h-0 max-w-full overflow-auto rounded-b-md border border-t-0 border-border/50 bg-card shadow-lg">
          {children}
        </div>
      )}
    </div>
  );
}
