/**
 * Viewport drag-and-drop handler — extracted from Index.tsx to reduce main chunk.
 */
import { useCallback, type DragEvent } from 'react';
import { useProjectStore } from '@/store/useProjectStore';
import { useUndoStore } from '@/store/useUndoStore';
import { getEffectById } from '@/data/effectLibraryMap';
import { toast } from 'sonner';

export const SUPPORTED_DROP_EXTENSIONS = [
  'mvr', 'csv', 'json', 'vviz', 'uasset', 'umap', 'copy', 't3d',
  'png', 'jpg', 'jpeg', 'tif', 'tiff', 'bmp',
  'udatasmith', 'ds', 'fbx', 'obj', 'gltf', 'glb', 'skp', 'ifc', '3ds', 'dae', 'dwg',
];

export function getDropType(ext: string): string {
  if (ext === 'mvr') return 'mvr';
  if (ext === 'csv') return 'csv';
  if (ext === 'vviz') return 'vviz';
  if (ext === 'uasset' || ext === 'umap') return 'uasset';
  if (['png', 'jpg', 'jpeg', 'tif', 'tiff', 'bmp'].includes(ext)) return 'heightmap';
  if (ext === 't3d') return 'ue5map';
  if (['udatasmith', 'ds', 'fbx', 'obj', 'gltf', 'glb', 'skp', 'ifc', '3ds', 'dae', 'dwg', 'c4d', 'rvt'].includes(ext)) return 'twinmotion';
  return 'ue5json';
}

export function useViewportDrop(setIsDragOver: (v: boolean) => void) {
  const onDragOver = useCallback((e: DragEvent) => {
    if (e.dataTransfer.types.includes('application/showven-equipment') || e.dataTransfer.types.includes('application/effect-id')) {
      e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; return;
    }
    if (e.dataTransfer.types.includes('Files')) {
      e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setIsDragOver(true);
    }
  }, [setIsDragOver]);

  const onDragLeave = useCallback((e: DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragOver(false);
  }, [setIsDragOver]);

  const onDrop = useCallback((e: DragEvent) => {
    setIsDragOver(false);
    if (e.dataTransfer.files?.length > 0) {
      const file = e.dataTransfer.files[0];
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      if (SUPPORTED_DROP_EXTENSIONS.includes(ext)) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('viewport-file-drop', { detail: { file, type: getDropType(ext) } }));
        toast.info(`📂 ${file.name} dropped — opening importer...`);
        return;
      }
    }
    const raw = e.dataTransfer.getData('application/showven-equipment');
    const libraryId = e.dataTransfer.getData('application/effect-id');
    if (!raw && !libraryId) return;
    e.preventDefault();
    try {
      const preset = raw ? JSON.parse(raw) : null;
      const presetEffects: Record<string, string> = {
        flame: 'sfx-04', sparkular: 'sfx-03', fog_low: 'sfx-08',
        confetti: 'sfx-06', cryo: 'sfx-01',
      };
      const id = libraryId || presetEffects[preset?.effectType] || preset?.effectType;
      const effect = getEffectById(id);
      if (!id || (!preset && !effect)) return;
      const detail = { x: e.clientX, y: e.clientY, point: null as { x: number; y: number; z: number } | null };
      window.dispatchEvent(new CustomEvent('fxk-pick-drop-surface', { detail }));
      if (!detail.point) { toast.info('Solte o equipamento sobre o palco ou o chão da cena.'); return; }
      const store = useProjectStore.getState();
      const posId = crypto.randomUUID();
      const name = preset?.name || effect?.name || id;
      const point = detail.point;
      useUndoStore.getState().checkpoint();
      store.addPosition({ id: posId, name, ...point, type: 'pyro',
        scenicEquipment: preset || effect?.type === 'sfx' || effect?.partType === 'flame'
          ? (effect?.partType === 'flame' || preset?.effectType === 'flame' ? 'flame' : 'case') : undefined,
        color: effect?.color || '#ff8800', heading: 0, pitch: 90, roll: 0 });
      store.addTimelineItem({ id: crypto.randomUUID(), positionId: posId, effectId: id,
        startTime: store.currentTime, trackIndex: 0, position: { ...point } });
      store.selectPosition(posId);
      toast.success(`${name} na cena`);
    } catch { toast.error('Não foi possível posicionar o equipamento.'); }
  }, [setIsDragOver]);

  return { onDragOver, onDragLeave, onDrop };
}
