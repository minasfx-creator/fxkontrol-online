import { WORLD_SHOW_PRESETS } from '../src/data/worldShowPresets';
const out = WORLD_SHOW_PRESETS.map(p => ({
  id: p.id, gps: p.gps, water: !!p.sceneOverrides?.waterEnabled,
  positions: p.generate().positions.map(q => ({ x: q.x, y: q.y, z: q.z })),
}));
console.log(JSON.stringify(out));
