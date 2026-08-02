import { create } from 'zustand';
import { useProjectStore } from '@/store/useProjectStore';
import type { TimelineItem, Position } from '@/types/projectTypes';

/**
 * Undo/Redo do editor de timeline (criar, mover e reposicionar cues).
 *
 * Estratégia: snapshot imutável de `timelineItems` + `positions` (positions entram
 * porque criar/remover cue pode criar/orfanar posições). O snapshot é capturado
 * ANTES da mutação via `recordTimelineHistory(label)`.
 *
 * Não persiste em disco — histórico é por sessão de edição.
 */

export interface TimelineSnapshot {
  timelineItems: TimelineItem[];
  positions: Position[];
}

export interface HistoryEntry {
  label: string;
  at: number;
  snapshot: TimelineSnapshot;
}

const MAX_HISTORY = 100;

interface TimelineHistoryState {
  past: HistoryEntry[];
  future: HistoryEntry[];
  /** Guard: mutações aplicadas pelo próprio undo/redo não devem gerar novas entradas. */
  isApplying: boolean;
  record: (label: string) => void;
  undo: () => string | null;
  redo: () => string | null;
  clear: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
}

function captureSnapshot(): TimelineSnapshot {
  const s = useProjectStore.getState();
  return {
    timelineItems: s.timelineItems.map((i) => ({ ...i })),
    positions: s.positions.map((p) => ({ ...p })),
  };
}

function applySnapshot(snapshot: TimelineSnapshot) {
  useProjectStore.setState({
    timelineItems: snapshot.timelineItems.map((i) => ({ ...i })),
    positions: snapshot.positions.map((p) => ({ ...p })),
  });
}

export const useTimelineHistory = create<TimelineHistoryState>((set, get) => ({
  past: [],
  future: [],
  isApplying: false,

  record: (label) => {
    if (get().isApplying) return;
    const entry: HistoryEntry = { label, at: Date.now(), snapshot: captureSnapshot() };
    set((s) => ({
      past: [...s.past, entry].slice(-MAX_HISTORY),
      future: [],
    }));
  },

  undo: () => {
    const { past } = get();
    const entry = past[past.length - 1];
    if (!entry) return null;
    const current: HistoryEntry = { label: entry.label, at: Date.now(), snapshot: captureSnapshot() };
    set({ isApplying: true });
    applySnapshot(entry.snapshot);
    set((s) => ({
      past: s.past.slice(0, -1),
      future: [...s.future, current].slice(-MAX_HISTORY),
      isApplying: false,
    }));
    return entry.label;
  },

  redo: () => {
    const { future } = get();
    const entry = future[future.length - 1];
    if (!entry) return null;
    const current: HistoryEntry = { label: entry.label, at: Date.now(), snapshot: captureSnapshot() };
    set({ isApplying: true });
    applySnapshot(entry.snapshot);
    set((s) => ({
      future: s.future.slice(0, -1),
      past: [...s.past, current].slice(-MAX_HISTORY),
      isApplying: false,
    }));
    return entry.label;
  },

  clear: () => set({ past: [], future: [] }),
  canUndo: () => get().past.length > 0,
  canRedo: () => get().future.length > 0,
}));

/** Helper imperativo — capture ANTES de mutar a timeline. */
export function recordTimelineHistory(label: string) {
  useTimelineHistory.getState().record(label);
}
