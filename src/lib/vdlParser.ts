/**
 * ═══════════════════════════════════════════════════════════════════════
 * Visual Descriptive Language (VDL) Parser — Full Finale 3D Spec
 * ═══════════════════════════════════════════════════════════════════════
 * 
 * Converts VDL text descriptions into structured rendering parameters.
 * Full compliance with Finale 3D VDL specification.
 * 
 * Features:
 *   - Finale-exact RGB color table with impliesTrail flag
 *   - Complete adjustment terms (Size, Brightness, Density, etc.)
 *   - Timing terms: PFT, LFT, DLY, DUR, CDS, FD (fuse delay)
 *   - Angle terms: R15-R180, L15-L180
 *   - Conjunctions: + (cake/chain shots), & (multi-color), w/ (combine)
 *   - "No Trail" modifier
 *   - Cake descriptions with firing patterns
 *   - Chain descriptions with CDS delays
 *   - Type-aware prefire/duration/height per Finale Manual Table 2
 */

import { parseCakeSegments } from './vdlCakeSegments';
import { parseWithModifiers, type WithModifier } from './vdlWithModifiers';
import {
  extractExactCakeBody,
  parseExactCakeBody,
  type ExactTube,
} from './vdlExactSimulationSyntax';
import {
  parseCakeDescription,
  type CakeDescription,
} from './vdlCakeDescriptions';
import {
  buildVdlRenderPlanFromParsed,
  type VdlRenderPlan,
} from '@/render/vdl/vdlRenderBridge';

/** Safe bridge call — never throws so parser callers stay resilient. */
function _buildRenderPlanSafe(v: VDLResult): VdlRenderPlan | undefined {
  try {
    return buildVdlRenderPlanFromParsed(v as unknown as Parameters<typeof buildVdlRenderPlanFromParsed>[0]);
  } catch {
    return undefined;
  }
}

export interface VDLResult {
  caliber: number;
  caliberMM: number;
  colors: string[];
  colorNames: string[];
  colorTransition: 'none' | 'to' | 'changing' | 'alternating';
  type: string;
  typeName: string;
  partType: string;
  modifiers: string[];
  adjustments: string[];
  height: number;
  spread: number;
  duration: number;
  prefire: number;
  starCount: number;
  breakSpeed: number;
  safetyDistance: number;
  cost: number;
  raw: string;
  valid: boolean;
  trailType: 'none' | 'comet' | 'glitter' | 'brocade' | 'charcoal' | 'smoke';
  hasReport: boolean;
  hasPistil: boolean;
  pistilColor: string;
  twinkle: boolean;
  fallingLeaves: boolean;
  splitStars: boolean;
  numSplits: number;
  // ── Finale Full Spec additions ──
  angleOffset: number;       // R45, L30 etc. in degrees (+ = right, - = left)
  liftTime: number;          // LFT override (-1 = not set)
  delayBefore: number;       // DLY
  durOverride: number;       // DUR for shots in cakes/chains (-1 = not set)
  noTrail: boolean;          // "No Trail" modifier
  isChain: boolean;          // Chain keyword detected
  chainCount: number;        // Chain Of N
  chainEffects: string[];    // individual VDL per shell (split by +)
  chainDelays: number[];     // CDS values per gap
  shotCount: number;         // N Shot (cakes)
  cakeDuration: number;      // total cake time (-1 = not set)
  cakeRows: number;          // N Rows
  firingPattern: string;     // Z-Shape, Fan, X-Shape, W-Shape, etc.
  isAerial: boolean;         // "Shell" or "Aerial" keyword
  multiColors: string[][];   // & separated multi-color groups
  impliesTrail: boolean;     // color implies trail of sparks
  fuseDelay: number;         // FD — visco fuse delay (distinct from prefire), -1 = not set
  // ── HTM / Degrees (cake header per-effect height + fan angle) ──
  htmOverride: number;       // HTM — per-effect height in meters override (top-level), -1 = not set
  fanAngleDeg: number;       // Cake-level "<N> Degrees" fan angle, -1 = not set
  cakeSegments: import('./vdlCakeSegments').CakeSegment[]; // per-ingredient {label, htm, dur, body}
  // ── `With` clauses: extra mine / petal / tail / mixed-stars per-effect ──
  withModifiers: WithModifier[];
  // ── Exact Simulation Syntax: per-tube angles/labels/delays ──
  exactTubes: ExactTube[]; // populated only when `Cake, 1 Row (…/CAK)` detected
  // ── Cake description structure (auxiliary/body/ingredients/rowSpecs) ──
  cakeDescription: CakeDescription | null;
  // ── SuperVDL: Niagara fusion ──
  niagaraPreset?: string;           // matched Niagara preset ID
  niagaraProfile?: {
    starCount: number;
    lifetime: number;
    velocity: number;
    drag: number;
    gravityScale: number;
    sparkleRate: number;
    glowIntensity: number;
    fadeProfile: 'linear' | 'exponential' | 'ember';
  };
}

// ═══════════════════════════════════════════════════════════════════════
// Finale-exact VDL Color Dictionary (Table 1 from spec)
// ═══════════════════════════════════════════════════════════════════════
interface VDLColorEntry {
  hex: string;
  r: number; g: number; b: number;
  impliesTrail: boolean;
  tipHex?: string; // for trail-implying colors, the non-trail variant
}

