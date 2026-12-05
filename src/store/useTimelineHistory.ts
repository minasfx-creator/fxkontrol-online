import { create } from 'zustand';
import { useProjectStore } from '@/store/useProjectStore';
import type { ProjectState } from '@/store/useProjectStore';

/**
 * The editor's single undo/redo history.
 *
 * Every edit (cues on the timeline, positions moved with the gizmo or the
 * inspector, fountains, trajectories, drone formations, camera keys) records
 * a snapshot BEFORE it mutates, through `recordTimelineHistory(label)` or
 * `useUndoStore.checkpoint()`. The toolbar, the timeline buttons and Ctrl+Z
 * all walk this one list, so an undo always reverts the last thing done.
 *
 * Not persisted: the history lives for the editing session.
 */

export type TimelineSnapshot = Pick<ProjectState,
  'timelineItems' | 'positions' | 'trajectories' | 'droneFormations' | 'cameraKeyframes'
>;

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
  return structuredClone({
    timelineItems: s.timelineItems,
    positions: s.positions,
    trajectories: s.trajectories,
    droneFormations: s.droneFormations,
    cameraKeyframes: s.cameraKeyframes,
  });
}

function applySnapshot(snapshot: TimelineSnapshot) {
  useProjectStore.setState(structuredClone(snapshot));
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

// Undo never crosses from one show into another: switching to a different
// project drops the history (a first save, which only gives the open show
// its id, keeps it).
let historyProject = useProjectStore.getState().projectId;
useProjectStore.subscribe((s) => {
  if (s.projectId === historyProject) return;
  const previous = historyProject;
  historyProject = s.projectId;
  if (previous !== null) useTimelineHistory.getState().clear();
});
