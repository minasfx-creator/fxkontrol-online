/**
 * ─── Showven DMX Profiles ──────────────────────────────────────────
 * Canonical DMX channel maps for real SHOWVEN fixtures, ready for
 * production patching. Each profile ships:
 *   • channel count + per-channel role (arm / trigger / intensity / color)
 *   • safe idle byte vector (guarantees no accidental fire on connect)
 *   • recommended universe cascade offset
 *   • notes taken from the manufacturer manuals
 *
 * The `patchShowvenCascade()` helper turns "N units of fixture X starting
 * at address A" into the exact SFXChannel[] to push into the SFX store —
 * no manual address math on the field.
 */

import type { SFXChannel, SFXType } from '@/components/editor/live-firing/types';

export type ShowvenChannelRole =
  | 'arm'          // must be armed (>= safetyValue) before trigger takes effect
  | 'trigger'      // fires the effect
  | 'intensity'    // 0..255 output level
  | 'duration'     // shot / burn duration
  | 'color'        // color select (colored flamers)
  | 'mode'         // preset / macro select
  | 'pan' | 'tilt' | 'strobe'
  | 'reserved';

export interface ShowvenDmxChannel {
  index: number;         // 1-based, within the fixture footprint
  role: ShowvenChannelRole;
  label: string;
  idle: number;          // safe value on connect (always non-firing)
  armedMin?: number;     // if role='arm', >= this means armed
}

export interface ShowvenDmxProfile {
  id: string;            // stable id, e.g. 'cflamer-6ch-n'
  productId: string;     // links to showvenPresets id
  displayName: string;
  family: 'flamer' | 'sparkular' | 'confetti' | 'fog' | 'cryo' | 'infrastructure';
  sfxType: SFXType;
  mode: string;          // '2CH-N' | '6CH-N' | '4CH' etc.
  footprint: number;     // total DMX slots
  channels: ShowvenDmxChannel[];
  armChannel?: number;   // 1-based within footprint
  triggerChannel?: number;
  notes: string;
}

// ── Profiles (from Showven product manuals) ─────────────────────────

const CFLAMER_2CH_N: ShowvenDmxProfile = {
  id: 'cflamer-2ch-n',
  productId: 'cflamer',
  displayName: 'cFlamer · 2CH-N (Normal)',
  family: 'flamer',
  sfxType: 'flame',
  mode: '2CH-N',
  footprint: 2,
  channels: [
    { index: 1, role: 'arm', label: 'Safety / Enable', idle: 0, armedMin: 200 },
    { index: 2, role: 'trigger', label: 'Fire (0=off, >127=fire)', idle: 0 },
  ],
  armChannel: 1,
  triggerChannel: 2,
  notes: 'CH1 must reach ≥200 to arm; CH2 fires. Idle both at 0.',
};

const CFLAMER_2CH_P: ShowvenDmxProfile = {
  ...CFLAMER_2CH_N,
  id: 'cflamer-2ch-p',
  displayName: 'cFlamer · 2CH-P (Pro / Split Safety)',
  mode: '2CH-P',
  notes: 'Safety on a SEPARATE address, trigger on this footprint CH1. Configure safetyAddressSeparate on the channel.',
  channels: [
    { index: 1, role: 'trigger', label: 'Fire (0=off, >127=fire)', idle: 0 },
    { index: 2, role: 'color', label: 'Color select (R/G/B/W/Y)', idle: 0 },
  ],
  armChannel: undefined,
  triggerChannel: 1,
};

const CFLAMER_MVOLCANO_6CH_N: ShowvenDmxProfile = {
  id: 'cflamer-mvolcano-6ch-n',
  productId: 'cflamer_volcano',
  displayName: 'cFlamer mVolcano · 6CH-N',
  family: 'flamer',
  sfxType: 'flame',
  mode: '6CH-N',
  footprint: 6,
  channels: [
    { index: 1, role: 'arm', label: 'Safety / Enable', idle: 0, armedMin: 200 },
    { index: 2, role: 'trigger', label: 'Master Fire', idle: 0 },
    { index: 3, role: 'color', label: 'Color / Sequence', idle: 0 },
    { index: 4, role: 'duration', label: 'Duration (0..255 → 0..5s)', idle: 0 },
    { index: 5, role: 'intensity', label: 'Nozzle 1-5 mask', idle: 0 },
    { index: 6, role: 'mode', label: 'Preset macro (0..88)', idle: 0 },
  ],
  armChannel: 1,
  triggerChannel: 2,
  notes: '5-nozzle volcano. CH1 arm ≥200 required. E-STOP chain via DMX splitter recommended.',
};

