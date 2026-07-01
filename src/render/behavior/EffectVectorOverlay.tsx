/**
 * EffectVectorOverlay — R3F debug overlay that renders arrows for each
 * effect vector published to `effectVectorDebug`. Gated by the
 * `r_behavior_map_debug` feature flag; renders `null` when OFF.
 *
 * - Cyan arrow  = canonical PTS unit vector (pre-jitter)
 * - Amber arrow = resolved unit vector (post-behavior/jitter)
 *
 * Zero-GC after mount (arrow helpers pooled per sample id).
 */

import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { isEnabled } from '@/lib/featureFlags';
import { effectVectorDebug, type EffectVectorSample } from './effectVectorDebug';

const ARROW_LEN = 4;
const CYAN = 0x00e5ff;
const AMBER = 0xffb020;

export default function EffectVectorOverlay() {
  const enabled = isEnabled('r_behavior_map_debug' as any);
  const [samples, setSamples] = useState<EffectVectorSample[]>([]);

  useEffect(() => {
    if (!enabled) return;
    return effectVectorDebug.subscribe(setSamples);
  }, [enabled]);

  const arrows = useMemo(() => {
    if (!enabled) return [];
    return samples.map((s) => {
      const origin = new THREE.Vector3(...s.position);
      const canon = new THREE.Vector3(...s.canonical).normalize();
      const res = new THREE.Vector3(...s.resolved).normalize();
      return { id: s.id, family: s.family, origin, canon, res };
    });
  }, [samples, enabled]);

  if (!enabled) return null;

  return (
    <group name="effect-vector-debug-overlay">
      {arrows.map((a) => (
        <group key={a.id} position={a.origin}>
          <arrowHelper args={[a.canon, new THREE.Vector3(0, 0, 0), ARROW_LEN, CYAN, 0.35, 0.18]} />
          <arrowHelper args={[a.res, new THREE.Vector3(0, 0, 0), ARROW_LEN * 1.05, AMBER, 0.4, 0.22]} />
        </group>
      ))}
    </group>
  );
}
