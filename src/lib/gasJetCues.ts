/**
 * Which effects the GPU gas-jet engine draws: every flame projector, and the
 * CO2 / cryo jets (whatever library they came from).
 */
import type { Effect } from '@/data/effectLibrary';
import { effectFamily } from '@/data/effectTaxonomy';
import type { GasJetKind } from '@/components/editor/effects/GasJetEffect';

export function gasJetKindOf(effect: Pick<Effect, 'type' | 'partType' | 'name'>): GasJetKind | null {
  const fam = effectFamily(effect);
  if (effect.partType === 'flame' || (fam === 'chamas' && effect.type === 'sfx')) return 'flame';
  if (fam === 'co2') return 'co2';
  return null;
}
