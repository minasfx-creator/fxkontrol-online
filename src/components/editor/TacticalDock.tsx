/**
 * TacticalDock — the editing tools, in a strip at the left edge of the 3D
 * viewport. Area selection needs no tool: drag on empty space.
 */
import React from 'react';
import { MousePointer2, Move, RotateCw, Plus, Axis3D, Magnet, Bomb, Focus, Globe, Box } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/store/useProjectStore';
import { useSceneStore } from '@/store/useSceneStore';
import { useViewportStore } from '@/store/useViewportStore';
import { useEffect, useCallback } from 'react';

type DockTool = 'select' | 'translate' | 'rotate' | 'add';

const SNAP_STEPS = [0.1, 0.5, 1, 5, 10];
const fmtStep = (m: number) => (m >= 1 ? `${m} m` : `${Math.round(m * 100)} cm`);

const TOOLS: { id: DockTool; icon: typeof Move; label: string; shortcut: string }[] = [
  { id: 'select', icon: MousePointer2, label: 'Selecionar — arraste para seleção em área', shortcut: 'V' },
  { id: 'translate', icon: Move, label: 'Mover', shortcut: 'W' },
  { id: 'rotate', icon: RotateCw, label: 'Girar', shortcut: 'E' },
  { id: 'add', icon: Plus, label: 'Adicionar posição', shortcut: 'A' },
];

