/**
 * FireworkRenderer — draws the timeline's effects in the 3D scene.
 *
 * Every cue resolves to one renderer:
 *  - fireworks and pyro/SFX devices → PyroEffect (one closed-form GPU engine
 *    for shells, cakes, mines, comets, candles, gerbs, waterfalls, set
 *    pieces, confetti, smoke…);
 *  - water jets → WaterFountainEffect; flames and CO2 → GasJetEffect;
 *  - lasers and stage lights → BeamEffect.
 *
 * Cues are prepared once per project change (effect, aim, timing, how long
 * they stay visible) and kept sorted by start time, so each frame only looks
 * at the cues alive at the playhead. When a scene is over the particle
 * budget, every live cue is thinned by the same factor — no cue is dropped,
 * so a mirrored fan keeps both sides.
 */
import { useEffect, useMemo, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useProjectStore } from '@/store/useProjectStore';
import { useSceneStore } from '@/store/useSceneStore';
import { useLiveSfxStore } from '@/store/useLiveSfxStore';
import { useTerrainHeightCache } from '@/hooks/useTerrainHeightCache';
import { useRenderCounter } from '@/hooks/useRenderCounter';
import type { Effect } from '@/data/effectLibrary';
import type { Position, TimelineItem } from '@/types/projectTypes';
import { resolveCueEffect } from '@/lib/cueEffect';
import { getTypedDuration, getTypedPrefire, type FinalePartType } from '@/lib/pyroPhysics';
import { DEFAULT_PUMP_RAMP_S, windVector } from '@/lib/fountainPhysics';
import { fountainCueSpan, resolveFountainCue } from '@/lib/fountainCues';
import { CO2_PROFILE, FLAME_PROFILE, gasJetSpan } from '@/lib/gasJetPhysics';
import { gasJetKindOf } from '@/lib/gasJetCues';
import { pyroLookOf } from '@/lib/pyro/pyroLook';
import { buildPyro, launchDirection, pyroEstimate, type PyroBatch, type PyroBuildInput } from '@/lib/pyro/pyroBuild';
import { hashString, type Wind2 } from '@/lib/pyro/pyroMotion';
import PyroEffect from '../pyro/PyroEffect';
import BeamEffect from '../pyro/BeamEffect';
import GasJetEffect, { type GasJetKind } from '../pyro/GasJetEffect';
import WaterFountainEffect from '../pyro/WaterFountainEffect';
import { shellBurnSeconds } from '@/render/shells/shellBurnTime';
import { burstGlowActive, studioSmokeOpacity } from '@/render/finish/sceneFinish';

// ── Cue preparation ───────────────────────────────────────────────────

type Route =
  | { kind: 'pyro'; input: PyroBuildInput; key: string; estimate: number; burstAt: number }
  | { kind: 'gas'; gas: GasJetKind; duration: number }
  | { kind: 'water' }
  | { kind: 'beam'; duration: number };

interface Entry {
  item: TimelineItem;
  effect: Effect;
  start: number;
  end: number;
  /** Launch point before terrain. */
  at: { x: number; y: number; z: number };
  heading: number;
  pitch: number;
  linked?: Position;
  route: Route;
}

const AERIAL = new Set(['shell', 'rocket', 'cake', 'candle', 'mine', 'comet', 'fan']);

