/**
 * pyroLook — what a library effect looks like in the sky.
 *
 * The catalogues describe the same thing in many ways: a `pattern` field, a
 * Finale shell preset, VDL fields (trail, pistil, colour change), FWE colour
 * phases, and — for most imported products — only the product name
 * ("Cake_ Peony Gold Shimmer (Z-Shape, 16 Shots)", "Mine — Red to Green",
 * "Monotiro 2\" - Fumaça Rosa"). This module folds all of that into one
 * small description the particle builder understands. It never changes the
 * effect, its id or its timing: only how it is drawn.
 */
import type { Effect } from '@/data/effectLibrary';
import { effectFamily } from '@/data/effectTaxonomy';
import { FINALE_SHELL_PRESETS, resolveShellPresetId, type ShellGeometry } from '@/data/finalePresets';

/** The device as it behaves in the air. */
export type PyroKind =
  | 'shell'      // mortar shell / single shot: lift, then a burst
  | 'rocket'     // motor-driven climb, burst at apogee
  | 'mine'       // stars thrown straight from the tube
  | 'comet'      // one big star with a long tail
  | 'candle'     // roman candle: stars ejected one after another
  | 'cake'       // battery of tubes fired in sequence
  | 'gerb'       // fountain / volcano / jet of sparks
  | 'coldspark'  // cold-spark machine (sparkular): short silver jets
  | 'waterfall'  // curtain of falling sparks
  | 'fan'        // comets fanned out in a plane
  | 'girandola'  // spinning wheel rising with sparks
  | 'setpiece'   // lancework / bengal flares on the ground
  | 'flare'      // bengal light, strobe pot: one bright burning point
  | 'flash'      // photo flash, ground salute, fire ball
  | 'confetti'
  | 'fog' | 'haze' | 'snow' | 'bubbles'
  | 'drone';

export type BurstShape =
  | 'peony' | 'chrysanthemum' | 'dahlia' | 'willow' | 'kamuro' | 'palm' | 'ring'
  | 'saturn' | 'heart' | 'smiley' | 'crossette' | 'spider' | 'horsetail'
  | 'falling_leaves' | 'strobe' | 'glitter' | 'salute' | 'comet' | 'smoke'
  | 'half' | 'bowtie' | 'jellyfish' | 'butterfly';

/** What a star leaves behind. */
export type TailKind = 'none' | 'comet' | 'charcoal' | 'brocade' | 'willow' | 'glitter' | 'silver';

/** How the star itself burns. */
export type StarModifier = 'none' | 'strobe' | 'crackle' | 'glitter';

export type FiringPattern = 'straight' | 'fan' | 'zigzag' | 'v' | 'random';

export interface PyroLook {
  kind: PyroKind;
  shape: BurstShape;
  /** Star colour (hex). */
  color: string;
  /** Colour the stars change to half-way (hex). */
  changeTo?: string;
  /** Several colours, one per star (multicolour, colour-star mines). */
  palette?: string[];
  /** Inner core of a different colour. */
  pistil?: string;
  tail: TailKind;
  mod: StarModifier;
  /** Number of breaks for multi-break shells. */
  breaks: number;
  /** Shots of a cake / candle. */
  shots: number;
  firing: FiringPattern;
  /** What each cake or candle shot is. */
  shot: 'shell' | 'comet' | 'mine';
  /** Shell geometry from a Finale preset, when the effect is one. */
  geometry?: ShellGeometry;
  /** Lift tail visible on the way up (palms, "w/ tail" shells, rising comets). */
  risingTail: boolean;
  /** Device variant read from the name. */
  variant?: 'fireball' | 'falling' | 'wide';
}

// ── Colours ───────────────────────────────────────────────────────────

const COLOR_WORDS: [RegExp, string][] = [
  [/\b(red|vermelh\w*|rojo|rot)\b/i, '#FF2418'],
  [/\b(green|verde|gr[uü]n)\b/i, '#22F060'],
  [/\b(blue|azul|blau)\b/i, '#2A62FF'],
  [/\b(purple|violet\w*|roxo|lil[aá]s|viol\w*|lila)\b/i, '#A43CFF'],
  [/\b(pink|rosa|ros[ée])\b/i, '#FF5FB8'],
  [/\b(magenta)\b/i, '#FF22D4'],
  [/\b(orange|laranja|naranja)\b/i, '#FF7A18'],
  [/\b(yellow|amarel\w*|lemon|lim[aã]o)\b/i, '#FFE030'],
  [/\b(gold\w*|dourad\w*|ouro|golden|coal|charcoal|brocade)\b/i, '#FFB848'],
  [/\b(silver|prata|prate\w*|titanium|tit[aâ]nio)\b/i, '#E8EEFF'],
  [/\b(white|branc\w*|wei[sß])\b/i, '#FFFFFF'],
  [/\b(aqua|cyan|turquoise|turquesa|celeste|teal)\b/i, '#22E2F0'],
  [/\b(mint)\b/i, '#7CFFC4'],
];

