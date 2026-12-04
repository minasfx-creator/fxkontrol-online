import { describe, it, expect } from 'vitest';
import { samplePoissonFromMask } from '@/lib/formationSampler';

// Build a synthetic RGBA mask: filled circle of radius R centered in a WxH canvas.
function circleMask(w: number, h: number, r: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(w * h * 4);
  const cx = w / 2, cy = h / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const dx = x - cx, dy = y - cy;
      data[i + 3] = dx * dx + dy * dy <= r * r ? 255 : 0;
    }
  }
  return data;
}

function meanNeighborDistance(samples: { x: number; y: number }[]): number {
  // For each sample find its nearest neighbour; return mean of those distances.
  let total = 0;
  for (let i = 0; i < samples.length; i++) {
    let best = Infinity;
    for (let j = 0; j < samples.length; j++) {
      if (j === i) continue;
      const dx = samples[j].x - samples[i].x;
      const dy = samples[j].y - samples[i].y;
      const d2 = dx * dx + dy * dy;
      if (d2 < best) best = d2;
    }
    total += Math.sqrt(best);
  }
  return total / samples.length;
}

function nnVariance(samples: { x: number; y: number }[]): number {
  const mean = meanNeighborDistance(samples);
  let acc = 0;
  for (let i = 0; i < samples.length; i++) {
    let best = Infinity;
    for (let j = 0; j < samples.length; j++) {
      if (j === i) continue;
      const dx = samples[j].x - samples[i].x;
      const dy = samples[j].y - samples[i].y;
      const d2 = dx * dx + dy * dy;
      if (d2 < best) best = d2;
    }
    const d = Math.sqrt(best) - mean;
    acc += d * d;
  }
  return acc / samples.length;
}

describe('formationSampler — precision upgrades', () => {
  const data = circleMask(200, 200, 80);

  it('returns exactly the requested count', () => {
    const s = samplePoissonFromMask({ data, width: 200, height: 200, count: 120 });
    expect(s).toHaveLength(120);
  });

  it('all samples stay inside the mask after relaxation', () => {
    const s = samplePoissonFromMask({ data, width: 200, height: 200, count: 100, relaxationPasses: 3 });
    for (const p of s) {
      const dx = p.x - 100, dy = p.y - 100;
      expect(dx * dx + dy * dy).toBeLessThanOrEqual(82 * 82); // small snap-back tolerance
    }
  });

  it('Lloyd relaxation keeps spacing stable on convex masks (no blow-up)', () => {
    // On a filled circle the raw Poisson sampler is already near-uniform; the
    // relaxation pass must not *degrade* it more than ~30%.
    const raw = samplePoissonFromMask({ data, width: 200, height: 200, count: 100, relaxationPasses: 0 });
    const relaxed = samplePoissonFromMask({ data, width: 200, height: 200, count: 100, relaxationPasses: 3 });
    expect(relaxed).toHaveLength(raw.length);
    const vRaw = nnVariance(raw);
    const vRelaxed = nnVariance(relaxed);
    expect(vRelaxed).toBeLessThanOrEqual(vRaw * 1.3);
  });

  it('relaxationPasses=0 is a no-op fast path (still returns count points)', () => {
    const s = samplePoissonFromMask({ data, width: 200, height: 200, count: 64, relaxationPasses: 0 });
    expect(s).toHaveLength(64);
  });
});
