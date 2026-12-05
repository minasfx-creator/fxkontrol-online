import { useCallback, useEffect, useId, useRef, useState, type ReactNode, type PointerEvent } from 'react';
import { GripHorizontal, ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { boundMenuPosition, snapMenuPosition, type MenuPoint } from '@/lib/viewport/floatingMenuLayout';

type Section = { id: string; label: string; content: ReactNode };
const DEFAULT_POINT = { x: 64, y: 12 };
const STORAGE_KEY = 'fxk.viewport.palette.v1';

function readPoint(): MenuPoint {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (Number.isFinite(value?.x) && Number.isFinite(value?.y)) return { x: value.x, y: value.y };
  } catch {}
  return DEFAULT_POINT;
}

/** Desktop-only UI palette, bounded to its viewport rather than the browser window. */
export default function ViewportFloatingMenu({ sections }: { sections: Section[] }) {
  const [point, setPoint] = useState(readPoint);
  const [active, setActive] = useState(sections[0]?.id);
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(STORAGE_KEY + '.collapsed') === '1'; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY + '.collapsed', collapsed ? '1' : '0'); } catch {}
  }, [collapsed]);
  const root = useRef<HTMLDivElement>(null);
  const current = useRef(point);
  const drag = useRef<{ id: number; startX: number; startY: number; origin: MenuPoint } | null>(null);
  const uid = useId();

  const move = useCallback((next: MenuPoint, persist = false, snap = false) => {
    const el = root.current;
    const host = el?.parentElement;
    const bounded = el && host ? (snap ? snapMenuPosition : boundMenuPosition)(next, { width: host.clientWidth, height: host.clientHeight }, { width: el.offsetWidth, height: el.offsetHeight }) : next;
    current.current = bounded;
    setPoint(prev => prev.x === bounded.x && prev.y === bounded.y ? prev : bounded);
    if (persist) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(bounded)); } catch {}
    }
  }, []);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const fit = () => move(current.current);
    fit();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    observer?.observe(el);
    if (el.parentElement) observer?.observe(el.parentElement);
    window.addEventListener('resize', fit);
    return () => { observer?.disconnect(); window.removeEventListener('resize', fit); };
  }, [move, collapsed, active]);

  const start = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || drag.current) return;
    e.preventDefault();
    e.stopPropagation();
    drag.current = { id: e.pointerId, startX: e.clientX, startY: e.clientY, origin: current.current };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const update = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    move({ x: d.origin.x + e.clientX - d.startX, y: d.origin.y + e.clientY - d.startY });
  };
  const end = (e: PointerEvent<HTMLButtonElement>) => {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    move(current.current, true, true);
  };
  const cancel = (e: PointerEvent<HTMLButtonElement>) => {
    if (drag.current?.id !== e.pointerId) return;
    const origin = drag.current.origin;
    drag.current = null;
    move(origin, true);
  };

  return (
    <div ref={root} data-viewport-floating-menu className="absolute z-40 flex w-max flex-col rounded-xl border border-border/40 bg-card/95 shadow-xl backdrop-blur-md"
      style={{ left: point.x, top: point.y, maxWidth: "calc(100% - 16px)", maxHeight: "calc(100% - 16px)" }} aria-label="Ferramentas flutuantes do viewport">
      <div className="flex shrink-0 items-center gap-1 p-1">
        <button type="button" title="Arrastar menu (setas para mover)" aria-label="Mover menu flutuante" className="flex h-8 w-8 shrink-0 touch-none cursor-grab items-center justify-center rounded-md text-muted-foreground hover:bg-muted active:cursor-grabbing"
          onPointerDown={start} onPointerMove={update} onPointerUp={end} onPointerCancel={cancel} onLostPointerCapture={end}
          onKeyDown={e => {
            const offsets: Record<string, [number, number]> = { ArrowLeft: [-8,0], ArrowRight: [8,0], ArrowUp: [0,-8], ArrowDown: [0,8] };
            const offset = offsets[e.key];
            if (!offset) return;
            e.preventDefault(); e.stopPropagation();
            move({ x: current.current.x + offset[0], y: current.current.y + offset[1] }, true);
          }}>
          <GripHorizontal className="h-4 w-4" />
        </button>
        <div className="flex min-w-0 flex-wrap gap-0.5" role="group" aria-label="Grupos de ferramentas">
          {sections.map(section => (
            <button key={section.id} type="button" aria-pressed={!collapsed && active === section.id} aria-controls={uid + '-' + section.id}
              className={cn('rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors', !collapsed && active === section.id ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground')}
              onClick={() => { if (!collapsed && active === section.id) setCollapsed(true); else { setActive(section.id); setCollapsed(false); } }}>
              {section.label}
            </button>
          ))}
        </div>
        <button type="button" title="Restaurar posição do menu" aria-label="Restaurar posição do menu" className="h-8 w-8 shrink-0 rounded-md text-muted-foreground hover:bg-muted" onClick={() => move(DEFAULT_POINT, true)}>
          <RotateCcw className="mx-auto h-3.5 w-3.5" />
        </button>
        <button type="button" title={collapsed ? 'Expandir menu' : 'Recolher menu'} aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'} aria-expanded={!collapsed} className="h-8 w-8 shrink-0 rounded-md text-muted-foreground hover:bg-muted" onClick={() => setCollapsed(v => !v)}>
          {collapsed ? <ChevronDown className="mx-auto h-4 w-4" /> : <ChevronUp className="mx-auto h-4 w-4" />}
        </button>
      </div>
      {sections.map(section => (
        <div key={section.id} id={uid + '-' + section.id} hidden={collapsed || active !== section.id} className={cn("min-h-0 min-w-0 border-t border-border/25 p-1.5", section.id === "camera" && "overflow-y-auto overscroll-contain")}>
          {section.content}
        </div>
      ))}
    </div>
  );
}
