/**
 * MobileQuickActions — Compact floating action buttons with drag-and-drop repositioning
 * Auto-hides when bottom sheet is open. Includes micro-labels for discoverability.
 */
import React, { useCallback } from 'react';
import { BoxSelect, Focus, Undo2, Redo2, Trash2, Copy, Pencil, Compass } from 'lucide-react';
import { useBoxSelectStore } from './BoxSelectOverlay';
import { cn } from '@/lib/utils';
import { haptics } from '@/lib/haptics';
import { useProjectStore } from '@/store/useProjectStore';
import { useUndoStore } from '@/store/useUndoStore';
import DraggableFloatingPanel from './DraggableFloatingPanel';

interface MobileQuickActionsProps {
  panelOpen?: boolean;
}

export default React.memo(function MobileQuickActions({ panelOpen = false }: MobileQuickActionsProps) {
  const selectedIds = useProjectStore(s => s.selectedPositionIds);
  const editorMode = useProjectStore(s => s.editorMode);
  const setEditorMode = useProjectStore(s => s.setEditorMode);
  const hasSelection = selectedIds.length > 0;

  const handleUndo = useCallback(() => { haptics.tap(); useUndoStore.getState().undo(); }, []);
  const handleRedo = useCallback(() => { haptics.tap(); useUndoStore.getState().redo(); }, []);

  const handleDelete = useCallback(() => {
    haptics.fire();
    const store = useProjectStore.getState();
    useUndoStore.getState().checkpoint();
    store.selectedPositionIds.forEach(id => store.removePosition(id));
  }, []);

  const handleDuplicate = useCallback(() => {
    haptics.toggle();
    const store = useProjectStore.getState();
    useUndoStore.getState().checkpoint();
    const newIds: string[] = [];
    store.selectedPositionIds.forEach(id => {
      const pos = store.positions.find(p => p.id === id);
      if (pos) {
        const newId = `pos-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
        newIds.push(newId);
        store.addPosition({ ...pos, id: newId, name: `${pos.name}-Copy`, x: pos.x + 2, z: pos.z + 2 });
      }
    });
    store.selectMultiplePositions(newIds);
  }, []);

  // Box selection by touch: one finger draws the box while this is on.
  const touchBox = useBoxSelectStore(s => s.touchBox);
  const setTouchBox = useBoxSelectStore(s => s.setTouchBox);
  const handleToggleBox = useCallback(() => {
    haptics.select();
    if (!touchBox && editorMode !== 'select') setEditorMode('select');
    setTouchBox(!touchBox);
  }, [touchBox, editorMode, setEditorMode, setTouchBox]);

  const handleFrame = useCallback(() => {
    haptics.tap();
    const hasSel = useProjectStore.getState().selectedPositionIds.length > 0;
    window.dispatchEvent(new Event(hasSel ? 'viewport-frame-selection' : 'viewport-frame-all'));
  }, []);

  type ActionVariant = 'primary' | 'default' | 'danger' | 'active';
  const boxVariant: ActionVariant = touchBox ? 'active' : 'default';
  const angleVariant: ActionVariant = editorMode === 'adjust-angles' ? 'active' : 'default';

  const handleToggleAngles = useCallback(() => {
    haptics.select();
    setEditorMode(editorMode === 'adjust-angles' ? 'select' : 'adjust-angles');
  }, [editorMode, setEditorMode]);

  const navActions: { icon: typeof Pencil; label: string; onClick: () => void; variant: ActionVariant }[] = [
    { icon: BoxSelect, label: 'Caixa', onClick: handleToggleBox, variant: boxVariant },
    { icon: Focus, label: 'Enquadrar', onClick: handleFrame, variant: 'default' },
  ];
  const editActions: { icon: typeof Pencil; label: string; onClick: () => void; variant: ActionVariant }[] = [
    ...navActions,
    ...(hasSelection
      ? [
          { icon: Pencil, label: 'Editar', onClick: () => window.dispatchEvent(new Event('position-double-click')), variant: 'primary' as const },
          { icon: Compass, label: 'Ângulo', onClick: handleToggleAngles, variant: angleVariant },
          { icon: Copy, label: 'Duplicar', onClick: handleDuplicate, variant: 'default' as const },
          { icon: Trash2, label: 'Apagar', onClick: handleDelete, variant: 'danger' as const },
        ]
      : [
          { icon: Compass, label: 'Ângulo', onClick: handleToggleAngles, variant: angleVariant },
          { icon: Undo2, label: 'Desfazer', onClick: handleUndo, variant: 'default' as const },
          { icon: Redo2, label: 'Refazer', onClick: handleRedo, variant: 'default' as const },
        ]),
  ];

  return (
    <div className={cn(
      "transition-all duration-200",
      panelOpen && "opacity-0 pointer-events-none translate-y-4"
    )}>
      {/* Edit actions — draggable left panel */}
      <DraggableFloatingPanel panelId="mobile-edit-actions" initialX={Math.round(window.innerWidth - 76)} initialY={Math.round(window.innerHeight * 0.35)} bottomOffset={100}>
        <div className="flex flex-col gap-1.5 p-1.5">
          {editActions.map(({ icon: Icon, label, onClick, variant }) => (
            <button
              key={label}
              onClick={onClick}
              className={cn(
                "flex flex-col items-center justify-center w-14 h-[50px] rounded-xl glass-button transition-all active:scale-90",
                variant === 'active' && "bg-primary/15 border-primary/30 text-primary glow-active",
                variant === 'primary' && "bg-primary/12 border-primary/25 text-primary",
                variant === 'danger' && "bg-destructive/15 border-destructive/30 text-destructive glow-danger",
                variant === 'default' && "text-foreground/70"
              )}
              title={label}
            >
              <Icon className="w-4 h-4" />
              <span className={cn(
                "text-[8px] font-semibold mt-0.5 leading-none",
                variant === 'active' && "text-primary",
                variant === 'primary' && "text-primary",
                variant === 'danger' && "text-destructive",
                variant === 'default' && "text-muted-foreground/50"
              )}>{label}</span>
            </button>
          ))}
          {hasSelection && (
            <div className="status-pill justify-center px-1.5 py-0.5">
              <span className="text-[9px] font-bold text-primary tabular-nums">{selectedIds.length}</span>
            </div>
          )}
        </div>
      </DraggableFloatingPanel>
    </div>
  );
});