const VDL_COLORS_TABLE: Record<string, VDLColorEntry> = {
  aqua:          { hex: '#337fcc', r: 0.20, g: 0.50, b: 0.80, impliesTrail: false },
  blue:          { hex: '#4c66ff', r: 0.30, g: 0.40, b: 1.15, impliesTrail: false },
  charcoal:      { hex: '#5a280a', r: 0.90, g: 0.40, b: 0.10, impliesTrail: true, tipHex: '#5a280a' },
  'charcoal tip':{ hex: '#5a280a', r: 0.90, g: 0.40, b: 0.10, impliesTrail: false },
  cyan:          { hex: '#51a3cc', r: 0.32, g: 0.64, b: 0.80, impliesTrail: false },
  dark:          { hex: '#000000', r: 0.00, g: 0.00, b: 0.00, impliesTrail: false },
  'fresh yellow':{ hex: '#b29959', r: 0.70, g: 0.60, b: 0.35, impliesTrail: false },
  fuchsia:       { hex: '#d859e5', r: 0.85, g: 0.35, b: 0.90, impliesTrail: false },
  gamboge:       { hex: '#ff9959', r: 1.00, g: 0.35, b: 0.05, impliesTrail: true, tipHex: '#ff9959' },
  'gamboge tip': { hex: '#ff9959', r: 1.00, g: 0.35, b: 0.05, impliesTrail: false },
  gold:          { hex: '#504605', r: 0.80, g: 0.70, b: 0.05, impliesTrail: true, tipHex: '#504605' },
  'gold tip':    { hex: '#504605', r: 0.80, g: 0.70, b: 0.05, impliesTrail: false },
  'grass green': { hex: '#3fb20c', r: 0.25, g: 0.70, b: 0.05, impliesTrail: false },
  green:         { hex: '#26b21c', r: 0.15, g: 0.70, b: 0.11, impliesTrail: false },
  indigo:        { hex: '#7f3fff', r: 0.50, g: 0.25, b: 1.15, impliesTrail: false },
  lavender:      { hex: '#a03fff', r: 0.63, g: 0.25, b: 1.15, impliesTrail: false },
  lemon:         { hex: '#bf990c', r: 0.75, g: 0.60, b: 0.05, impliesTrail: false },
  lime:          { hex: '#59b21c', r: 0.35, g: 0.70, b: 0.11, impliesTrail: false },
  magenta:       { hex: '#cc19ff', r: 0.80, g: 0.10, b: 1.00, impliesTrail: false },
  orange:        { hex: '#e56619', r: 0.90, g: 0.40, b: 0.10, impliesTrail: false },
  peach:         { hex: '#cc7f19', r: 0.80, g: 0.50, b: 0.10, impliesTrail: false },
  pink:          { hex: '#d859bf', r: 0.85, g: 0.35, b: 0.75, impliesTrail: false },
  plum:          { hex: '#b2197f', r: 0.70, g: 0.10, b: 0.50, impliesTrail: false },
  purple:        { hex: '#bf3fff', r: 0.75, g: 0.25, b: 1.15, impliesTrail: false },
  red:           { hex: '#f21919', r: 0.95, g: 0.10, b: 0.10, impliesTrail: false },
  ruby:          { hex: '#f2194c', r: 0.95, g: 0.10, b: 0.30, impliesTrail: false },
  'sea blue':    { hex: '#3f7fff', r: 0.25, g: 0.50, b: 1.15, impliesTrail: false },
  silver:        { hex: '#4b4b55', r: 0.75, g: 0.75, b: 0.85, impliesTrail: true, tipHex: '#4b4b55' },
  'silver tip':  { hex: '#4b4b55', r: 0.75, g: 0.75, b: 0.85, impliesTrail: false },
  'sky blue':    { hex: '#337fcc', r: 0.20, g: 0.50, b: 0.80, impliesTrail: false },
  turquoise:     { hex: '#28a3cc', r: 0.16, g: 0.64, b: 0.80, impliesTrail: false },
  violet:        { hex: '#cc66ff', r: 0.80, g: 0.40, b: 1.00, impliesTrail: false },
  white:         { hex: '#bfbfd8', r: 0.75, g: 0.75, b: 0.85, impliesTrail: false },
  yellow:        { hex: '#ccb20c', r: 0.80, g: 0.70, b: 0.05, impliesTrail: false },
  // ── Extended (non-Finale-canonical but commonly used) ──
  titanium:      { hex: '#e8e8e8', r: 0.91, g: 0.91, b: 0.91, impliesTrail: true },
  copper:        { hex: '#b87333', r: 0.72, g: 0.45, b: 0.20, impliesTrail: false },
  bronze:        { hex: '#cd7f32', r: 0.80, g: 0.50, b: 0.20, impliesTrail: false },
  scarlet:       { hex: '#ff2400', r: 1.00, g: 0.14, b: 0.00, impliesTrail: false },
  crimson:       { hex: '#dc143c', r: 0.86, g: 0.08, b: 0.24, impliesTrail: false },
  emerald:       { hex: '#50c878', r: 0.31, g: 0.78, b: 0.47, impliesTrail: false },
  amber:         { hex: '#ffbf00', r: 1.00, g: 0.75, b: 0.00, impliesTrail: false },
  rose:          { hex: '#ff007f', r: 1.00, g: 0.00, b: 0.50, impliesTrail: false },
  teal:          { hex: '#008080', r: 0.00, g: 0.50, b: 0.50, impliesTrail: false },
  chartreuse:    { hex: '#7fff00', r: 0.50, g: 1.00, b: 0.00, impliesTrail: false },
  nishiki:       { hex: '#ffd700', r: 1.00, g: 0.84, b: 0.00, impliesTrail: true },
  brocade:       { hex: '#ffe4b5', r: 1.00, g: 0.89, b: 0.71, impliesTrail: true },
  crackling:     { hex: '#ffa500', r: 1.00, g: 0.65, b: 0.00, impliesTrail: false },
  strobe:        { hex: '#ffffff', r: 1.00, g: 1.00, b: 1.00, impliesTrail: false },
};

// Legacy flat map for backward compatibility
const VDL_COLORS: Record<string, string> = {};
for (const [name, entry] of Object.entries(VDL_COLORS_TABLE)) {
  VDL_COLORS[name] = entry.hex;
}

// ═══════════════════════════════════════════════════════════════════════
// VDL Effect Type Database
// ═══════════════════════════════════════════════════════════════════════
interface VDLTypeSpec {
  name: string;
  baseSpread: number;
  baseDuration: number;
  baseStars: number;
  baseBreakSpeed: number;
  trailDefault: VDLResult['trailType'];
  partType: string;
  forcesTrail?: boolean;
}

const VDL_TYPES: Record<string, VDLTypeSpec> = {
  peony:         { name: 'Peony', baseSpread: 45, baseDuration: 1.6, baseStars: 150, baseBreakSpeed: 28, trailDefault: 'none', partType: 'shell' },
  chrysanthemum: { name: 'Chrysanthemum', baseSpread: 52, baseDuration: 2.2, baseStars: 200, baseBreakSpeed: 30, trailDefault: 'comet', partType: 'shell', forcesTrail: true },
  dahlia:        { name: 'Dahlia', baseSpread: 38, baseDuration: 1.2, baseStars: 80,  baseBreakSpeed: 35, trailDefault: 'none', partType: 'shell' },
  willow:        { name: 'Willow', baseSpread: 55, baseDuration: 4.0, baseStars: 180, baseBreakSpeed: 20, trailDefault: 'charcoal', partType: 'shell', forcesTrail: true },
  palm:          { name: 'Palm', baseSpread: 60, baseDuration: 3.5, baseStars: 60,  baseBreakSpeed: 24, trailDefault: 'comet', partType: 'shell', forcesTrail: true },
  coconut:       { name: 'Coconut Palm', baseSpread: 65, baseDuration: 4.5, baseStars: 40,  baseBreakSpeed: 22, trailDefault: 'comet', partType: 'shell', forcesTrail: true },
  brocade:       { name: 'Brocade Crown', baseSpread: 50, baseDuration: 3.2, baseStars: 250, baseBreakSpeed: 25, trailDefault: 'brocade', partType: 'shell', forcesTrail: true },
  kamuro:        { name: 'Kamuro', baseSpread: 55, baseDuration: 5.0, baseStars: 300, baseBreakSpeed: 18, trailDefault: 'glitter', partType: 'shell', forcesTrail: true },
  horsetail:     { name: 'Horsetail', baseSpread: 30, baseDuration: 4.5, baseStars: 100, baseBreakSpeed: 18, trailDefault: 'charcoal', partType: 'shell', forcesTrail: true },
  crossette:     { name: 'Crossette', baseSpread: 35, baseDuration: 2.0, baseStars: 36,  baseBreakSpeed: 32, trailDefault: 'comet', partType: 'shell', forcesTrail: true },
  ring:          { name: 'Ring', baseSpread: 40, baseDuration: 1.8, baseStars: 80,  baseBreakSpeed: 28, trailDefault: 'none', partType: 'shell' },
  salute:        { name: 'Salute', baseSpread: 60, baseDuration: 0.3, baseStars: 0,   baseBreakSpeed: 40, trailDefault: 'none', partType: 'shell' },
  flare:         { name: 'Flare', baseSpread: 5,  baseDuration: 5.0, baseStars: 1,   baseBreakSpeed: 2,  trailDefault: 'smoke', partType: 'single_shot' },
  tourbillion:   { name: 'Tourbillion', baseSpread: 20, baseDuration: 3.5, baseStars: 18,  baseBreakSpeed: 14, trailDefault: 'comet', partType: 'shell' },
  spinner:       { name: 'Spinner', baseSpread: 360, baseDuration: 4.0, baseStars: 30,  baseBreakSpeed: 8,  trailDefault: 'comet', partType: 'ground' },
  mine:          { name: 'Mine', baseSpread: 70, baseDuration: 1.2, baseStars: 60,  baseBreakSpeed: 28, trailDefault: 'comet', partType: 'mine' },
  comet:         { name: 'Comet', baseSpread: 8,  baseDuration: 1.5, baseStars: 1,   baseBreakSpeed: 45, trailDefault: 'comet', partType: 'comet' },
  fountain:      { name: 'Fountain', baseSpread: 12, baseDuration: 8.0, baseStars: 350, baseBreakSpeed: 12, trailDefault: 'none', partType: 'gerb' },
  gerb:          { name: 'Gerb', baseSpread: 10, baseDuration: 5.0, baseStars: 250, baseBreakSpeed: 14, trailDefault: 'none', partType: 'gerb' },
  waterfall:     { name: 'Waterfall', baseSpread: 18, baseDuration: 15.0, baseStars: 500, baseBreakSpeed: 3,  trailDefault: 'charcoal', partType: 'waterfall' },
  cake:          { name: 'Cake', baseSpread: 30, baseDuration: 15.0, baseStars: 80,  baseBreakSpeed: 24, trailDefault: 'none', partType: 'cake' },
  roman:         { name: 'Roman Candle', baseSpread: 5,  baseDuration: 10.0, baseStars: 10,  baseBreakSpeed: 28, trailDefault: 'comet', partType: 'candle' },
  candle:        { name: 'Roman Candle', baseSpread: 5,  baseDuration: 10.0, baseStars: 10,  baseBreakSpeed: 28, trailDefault: 'comet', partType: 'candle' },
  fan:           { name: 'Fan', baseSpread: 90, baseDuration: 2.5, baseStars: 60,  baseBreakSpeed: 28, trailDefault: 'none', partType: 'fan' },
  flame:         { name: 'Flame', baseSpread: 15, baseDuration: 3.0, baseStars: 0,   baseBreakSpeed: 0,  trailDefault: 'none', partType: 'flame' },
  cryo:          { name: 'Cryo Jet', baseSpread: 20, baseDuration: 3.0, baseStars: 0,   baseBreakSpeed: 0,  trailDefault: 'none', partType: 'sfx' },
  confetti:      { name: 'Confetti', baseSpread: 60, baseDuration: 3.0, baseStars: 0,   baseBreakSpeed: 0,  trailDefault: 'none', partType: 'sfx' },
  streamer:      { name: 'Streamer', baseSpread: 45, baseDuration: 4.0, baseStars: 0,   baseBreakSpeed: 0,  trailDefault: 'none', partType: 'sfx' },
  shell:         { name: 'Shell', baseSpread: 45, baseDuration: 1.6, baseStars: 150, baseBreakSpeed: 28, trailDefault: 'none', partType: 'shell' },
  // ── Additional Finale types ──
  ghost:         { name: 'Ghost Shell', baseSpread: 50, baseDuration: 2.5, baseStars: 120, baseBreakSpeed: 26, trailDefault: 'smoke', partType: 'shell' },
  bombette:      { name: 'Bombette', baseSpread: 25, baseDuration: 1.4, baseStars: 40, baseBreakSpeed: 20, trailDefault: 'none', partType: 'shell' },
  // ── Missing Finale part types (Manual Table 2) ──
  rocket:        { name: 'Rocket', baseSpread: 40, baseDuration: 2.0, baseStars: 100, baseBreakSpeed: 30, trailDefault: 'comet', partType: 'rocket', forcesTrail: true },
  'single shot': { name: 'Single Shot', baseSpread: 35, baseDuration: 1.5, baseStars: 80, baseBreakSpeed: 26, trailDefault: 'none', partType: 'single_shot' },
  'single_shot': { name: 'Single Shot', baseSpread: 35, baseDuration: 1.5, baseStars: 80, baseBreakSpeed: 26, trailDefault: 'none', partType: 'single_shot' },
  light:         { name: 'Light', baseSpread: 0, baseDuration: 5.0, baseStars: 0, baseBreakSpeed: 0, trailDefault: 'none', partType: 'light' },
  ground:        { name: 'Ground Effect', baseSpread: 30, baseDuration: 4.0, baseStars: 80, baseBreakSpeed: 10, trailDefault: 'comet', partType: 'ground' },
  rack:          { name: 'Rack', baseSpread: 0, baseDuration: 0, baseStars: 0, baseBreakSpeed: 0, trailDefault: 'none', partType: 'rack' },
  not_an_effect: { name: 'Not An Effect', baseSpread: 0, baseDuration: 0, baseStars: 0, baseBreakSpeed: 0, trailDefault: 'none', partType: 'marker' },
};

