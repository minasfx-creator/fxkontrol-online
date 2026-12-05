/**
 * EFFECT_LIBRARY — Static effect definitions for the FXK platform.
 * Extracted from useProjectStore to separate static data from reactive state.
 * 
 * This is a pure constant — it never changes at runtime.
 * All consumers should import from here (or via the re-export in useProjectStore for compat).
 */

import { FOUNTAIN_EFFECTS } from './fountainEffects';

export type PartType = 'shell' | 'comet' | 'mine' | 'cake' | 'candle' | 'fan' | 'gerb' | 'flame' | 'sfx' | 'light' | 'laser' | 'drone' | 'formation' | 'single_shot' | 'ground' | 'rocket' | 'waterfall' | 'strobe' | 'set_piece' | 'girandola' | 'water_jet';

export interface Effect {
  id: string;
  name: string;
  category: string;
  type: 'firework' | 'drone' | 'sfx' | 'laser' | 'light' | 'water';
  color: string;
  duration: number;
  cost: number;
  icon: string;
  partType?: PartType;
  caliber?: number;
  heightMeters?: number;
  prefire?: number;
  fuseDelay?: number;
  numDevices?: number;
  safetyDistance?: number;
  vdl?: string;
  pattern?: string;
  shotCount?: number;
  laserPattern?: 'fan' | 'harp' | 'tunnel' | 'cone' | 'single' | 'wave' | 'grid';
  beamType?: 'spot' | 'wash' | 'beam';
  beamCount?: number;
  lockoutDefault?: string;
  angleOffset?: number;
  trailType?: string;
  noTrail?: boolean;
  hasPistil?: boolean;
  pistilColor?: string;
  colorTransition?: string;
  secondaryColor?: string;
  firingPattern?: string;
  impliesTrail?: boolean;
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
  niagaraPresetId?: string;
  formulationId?: string;
  /** Optional explicit thumbnail URL — overrides the auto resolver. */
  thumbUrl?: string;
  /** Optional path to the source Finale 3D `.fwe` preset (in /public). */
  finalePresetUrl?: string;
  /** Optional reference to a .fwc tail component (e.g. "Brocade Tail Medium"). */
  tailRef?: string;
  /** Optional ordered color phases extracted from XML (e.g. "Red to Green"). */
  colorPhases?: Array<{ at: number; hex: string; modifier?: 'strobe' | 'crackle' | 'glitter' | 'charcoal' }>;
  /** Where caliber came from: 'xml' explicit, 'inferred' from filename, or 'unknown'. */
  caliberSource?: 'xml' | 'inferred' | 'unknown';
  /** Real launch velocity (m/s) from the operator's equipment or cue programming. */
  muzzleVelocity?: number;
  /** Explicit break height (m); when set, the renderer uses it instead of the caliber table. */
  breakHeightMeters?: number;
  /** Explicit burn time (s); when set, the renderer uses it instead of the typed lifetime. */
  burnTimeSeconds?: number;
}

