/**
 * registry — lazy single-source-of-truth for the imported Finale parts.
 *
 * The 527-part bundle (~280 KB JSON) is statically imported via Vite, so it
 * lives in its own chunk and is only fetched when this module is touched.
 *
 * Public API:
 *   - getFinaleParts():        FinalePart[]   (raw rows)
 *   - getFinaleEffects():      Effect[]       (Effect-shaped, memoised)
 *   - getFinaleSummary():      counts per library
 *   - findFinalePart(id):      reverse lookup by Effect.id
 */

import type { Effect } from '@/data/effectLibrary';
import { EFFECT_LIBRARY } from '@/data/effectLibrary';
import { FWSIM_BUILTIN_EFFECTS } from '@/data/fwsimBuiltinPresets';
import { FWE_MINE_EFFECTS } from '@/data/fweMineCatalog';
import { getStandardEffects } from '@/data/standardEffectsCatalog';
import bundleJson from './generated/finaleLibrariesParts.json';
import type { FinaleLibrariesBundle, FinalePart, FinaleLibraryId } from './types';
import { finalePartToEffect, finalePartToEffectId } from './finalePartToEffect';
import { effectFingerprint } from './effectFingerprint';

export type EffectManufacturer =
  | 'Curated'
  | 'FWsim'
  | 'Showven'
  | 'Lidu'
  | 'Magic'
  | 'Winda'
  | 'Amazon Fireworks'
  | 'Finale 3D'
  | 'Other';

export interface MergedEffectEntry {
  effect: Effect;
  manufacturer: EffectManufacturer;
  /** Provenance claim — see src/lib/claims.ts when available. */
  claim: 'validated' | 'pilot' | 'marketing_hypothesis';
  /** Effect ids that collapsed into this entry under the same fingerprint. */
  aliases: string[];
  fingerprint: string;
}

export interface MergedEffectsCatalog {
  entries: MergedEffectEntry[];
  totalRaw: number;
  byManufacturer: Record<EffectManufacturer, number>;
}

const BUNDLE = bundleJson as unknown as FinaleLibrariesBundle;

let _effectsCache: Effect[] | null = null;
let _byEffectId: Map<string, FinalePart> | null = null;

export function getFinaleParts(): FinalePart[] {
  return BUNDLE.parts;
}

export function getFinaleSummary(): Record<FinaleLibraryId, number> {
  return BUNDLE.summary;
}

export function getFinaleEffects(): Effect[] {
  if (_effectsCache) return _effectsCache;
  _effectsCache = BUNDLE.parts.map(finalePartToEffect);
  return _effectsCache;
}

// Separate memoised cache for the namespaced-id variant (slug:partNumber).
let _importedEffectsCache: Effect[] | null = null;

/**
 * Returns 527 Effect objects with namespaced ids in the form `${slug}:${partNumber}`.
 * Memoised — returns the same array reference on subsequent calls.
 */
export function buildImportedEffects(): Effect[] {
  if (_importedEffectsCache) return _importedEffectsCache;
  _importedEffectsCache = BUNDLE.parts.map((p) => ({
    ...finalePartToEffect(p),
    id: `${p.libraryId}:${p.partNumber}`,
  }));
  return _importedEffectsCache;
}

export function findFinalePartByEffectId(id: string): FinalePart | undefined {
  if (!_byEffectId) {
    _byEffectId = new Map();
    for (const p of BUNDLE.parts) _byEffectId.set(finalePartToEffectId(p), p);
  }
  return _byEffectId.get(id);
}

// ── Manufacturer detection ───────────────────────────────────────────
const MANUFACTURER_PRIORITY: EffectManufacturer[] = [
  'Curated', 'FWsim', 'Showven', 'Lidu', 'Magic', 'Winda', 'Amazon Fireworks', 'Finale 3D', 'Other',
];

