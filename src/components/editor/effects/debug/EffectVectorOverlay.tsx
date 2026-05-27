/**
 * EffectVectorOverlay — R3F debug visualization of canonical PTS vectors
 * (cyan) and resolved unit vectors after parent heading + jitter (amber).
 *
 * Subscribes to `effectVectorDebug` singleton. Renders one pair of
 * ArrowHelpers + an HTML label per active entry. Gated by feature flag
 * `r_behavior_map_debug` (default OFF). Renders nothing when flag is OFF.
 *
 * Mount inside any R3F scene — typically once in FireworkRenderer.
 */
import { useEffect, useState } from 'react';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { isEnabled } from '@/lib/featureFlags';
import {
  snapshotEffectVectors,
  subscribeEffectVectors,
  type EffectVectorEntry,
} from '@/render/behavior/effectVectorDebug';

const CYAN = 0x7ad8ff;   // canonical PTS (pan/tilt as authored)
const AMBER = 0xffb547;  // resolved (after parent heading + jitter)
const ARROW_LEN = 6;     // meters
const HEAD_LEN = 0.9;
const HEAD_W = 0.5;

/** Convert pan/tilt (Finale 3D PTS) to unit vector — same convention as resolveEffectVector. */
function ptsToUnit(panDeg: number, tiltDeg: number): THREE.Vector3 {
  const p = (panDeg * Math.PI) / 180;
  const t = (tiltDeg * Math.PI) / 180;
  return new THREE.Vector3(
    Math.sin(p) * Math.sin(t),
    Math.cos(t),
    Math.cos(p) * Math.sin(t),
  ).normalize();
}

export default function EffectVectorOverlay() {
  const enabled = isEnabled('r_behavior_map_debug');
  const [entries, setEntries] = useState<EffectVectorEntry[]>([]);

  useEffect(() => {
    if (!enabled) return;
    const refresh = () => setEntries(snapshotEffectVectors());
    refresh();
    const off = subscribeEffectVectors(refresh);
    const tick = window.setInterval(refresh, 250); // expire TTL’d entries
    return () => {
      off();
      window.clearInterval(tick);
    };
  }, [enabled]);

  if (!enabled || entries.length === 0) return null;

  return (
    <group renderOrder={9999}>
      {entries.map((e) => {
        const origin = new THREE.Vector3(...e.position);
        const canon = ptsToUnit(e.canonical.pan, e.canonical.tilt);
        const resolved = new THREE.Vector3(e.resolved.x, e.resolved.y, e.resolved.z).normalize();
        return (
          <group key={e.id} position={origin.toArray()}>
            {/* Canonical PTS vector — cyan */}
            <arrowHelper
              args={[canon, new THREE.Vector3(0, 0, 0), ARROW_LEN, CYAN, HEAD_LEN, HEAD_W]}
            />
            {/* Resolved vector after heading + jitter — amber */}
            <arrowHelper
              args={[resolved, new THREE.Vector3(0, 0, 0), ARROW_LEN, AMBER, HEAD_LEN, HEAD_W]}
            />
            <Html
              center
              distanceFactor={30}
              position={[0, ARROW_LEN * 0.55, 0]}
              style={{
                pointerEvents: 'none',
                fontFamily: 'JetBrains Mono, monospace',
                fontSize: 10,
                color: '#7ad8ff',
                background: 'rgba(5,8,16,0.78)',
                padding: '2px 6px',
                borderRadius: 3,
                border: '1px solid rgba(122,216,255,0.35)',
                whiteSpace: 'nowrap',
              }}
            >
              {`${e.label ?? e.kind}  pan=${e.canonical.pan.toFixed(0)}° tilt=${e.canonical.tilt.toFixed(0)}°`}
            </Html>
          </group>
        );
      })}
    </group>
  );
}