const CONFETTI_PALETTE = ['#FF2E63', '#FFD23F', '#3BCEAC', '#4D8BFF', '#FF8C42', '#B967FF', '#FFFFFF'];
const MULTI_PALETTE = ['#FF2418', '#22F060', '#2A62FF', '#FFE030', '#A43CFF', '#FF7A18', '#22E2F0'];

function colorWord(word: string): string | undefined {
  for (const [re, hex] of COLOR_WORDS) if (re.test(word)) return hex;
  return undefined;
}

/** Hue, saturation, lightness, and chroma (max − min: how vivid it really is). */
function hsl(hex: string): { h: number; s: number; l: number; c: number } | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l, c: 0 };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return { h, s, l, c: d };
}

/** True for a colour that reads as a star colour (not a brown/charcoal ramp). */
function chromatic(hex: string): boolean {
  const c = hsl(hex);
  return !!c && c.s > 0.55 && c.l > 0.3 && c.l < 0.85;
}

function hueGap(a: string, b: string): number {
  const x = hsl(a);
  const y = hsl(b);
  if (!x || !y) return 0;
  const d = Math.abs(x.h - y.h);
  return Math.min(d, 360 - d);
}

/** Stars too dark to read in the night sky are lifted to a burning colour. */
function burnable(hex: string | undefined, fallback: string): string {
  if (!hex) return fallback;
  const c = hsl(hex);
  if (!c) return fallback;
  if (c.l < 0.25) return c.s > 0.3 && c.h > 15 && c.h < 55 ? '#FFB848' : fallback;
  return hex;
}

// ── Shapes ────────────────────────────────────────────────────────────

const PATTERN_SHAPE: Record<string, BurstShape> = {
  peony: 'peony', chrysanthemum: 'chrysanthemum', dahlia: 'dahlia', willow: 'willow',
  kamuro: 'kamuro', brocade: 'kamuro', brocade_crown: 'kamuro', crown: 'kamuro',
  palm: 'palm', coconut_tree: 'palm', ring: 'ring', saturn: 'saturn', heart: 'heart',
  crossette: 'crossette', spider_web: 'spider', horsetail: 'horsetail',
  falling_leaves: 'falling_leaves', time_rain: 'kamuro', strobe: 'strobe', glitter: 'glitter',
  salute: 'salute', comet: 'comet', dragon_egg: 'peony', farfalle: 'butterfly',
};

const GEOMETRY_SHAPE: Partial<Record<ShellGeometry, BurstShape>> = {
  ring: 'ring', heart: 'heart', 'custom-shape': 'smiley', 'palm-semi': 'palm',
  'crown-asym': 'kamuro', 'inverted-hemisphere': 'bowtie', hemisphere: 'half',
};

/** Name keywords, most specific first. */
const NAME_SHAPE: [RegExp, BurstShape][] = [
  [/fuma[çc]a|\bsmoke\b|\brauch\b/i, 'smoke'],
  [/falling ?leaves|folhas/i, 'falling_leaves'],
  [/horse ?tail|rabo de cavalo/i, 'horsetail'],
  [/willow|chor[aã]o|salgueiro/i, 'willow'],
  [/kamuro|crown|coroa|brocade|nishiki|time ?rain/i, 'kamuro'],
  [/coconut|\bpalm|palmeira|coqueiro/i, 'palm'],
  [/saturn/i, 'saturn'],
  [/\bring\b|\baro\b|anel|wave/i, 'ring'],
  [/heart|cora[çc][aã]o/i, 'heart'],
  [/smiley/i, 'smiley'],
  [/butterfl|farfalle|borboleta/i, 'butterfly'],
  [/crossette|cruzeta/i, 'crossette'],
  [/spider|aranha/i, 'spider'],
  [/chrysanth|cris[aâ]ntemo/i, 'chrysanthemum'],
  [/dahlia|d[aá]lia/i, 'dahlia'],
  [/\bstrobe|estrobo|piscante|flash ?star/i, 'strobe'],
  [/\bsalut|\bsalute|\breport\b|titanium shell|\bbomba\b|thunder|trov[aã]o/i, 'salute'],
  [/glitter|cintilante|shimmer/i, 'glitter'],
  [/peony|pe[ôo]nia/i, 'peony'],
];