// ═══════════════════════════════════════════════════════════════════════
// VDL Modifiers
// ═══════════════════════════════════════════════════════════════════════
const VDL_MODIFIERS = [
  'tail', 'glitter', 'strobe', 'blink', 'crackle', 'crackling',
  'pistil', 'rising', 'falling', 'flying', 'hummer', 'whistle',
  'report', 'flash', 'smoke', 'parachute', 'go-getter', 'serpent',
  'split', 'twinkle', 'flicker', 'wave', 'time-rain', 'ghost',
  'transform', 'core', 'leaves', 'senko', 'hanabi', 'bouquet',
];

// ═══════════════════════════════════════════════════════════════════════
// Finale Full Adjustment Matrix
// ═══════════════════════════════════════════════════════════════════════
type AdjFactor = 'spread' | 'stars' | 'brightness' | 'trailBrightness' | 'tipBrightness' | 'duration' | 'speed' | 'height' | 'trailThickness' | 'trailLength' | 'droopy' | 'ragged' | 'uniform';

interface AdjEntry {
  term: string;
  factor: AdjFactor;
  value: number;
}

const VDL_ADJUSTMENTS: AdjEntry[] = [
  // Size (spread)
  { term: 'very big', factor: 'spread', value: 1.5 },
  { term: 'big', factor: 'spread', value: 1.25 },
  { term: 'slightly big', factor: 'spread', value: 1.1 },
  { term: 'slightly small', factor: 'spread', value: 0.9 },
  { term: 'small', factor: 'spread', value: 0.75 },
  { term: 'very small', factor: 'spread', value: 0.6 },
  // Legacy aliases
  { term: 'very large', factor: 'spread', value: 1.5 },
  { term: 'large', factor: 'spread', value: 1.25 },
  { term: 'slightly large', factor: 'spread', value: 1.1 },
  // Brightness (star)
  { term: 'very bright', factor: 'brightness', value: 1.5 },
  { term: 'bright', factor: 'brightness', value: 1.25 },
  { term: 'slightly bright', factor: 'brightness', value: 1.1 },
  { term: 'slightly dim', factor: 'brightness', value: 0.9 },
  { term: 'dim', factor: 'brightness', value: 0.7 },
  { term: 'very dim', factor: 'brightness', value: 0.5 },
  // Trail brightness
  { term: 'very bright trail', factor: 'trailBrightness', value: 1.5 },
  { term: 'bright trail', factor: 'trailBrightness', value: 1.25 },
  { term: 'slightly bright trail', factor: 'trailBrightness', value: 1.1 },
  { term: 'slightly dim trail', factor: 'trailBrightness', value: 0.9 },
  { term: 'dim trail', factor: 'trailBrightness', value: 0.7 },
  { term: 'very dim trail', factor: 'trailBrightness', value: 0.5 },
  // Tip brightness
  { term: 'very bright tip', factor: 'tipBrightness', value: 1.5 },
  { term: 'bright tip', factor: 'tipBrightness', value: 1.25 },
  { term: 'slightly bright tip', factor: 'tipBrightness', value: 1.1 },
  { term: 'slightly dim tip', factor: 'tipBrightness', value: 0.9 },
  { term: 'dim tip', factor: 'tipBrightness', value: 0.7 },
  { term: 'very dim tip', factor: 'tipBrightness', value: 0.5 },
  // Density (star count)
  { term: 'very dense', factor: 'stars', value: 2.0 },
  { term: 'dense', factor: 'stars', value: 1.5 },
  { term: 'slightly dense', factor: 'stars', value: 1.2 },
  { term: 'slightly sparse', factor: 'stars', value: 0.8 },
  { term: 'sparse', factor: 'stars', value: 0.6 },
  { term: 'very sparse', factor: 'stars', value: 0.4 },
  // Trail thickness
  { term: 'very thick', factor: 'trailThickness', value: 2.0 },
  { term: 'thick', factor: 'trailThickness', value: 1.5 },
  { term: 'slightly thick', factor: 'trailThickness', value: 1.2 },
  { term: 'slightly thin', factor: 'trailThickness', value: 0.8 },
  { term: 'thin', factor: 'trailThickness', value: 0.6 },
  { term: 'very thin', factor: 'trailThickness', value: 0.4 },
  // Trail length
  { term: 'very long trail', factor: 'trailLength', value: 2.0 },
  { term: 'long trail', factor: 'trailLength', value: 1.5 },
  { term: 'slightly long trail', factor: 'trailLength', value: 1.2 },
  { term: 'slightly short trail', factor: 'trailLength', value: 0.8 },
  { term: 'short trail', factor: 'trailLength', value: 0.6 },
  { term: 'very short trail', factor: 'trailLength', value: 0.4 },
  // Duration
  { term: 'very long', factor: 'duration', value: 1.5 },
  { term: 'long', factor: 'duration', value: 1.25 },
  { term: 'slightly long', factor: 'duration', value: 1.1 },
  { term: 'slightly short', factor: 'duration', value: 0.9 },
  { term: 'short', factor: 'duration', value: 0.75 },
  { term: 'very short', factor: 'duration', value: 0.6 },
  // Speed
  { term: 'slow', factor: 'speed', value: 0.7 },
  { term: 'fast', factor: 'speed', value: 1.4 },
  // Height
  { term: 'high', factor: 'height', value: 1.3 },
  { term: 'low', factor: 'height', value: 0.7 },
  // Droopy (gerb/fountain spark hang time)
  { term: 'very droopy', factor: 'droopy', value: 1.5 },
  { term: 'droopy', factor: 'droopy', value: 1.25 },
  { term: 'slightly droopy', factor: 'droopy', value: 1.1 },
  // Ragged / Uniform (break pattern regularity)
  { term: 'very ragged', factor: 'ragged', value: 1.5 },
  { term: 'ragged', factor: 'ragged', value: 1.25 },
  { term: 'slightly ragged', factor: 'ragged', value: 1.1 },
  { term: 'very uniform', factor: 'uniform', value: 1.5 },
  { term: 'uniform', factor: 'uniform', value: 1.25 },
  { term: 'slightly uniform', factor: 'uniform', value: 1.1 },
];

