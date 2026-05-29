/**
 * LightTrails — Additive light trails behind each drone.
 * Keeps a short history of positions per drone and renders them as
 * a single GPU-efficient Points geometry with per-vertex color/opacity.
 *
 * Architecture: one shared BufferGeometry, MAX_DRONES × TRAIL_LEN vertices.
 * Zero per-frame allocation — all updates go through typed array views.
 */
import { useRef, useMemo, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const MAX_DRONES  = 500;
const TRAIL_LEN   = 24;   // points per drone
const TOTAL_VERTS = MAX_DRONES * TRAIL_LEN;

interface DronePosition {
  x: number;
  y: number;
  z: number;
  color?: string;
}

interface Props {
  dronePositions: DronePosition[];
  intensity?: number;
}

const _hexColor = new THREE.Color();

const TRAIL_VERTEX = /* glsl */ `
  attribute vec3  aColor;
  attribute float aOpacity;

  varying vec3  vColor;
  varying float vOpacity;

  void main() {
    vColor   = aColor;
    vOpacity = aOpacity;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    // Trail points slightly larger at head, smaller at tail
    gl_PointSize = max(1.0, 6.0 * aOpacity);
    gl_Position  = projectionMatrix * mvPos;
  }
`;

const TRAIL_FRAGMENT = /* glsl */ `
  varying vec3  vColor;
  varying float vOpacity;

  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    // Gaussian core + soft corona
    float core   = exp(-d * d * 6.0);
    float corona = exp(-d * d * 1.8) * 0.35;
    float alpha  = (core + corona) * vOpacity;
    if (alpha < 0.005) discard;
    // HDR emission: head of trail can exceed 1 for bloom pickup
    gl_FragColor = vec4(vColor * (1.0 + core * 0.6), alpha);
  }
`;

export default function LightTrails({ dronePositions, intensity = 0.4 }: Props) {
  const pointsRef = useRef<THREE.Points>(null);

  // Pre-allocated GPU buffers
  const { positions, colors, opacities } = useMemo(() => ({
    positions: new Float32Array(TOTAL_VERTS * 3),
    colors:    new Float32Array(TOTAL_VERTS * 3),
    opacities: new Float32Array(TOTAL_VERTS),
  }), []);

  // Per-drone ring-buffer history
  const historyRef = useRef<Array<{ x: number; y: number; z: number; color: string }[]>>([]);

  const material = useMemo(() => new THREE.ShaderMaterial({
    vertexShader:   TRAIL_VERTEX,
    fragmentShader: TRAIL_FRAGMENT,
    uniforms: {},
    transparent: true,
    blending:    THREE.AdditiveBlending,
    depthWrite:  false,
    depthTest:   true,
  }), []);

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor',   new THREE.BufferAttribute(colors,    3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aOpacity', new THREE.BufferAttribute(opacities, 1).setUsage(THREE.DynamicDrawUsage));
    return geo;
  }, [positions, colors, opacities]);

  // Initialise / resize history when drone count changes
  useEffect(() => {
    const count = Math.min(dronePositions.length, MAX_DRONES);
    while (historyRef.current.length < count) historyRef.current.push([]);
    historyRef.current.length = count;
  }, [dronePositions.length]);

  useFrame(() => {
    const pts   = pointsRef.current;
    if (!pts) return;

    const count    = Math.min(dronePositions.length, MAX_DRONES);
    const history  = historyRef.current;
    const baseAlpha = Math.min(intensity, 1);

    for (let d = 0; d < count; d++) {
      const dp   = dronePositions[d];
      const hist = history[d];
      const hex  = dp.color ?? '#00ffcc';

      // Push current position to front
      hist.unshift({ x: dp.x, y: dp.y, z: dp.z, color: hex });
      if (hist.length > TRAIL_LEN) hist.length = TRAIL_LEN;

      _hexColor.set(hex);

      for (let t = 0; t < TRAIL_LEN; t++) {
        const vi = (d * TRAIL_LEN + t);
        const pi = vi * 3;

        if (t < hist.length) {
          const pt = hist[t];
          positions[pi]     = pt.x;
          positions[pi + 1] = pt.y;
          positions[pi + 2] = pt.z;

          // Quadratic fade: bright at head (t=0), transparent at tail
          const fade = (1 - t / TRAIL_LEN) ** 1.6 * baseAlpha;
          _hexColor.set(pt.color);
          colors[pi]     = _hexColor.r;
          colors[pi + 1] = _hexColor.g;
          colors[pi + 2] = _hexColor.b;
          opacities[vi]  = fade;
        } else {
          // No history yet — park below scene
          positions[pi]     = 0;
          positions[pi + 1] = -1e4;
          positions[pi + 2] = 0;
          opacities[vi]     = 0;
        }
      }
    }

    // Zero-out inactive drone slots
    for (let d = count; d < MAX_DRONES; d++) {
      for (let t = 0; t < TRAIL_LEN; t++) {
        opacities[d * TRAIL_LEN + t] = 0;
      }
    }

    (geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (geometry.attributes.aColor   as THREE.BufferAttribute).needsUpdate = true;
    (geometry.attributes.aOpacity as THREE.BufferAttribute).needsUpdate = true;

    // Tight draw range to avoid rendering empty tail
    geometry.setDrawRange(0, count * TRAIL_LEN);
  });

  return (
    <points ref={pointsRef} geometry={geometry} material={material} renderOrder={5} frustumCulled={false} />
  );
}
