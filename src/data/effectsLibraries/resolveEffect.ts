/**
 * resolveEffect — canonical unified Effect lookup across all 5 sources.
 *
 * Precedence (first-wins): curated EFFECT_LIBRARY > FWsim builtin > FWE Mine
 * catalog > Standard Effects > Finale parts > Finale shell presets. Memoised
 * singleton Map.
 *
 * Also exposes `resolveEffectLedAccurate(id)` which quantizes color/secondaryColor
 * to the VDL palette so renderer matches LED behavior.
 */

import type { Effect } from '@/data/effectLibrary';
import { EFFECT_LIBRARY } from '@/data/effectLibrary';
import { FWSIM_BUILTIN_EFFECTS } from '@/data/fwsimBuiltinPresets';
import { FWE_MINE_EFFECTS } from '@/data/fweMineCatalog';
import { getStandardEffects } from '@/data/standardEffectsCatalog';
import { getFinaleEffects } from './registry';
import { FINALE_SHELL_PRESET_EFFECTS } from '@/data/finaleShellPresetEffects';
import { rgbToNearestVdl } from '@/lib/vdlQuantizer';

let _byId: Map<string, Effect> | null = null;
let _ledCache: Map<string, Effect> | null = null;
/** User-owned effects (e.g. "Meus equipamentos"), resolved before any catalog. */
let _runtime: Map<string, Effect> = new Map();

/** Replace the user-owned runtime effects (ids must be unique, e.g. `eq-…`). */
export function setRuntimeEffects(list: readonly Effect[]): void {
  _runtime = new Map(list.filter((e) => e && e.id).map((e) => [e.id, e]));
  _ledCache = null;
}

export function getRuntimeEffects(): Effect[] {
  return Array.from(_runtime.values());
}

function buildIndex(): Map<string, Effect> {
  const map = new Map<string, Effect>();
  const sources: Effect[][] = [
    EFFECT_LIBRARY,
    FWSIM_BUILTIN_EFFECTS,
    FWE_MINE_EFFECTS,
    getStandardEffects(),
    getFinaleEffects(),
    // Finale shell presets listed in the library: cues made from them must resolve too.
    FINALE_SHELL_PRESET_EFFECTS,
  ];
  for (const list of sources) {
    for (const e of list) {
      if (!e || !e.id) continue;
      if (!map.has(e.id)) map.set(e.id, e);
    }
  }
  return map;
}

function index(): Map<string, Effect> {
  if (!_byId) _byId = buildIndex();
  return _byId;
}

export function findEffectById(id: string | undefined | null): Effect | undefined {
  if (!id) return undefined;
  return _runtime.get(id) ?? index().get(id);
}

export function getAllEffects(): Effect[] {
  return [..._runtime.values(), ...index().values()];
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  if (!hex) return null;
  const h = hex.trim().replace(/^#/, '');
  if (h.length !== 6) return null;
  const n = parseInt(h, 16);
  if (Number.isNaN(n)) return null;
  return { r: (n >> 16) & 0xff, g: (n >> 8) & 0xff, b: n & 0xff };
}

export function ledAccurateColor(hex: string): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  const m = rgbToNearestVdl(rgb.r, rgb.g, rgb.b);
  return m?.hex ?? hex;
}

export function resolveEffectLedAccurate(id: string | undefined | null): Effect | undefined {
  const base = findEffectById(id);
  if (!base) return undefined;
  if (!_ledCache) _ledCache = new Map();
  const cached = _ledCache.get(base.id);
  if (cached) return cached;
  const next: Effect = { ...base };
  if (base.color) next.color = ledAccurateColor(base.color);
  const sec = (base as any).secondaryColor as string | undefined;
  if (sec) (next as any).secondaryColor = ledAccurateColor(sec);
  _ledCache.set(base.id, next);
  return next;
}

/** Test-only: drops memoised caches. */
export function __resetResolveEffectCache(): void {
  _byId = null;
  _ledCache = null;
}