export default React.memo(function TacticalDock() {
  const editorMode = useProjectStore(s => s.editorMode);
  const setEditorMode = useProjectStore(s => s.setEditorMode);
  const env = useSceneStore(s => s.environment);
  const updateEnvironment = useSceneStore(s => s.updateEnvironment);
  const transformMode = env.positionTransformMode;
  const showAxes = env.showAxesHelper;
  const space = useViewportStore(s => s.transformSpace);
  const toggleSpace = useViewportStore(s => s.toggleTransformSpace);
  const snap = useSceneStore(s => s.transformSnap);
  const setSnap = useSceneStore(s => s.setTransformSnap);
  // One snap step for the gizmo and the ground grid.
  const cycleSnapStep = () => {
    const idx = SNAP_STEPS.indexOf(snap.translateSnap);
    const next = SNAP_STEPS[(idx + 1) % SNAP_STEPS.length];
    setSnap({ translateSnap: next, enabled: true });
    updateEnvironment({ gridSnapResolution: next });
  };

  const activeTool: DockTool = (() => {
    if (editorMode === 'add-pyro' || editorMode === 'add-drone') return 'add';
    if (editorMode === 'select') {
      if (transformMode === 'rotate') return 'rotate';
      if (transformMode === 'translate') return 'translate';
      return 'select';
    }
    return 'select';
  })();

  const handleToolClick = useCallback((tool: DockTool) => {
    switch (tool) {
      case 'select':
        setEditorMode('select');
        break;
      case 'translate':
        setEditorMode('select');
        updateEnvironment({ positionTransformMode: 'translate' });
        break;
      case 'rotate':
        setEditorMode('select');
        updateEnvironment({ positionTransformMode: 'rotate' });
        break;
      case 'add':
        setEditorMode('add-pyro');
        break;
    }
  }, [setEditorMode, updateEnvironment]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toLowerCase();
      if (key === 'v') handleToolClick('select');
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handleToolClick]);

  return (
    <div data-viewport-dock className="absolute left-3 top-1/2 -translate-y-1/2 z-30 rounded-2xl border border-border/25 bg-card/85 backdrop-blur-xl shadow-xl">
      <div className="flex flex-col items-center gap-0.5 p-1">
        {TOOLS.map(({ id, icon: Icon, label, shortcut }) => {
          const isActive = activeTool === id;
          return (
            <button
              key={id}
              onClick={() => handleToolClick(id)}
              className={cn(
                "relative w-9 h-9 rounded-xl flex items-center justify-center transition-all group",
                isActive
                  ? "bg-primary/20 text-primary shadow-md shadow-primary/10"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/30"
              )}
              title={`${label} (${shortcut})`}
              aria-label={`${label} (${shortcut})`}
            >
              <Icon className="w-4 h-4" />
              <span className="absolute left-full ml-2 px-2 py-1 rounded-lg text-[10px] font-medium bg-popover border border-border/30 text-foreground opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity whitespace-nowrap shadow-lg z-50">
                {label}
                <kbd className="ml-1.5 text-[8px] text-muted-foreground/60 bg-muted/40 px-1 py-0.5 rounded">{shortcut}</kbd>
              </span>
              {isActive && (
                <span className="absolute -right-0.5 top-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-primary shadow-sm shadow-primary/50" />
              )}
            </button>
          );
        })}

        <div className="w-5 h-px bg-border/30 my-0.5" />

        <button
          onClick={() => {
            const hasSelection = useProjectStore.getState().selectedPositionIds.length > 0;
            window.dispatchEvent(new Event(hasSelection ? 'viewport-frame-selection' : 'viewport-frame-all'));
          }}
          className="relative w-9 h-9 rounded-xl flex items-center justify-center transition-all group text-muted-foreground hover:text-foreground hover:bg-muted/30"
          title="Enquadrar (F)"
          aria-label="Enquadrar (F)"
        >
          <Focus className="w-4 h-4" />
          <span className="absolute left-full ml-2 px-2 py-1 rounded-lg text-[10px] font-medium bg-popover border border-border/30 text-foreground opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity whitespace-nowrap shadow-lg z-50">
            Enquadrar seleção ou tudo
            <kbd className="ml-1.5 text-[8px] text-muted-foreground/60 bg-muted/40 px-1 py-0.5 rounded">F</kbd>
          </span>
        </button>

        {/* Destruction Mode trigger */}
        <button
          onClick={() => {
            const current = env.destructionMode ?? false;
            if (!current) {
              updateEnvironment({ destructionMode: true, destructionPhase: 'targeting' } as any);
            }
          }}
          className={cn(
            "relative w-9 h-9 rounded-xl flex items-center justify-center transition-all group",
            env.destructionMode
              ? "bg-destructive/20 text-destructive animate-pulse"
              : "text-muted-foreground/50 hover:text-destructive hover:bg-destructive/10"
          )}
          title="Destruction Mode"
          aria-label="Destruction Mode"
        >
          <Bomb className="w-4 h-4" />
          <span className="absolute left-full ml-2 px-2 py-1 rounded-lg text-[10px] font-medium bg-popover border border-border/30 text-foreground opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity whitespace-nowrap shadow-lg z-50">
            Destruction Mode
          </span>
        </button>

        <button
          onClick={() => updateEnvironment({ showAxesHelper: !showAxes })}
          className={cn(
            "w-9 h-9 rounded-xl flex items-center justify-center transition-all group",
            showAxes
              ? "bg-accent/20 text-accent-foreground"
              : "text-muted-foreground/50 hover:text-muted-foreground hover:bg-muted/20"
          )}
          title="Axes Helper"
          aria-label="Axes Helper"
        >
          <Axis3D className="w-4 h-4" />
        </button>

        <div className="w-5 h-px bg-border/30 my-0.5" />

        <button
          onClick={toggleSpace}
          aria-pressed={space === 'local'}
          className={cn(
            "relative w-9 h-9 rounded-xl flex flex-col items-center justify-center transition-all group",
            space === 'local' ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground hover:bg-muted/30"
          )}
          title={`Eixos do gizmo: ${space === 'world' ? 'globais' : 'locais (direção da posição)'}`}
          aria-label={`Eixos do gizmo: ${space === 'world' ? 'globais' : 'locais'}`}
        >
          {space === 'world' ? <Globe className="w-4 h-4" /> : <Box className="w-4 h-4" />}
          <span className="text-[7px] font-semibold leading-none mt-0.5">{space === 'world' ? 'GLOBAL' : 'LOCAL'}</span>
        </button>

        <button
          onClick={(e) => { if (e.shiftKey) cycleSnapStep(); else setSnap({ enabled: !snap.enabled }); }}
          onContextMenu={(e) => { e.preventDefault(); cycleSnapStep(); }}
          aria-pressed={snap.enabled}
          className={cn(
            "relative w-9 h-9 rounded-xl flex flex-col items-center justify-center transition-all group",
            snap.enabled ? "bg-primary/15 text-primary" : "text-muted-foreground/60 hover:text-foreground hover:bg-muted/30"
          )}
          title={`Snap ${snap.enabled ? 'ligado' : 'desligado'}: ${fmtStep(snap.translateSnap)} / ${snap.rotateSnap}° — clique liga/desliga, botão direito troca o passo, Ctrl durante o arraste ignora`}
          aria-label={`Snap ${snap.enabled ? 'ligado' : 'desligado'} (${fmtStep(snap.translateSnap)})`}
        >
          <Magnet className="w-4 h-4" />
          <span className="text-[7px] font-semibold leading-none mt-0.5 tabular-nums">{snap.enabled ? fmtStep(snap.translateSnap).replace(' ', '') : 'OFF'}</span>
        </button>
      </div>
    </div>
  );
});
