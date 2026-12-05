import { useEffect } from 'react';
import { useUndoStore } from '@/store/useUndoStore';
import { toast } from 'sonner';
import { claimKeyEvent } from '@/lib/editorKeyActions';

/** Global keyboard listener for Ctrl+Z / Ctrl+Shift+Z */
export function useUndoKeyboard() {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const ctrl = e.ctrlKey || e.metaKey;
      if (!ctrl) return;
      const k = e.key.toLowerCase();
      const isUndo = k === 'z' && !e.shiftKey;
      const isRedo = (k === 'z' && e.shiftKey) || k === 'y';
      if (!isUndo && !isRedo) return;
      const t = e.target as HTMLElement | null;
      // Let text fields keep their native undo.
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      // A scoped editor (e.g. the Script window) may already have handled it.
      if (!claimKeyEvent(e)) return;
      if (isUndo) {
        e.preventDefault();
        const { canUndo, undo } = useUndoStore.getState();
        if (canUndo) { const label = undo(); toast.info(label ? `Desfeito: ${label}` : 'Desfeito'); }
      }
      if (isRedo) {
        e.preventDefault();
        const { canRedo, redo } = useUndoStore.getState();
        if (canRedo) { const label = redo(); toast.info(label ? `Refeito: ${label}` : 'Refeito'); }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);
}
