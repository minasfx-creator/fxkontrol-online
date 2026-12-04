/**
 * Water-fountain effects (choreographed fountains with underwater LEDs).
 *
 * Nozzle kinds follow the Geiser rig simulated for Réveillon Pampulha:
 *  - V: fixed vertical nozzle (line units, up to 12 m)
 *  - X: tilting nozzle on a servo (pairs that cross or open in arcs)
 *  - central: single tall vertical jet (25 m)
 *  - fan: 5 jets from one point (the "leque" seen in the footage)
 *  - curtain: row of thin parallel jets ("cortina")
 * The palette is the one used in the Pampulha cue sheet; white assumes RGBW LEDs.
 */
import type { Effect } from './effectLibrary';

export type FountainKind = 'v' | 'x' | 'central' | 'fan' | 'curtain';

export const FOUNTAIN_COLORS = [
  { key: 'azul', label: 'Azul', hex: '#1F5BFF' },
  { key: 'celeste', label: 'Azul-celeste', hex: '#4FC3F7' },
  { key: 'branco', label: 'Branco', hex: '#F2F6FF' },
  { key: 'vermelho', label: 'Vermelho', hex: '#FF2A2A' },
  { key: 'dourado', label: 'Dourado', hex: '#FFB627' },
  { key: 'ambar', label: 'Âmbar', hex: '#FF8A1F' },
  { key: 'violeta', label: 'Violeta', hex: '#8B3DFF' },
  { key: 'magenta', label: 'Magenta', hex: '#FF2FB9' },
] as const;

export type FountainColorKey = (typeof FOUNTAIN_COLORS)[number]['key'];

const KINDS: { kind: FountainKind; label: string; height: number; duration: number; icon: string }[] = [
  { kind: 'v', label: 'Jato V', height: 12, duration: 6, icon: '⛲' },
  { kind: 'x', label: 'Jato X inclinado', height: 12, duration: 6, icon: '⛲' },
  { kind: 'central', label: 'Jato central', height: 25, duration: 6, icon: '⛲' },
  { kind: 'fan', label: 'Leque 5 jatos', height: 10, duration: 6, icon: '⛲' },
  { kind: 'curtain', label: 'Cortina', height: 8, duration: 6, icon: '⛲' },
];

export function fountainEffectId(kind: FountainKind, color: FountainColorKey): string {
  return `fonte-${kind}-${color}`;
}

export const FOUNTAIN_EFFECTS: Effect[] = KINDS.flatMap(k =>
  FOUNTAIN_COLORS.map(c => ({
    id: fountainEffectId(k.kind, c.key),
    name: `${k.label} ${k.height} m · ${c.label}`,
    category: 'fontes',
    type: 'water' as const,
    color: c.hex,
    duration: k.duration,
    cost: 0,
    icon: k.icon,
    partType: 'water_jet' as const,
    heightMeters: k.height,
    pattern: k.kind,
  })),
);

export function isFountainEffect(effect: Pick<Effect, 'type'> | undefined | null): boolean {
  return effect?.type === 'water';
}
