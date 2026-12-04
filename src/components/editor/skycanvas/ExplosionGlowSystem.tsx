/**
 * ExplosionGlowSystem — Pooled PointLight system for dynamic terrain/water illumination.
 * Zero-GC: pre-allocated pool of 8 lights, recycled via LRU.
 * Reads from ActiveBurstScanner (sharedState) each frame.
 */
import { useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { getActiveBurstScan } from './sharedState';

const POOL_SIZE = 4;
interface PooledLight { light: THREE.PointLight }

export function ExplosionGlowSystem() {
  const { scene } = useThree();
  const poolRef = useRef<PooledLight[]>([]);
  const groupRef = useRef<THREE.Group>(new THREE.Group());

  // Initialize pool once
  useEffect(() => {
    const group = groupRef.current;
    group.name = 'ExplosionGlowPool';
    scene.add(group);

    const pool: PooledLight[] = [];
    for (let i = 0; i < POOL_SIZE; i++) {
      const light = new THREE.PointLight(0xffffff, 0, 80);
      light.castShadow = false;
      light.visible = false;
      group.add(light);
      pool.push({ light });
    }
    poolRef.current = pool;

    return () => {
      scene.remove(group);
      pool.forEach(p => p.light.dispose());
    };
  }, [scene]);

  useFrame(() => {
    const pool = poolRef.current;
    const bursts = getActiveBurstScan().illuminatingBursts;
    // No autonomous clock: paused, scrubbed or removed cues produce exactly
    // the illumination described by the current simulation snapshot.
    for (let i = 0; i < pool.length; i++) {
      const light = pool[i].light;
      const burst = bursts[i];
      if (!burst || burst.intensity <= 0) {
        light.visible = false;
        light.intensity = 0;
        continue;
      }
      light.position.set(burst.x, burst.y, burst.z);
      light.color.set(burst.color);
      light.distance = Math.min(100, 25 + burst.caliber * 8);
      light.intensity = burst.intensity * burst.energy * 0.75;
      light.visible = true;
    }
  });

  return null;
}
