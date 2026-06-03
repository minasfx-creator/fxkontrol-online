/**
 * FXK Feature Flags — Minimal, safe feature toggle system.
 * 
 * All flags default to false if not defined.
 * Used to control rollout of refactored systems with automatic fallback.
 */

const FLAGS = {
  /** Use extracted effectLibrary module instead of store-embedded version */
  useNewEffectLibrary: true,
  /** Use facade hooks (useEditorUI, useTelemetryData) in migrated components */
  useEditorUIHooks: true,
  /** Velocity-Verlet integration + per-particle drag coefficients */
  advanced_ballistics: true,
  /** Blackbody temperature→color mapping (Planckian locus) */
  thermal_color_model: true,
  /** Enhanced smoke with density fields, cluster breakup, buoyancy */
  smoke_volume_system: true,
  /** Layer-separated bloom pipeline with physical intensity */
  hdr_bloom_physical: true,
  /** Camera desaturation at peak luminance + highlight compression */
  cinematic_camera_response: true,
  /** Layered wind with vertical shear + micro-turbulence */
  turbulence_field: true,
  /** 2× particle budget for ultra-dense displays */
  high_density_particles: false,
  /** MineEffect uses fan-shape silhouettes from FWsim vectors (Mine_01/02/03) */
  r_silhouette_mines: true,
  /** Extend silhouette mode to Comet/Shell/Cake/RomanCandle (opt-in, perf cost) */
  r_silhouette_all: false,
  /** Soft particle blend (depth-aware) — fragment fade against scene depth */
  r_soft_particles: true,
  /** HDR ember-tail decay uses pow(life,2.4) instead of linear */
  r_hdr_ember_tail: true,
  /** Ambient LightProbe driven by top-N luminous bursts */
  r_lightprobe_from_bursts: false,
  /** Pass 1: velocity-stretched stars + HDR break flash + ember temperature ramp */
  r_star_stretch_v2: true,
  /** Pass 2: per-star spark trails wired from sparkTrailsGPU (desktop only) */
  r_spark_trails: true,
  /** Pass 3: residual smoke puff at break point (caliber ≥ 3", no rain) */
  r_break_puff: true,
  /** Pass 3: pearl-string spacing on shape geometries (heart/smiley/ring/saturn) */
  r_pearl_spacing: true,
  // ── FWsim graphics.xml canonical tuning (data registered; renderer wiring opt-in) ──
  /** Apply FWsim Bloom AmountOfBloom + Upsampling_Weights calibration to legacy Bloom layers (kernelSize+intensity). */
  r_fwsim_bloom_weights: true,
  /** Apply FWsim TonemappingConfig (Contrast 1.7, HdrMax 16) to ACES tone-mapper. */
  r_fwsim_tonemapping: true,

  /** Apply FWsim ShellLaunchFlame.SizeDependingOnEnergy + brightness/duration curves to PrefireShell muzzle flash. */
  r_fwsim_launch_flash_v2: true,

  /** Apply FWsim MineFlame.sizeDependingOnEnergy + brightness/duration to MineEffect muzzle flash. */
  r_fwsim_mine_calibration: true,
  /** Use canonical FWsim smoke sprite (smoke_with_alpha.png) in MineEffect ground plume. */
  r_fwsim_smoke_texture: true,
  /** Use canonical Effect Behavior Map (vetor PTS + cinemática por família) em renderers (Comet/Mine/Salute/FallingLeaves). */
  r_behavior_map_v1: true,
  /** Debug-only: 3D overlay with canonical (cyan) + resolved (amber) vectors per effect. */
  r_behavior_map_debug: false,
  /** Apply FWsim launchSparks.mine* (mineNrStars/mineExplosionRelativeSpeed/mineSpeedVariance/mineMineWidth) to MineEffect spray spark layer. */
  r_fwsim_launch_sparks_mine: true,
  /** Expose FWsim PresetColors_ palette to renderers (read-only lookup via getFwsimPresetHex). */
  fwsim_extended_palette: true,
  // ── Additive feature gates (default off — wired only where the flag is read) ──
  realityscan_import_ui: false,
  realityscan_quality_analysis: false,
  module_pairing_mobilelink: false,
  safety_gate_strict: false,
  swarmgpt_panel: false,
  swarmgpt_apply_to_show: false,
  swarmgpt_fps_sampling: false,
  swarmgpt_hungarian_optimal: false,
  swarmgpt_physics_repair: false,
  training_v2_cinematic: true,
} as const;

export type FeatureFlag = keyof typeof FLAGS;

export function isEnabled(flag: FeatureFlag): boolean {
  return FLAGS[flag] ?? false;
}

export function getFlags(): Readonly<typeof FLAGS> {
  return FLAGS;
}

// ── Hardware simulator gate ──────────────────────────────────────────────────
// Enables synthetic data generation in hardware adapters (bench/dev only).
// NEVER enabled in production builds.

/** Allow hardware adapters to generate synthetic/simulated data. Off by default. */
export function isHardwareSimulatorEnabled(): boolean {
  try {
    return localStorage.getItem('fxk:feature:hw_simulator') === 'true';
  } catch {
    return false;
  }
}

// ── Hardware field-ops feature gates ────────────────────────────────────────
// These are localStorage overrides so technicians can force-show tabs on
// bench/preflight without a live device handshake. Defaults to false (hidden).

/** Show the FireOne XL4-3 tab in Field Ops even without a live handshake. */
export function isFireOneXL43RealOpsEnabled(): boolean {
  try {
    return localStorage.getItem('fxk:feature:fireone_xl43_realops') === 'true';
  } catch {
    return false;
  }
}

/** Show the FXK32Q tab in Field Ops even without a live device presence. */
export function isFxk32qFieldOpsEnabled(): boolean {
  try {
    const v = localStorage.getItem('fxk.flag.fxk32q_fieldops');
    return v === '1' || v === 'true';
  } catch {
    return false;
  }
}

/** Enable SkyCanvas v2 (new R3F/WebGPU renderer). Off by default; opt-in via localStorage. */
export function isSkycanvasV2Enabled(): boolean {
  try {
    return localStorage.getItem('fxk:feature:skycanvas_v2') === 'true';
  } catch {
    return false;
  }
}

/** Enable SkyCanvas v2 stage pipeline (progressive stages within v2). Off by default. */
export function isSkycanvasV2StageEnabled(): boolean {
  try {
    return localStorage.getItem('fxk:feature:skycanvas_v2_stage') === 'true';
  } catch {
    return false;
  }
}

/**
 * Real-only mode: block all simulated/mock hardware data.
 * When enabled, only devices with a verified physical handshake are accepted.
 * Intended for live field operations — never on by default.
 */
export function isRealOnlyMode(): boolean {
  try {
    return localStorage.getItem('fxk:feature:real_only_mode') === 'true';
  } catch {
    return false;
  }
}