const UFLAMER_4CH: ShowvenDmxProfile = {
  id: 'uflamer-4ch',
  productId: 'uflamer',
  displayName: 'uFlamer · 4CH',
  family: 'flamer',
  sfxType: 'flame',
  mode: '4CH',
  footprint: 4,
  channels: [
    { index: 1, role: 'arm', label: 'Safety', idle: 0, armedMin: 200 },
    { index: 2, role: 'trigger', label: 'Fire', idle: 0 },
    { index: 3, role: 'duration', label: 'Burn duration', idle: 0 },
    { index: 4, role: 'intensity', label: 'Flame height', idle: 0 },
  ],
  armChannel: 1,
  triggerChannel: 2,
  notes: 'Single-color LPG. Same arm-then-fire discipline as cFlamer.',
};

const UFLAMER_MAX_4CH: ShowvenDmxProfile = {
  ...UFLAMER_4CH,
  id: 'uflamer-max-4ch',
  productId: 'uflamer_max',
  displayName: 'uFlamer Max · 4CH',
  notes: '20m ultra-height LPG projector — larger exclusion zone.',
};

const WAVEFLAMER_6CH: ShowvenDmxProfile = {
  id: 'waveflamer-6ch',
  productId: 'waveflamer',
  displayName: 'Waveflamer · 6CH',
  family: 'flamer',
  sfxType: 'flame',
  mode: '6CH',
  footprint: 6,
  channels: [
    { index: 1, role: 'arm', label: 'Safety / Enable', idle: 0, armedMin: 200 },
    { index: 2, role: 'trigger', label: 'Fire', idle: 0 },
    { index: 3, role: 'duration', label: 'Burn duration', idle: 0 },
    { index: 4, role: 'intensity', label: 'Flame height', idle: 0 },
    { index: 5, role: 'mode', label: 'Wave pattern', idle: 0 },
    { index: 6, role: 'strobe', label: 'Strobe / rate', idle: 0 },
  ],
  armChannel: 1,
  triggerChannel: 2,
  notes: 'Showven Waveflamer — cascade in series (DMX in ← DMX out), 120Ω terminator on last unit.',
};

const SPARKULAR_JET_II_4CH: ShowvenDmxProfile = {
  id: 'sparkular-jet-ii-4ch',
  productId: 'sparkular_jet_ii',
  displayName: 'Sparkular Jet II · 4CH',
  family: 'sparkular',
  sfxType: 'spark',
  mode: '4CH',
  footprint: 4,
  channels: [
    { index: 1, role: 'arm', label: 'Safety', idle: 0, armedMin: 200 },
    { index: 2, role: 'trigger', label: 'Fire', idle: 0 },
    { index: 3, role: 'intensity', label: 'Height / feed', idle: 0 },
    { index: 4, role: 'duration', label: 'Duration', idle: 0 },
  ],
  armChannel: 1,
  triggerChannel: 2,
  notes: 'Cold spark fountain. Warm-up ~30s recommended before first fire.',
};

const SPARKULAR_CYCLONE_II_6CH: ShowvenDmxProfile = {
  id: 'sparkular-cyclone-ii-6ch',
  productId: 'sparkular_cyclone_ii',
  displayName: 'Sparkular Cyclone II · 6CH',
  family: 'sparkular',
  sfxType: 'spark',
  mode: '6CH',
  footprint: 6,
  channels: [
    { index: 1, role: 'arm', label: 'Safety', idle: 0, armedMin: 200 },
    { index: 2, role: 'trigger', label: 'Fire', idle: 0 },
    { index: 3, role: 'intensity', label: 'Height / feed', idle: 0 },
    { index: 4, role: 'duration', label: 'Duration', idle: 0 },
    { index: 5, role: 'pan', label: 'Rotation direction', idle: 128 },
    { index: 6, role: 'strobe', label: 'Rotation speed', idle: 0 },
  ],
  armChannel: 1,
  triggerChannel: 2,
  notes: '360° rotating cold spark. Idle rotation at neutral (128).',
};

