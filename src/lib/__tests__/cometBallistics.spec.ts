import { describe, it, expect } from 'vitest';
import {
  canonicalElevationDeg, resolveLaunchAxis, cometStateAt, apexTime,
  perpendicularBasis, rearwardEjection, alignYToAxis, fanJetDir, type CometState,
} from '../cometBallistics';

const st = (): CometState => ({ px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0, speed: 0 });

describe('cometBallistics', () => {
  it('canoniza pitch das duas convencoes e nunca aponta pro chao', () => {
    expect(canonicalElevationDeg(90)).toBe(90);
    expect(canonicalElevationDeg(85)).toBe(85);
    expect(canonicalElevationDeg(10)).toBe(80);   // tilt-fora-da-vertical
    expect(canonicalElevationDeg(-85)).toBe(85);
    expect(canonicalElevationDeg(120)).toBe(60);
    expect(canonicalElevationDeg(35)).toBe(40);   // clamp minimo
  });

  it('eixo e unitario e sempre com componente vertical positiva', () => {
    for (const p of [-90, 0, 5, 45, 85, 90, 135, 200]) {
      for (const h of [0, 90, 180, 275]) {
        const a = resolveLaunchAxis(h, p, 25);
        expect(Math.hypot(a.x, a.y, a.z)).toBeCloseTo(1, 6);
        expect(a.y).toBeGreaterThan(0);
      }
    }
  });

  it('angleOffset inclina lateralmente sem derrubar o cometa', () => {
    const c = resolveLaunchAxis(0, 90, 0);
    const r = resolveLaunchAxis(0, 90, 30);
    expect(c.x).toBeCloseTo(0, 6);
    expect(Math.abs(r.x)).toBeGreaterThan(0.4);
    expect(r.y).toBeGreaterThan(0.8);
  });

  it('trajetoria: sobe, atinge apogeu e velocidade fica coerente com a posicao', () => {
    const axis = resolveLaunchAxis(0, 90, 0);
    const s = st();
    cometStateAt(0, 40, axis, s);
    expect(s.py).toBeCloseTo(0, 6);
    expect(s.vy).toBeCloseTo(40, 6);
    const ta = apexTime(40, axis);
    cometStateAt(ta, 40, axis, s);
    expect(Math.abs(s.vy)).toBeLessThan(6);   // proximo do apogeu
    const before = st(); cometStateAt(ta * 0.5, 40, axis, before);
    expect(s.py).toBeGreaterThan(before.py);
    cometStateAt(ta * 2.2, 40, axis, s);
    expect(s.vy).toBeLessThan(0);              // ja descendo
  });

  it('cometa inclinado avanca no sentido do eixo', () => {
    const axis = resolveLaunchAxis(0, 55, 0);
    const s = st();
    cometStateAt(0.8, 40, axis, s);
    expect(Math.sign(s.pz)).toBe(Math.sign(axis.z));
    expect(s.py).toBeGreaterThan(0);
  });

  it('base perpendicular e ortonormal', () => {
    const r = { x: 0, y: 0, z: 0 }, u = { x: 0, y: 0, z: 0 };
    for (const d of [{ x: 0, y: 1, z: 0 }, { x: 0.3, y: 0.9, z: -0.32 }, { x: 1, y: 0, z: 0 }]) {
      const l = Math.hypot(d.x, d.y, d.z);
      const n = { x: d.x / l, y: d.y / l, z: d.z / l };
      perpendicularBasis(n, r, u);
      expect(r.x * n.x + r.y * n.y + r.z * n.z).toBeCloseTo(0, 6);
      expect(u.x * n.x + u.y * n.y + u.z * n.z).toBeCloseTo(0, 6);
      expect(Math.hypot(r.x, r.y, r.z)).toBeCloseTo(1, 6);
    }
  });

  it('faisca sai atras do vetor velocidade', () => {
    const r = { x: 0, y: 0, z: 0 }, u = { x: 0, y: 0, z: 0 }, o = { x: 0, y: 0, z: 0 };
    const vel = { x: 2, y: 30, z: -5 };
    const s = Math.hypot(vel.x, vel.y, vel.z);
    for (const az of [0, 1.2, 3.0, 5.5]) {
      rearwardEjection(vel, az, 0.45, o, r, u);
      const dot = (o.x * vel.x + o.y * vel.y + o.z * vel.z) / s;
      expect(dot).toBeLessThan(0);           // componente contraria ao movimento
      expect(Math.hypot(o.x, o.y, o.z)).toBeCloseTo(1, 6);
    }
  });

  it('alignYToAxis leva +Y no eixo e preserva norma', () => {
    const axis = resolveLaunchAxis(35, 65, 10);
    const o = { x: 0, y: 0, z: 0 };
    alignYToAxis(0, 1, 0, axis, o);
    expect(o.x).toBeCloseTo(axis.x, 6);
    expect(o.y).toBeCloseTo(axis.y, 6);
    expect(o.z).toBeCloseTo(axis.z, 6);
    alignYToAxis(0.3, 0.9, -0.2, axis, o);
    expect(Math.hypot(o.x, o.y, o.z)).toBeCloseTo(Math.hypot(0.3, 0.9, -0.2), 6);
  });

  it('leque planar: jatos ficam num plano e simetricos', () => {
    const a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 };
    fanJetDir(-45, 0, a);
    fanJetDir(45, 0, b);
    expect(a.z).toBeCloseTo(0, 6);
    expect(b.z).toBeCloseTo(0, 6);
    expect(a.x).toBeCloseTo(-b.x, 6);
    expect(a.y).toBeCloseTo(b.y, 6);
    expect(Math.hypot(a.x, a.y, a.z)).toBeCloseTo(1, 6);
  });
});