function manufacturerOf(e: Effect, source: 'curated' | 'fwsim' | 'finale' | 'standard-effects'): EffectManufacturer {
  if (source === 'curated') return 'Curated';
  if (source === 'fwsim') return 'FWsim';
  if (source === 'standard-effects') return 'FWsim';
  // finale parts: id is "fl-<libId>-..."
  if (e.id.startsWith('fl-showven-')) return 'Showven';
  if (e.id.startsWith('fl-lidu-')) return 'Lidu';
  if (e.id.startsWith('fl-magic-')) return 'Magic';
  if (e.id.startsWith('fl-winda-')) return 'Winda';
  if (e.id.startsWith('fl-amazon-')) return 'Amazon Fireworks';
  if (e.id.startsWith('fl-finale-')) return 'Finale 3D';
  return 'Other';
}

function claimFor(m: EffectManufacturer): 'validated' | 'pilot' | 'marketing_hypothesis' {
  // Curated catalog is hand-validated; vendor imports are pilot until field-tested.
  return m === 'Curated' ? 'validated' : 'pilot';
}

let _mergedCache: MergedEffectsCatalog | null = null;

/**
 * Returns the deduplicated, manufacturer-tagged effects catalog. Curated
 * EFFECT_LIBRARY wins on fingerprint collision; FWsim and Finale parts that
 * map to the same fingerprint are recorded as `aliases` of the winner.
 */
export function getMergedEffectsCatalog(): MergedEffectsCatalog {
  if (_mergedCache) return _mergedCache;

  const sources: ReadonlyArray<{ src: 'curated' | 'fwsim' | 'finale' | 'standard-effects'; list: Effect[] }> = [
    { src: 'curated', list: EFFECT_LIBRARY },
    { src: 'fwsim', list: FWSIM_BUILTIN_EFFECTS },
    { src: 'fwsim', list: FWE_MINE_EFFECTS },
    { src: 'standard-effects', list: getStandardEffects() },
    { src: 'finale', list: getFinaleEffects() },
  ];

  let totalRaw = 0;
  const byFp = new Map<string, MergedEffectEntry>();
  const byManufacturer: Record<EffectManufacturer, number> = {
    Curated: 0, FWsim: 0, Showven: 0, Lidu: 0, Magic: 0, Winda: 0,
    'Amazon Fireworks': 0, 'Finale 3D': 0, Other: 0,
  };

  for (const { src, list } of sources) {
    for (const effect of list) {
      totalRaw++;
      const fp = effectFingerprint(effect);
      const existing = byFp.get(fp);
      if (existing) {
        if (!existing.aliases.includes(effect.id)) existing.aliases.push(effect.id);
        continue;
      }
      const manufacturer = manufacturerOf(effect, src);
      byManufacturer[manufacturer]++;
      byFp.set(fp, {
        effect, manufacturer, claim: claimFor(manufacturer),
        aliases: [], fingerprint: fp,
      });
    }
  }

  _mergedCache = {
    entries: Array.from(byFp.values()),
    totalRaw,
    byManufacturer,
  };
  return _mergedCache;
}

void MANUFACTURER_PRIORITY;

export const FINALE_LIBRARIES_META = {
  version: BUNDLE.version,
  generatedAt: BUNDLE.generatedAt,
  total: BUNDLE.parts.length,
  summary: BUNDLE.summary,
} as const;

// ── Public registry API ────────────────────────────────────────────────

/** Human-readable manufacturer names keyed by library slug. */
const MANUFACTURER_BY_SLUG: Record<FinaleLibraryId, string> = {
  showven: 'Showven',
  lidu:    'Lidu',
  magic:   'Magic Fireworks',
  winda:   'Winda',
  amazon:  'Amazon Fireworks',
  finale:  'Finale 3D',
};

/** Per-manufacturer summary entry. */
export interface FinaleLibrarySummaryEntry {
  slug: FinaleLibraryId;
  manufacturer: string;
  count: number;
}

/** Top-level registry summary for UI/diagnostics. */
export interface RegistrySummary {
  totalLibraries: number;
  totalParts: number;
  byManufacturer: FinaleLibrarySummaryEntry[];
}

