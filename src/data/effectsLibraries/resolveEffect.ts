/**
 * resolveEffect — canonical unified Effect lookup across all 5 sources.
 *
 * Precedence (first-wins): curated EFFECT_LIBRARY > FWsim builtin > FWE Mine
 * catalog > Standard Effects > Finale parts. Memoised singleton Map.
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
import { hexToRenderHex } from '@/lib/vdlColorPipeline';

let _byId: Map<string, Effect> | null = null;
let _ledCache: Map<string, Effect> | null = null;

function buildIndex(): Map<string, Effect> {
  const map = new Map<string, Effect>();
  const sources: Effect[][] = [
    EFFECT_LIBRARY,
    FWSIM_BUILTIN_EFFECTS,
    FWE_MINE_EFFECTS,
    getStandardEffects(),
    getFinaleEffects(),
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
  return index().get(id);
}

/** Alias for findEffectById — preferred name in test contracts. */
export const resolveEffectRaw = findEffectById;

export function getAllEffects(): Effect[] {
  return Array.from(index().values());
}

/**
 * Map any hex color (or fallback) through the VDL render pipeline so the
 * editor color matches what a real LED/drone will actually display.
 *
 * @param hex     - Primary hex string (e.g. '#ff0000')
 * @param fallback - Used when `hex` is undefined/null
 */
export function ledAccurateColor(hex?: string, fallback?: string): string {
  const h = hex ?? fallback;
  if (!h) return '#000000';
  return hexToRenderHex(h);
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

/** Test-only alias (single-underscore convention). */
export const _resetResolveEffectCache = __resetResolveEffectCache;
