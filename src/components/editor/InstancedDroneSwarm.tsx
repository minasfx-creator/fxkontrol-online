/**
 * InstancedDroneSwarm — per-drone color, HDR halo, and LED pulse animation.
 */
import { useRef, useMemo, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useProjectStore } from '@/store/useProjectStore';

interface DronePosition {
  x: number;
  y: number;
  z: number;
  color?: string;
}

interface Props {
  positions: DronePosition[];
  scale?: number;
}

const _dummy  = new THREE.Object3D();
const _color  = new THREE.Color();

/** Shared halo sprite texture (generated once) */
let _haloTex: THREE.Texture | null = null;
function getHaloTexture(): THREE.Texture {
  if (_haloTex) return _haloTex;
  const canvas = document.createElement('canvas');
  canvas.width = 64; canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0,    'rgba(255,255,255,1.0)');
  g.addColorStop(0.12, 'rgba(255,255,255,0.7)');
  g.addColorStop(0.40, 'rgba(255,255,255,0.15)');
  g.addColorStop(1,    'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  _haloTex = new THREE.CanvasTexture(canvas);
  return _haloTex;
}

export default function InstancedDroneSwarm({ positions, scale = 1 }: Props) {
  const bodyRef  = useRef<THREE.InstancedMesh>(null);
  const haloRef  = useRef<THREE.InstancedMesh>(null);

  const droneFormations   = useProjectStore(s => s.droneFormations);
  const selectedId        = useProjectStore(s => s.selectedFormationId);
  const currentTime       = useProjectStore(s => s.currentTime);

  // Active formation at current time — drives ledIntensity and pulseFreq
  const activeFormation = useMemo(() => {
    if (droneFormations.length === 0) return null;
    // Find formation that covers currentTime, else fall back to selected or first
    for (const f of droneFormations) {
      const end = f.startTime + f.transitionDuration + f.holdDuration;
      if (currentTime >= f.startTime && currentTime <= end) return f;
    }
    return droneFormations.find(f => f.id === selectedId) ?? droneFormations[0];
  }, [droneFormations, selectedId, currentTime]);

  const ledIntensity = activeFormation?.ledIntensity ?? 3.5;
  const pulseFreq    = activeFormation?.ledPulseFreq  ?? 0;

  const count = positions.length;

  // Halo sprite material — single instance, color tinted per-drone via instanceColor
  const haloMat = useMemo(() => new THREE.MeshBasicMaterial({
    map: getHaloTexture(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: Math.min(ledIntensity / 6, 1),
    side: THREE.DoubleSide,
  }), []); // eslint-disable-line react-hooks/exhaustive-deps

  // Body material — emissive glow driven by ledIntensity
  const bodyMat = useMemo(() => new THREE.MeshStandardMaterial({
    emissive: new THREE.Color(0.2, 0.8, 1.0),
    emissiveIntensity: Math.min(ledIntensity * 0.4, 3),
    roughness: 0.4,
    metalness: 0.6,
  }), []); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync matrices and colors when positions change
  useEffect(() => {
    const body  = bodyRef.current;
    const halo  = haloRef.current;
    if (!body || !halo || count === 0) return;

    for (let i = 0; i < count; i++) {
      const p = positions[i];
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.scale.setScalar(scale * 0.3);
      _dummy.updateMatrix();
      body.setMatrixAt(i, _dummy.matrix);

      // Halo: larger billboard
      _dummy.scale.setScalar(scale * 1.4);
      _dummy.updateMatrix();
      halo.setMatrixAt(i, _dummy.matrix);

      // Per-drone color from choreography
      if (p.color) {
        _color.set(p.color);
      } else {
        _color.set(activeFormation?.color ?? '#00ffcc');
      }
      body.setColorAt(i, _color);
      halo.setColorAt(i, _color);
    }

    body.instanceMatrix.needsUpdate = true;
    halo.instanceMatrix.needsUpdate = true;
    if (body.instanceColor) body.instanceColor.needsUpdate = true;
    if (halo.instanceColor) halo.instanceColor.needsUpdate = true;
  }, [positions, count, scale, activeFormation]);

  // Per-frame: pulse animation for halo opacity/scale
  useFrame(({ clock }) => {
    const halo = haloRef.current;
    if (!halo) return;

    let opacityMult = 1;
    let scaleMult   = 1;

    if (pulseFreq > 0) {
      const t = clock.getElapsedTime();
      const sine = 0.5 + 0.5 * Math.sin(t * pulseFreq * Math.PI * 2);
      opacityMult = 0.25 + sine * 0.75;
      scaleMult   = 1.0  + sine * 0.35;
    }

    (halo.material as THREE.MeshBasicMaterial).opacity =
      Math.min((ledIntensity / 6) * opacityMult, 1);

    if (pulseFreq > 0) {
      for (let i = 0; i < count; i++) {
        const p = positions[i];
        _dummy.position.set(p.x, p.y, p.z);
        _dummy.scale.setScalar(scale * 1.4 * scaleMult);
        _dummy.updateMatrix();
        halo.setMatrixAt(i, _dummy.matrix);
      }
      halo.instanceMatrix.needsUpdate = true;
    }
  });

  if (count === 0) return null;

  return (
    <>
      {/* Drone body — small sphere with emissive color */}
      <instancedMesh ref={bodyRef} args={[undefined, undefined, count]}>
        <sphereGeometry args={[0.3, 8, 6]} />
        <primitive object={bodyMat} attach="material" />
      </instancedMesh>

      {/* LED halo — additive billboard sprite */}
      <instancedMesh ref={haloRef} args={[undefined, undefined, count]} renderOrder={10}>
        <planeGeometry args={[1, 1]} />
        <primitive object={haloMat} attach="material" />
      </instancedMesh>
    </>
  );
}
