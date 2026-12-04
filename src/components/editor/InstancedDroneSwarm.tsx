/**
 * InstancedDroneSwarm — Instanced mesh rendering for drone swarm visualization
 * Per-instance emissive color driven by formation color data (HDR bloom-ready).
 */
import { useRef, useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';

interface Props {
  positions: { x: number; y: number; z: number; color?: string }[];
  scale?: number;
  /** HDR emissive multiplier — >1 lights up bloom passes. */
  emissiveBoost?: number;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const DEFAULT_COLOR = '#00d4ff';

export default function InstancedDroneSwarm({
  positions,
  scale = 1,
  emissiveBoost = 3.5,
}: Props) {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  // Pre-allocated instanceColor buffer (Zero-GC on formation change).
  const colorArray = useMemo(
    () => new Float32Array(Math.max(positions.length, 1) * 3),
    [positions.length],
  );

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const n = positions.length;

    for (let i = 0; i < n; i++) {
      const p = positions[i];
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.scale.setScalar(scale);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);

      _color.set(p.color || DEFAULT_COLOR).multiplyScalar(emissiveBoost);
      mesh.setColorAt(i, _color);
    }

    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [positions, scale, emissiveBoost]);

  if (positions.length === 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, positions.length]}
      frustumCulled={false}
    >
      <sphereGeometry args={[0.3, 12, 12]} />
      {/* meshBasicMaterial ignora luz da cena — LED puro, sempre visível.
          instanceColor multiplica a cor base (branca) por posições[i].color × emissiveBoost. */}
      <meshBasicMaterial color="#ffffff" toneMapped={false} vertexColors={false} />
    </instancedMesh>
  );
}
