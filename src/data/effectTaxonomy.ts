/**
 * effectTaxonomy — one way to organise every effect, whatever library it came
 * from.
 *
 * The libraries were merged over time (curated catalog, FWsim built-ins, FWE
 * mines, Finale Standard Effects, Showven/Lidu/Magic/Winda/Amazon parts,
 * fountains), each with its own `category` vocabulary: flames and CO2 sat
 * together under "sfx", shells were split between "morteiros" and "peonias",
 * and the 15 Finale presets lived in a category the library never showed.
 *
 * The family is derived from what the device *is* (its part type) plus a few
 * name hints for special effects, so the same effect always lands in the same
 * drawer.
 */
import type { Effect } from '@/data/effectLibrary';

export type EffectFamily =
  | 'bombas' | 'foguetes' | 'minas' | 'cometas' | 'velas' | 'baterias' | 'leques'
  | 'cascatas' | 'vulcoes' | 'girandolas' | 'chamas' | 'co2' | 'faiscas_frias'
  | 'confete' | 'atmosfera' | 'fontes' | 'laser' | 'luz' | 'drones' | 'outros';

export interface EffectFamilyInfo {
  key: EffectFamily;
  label: string;
  /** Short badge for list rows. */
  short: string;
  accent: string;
  /** Group the drawer belongs to in the library. */
  group: 'Aéreos' | 'Solo' | 'Efeitos especiais' | 'Água, luz e drones';
}

/** Display order of the library drawers. */
export const EFFECT_FAMILIES: readonly EffectFamilyInfo[] = [
  { key: 'bombas', label: 'Bombas (morteiros)', short: 'BOMBA', accent: 'hsl(15, 95%, 55%)', group: 'Aéreos' },
  { key: 'baterias', label: 'Baterias (cakes)', short: 'CAKE', accent: 'hsl(280, 70%, 55%)', group: 'Aéreos' },
  { key: 'minas', label: 'Minas', short: 'MINA', accent: 'hsl(0, 80%, 50%)', group: 'Aéreos' },
  { key: 'cometas', label: 'Cometas', short: 'COMETA', accent: 'hsl(35, 90%, 55%)', group: 'Aéreos' },
  { key: 'velas', label: 'Velas romanas', short: 'VELA', accent: 'hsl(30, 85%, 55%)', group: 'Aéreos' },
  { key: 'foguetes', label: 'Foguetes', short: 'FOGUETE', accent: 'hsl(5, 85%, 60%)', group: 'Aéreos' },
  { key: 'leques', label: 'Leques', short: 'LEQUE', accent: 'hsl(45, 90%, 55%)', group: 'Solo' },
  { key: 'cascatas', label: 'Cascatas', short: 'CASCATA', accent: 'hsl(195, 90%, 55%)', group: 'Solo' },
  { key: 'vulcoes', label: 'Vulcões, gerbs e solo', short: 'GERB', accent: 'hsl(40, 95%, 60%)', group: 'Solo' },
  { key: 'girandolas', label: 'Girândolas e painéis', short: 'GIR', accent: 'hsl(35, 85%, 55%)', group: 'Solo' },
  { key: 'chamas', label: 'Chamas', short: 'CHAMA', accent: 'hsl(18, 100%, 55%)', group: 'Efeitos especiais' },
  { key: 'co2', label: 'CO2 e criogenia', short: 'CO2', accent: 'hsl(200, 30%, 85%)', group: 'Efeitos especiais' },
  { key: 'faiscas_frias', label: 'Faíscas frias', short: 'SPARK', accent: 'hsl(48, 100%, 65%)', group: 'Efeitos especiais' },
  { key: 'confete', label: 'Confete e serpentina', short: 'CONF', accent: 'hsl(330, 85%, 65%)', group: 'Efeitos especiais' },
  { key: 'atmosfera', label: 'Fumaça, neve e bolhas', short: 'ATM', accent: 'hsl(220, 10%, 65%)', group: 'Efeitos especiais' },
  { key: 'fontes', label: 'Fontes (água)', short: 'ÁGUA', accent: 'hsl(200, 90%, 58%)', group: 'Água, luz e drones' },
  { key: 'laser', label: 'Laser', short: 'LASER', accent: 'hsl(120, 80%, 50%)', group: 'Água, luz e drones' },
  { key: 'luz', label: 'Iluminação', short: 'LUZ', accent: 'hsl(50, 95%, 55%)', group: 'Água, luz e drones' },
  { key: 'drones', label: 'Drones e formações', short: 'DRONE', accent: 'hsl(200, 80%, 55%)', group: 'Água, luz e drones' },
  { key: 'outros', label: 'Outros', short: 'FX', accent: 'hsl(0, 0%, 60%)', group: 'Efeitos especiais' },
];

