import { WORLD_SHOW_PRESETS } from '@/data/worldShowPresets';
for (const p of WORLD_SHOW_PRESETS) {
  const r = p.generate();
  console.log(p.id, r.positions.length, r.timelineItems.length);
}
