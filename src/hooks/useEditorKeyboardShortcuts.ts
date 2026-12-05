/**
 * Editor keyboard shortcuts — extracted from Index.tsx to reduce main chunk.
 */
import { useEffect } from 'react';
import { resolveViewportShortcut } from '@/lib/viewport/viewportShortcuts';
import { useProjectStore } from '@/store/useProjectStore';
import { toast } from 'sonner';
import { claimKeyEvent, deleteSelection, duplicateSelection, insertCueAtPlayhead } from '@/lib/editorKeyActions';

function isEditing() {
  const el = document.activeElement;
  return el?.tagName === 'INPUT' || el?.tagName === 'TEXTAREA' || (el as HTMLElement)?.isContentEditable;
}

interface ShortcutOptions {
  selectedPositionId: string | null;
  activePanel: string | null;
  viewportMaximized: boolean;
  setShowPositionEditor: (fn: (v: boolean) => boolean) => void;
  setShowShortcuts: (fn: (v: boolean) => boolean) => void;
  setSmartScriptOpen: (fn: (v: boolean) => boolean) => void;
  setViewportMaximized: (fn: (v: boolean) => boolean) => void;
  /** Opens the panel where the selected position is edited (Enter). */
  onOpenPositionEditor?: () => void;
}

export function useEditorKeyboardShortcuts(opts: ShortcutOptions) {
  const {
    selectedPositionId, activePanel, viewportMaximized,
    setShowPositionEditor, setShowShortcuts, setSmartScriptOpen, setViewportMaximized,
    onOpenPositionEditor,
  } = opts;

  // F: frame the selection (or every position when nothing is selected)
  // Shift+F: maximize the viewport · Escape: leave maximized
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const action = resolveViewportShortcut(e, Boolean(activePanel), Boolean(document.pointerLockElement));
      if (!action || !claimKeyEvent(e)) return;
      if (action === 'cancel-view') {
        window.dispatchEvent(new Event('viewport-cancel-animation'));
        if (viewportMaximized) setViewportMaximized(() => false);
        return;
      }
      e.preventDefault();
      if (action === 'maximize') {
        setViewportMaximized(v => !v);
      } else if (action === 'frame-all') {
        window.dispatchEvent(new Event('viewport-frame-all'));
      } else {
        const { selectedPositionIds, selectedPositionId } = useProjectStore.getState();
        const hasSelection = selectedPositionIds.length > 0 || Boolean(selectedPositionId);
        window.dispatchEvent(new Event(hasSelection ? 'viewport-frame-selection' : 'viewport-frame-all'));
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [viewportMaximized, activePanel, setViewportMaximized]);

  // Editor shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Enter opens the selected position's editor (E is the rotate gizmo).
      if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey && !isEditing() && selectedPositionId) {
        const t = e.target as HTMLElement | null;
        if (!t || !t.closest('button, a, [role="button"], [role="menuitem"], [role="option"]')) {
          e.preventDefault();
          if (onOpenPositionEditor) onOpenPositionEditor();
          else setShowPositionEditor(prev => !prev);
        }
      }
      // '?' opens the shortcut sheet (useKeybindings → KeybindingCheatSheet).

      if (!e.ctrlKey && !e.metaKey && !isEditing()) {
        if (e.key === '1') useProjectStore.getState().setSelectionMode('positions');
        if (e.key === '2') useProjectStore.getState().setSelectionMode('events');
        if (e.key === '3') useProjectStore.getState().setSelectionMode('both');
      }

      if (e.ctrlKey && e.shiftKey && e.key === 'A') {
        e.preventDefault();
        setSmartScriptOpen(prev => !prev);
      }

      if ((e.key === 'i' || e.key === 'I') && !e.ctrlKey && !e.metaKey && !isEditing()) {
        if (claimKeyEvent(e)) insertCueAtPlayhead();
      }

      if (e.key === 'a' && (e.ctrlKey || e.metaKey) && !isEditing()) {
        e.preventDefault();
        const store = useProjectStore.getState();
        if (store.editorMode === 'select') store.selectMultiplePositions(store.positions.map(p => p.id));
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (isEditing()) return;
        if (claimKeyEvent(e)) deleteSelection();
      }

      if (e.key === 'd' && (e.ctrlKey || e.metaKey) && !isEditing()) {
        e.preventDefault();
        if (claimKeyEvent(e)) duplicateSelection();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [selectedPositionId, setShowPositionEditor, setShowShortcuts, setSmartScriptOpen, onOpenPositionEditor]);
}
