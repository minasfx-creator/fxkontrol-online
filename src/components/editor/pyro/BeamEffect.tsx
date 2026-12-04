/**
 * BeamEffect — lasers and stage lights: additive light cones with a soft
 * edge and length falloff, animated from the cue time only (exact scrub).
 *
 *  - laser: thin beams in the library's pattern (fan, harp, tunnel, cone,
 *    single, wave, grid), sweeping;
 *  - moving heads (spot / wash / beam), searchlights and follow spots: one
 *    cone each, panning;
 *  - strobes and blinders: a flashing glow at the fixture.
 */
import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Effect } from '@/data/effectLibrary';

const beamVertex = /* glsl */ `
varying float vV;
varying vec3 vN;
varying vec3 vView;
void main() {
  vV = uv.y;
  vN = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;

const beamFragment = /* glsl */ `
uniform vec3 uColor;
uniform float uIntensity;
uniform float uHardness;
varying float vV;
varying vec3 vN;
varying vec3 vView;
void main() {
  // Brightest along the axis as seen from the camera, fading with distance.
  float facing = abs(dot(normalize(vN), normalize(vView)));
  float core = pow(facing, uHardness);
  float along = pow(1.0 - vV, 1.4);
  float a = core * along * uIntensity;
  gl_FragColor = vec4(uColor * (1.0 + core * 1.5), a);
}
`;

type BeamKind = 'laser' | 'spot' | 'wash' | 'beam' | 'search' | 'strobe' | 'par';

interface Beam { dir: THREE.Vector3 }

function kindOf(effect: Effect): BeamKind {
  if (effect.type === 'laser') return 'laser';
  const n = effect.name.toLowerCase();
  if (/search|sky ?track|holofote/.test(n)) return 'search';
  if (/strobe|blinder/.test(n)) return 'strobe';
  if (effect.beamType === 'wash' || /wash/.test(n)) return 'wash';
  if (effect.beamType === 'beam' || /sharpy|beam/.test(n)) return 'beam';
  if (effect.beamType === 'spot' || /spot|follow/.test(n)) return 'spot';
  return 'par';
}

const SPEC: Record<BeamKind, { length: number; radius: number; hardness: number; intensity: number }> = {
  laser: { length: 160, radius: 0.12, hardness: 1.2, intensity: 1.4 },
  beam: { length: 120, radius: 1.6, hardness: 3, intensity: 0.5 },
  spot: { length: 60, radius: 5, hardness: 2, intensity: 0.28 },
  wash: { length: 40, radius: 12, hardness: 1.2, intensity: 0.16 },
  search: { length: 400, radius: 10, hardness: 3, intensity: 0.35 },
  par: { length: 25, radius: 6, hardness: 1.2, intensity: 0.18 },
  strobe: { length: 0, radius: 0, hardness: 1, intensity: 1 },
};

/** Beam directions of a laser pattern at time t. */
function laserBeams(pattern: string, count: number, t: number): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  const sweep = Math.sin(t * 0.9) * 0.5;
  for (let i = 0; i < count; i++) {
    const k = count > 1 ? i / (count - 1) : 0.5;
    let x = 0, y = 1, z = 0;
    switch (pattern) {
      case 'harp': x = (k - 0.5) * 0.9; y = 1; break;
      case 'tunnel': case 'cone': {
        const a = (i / count) * Math.PI * 2 + t * 1.5;
        x = Math.cos(a) * 0.35; z = Math.sin(a) * 0.35; y = 1; break;
      }
      case 'single': x = sweep; y = 1; break;
      case 'wave': x = (k - 0.5) * 1.4; y = 1 + Math.sin(t * 3 + k * 6) * 0.25; break;
      case 'grid': x = (k - 0.5) * 1.2; z = ((i % 2) - 0.5) * 0.6; y = 1; break;
      case 'fan':
      default: x = (k - 0.5) * 1.6 + sweep * 0.3; y = 1; break;
    }
    out.push(new THREE.Vector3(x, y, z).normalize());
  }
  return out;
}

export interface BeamEffectProps {
  effect: Effect;
  position: [number, number, number];
  /** Seconds since the cue started. */
  elapsed: number;
  duration: number;
  heading?: number;
  brightness?: number;
}

export default function BeamEffect({ effect, position, elapsed, duration, heading = 0, brightness = 1 }: BeamEffectProps) {
  const kind = kindOf(effect);
  const spec = SPEC[kind];
  const count = kind === 'laser' ? Math.max(1, Math.min(24, effect.beamCount ?? 8)) : 1;
  const color = useMemo(() => new THREE.Color(effect.color || '#FFFFFF'), [effect.color]);

  const geometry = useMemo(() => {
    if (kind === 'strobe') return new THREE.SphereGeometry(0.6, 12, 8);
    // Cone from the fixture (tip at the origin) along +y.
    const g = new THREE.CylinderGeometry(spec.radius, kind === 'laser' ? 0.02 : 0.15, spec.length, 24, 1, true);
    g.translate(0, spec.length / 2, 0);
    // uv.y: 0 at the fixture, 1 at the far end.
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setY(i, pos.getY(i) / spec.length);
    return g;
  }, [kind, spec.radius, spec.length]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  const material = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: beamVertex, fragmentShader: beamFragment,
    uniforms: { uColor: { value: color }, uIntensity: { value: 0 }, uHardness: { value: spec.hardness } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  }), [color, spec.hardness]);
  useEffect(() => () => material.dispose(), [material]);

  const fade = Math.min(1, elapsed / 0.3, Math.max(0, (duration - elapsed) / 0.4));
  const strobeOn = kind !== 'strobe' || Math.floor(elapsed * 12) % 2 === 0;

  useFrame(() => {
    material.uniforms.uIntensity.value = spec.intensity * brightness * fade * (strobeOn ? 1 : 0);
  });

  const beams: Beam[] = useMemo(() => {
    const h = (heading * Math.PI) / 180;
    const rot = new THREE.Matrix4().makeRotationY(-h);
    if (kind === 'laser') return laserBeams(effect.laserPattern ?? 'fan', count, elapsed).map(d => ({ dir: d.applyMatrix4(rot) }));
    if (kind === 'strobe') return [{ dir: new THREE.Vector3(0, 1, 0) }];
    const pan = Math.sin(elapsed * 0.6) * (kind === 'search' ? 0.45 : 0.3);
    const tilt = kind === 'search' ? 0.25 + Math.sin(elapsed * 0.35) * 0.15 : Math.cos(elapsed * 0.5) * 0.2;
    return [{ dir: new THREE.Vector3(Math.sin(pan), 1, Math.sin(tilt)).normalize().applyMatrix4(rot) }];
  }, [kind, effect.laserPattern, count, elapsed, heading]);

  const up = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  return (
    <group position={position}>
      {beams.map((b, i) => {
        const q = new THREE.Quaternion().setFromUnitVectors(up, b.dir);
        return <mesh key={i} geometry={geometry} material={material} quaternion={q} frustumCulled={false} renderOrder={104} />;
      })}
    </group>
  );
}