/** Default trail and burn of each shape. */
const SHAPE_STYLE: Record<BurstShape, { tail: TailKind; mod: StarModifier }> = {
  peony: { tail: 'none', mod: 'none' },
  chrysanthemum: { tail: 'charcoal', mod: 'none' },
  dahlia: { tail: 'comet', mod: 'none' },
  willow: { tail: 'willow', mod: 'none' },
  kamuro: { tail: 'brocade', mod: 'none' },
  palm: { tail: 'charcoal', mod: 'none' },
  ring: { tail: 'none', mod: 'none' },
  saturn: { tail: 'glitter', mod: 'none' },
  heart: { tail: 'none', mod: 'none' },
  smiley: { tail: 'none', mod: 'none' },
  crossette: { tail: 'comet', mod: 'none' },
  spider: { tail: 'brocade', mod: 'none' },
  horsetail: { tail: 'willow', mod: 'none' },
  falling_leaves: { tail: 'none', mod: 'glitter' },
  strobe: { tail: 'none', mod: 'strobe' },
  glitter: { tail: 'glitter', mod: 'none' },
  salute: { tail: 'none', mod: 'none' },
  comet: { tail: 'comet', mod: 'none' },
  smoke: { tail: 'none', mod: 'none' },
  half: { tail: 'none', mod: 'none' },
  bowtie: { tail: 'glitter', mod: 'none' },
  jellyfish: { tail: 'glitter', mod: 'none' },
  butterfly: { tail: 'glitter', mod: 'none' },
};

function trailFromVdl(t: string | undefined): TailKind | undefined {
  switch ((t ?? '').toLowerCase()) {
    case 'comet': return 'comet';
    case 'brocade': return 'brocade';
    case 'glitter': return 'glitter';
    case 'charcoal': case 'coal': return 'charcoal';
    case 'willow': return 'willow';
    case 'silver': case 'titanium': return 'silver';
    default: return undefined;
  }
}

// ── Kind ──────────────────────────────────────────────────────────────

function kindOf(effect: Effect, name: string): PyroKind | null {
  const fam = effectFamily(effect);
  const pt = effect.partType ?? '';

  if (effect.type === 'drone') return 'drone';
  if (effect.type === 'light') {
    if (/bengal|bengala|flare|strobe ?pot|fogo de bengala/i.test(name)) return 'flare';
    return null; // stage lighting: drawn by the beam renderer
  }
  if (effect.type === 'water' || effect.type === 'laser') return null;

  switch (fam) {
    case 'confete': return 'confetti';
    case 'atmosfera':
      if (/snow|neve/i.test(name)) return 'snow';
      if (/bubble|bolha/i.test(name)) return 'bubbles';
      if (/haze|neblina/i.test(name)) return 'haze';
      return 'fog';
    case 'faiscas_frias': return 'coldspark';
    case 'chamas': case 'co2': case 'fontes': case 'laser': case 'luz': return null;
    default: break;
  }

  switch (pt) {
    case 'rocket': return 'rocket';
    case 'mine': return /fountain|vulc|gerb/i.test(name) ? 'gerb' : 'mine';
    case 'comet': return 'comet';
    case 'candle': return 'candle';
    case 'cake': return 'cake';
    case 'gerb': return 'gerb';
    case 'waterfall': return 'waterfall';
    case 'fan': return 'fan';
    case 'girandola': return 'girandola';
    case 'set_piece': return 'setpiece';
    case 'ground':
      if (/fire ?ball|bola de fogo|photo ?flash|\bflash\b|salut|cracker|report/i.test(name)) return 'flash';
      return 'gerb';
    case 'single_shot':
      if (/\bmine\b|\bmina\b|vaso/i.test(name)) return 'mine';
      if (/comet|tra[çc]ante|cometa/i.test(name) && !/burst|break|peony|crown/i.test(name)) return 'comet';
      return 'shell';
    case 'shell': return 'shell';
    case 'sfx': return 'gerb';
    default:
      return effect.type === 'firework' ? 'shell' : 'gerb';
  }
}

