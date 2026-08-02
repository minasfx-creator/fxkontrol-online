import { it } from 'vitest';
import { WORLD_SHOW_PRESETS } from '@/data/worldShowPresets';
it('extents', () => {
  for (const p of WORLD_SHOW_PRESETS) {
    const { positions } = p.generate();
    const xs = positions.map(q => q.x), zs = positions.map(q => q.z), ys = positions.map(q => q.y);
    const f = (a: number[]) => `${Math.round(Math.min(...a))}..${Math.round(Math.max(...a))}`;
    console.log(`${p.id}\twater=${!!p.sceneOverrides?.waterEnabled}\thdg=${p.gps.heading}\tanchor=${p.gps.lat},${p.gps.lng}\tn=${positions.length}\tx=${f(xs)}\ty=${f(ys)}\tz=${f(zs)}`);
  }
});
