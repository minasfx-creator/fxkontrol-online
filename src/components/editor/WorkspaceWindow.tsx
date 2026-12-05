import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { GripHorizontal, PanelLeftClose, RotateCcw, X } from 'lucide-react';
import { fitWorkspaceRect, resizeWorkspaceRect, type WorkspacePanel, type WorkspaceRect } from '@/lib/viewport/workspaceLayout';

type Props = { id: WorkspacePanel; title: string; order: number; children: ReactNode; onFocus: () => void; onDock: () => void; onClose: () => void };
function initialRect(id: WorkspacePanel): WorkspaceRect {
  return { x: id === 'library' ? 24 : 400, y: 12, width: 360, height: 420 };
}
function loadRect(id: WorkspacePanel): WorkspaceRect {
  const initial = initialRect(id);
  try {
    const saved = JSON.parse(localStorage.getItem('fxk-workspace-rect-' + id) || 'null');
    return saved && typeof saved === 'object' ? { ...initial, ...saved } : initial;
  } catch { return initial; }
}
export default function WorkspaceWindow({ id, title, order, children, onFocus, onDock, onClose }: Props) {
  const [rect, setRect] = useState(() => loadRect(id));
  const root = useRef<HTMLDivElement>(null);
  const current = useRef(rect);
  const gesture = useRef<{ pointer: number; x: number; y: number; start: WorkspaceRect; resize: boolean } | null>(null);
  const apply = (candidate: WorkspaceRect, persist = false) => {
    const parent = root.current?.parentElement;
    if (!parent) return;
    const next = fitWorkspaceRect(candidate, parent.clientWidth, parent.clientHeight);
    current.current = next;
    setRect(old => old.x === next.x && old.y === next.y && old.width === next.width && old.height === next.height ? old : next);
    if (persist) { try { localStorage.setItem('fxk-workspace-rect-' + id, JSON.stringify(next)); } catch {} }
  };
  useEffect(() => {
    const parent = root.current?.parentElement;
    if (!parent) return;
    const fit = () => apply(current.current);
    fit();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    observer?.observe(parent);
    window.addEventListener('resize', fit);
    return () => { observer?.disconnect(); window.removeEventListener('resize', fit); };
  }, [id]);
  const resizeRect = (base: WorkspaceRect, dx: number, dy: number) => {
    const parent = root.current?.parentElement;
    return parent ? resizeWorkspaceRect(base, dx, dy, parent.clientWidth, parent.clientHeight) : base;
  };
  const start = (e: PointerEvent<HTMLButtonElement>, resize: boolean) => {
    if (e.button !== 0 || gesture.current) return;
    e.preventDefault();
    e.stopPropagation();
    onFocus();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { return; }
    gesture.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY, start: current.current, resize };
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    apply(g.resize ? resizeRect(g.start, dx, dy) : { ...g.start, x: g.start.x + dx, y: g.start.y + dy });
  };
  const end = (e: PointerEvent<HTMLButtonElement>, cancelled = false) => {
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    gesture.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    apply(cancelled ? g.start : current.current, true);
  };
  const handlers = (resize: boolean) => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => start(e, resize),
    onPointerMove: move,
    onPointerUp: (e: PointerEvent<HTMLButtonElement>) => end(e),
    onPointerCancel: (e: PointerEvent<HTMLButtonElement>) => end(e, true),
    onLostPointerCapture: (e: PointerEvent<HTMLButtonElement>) => end(e),
    onKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>) => {
      const delta: Record<string, [number, number]> = { ArrowLeft: [-12,0], ArrowRight: [12,0], ArrowUp: [0,-12], ArrowDown: [0,12] };
      const d = delta[e.key];
      if (!d) return;
      e.preventDefault(); e.stopPropagation();
      const r = current.current;
      apply(resize ? resizeRect(r, d[0], d[1]) : { ...r, x: r.x + d[0], y: r.y + d[1] }, true);
    },
  });
  return (
    <div ref={root} role="region" aria-label={title} onPointerDownCapture={onFocus} onFocusCapture={onFocus}
      className="absolute pointer-events-auto flex flex-col overflow-hidden rounded-md border border-border bg-card shadow-xl"
      style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height, zIndex: order + 1 }}>
      <header className="flex shrink-0 items-center gap-1 border-b border-border bg-muted/30 px-1">
        <button type="button" {...handlers(false)} className="flex min-w-0 flex-1 items-center gap-2 touch-none cursor-grab px-2 h-10 text-left text-xs font-medium" aria-label={`Mover ${title} com as setas`} title="Arraste para mover"><GripHorizontal className="h-4 w-4 shrink-0" /><span className="truncate">{title}</span></button>
        <button type="button" onClick={() => apply(initialRect(id), true)} aria-label="Restaurar posição e tamanho" title="Restaurar posição e tamanho" className="h-10 w-8 flex items-center justify-center hover:bg-muted"><RotateCcw className="h-3.5 w-3.5" /></button>
        <button type="button" onClick={onDock} aria-label="Reencaixar painel" title="Reencaixar painel" className="h-10 w-10 flex items-center justify-center hover:bg-muted"><PanelLeftClose className="h-4 w-4" /></button>
        <button type="button" onClick={onClose} aria-label="Fechar janela" title="Fechar janela" className="h-10 w-10 flex items-center justify-center hover:bg-muted"><X className="h-4 w-4" /></button>
      </header>
      <div className="flex-1 min-h-0 flex flex-col overflow-auto">{children}</div>
      <button type="button" {...handlers(true)} aria-label="Redimensionar janela com as setas" title="Arraste para redimensionar" className="absolute bottom-0 right-0 h-7 w-7 touch-none cursor-nwse-resize bg-card border-l border-t border-border rounded-tl-md text-muted-foreground text-xs">↘</button>
    </div>
  );
}
