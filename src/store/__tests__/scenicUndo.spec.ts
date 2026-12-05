import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useTimelineHistory, COALESCE_MS } from '@/store/useTimelineHistory';
import { useSceneStore, type SiteModel } from '@/store/useSceneStore';
import { useUndoStore } from '@/store/useUndoStore';

const model = (id: string): SiteModel => ({
  id, name: id, url: `blob:http://x/${id}`, position: [0, 0, 0], rotation: [0, 0, 0], scale: 1, visible: true, source: 'test',
});

describe('scenic 3D models in the undo history', () => {
  beforeEach(() => {
    useSceneStore.setState({ siteModels: [], selectedSiteModelId: null });
    useTimelineHistory.getState().clear();
  });

  it('undoes and redoes adding a model', () => {
    useSceneStore.getState().addSiteModel(model('stage'));
    expect(useUndoStore.getState().undo()).toBe('Adicionar modelo 3D');
    expect(useSceneStore.getState().siteModels).toHaveLength(0);
    useUndoStore.getState().redo();
    expect(useSceneStore.getState().siteModels.map(m => m.id)).toEqual(['stage']);
  });

  it('brings a removed model back with its URL intact', () => {
    const revoke = vi.fn();
    const original = URL.revokeObjectURL;
    URL.revokeObjectURL = revoke;
    useSceneStore.getState().addSiteModel(model('tower'));
    useSceneStore.getState().selectSiteModel('tower');
    useSceneStore.getState().removeSiteModel('tower');
    expect(useSceneStore.getState().selectedSiteModelId).toBeNull();
    expect(useUndoStore.getState().undo()).toBe('Remover modelo 3D');
    expect(useSceneStore.getState().siteModels[0].url).toBe('blob:http://x/tower');
    expect(revoke).not.toHaveBeenCalled();
    URL.revokeObjectURL = original;
  });

  it('turns one continuous transform into one undo step', () => {
    useSceneStore.getState().addSiteModel(model('barge'));
    for (let i = 1; i <= 30; i++) {
      useSceneStore.getState().updateSiteModel('barge', { position: [i, 0, 0], rotation: [0, 0, 0], scale: 1 });
    }
    expect(useTimelineHistory.getState().past).toHaveLength(2);
    useUndoStore.getState().undo();
    expect(useSceneStore.getState().siteModels[0].position).toEqual([0, 0, 0]);
  });

  it('starts a new step after a pause or a different change', () => {
    vi.useFakeTimers();
    try {
      useSceneStore.getState().addSiteModel(model('m'));
      useSceneStore.getState().updateSiteModel('m', { scale: 2 });
      vi.advanceTimersByTime(COALESCE_MS + 10);
      useSceneStore.getState().updateSiteModel('m', { scale: 3 });
      useSceneStore.getState().updateSiteModel('m', { visible: false });
      expect(useTimelineHistory.getState().past.map(e => e.label)).toEqual([
        'Adicionar modelo 3D', 'Ajustar modelo 3D', 'Ajustar modelo 3D', 'Mostrar/ocultar modelo 3D',
      ]);
      useUndoStore.getState().undo();
      useUndoStore.getState().undo();
      expect(useSceneStore.getState().siteModels[0]).toMatchObject({ scale: 2, visible: true });
    } finally {
      vi.useRealTimers();
    }
  });

  it('records nothing for a model that does not exist', () => {
    useSceneStore.getState().removeSiteModel('ghost');
    useSceneStore.getState().updateSiteModel('ghost', { scale: 2 });
    expect(useTimelineHistory.getState().past).toHaveLength(0);
  });
});