const FAMILY_BY_KEY = new Map(EFFECT_FAMILIES.map(f => [f.key, f]));

export function familyInfo(key: EffectFamily): EffectFamilyInfo {
  return FAMILY_BY_KEY.get(key) ?? FAMILY_BY_KEY.get('outros')!;
}

const BY_PART_TYPE: Record<string, EffectFamily> = {
  shell: 'bombas', single_shot: 'bombas', rocket: 'foguetes', mine: 'minas', comet: 'cometas',
  candle: 'velas', cake: 'baterias', fan: 'leques', waterfall: 'cascatas', gerb: 'vulcoes',
  ground: 'vulcoes', girandola: 'girandolas', set_piece: 'girandolas', flame: 'chamas',
  water_jet: 'fontes', laser: 'laser', light: 'luz', strobe: 'luz', drone: 'drones', formation: 'drones',
};

/** Name hints for special effects whose part type is just "sfx" (or is wrong). */
const SFX_HINTS: [RegExp, EffectFamily][] = [
  // Showven device codes: SV…FLM flame units, SV…SPK spark machines, SBOOM fog jets.
  [/\bSV\w*FLM/, 'chamas'],
  [/\bSV\w*SPK/, 'faiscas_frias'],
  [/\bSBOOM/, 'atmosfera'],
  [/\bco2\b|cryo|criog|jato frio/i, 'co2'],
  [/cold spark|sparkular|faísca fria|faisca fria|\bspk/i, 'faiscas_frias'],
  [/confet|streamer|serpentin/i, 'confete'],
  [/\bfog\b|haze|smoke|fumaça|fumaca|neblina|snow|neve|bubble|bolha/i, 'atmosfera'],
  [/flame|chama|fire ?ball/i, 'chamas'],
];

/** The drawer an effect belongs in. */
export function effectFamily(effect: Pick<Effect, 'type' | 'partType' | 'name'>): EffectFamily {
  const pt = effect.partType ?? '';
  if (effect.type === 'sfx' || pt === 'sfx' || pt === 'gerb' || pt === 'ground') {
    for (const [re, fam] of SFX_HINTS) if (re.test(effect.name)) return fam;
    // A plain "spark" SFX is a cold-spark machine; a spark gerb is pyro.
    if (pt === 'sfx' && /spark/i.test(effect.name)) return 'faiscas_frias';
  }
  const byPt = BY_PART_TYPE[pt];
  if (byPt) return byPt;
  switch (effect.type) {
    case 'water': return 'fontes';
    case 'laser': return 'laser';
    case 'light': return 'luz';
    case 'drone': return 'drones';
    case 'sfx': return 'outros';
    default: return 'bombas';
  }
}

/** Where an effect comes from, for the source badge and the source filter. */
export type EffectSource = 'FXKontrol' | 'FWsim' | 'Finale' | 'Showven' | 'Lidu' | 'Magic' | 'Winda' | 'Amazon' | 'Importado';

export function effectSource(effect: Pick<Effect, 'id'>): EffectSource {
  const id = effect.id;
  if (id.startsWith('fl-showven-')) return 'Showven';
  if (id.startsWith('fl-lidu-')) return 'Lidu';
  if (id.startsWith('fl-magic-')) return 'Magic';
  if (id.startsWith('fl-winda-')) return 'Winda';
  if (id.startsWith('fl-amazon-')) return 'Amazon';
  if (id.startsWith('se-') || id.startsWith('finale-shell-')) return 'Finale';
  if (id.startsWith('fin-') || id.startsWith('fwe-') || id.startsWith('fwsim-')) return 'FWsim';
  if (id.startsWith('import-') || id.startsWith('user-') || id.startsWith('vdl-')) return 'Importado';
  return 'FXKontrol';
}

/**
 * Key that identifies the same product listed twice (the same part imported
 * from two libraries, or a re-import): normalised name + part type + caliber +
 * colour. Different products never share it, unlike the coarse physics
 * fingerprint used for analytics.
 */
export function effectDedupeKey(e: Pick<Effect, 'name' | 'partType' | 'caliber' | 'color' | 'type'>): string {
  const name = e.name
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/^\d+\s*[-–—.]?\s*/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return `${e.type}|${e.partType ?? ''}|${e.caliber ?? 0}|${(e.color ?? '').toLowerCase()}|${name}`;
}

/**
 * Library order inside a drawer: smaller calibers first, then by name, so
 * 3" shells are not interleaved with 8" ones.
 */
export function compareEffectsForLibrary(a: Effect, b: Effect): number {
  const ca = a.caliber ?? 0;
  const cb = b.caliber ?? 0;
  if (ca !== cb) return ca - cb;
  return a.name.localeCompare(b.name, 'pt-BR', { numeric: true });
}