export const EFFECT_LIBRARY: Effect[] = [
  // ── Morteiros (Shells) — with Finale 3D physics ──────────────
  { id: 'mort-01', name: 'Chrysanthemum 3"', category: 'morteiros', type: 'firework', color: '#FFD700', duration: 2.5, cost: 12, icon: '💥', partType: 'shell', caliber: 3, heightMeters: 60, prefire: 1.5, pattern: 'chrysanthemum', safetyDistance: 70 },
  { id: 'mort-02', name: 'Willow 4"', category: 'morteiros', type: 'firework', color: '#FFA500', duration: 3.5, cost: 18, icon: '🎆', partType: 'shell', caliber: 4, heightMeters: 80, prefire: 2.0, pattern: 'willow', safetyDistance: 100 },
  { id: 'mort-03', name: 'Brocade Crown 5"', category: 'morteiros', type: 'firework', color: '#FFE4B5', duration: 4, cost: 25, icon: '👑', partType: 'shell', caliber: 5, heightMeters: 100, prefire: 2.5, pattern: 'kamuro', safetyDistance: 140 },
  { id: 'mort-04', name: 'Coconut Palm 6"', category: 'morteiros', type: 'firework', color: '#FF6347', duration: 5, cost: 35, icon: '🌴', partType: 'shell', caliber: 6, heightMeters: 120, prefire: 3.0, pattern: 'palm', safetyDistance: 175 },
  { id: 'shell-01', name: 'Titanium Shell 4"', category: 'morteiros', type: 'firework', color: '#E8E8E8', duration: 3, cost: 20, icon: '💫', partType: 'shell', caliber: 4, heightMeters: 80, prefire: 2.0, pattern: 'peony', safetyDistance: 100 },
  { id: 'shell-02', name: 'Color Shell 6"', category: 'morteiros', type: 'firework', color: '#FF1493', duration: 4.5, cost: 30, icon: '🎇', partType: 'shell', caliber: 6, heightMeters: 120, prefire: 3.0, pattern: 'peony', safetyDistance: 175 },
  { id: 'shell-03', name: 'Kamuro 5"', category: 'morteiros', type: 'firework', color: '#FFD700', duration: 5, cost: 28, icon: '🌟', partType: 'shell', caliber: 5, heightMeters: 100, prefire: 2.5, pattern: 'kamuro', safetyDistance: 140 },
  { id: 'shell-04', name: 'Crossette 4"', category: 'morteiros', type: 'firework', color: '#FF4500', duration: 3, cost: 22, icon: '✖️', partType: 'shell', caliber: 4, heightMeters: 80, prefire: 2.0, pattern: 'crossette', safetyDistance: 100 },
  { id: 'shell-05', name: 'Horsetail 6"', category: 'morteiros', type: 'firework', color: '#FFB347', duration: 6, cost: 38, icon: '🐴', partType: 'shell', caliber: 6, heightMeters: 120, prefire: 3.0, pattern: 'willow', safetyDistance: 175 },
  { id: 'shell-06', name: 'Spider 5"', category: 'morteiros', type: 'firework', color: '#00FF7F', duration: 3.5, cost: 26, icon: '🕸️', partType: 'shell', caliber: 5, heightMeters: 100, prefire: 2.5, pattern: 'crossette', safetyDistance: 140 },
  { id: 'shell-07', name: 'Ring Shell 4"', category: 'morteiros', type: 'firework', color: '#00BFFF', duration: 3, cost: 24, icon: '💍', partType: 'shell', caliber: 4, heightMeters: 80, prefire: 2.0, pattern: 'ring', safetyDistance: 100 },
  { id: 'shell-08', name: 'Nishiki Kamuro 8"', category: 'morteiros', type: 'firework', color: '#FFD700', duration: 7, cost: 65, icon: '🏆', partType: 'shell', caliber: 8, heightMeters: 160, prefire: 4.0, pattern: 'kamuro', safetyDistance: 210 },
  { id: 'shell-09', name: 'Peony 8"', category: 'morteiros', type: 'firework', color: '#FF0000', duration: 6, cost: 55, icon: '🔴', partType: 'shell', caliber: 8, heightMeters: 160, prefire: 4.0, pattern: 'peony', safetyDistance: 210 },
  { id: 'shell-10', name: 'Chrysanthemum 10"', category: 'morteiros', type: 'firework', color: '#FFD700', duration: 8, cost: 120, icon: '🌟', partType: 'shell', caliber: 10, heightMeters: 200, prefire: 5.0, pattern: 'chrysanthemum', safetyDistance: 280 },
  { id: 'shell-11', name: 'Willow 10"', category: 'morteiros', type: 'firework', color: '#FFA500', duration: 10, cost: 130, icon: '🌾', partType: 'shell', caliber: 10, heightMeters: 200, prefire: 5.0, pattern: 'willow', safetyDistance: 280 },
  { id: 'shell-12', name: 'Grand Peony 12"', category: 'morteiros', type: 'firework', color: '#FF1493', duration: 9, cost: 200, icon: '💎', partType: 'shell', caliber: 12, heightMeters: 250, prefire: 6.0, pattern: 'peony', safetyDistance: 350 },
  { id: 'shell-13', name: 'Kamuro 12"', category: 'morteiros', type: 'firework', color: '#FFD700', duration: 12, cost: 220, icon: '👑', partType: 'shell', caliber: 12, heightMeters: 250, prefire: 6.0, pattern: 'kamuro', safetyDistance: 350 },
  { id: 'shell-14', name: 'Palm 8"', category: 'morteiros', type: 'firework', color: '#FF6347', duration: 6.5, cost: 60, icon: '🌴', partType: 'shell', caliber: 8, heightMeters: 160, prefire: 4.0, pattern: 'palm', safetyDistance: 210 },
  { id: 'shell-15', name: 'Heart Shell 4"', category: 'morteiros', type: 'firework', color: '#FF69B4', duration: 3, cost: 30, icon: '❤️', partType: 'shell', caliber: 4, heightMeters: 80, prefire: 2.0, pattern: 'heart', safetyDistance: 100 },
  { id: 'shell-16', name: 'Smiley Shell 5"', category: 'morteiros', type: 'firework', color: '#FFD700', duration: 3.5, cost: 35, icon: '😊', partType: 'shell', caliber: 5, heightMeters: 100, prefire: 2.5, pattern: 'smiley', safetyDistance: 140 },
  { id: 'shell-17', name: 'Dahlia 6"', category: 'morteiros', type: 'firework', color: '#DA70D6', duration: 5, cost: 38, icon: '🌸', partType: 'shell', caliber: 6, heightMeters: 120, prefire: 3.0, pattern: 'dahlia', safetyDistance: 175 },
  { id: 'shell-18', name: 'Strobe Shell 4"', category: 'morteiros', type: 'firework', color: '#FFFFFF', duration: 4, cost: 22, icon: '⚡', partType: 'shell', caliber: 4, heightMeters: 80, prefire: 2.0, pattern: 'strobe', safetyDistance: 100 },
  { id: 'shell-19', name: 'Multi-Break 6"', category: 'morteiros', type: 'firework', color: '#FF4500', duration: 6, cost: 45, icon: '💥', partType: 'shell', caliber: 6, heightMeters: 120, prefire: 3.0, pattern: 'peony', safetyDistance: 175, numDevices: 3 },
  { id: 'shell-20', name: 'Tourbillion 3"', category: 'morteiros', type: 'firework', color: '#00FFFF', duration: 4, cost: 18, icon: '🌀', partType: 'shell', caliber: 3, heightMeters: 60, prefire: 1.5, pattern: 'crossette', safetyDistance: 70 },
  { id: 'mburst-01', name: 'Triple Burst 3"', category: 'morteiros', type: 'firework', color: '#FF6347', duration: 3.5, cost: 22, icon: '🎆', partType: 'shell', caliber: 3, heightMeters: 60, prefire: 1.5 },
  { id: 'mburst-02', name: 'Penta Burst 5"', category: 'morteiros', type: 'firework', color: '#9400D3', duration: 5, cost: 40, icon: '💥', partType: 'shell', caliber: 5, heightMeters: 100, prefire: 2.5 },
  { id: 'fan-01', name: 'Fan Spread 90°', category: 'morteiros', type: 'firework', color: '#FFD700', duration: 2, cost: 15, icon: '🪭', partType: 'fan', caliber: 3, heightMeters: 60, prefire: 1.5 },
  { id: 'fan-02', name: 'Wide Fan 180°', category: 'morteiros', type: 'firework', color: '#00FF7F', duration: 2.5, cost: 20, icon: '🌈', partType: 'fan', caliber: 3, heightMeters: 60, prefire: 1.5 },

  // ── Peônias & Efeitos Aéreos ──────────────────────────────
  { id: 'peon-01', name: 'Red Peony', category: 'peonias', type: 'firework', color: '#FF0000', duration: 2, cost: 10, icon: '🔴', partType: 'shell', caliber: 3, heightMeters: 60, prefire: 1.5, pattern: 'peony' },
  { id: 'peon-02', name: 'Blue Peony', category: 'peonias', type: 'firework', color: '#0088FF', duration: 2, cost: 10, icon: '🔵', partType: 'shell', caliber: 3, heightMeters: 60, prefire: 1.5, pattern: 'peony' },
  { id: 'peon-03', name: 'Green Peony', category: 'peonias', type: 'firework', color: '#00FF88', duration: 2, cost: 10, icon: '🟢', partType: 'shell', caliber: 3, heightMeters: 60, prefire: 1.5, pattern: 'peony' },
  { id: 'peon-04', name: 'Purple Dahlia', category: 'peonias', type: 'firework', color: '#9B30FF', duration: 2.5, cost: 14, icon: '🟣', partType: 'shell', caliber: 4, heightMeters: 80, prefire: 2.0, pattern: 'chrysanthemum' },
  { id: 'peon-05', name: 'Silver Glitter', category: 'peonias', type: 'firework', color: '#C0C0C0', duration: 3, cost: 12, icon: '🪩', partType: 'shell', caliber: 3, heightMeters: 60, prefire: 1.5, pattern: 'kamuro' },
  { id: 'peon-06', name: 'Gold Strobing', category: 'peonias', type: 'firework', color: '#FFD700', duration: 2.5, cost: 14, icon: '⚡', partType: 'shell', caliber: 3, heightMeters: 60, prefire: 1.5, pattern: 'peony' },
  { id: 'peon-07', name: 'Crackling Stars', category: 'peonias', type: 'firework', color: '#FFA07A', duration: 3, cost: 11, icon: '✨', partType: 'shell', caliber: 3, heightMeters: 60, prefire: 1.5, pattern: 'crossette' },
  { id: 'peon-08', name: 'Falling Leaves', category: 'peonias', type: 'firework', color: '#FF8C00', duration: 4, cost: 16, icon: '🍂', partType: 'shell', caliber: 4, heightMeters: 80, prefire: 2.0, pattern: 'willow' },
  { id: 'comet-01', name: 'Rising Comet', category: 'peonias', type: 'firework', color: '#00FFFF', duration: 1.5, cost: 6, icon: '☄️', partType: 'comet', caliber: 2, heightMeters: 50, prefire: 0.8 },
  { id: 'comet-02', name: 'Falling Comet Trail', category: 'peonias', type: 'firework', color: '#FFA07A', duration: 2, cost: 8, icon: '🌠', partType: 'comet', caliber: 2, heightMeters: 50, prefire: 0.8 },

  // ── Mines ──────────────────────────────────────────────────
  { id: 'mine-01', name: 'Silver Mine', category: 'mines', type: 'firework', color: '#C0C0C0', duration: 1.5, cost: 8, icon: '⛏️', partType: 'mine', caliber: 3, heightMeters: 30, safetyDistance: 25 },
  { id: 'mine-02', name: 'Gold Mine', category: 'mines', type: 'firework', color: '#FFD700', duration: 1.5, cost: 10, icon: '💛', partType: 'mine', caliber: 3, heightMeters: 30, safetyDistance: 25 },
  { id: 'mine-03', name: 'Crackling Mine', category: 'mines', type: 'firework', color: '#FFA500', duration: 2, cost: 12, icon: '💫', partType: 'mine', caliber: 4, heightMeters: 35, safetyDistance: 30 },
  { id: 'mine-04', name: 'Color Star Mine', category: 'mines', type: 'firework', color: '#FF69B4', duration: 1.8, cost: 14, icon: '🌸', partType: 'mine', caliber: 3, heightMeters: 30, safetyDistance: 25 },
  { id: 'mine-05', name: 'Titanium Mine', category: 'mines', type: 'firework', color: '#E8E8E8', duration: 1.2, cost: 16, icon: '⚪', partType: 'mine', caliber: 4, heightMeters: 35, safetyDistance: 30 },
  { id: 'mine-06', name: 'Whistling Mine', category: 'mines', type: 'firework', color: '#FF4500', duration: 2, cost: 11, icon: '📢', partType: 'mine', caliber: 3, heightMeters: 30, safetyDistance: 25 },

  // ── Roman Candles ─────────────────────────────────────────
  { id: 'rc-01', name: 'Roman Candle 5-shot', category: 'roman_candles', type: 'firework', color: '#FF4444', duration: 5, cost: 6, icon: '🕯️', partType: 'candle', caliber: 1, heightMeters: 40, shotCount: 5 },
  { id: 'rc-02', name: 'Roman Candle 10-shot', category: 'roman_candles', type: 'firework', color: '#4488FF', duration: 10, cost: 10, icon: '🕯️', partType: 'candle', caliber: 1, heightMeters: 40, shotCount: 10 },
  { id: 'rc-03', name: 'Roman Candle Multi-Color', category: 'roman_candles', type: 'firework', color: '#FF69B4', duration: 8, cost: 12, icon: '🌈', partType: 'candle', caliber: 1, heightMeters: 40, shotCount: 8 },
  { id: 'rc-04', name: 'Giant Roman 25mm', category: 'roman_candles', type: 'firework', color: '#FFD700', duration: 12, cost: 18, icon: '🔥', partType: 'candle', caliber: 1, heightMeters: 50, shotCount: 6 },
  { id: 'rc-05', name: 'Comet Roman Candle', category: 'roman_candles', type: 'firework', color: '#00FFFF', duration: 6, cost: 8, icon: '☄️', partType: 'candle', caliber: 1, heightMeters: 45, shotCount: 5 },

  // ── Waterfalls / Cascatas ─────────────────────────────────
  { id: 'wf-01', name: 'Silver Waterfall 3m', category: 'waterfalls', type: 'firework', color: '#C0C0C0', duration: 15, cost: 20, icon: '🌊', partType: 'waterfall', heightMeters: 3 },
  { id: 'wf-02', name: 'Gold Waterfall 5m', category: 'waterfalls', type: 'firework', color: '#FFD700', duration: 20, cost: 35, icon: '🏞️', partType: 'waterfall', heightMeters: 5 },
  { id: 'wf-03', name: 'Waterfall Curtain 10m', category: 'waterfalls', type: 'firework', color: '#E8E8E8', duration: 25, cost: 80, icon: '🪟', partType: 'waterfall', heightMeters: 10 },
  { id: 'wf-04', name: 'Color-Changing Waterfall', category: 'waterfalls', type: 'firework', color: '#FF69B4', duration: 18, cost: 45, icon: '🌈', partType: 'waterfall', heightMeters: 5 },

  // ── Cakes & Batteries ─────────────────────────────────────
  { id: 'cake-01', name: 'Cake 25-Shot Z Pattern', category: 'cakes_batteries', type: 'firework', color: '#FF4500', duration: 15, cost: 25, icon: '🎂', partType: 'cake', caliber: 2, heightMeters: 45, shotCount: 25 },
  { id: 'cake-02', name: 'Cake 49-Shot Fan', category: 'cakes_batteries', type: 'firework', color: '#FFD700', duration: 20, cost: 40, icon: '🎇', partType: 'cake', caliber: 2, heightMeters: 50, shotCount: 49 },
  { id: 'cake-03', name: 'Cake 100-Shot Finale', category: 'cakes_batteries', type: 'firework', color: '#FF1493', duration: 30, cost: 65, icon: '🏆', partType: 'cake', caliber: 1.5, heightMeters: 40, shotCount: 100 },
  { id: 'cake-04', name: 'Cake 16-Shot Brocade', category: 'cakes_batteries', type: 'firework', color: '#FFE4B5', duration: 12, cost: 22, icon: '🧁', partType: 'cake', caliber: 2, heightMeters: 45, shotCount: 16 },
  { id: 'cake-05', name: 'Multi-Break Battery', category: 'cakes_batteries', type: 'firework', color: '#9400D3', duration: 25, cost: 55, icon: '🔋', partType: 'cake', caliber: 3, heightMeters: 60, shotCount: 36 },

  // ── SFX (Efeitos Especiais) ───────────────────────────────
  { id: 'sfx-01', name: 'CO2 Jet Vertical', category: 'sfx', type: 'sfx', color: '#FFFFFF', duration: 3, cost: 15, icon: '💨', partType: 'sfx', heightMeters: 6 },
  { id: 'sfx-02', name: 'CO2 Cannon Horizontal', category: 'sfx', type: 'sfx', color: '#E0E0E0', duration: 2, cost: 20, icon: '🌬️', partType: 'sfx', heightMeters: 8 },
  { id: 'sfx-03', name: 'Cold Sparks Fountain', category: 'sfx', type: 'sfx', color: '#FFD700', duration: 10, cost: 12, icon: '✳️', partType: 'gerb', heightMeters: 4 },
  { id: 'sfx-04', name: 'Flame Projector Red', category: 'sfx', type: 'sfx', color: '#FF4500', duration: 3, cost: 25, icon: '🔥', partType: 'flame', heightMeters: 8 },
  { id: 'sfx-05', name: 'Flame Projector Blue', category: 'sfx', type: 'sfx', color: '#0088FF', duration: 3, cost: 28, icon: '🔵', partType: 'flame', heightMeters: 8 },
  { id: 'sfx-06', name: 'Confetti Cannon', category: 'sfx', type: 'sfx', color: '#FF69B4', duration: 2, cost: 8, icon: '🎊', partType: 'sfx', heightMeters: 8 },
  { id: 'sfx-07', name: 'Streamer Launcher', category: 'sfx', type: 'sfx', color: '#00FF88', duration: 3, cost: 10, icon: '🎉', partType: 'sfx', heightMeters: 10 },
  { id: 'sfx-08', name: 'Fog Machine Low', category: 'sfx', type: 'sfx', color: '#808080', duration: 30, cost: 5, icon: '🌫️', partType: 'sfx' },
  { id: 'sfx-09', name: 'Haze Machine', category: 'sfx', type: 'sfx', color: '#A0A0A0', duration: 60, cost: 3, icon: '☁️', partType: 'sfx' },
  { id: 'sfx-10', name: 'Snow Machine', category: 'sfx', type: 'sfx', color: '#F0F0FF', duration: 30, cost: 8, icon: '❄️', partType: 'sfx' },
  { id: 'sfx-11', name: 'Bubble Machine', category: 'sfx', type: 'sfx', color: '#87CEEB', duration: 30, cost: 4, icon: '🫧', partType: 'sfx' },
  { id: 'sfx-12', name: 'Spark Waterfall', category: 'sfx', type: 'sfx', color: '#FFD700', duration: 15, cost: 18, icon: '⚜️', partType: 'waterfall', heightMeters: 5 },
  { id: 'spark-01', name: 'Silver Spark Fountain', category: 'sfx', type: 'sfx', color: '#C0C0C0', duration: 3, cost: 8, icon: '✳️', partType: 'gerb', heightMeters: 3 },
  { id: 'spark-02', name: 'Gold Spark Jet', category: 'sfx', type: 'sfx', color: '#FFD700', duration: 4, cost: 10, icon: '⚜️', partType: 'gerb', heightMeters: 4 },

  // ── Lasers ────────────────────────────────────────────────
  { id: 'laser-01', name: 'Green Laser 5W', category: 'lasers', type: 'laser', color: '#00FF00', duration: 30, cost: 50, icon: '🟢', partType: 'laser', laserPattern: 'single' },
  { id: 'laser-02', name: 'Red Laser 3W', category: 'lasers', type: 'laser', color: '#FF0000', duration: 30, cost: 40, icon: '🔴', partType: 'laser', laserPattern: 'single' },
  { id: 'laser-03', name: 'Blue Laser 8W', category: 'lasers', type: 'laser', color: '#0044FF', duration: 30, cost: 60, icon: '🔵', partType: 'laser', laserPattern: 'single' },
  { id: 'laser-04', name: 'RGB Laser ILDA 20W', category: 'lasers', type: 'laser', color: '#FFFFFF', duration: 60, cost: 120, icon: '🌈', partType: 'laser', laserPattern: 'cone' },
  { id: 'laser-05', name: 'Laser Fan Array x8', category: 'lasers', type: 'laser', color: '#00FF88', duration: 30, cost: 80, icon: '🪭', partType: 'laser', laserPattern: 'fan' },
  { id: 'laser-06', name: 'Sky Laser 40W', category: 'lasers', type: 'laser', color: '#00FFFF', duration: 60, cost: 200, icon: '🏔️', partType: 'laser', laserPattern: 'single' },
  { id: 'laser-07', name: 'Laser Harp', category: 'lasers', type: 'laser', color: '#00FF00', duration: 30, cost: 90, icon: '🎵', partType: 'laser', laserPattern: 'harp' },
  { id: 'laser-08', name: 'Laser Tunnel', category: 'lasers', type: 'laser', color: '#FF00FF', duration: 20, cost: 70, icon: '🕳️', partType: 'laser', laserPattern: 'tunnel' },
  { id: 'laser-09', name: 'Laser Wave x12', category: 'lasers', type: 'laser', color: '#00FFFF', duration: 30, cost: 95, icon: '🌊', partType: 'laser', laserPattern: 'wave' },
  { id: 'laser-10', name: 'Laser Grid 4×4', category: 'lasers', type: 'laser', color: '#FF8800', duration: 30, cost: 110, icon: '📐', partType: 'laser', laserPattern: 'grid' },
  { id: 'laser-11', name: 'RGB Laser Wall 20W', category: 'lasers', type: 'laser', color: '#FFFFFF', duration: 60, cost: 150, icon: '🧱', partType: 'laser', laserPattern: 'harp', beamCount: 16 },
  { id: 'laser-12', name: 'Laser Vortex Cone', category: 'lasers', type: 'laser', color: '#00FF88', duration: 30, cost: 85, icon: '🌀', partType: 'laser', laserPattern: 'cone' },
  { id: 'laser-13', name: 'UV Laser 405nm', category: 'lasers', type: 'laser', color: '#8800FF', duration: 30, cost: 65, icon: '🟣', partType: 'laser', laserPattern: 'single' },
  { id: 'laser-14', name: 'Yellow Laser 577nm', category: 'lasers', type: 'laser', color: '#FFDD00', duration: 30, cost: 75, icon: '🟡', partType: 'laser', laserPattern: 'single' },

  // ── Iluminação ────────────────────────────────────────────
  { id: 'light-01', name: 'Moving Head Spot 300W', category: 'iluminacao', type: 'light', color: '#FFFFFF', duration: 60, cost: 30, icon: '🔦', partType: 'light', beamType: 'spot' },
  { id: 'light-02', name: 'Moving Head Wash 600W', category: 'iluminacao', type: 'light', color: '#FF8800', duration: 60, cost: 45, icon: '💡', partType: 'light', beamType: 'wash' },
  { id: 'light-03', name: 'Beam 230W Sharpy', category: 'iluminacao', type: 'light', color: '#FFFFFF', duration: 60, cost: 35, icon: '🌟', partType: 'light', beamType: 'beam' },
  { id: 'light-04', name: 'LED Par 18x10W RGBW', category: 'iluminacao', type: 'light', color: '#FF4488', duration: 60, cost: 8, icon: '🎨', partType: 'light', beamType: 'wash' },
  { id: 'light-05', name: 'Strobe 1500W DMX', category: 'iluminacao', type: 'light', color: '#FFFFFF', duration: 30, cost: 12, icon: '⚡', partType: 'strobe' },
  { id: 'light-06', name: 'LED Strip 5m RGBW', category: 'iluminacao', type: 'light', color: '#00FFFF', duration: 60, cost: 6, icon: '🌊', partType: 'light' },
  { id: 'light-07', name: 'Sky Searchlight 4kW', category: 'iluminacao', type: 'light', color: '#FFFFFF', duration: 60, cost: 80, icon: '🔭', partType: 'light', beamType: 'beam' },
  { id: 'light-08', name: 'Blinder 2x650W', category: 'iluminacao', type: 'light', color: '#FFF8DC', duration: 30, cost: 15, icon: '😎', partType: 'light', beamType: 'wash' },
  { id: 'light-09', name: 'LED Matrix Panel', category: 'iluminacao', type: 'light', color: '#FFFFFF', duration: 60, cost: 25, icon: '📺', partType: 'light' },
  { id: 'light-10', name: 'Follow Spot 1200W', category: 'iluminacao', type: 'light', color: '#FFFAF0', duration: 60, cost: 40, icon: '🎯', partType: 'light', beamType: 'spot' },

  // ── Drones ────────────────────────────────────────────────
  { id: 'drone-01', name: 'Single LED Point', category: 'drones', type: 'drone', color: '#00FFFF', duration: 10, cost: 0.5, icon: '💡', partType: 'drone' },
  { id: 'drone-02', name: 'RGB Cluster x4', category: 'drones', type: 'drone', color: '#FFFFFF', duration: 10, cost: 2, icon: '✨', partType: 'drone' },
  { id: 'drone-03', name: 'Strobe Unit', category: 'drones', type: 'drone', color: '#FFFFFF', duration: 5, cost: 1, icon: '⚡', partType: 'drone' },
  { id: 'drone-04', name: 'Pyro Drone (Spark)', category: 'drones', type: 'drone', color: '#FFD700', duration: 8, cost: 5, icon: '🎆', partType: 'drone' },
  { id: 'drone-05', name: 'Smoke Trail Drone', category: 'drones', type: 'drone', color: '#808080', duration: 15, cost: 4, icon: '💨', partType: 'drone' },
  { id: 'drone-06', name: 'Banner Drone', category: 'drones', type: 'drone', color: '#FF4500', duration: 30, cost: 8, icon: '🏳️', partType: 'drone' },

  // ── Formações de Drones ───────────────────────────────────
  { id: 'form-01', name: 'Heart Formation', category: 'formacoes', type: 'drone', color: '#FF69B4', duration: 15, cost: 50, icon: '❤️', partType: 'formation' },
  { id: 'form-02', name: 'Star Formation', category: 'formacoes', type: 'drone', color: '#FFD700', duration: 15, cost: 50, icon: '⭐', partType: 'formation' },
  { id: 'form-03', name: 'Wave Pattern', category: 'formacoes', type: 'drone', color: '#00BFFF', duration: 12, cost: 40, icon: '🌊', partType: 'formation' },
  { id: 'form-04', name: 'Spiral Ascent', category: 'formacoes', type: 'drone', color: '#FF4500', duration: 20, cost: 60, icon: '🌀', partType: 'formation' },
  { id: 'aring-01', name: 'Saturn Ring', category: 'formacoes', type: 'drone', color: '#FFD700', duration: 12, cost: 45, icon: '💍', partType: 'formation' },
  { id: 'aring-02', name: 'Neon Halo', category: 'formacoes', type: 'drone', color: '#00FFFF', duration: 10, cost: 35, icon: '⭕', partType: 'formation' },
  { id: 'form-05', name: 'DNA Helix', category: 'formacoes', type: 'drone', color: '#00FF88', duration: 18, cost: 55, icon: '🧬', partType: 'formation' },
  { id: 'form-06', name: 'Galaxy Spiral', category: 'formacoes', type: 'drone', color: '#9B30FF', duration: 20, cost: 65, icon: '🌌', partType: 'formation' },
  { id: 'form-07', name: 'Phoenix Wings', category: 'formacoes', type: 'drone', color: '#FF4500', duration: 20, cost: 70, icon: '🦅', partType: 'formation' },
  { id: 'form-08', name: 'Countdown 3-2-1', category: 'formacoes', type: 'drone', color: '#FFFFFF', duration: 12, cost: 40, icon: '🔟', partType: 'formation' },

  // ── Niagara-Inspired Effects (UE5 Particle Systems) ───────
  { id: 'niagara-01', name: 'Ns Blue Peony 5"', category: 'morteiros', type: 'firework', color: '#0066FF', duration: 3.5, cost: 28, icon: '🔵', partType: 'shell', caliber: 5, heightMeters: 100, prefire: 2.5, pattern: 'peony', safetyDistance: 140 },
  { id: 'niagara-02', name: 'Ns Gold Kamuro 6"', category: 'morteiros', type: 'firework', color: '#FFD700', duration: 5.0, cost: 38, icon: '🌟', partType: 'shell', caliber: 6, heightMeters: 120, prefire: 3.0, pattern: 'kamuro', safetyDistance: 175 },
  { id: 'niagara-03', name: 'Ns Pink Multi-Break 4"', category: 'morteiros', type: 'firework', color: '#FF69B4', duration: 3.0, cost: 32, icon: '💖', partType: 'shell', caliber: 4, heightMeters: 80, prefire: 2.0, pattern: 'crossette', safetyDistance: 100, numDevices: 3 },

  // ── Multi-Break Shells ────────────────────────────────────
  { id: 'mb-01', name: 'Multi-Break Red 4"', category: 'morteiros', type: 'firework', color: '#FF0000', duration: 4, cost: 28, icon: '💥', partType: 'shell', caliber: 4, heightMeters: 80, prefire: 2.0, pattern: 'multi_break', safetyDistance: 100 },
  { id: 'mb-02', name: 'Multi-Break Gold 6"', category: 'morteiros', type: 'firework', color: '#FFD700', duration: 6, cost: 48, icon: '💥', partType: 'shell', caliber: 6, heightMeters: 120, prefire: 3.0, pattern: 'multi_break', safetyDistance: 175 },
  { id: 'mb-03', name: 'Multi-Break Rainbow 8"', category: 'morteiros', type: 'firework', color: '#FF69B4', duration: 7, cost: 75, icon: '🌈', partType: 'shell', caliber: 8, heightMeters: 160, prefire: 4.0, pattern: 'multi_break', safetyDistance: 210 },

  // ── Time Rain ─────────────────────────────────────────────
  { id: 'tr-01', name: 'Time Rain Gold 4"', category: 'morteiros', type: 'firework', color: '#FFD700', duration: 5, cost: 25, icon: '🌧️', partType: 'shell', caliber: 4, heightMeters: 80, prefire: 2.0, pattern: 'time_rain', safetyDistance: 100 },
  { id: 'tr-02', name: 'Time Rain Silver 6"', category: 'morteiros', type: 'firework', color: '#C0C0C0', duration: 7, cost: 40, icon: '🌧️', partType: 'shell', caliber: 6, heightMeters: 120, prefire: 3.0, pattern: 'time_rain', safetyDistance: 175 },
  { id: 'tr-03', name: 'Time Rain Blue 8"', category: 'morteiros', type: 'firework', color: '#0088FF', duration: 9, cost: 65, icon: '💧', partType: 'shell', caliber: 8, heightMeters: 160, prefire: 4.0, pattern: 'time_rain', safetyDistance: 210 },

  // ── Girandola (Spinning Wheel) ────────────────────────────
  { id: 'gir-01', name: 'Girandola 3" Silver', category: 'ground_effects', type: 'firework', color: '#C0C0C0', duration: 8, cost: 20, icon: '🌀', partType: 'girandola', caliber: 3, heightMeters: 15, safetyDistance: 30 },
  { id: 'gir-02', name: 'Girandola 4" Gold', category: 'ground_effects', type: 'firework', color: '#FFD700', duration: 10, cost: 30, icon: '🌀', partType: 'girandola', caliber: 4, heightMeters: 25, safetyDistance: 40 },
  { id: 'gir-03', name: 'Girandola 5" Color', category: 'ground_effects', type: 'firework', color: '#FF4500', duration: 12, cost: 40, icon: '🎡', partType: 'girandola', caliber: 5, heightMeters: 35, safetyDistance: 50 },

  // ── Falling Leaves ────────────────────────────────────────
  { id: 'fl-01', name: 'Falling Leaves Gold 4"', category: 'morteiros', type: 'firework', color: '#FFD700', duration: 6, cost: 28, icon: '🍂', partType: 'shell', caliber: 4, heightMeters: 80, prefire: 2.0, pattern: 'falling_leaves', safetyDistance: 100 },
  { id: 'fl-02', name: 'Falling Leaves Red 6"', category: 'morteiros', type: 'firework', color: '#FF0000', duration: 8, cost: 45, icon: '🍂', partType: 'shell', caliber: 6, heightMeters: 120, prefire: 3.0, pattern: 'falling_leaves', safetyDistance: 175 },
  { id: 'fl-03', name: 'Falling Leaves Silver 8"', category: 'morteiros', type: 'firework', color: '#C0C0C0', duration: 10, cost: 70, icon: '🍃', partType: 'shell', caliber: 8, heightMeters: 160, prefire: 4.0, pattern: 'falling_leaves', safetyDistance: 210 },

  // ── Glitter ───────────────────────────────────────────────
  { id: 'gl-01', name: 'Glitter Gold 4"', category: 'morteiros', type: 'firework', color: '#FFD700', duration: 5, cost: 30, icon: '✨', partType: 'shell', caliber: 4, heightMeters: 80, prefire: 2.0, pattern: 'glitter', safetyDistance: 100 },
  { id: 'gl-02', name: 'Glitter Silver 6"', category: 'morteiros', type: 'firework', color: '#C0C0C0', duration: 7, cost: 48, icon: '✨', partType: 'shell', caliber: 6, heightMeters: 120, prefire: 3.0, pattern: 'glitter', safetyDistance: 175 },
  { id: 'gl-03', name: 'Glitter Rainbow 8"', category: 'morteiros', type: 'firework', color: '#FF69B4', duration: 8, cost: 72, icon: '💎', partType: 'shell', caliber: 8, heightMeters: 160, prefire: 4.0, pattern: 'glitter', safetyDistance: 210 },

  // ── Horsetail ─────────────────────────────────────────────
  { id: 'ht-01', name: 'Horsetail Gold 4"', category: 'morteiros', type: 'firework', color: '#FFD700', duration: 7, cost: 30, icon: '🐴', partType: 'shell', caliber: 4, heightMeters: 80, prefire: 2.0, pattern: 'horsetail', safetyDistance: 100 },
  { id: 'ht-02', name: 'Horsetail Silver 6"', category: 'morteiros', type: 'firework', color: '#C0C0C0', duration: 9, cost: 50, icon: '🐴', partType: 'shell', caliber: 6, heightMeters: 120, prefire: 3.0, pattern: 'horsetail', safetyDistance: 175 },
  { id: 'ht-03', name: 'Horsetail Gold 8"', category: 'morteiros', type: 'firework', color: '#FFD700', duration: 11, cost: 80, icon: '🐴', partType: 'shell', caliber: 8, heightMeters: 160, prefire: 4.0, pattern: 'horsetail', safetyDistance: 210 },

  // ── Brocade Crown ─────────────────────────────────────────
  { id: 'bc-01', name: 'Brocade Crown Gold 4"', category: 'morteiros', type: 'firework', color: '#FFD700', duration: 5, cost: 35, icon: '👑', partType: 'shell', caliber: 4, heightMeters: 80, prefire: 2.0, pattern: 'brocade_crown', safetyDistance: 100, hasPistil: true, pistilColor: '#FF0000' },
  { id: 'bc-02', name: 'Brocade Crown Silver 6"', category: 'morteiros', type: 'firework', color: '#C0C0C0', duration: 7, cost: 55, icon: '👑', partType: 'shell', caliber: 6, heightMeters: 120, prefire: 3.0, pattern: 'brocade_crown', safetyDistance: 175, hasPistil: true, pistilColor: '#00FF00' },
  { id: 'bc-03', name: 'Brocade Crown Gold 8"', category: 'morteiros', type: 'firework', color: '#FFD700', duration: 8, cost: 85, icon: '👑', partType: 'shell', caliber: 8, heightMeters: 160, prefire: 4.0, pattern: 'brocade_crown', safetyDistance: 210, hasPistil: true, pistilColor: '#FF69B4' },

  // ── Saturn Ring ────────────────────────────────────────────
  { id: 'sat-01', name: 'Saturn Ring Red 4"', category: 'morteiros', type: 'firework', color: '#FF0000', duration: 4, cost: 32, icon: '🪐', partType: 'shell', caliber: 4, heightMeters: 80, prefire: 2.0, pattern: 'saturn', safetyDistance: 100 },
  { id: 'sat-02', name: 'Saturn Ring Gold 6"', category: 'morteiros', type: 'firework', color: '#FFD700', duration: 5, cost: 52, icon: '🪐', partType: 'shell', caliber: 6, heightMeters: 120, prefire: 3.0, pattern: 'saturn', safetyDistance: 175 },
  { id: 'sat-03', name: 'Saturn Ring Blue 8"', category: 'morteiros', type: 'firework', color: '#0088FF', duration: 6, cost: 78, icon: '🪐', partType: 'shell', caliber: 8, heightMeters: 160, prefire: 4.0, pattern: 'saturn', safetyDistance: 210 },

  // ── Dahlia ─────────────────────────────────────────────────
  { id: 'dah-01', name: 'Dahlia Red 4"', category: 'morteiros', type: 'firework', color: '#FF0000', duration: 2, cost: 22, icon: '🌺', partType: 'shell', caliber: 4, heightMeters: 80, prefire: 2.0, pattern: 'dahlia', safetyDistance: 100 },
  { id: 'dah-02', name: 'Dahlia Purple 6"', category: 'morteiros', type: 'firework', color: '#9B30FF', duration: 3, cost: 40, icon: '🌺', partType: 'shell', caliber: 6, heightMeters: 120, prefire: 3.0, pattern: 'dahlia', safetyDistance: 175 },
  { id: 'dah-03', name: 'Dahlia Orange 8"', category: 'morteiros', type: 'firework', color: '#FF6600', duration: 3, cost: 65, icon: '🌺', partType: 'shell', caliber: 8, heightMeters: 160, prefire: 4.0, pattern: 'dahlia', safetyDistance: 210 },

  // ── Coconut Tree ───────────────────────────────────────────
  { id: 'coc-01', name: 'Coconut Tree Gold 4"', category: 'morteiros', type: 'firework', color: '#FFD700', duration: 6, cost: 28, icon: '🌴', partType: 'shell', caliber: 4, heightMeters: 80, prefire: 2.0, pattern: 'coconut_tree', safetyDistance: 100, impliesTrail: true, trailType: 'comet' },
  { id: 'coc-02', name: 'Coconut Tree Silver 6"', category: 'morteiros', type: 'firework', color: '#C0C0C0', duration: 8, cost: 48, icon: '🌴', partType: 'shell', caliber: 6, heightMeters: 120, prefire: 3.0, pattern: 'coconut_tree', safetyDistance: 175, impliesTrail: true, trailType: 'comet' },
  { id: 'coc-03', name: 'Coconut Tree Gold 8"', category: 'morteiros', type: 'firework', color: '#FFD700', duration: 10, cost: 75, icon: '🌴', partType: 'shell', caliber: 8, heightMeters: 160, prefire: 4.0, pattern: 'coconut_tree', safetyDistance: 210, impliesTrail: true, trailType: 'comet' },

  // ── Spider Web ─────────────────────────────────────────────
  { id: 'spw-01', name: 'Spider Web Green 4"', category: 'morteiros', type: 'firework', color: '#00FF7F', duration: 4, cost: 30, icon: '🕸️', partType: 'shell', caliber: 4, heightMeters: 80, prefire: 2.0, pattern: 'spider_web', safetyDistance: 100 },
  { id: 'spw-02', name: 'Spider Web Silver 6"', category: 'morteiros', type: 'firework', color: '#C0C0C0', duration: 5, cost: 50, icon: '🕸️', partType: 'shell', caliber: 6, heightMeters: 120, prefire: 3.0, pattern: 'spider_web', safetyDistance: 175 },
  { id: 'spw-03', name: 'Spider Web Gold 8"', category: 'morteiros', type: 'firework', color: '#FFD700', duration: 6, cost: 78, icon: '🕸️', partType: 'shell', caliber: 8, heightMeters: 160, prefire: 4.0, pattern: 'spider_web', safetyDistance: 210 },

  // ── Finale 3D Presets (.fwe) ───────────────────────────────
  // Renders provided by author; .fwe sources shipped under /finale-presets/.
  { id: 'fin-40-roman-candle', name: 'Roman Candle 40s (R/G)', category: 'finale_presets', type: 'firework', color: '#FF3B30', duration: 40, cost: 45, icon: '🕯️', partType: 'candle', caliber: 1, heightMeters: 30, prefire: 0.1, pattern: 'comet', shotCount: 40, safetyDistance: 50, thumbUrl: '/finale-presets/thumbs/40_roman_candle.png', finalePresetUrl: '/finale-presets/40_Roman_Candle.fwe' },
  { id: 'fin-41-cake-i', name: 'Cake — I-Shape (Gold Brocade)', category: 'finale_presets', type: 'firework', color: '#FFD27A', duration: 8, cost: 95, icon: '🎂', partType: 'cake', caliber: 1, heightMeters: 35, prefire: 0.1, pattern: 'kamuro', shotCount: 25, safetyDistance: 60, impliesTrail: true, trailType: 'comet', thumbUrl: '/finale-presets/thumbs/41_cake_i_shape.png', finalePresetUrl: '/finale-presets/41_Cake_I-Shape.fwe' },
  { id: 'fin-42-cake-zv', name: 'Cake — Z/V-Shape (Gold + Magenta)', category: 'finale_presets', type: 'firework', color: '#FF00C8', duration: 12, cost: 140, icon: '🎂', partType: 'cake', caliber: 1, heightMeters: 40, prefire: 0.1, pattern: 'fan', shotCount: 36, safetyDistance: 70, firingPattern: 'z_v_shape', thumbUrl: '/finale-presets/thumbs/42_cake_zv_shape.png', finalePresetUrl: '/finale-presets/42_Cake_Z-Shape_V-Shape.fwe' },
  { id: 'fin-43-single-row', name: 'Single Row — Gold Gerb Fan', category: 'finale_presets', type: 'firework', color: '#FFE2AE', duration: 6, cost: 80, icon: '⛲', partType: 'gerb', caliber: 1, heightMeters: 8, prefire: 0.05, pattern: 'fan', numDevices: 9, safetyDistance: 25, thumbUrl: '/finale-presets/thumbs/43_single_row.png', finalePresetUrl: '/finale-presets/43_Single_Row.fwe' },
  { id: 'fin-44-lancework', name: 'Lancework — "FX SIM"', category: 'finale_presets', type: 'sfx', color: '#FFD700', duration: 20, cost: 60, icon: '🅵', partType: 'set_piece', heightMeters: 6, prefire: 0, pattern: 'lancework', safetyDistance: 15, thumbUrl: '/finale-presets/thumbs/44_lancework.png', finalePresetUrl: '/finale-presets/44_Lancework.fwe' },
  { id: 'fin-11-horsetail', name: 'Horsetail — Gold (short, thin)', category: 'finale_presets', type: 'firework', color: '#FFE2AE', duration: 5, cost: 32, icon: '🐴', partType: 'shell', caliber: 4, heightMeters: 80, prefire: 2.0, pattern: 'willow', safetyDistance: 100, impliesTrail: true, trailType: 'comet', thumbUrl: '/finale-presets/thumbs/11_horsetail.png', finalePresetUrl: '/finale-presets/11_Horsetail.fwe' },
  { id: 'fin-12-sky-mine', name: 'Sky Mine — Red Comets', category: 'finale_presets', type: 'firework', color: '#FF1A1A', duration: 4, cost: 28, icon: '⛏️', partType: 'mine', caliber: 3, heightMeters: 40, prefire: 0.2, pattern: 'comet', safetyDistance: 60, impliesTrail: true, trailType: 'comet', thumbUrl: '/finale-presets/thumbs/12_sky_mine.png', finalePresetUrl: '/finale-presets/12_Sky_Mine.fwe' },
  { id: 'fin-13-falling-leaves', name: 'Falling Leaves — Blue', category: 'finale_presets', type: 'firework', color: '#3F7BFF', duration: 9, cost: 30, icon: '🍃', partType: 'shell', caliber: 4, heightMeters: 80, prefire: 2.0, pattern: 'falling_leaves', safetyDistance: 100, thumbUrl: '/finale-presets/thumbs/13_falling_leaves.png', finalePresetUrl: '/finale-presets/13_Falling_Leaves.fwe' },
  { id: 'fin-14-titanium-salut', name: 'Titanium Salut', category: 'finale_presets', type: 'firework', color: '#F5F5F5', duration: 1.2, cost: 22, icon: '💥', partType: 'shell', caliber: 4, heightMeters: 80, prefire: 2.0, pattern: 'salute', safetyDistance: 110, thumbUrl: '/finale-presets/thumbs/14_titanium_salut.png', finalePresetUrl: '/finale-presets/14_Titanium_Salut.fwe' },
  { id: 'fin-15-pattern-half-half', name: 'Pattern Shell — Half/Half (Green/Red)', category: 'finale_presets', type: 'firework', color: '#00E676', duration: 2.3, cost: 42, icon: '☯️', partType: 'shell', caliber: 5, heightMeters: 100, prefire: 2.5, pattern: 'peony', secondaryColor: '#FF5252', colorTransition: 'half_half', safetyDistance: 140, finalePresetUrl: '/finale-presets/15_Pattern_Shell_Half_Half.fwe' },
  { id: 'fin-27-multibreak', name: 'Multibreak Shell — Brocade + Purple', category: 'finale_presets', type: 'firework', color: '#A24BFF', duration: 6, cost: 75, icon: '🎆', partType: 'shell', caliber: 6, heightMeters: 120, prefire: 3.0, pattern: 'multibreak', secondaryColor: '#FFE2AE', safetyDistance: 175, impliesTrail: true, trailType: 'brocade', thumbUrl: '/finale-presets/thumbs/27_multibreak.png', finalePresetUrl: '/finale-presets/27_Multibreak_Shell.fwe' },
  { id: 'fin-28-dragon-egg', name: 'Dragon Egg — Crackling Cluster', category: 'finale_presets', type: 'firework', color: '#FFFFFF', duration: 4.5, cost: 58, icon: '🥚', partType: 'shell', caliber: 5, heightMeters: 100, prefire: 2.5, pattern: 'crossette', safetyDistance: 140, thumbUrl: '/finale-presets/thumbs/28_dragon_egg.png', finalePresetUrl: '/finale-presets/28_Dragon_Egg.fwe' },
  { id: 'fin-29-shell-of-shells', name: 'Shell of Shells — RGB Sub-Bursts', category: 'finale_presets', type: 'firework', color: '#FF1744', duration: 5.5, cost: 110, icon: '🎇', partType: 'shell', caliber: 8, heightMeters: 160, prefire: 4.0, pattern: 'multibreak', secondaryColor: '#00E676', safetyDistance: 210, thumbUrl: '/finale-presets/thumbs/29_shell_of_shells.png', finalePresetUrl: '/finale-presets/29_Shell_of_Shells.fwe' },
  { id: 'fin-30-warimono', name: 'Warimono — Yellow/Purple Sphere', category: 'finale_presets', type: 'firework', color: '#FFD600', duration: 3.4, cost: 88, icon: '🟣', partType: 'shell', caliber: 8, heightMeters: 160, prefire: 4.0, pattern: 'peony', secondaryColor: '#7B1FA2', colorTransition: 'shift', safetyDistance: 210, thumbUrl: '/finale-presets/thumbs/30_warimono.png', finalePresetUrl: '/finale-presets/30_Warimono.fwe' },
  { id: 'fin-31-hanabi', name: 'Hanabi — Silver Brocade Crown', category: 'finale_presets', type: 'firework', color: '#FFE2AE', duration: 6, cost: 70, icon: '🎆', partType: 'shell', caliber: 6, heightMeters: 120, prefire: 3.0, pattern: 'kamuro', safetyDistance: 175, impliesTrail: true, trailType: 'brocade', thumbUrl: '/finale-presets/thumbs/31_hanabi.png', finalePresetUrl: '/finale-presets/31_Hanabi.fwe' },
  // ── Fontes (water fountains with underwater LED) ─────────────
  ...FOUNTAIN_EFFECTS,
];
