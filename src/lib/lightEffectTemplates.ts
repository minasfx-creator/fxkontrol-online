/**
 * ─── Light Effect Templates ─────────────────────────────────────
 * Curated one-click lighting/effects packs for drone choreography.
 * Each template returns a set of LightEffect objects that can be
 * spliced into the current program at a chosen time offset.
 *
 * Templates are pure data producers (no side effects); the UI is
 * responsible for insertion, undo, and persistence.
 */

import type { LightEffect } from './lightProgramEngine';

export type TemplateCategory =
  | 'reveal'
  | 'ambient'
  | 'accent'
  | 'transition'
  | 'finale'
  | 'holiday';

export interface LightEffectTemplate {
  id: string;
  name: string;
  description: string;
  category: TemplateCategory;
  emoji: string;
  /** Suggested total duration in seconds (informational). */
  duration: number;
  /** Palette preview (hex) — first entry is primary. */
  palette: string[];
  /** Produces the effects timeline starting at `t0`. */
  build: (t0: number) => Omit<LightEffect, 'id'>[];
}

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export const CATEGORY_LABEL: Record<TemplateCategory, string> = {
  reveal: 'Reveal',
  ambient: 'Ambient',
  accent: 'Accent',
  transition: 'Transition',
  finale: 'Finale',
  holiday: 'Holiday',
};