const SPARKULAR_WATERFALL_6CH: ShowvenDmxProfile = {
  id: 'sparkular-waterfall-6ch',
  productId: 'sparkular_waverfall',
  displayName: 'Sparkular WaverFall · 6CH',
  family: 'sparkular',
  sfxType: 'spark',
  mode: '6CH',
  footprint: 6,
  channels: [
    { index: 1, role: 'arm', label: 'Safety', idle: 0, armedMin: 200 },
    { index: 2, role: 'trigger', label: 'Fire', idle: 0 },
    { index: 3, role: 'intensity', label: 'Feed rate', idle: 0 },
    { index: 4, role: 'duration', label: 'Duration', idle: 0 },
    { index: 5, role: 'strobe', label: 'Cascade rate', idle: 0 },
    { index: 6, role: 'reserved', label: 'Reserved', idle: 0 },
  ],
  armChannel: 1,
  triggerChannel: 2,
  notes: 'Waterfall — mount elevated. Silver granules recommended.',
};

const CREEPER_AQ_4CH: ShowvenDmxProfile = {
  id: 'creeper-aq-4ch',
  productId: 'creeper_aq',
  displayName: 'Creeper AQ · 4CH',
  family: 'fog',
  sfxType: 'fog',
  mode: '4CH',
  footprint: 4,
  channels: [
    { index: 1, role: 'intensity', label: 'Fog output', idle: 0 },
    { index: 2, role: 'trigger', label: 'Fan speed', idle: 0 },
    { index: 3, role: 'duration', label: 'Duration', idle: 0 },
    { index: 4, role: 'mode', label: 'Mode', idle: 0 },
  ],
  notes: 'Low-fog. No arm channel — fluid & cooling are the safety gate.',
};

const DMX_RELAY_R12_12CH: ShowvenDmxProfile = {
  id: 'dmx-relay-r12-12ch',
  productId: 'dmx_relay_r12',
  displayName: 'DMX Relay R12 · 12CH',
  family: 'infrastructure',
  sfxType: 'custom',
  mode: '12CH',
  footprint: 12,
  channels: Array.from({ length: 12 }, (_, i) => ({
    index: i + 1,
    role: 'trigger' as ShowvenChannelRole,
    label: `Relay ${i + 1} (AC 10A)`,
    idle: 0,
  })),
  triggerChannel: 1,
  notes: 'Each channel drives an AC relay (10A). Use 12CH-P for split safety.',
};

const DMX_RELAY_R12_12CH_P: ShowvenDmxProfile = {
  ...DMX_RELAY_R12_12CH,
  id: 'dmx-relay-r12-12ch-p',
  displayName: 'DMX Relay R12 · 12CH-P (Split Safety)',
  mode: '12CH-P',
  notes: 'Safety on a SEPARATE DMX address (safetyAddressSeparate). Trigger footprint = 12 relay channels.',
};

export const SHOWVEN_DMX_PROFILES: ReadonlyArray<ShowvenDmxProfile> = [
  CFLAMER_2CH_N,
  CFLAMER_2CH_P,
  CFLAMER_MVOLCANO_6CH_N,
  UFLAMER_4CH,
  UFLAMER_MAX_4CH,
  WAVEFLAMER_6CH,
  SPARKULAR_JET_II_4CH,
  SPARKULAR_CYCLONE_II_6CH,
  SPARKULAR_WATERFALL_6CH,
  CREEPER_AQ_4CH,
  DMX_RELAY_R12_12CH,
  DMX_RELAY_R12_12CH_P,
];

export function getShowvenProfile(id: string): ShowvenDmxProfile | undefined {
  return SHOWVEN_DMX_PROFILES.find(p => p.id === id);
}

export function getProfilesForProduct(productId: string): ShowvenDmxProfile[] {
  return SHOWVEN_DMX_PROFILES.filter(p => p.productId === productId);
}

// ── Safe-idle frame ─────────────────────────────────────────────────

/**
 * Write the profile's safe-idle bytes into a DMX frame at `startAddress`
 * (1-based). Guarantees the fixture cannot fire from the idle frame.
 * Mutates `frame` in place and returns it.
 */
export function writeSafeIdle(
  frame: Uint8Array,
  profile: ShowvenDmxProfile,
  startAddress: number,
): Uint8Array {
  const base = Math.max(1, Math.min(512, startAddress)) - 1;
  for (const ch of profile.channels) {
    const slot = base + (ch.index - 1);
    if (slot >= 0 && slot < frame.length) frame[slot] = ch.idle;
  }
  return frame;
}

/** Build a fresh 512-slot frame containing safe-idle for every patched profile. */
export function buildSafeIdleFrame(
  patch: Array<{ profile: ShowvenDmxProfile; startAddress: number }>,
): Uint8Array {
  const frame = new Uint8Array(512);
  for (const { profile, startAddress } of patch) {
    writeSafeIdle(frame, profile, startAddress);
  }
  return frame;
}

// ── Cascade patcher ─────────────────────────────────────────────────