function firingOf(effect: Effect, name: string): FiringPattern {
  const fp = `${effect.firingPattern ?? ''} ${effect.pattern ?? ''} ${name}`.toLowerCase();
  if (/z[_ -]?v|\bv[_ -]?shape|\bv\b-?shape/.test(fp)) return 'v';
  if (/z[_ -]?shape|zig ?zag|\bz\b pattern/.test(fp)) return 'zigzag';
  if (/fan|leque|w[_ -]?shape/.test(fp)) return 'fan';
  if (/i[_ -]?shape|straight|vertical|\bi\b/.test(fp)) return 'straight';
  return 'straight';
}

function shotsOf(effect: Effect, name: string): number {
  const m = /(\d+)\s*(shots?|tiros?|disparos?|tubos?)/i.exec(name);
  const fromName = m ? parseInt(m[1], 10) : 0;
  const n = fromName || effect.shotCount || 0;
  return Math.max(1, Math.min(300, n));
}

// ── Public ────────────────────────────────────────────────────────────

const lookCache = new Map<string, PyroLook | null>();

/** How an effect is drawn, or null when another renderer owns it (water, flames, lasers, stage lights). */
export function pyroLookOf(effect: Effect): PyroLook | null {
  const key = `${effect.id}|${effect.color}|${effect.pattern}|${effect.partType}|${effect.trailType}|${effect.colorTransition}|${effect.secondaryColor}|${effect.hasPistil}|${effect.shotCount}|${effect.firingPattern}`;
  const hit = lookCache.get(key);
  if (hit !== undefined) return hit;
  const look = computeLook(effect);
  if (lookCache.size > 4000) lookCache.clear();
  lookCache.set(key, look);
  return look;
}

