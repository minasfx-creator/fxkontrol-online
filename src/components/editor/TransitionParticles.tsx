/**
 * TransitionParticles — Spark burst emitted from each drone when it moves
 * significantly (formation transition). Particles stream from the drone
 * positions using a simple CPU-side velocity-decay system rendered as
 * additive Points — no heavy GPU compute needed at this scale.
 */
import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useProjectStore } from '@/store/useProjectStore';

const MAX_PARTICLES = 4096;
const EMIT_THRESHOLD = 0.8;    // min displacement (metres) to trigger emit
const EMIT_PER_DRONE = 3;      // sparks per drone per trigger
const PARTICLE_LIFE  = 0.9;    // seconds
const GRAVITY        = -4.0;
const DRAG           = 1.8;

interface Particle {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number;
  r: number; g: number; b: number;
}

const TRANS_VERTEX = /* glsl */ `
  attribute float aOpacity;
  attribute vec3  aColor;
  varying float vOpacity;
  varying vec3  vColor;
  void main() {
    vOpacity = aOpacity;
    vColor   = aColor;
    vec4 mv  = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = max(1.0, 5.0 * aOpacity);
    gl_Position  = projectionMatrix * mv;
  }
`;

const TRANS_FRAGMENT = /* glsl */ `
  varying float vOpacity;
  varying vec3  vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = exp(-d * d * 5.0) * vOpacity;
    if (a < 0.004) discard;
    gl_FragColor = vec4(vColor * (1.0 + (1.0 - d) * 0.5), a);
  }
`;

export default function TransitionParticles() {
  const pointsRef = useRef<THREE.Points>(null);
  const particles = useRef<Particle[]>([]);
  const prevPositions = useRef<Map<number, { x: number; y: number; z: number }>>(new Map());

  const droneFormations = useProjectStore(s => s.droneFormations);
  const currentTime     = useProjectStore(s => s.currentTime);
  const selectedId      = useProjectStore(s => s.selectedFormationId);

  const { positions, colors, opacities } = useMemo(() => ({
    positions: new Float32Array(MAX_PARTICLES * 3),
    colors:    new Float32Array(MAX_PARTICLES * 3),
    opacities: new Float32Array(MAX_PARTICLES),
  }), []);

  const material = useMemo(() => new THREE.ShaderMaterial({
    vertexShader:   TRANS_VERTEX,
    fragmentShader: TRANS_FRAGMENT,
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

  // Active formation at current time
  const activeFormation = useMemo(() => {
    for (const f of droneFormations) {
      const end = f.startTime + f.transitionDuration + f.holdDuration;
      if (currentTime >= f.startTime && currentTime <= end) return f;
    }
    return droneFormations.find(f => f.id === selectedId) ?? droneFormations[0] ?? null;
  }, [droneFormations, selectedId, currentTime]);

  useFrame((_, dt) => {
    const pts = pointsRef.current;
    if (!pts) return;
    const clampedDt = Math.min(dt, 0.05);

    // ── Emit new sparks when drones are in motion ──
    if (activeFormation?.points) {
      const pts3d = activeFormation.points;
      const hex   = activeFormation.color ?? '#00ffcc';
      const col   = new THREE.Color(hex);
      const height = activeFormation.height ?? 30;

      pts3d.slice(0, Math.min(pts3d.length, 200)).forEach((p, idx) => {
        const wx = p.x;
        const wy = height - p.z;
        const wz = 0;
        const prev = prevPositions.current.get(idx);
        if (prev) {
          const dx = wx - prev.x;
          const dy = wy - prev.y;
          const dz = wz - prev.z;
          const disp = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (disp > EMIT_THRESHOLD && particles.current.length < MAX_PARTICLES - EMIT_PER_DRONE) {
            for (let k = 0; k < EMIT_PER_DRONE; k++) {
              const speed = 1.5 + Math.random() * 3.0;
              const az    = Math.random() * Math.PI * 2;
              const el    = (Math.random() - 0.5) * Math.PI * 0.6;
              particles.current.push({
                x: wx, y: wy, z: wz,
                vx: Math.cos(el) * Math.cos(az) * speed,
                vy: Math.abs(Math.sin(el)) * speed + 1.0,
                vz: Math.cos(el) * Math.sin(az) * speed,
                life: PARTICLE_LIFE * (0.6 + Math.random() * 0.4),
                r: col.r, g: col.g, b: col.b,
              });
            }
          }
        }
        prevPositions.current.set(idx, { x: wx, y: wy, z: wz });
      });
    }

    // ── Tick existing particles ──
    let alive = 0;
    const next: Particle[] = [];
    for (const p of particles.current) {
      p.life -= clampedDt;
      if (p.life <= 0) continue;
      p.vy += GRAVITY  * clampedDt;
      const dragF = 1 - DRAG * clampedDt;
      p.vx *= dragF; p.vy *= dragF; p.vz *= dragF;
      p.x  += p.vx * clampedDt;
      p.y  += p.vy * clampedDt;
      p.z  += p.vz * clampedDt;
      next.push(p);
      alive++;
    }
    particles.current = next;

    // ── Write to GPU buffers ──
    for (let i = 0; i < Math.min(alive, MAX_PARTICLES); i++) {
      const p  = particles.current[i];
      const pi = i * 3;
      const lifeRatio = p.life / PARTICLE_LIFE;
      positions[pi]     = p.x;
      positions[pi + 1] = p.y;
      positions[pi + 2] = p.z;
      // Cool toward ember-orange near end of life
      const cool = Math.max(0, 1 - lifeRatio * 1.4);
      colors[pi]     = p.r + (0.8 - p.r) * cool;
      colors[pi + 1] = p.g * (1 - cool * 0.7);
      colors[pi + 2] = p.b * (1 - cool);
      opacities[i]   = lifeRatio ** 0.7;
    }
    // Zero remainder
    for (let i = alive; i < MAX_PARTICLES; i++) opacities[i] = 0;

    geometry.setDrawRange(0, Math.min(alive, MAX_PARTICLES));
    (geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (geometry.attributes.aColor   as THREE.BufferAttribute).needsUpdate = true;
    (geometry.attributes.aOpacity as THREE.BufferAttribute).needsUpdate = true;
  });

  return (
    <points ref={pointsRef} geometry={geometry} material={material} renderOrder={6} frustumCulled={false} />
  );
}