function prepare(
  items: TimelineItem[], positions: Position[], scale: number, wind: Wind2,
): { entries: Entry[]; maxSpan: number } {
  const byId = new Map(positions.map(p => [p.id, p]));
  const entries: Entry[] = [];
  for (const item of items) {
    const effect = resolveCueEffect(item);
    if (!effect) continue;
    const linked = item.positionId ? byId.get(item.positionId) : undefined;
    const at = linked ? { x: linked.x, y: linked.y, z: linked.z } : item.position;
    // Same aim as the position pin draws (pitch 0/undefined reads as 85°).
    const heading = item.cueHeading ?? linked?.heading ?? 0;
    const pitch = item.cuePitch ?? (linked ? (linked.pitch || 85) : 90);
    const pt = (effect.partType || 'shell') as FinalePartType;
    const caliber = effect.caliber && effect.caliber > 0 ? effect.caliber : 4;
    const duration = item.durationOverride ?? getTypedDuration(pt, caliber, effect.duration, effect.shotCount);

    let route: Route | null = null;
    let span = 0;
    const gas = gasJetKindOf(effect);
    if (effect.type === 'water') {
      route = { kind: 'water' };
      span = fountainCueSpan(effect, item);
    } else if (gas) {
      route = { kind: 'gas', gas, duration };
      span = gasJetSpan(duration, gas === 'flame' ? FLAME_PROFILE : CO2_PROFILE);
    } else {
      const look = pyroLookOf(effect);
      if (look) {
        const prefire = getTypedPrefire(pt, caliber, effect.prefire);
        const input: PyroBuildInput = {
          look,
          caliber,
          dir: launchDirection(heading, pitch, item.pan ?? 90, item.tilt ?? 0),
          heading,
          scale,
          prefire,
          duration,
          height: effect.heightMeters ? effect.heightMeters * scale : undefined,
          angle: effect.angleOffset || undefined,
          text: /"([^"]+)"/.exec(effect.name)?.[1],
          seed: hashString(item.id),
          wind,
          density: 1,
        };
        const key = [item.id, effect.id, caliber, prefire.toFixed(3), duration.toFixed(3), scale, heading, pitch,
          item.pan ?? 90, item.tilt ?? 0, wind.x.toFixed(2), wind.z.toFixed(2), look.color, look.shape].join('|');
        const est = pyroEstimate(input, key);
        route = { kind: 'pyro', input, key, estimate: est.count, burstAt: look.kind === 'shell' ? prefire : 0 };
        span = est.span;
        if (!AERIAL.has(look.kind)) route.burstAt = -1;
      } else if (effect.type === 'laser' || effect.type === 'light') {
        route = { kind: 'beam', duration };
        span = duration;
      }
    }
    if (!route) continue;
    entries.push({ item, effect, start: item.startTime, end: item.startTime + span, at, heading, pitch, linked, route });
  }
  entries.sort((a, b) => a.start - b.start);
  const maxSpan = entries.reduce((m, e) => Math.max(m, e.end - e.start), 0);
  return { entries, maxSpan };
}

/** Cues alive at `t` (entries are sorted by start). */
function liveAt(entries: Entry[], maxSpan: number, t: number): Entry[] {
  let lo = 0;
  let hi = entries.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (entries[mid].start <= t) lo = mid + 1; else hi = mid;
  }
  const out: Entry[] = [];
  for (let i = lo - 1; i >= 0; i--) {
    const e = entries[i];
    if (e.start < t - maxSpan) break;
    if (e.end >= t) out.push(e);
  }
  return out.reverse();
}

// ── Particle budget and batch cache ───────────────────────────────────

const DENSITY_STEPS = [1, 0.7, 0.5, 0.35, 0.25, 0.16, 0.1];

/** One density for every live cue, from a few fixed steps (so batches are reused). */
function densityFor(total: number, budget: number): number {
  const want = total > 0 ? budget / total : 1;
  return DENSITY_STEPS.find(d => d <= want) ?? DENSITY_STEPS[DENSITY_STEPS.length - 1];
}

const batchCache = new Map<string, PyroBatch>();
function cachedBatch(key: string, make: () => PyroBatch): PyroBatch {
  const hit = batchCache.get(key);
  if (hit) {
    batchCache.delete(key);
    batchCache.set(key, hit);
    return hit;
  }
  const b = make();
  batchCache.set(key, b);
  while (batchCache.size > 64) batchCache.delete(batchCache.keys().next().value as string);
  return b;
}

function PyroCue({ input, cacheKey, density, ...rest }: {
  input: PyroBuildInput; cacheKey: string; density: number;
  elapsed: number; position: [number, number, number]; wind: Wind2;
  brightness: number; samples: number; waterY: number | null; smokeOpacity?: number;
}) {
  const key = `${cacheKey}|${density}`;
  const batch = useMemo(() => cachedBatch(key, () => buildPyro({ ...input, density })), [key, input, density]);
  return <PyroEffect batch={batch} {...rest} />;
}