export interface CascadePatchOptions {
  profile: ShowvenDmxProfile;
  count: number;
  startAddress: number;   // 1-based DMX slot for unit #1
  universe?: number;      // default 1
  namePrefix?: string;    // default = profile.displayName
  gap?: number;           // extra channels between units (default 0)
}

export interface PatchedUnit {
  index: number;                // 1..count
  startAddress: number;         // 1-based
  endAddress: number;           // inclusive
  channel: SFXChannel;
}

export interface CascadePatchResult {
  units: PatchedUnit[];
  totalFootprint: number;
  overflow: boolean;            // true if last unit passes slot 512
  profile: ShowvenDmxProfile;
}

/**
 * Compute cascaded DMX addresses for N units of the same profile, cascaded
 * in series (DMX in ← DMX out). Produces ready-to-insert SFXChannel entries.
 * NO side effects — caller pushes into useSfxChannelStore.
 */
export function planShowvenCascade(opts: CascadePatchOptions): CascadePatchResult {
  const {
    profile, count, startAddress,
    universe = 1, namePrefix = profile.displayName, gap = 0,
  } = opts;

  const stride = profile.footprint + Math.max(0, gap);
  const units: PatchedUnit[] = [];
  let overflow = false;

  for (let i = 0; i < Math.max(0, count); i++) {
    const addr = startAddress + i * stride;
    const end = addr + profile.footprint - 1;
    if (end > 512) overflow = true;

    const channel: SFXChannel = {
      id: `sfx-shv-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${namePrefix} #${i + 1}`.toUpperCase(),
      type: profile.sfxType,
      dmxUniverse: universe,
      dmxAddress: addr,
      dmxChannels: profile.footprint,
      dmxChannelMode: profile.mode,
      armed: false,
      firing: false,
      duration: 2000,
      intensity: 200,
      color: '#FF7A3D',
      locked: false,
      enabled: true,
      manufacturer: 'SHOWVEN',
      safetyChannel: profile.armChannel,
      safetyValue: profile.channels.find(c => c.role === 'arm')?.armedMin ?? 200,
    };

    units.push({
      index: i + 1,
      startAddress: addr,
      endAddress: end,
      channel,
    });
  }

  return {
    units,
    totalFootprint: stride * count - Math.max(0, gap),
    overflow,
    profile,
  };
}

// ── Fixture Test Mode ───────────────────────────────────────────────
// Non-destructive low-power test sequence: brief pulse train + intensity
// ramp, capped at LOW power. Never exceeds `maxIntensity` (default 25%).
// Writes bytes into a shared 512-slot frame; caller must be streaming it.

export interface FixtureTestOptions {
  profile: ShowvenDmxProfile;
  startAddresses: number[];        // 1-based, one per unit to test
  frame: Uint8Array;               // shared outgoing DMX frame (512)
  maxIntensity?: number;           // 0..255, default 64 (~25%)
  pulseCount?: number;             // default 3
  pulseOnMs?: number;              // default 120
  pulseOffMs?: number;             // default 220
  rampMs?: number;                 // default 1600
  rampSteps?: number;              // default 24
  onStep?: (info: { phase: 'arm' | 'pulse' | 'ramp' | 'idle' | 'done'; value: number }) => void;
}

/** Hard safety limits — mirrored in UI. Values re-clamped inside runFixtureTest. */
export const FIXTURE_TEST_LIMITS = {
  maxIntensity: { min: 16, max: 96 },
  pulseCount:   { min: 1,  max: 6  },
  pulseOnMs:    { min: 40, max: 400 },
  pulseOffMs:   { min: 80, max: 800 },
  rampMs:       { min: 400, max: 4000 },
  rampSteps:    { min: 6,  max: 48 },
} as const;

export interface FixtureTestHandle {
  cancel: () => void;
  promise: Promise<void>;
  /** Effective (clamped) parameters actually sent to hardware. */
  effective: {
    maxIntensity: number;
    pulseCount: number;
    pulseOnMs: number;
    pulseOffMs: number;
    rampMs: number;
    rampSteps: number;
  };
}

/**
 * Runs a low-power fixture test on the given Showven units. Safe for bench
 * verification only — operator must confirm no combustible in nozzle path.
 * Sequence:
 *   1) Arm CH → armedMin (or 200)
 *   2) N short trigger pulses (intensity clamped to maxIntensity/2)
 *   3) Ramp intensity 0 → maxIntensity → 0 while trigger held high
 *   4) Disarm + safe idle
 */
