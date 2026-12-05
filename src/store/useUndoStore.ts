/**
 * Undo/redo for toolbars and panels. A thin front for the editor's single
 * history (useTimelineHistory), kept so components can read canUndo/canRedo
 * reactively and call checkpoint() before an edit.
 */
import { create } from 'zustand';
import { useTimelineHistory } from './useTimelineHistory';

interface UndoState {
  /** Call before any mutating action to save the current state. */
  checkpoint: (label?: string) => void;
  /** Returns the label of the edit undone, or null. */
  undo: () => string | null;
  redo: () => string | null;
  canUndo: boolean;
  canRedo: boolean;
}

const history = () => useTimelineHistory.getState();

export const useUndoStore = create<UndoState>(() => ({
  canUndo: history().past.length > 0,
  canRedo: history().future.length > 0,
  checkpoint: (label = 'Editar') => history().record(label),
  undo: () => history().undo(),
  redo: () => history().redo(),
}));

useTimelineHistory.subscribe((s) => {
  const canUndo = s.past.length > 0, canRedo = s.future.length > 0;
  const cur = useUndoStore.getState();
  if (cur.canUndo !== canUndo || cur.canRedo !== canRedo) useUndoStore.setState({ canUndo, canRedo });
});
