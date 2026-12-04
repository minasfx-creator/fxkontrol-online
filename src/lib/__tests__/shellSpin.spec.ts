import { describe, it, expect } from 'vitest';
import { randomShellSpin, spinTangentialVelocity, asymmetryGain } from '../starBallistics';
import { createShellBurst } from '../pyroPhysics';

describe('shell spin v1', () => {
  it('eixo de giro e unitario e omega em faixa de campo', () => {
    for (let i = 0; i < 50; i++) {
      const s = randomShellSpin();
      expect(Math.hypot(s.ax, s.ay, s.az)).toBeCloseTo(1, 6);
      expect(Math.abs(s.omega)).toBeGreaterThanOrEqual(3);
      expect(Math.abs(s.omega)).toBeLessThanOrEqual(12);
    }
  });

  it('tangencial e perpendicular ao eixo e ao raio', () => {
    const s = randomShellSpin();
    const out: [number, number, number] = [0, 0, 0];
    spinTangentialVelocity(s, 1, 0, 0, 0.07, out);
    expect(out[0] * s.ax + out[1] * s.ay + out[2] * s.az).toBeCloseTo(0, 6);
    expect(out[0]).toBeCloseTo(0, 6);
  });

  it('assimetria favorece um lado do eixo', () => {
    const s = { ax: 0, ay: 1, az: 0, omega: 5, yaw: 0, pitch: 0, roll: 0, asymmetry: 0.1 };
    expect(asymmetryGain(s, 0, 1, 0)).toBeCloseTo(1.1, 6);
    expect(asymmetryGain(s, 0, -1, 0)).toBeCloseTo(0.9, 6);
  });

  it('dois bursts iguais nao saem alinhados', () => {
    const a = createShellBurst(64, 30, 'peony', 2);
    const b = createShellBurst(64, 30, 'peony', 2);
    const diff = a.reduce((acc, p, i) => acc + Math.abs(p.vx - b[i].vx) + Math.abs(p.vz - b[i].vz), 0);
    expect(diff).toBeGreaterThan(1);
  });

  it('willow mantem leitura de gravidade (topo ainda pra cima)', () => {
    const p = createShellBurst(200, 30, 'willow', 2);
    const up = p.filter(s => s.vy > 0).length;
    expect(up).toBeGreaterThan(40);
  });
});