const isPhone = () => typeof window !== 'undefined' && window.innerWidth < 768;

// ── Timeline ──────────────────────────────────────────────────────────

export function TimelineEffects({ onBurstCountChange }: { onBurstCountChange?: (count: number) => void } = {}) {
  useRenderCounter('TimelineEffects');
  const timelineItems = useProjectStore(s => s.timelineItems);
  const currentTime = useProjectStore(s => s.currentTime);
  const positions = useProjectStore(s => s.positions);
  const windSettings = useProjectStore(s => s.wind);
  const settings = useSceneStore(st => st.settings);
  const { getHeight } = useTerrainHeightCache(positions, settings.google3DTilesEnabled);

  const wind = useMemo<Wind2>(
    () => (windSettings.enabled ? windVector(windSettings.speed, windSettings.direction) : { x: 0, z: 0 }),
    [windSettings.enabled, windSettings.speed, windSettings.direction],
  );
  const scale = settings.effectScale || 1;
  const { entries, maxSpan } = useMemo(
    () => prepare(timelineItems, positions, scale, wind),
    [timelineItems, positions, scale, wind],
  );
  const live = useMemo(() => liveAt(entries, maxSpan, currentTime), [entries, maxSpan, currentTime]);

  const phone = isPhone();
  const budget = (phone ? 22000 : 90000) * Math.max(0.25, settings.particleDensity ?? 1);
  const totalEstimate = live.reduce((s, e) => s + (e.route.kind === 'pyro' ? e.route.estimate : 0), 0);
  const density = densityFor(totalEstimate, budget);
  const samples = phone ? 8 : 16;
  const waterY = settings.waterEnabled ? settings.waterLevel : null;

  const bursting = live.filter(e => {
    if (e.route.kind !== 'pyro' || e.route.burstAt < 0) return false;
    const burnSeconds = e.item.burnTimeOverride ?? shellBurnSeconds({
      caliber: e.route.input.caliber,
      pattern: e.effect.pattern,
    });
    return burstGlowActive(currentTime - e.start - e.route.burstAt, burnSeconds);
  }).length;
  useEffect(() => { onBurstCountChange?.(bursting); }, [onBurstCountChange, bursting]);
  useEffect(() => () => onBurstCountChange?.(0), [onBurstCountChange]);

  return (
    <>
      {live.map(e => {
        const { item, effect, route } = e;
        const pos: [number, number, number] = [e.at.x, e.at.y + getHeight(e.at.x, e.at.z), e.at.z];
        const elapsed = currentTime - e.start;
        switch (route.kind) {
          case 'pyro':
            return (
              <PyroCue
                key={item.id} input={route.input} cacheKey={route.key} density={density}
                elapsed={elapsed} position={pos} wind={wind} brightness={settings.effectBrightness}
                samples={samples} waterY={waterY}
                smokeOpacity={effect.type === 'firework' ? studioSmokeOpacity(settings.smokeOpacity) : 1}
              />
            );
          case 'gas':
            return (
              <GasJetEffect
                key={item.id} position={pos} color={effect.color} kind={route.gas}
                elapsed={elapsed} duration={route.duration}
                height={(effect.heightMeters || 6) * scale}
                heading={e.heading}
                pitch={effect.id === 'sfx-02' ? 0 : route.gas === 'flame' ? e.pitch : 90}
                windSpeed={windSettings.enabled ? windSettings.speed : 0} windDirection={windSettings.direction}
                brightness={settings.effectBrightness} lowQuality={phone}
              />
            );
          case 'water': {
            const cue = resolveFountainCue(effect, item, e.linked, timelineItems);
            return (
              <WaterFountainEffect
                key={item.id} position={pos} color={effect.color} kind={cue.kind}
                elapsed={elapsed} duration={cue.duration} height={cue.height}
                lineHeading={cue.lineHeading} leanFrom={cue.leanFrom} leanTo={cue.leanTo}
                swingDeg={cue.swingDeg} swingPeriod={cue.swingPeriod}
                rampS={settings.fountainPumpRampS ?? DEFAULT_PUMP_RAMP_S}
                windSpeed={windSettings.enabled ? windSettings.speed : 0} windDirection={windSettings.direction}
                brightness={settings.effectBrightness} lowQuality={phone} reflection={settings.waterEnabled}
              />
            );
          }
          case 'beam':
            return (
              <BeamEffect
                key={item.id} effect={effect} position={pos} elapsed={elapsed}
                duration={route.duration} heading={e.heading} brightness={settings.effectBrightness}
              />
            );
        }
      })}
    </>
  );
}

