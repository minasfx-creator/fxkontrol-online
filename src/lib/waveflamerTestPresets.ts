/**
 * waveflamerTestPresets — presets persistentes por perfil Showven/Waveflamer
 * para o modo Testar Fixture. CRUD + built-ins + clamps de segurança.
 *
 * Escopo: bench-only. Nenhum preset pode ultrapassar FIXTURE_TEST_LIMITS.
 * Storage: localStorage `fxk.waveflamer.testPresets.v2`.
 */
import { FIXTURE_TEST_LIMITS } from './showvenDmxProfiles';

export interface WaveflamerTestParams {
  maxIntensity: number;
  pulseCount: number;
  pulseOnMs: number;
  pulseOffMs: number;
  rampMs: number;
}

export interface WaveflamerTestPreset {
  id: string;
  name: string;
  profileId: string;   // ShowvenDmxProfile.id (e.g. 'waveflamer-6ch')
  params: WaveflamerTestParams;
  builtin?: boolean;
  createdAt: number;
}

const STORAGE_KEY = 'fxk.waveflamer.testPresets.v2';

export const DEFAULT_TEST_PARAMS: Readonly<WaveflamerTestParams> = Object.freeze({
  maxIntensity: 64,
  pulseCount: 3,
  pulseOnMs: 120,
  pulseOffMs: 220,
  rampMs: 1600,
});

const clamp = (v: number, lim: { min: number; max: number }) =>
  Math.max(lim.min, Math.min(lim.max, Math.round(Number.isFinite(v) ? v : lim.min)));

export function clampParams(p: Partial<WaveflamerTestParams>): WaveflamerTestParams {
  return {
    maxIntensity: clamp(p.maxIntensity ?? DEFAULT_TEST_PARAMS.maxIntensity, FIXTURE_TEST_LIMITS.maxIntensity),
    pulseCount:   clamp(p.pulseCount   ?? DEFAULT_TEST_PARAMS.pulseCount,   FIXTURE_TEST_LIMITS.pulseCount),
    pulseOnMs:    clamp(p.pulseOnMs    ?? DEFAULT_TEST_PARAMS.pulseOnMs,    FIXTURE_TEST_LIMITS.pulseOnMs),
    pulseOffMs:   clamp(p.pulseOffMs   ?? DEFAULT_TEST_PARAMS.pulseOffMs,   FIXTURE_TEST_LIMITS.pulseOffMs),
    rampMs:       clamp(p.rampMs       ?? DEFAULT_TEST_PARAMS.rampMs,       FIXTURE_TEST_LIMITS.rampMs),
  };
}

/** Built-in presets aplicados a qualquer profileId — nunca sobrescritos/apagados. */
const BUILTIN_TEMPLATES: ReadonlyArray<{ suffix: string; name: string; params: WaveflamerTestParams }> = [
  { suffix: 'soft',    name: 'Suave',   params: clampParams({ maxIntensity: 40, pulseCount: 2, pulseOnMs: 80,  pulseOffMs: 300, rampMs: 2000 }) },
  { suffix: 'default', name: 'Padrão',  params: { ...DEFAULT_TEST_PARAMS } },
  { suffix: 'strong',  name: 'Intenso', params: clampParams({ maxIntensity: 96, pulseCount: 4, pulseOnMs: 200, pulseOffMs: 180, rampMs: 1200 }) },
];

function makeBuiltins(profileId: string): WaveflamerTestPreset[] {
  return BUILTIN_TEMPLATES.map(t => ({
    id: `builtin:${profileId}:${t.suffix}`,
    name: t.name,
    profileId,
    params: { ...t.params },
    builtin: true,
    createdAt: 0,
  }));
}

function readAll(): WaveflamerTestPreset[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter(p => p && typeof p.id === 'string' && typeof p.profileId === 'string')
      .map(p => ({
        id: String(p.id),
        name: String(p.name || 'Preset'),
        profileId: String(p.profileId),
        params: clampParams(p.params ?? {}),
        builtin: false,
        createdAt: Number(p.createdAt) || Date.now(),
      }));
  } catch {
    return [];
  }
}

function writeAll(list: WaveflamerTestPreset[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list.filter(p => !p.builtin)));
  } catch { /* quota — ignora silenciosamente */ }
}

export function listPresets(profileId: string): WaveflamerTestPreset[] {
  const user = readAll().filter(p => p.profileId === profileId);
  return [...makeBuiltins(profileId), ...user];
}

export function getPreset(id: string): WaveflamerTestPreset | undefined {
  if (id.startsWith('builtin:')) {
    const [, profileId] = id.split(':');
    return makeBuiltins(profileId).find(p => p.id === id);
  }
  return readAll().find(p => p.id === id);
}

export function savePreset(input: {
  name: string;
  profileId: string;
  params: Partial<WaveflamerTestParams>;
}): WaveflamerTestPreset {
  const all = readAll();
  const preset: WaveflamerTestPreset = {
    id: `user:${input.profileId}:${Date.now().toString(36)}`,
    name: input.name.trim() || 'Preset',
    profileId: input.profileId,
    params: clampParams(input.params),
    builtin: false,
    createdAt: Date.now(),
  };
  all.push(preset);
  writeAll(all);
  return preset;
}

export function duplicatePreset(id: string, newName?: string): WaveflamerTestPreset | null {
  const src = getPreset(id);
  if (!src) return null;
  return savePreset({
    name: newName ?? `${src.name} (cópia)`,
    profileId: src.profileId,
    params: src.params,
  });
}

export function deletePreset(id: string): boolean {
  if (id.startsWith('builtin:')) return false;
  const all = readAll();
  const next = all.filter(p => p.id !== id);
  if (next.length === all.length) return false;
  writeAll(next);
  return true;
}

export function renamePreset(id: string, name: string): boolean {
  if (id.startsWith('builtin:')) return false;
  const all = readAll();
  const target = all.find(p => p.id === id);
  if (!target) return false;
  target.name = name.trim() || target.name;
  writeAll(all);
  return true;
}