export function runFixtureTest(opts: FixtureTestOptions): FixtureTestHandle {
  const {
    profile, startAddresses, frame,
    maxIntensity = 64,
    pulseCount = 3,
    pulseOnMs = 120,
    pulseOffMs = 220,
    rampMs = 1600,
    rampSteps = 24,
    onStep,
  } = opts;

  // Defense-in-depth: re-clamp every tunable to canonical safety limits.
  const clampInt = (v: number, lim: { min: number; max: number }) =>
    Math.max(lim.min, Math.min(lim.max, Math.round(Number.isFinite(v) ? v : lim.min)));
  const cap         = clampInt(maxIntensity, FIXTURE_TEST_LIMITS.maxIntensity);
  const pulses      = clampInt(pulseCount,   FIXTURE_TEST_LIMITS.pulseCount);
  const onMs        = clampInt(pulseOnMs,    FIXTURE_TEST_LIMITS.pulseOnMs);
  const offMs       = clampInt(pulseOffMs,   FIXTURE_TEST_LIMITS.pulseOffMs);
  const rampTotalMs = clampInt(rampMs,       FIXTURE_TEST_LIMITS.rampMs);
  const steps       = clampInt(rampSteps,    FIXTURE_TEST_LIMITS.rampSteps);

  const effective = {
    maxIntensity: cap, pulseCount: pulses, pulseOnMs: onMs,
    pulseOffMs: offMs, rampMs: rampTotalMs, rampSteps: steps,
  };

  const armCh = profile.armChannel;
  const trigCh = profile.triggerChannel;
  const intCh = profile.channels.find(c => c.role === 'intensity')?.index;
  const durCh = profile.channels.find(c => c.role === 'duration')?.index;
  const armedMin = profile.channels.find(c => c.role === 'arm')?.armedMin ?? 200;

  let cancelled = false;
  const timers: ReturnType<typeof setTimeout>[] = [];

  const writeAll = (chIndex: number | undefined, value: number) => {
    if (chIndex == null) return;
    const v = Math.max(0, Math.min(255, value | 0));
    for (const start of startAddresses) {
      const slot = (start - 1) + (chIndex - 1);
      if (slot >= 0 && slot < frame.length) frame[slot] = v;
    }
  };

  const idleAll = () => {
    for (const start of startAddresses) writeSafeIdle(frame, profile, start);
  };

  const wait = (ms: number) => new Promise<void>(resolve => {
    if (cancelled) return resolve();
    const t = setTimeout(() => resolve(), ms);
    timers.push(t);
  });

  if (typeof console !== 'undefined') {
    // Non-secret, bench-only diagnostic — helps operator verify sliders actually reached HW.
    console.info('[Waveflamer FixtureTest] effective params →', effective, 'units:', startAddresses);
  }

  const promise = (async () => {
    // 1. Arm
    onStep?.({ phase: 'arm', value: armedMin });
    writeAll(armCh, armedMin);
    if (durCh != null) writeAll(durCh, 40); // short burn window
    await wait(180);
    if (cancelled) return void idleAll();

    // 2. Pulse train at HALF cap intensity — sliders drive count + on/off timing
    const pulseIntensity = Math.round(cap / 2);
    writeAll(intCh, pulseIntensity);
    for (let i = 0; i < pulses; i++) {
      if (cancelled) break;
      onStep?.({ phase: 'pulse', value: i + 1 });
      writeAll(trigCh, 200);
      await wait(onMs);
      writeAll(trigCh, 0);
      await wait(offMs);
    }
    if (cancelled) return void idleAll();

    // 3. Intensity ramp 0 → cap → 0 over rampMs with trigger held
    writeAll(trigCh, 200);
    const stepMs = Math.max(20, Math.floor(rampTotalMs / Math.max(2, steps)));
    const half = Math.floor(steps / 2);
    for (let s = 0; s < steps; s++) {
      if (cancelled) break;
      const norm = s <= half ? s / half : (steps - s) / (steps - half);
      const v = Math.max(0, Math.min(cap, Math.round(cap * norm)));
      writeAll(intCh, v);
      onStep?.({ phase: 'ramp', value: v });
      await wait(stepMs);
    }
    writeAll(trigCh, 0);
    writeAll(intCh, 0);

    // 4. Disarm + idle
    onStep?.({ phase: 'idle', value: 0 });
    await wait(120);
    idleAll();
    onStep?.({ phase: 'done', value: 0 });
  })();

  return {
    cancel: () => {
      cancelled = true;
      for (const t of timers) clearTimeout(t);
      idleAll();
    },
    promise,
    effective,
  };
}
