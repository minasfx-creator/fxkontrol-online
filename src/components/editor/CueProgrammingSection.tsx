/**
 * CueProgrammingSection — program caliber, launch velocity and burn time
 * of one placed firework before simulating. Values live on the timeline
 * item and override the product/catalog effect for this cue only.
 */
import { useEffect, useState } from 'react';
import { RotateCcw, Gauge } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { useProjectStore } from '@/store/useProjectStore';
import type { Effect } from '@/data/effectLibrary';
import type { TimelineItem } from '@/types/projectTypes';
import {
  AERIAL_TYPES, EQUIPMENT_LIMITS, applyCueOverrides, describeLaunch, hasCueOverrides,
} from '@/lib/pyroEquipment';

type Field = 'caliberOverrideMm' | 'velocityOverride' | 'burnTimeOverride';

export default function CueProgrammingSection({ item, effect }: { item: TimelineItem; effect: Effect }) {
  const updateTimelineItem = useProjectStore((s) => s.updateTimelineItem);
  const base = describeLaunch(effect);
  const programmed = describeLaunch(applyCueOverrides(effect, item));
  const aerial = AERIAL_TYPES.has(effect.partType ?? 'shell');

  const [draft, setDraft] = useState<Record<Field, string>>({
    caliberOverrideMm: '', velocityOverride: '', burnTimeOverride: '',
  });
  useEffect(() => {
    setDraft({
      caliberOverrideMm: item.caliberOverrideMm != null ? String(item.caliberOverrideMm) : '',
      velocityOverride: item.velocityOverride != null ? String(item.velocityOverride) : '',
      burnTimeOverride: item.burnTimeOverride != null ? String(item.burnTimeOverride) : '',
    });
  }, [item.id, item.caliberOverrideMm, item.velocityOverride, item.burnTimeOverride]);

  const limits: Record<Field, { min: number; max: number }> = {
    caliberOverrideMm: EQUIPMENT_LIMITS.caliberMm,
    velocityOverride: EQUIPMENT_LIMITS.muzzleVelocity,
    burnTimeOverride: EQUIPMENT_LIMITS.burnTime,
  };

  const commit = (field: Field) => {
    const raw = draft[field].trim().replace(',', '.');
    if (raw === '') {
      const patch: Partial<TimelineItem> = { [field]: undefined };
      if (field === 'burnTimeOverride') patch.durationOverride = undefined;
      updateTimelineItem(item.id, patch);
      return;
    }
    const n = Number(raw);
    const lim = limits[field];
    if (!Number.isFinite(n)) return;
    const v = Math.min(lim.max, Math.max(lim.min, n));
    const patch: Partial<TimelineItem> = { [field]: v };
    // Keep the timeline bar as long as the programmed burn.
    if (field === 'burnTimeOverride') patch.durationOverride = v;
    updateTimelineItem(item.id, patch);
  };

  const reset = () => updateTimelineItem(item.id, {
    caliberOverrideMm: undefined, velocityOverride: undefined, burnTimeOverride: undefined, durationOverride: undefined,
  });

  const fields: { key: Field; label: string; unit: string; placeholder: number; hidden?: boolean }[] = [
    { key: 'caliberOverrideMm', label: 'Calibre', unit: 'mm', placeholder: base.caliberMm },
    { key: 'velocityOverride', label: 'Velocidade', unit: 'm/s', placeholder: base.velocity, hidden: !aerial },
    { key: 'burnTimeOverride', label: 'Queima', unit: 's', placeholder: base.burnTime },
  ];

  return (
    <div className="rounded-xl p-2.5 space-y-2 bg-surface-2">
      <div className="flex items-center gap-1.5">
        <Gauge className="w-3 h-3 text-primary" />
        <p className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider flex-1">Programar este disparo</p>
        {hasCueOverrides(item) && (
          <Button variant="ghost" size="sm" className="h-6 px-1.5 text-[10px]" onClick={reset} title="Voltar aos valores do produto">
            <RotateCcw className="w-3 h-3 mr-1" /> Produto
          </Button>
        )}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {fields.filter((f) => !f.hidden).map((f) => (
          <div key={f.key} className="space-y-0.5">
            <Label htmlFor={`cue-${f.key}`} className="text-[9px] text-muted-foreground">{f.label} ({f.unit})</Label>
            <Input
              id={`cue-${f.key}`}
              inputMode="decimal"
              value={draft[f.key]}
              placeholder={String(f.placeholder)}
              onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
              onBlur={() => commit(f.key)}
              onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
              className="h-7 text-xs font-mono-code px-1.5"
            />
          </div>
        ))}
      </div>
      <p className="text-[9px] text-muted-foreground font-mono-code leading-relaxed">
        {aerial ? <>Abre a {programmed.breakHeight} m · sobe em {programmed.liftTime} s · </> : null}
        queima {programmed.burnTime} s
      </p>
    </div>
  );
}