// ── Live SFX console ──────────────────────────────────────────────────

/** Synthetic library entries for what the Live SFX console fires. */
const LIVE_EFFECT: Record<string, Pick<Effect, 'id' | 'name' | 'type' | 'partType'>> = {
  confetti: { id: 'live-confetti', name: 'Confetti Cannon', type: 'sfx', partType: 'sfx' },
  streamer: { id: 'live-streamer', name: 'Streamer Launcher', type: 'sfx', partType: 'sfx' },
  haze: { id: 'live-haze', name: 'Haze Machine', type: 'sfx', partType: 'sfx' },
  spark: { id: 'live-spark', name: 'Cold Spark Machine', type: 'sfx', partType: 'sfx' },
  gerb: { id: 'live-gerb', name: 'Gerb', type: 'firework', partType: 'gerb' },
};

export function LiveSFXEffects() {
  const activeEffects = useLiveSfxStore(s => s.activeEffects);
  const stopEffect = useLiveSfxStore(s => s.stopEffect);
  const phone = isPhone();
  // Live effects run on the wall clock: re-render every frame while any is on.
  const [, setTick] = useState(0);
  useFrame(() => { if (activeEffects.length) setTick(t => (t + 1) % 1e9); });
  const now = performance.now();

  useEffect(() => {
    if (activeEffects.length === 0) return;
    const id = window.setInterval(() => {
      const t = performance.now();
      for (const fx of activeEffects) if (t - fx.startedAt > fx.duration) stopEffect(fx.id);
    }, 250);
    return () => window.clearInterval(id);
  }, [activeEffects, stopEffect]);

  return (
    <>
      {activeEffects.map(fx => {
        const elapsed = (now - fx.startedAt) / 1000;
        const duration = fx.duration / 1000;
        if (elapsed > duration) return null;
        const pos = fx.position as [number, number, number];
        const intensity = fx.intensity / 255;
        if (fx.type === 'co2' || fx.type === 'cryo' || fx.type === 'flame') {
          return (
            <GasJetEffect
              key={fx.id} position={pos} color={fx.color} kind={fx.type === 'flame' ? 'flame' : 'co2'}
              elapsed={elapsed} duration={duration} height={(fx.type === 'flame' ? 8 : 6) * intensity + 2}
              lowQuality={phone}
            />
          );
        }
        const base = LIVE_EFFECT[fx.type] ?? LIVE_EFFECT.gerb;
        const effect = { ...base, color: fx.color, duration, cost: 0, icon: '', category: 'live' } as Effect;
        const look = pyroLookOf(effect);
        if (!look) return null;
        const input: PyroBuildInput = {
          look, caliber: 2, dir: [0, 1, 0], heading: 0, scale: 1, prefire: 0, duration,
          height: 3 + 6 * intensity, seed: hashString(fx.id), wind: { x: 0, z: 0 }, density: phone ? 0.5 : 1,
        };
        return (
          <PyroCue
            key={fx.id} input={input} cacheKey={`live|${fx.id}|${fx.type}|${fx.color}|${intensity}`}
            density={input.density} elapsed={elapsed} position={pos} wind={{ x: 0, z: 0 }}
            brightness={1} samples={phone ? 8 : 16} waterY={null}
          />
        );
      })}
    </>
  );
}
