/**
 * useGeoPositionsTerrainSnap — Continuously raycasts geo-bound positions
 * against the live Google Tiles mesh and writes the resulting Y back into
 * `useProjectStore.positions`.
 *
 * Unlike the previous "snap once" behaviour, this hook keeps re-evaluating
 * every position so that when Google 3D Tiles refine to a higher LOD (which
 * changes the terrain Y under a lat/lng), pins auto-correct instead of
 * staying stuck at the coarse height. Updates only fire when the delta
 * exceeds a small hysteresis (default 0.25 m) to avoid store churn.
 *
 * It also listens to the tiles loading state and forces a full re-scan
 * when the engine reports `ready` (LOD stabilised).
 */
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useProjectStore } from '@/store/useProjectStore';
import { useSceneStore } from '@/store/useSceneStore';
import { raycastTerrainGeo } from '@/core/geo/terrainQuery';
import {
  subscribeTilesLoading,
  getTilesLoadingState,
} from '@/core/geo/GoogleTilesEngine';

/** ~ every 0.5 s at 60 fps (round-robin over all positions). */
const QUERY_INTERVAL = 30;
const BATCH = 8;
/** Minimum Y delta (metres) required to write back to the store. */
const Y_HYSTERESIS_M = 0.25;

export function useGeoPositionsTerrainSnap(enabled = true) {
  const { scene } = useThree();
  const frameRef = useRef(0);
  const cursorRef = useRef(0);
  const forceRescanRef = useRef(false);
  const settings = useSceneStore((s) => s.settings);

  // Reset cursor + force full re-scan when anchor changes.
  useEffect(() => {
    cursorRef.current = 0;
    forceRescanRef.current = true;
  }, [settings.geoAnchorLat, settings.geoAnchorLon, settings.geoAnchorAlt]);

  // Re-scan when Google Tiles finish (re)loading — new LOD ⇒ new terrain Y.
  useEffect(() => {
    if (!enabled) return;
    return subscribeTilesLoading(() => {
      if (getTilesLoadingState() === 'ready') {
        cursorRef.current = 0;
        forceRescanRef.current = true;
      }
    });
  }, [enabled]);

  useFrame(() => {
    if (!enabled) return;
    frameRef.current++;
    if (!forceRescanRef.current && frameRef.current % QUERY_INTERVAL !== 0) return;

    const tiles = scene.getObjectByName('GoogleTilesGroup');
    if (!tiles) return;

    const { positions, updatePosition } = useProjectStore.getState();
    // Evaluate ALL geo-bound positions — never skip snapped ones, so LOD
    // refinements can correct the height drift that made some pins float.
    const candidates = positions.filter((p) => p.geo);
    if (candidates.length === 0) {
      forceRescanRef.current = false;
      return;
    }

    const anchor = {
      lat: settings.geoAnchorLat,
      lng: settings.geoAnchorLon,
      alt: settings.geoAnchorAlt,
    };

    const batchSize = forceRescanRef.current
      ? Math.min(candidates.length, BATCH * 4)
      : BATCH;
    const start = cursorRef.current % candidates.length;
    const end = Math.min(start + batchSize, candidates.length);

    for (let i = start; i < end; i++) {
      const p = candidates[i]!;
      const r = raycastTerrainGeo(p.geo!.lat, p.geo!.lng, scene, anchor);
      if (!r.hit) continue;
      const yAGL = p.geo!.altAGL ?? 0;
      const targetY = r.y + yAGL;
      if (
        !p.snappedToTerrain ||
        Math.abs((p.y ?? 0) - targetY) > Y_HYSTERESIS_M
      ) {
        updatePosition(p.id, { y: targetY, snappedToTerrain: true });
      }
    }

    if (end >= candidates.length) {
      cursorRef.current = 0;
      forceRescanRef.current = false;
    } else {
      cursorRef.current = end;
    }
  });
}
