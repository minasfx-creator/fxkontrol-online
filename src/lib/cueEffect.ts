/**
 * cueEffect — the effect a timeline cue actually is.
 *
 * One resolution for the 3D renderer and the firing-script export, so the
 * caliber, lift (prefire) and duration in a script are the ones the
 * simulation shows: library lookup, VDL-defined cues, VDL look overlay (the
 * declared size/height/device type win), FWE palette, then the cue's caliber
 * override.
 */
import type { Effect } from '@/data/effectLibrary';
import type { TimelineItem } from '@/types/projectTypes';
import { getEffectById } from '@/data/effectLibraryMap';
import { enrichEffectFromFwe } from '@/data/finalePresetEnrichment';
import { parseVDL, vdlToEffect } from '@/lib/vdlParser';
import { withCaliber } from '@/lib/effectCaliber';

export function resolveCueEffect(item: Pick<TimelineItem, 'effectId' | 'notes' | 'caliberOverride'>): Effect | undefined {
  let effect = getEffectById(item.effectId);

  if (!effect && item.effectId.startsWith('vdl-')) {
    const vdlText = item.notes?.match(/VDL:\s*([^|]+)/i)?.[1]?.trim();
    if (vdlText) {
      const parsed = parseVDL(vdlText);
      if (parsed.valid) {
        effect = {
          ...vdlToEffect(parsed),
          id: item.effectId,
          icon: '🎆',
          type: 'firework',
          partType: parsed.partType as Effect['partType'],
          duration: Math.max(0.8, parsed.duration),
        } as Effect;
      }
    }
  }

  if (effect && effect.vdl && !item.effectId.startsWith('vdl-')) {
    const parsed = parseVDL(effect.vdl);
    if (parsed.valid) {
      const vdlDerived = vdlToEffect(parsed);
      // The manufacturer's declared size, height and device type win over
      // what the VDL text implies: "Flame Projector" parsed as a 55 m
      // effect and "CO2 Jet" as a shell. VDL still adds the look (colours,
      // pattern, trails…).
      effect = {
        ...effect,
        caliber: effect.caliber || vdlDerived.caliber,
        heightMeters: effect.heightMeters || vdlDerived.heightMeters,
        prefire: vdlDerived.prefire ?? effect.prefire,
        partType: (effect.partType || vdlDerived.partType) as Effect['partType'],
        pattern: vdlDerived.pattern || effect.pattern,
        shotCount: vdlDerived.shotCount || effect.shotCount,
        angleOffset: vdlDerived.angleOffset ?? effect.angleOffset,
        trailType: vdlDerived.trailType || effect.trailType,
        noTrail: vdlDerived.noTrail ?? effect.noTrail,
        secondaryColor: vdlDerived.secondaryColor || effect.secondaryColor,
        colorTransition: vdlDerived.colorTransition || effect.colorTransition,
        hasPistil: vdlDerived.hasPistil ?? effect.hasPistil,
        pistilColor: vdlDerived.pistilColor || effect.pistilColor,
        firingPattern: vdlDerived.firingPattern || effect.firingPattern,
        impliesTrail: vdlDerived.impliesTrail ?? effect.impliesTrail,
        niagaraProfile: vdlDerived.niagaraProfile || effect.niagaraProfile,
      } as typeof effect;
    }
  }

  if (!effect) return undefined;

  // Overlay .fwe-derived palette/shotCount + normalize pattern aliases
  // (multibreak→multi_break, dragonegg→dragon_egg, …) so FireworkBurst
  // dispatches the correct geometry case at the correct time.
  effect = enrichEffectFromFwe(effect);
  // Caliber picked for this cue (library chips / Properties) resizes the effect.
  effect = withCaliber(effect, item.caliberOverride);
  return effect;
}
