import { create } from 'zustand';
import { useProjectStore } from '@/store/useProjectStore';
import type { ProjectState } from '@/store/useProjectStore';
import { useSceneStore, type SiteModel } from '@/store/useSceneStore';
import { setEditRecorder } from '@/store/editHistory';

/**
 * The editor's single undo/redo history.
 *
 * Every edit (cues on the timeline, positions moved with the gizmo or the
 * inspector, fountains, trajectories, drone formations, camera keys, scenic
 * 3D models) records
 * a snapshot BEFORE it mutates, through `recordTimelineHistory(label)` or
 * `useUndoStore.checkpoint()`. The toolbar, the timeline buttons and Ctrl+Z
 * all walk this one list, so an undo always reverts the last thing done.
 *
 * Not persisted: the history lives for the editing session.
 */

export type TimelineSnapshot = Pick<ProjectState,
  'timelineItems' | 'positions' | 'trajectories' | 'droneFormations' | 'cameraKeyframes'
> & { siteModels: SiteModel[] };

export interface HistoryEntry {
  label: string;
  at: number;
  snapshot: TimelineSnapshot;
  /** Edits sharing a key in quick succession are kept as one step. */
  coalesceKey?: string;
}

const MAX_HISTORY = 100;
/** How long after the previous change a same-key change still joins its step. */
export const COALESCE_MS = 1500;

interface TimelineHistoryState {
  past: HistoryEntry[];
  future: HistoryEntry[];
  /** Guard: mutações aplicadas pelo próprio undo/redo não devem gerar novas entradas. */
  isApplying: boolean;
  record: (label: string, coalesceKey?: string) => void;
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
    siteModels: useSceneStore.getState().siteModels,
  });
}

function applySnapshot(snapshot: TimelineSnapshot) {
  const { siteModels, ...project } = structuredClone(snapshot);
  useProjectStore.setState(project);
  useSceneStore.setState((s) => ({
    siteModels,
    selectedSiteModelId: siteModels.some((m) => m.id === s.selectedSiteModelId) ? s.selectedSiteModelId : null,
  }));
}

export const useTimelineHistory = create<TimelineHistoryState>((set, get) => ({
  past: [],
  future: [],
  isApplying: false,

  record: (label, coalesceKey) => {
    if (get().isApplying) return;
    const now = Date.now();
    const last = get().past[get().past.length - 1];
    if (coalesceKey && last && last.coalesceKey === coalesceKey && get().future.length === 0 && now - last.at < COALESCE_MS) {
      // Same gesture still going: keep the step taken before it began.
      set((s) => ({ past: [...s.past.slice(0, -1), { ...last, at: now }] }));
      return;
    }
    const entry: HistoryEntry = { label, at: now, snapshot: captureSnapshot(), coalesceKey };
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

setEditRecorder((label, coalesceKey) => useTimelineHistory.getState().record(label, coalesceKey));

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