export function getRegistrySummary(): RegistrySummary {
  const slugs = Object.keys(BUNDLE.summary) as FinaleLibraryId[];
  return {
    totalLibraries: slugs.length,
    totalParts: BUNDLE.parts.length,
    byManufacturer: slugs.map((slug) => ({
      slug,
      manufacturer: MANUFACTURER_BY_SLUG[slug] ?? slug,
      count: BUNDLE.summary[slug],
    })),
  };
}

/** View of a single manufacturer library with its full parts list. */
export interface FinaleLibraryView {
  slug: FinaleLibraryId;
  manufacturer: string;
  parts: FinalePart[];
}

// Lazy index: slug → parts[]
let _partsBySlug: Map<FinaleLibraryId, FinalePart[]> | null = null;
function _getPartsBySlug(): Map<FinaleLibraryId, FinalePart[]> {
  if (_partsBySlug) return _partsBySlug;
  _partsBySlug = new Map();
  for (const p of BUNDLE.parts) {
    const arr = _partsBySlug.get(p.libraryId) ?? [];
    arr.push(p);
    _partsBySlug.set(p.libraryId, arr);
  }
  return _partsBySlug;
}

export function listFinaleLibraries(): FinaleLibraryView[] {
  const slugs = Object.keys(BUNDLE.summary) as FinaleLibraryId[];
  const map = _getPartsBySlug();
  return slugs.map((slug) => ({
    slug,
    manufacturer: MANUFACTURER_BY_SLUG[slug] ?? slug,
    parts: map.get(slug) ?? [],
  }));
}

export function getFinaleLibrary(slug: string): FinaleLibraryView | undefined {
  const map = _getPartsBySlug();
  const parts = map.get(slug as FinaleLibraryId);
  if (!parts) return undefined;
  return {
    slug: slug as FinaleLibraryId,
    manufacturer: MANUFACTURER_BY_SLUG[slug as FinaleLibraryId] ?? slug,
    parts,
  };
}

// Lazy index: "slug:partNumber" → FinalePart
let _bySlugAndPart: Map<string, FinalePart> | null = null;
function _getBySlugAndPart(): Map<string, FinalePart> {
  if (_bySlugAndPart) return _bySlugAndPart;
  _bySlugAndPart = new Map();
  for (const p of BUNDLE.parts) {
    _bySlugAndPart.set(`${p.libraryId}:${p.partNumber}`, p);
  }
  return _bySlugAndPart;
}

/** Look up a part by its namespaced id (e.g. `"showven:SHV0901"`). */
export function getFinalePart(id: string): FinalePart | undefined {
  return _getBySlugAndPart().get(id);
}

export interface SearchResult {
  part: FinalePart;
  lib: FinaleLibraryView;
}

/**
 * Filter parts by manufacturer name and/or free-text query.
 * Each result carries a `lib` reference to the owning library view.
 */
export function searchFinaleParts(opts: {
  manufacturers?: string[];
  query?: string;
  partTypes?: string[];
  limit?: number;
}): SearchResult[] {
  const libs = listFinaleLibraries();
  const results: SearchResult[] = [];
  for (const lib of libs) {
    if (opts.manufacturers && !opts.manufacturers.includes(lib.manufacturer)) continue;
    for (const part of lib.parts) {
      if (opts.partTypes && opts.partTypes.length > 0) {
        if (!opts.partTypes.includes(part.category ?? '')) continue;
      }
      if (opts.query) {
        const q = opts.query.toLowerCase();
        const haystack = [
          part.description ?? '',
          part.color ?? '',
          part.partNumber,
          part.vdl ?? '',
          part.category ?? '',
        ].join(' ').toLowerCase();
        if (!haystack.includes(q)) continue;
      }
      results.push({ part, lib });
      if (opts.limit && results.length >= opts.limit) return results;
    }
  }
  return results;
}
