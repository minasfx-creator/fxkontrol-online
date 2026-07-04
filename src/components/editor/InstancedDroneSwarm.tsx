/**
 * InstancedDroneSwarm — Instanced mesh rendering for drone swarm visualization
 */
import { useRef, useLayoutEffect } from 'react';
import * as THREE from 'three';

interface Props {
  positions: { x: number; y: number; z: number }[];
  scale?: number;
}

const _dummy = new THREE.Object3D();

export default function InstancedDroneSwarm({ positions, scale = 1 }: Props) {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  // Side effect must run AFTER the mesh mounts (ref set). useMemo is
  // synchronous during render and fires before the ref is attached, so
  // matrices never made it to the GPU on first render — swarm rendered
  // stacked at origin. useLayoutEffect ensures ref exists and re-syncs
  // whenever positions/scale change.
  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const n = Math.min(positions.length, mesh.count);
    for (let i = 0; i < n; i++) {
      _dummy.position.set(positions[i].x, positions[i].y, positions[i].z);
      _dummy.scale.setScalar(scale);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    // Bound the visible instance count so leftover matrices from a shrunk
    // swarm don't render as ghosts at the origin.
    mesh.count = n;
  }, [positions, scale]);

  if (positions.length === 0) return null;

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, positions.length]}>
      <sphereGeometry args={[0.3, 8, 8]} />
      <meshStandardMaterial color="hsl(190, 100%, 50%)" emissive="hsl(190, 100%, 30%)" emissiveIntensity={0.5} />
    </instancedMesh>
  );
}
