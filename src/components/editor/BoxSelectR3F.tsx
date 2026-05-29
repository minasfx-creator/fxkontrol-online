import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useProjectStore } from '@/store/useProjectStore';
import { isLassoActive } from './SelectionModeBar';

/**
 * R3F-aware box selection — lives inside the Canvas so useThree is valid.
 * Listens for the 'box-select-complete' custom event dispatched by BoxSelectOverlay.
 */
export function BoxSelectR3F() {
  const { camera } = useThree();
  const positions = useProjectStore(s => s.positions);
  const selectMultiplePositions = useProjectStore(s => s.selectMultiplePositions);
  const editorMode = useProjectStore(s => s.editorMode);

  useEffect(() => {
    const handler = (e: CustomEvent) => {
      if (editorMode !== 'select') return;
      const { left, right, top, bottom, canvasWidth, canvasHeight } = e.detail;

      const ndcLeft = (left / canvasWidth) * 2 - 1;
      const ndcRight = (right / canvasWidth) * 2 - 1;
      const ndcTop = -(top / canvasHeight) * 2 + 1;
      const ndcBottom = -(bottom / canvasHeight) * 2 + 1;

      const minNdcX = Math.min(ndcLeft, ndcRight);
      const maxNdcX = Math.max(ndcLeft, ndcRight);
      const minNdcY = Math.min(ndcTop, ndcBottom);
      const maxNdcY = Math.max(ndcTop, ndcBottom);

      const selected: string[] = [];
      const projected = new THREE.Vector3();

      positions.forEach(pos => {
        projected.set(pos.x, pos.y + 0.4, pos.z);
        projected.project(camera);

        if (
          projected.x >= minNdcX && projected.x <= maxNdcX &&
          projected.y >= minNdcY && projected.y <= maxNdcY &&
          projected.z > 0 && projected.z < 1
        ) {
          selected.push(pos.id);
        }
      });

      if (selected.length > 0) {
        const store = useProjectStore.getState();
        if (store.selectionMode === 'both') {
          store.selectMultiplePositionsAndLinkedEvents(selected);
        } else {
          selectMultiplePositions(selected);
        }
      }
    };

    window.addEventListener('box-select-complete' as any, handler as any);
    return () => window.removeEventListener('box-select-complete' as any, handler as any);
  }, [camera, positions, selectMultiplePositions, editorMode]);

  return null;
}