function computeLook(effect: Effect): PyroLook | null {
  const name = effect.name ?? '';
  const kind = kindOf(effect, name);
  if (!kind) return null;

  // Shape: Finale preset geometry > declared pattern > name keywords.
  // A name match only brings a preset's distinctive geometry (ring, heart,
  // smiley…): "Crown Brocade Gold" must not turn into the chrysanthemum preset.
  const fromId = effect.id.startsWith('finale-shell-');
  const presetId = fromId ? effect.id.slice('finale-shell-'.length) : resolveShellPresetId(name);
  const candidate = presetId ? FINALE_SHELL_PRESETS[presetId] : undefined;
  const preset = candidate && (fromId || candidate.geometry !== 'sphere') ? candidate : undefined;
  const pattern = (effect.pattern ?? '').toLowerCase();
  let shape: BurstShape = PATTERN_SHAPE[pattern] ?? 'peony';
  const namedShape = NAME_SHAPE.find(([re]) => re.test(name))?.[1];
  if (namedShape && (shape === 'peony' || !PATTERN_SHAPE[pattern])) shape = namedShape;
  if (preset) shape = GEOMETRY_SHAPE[preset.geometry] ?? (PATTERN_SHAPE[preset.pattern] ?? shape);
  if (presetId === 'saturn-ring') shape = 'saturn';
  if (presetId === 'jellyfish') shape = 'jellyfish';
  if (kind === 'comet' && shape === 'peony') shape = 'comet';

  const style = SHAPE_STYLE[shape];
  let tail = style.tail;
  let mod = style.mod;

  // Name modifiers beat the shape default.
  if (/strobe|estrobo|piscante|blink/i.test(name)) mod = 'strobe';
  else if (/crackl|cracker|dragon ?egg|stutata|crepit|estal/i.test(name)) mod = 'crackle';
  else if (/glitter|shimmer|cintil|twinkl|flitter/i.test(name)) mod = 'glitter';
  if (pattern === 'dragon_egg' || pattern === 'time_rain') mod = 'crackle';
  if (pattern === 'strobe') mod = 'strobe';

  const tailWord = /(gold|golden|silver|coal|charcoal|brocade|red|green|blue|white|purple|color|colou?r)\s*(comet\s*)?tail/i.exec(name)?.[1]?.toLowerCase();
  if (tailWord) {
    tail = tailWord === 'silver' || tailWord === 'white' ? 'silver'
      : /gold|coal|charcoal/.test(tailWord) ? 'charcoal'
      : tailWord === 'brocade' ? 'brocade' : 'comet';
  } else if (/\btail\b|cauda|rabo|tra[çc]ante/i.test(name) && tail === 'none') {
    tail = 'comet';
  }
  const vdlTrail = trailFromVdl(effect.trailType);
  if (vdlTrail) tail = vdlTrail;
  if (effect.noTrail) tail = 'none';
  if (preset?.tails?.length && tail === 'none') tail = 'glitter';

  // Colours.
  let color = burnable(effect.color, '#FFB848');
  let changeTo: string | undefined;
  const to = /\b([a-zà-ú]+)\s+(?:to|para|→|->)\s+([a-zà-ú]+)\b/i.exec(name);
  if (to) {
    const a = colorWord(to[1]);
    const b = colorWord(to[2]);
    if (a && b && a !== b) { color = a; changeTo = b; }
  }
  if (!changeTo && effect.colorTransition?.includes('→')) {
    const [a, b] = effect.colorTransition.split('→').map(s => s.trim());
    if (a && b && chromatic(a) && chromatic(b) && hueGap(a, b) > 40) { color = a; changeTo = b; }
  }
  if (!changeTo && effect.colorTransition === 'shift' && effect.secondaryColor) changeTo = effect.secondaryColor;
  if (!changeTo && effect.colorPhases && effect.colorPhases.length > 1) {
    const last = effect.colorPhases[effect.colorPhases.length - 1];
    if (last.hex && last.hex.toLowerCase() !== effect.colorPhases[0].hex.toLowerCase()) {
      color = burnable(effect.colorPhases[0].hex, color);
      changeTo = last.hex;
    }
    if (last.modifier === 'strobe') mod = 'strobe';
    else if (last.modifier === 'crackle') mod = 'crackle';
    else if (last.modifier === 'glitter') mod = 'glitter';
  }
  if (changeTo) changeTo = burnable(changeTo, '#FFFFFF');
  // A shell named for a colour burns that colour even if the catalogue swatch is generic.
  if (!to) {
    const named = colorWord(name.replace(/\b(tail|cauda)\b.*$/i, ''));
    const swatch = hsl(color);
    // Chroma, not HSL saturation: a near-white cream (#FFF2C4) has s = 1 but reads as white.
    if (named && (!swatch || swatch.c < 0.35 || effect.color === '#FFD700')) color = named;
  }

  let palette: string[] | undefined;
  if (/multi ?colou?r|multicor|rainbow|arco[- ]?[ií]ris|color ?star|mix|sortid/i.test(name)) palette = MULTI_PALETTE;

  let pistil: string | undefined;
  if (effect.hasPistil || /pistil|pist[ií]lo|w\/?\s*core|center/i.test(name) || preset?.pistil) {
    pistil = burnable(effect.pistilColor ?? preset?.pistil?.colorHex ?? effect.secondaryColor, '#FFFFFF');
  }
  if (effect.colorTransition === 'half_half' && effect.secondaryColor) {
    shape = 'half';
    changeTo = undefined;
    palette = [color, burnable(effect.secondaryColor, '#FFFFFF')];
  }
  if (presetId === 'half-half' && preset?.secondaryColorHex) {
    palette = [color, preset.secondaryColorHex];
  }

  const multi = /multi ?-?break|multibreak|triple|penta|double ?break/i.test(name) || pattern === 'multi_break'
    || effect.id.startsWith('mburst-');
  const breaks = !multi ? 1
    : /penta|5 ?break/i.test(name) || effect.id === 'mburst-02' ? 5
    : /double|2 ?break/i.test(name) ? 2 : 3;

  const isCometShot = /comet|cometa|tra[çc]ante/i.test(name);
  const isMineShot = /\bmine\b|\bmina\b/i.test(name);
  const shot: PyroLook['shot'] = kind === 'candle'
    ? (isMineShot ? 'mine' : 'comet')
    : isCometShot ? 'comet' : isMineShot ? 'mine' : 'shell';

  if (kind === 'confetti' && !colorWord(name)) palette = CONFETTI_PALETTE;
  const variant: PyroLook['variant'] = /fire ?ball|bola de fogo/i.test(name) ? 'fireball'
    : /falling|descend|cadente|down\b/i.test(name) || effect.id === 'comet-02' ? 'falling'
    : /180|wide|largo|amplo/i.test(name) ? 'wide' : undefined;

  const risingTail = shape === 'palm' || /rising|ascendente|w\/?\s*tail|with tail|tail to|\btail\b/i.test(name)
    || !!effect.impliesTrail || !!preset?.ascent;

  return {
    kind,
    shape,
    color,
    changeTo,
    palette,
    pistil,
    tail,
    mod,
    breaks,
    shots: kind === 'cake' || kind === 'candle' ? shotsOf(effect, name) : 1,
    firing: firingOf(effect, name),
    shot,
    geometry: preset?.geometry,
    risingTail,
    variant,
  };
}