export const LIGHT_EFFECT_TEMPLATES: LightEffectTemplate[] = [
  {
    id: 'tpl-sunrise-reveal',
    name: 'Sunrise Reveal',
    description: 'Amber gradient breathe up to warm white — perfect for logo entrance.',
    category: 'reveal',
    emoji: '🌅',
    duration: 8,
    palette: ['#FF6A00', '#FFB84D', '#FFF3D6'],
    build: (t0) => [
      { name: 'Sunrise gradient', type: 'gradient', startTime: t0, duration: 6, color: '#FF6A00', endColor: '#FFF3D6', speed: 1, intensity: 1, params: {} },
      { name: 'Warm breathe',    type: 'breathe',  startTime: t0 + 6, duration: 2, color: '#FFB84D', speed: 0.5, intensity: 0.9, params: {} },
    ],
  },
  {
    id: 'tpl-aurora-ambient',
    name: 'Aurora Ambient',
    description: 'Slow cyan/violet breathe with subtle chase — cinematic hold.',
    category: 'ambient',
    emoji: '🌌',
    duration: 12,
    palette: ['#00E7FF', '#7A5CFF', '#04122A'],
    build: (t0) => [
      { name: 'Aurora breathe', type: 'breathe', startTime: t0, duration: 12, color: '#00E7FF', speed: 0.3, intensity: 0.85, params: {} },
      { name: 'Violet chase',   type: 'chase',   startTime: t0, duration: 12, color: '#7A5CFF', speed: 0.6, intensity: 0.55, params: {} },
    ],
  },
  {
    id: 'tpl-rainbow-sweep',
    name: 'Rainbow Sweep',
    description: 'Full hue cycle rolling across the fleet.',
    category: 'accent',
    emoji: '🌈',
    duration: 10,
    palette: ['#FF0000', '#FFFF00', '#00FF88', '#00AAFF', '#AA00FF'],
    build: (t0) => [
      { name: 'Rainbow sweep', type: 'rainbow', startTime: t0, duration: 10, color: '#FF0000', speed: 1.2, intensity: 1, params: {} },
    ],
  },
  {
    id: 'tpl-comet-chase',
    name: 'Comet Chase',
    description: 'Bright cyan chase over dim base — evokes moving comet trails.',
    category: 'accent',
    emoji: '☄️',
    duration: 6,
    palette: ['#00FFFF', '#0033AA'],
    build: (t0) => [
      { name: 'Base blue',    type: 'solid', startTime: t0, duration: 6, color: '#0033AA', speed: 1, intensity: 0.35, params: {} },
      { name: 'Comet chase',  type: 'chase', startTime: t0, duration: 6, color: '#00FFFF', speed: 2.5, intensity: 1, params: {} },
    ],
  },
  {
    id: 'tpl-heartbeat',
    name: 'Heartbeat',
    description: 'Double pulse red — dramatic emotional beat.',
    category: 'accent',
    emoji: '💗',
    duration: 6,
    palette: ['#FF1744', '#3A0009'],
    build: (t0) => [
      { name: 'Heart base',   type: 'solid', startTime: t0, duration: 6, color: '#3A0009', speed: 1, intensity: 0.4, params: {} },
      { name: 'Heart pulse',  type: 'pulse', startTime: t0, duration: 6, color: '#FF1744', speed: 1.6, intensity: 1, params: {} },
    ],
  },
  {
    id: 'tpl-crossfade-cool-warm',
    name: 'Crossfade Cool→Warm',
    description: 'Smooth global gradient from icy blue into golden amber.',
    category: 'transition',
    emoji: '🎚️',
    duration: 5,
    palette: ['#66E0FF', '#FFB84D'],
    build: (t0) => [
      { name: 'Cool→warm', type: 'gradient', startTime: t0, duration: 5, color: '#66E0FF', endColor: '#FFB84D', speed: 1, intensity: 1, params: {} },
    ],
  },
  {
    id: 'tpl-strobe-burst',
    name: 'Strobe Burst',
    description: 'Short white strobe accent — use sparingly on peaks.',
    category: 'accent',
    emoji: '⚡',
    duration: 1.5,
    palette: ['#FFFFFF'],
    build: (t0) => [
      { name: 'White strobe', type: 'strobe', startTime: t0, duration: 1.5, color: '#FFFFFF', speed: 1, intensity: 1, params: { frequency: 12 } },
    ],
  },
  {
    id: 'tpl-sparkle-hold',
    name: 'Sparkle Hold',
    description: 'Random twinkle over a soft indigo base — great during holds.',
    category: 'ambient',
    emoji: '✨',
    duration: 10,
    palette: ['#1B1F5C', '#FFFFFF'],
    build: (t0) => [
      { name: 'Indigo base', type: 'solid',   startTime: t0, duration: 10, color: '#1B1F5C', speed: 1, intensity: 0.55, params: {} },
      { name: 'Sparkle',     type: 'sparkle', startTime: t0, duration: 10, color: '#FFFFFF', speed: 3, intensity: 0.85, params: {} },
    ],
  },
  {
    id: 'tpl-finale-rgb',
    name: 'RGB Finale',
    description: 'Rainbow + strobe + pulse stacked — grand finale energy.',
    category: 'finale',
    emoji: '🎆',
    duration: 12,
    palette: ['#FF0055', '#00E7FF', '#FFEE00'],
    build: (t0) => [
      { name: 'Rainbow bed',   type: 'rainbow', startTime: t0, duration: 12, color: '#FF0055', speed: 1.5, intensity: 1, params: {} },
      { name: 'Gold pulse',    type: 'pulse',   startTime: t0 + 2, duration: 8, color: '#FFEE00', speed: 2, intensity: 0.8, params: {} },
      { name: 'Finale strobe', type: 'strobe',  startTime: t0 + 10, duration: 2, color: '#FFFFFF', speed: 1, intensity: 1, params: { frequency: 18 } },
    ],
  },
  {
    id: 'tpl-holiday-red-green',
    name: 'Holiday Red & Green',
    description: 'Alternating red/green chase — festive seasonal look.',
    category: 'holiday',
    emoji: '🎄',
    duration: 10,
    palette: ['#FF1E1E', '#22C55E'],
    build: (t0) => [
      { name: 'Red base',    type: 'solid', startTime: t0, duration: 10, color: '#FF1E1E', speed: 1, intensity: 0.6, params: {} },
      { name: 'Green chase', type: 'chase', startTime: t0, duration: 10, color: '#22C55E', speed: 1.4, intensity: 0.9, params: {} },
    ],
  },
  {
    id: 'tpl-patriotic-wave',
    name: 'Patriotic Wave',
    description: 'Blue → white → red gradient sweeps for national holidays.',
    category: 'holiday',
    emoji: '🎌',
    duration: 9,
    palette: ['#0033A0', '#FFFFFF', '#D6001C'],
    build: (t0) => [
      { name: 'Blue → white', type: 'gradient', startTime: t0,     duration: 4.5, color: '#0033A0', endColor: '#FFFFFF', speed: 1, intensity: 1, params: {} },
      { name: 'White → red',  type: 'gradient', startTime: t0 + 4.5, duration: 4.5, color: '#FFFFFF', endColor: '#D6001C', speed: 1, intensity: 1, params: {} },
    ],
  },
];

/** Instantiate template effects with fresh ids. */
export function instantiateTemplate(tpl: LightEffectTemplate, t0: number): LightEffect[] {
  return tpl.build(t0).map((e) => ({ ...e, id: `le-${uid()}` }));
}

/** Group templates by category for menus. */
export function templatesByCategory(): Record<TemplateCategory, LightEffectTemplate[]> {
  const out = {} as Record<TemplateCategory, LightEffectTemplate[]>;
  for (const tpl of LIGHT_EFFECT_TEMPLATES) {
    (out[tpl.category] ||= []).push(tpl);
  }
  return out;
}