// Sort adjustments by term length descending so longer terms match first
const SORTED_ADJUSTMENTS = [...VDL_ADJUSTMENTS].sort((a, b) => b.term.length - a.term.length);

const CALIBER_REGEX = /(\d+(?:\.\d+)?)\s*(?:in(?:ch(?:es)?)?|"|''|pol)/i;
const CALIBER_MM_REGEX = /(\d+)\s*mm/i;
const COLOR_TRANSITION_REGEX = /(\w+)\s+(?:to|a)\s+(\w+)/i;

// ── Timing term regexes ──
const PFT_REGEX = /(\d+\.?\d*)\s*(?:s\s+)?PFT/i;
const LFT_REGEX = /(\d+\.?\d*)\s*LFT/i;
const DLY_REGEX = /(\d+\.?\d*)\s*DLY/i;
const DUR_REGEX = /(\d+\.?\d*)\s*DUR/i;
const CDS_REGEX = /(\d+\.?\d*)\s*CDS/gi;
const FD_REGEX = /(\d+\.?\d*)\s*FD/i; // Fuse Delay

// ── Angle regexes ──
const ANGLE_RIGHT_REGEX = /\bR(\d+)\b/g;
const ANGLE_LEFT_REGEX = /\bL(\d+)\b/g;

// ── Chain/Cake regexes ──
const CHAIN_COUNT_REGEX = /Chain\s+(?:Of\s+)?(\d+)/i;
const SHOT_COUNT_REGEX = /(\d+)\s+Shot/i;
const DURATION_REGEX = /(\d+\.?\d*)\s*s(?:econds?)?(?=\s)/i;
const HEIGHT_REGEX = /(\d+\.?\d*)\s*m(?=\s|$)/i;
const ROW_COUNT_REGEX = /(\d+)\s+Rows?/i;

// ── Firing patterns (body keywords → internal key) ──
const BODY_FIRING_PATTERNS: Record<string, string> = {
  'x-shape': 'x-shape', 'c-shape': 'c-shape', 'v-shape': 'v-shape',
  'zipper': 'z-shape', 'z-shape': 'z-shape', 'bookend': 'bookend',
  'wipe': 'wipe', 'w-shape': 'w-shape', 'r-shape': 'x-shape',
  'peacock': 'x-shape', 'angle': 'angle', 'fan': 'fan',
  // Placeholder-cake doc (May 29, 2024): FNR = fan-to-right-in-sequence
  // (distinct from "fan" which implies simultaneous shots per row).
  'fnr': 'fnr',
};

// ── Row firing pattern keywords (3-letter codes) ──
const ROW_PATTERNS = [
  'STR', 'STL', 'STT', 'ALR', 'ALL', 'ALT', 'ARR', 'ARL', 'ART',
  'FNR', 'FNL', 'FNT', 'BLR', 'BLL', 'BLT', 'BRR', 'BRL', 'BRT',
  'CTO', 'OTC', 'TRI', 'TRX', 'TRS', 'VST', 'VSS',
  // aliases
  'STW', 'AGW', 'AGT', 'FNW', 'ATF', 'BKW', 'BKT', 'CRN',
];

// ═══════════════════════════════════════════════════════════════════════
// Calibration-aware lookups
// ═══════════════════════════════════════════════════════════════════════
import { interpolateCaliberData, MANUFACTURER_PROFILES, type ManufacturerProfile } from './manufacturerCalibration';
import { getTypedPrefire, getTypedDuration, getTypedHeight, type FinalePartType } from './pyroPhysics';
import { NIAGARA_COLOR_PRESETS, getNiagaraPreset, autoMatchNiagaraPreset, presetToNiagaraProfile } from './niagaraColorPresets';

let _activeProfile: ManufacturerProfile = MANUFACTURER_PROFILES[0];

export function setVDLManufacturerProfile(profile: ManufacturerProfile) {
  _activeProfile = profile;
}

export function getVDLManufacturerProfile(): ManufacturerProfile {
  return _activeProfile;
}

function getFinaleBreakHeight(caliberInches: number): number {
  return interpolateCaliberData(_activeProfile, caliberInches).heightM;
}

function getFinalePrefire(caliberInches: number): number {
  return interpolateCaliberData(_activeProfile, caliberInches).prefireSec;
}

function getFinaleSafetyDistance(caliberInches: number): number {
  return interpolateCaliberData(_activeProfile, caliberInches).safetyM;
}

// ═══════════════════════════════════════════════════════════════════════
// Main VDL Parser
// ═══════════════════════════════════════════════════════════════════════
export function parseVDL(input: string): VDLResult {
  const raw = input.trim();
  const lower = raw.toLowerCase();

  const result: VDLResult = {
    caliber: 3, caliberMM: 75,
    colors: [], colorNames: [],
    colorTransition: 'none',
    type: 'peony', typeName: 'Peony',
    partType: 'shell',
    modifiers: [], adjustments: [],
    height: 55, spread: 45, duration: 1.8, prefire: 1.3,
    starCount: 100, breakSpeed: 16, safetyDistance: 70, cost: 10,
    raw, valid: false,
    trailType: 'none', hasReport: false,
    hasPistil: false, pistilColor: '#FFD700',
    twinkle: false, fallingLeaves: false,
    splitStars: false, numSplits: 0,
    // New Finale fields
    angleOffset: 0, liftTime: -1, delayBefore: 0, durOverride: -1,
    noTrail: false, isChain: false, chainCount: 0,
    chainEffects: [], chainDelays: [],
    shotCount: 0, cakeDuration: -1, cakeRows: 0,
    firingPattern: '', isAerial: false,
    multiColors: [], impliesTrail: false,
    fuseDelay: -1,
    htmOverride: -1, fanAngleDeg: -1, cakeSegments: [],
    withModifiers: [],
    exactTubes: [],
    cakeDescription: null,
  };

  if (!raw) return result;

  // ── Parse caliber ──
  const calMatch = lower.match(CALIBER_REGEX);
  const calMmMatch = lower.match(CALIBER_MM_REGEX);
  if (calMatch) {
    result.caliber = parseFloat(calMatch[1]);
    result.caliberMM = Math.round(result.caliber * 25.4);
  } else if (calMmMatch) {
    result.caliberMM = parseInt(calMmMatch[1]);
    result.caliber = Math.round((result.caliberMM / 25.4) * 10) / 10;
  }

  // ── Parse timing terms ──
  const pftMatch = raw.match(PFT_REGEX);
  if (pftMatch) {
    const pft = parseFloat(pftMatch[1]);
    if (pft < 0.5) {
      result.delayBefore = pft;
    } else {
      result.prefire = pft;
      result.liftTime = pft;
    }
  }
  const lftMatch = raw.match(LFT_REGEX);
  if (lftMatch) result.liftTime = parseFloat(lftMatch[1]);
  const dlyMatch = raw.match(DLY_REGEX);
  if (dlyMatch) result.delayBefore = parseFloat(dlyMatch[1]);
  const durMatch = raw.match(DUR_REGEX);
  if (durMatch) result.durOverride = parseFloat(durMatch[1]);
  const fdMatch = raw.match(FD_REGEX);
  if (fdMatch) result.fuseDelay = parseFloat(fdMatch[1]);

  // ── HTM (per-effect height) / Degrees (cake fan angle) — canonical Finale VDL ──
  const htmMatchTop = raw.match(/(\d+\.?\d*)\s*HTM\b/i);
  if (htmMatchTop) {
    result.htmOverride = parseFloat(htmMatchTop[1]);
    result.height = result.htmOverride; // HTM takes precedence over "<N>m" at top level
  }
  const degMatchTop = raw.match(/(\d+\.?\d*)\s*Degrees?\b/i);
  if (degMatchTop) result.fanAngleDeg = parseFloat(degMatchTop[1]);

  // ── Cake ingredient segments (per-segment HTM/DUR after `+`) ──
  const parsedCake = parseCakeSegments(raw);
  if (parsedCake.segments.length > 0) result.cakeSegments = parsedCake.segments;
  if (parsedCake.fanAngleDeg >= 0 && result.fanAngleDeg < 0) {
    result.fanAngleDeg = parsedCake.fanAngleDeg;
  }

  // ── Exact Simulation Syntax: `Cake, 1 Row (…/CAK)` per-tube bodies ──
  const exactBody = extractExactCakeBody(raw);
  if (exactBody !== null) {
    result.exactTubes = parseExactCakeBody(exactBody).tubes;
  }

  // ── Cake description structure (auxiliary/body/ingredients/rowSpecs) ──
  if (/\bcake\b/i.test(raw)) {
    result.cakeDescription = parseCakeDescription(raw);
  }



  // ── Parse angle offset (R45, L30, etc.) ──
  let angleMatch: RegExpExecArray | null;
  ANGLE_RIGHT_REGEX.lastIndex = 0;
  ANGLE_LEFT_REGEX.lastIndex = 0;
  while ((angleMatch = ANGLE_RIGHT_REGEX.exec(raw)) !== null) {
    result.angleOffset = parseInt(angleMatch[1]);
  }
  while ((angleMatch = ANGLE_LEFT_REGEX.exec(raw)) !== null) {
    result.angleOffset = -parseInt(angleMatch[1]);
  }

  // ── Parse "No Trail" ──
  if (/\bno\s+trail\b/i.test(raw)) {
    result.noTrail = true;
  }

  // ── Parse "Aerial" or "Shell" keyword for cakes ──
  if (/\baerial\b/i.test(raw) || /\bshell\b/i.test(lower) && /\bcake\b/i.test(lower)) {
    result.isAerial = true;
  }

  // ── Parse Chain ──
  if (/\bchain\b/i.test(raw)) {
    result.isChain = true;
    const chainCountMatch = raw.match(CHAIN_COUNT_REGEX);
    // Count plus signs for chain effects
    const plusParts = raw.split(/\s*\+\s*/);
    if (chainCountMatch) {
      result.chainCount = parseInt(chainCountMatch[1]);
    } else if (plusParts.length > 1) {
      result.chainCount = plusParts.length;
    } else {
      result.chainCount = 10; // default
    }
    if (plusParts.length > 1) {
      result.chainEffects = plusParts.map(p => p.replace(/\bchain\b.*$/i, '').trim()).filter(Boolean);
    }
    // Parse CDS delays
    CDS_REGEX.lastIndex = 0;
    let cdsMatch: RegExpExecArray | null;
    while ((cdsMatch = CDS_REGEX.exec(raw)) !== null) {
      result.chainDelays.push(parseFloat(cdsMatch[1]));
    }
  }

  // ── Parse Cake ──
  if (/\bcake\b/i.test(raw) && !result.isChain) {
    result.type = 'cake';
    result.typeName = 'Cake';
    result.partType = 'cake';
    const shotMatch = raw.match(SHOT_COUNT_REGEX);
    if (shotMatch) result.shotCount = parseInt(shotMatch[1]);
    const rowMatch = raw.match(ROW_COUNT_REGEX);
    if (rowMatch) result.cakeRows = parseInt(rowMatch[1]);
    const durMatchCake = raw.match(DURATION_REGEX);
    if (durMatchCake) result.cakeDuration = parseFloat(durMatchCake[1]);
    // Parse firing pattern from body
    for (const [keyword, pattern] of Object.entries(BODY_FIRING_PATTERNS)) {
      if (lower.includes(keyword)) {
        result.firingPattern = pattern;
        break;
      }
    }
    // Parse row firing patterns (3-letter codes)
    for (const pat of ROW_PATTERNS) {
      if (raw.includes(pat)) {
        if (!result.firingPattern) result.firingPattern = pat.toLowerCase();
        break;
      }
    }
  }

  // ── Parse duration from "Ns" format ──
  if (!result.isChain && result.type !== 'cake') {
    const simpleDur = raw.match(DURATION_REGEX);
    if (simpleDur) result.duration = parseFloat(simpleDur[1]);
  }

  // ── Parse height from "Nm" format ──
  const htMatch = raw.match(HEIGHT_REGEX);
  if (htMatch) result.height = parseFloat(htMatch[1]);

  // ── Parse & multi-color groups ──
  const ampParts = raw.split(/\s*&\s*/);
  if (ampParts.length > 1) {
    result.multiColors = ampParts.map(part => {
      const colors: string[] = [];
      for (const [name, entry] of Object.entries(VDL_COLORS_TABLE)) {
        if (name.includes(' ')) continue; // skip multi-word
        if (part.toLowerCase().includes(name)) colors.push(entry.hex);
      }
      return colors;
    }).filter(g => g.length > 0);
  }

  // ── Parse color transition ("Red to Blue") ──
  const transMatch = raw.match(COLOR_TRANSITION_REGEX);
  if (transMatch) {
    const c1 = VDL_COLORS_TABLE[transMatch[1].toLowerCase()];
    const c2 = VDL_COLORS_TABLE[transMatch[2].toLowerCase()];
    if (c1 && c2) {
      result.colorTransition = 'to';
      result.colors = [c1.hex, c2.hex];
      result.colorNames = [transMatch[1].toLowerCase(), transMatch[2].toLowerCase()];
      result.impliesTrail = c1.impliesTrail || c2.impliesTrail;
    }
  }
  if (lower.includes('changing') || lower.includes('transform')) {
    result.colorTransition = 'changing';
  }
  if (lower.includes('alternating')) {
    result.colorTransition = 'alternating';
  }

  // ── Parse colors (if not already from transition) ──
  if (result.colors.length === 0) {
    // Sort color names by length descending for greedy matching
    const sortedColorNames = Object.keys(VDL_COLORS_TABLE).sort((a, b) => b.length - a.length);
    const skipColors = new Set(['strobe', 'crackling', 'brocade', 'charcoal']);
    for (const name of sortedColorNames) {
      if (name.includes(' ') && !lower.includes(name)) continue;
      if (!name.includes(' ') && !lower.includes(name)) continue;
      if (skipColors.has(name)) continue;
      const entry = VDL_COLORS_TABLE[name];
      if (!result.colors.includes(entry.hex)) {
        result.colors.push(entry.hex);
        result.colorNames.push(name);
        if (entry.impliesTrail) result.impliesTrail = true;
      }
    }
    if (result.colors.length === 0) {
      result.colors = [VDL_COLORS_TABLE.gold.hex];
      result.colorNames = ['gold'];
      result.impliesTrail = true; // gold implies trail
    }
  }

  // ── Parse w/ pistil color ──
  const withMatch = raw.match(/w\/\s*(\w+)\s+pistil/i) || raw.match(/with\s+(\w+)\s+pistil/i);
  if (withMatch) {
    const pColor = VDL_COLORS_TABLE[withMatch[1].toLowerCase()];
    if (pColor) {
      result.hasPistil = true;
      result.pistilColor = pColor.hex;
    }
  }

  // ── Parse `With …` / `w/ …` non-pistil clauses (mine / petal / tail / mixed) ──
  result.withModifiers = parseWithModifiers(raw, VDL_COLORS_TABLE);

  // ── Parse type ──
  let foundType = false;
  if (result.type !== 'cake') { // cake already parsed above
    const sortedTypes = Object.entries(VDL_TYPES).sort((a, b) => b[0].length - a[0].length);
    for (const [key, data] of sortedTypes) {
      if (lower.includes(key)) {
        result.type = key;
        result.typeName = data.name;
        result.spread = data.baseSpread;
        result.duration = data.baseDuration;
        result.starCount = data.baseStars;
        result.breakSpeed = data.baseBreakSpeed;
        result.trailType = data.trailDefault;
        result.partType = data.partType;
        foundType = true;
        // Force trail from type
        if (data.forcesTrail && !result.noTrail) {
          result.impliesTrail = true;
          if (result.trailType === 'none') result.trailType = 'comet';
        }
        break;
      }
    }
  }

  // ── Apply impliesTrail from color ──
  if (result.impliesTrail && !result.noTrail && result.trailType === 'none') {
    result.trailType = 'comet';
  }
  // ── "No Trail" override ──
  if (result.noTrail) {
    result.trailType = 'none';
    result.impliesTrail = false;
  }

  // ── Parse modifiers ──
  for (const mod of VDL_MODIFIERS) {
    if (lower.includes(mod)) {
      result.modifiers.push(mod);
    }
  }

  // ── Parse adjustments (match longest first, support compound stacking) ──
  let lowerForAdj = lower;
  for (const adj of SORTED_ADJUSTMENTS) {
    let count = 0;
    while (lowerForAdj.includes(adj.term)) {
      count++;
      result.adjustments.push(adj.term);
      lowerForAdj = lowerForAdj.replace(adj.term, '');
    }
  }

  // ── Apply caliber-based manufacturer-calibrated physics ──
  const calData = interpolateCaliberData(_activeProfile, result.caliber);
  result.safetyDistance = calData.safetyM;
  result.cost = Math.round(calData.costFactor * 10) / 10;
  
  const refData = interpolateCaliberData(_activeProfile, 3);
  const calRatio = {
    spread: calData.spreadDeg / refData.spreadDeg,
    stars: calData.starCount / refData.starCount,
    speed: calData.breakSpeed / refData.breakSpeed,
  };
  result.spread = Math.round(result.spread * calRatio.spread);
  result.starCount = Math.round(result.starCount * calRatio.stars);
  result.breakSpeed = Math.round(result.breakSpeed * calRatio.speed * 10) / 10;

  // ── Type-aware height (Finale Manual: gerb height = spark cloud, shell = apex) ──
  const pt = result.partType as FinalePartType;
  if (!htMatch) {
    result.height = getTypedHeight(pt, result.caliber);
  }

  // ── Type-aware prefire (Finale Manual Table 2) ──
  const explicitPF = (pftMatch || lftMatch) ? result.prefire : undefined;
  result.prefire = getTypedPrefire(pt, result.caliber, explicitPF);

  // ── Type-aware duration (Finale Manual Table 2) ──
  const cakeInterval = result.cakeDuration > 0 && result.shotCount > 1
    ? (result.cakeDuration / (result.shotCount - 1)) * 1000
    : undefined;
  result.duration = getTypedDuration(pt, result.caliber, result.duration, result.shotCount || undefined, cakeInterval);

  // ── Apply DUR override ──
  if (result.durOverride >= 0) {
    result.duration = result.durOverride;
  }

  // ── Apply HTM override (Finale spec: HTM specifies per-effect height) ──
  if (result.htmOverride >= 0) {
    result.height = result.htmOverride;
  }


  // ── Apply adjustment scaling (compound stacking) ──
  const adjFactors: Partial<Record<AdjFactor, number>> = {};
  for (const adjName of result.adjustments) {
    const entry = VDL_ADJUSTMENTS.find(a => a.term === adjName);
    if (entry) {
      adjFactors[entry.factor] = (adjFactors[entry.factor] ?? 1) * entry.value;
    }
  }
  if (adjFactors.spread) result.spread = Math.round(result.spread * adjFactors.spread);
  if (adjFactors.stars) result.starCount = Math.round(result.starCount * adjFactors.stars);
  if (adjFactors.duration) result.duration = Math.round(result.duration * adjFactors.duration * 10) / 10;
  if (adjFactors.speed) result.breakSpeed = Math.round(result.breakSpeed * adjFactors.speed * 10) / 10;
  if (adjFactors.height) result.height = Math.round(result.height * adjFactors.height);

  // ── Apply modifier effects ──
  if (result.modifiers.includes('tail') && !result.noTrail) {
    if (result.trailType === 'none') result.trailType = 'comet';
    result.duration += 0.4;
  }
  if (result.modifiers.includes('glitter')) {
    result.trailType = 'glitter';
    result.starCount = Math.round(result.starCount * 1.6);
    result.duration += 0.5;
  }
  if (result.modifiers.includes('strobe') || result.modifiers.includes('blink')) {
    result.twinkle = true;
    result.duration += 0.8;
  }
  if (result.modifiers.includes('twinkle') || result.modifiers.includes('flicker')) {
    result.twinkle = true;
  }
  if (result.modifiers.includes('crackle') || result.modifiers.includes('crackling')) {
    result.duration += 0.6;
    result.starCount = Math.round(result.starCount * 1.3);
  }
  if (result.modifiers.includes('pistil') && !result.hasPistil) {
    result.hasPistil = true;
    const pistilColorIdx = result.colorNames.length > 1 ? 1 : 0;
    result.pistilColor = result.colors[pistilColorIdx] || '#FFD700';
  }
  if (result.modifiers.includes('report') || result.modifiers.includes('flash')) {
    result.hasReport = true;
  }
  if (result.modifiers.includes('split')) {
    result.splitStars = true;
    result.numSplits = 4;
  }
  if (result.modifiers.includes('leaves') || result.modifiers.includes('falling')) {
    result.fallingLeaves = true;
    result.duration += 1.0;
  }
  if (result.modifiers.includes('time-rain') || result.modifiers.includes('senko')) {
    result.trailType = 'glitter';
    result.duration += 2.0;
  }

  // Crossette auto-split
  if (result.type === 'crossette') {
    result.splitStars = true;
    result.numSplits = 4;
  }

  // ── Comet ultra-fast / laser detection (Finale Manual Table 2) ──
  // "Para fazer cometas ultrarrápidos, configure altura alta e duração pequena"
  if (result.partType === 'comet' && result.height > 80 && result.duration < 0.8) {
    result.breakSpeed = Math.round(result.breakSpeed * 1.8 * 10) / 10;
    if (!result.modifiers.includes('laser')) {
      result.modifiers.push('laser');
    }
  }

  // 1. Explicit reference: "niagara-blue", "niagara-red" etc.
  const niagaraExplicit = lower.match(/niagara-(\w+)/);
  if (niagaraExplicit) {
    const presetId = `niagara-${niagaraExplicit[1]}`;
    const preset = getNiagaraPreset(presetId);
    if (preset) {
      result.niagaraPreset = presetId;
      result.niagaraProfile = presetToNiagaraProfile(preset);
    }
  }
  // 2. Auto-match: if no explicit preset, try matching by color + type
  if (!result.niagaraPreset && result.colorNames.length > 0) {
    const matched = autoMatchNiagaraPreset(result.colorNames[0], result.type);
    if (matched) {
      result.niagaraPreset = matched.id;
      result.niagaraProfile = presetToNiagaraProfile(matched);
    }
  }

  // 3. Fallback: generate physics-correct profile from type if still no profile
  if (!result.niagaraProfile && result.type) {
    result.niagaraProfile = generateNiagaraProfileFromType(result.type, result.caliber);
  }

  result.valid = foundType || result.isChain || result.type === 'cake' || result.colorNames.length > 0 || calMatch !== null || calMmMatch !== null;

  return result;
}

// ═══════════════════════════════════════════════════════════════════════
// Niagara Profile Generator — Physics-correct fallback per effect type
// ═══════════════════════════════════════════════════════════════════════

type NiagaraProfileData = NonNullable<VDLResult['niagaraProfile']>;

const NIAGARA_TYPE_PHYSICS: Record<string, NiagaraProfileData> = {
  peony:         { starCount: 350, lifetime: 1.8, velocity: 42, drag: 0.96,  gravityScale: 1.0,  sparkleRate: 0.2, glowIntensity: 2.2, fadeProfile: 'exponential' },
  chrysanthemum: { starCount: 400, lifetime: 2.5, velocity: 40, drag: 0.97,  gravityScale: 1.0,  sparkleRate: 0.25, glowIntensity: 2.4, fadeProfile: 'exponential' },
  dahlia:        { starCount: 80,  lifetime: 1.2, velocity: 55, drag: 0.94,  gravityScale: 1.1,  sparkleRate: 0.15, glowIntensity: 2.6, fadeProfile: 'exponential' },
  willow:        { starCount: 300, lifetime: 4.5, velocity: 30, drag: 0.985, gravityScale: 0.6,  sparkleRate: 0.3, glowIntensity: 2.0, fadeProfile: 'ember' },
  palm:          { starCount: 250, lifetime: 3.0, velocity: 40, drag: 0.97,  gravityScale: 1.3,  sparkleRate: 0.1, glowIntensity: 2.4, fadeProfile: 'exponential' },
  coconut:       { starCount: 200, lifetime: 3.5, velocity: 35, drag: 0.975, gravityScale: 1.4,  sparkleRate: 0.1, glowIntensity: 2.2, fadeProfile: 'exponential' },
  brocade:       { starCount: 500, lifetime: 3.2, velocity: 32, drag: 0.98,  gravityScale: 0.7,  sparkleRate: 0.5, glowIntensity: 2.6, fadeProfile: 'ember' },
  kamuro:        { starCount: 600, lifetime: 3.5, velocity: 35, drag: 0.985, gravityScale: 0.7,  sparkleRate: 0.6, glowIntensity: 2.8, fadeProfile: 'ember' },
  horsetail:     { starCount: 400, lifetime: 6.0, velocity: 25, drag: 0.995, gravityScale: 0.4,  sparkleRate: 0.5, glowIntensity: 2.0, fadeProfile: 'ember' },
  crossette:     { starCount: 100, lifetime: 1.8, velocity: 50, drag: 0.95,  gravityScale: 1.2,  sparkleRate: 0.15, glowIntensity: 2.8, fadeProfile: 'linear' },
  ring:          { starCount: 80,  lifetime: 1.8, velocity: 28, drag: 0.96,  gravityScale: 1.0,  sparkleRate: 0.1, glowIntensity: 2.2, fadeProfile: 'linear' },
  salute:        { starCount: 20,  lifetime: 0.3, velocity: 80, drag: 0.9,   gravityScale: 0.5,  sparkleRate: 0.0, glowIntensity: 5.0, fadeProfile: 'exponential' },
  mine:          { starCount: 200, lifetime: 1.5, velocity: 60, drag: 0.92,  gravityScale: 0.8,  sparkleRate: 0.2, glowIntensity: 3.0, fadeProfile: 'linear' },
  comet:         { starCount: 50,  lifetime: 3.0, velocity: 45, drag: 0.98,  gravityScale: 0.9,  sparkleRate: 0.4, glowIntensity: 3.2, fadeProfile: 'ember' },
  fountain:      { starCount: 350, lifetime: 8.0, velocity: 12, drag: 0.94,  gravityScale: 1.2,  sparkleRate: 0.3, glowIntensity: 2.0, fadeProfile: 'linear' },
  gerb:          { starCount: 250, lifetime: 5.0, velocity: 14, drag: 0.95,  gravityScale: 1.1,  sparkleRate: 0.2, glowIntensity: 2.2, fadeProfile: 'linear' },
  waterfall:     { starCount: 500, lifetime: 15.0, velocity: 3, drag: 0.99,  gravityScale: 1.5,  sparkleRate: 0.6, glowIntensity: 2.8, fadeProfile: 'ember' },
  fan:           { starCount: 60,  lifetime: 2.5, velocity: 28, drag: 0.96,  gravityScale: 1.0,  sparkleRate: 0.2, glowIntensity: 2.4, fadeProfile: 'linear' },
  tourbillion:   { starCount: 18,  lifetime: 3.5, velocity: 14, drag: 0.96,  gravityScale: 0.3,  sparkleRate: 0.4, glowIntensity: 2.6, fadeProfile: 'ember' },
  spinner:       { starCount: 30,  lifetime: 4.0, velocity: 8,  drag: 0.95,  gravityScale: 0.0,  sparkleRate: 0.3, glowIntensity: 2.0, fadeProfile: 'linear' },
  strobe:        { starCount: 150, lifetime: 2.5, velocity: 35, drag: 0.96,  gravityScale: 1.0,  sparkleRate: 8.0, glowIntensity: 4.0, fadeProfile: 'linear' },
  flare:         { starCount: 1,   lifetime: 5.0, velocity: 2,  drag: 0.99,  gravityScale: 0.8,  sparkleRate: 0.0, glowIntensity: 3.0, fadeProfile: 'ember' },
  roman:         { starCount: 10,  lifetime: 1.8, velocity: 28, drag: 0.96,  gravityScale: 1.0,  sparkleRate: 0.2, glowIntensity: 2.4, fadeProfile: 'exponential' },
  candle:        { starCount: 10,  lifetime: 1.8, velocity: 28, drag: 0.96,  gravityScale: 1.0,  sparkleRate: 0.2, glowIntensity: 2.4, fadeProfile: 'exponential' },
  cake:          { starCount: 80,  lifetime: 1.6, velocity: 24, drag: 0.96,  gravityScale: 1.0,  sparkleRate: 0.2, glowIntensity: 2.2, fadeProfile: 'exponential' },
  shell:         { starCount: 350, lifetime: 1.8, velocity: 42, drag: 0.96,  gravityScale: 1.0,  sparkleRate: 0.2, glowIntensity: 2.2, fadeProfile: 'exponential' },
  ghost:         { starCount: 120, lifetime: 2.5, velocity: 26, drag: 0.97,  gravityScale: 0.9,  sparkleRate: 0.1, glowIntensity: 1.8, fadeProfile: 'exponential' },
  bombette:      { starCount: 40,  lifetime: 1.4, velocity: 20, drag: 0.95,  gravityScale: 1.0,  sparkleRate: 0.1, glowIntensity: 2.0, fadeProfile: 'exponential' },
  rocket:        { starCount: 100, lifetime: 2.0, velocity: 30, drag: 0.96,  gravityScale: 1.0,  sparkleRate: 0.3, glowIntensity: 2.4, fadeProfile: 'exponential' },
  flame:         { starCount: 30,  lifetime: 3.0, velocity: 5,  drag: 0.98,  gravityScale: -0.2, sparkleRate: 0.0, glowIntensity: 2.0, fadeProfile: 'linear' },
  cryo:          { starCount: 100, lifetime: 3.0, velocity: 8,  drag: 0.97,  gravityScale: 0.3,  sparkleRate: 0.0, glowIntensity: 1.5, fadeProfile: 'linear' },
  confetti:      { starCount: 200, lifetime: 3.0, velocity: 10, drag: 0.92,  gravityScale: 0.8,  sparkleRate: 0.0, glowIntensity: 1.0, fadeProfile: 'linear' },
};

/**
 * Generate a physics-correct Niagara profile from VDL type and caliber.
 * Caliber scales velocity and starCount proportionally.
 */
export function generateNiagaraProfileFromType(type: string, caliber: number): NiagaraProfileData | undefined {
  const base = NIAGARA_TYPE_PHYSICS[type];
  if (!base) return undefined;

  const caliberScale = caliber / 4; // 4" is reference caliber
  return {
    ...base,
    starCount: Math.round(base.starCount * Math.max(0.5, Math.min(caliberScale, 2.5))),
    velocity: base.velocity * Math.max(0.7, Math.min(caliberScale * 0.8 + 0.2, 1.8)),
    lifetime: base.lifetime * Math.max(0.8, Math.min(caliberScale * 0.3 + 0.7, 1.5)),
  };
}


export function toVDL(params: Partial<VDLResult>): string {
  const parts: string[] = [];
  if (params.caliber) parts.push(`${params.caliber}in`);
  if (params.colorNames?.length) {
    if (params.colorTransition === 'to' && params.colorNames.length >= 2) {
      parts.push(`${capitalize(params.colorNames[0])} To ${capitalize(params.colorNames[1])}`);
    } else if (params.multiColors && params.multiColors.length > 0) {
      parts.push(params.colorNames.map(capitalize).join(' & '));
    } else {
      parts.push(...params.colorNames.map(capitalize));
    }
  }
  if (params.typeName) parts.push(params.typeName);
  if (params.noTrail) parts.push('No Trail');
  if (params.modifiers?.length) parts.push(`w/ ${params.modifiers.map(capitalize).join(', ')}`);
  if (params.adjustments?.length) parts.push(`(${params.adjustments.join(', ')})`);
  if (params.angleOffset && params.angleOffset !== 0) {
    parts.push(params.angleOffset > 0 ? `R${params.angleOffset}` : `L${Math.abs(params.angleOffset)}`);
  }
  if (params.isChain) parts.push(`Chain Of ${params.chainCount || 10}`);
  if (params.fuseDelay !== undefined && params.fuseDelay >= 0) parts.push(`${params.fuseDelay}FD`);
  return parts.join(' ');
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Get all available VDL color names (Finale-exact) */
export function getVDLColors() {
  return Object.entries(VDL_COLORS_TABLE)
    .filter(([name]) => !name.includes(' ')) // skip multi-word variants for UI
    .map(([name, entry]) => ({ name, hex: entry.hex, impliesTrail: entry.impliesTrail }));
}

/** Get all available VDL effect types */
export function getVDLTypes() {
  return Object.entries(VDL_TYPES).map(([key, data]) => ({ key, ...data }));
}

/** Get all Finale firing pattern keywords */
export function getVDLFiringPatterns() {
  return ROW_PATTERNS.slice(0, 25); // exclude aliases
}

/** Get body firing pattern keywords */
export function getVDLBodyPatterns() {
  return Object.keys(BODY_FIRING_PATTERNS);
}

/** Convert VDL result to an Effect-compatible object for timeline */
export function vdlToEffect(vdl: VDLResult) {
  const typeIcons: Record<string, string> = {
    peony: '🔴', chrysanthemum: '💥', dahlia: '🟣', willow: '🎆',
    palm: '🌴', coconut: '🌴', brocade: '👑', kamuro: '✨',
    comet: '☄️', crossette: '✳️', ring: '💍', horsetail: '🎇',
    strobe: '⚡', mine: '💫', fountain: '⚜️', waterfall: '🌊',
    gerb: '🔥', roman: '🎇', candle: '🕯️', cake: '🎆', shell: '💫',
    salute: '💢', flare: '🔥', fan: '🪭', tourbillion: '🌀',
    spinner: '🌀', flame: '🔥', cryo: '💨', confetti: '🎊',
    ghost: '👻', bombette: '💣', rocket: '🚀', light: '💡',
    ground: '🎇', 'single shot': '🎯', 'single_shot': '🎯',
  };

  const calStr = `${vdl.caliber}"`;
  const colorStr = vdl.colorNames.map(capitalize).join('/');
  const name = `${calStr} ${colorStr} ${vdl.typeName}`.trim();

  // Determine trail type from VDL color and flower type
  const trailColors = ['silver', 'gold', 'charcoal', 'gamboge'];
  const trailTypes = ['chrysanthemum', 'willow', 'palm', 'brocade', 'kamuro', 'horsetail'];
  const hasTrailFromColor = vdl.colorNames.some(c => trailColors.includes(c.toLowerCase()));
  const hasTrailFromType = trailTypes.includes(vdl.type);
  const impliesTrail = hasTrailFromColor || hasTrailFromType;

  // Determine trail type string
  let trailType: string | undefined;
  if (vdl.noTrail) {
    trailType = 'none';
  } else if (hasTrailFromColor) {
    const tc = vdl.colorNames.find(c => trailColors.includes(c.toLowerCase()));
    trailType = tc?.toLowerCase() === 'silver' ? 'glitter' :
                tc?.toLowerCase() === 'gold' ? 'brocade' :
                tc?.toLowerCase() === 'charcoal' ? 'charcoal' :
                tc?.toLowerCase() === 'gamboge' ? 'comet' : 'comet';
  } else if (hasTrailFromType) {
    trailType = 'comet';
  }

  // Secondary color from multiColors or color list
  const secondaryColor = vdl.colors.length > 1 ? vdl.colors[1] : undefined;

  // Determine color transition
  let colorTransition: string | undefined;
  if (vdl.multiColors && vdl.multiColors.length > 1) {
    colorTransition = 'alternating';
  }

  // ── Category from partType (fix: mine was being categorized as morteiro) ──
  const categoryFromPartType = (): string => {
    switch (vdl.partType) {
      case 'mine': return 'mines';
      case 'gerb': return 'gerbs';
      case 'cake': return 'cakes_batteries';
      case 'waterfall': return 'waterfalls';
      case 'candle': return 'roman_candles';
      case 'flame': return 'flames';
      case 'comet': return 'comets';
      default:
        // Only shells use caliber-based classification
        return vdl.caliber >= 4 ? 'morteiros' : 'peonias';
    }
  };

  // Bridge: canonical render plan (tubes, adjustments, cake timeline, chain, withModifiers).
  // Renderers may consume `vdlPlan.adjustments` for spread/size/speed multipliers.
  // Lazy import via require would break tree-shaking; use a static import at top of file
  // is preferred but this file is large — inline the bridge call at consumption sites.
  const vdlPlan = _buildRenderPlanSafe(vdl);

  return {
    id: `vdl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    category: categoryFromPartType(),
    type: 'firework' as const,
    color: vdl.colors[0],
    duration: vdl.duration,
    cost: vdl.cost,
    icon: typeIcons[vdl.type] || '💥',
    partType: vdl.partType,
    caliber: vdl.caliber,
    heightMeters: vdl.height,
    prefire: vdl.prefire,
    pattern: vdl.type,
    safetyDistance: vdl.safetyDistance,
    vdl: vdl.raw,
    shotCount: vdl.shotCount > 0 ? vdl.shotCount : undefined,
    firingPattern: vdl.firingPattern || undefined,
    fuseDelay: vdl.fuseDelay >= 0 ? vdl.fuseDelay : undefined,
    // ── VDL rendering metadata ──
    angleOffset: vdl.angleOffset !== 0 ? vdl.angleOffset : undefined,
    trailType,
    noTrail: vdl.noTrail || undefined,
    hasPistil: vdl.hasPistil || undefined,
    pistilColor: vdl.pistilColor || undefined,
    colorTransition,
    secondaryColor,
    impliesTrail: impliesTrail || undefined,
    // ── SuperVDL: Niagara profile ──
    niagaraPresetId: vdl.niagaraPreset || undefined,
    niagaraProfile: vdl.niagaraProfile || undefined,
    // ── VDL Render Bridge (parser→renderer wiring pass 1) ──
    cakeRows: vdl.cakeRows > 0 ? vdl.cakeRows : undefined,
    cakeDuration: vdl.cakeDuration > 0 ? vdl.cakeDuration : undefined,
    vdlPlan,
  };
}
