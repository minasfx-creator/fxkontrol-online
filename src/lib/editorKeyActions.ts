/**
 * editorKeyActions — shared editor keyboard actions.
 *
 * The editor has several global keydown listeners (Toolbar, useKeybindings in
 * the 3D viewport, useEditorKeyboardShortcuts in Index, Timeline). They overlapped on
 * Space, I, Delete and Ctrl+D, so one key press ran the action two or three times:
 * Space toggled playback twice (net: nothing happened) and I inserted two cues.
 *
 * Every listener now calls `claimKeyEvent(e)` before acting on a shared key and
 * delegates to the same action, so a press is handled exactly once and behaves
 * identically regardless of which listener happens to run first.
 */
import { toast } from 'sonner';
import { useProjectStore } from '@/store/useProjectStore';
import { useUndoStore } from '@/store/useUndoStore';
import { findEffectById } from '@/data/effectsLibraries/resolveEffect';

const claimed = new WeakSet<Event>();

/** Returns true the first time it is called for an event, false afterwards. */
export function claimKeyEvent(e: Event): boolean {
  if (claimed.has(e)) return false;
  claimed.add(e);
  return true;
}

export function togglePlayback(): void {
  const { isPlaying, setPlaying } = useProjectStore.getState();
  setPlaying(!isPlaying);
}

/**
 * Insert a cue at the playhead. Uses the effect selected in the library and the
 * selected position when available, otherwise inserts an empty cue.
 */
export function insertCueAtPlayhead(): void {
  const store = useProjectStore.getState();
  useUndoStore.getState().checkpoint();
  const effectId = store.selectedEffectId ?? '';
  const pos = store.selectedPositionId ? store.positions.find(p => p.id === store.selectedPositionId) : undefined;
  const id = `tl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  store.addTimelineItem({
    id,
    effectId,
    positionId: pos?.id,
    startTime: store.currentTime,
    trackIndex: 0,
    position: { x: pos?.x ?? 0, y: pos?.y ?? 0, z: pos?.z ?? 0 },
    ...(effectId ? {} : { notes: 'Empty cue' }),
  });
  store.selectTimelineItem(id);
  const effectName = effectId ? (findEffectById(effectId)?.name ?? effectId) : 'cue vazia';
  toast.success(`Cue inserida em ${store.currentTime.toFixed(2)}s · ${effectName}`);
}

/** Delete the selected cues if any, otherwise the selected positions. Undoable. */
export function deleteSelection(): void {
  const state = useProjectStore.getState();
  const cueIds = state.selectedTimelineItemIds.length > 0
    ? state.selectedTimelineItemIds
    : state.selectedTimelineItemId ? [state.selectedTimelineItemId] : [];
  if (cueIds.length > 0) {
    useUndoStore.getState().checkpoint();
    state.removeMultipleTimelineItems(cueIds);
    toast.info(cueIds.length === 1 ? 'Cue removida' : `${cueIds.length} cues removidas`);
    return;
  }
  const posIds = state.selectedPositionIds.length > 0
    ? state.selectedPositionIds
    : state.selectedPositionId ? [state.selectedPositionId] : [];
  if (posIds.length > 0) {
    useUndoStore.getState().checkpoint();
    posIds.forEach(id => state.removePosition(id));
    toast.info(posIds.length === 1 ? 'Posição removida' : `${posIds.length} posições removidas`);
  }
}

/**
 * Ctrl+D: duplicate the selected cues (+0.5 s) if any, otherwise the selected
 * positions (offset 2 m so the copy is visible). The copies become the new
 * selection, so pressing again keeps stepping forward. Undoable.
 */
export function duplicateSelection(): void {
  const state = useProjectStore.getState();
  const cueIds = state.selectedTimelineItemIds.length > 0
    ? state.selectedTimelineItemIds
    : state.selectedTimelineItemId ? [state.selectedTimelineItemId] : [];
  if (cueIds.length > 0) {
    useUndoStore.getState().checkpoint();
    const before = new Set(useProjectStore.getState().timelineItems.map(i => i.id));
    state.duplicateTimelineItems(cueIds);
    const created = useProjectStore.getState().timelineItems.filter(i => !before.has(i.id)).map(i => i.id);
    if (created.length === 1) state.selectTimelineItem(created[0]);
    else if (created.length > 1) useProjectStore.setState({ selectedTimelineItemIds: created, selectedTimelineItemId: created[created.length - 1] });
    toast.success(cueIds.length === 1 ? 'Cue duplicada' : `${cueIds.length} cues duplicadas`);
    return;
  }
  const posIds = state.selectedPositionIds.length > 0
    ? state.selectedPositionIds
    : state.selectedPositionId ? [state.selectedPositionId] : [];
  if (posIds.length === 0) return;
  useUndoStore.getState().checkpoint();
  const newIds: string[] = [];
  posIds.forEach(id => {
    const pos = state.positions.find(p => p.id === id);
    if (!pos) return;
    const newId = `pos-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    newIds.push(newId);
    state.addPosition({ ...pos, id: newId, name: `${pos.name}-Copy`, x: pos.x + 2, z: pos.z + 2 });
  });
  if (newIds.length > 0) {
    state.selectMultiplePositions(newIds);
    toast.success(newIds.length === 1 ? 'Posição duplicada' : `${newIds.length} posições duplicadas`);
  }
}
