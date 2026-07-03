/**
 * ShowvenQuickPatchPanel — one-click cascade patcher for real Showven fixtures.
 * Sits inside DMXOutputPanel. Turns "6 Waveflamers starting at 001" into
 * SFX channels with cascaded addresses + writes safe-idle bytes to the
 * outgoing DMX frame buffer.
 */
import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { Flame, Plus, ShieldCheck, AlertTriangle, Activity, Square, Settings2, RotateCcw, Save, Copy, Trash2, BookMarked } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Slider } from '@/components/ui/slider';
import { toast } from 'sonner';
import {
  SHOWVEN_DMX_PROFILES,
  planShowvenCascade,
  writeSafeIdle,
  runFixtureTest,
  type ShowvenDmxProfile,
  type FixtureTestHandle,
} from '@/lib/showvenDmxProfiles';
import {
  listPresets,
  savePreset,
  duplicatePreset,
  deletePreset,
  DEFAULT_TEST_PARAMS,
  type WaveflamerTestPreset,
} from '@/lib/waveflamerTestPresets';
import { useSfxChannelStore } from '@/store/useSfxChannelStore';

interface Props {
  universe: number;
  frameRef: React.MutableRefObject<Uint8Array>;
  onPatched?: () => void;
}

export default function ShowvenQuickPatchPanel({ universe, frameRef, onPatched }: Props) {
  const [profileId, setProfileId] = useState<string>(SHOWVEN_DMX_PROFILES[0].id);
  const [count, setCount] = useState(6);
  const [startAddr, setStartAddr] = useState(1);

  const profile = useMemo<ShowvenDmxProfile>(
    () => SHOWVEN_DMX_PROFILES.find(p => p.id === profileId) ?? SHOWVEN_DMX_PROFILES[0],
    [profileId],
  );

  const plan = useMemo(
    () => planShowvenCascade({ profile, count, startAddress: startAddr, universe }),
    [profile, count, startAddr, universe],
  );

  const handlePatch = useCallback(() => {
    if (plan.overflow) {
      toast.error(`Cascade excede 512 (última unidade termina em ${plan.units.at(-1)?.endAddress}).`);
      return;
    }
    const store = useSfxChannelStore.getState();
    for (const u of plan.units) store.addChannel(u.channel);
    // Write safe idle so the fixtures see all zeros the moment streaming starts.
    for (const u of plan.units) writeSafeIdle(frameRef.current, profile, u.startAddress);
    toast.success(`✅ ${plan.units.length}× ${profile.displayName} patched · U${universe} · CH ${startAddr}–${plan.units.at(-1)?.endAddress}`);
    onPatched?.();
  }, [plan, profile, universe, startAddr, frameRef, onPatched]);

  const handleSendIdle = useCallback(() => {
    for (const u of plan.units) writeSafeIdle(frameRef.current, profile, u.startAddress);
    toast.info('🛡 Safe-idle escrito no frame de saída');
  }, [plan, profile, frameRef]);

  // ── Fixture Test Mode (low-power pulse + ramp) ─────────────────────
  // Hard safety limits — UI clamps to these, `runFixtureTest` re-clamps.
  const LIMITS = {
    intensity: { min: 16, max: 96, default: 64 },   // ≤ ~37% cap; default 25%
    pulseCount: { min: 1, max: 6, default: 3 },
    pulseOnMs: { min: 40, max: 400, default: 120 },
    pulseOffMs: { min: 80, max: 800, default: 220 },
    rampMs: { min: 400, max: 4000, default: 1600 },
  } as const;
  const tuningKeyFor = (id: string) => `fxk.waveflamer.testTuning.v2.${id}`;

  const testHandleRef = useRef<FixtureTestHandle | null>(null);
  const [testPhase, setTestPhase] = useState<string | null>(null);
  const [testValue, setTestValue] = useState<number>(0);
  const [showTuning, setShowTuning] = useState(false);
  const [maxIntensity, setMaxIntensity] = useState<number>(LIMITS.intensity.default);
  const [pulseCount, setPulseCount] = useState<number>(LIMITS.pulseCount.default);
  const [pulseOnMs, setPulseOnMs] = useState<number>(LIMITS.pulseOnMs.default);
  const [pulseOffMs, setPulseOffMs] = useState<number>(LIMITS.pulseOffMs.default);
  const [rampMs, setRampMs] = useState<number>(LIMITS.rampMs.default);
  const [selectedPresetId, setSelectedPresetId] = useState<string>('');
  const [presetsRev, setPresetsRev] = useState(0);
  const presets = useMemo<WaveflamerTestPreset[]>(
    () => listPresets(profile.id),
    [profile.id, presetsRev],
  );

  // Restore tuning per-profile from localStorage (clamped to safe limits).
  // Re-runs when profile changes → each Waveflamer variant remembers its own values.
  useEffect(() => {
    const clamp = (v: number, l: { min: number; max: number; default: number }) =>
      Number.isFinite(v) ? Math.max(l.min, Math.min(l.max, v)) : l.default;
    try {
      const raw = localStorage.getItem(tuningKeyFor(profile.id));
      if (raw) {
        const t = JSON.parse(raw);
        setMaxIntensity(clamp(t.maxIntensity, LIMITS.intensity));
        setPulseCount(clamp(t.pulseCount, LIMITS.pulseCount));
        setPulseOnMs(clamp(t.pulseOnMs, LIMITS.pulseOnMs));
        setPulseOffMs(clamp(t.pulseOffMs, LIMITS.pulseOffMs));
        setRampMs(clamp(t.rampMs, LIMITS.rampMs));
        setSelectedPresetId(typeof t.presetId === 'string' ? t.presetId : '');
        return;
      }
    } catch { /* ignore */ }
    // sem entrada — cai nos defaults (já são valores clamped)
    setMaxIntensity(LIMITS.intensity.default);
    setPulseCount(LIMITS.pulseCount.default);
    setPulseOnMs(LIMITS.pulseOnMs.default);
    setPulseOffMs(LIMITS.pulseOffMs.default);
    setRampMs(LIMITS.rampMs.default);
    setSelectedPresetId('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.id]);

  useEffect(() => {
    try {
      localStorage.setItem(tuningKeyFor(profile.id), JSON.stringify({
        maxIntensity, pulseCount, pulseOnMs, pulseOffMs, rampMs,
        presetId: selectedPresetId || undefined,
      }));
    } catch { /* ignore */ }
  }, [profile.id, maxIntensity, pulseCount, pulseOnMs, pulseOffMs, rampMs, selectedPresetId]);

  useEffect(() => () => { testHandleRef.current?.cancel(); }, []);

  const canTestFixture = profile.family === 'flamer' && plan.units.length > 0 && !plan.overflow;

  const applyPresetParams = useCallback((p: WaveflamerTestPreset) => {
    setMaxIntensity(p.params.maxIntensity);
    setPulseCount(p.params.pulseCount);
    setPulseOnMs(p.params.pulseOnMs);
    setPulseOffMs(p.params.pulseOffMs);
    setRampMs(p.params.rampMs);
    setSelectedPresetId(p.id);
  }, []);

  const handleLoadPreset = useCallback((id: string) => {
    const p = presets.find(x => x.id === id);
    if (!p) return;
    applyPresetParams(p);
    toast.success(`Preset "${p.name}" carregado`);
  }, [presets, applyPresetParams]);

  const handleSaveAsPreset = useCallback(() => {
    const name = typeof window !== 'undefined'
      ? window.prompt('Nome do preset para este perfil:', `${profile.displayName} custom`)
      : null;
    if (!name) return;
    const p = savePreset({
      name,
      profileId: profile.id,
      params: { maxIntensity, pulseCount, pulseOnMs, pulseOffMs, rampMs },
    });
    setSelectedPresetId(p.id);
    setPresetsRev(v => v + 1);
    toast.success(`Preset "${p.name}" salvo`);
  }, [profile.id, profile.displayName, maxIntensity, pulseCount, pulseOnMs, pulseOffMs, rampMs]);

  const handleDuplicatePreset = useCallback(() => {
    if (!selectedPresetId) {
      toast.info('Selecione um preset para duplicar');
      return;
    }
    const dup = duplicatePreset(selectedPresetId);
    if (!dup) return;
    setPresetsRev(v => v + 1);
    setSelectedPresetId(dup.id);
    toast.success(`Duplicado como "${dup.name}"`);
  }, [selectedPresetId]);

  const handleDeletePreset = useCallback(() => {
    if (!selectedPresetId || selectedPresetId.startsWith('builtin:')) {
      toast.info('Presets built-in não podem ser removidos');
      return;
    }
    if (!deletePreset(selectedPresetId)) return;
    setPresetsRev(v => v + 1);
    setSelectedPresetId('');
    toast.success('Preset removido');
  }, [selectedPresetId]);

  const resetTuning = useCallback(() => {
    setMaxIntensity(DEFAULT_TEST_PARAMS.maxIntensity);
    setPulseCount(DEFAULT_TEST_PARAMS.pulseCount);
    setPulseOnMs(DEFAULT_TEST_PARAMS.pulseOnMs);
    setPulseOffMs(DEFAULT_TEST_PARAMS.pulseOffMs);
    setRampMs(DEFAULT_TEST_PARAMS.rampMs);
    setSelectedPresetId('');
    toast.info('Parâmetros de teste resetados');
  }, []);


  const handleTestFixture = useCallback(() => {
    if (testHandleRef.current) {
      testHandleRef.current.cancel();
      testHandleRef.current = null;
      setTestPhase(null);
      toast.info('Teste cancelado — safe-idle enviado');
      return;
    }
    if (!canTestFixture) return;
    const starts = plan.units.map(u => u.startAddress);
    const pctCap = Math.round((maxIntensity / 255) * 100);
    toast.warning(`🔥 Testar Fixture · ${pctCap}% cap · ${pulseCount} pulsos · confirme bocais livres`, { duration: 4500 });
    const handle = runFixtureTest({
      profile,
      startAddresses: starts,
      frame: frameRef.current,
      maxIntensity,   // hard-clamped again inside runFixtureTest (≤96)
      pulseCount,
      pulseOnMs,
      pulseOffMs,
      rampMs,
      onStep: (info) => {
        setTestPhase(info.phase);
        setTestValue(info.value);
      },
    });
    testHandleRef.current = handle;
    const eff = handle.effective;
    toast.info(
      `DMX: ${eff.pulseCount}× ${eff.pulseOnMs}/${eff.pulseOffMs}ms · rampa ${(eff.rampMs/1000).toFixed(1)}s · cap ${Math.round(eff.maxIntensity/255*100)}%`,
      { duration: 3500 },
    );
    handle.promise.finally(() => {
      testHandleRef.current = null;
      setTimeout(() => setTestPhase(null), 400);
    });
  }, [canTestFixture, plan, profile, frameRef, maxIntensity, pulseCount, pulseOnMs, pulseOffMs, rampMs]);



  return (
    <div className="space-y-2 border border-border/60 rounded-lg p-2 bg-muted/5">
      <div className="flex items-center gap-1.5">
        <Flame className="w-3 h-3 text-orange-400" />
        <p className="text-[9px] font-black uppercase tracking-wider">Showven · Cascade Patch</p>
        <Badge variant="outline" className="text-[7px] ml-auto">Real-Ready</Badge>
      </div>

      <select
        className="w-full h-7 bg-background border border-border rounded text-[9px] px-1"
        value={profileId}
        onChange={(e) => setProfileId(e.target.value)}
      >
        {SHOWVEN_DMX_PROFILES.map(p => (
          <option key={p.id} value={p.id}>
            {p.displayName} · {p.footprint}ch
          </option>
        ))}
      </select>
      <p className="text-[7px] text-muted-foreground/70 leading-tight">{profile.notes}</p>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-0.5">
          <span className="text-[7px] uppercase text-muted-foreground">Unidades</span>
          <input
            type="number" min={1} max={64} value={count}
            onChange={(e) => setCount(Math.max(1, Math.min(64, Number(e.target.value) || 1)))}
            className="w-full h-7 bg-background border border-border rounded text-[10px] px-1.5 tabular-nums"
          />
        </label>
        <label className="space-y-0.5">
          <span className="text-[7px] uppercase text-muted-foreground">Start CH</span>
          <input
            type="number" min={1} max={512} value={startAddr}
            onChange={(e) => setStartAddr(Math.max(1, Math.min(512, Number(e.target.value) || 1)))}
            className="w-full h-7 bg-background border border-border rounded text-[10px] px-1.5 tabular-nums"
          />
        </label>
      </div>

      {/* Address preview */}
      <div className="text-[8px] text-muted-foreground font-mono max-h-16 overflow-y-auto bg-black/30 rounded p-1 leading-tight">
        {plan.units.slice(0, 8).map(u => (
          <div key={u.index}>#{u.index}: CH {u.startAddress}–{u.endAddress}</div>
        ))}
        {plan.units.length > 8 && <div>… +{plan.units.length - 8} unidades</div>}
      </div>

      {plan.overflow && (
        <div className="flex items-start gap-1 bg-destructive/10 border border-destructive/30 rounded p-1.5">
          <AlertTriangle className="w-3 h-3 text-destructive shrink-0 mt-0.5" />
          <p className="text-[8px] text-destructive">
            Cascade excede 512 slots. Divida em outro universo ou reduza a quantidade.
          </p>
        </div>
      )}

      <div className="flex gap-1.5">
        <Button
          size="sm" onClick={handlePatch} disabled={plan.overflow}
          className="flex-1 h-7 text-[9px]"
        >
          <Plus className="w-3 h-3 mr-1" /> Patch {plan.units.length}× cascade
        </Button>
        <Button
          size="sm" variant="outline" onClick={handleSendIdle}
          className="h-7 text-[9px]"
          title="Escreve os bytes safe-idle do perfil no frame de saída (não arma)"
        >
          <ShieldCheck className="w-3 h-3 mr-1" /> Idle
        </Button>
      </div>

      {/* Fixture Test Mode — low power pulse + ramp (tunable) */}
      {profile.family === 'flamer' && (
        <div className="border-t border-border/40 pt-2 space-y-1.5">
          <div className="flex items-center gap-1.5">
            <Activity className="w-3 h-3 text-amber-400" />
            <p className="text-[8px] font-bold uppercase tracking-wider text-amber-400">
              Testar Fixture · Baixa Potência
            </p>
            <Badge variant="outline" className="text-[7px] ml-auto tabular-nums">
              ≤ {Math.round((maxIntensity / 255) * 100)}%
            </Badge>
            <button
              onClick={() => setShowTuning(v => !v)}
              className="text-muted-foreground/70 hover:text-amber-400 transition-colors"
              title="Ajustar duração / rampa"
              aria-label="Ajustar parâmetros de teste"
            >
              <Settings2 className="w-3 h-3" />
            </button>
          </div>
          <p className="text-[7px] text-muted-foreground/70 leading-tight tabular-nums">
            {pulseCount} pulso{pulseCount > 1 ? 's' : ''} ({pulseOnMs}ms on / {pulseOffMs}ms off) + rampa 0→{maxIntensity}→0 ({(rampMs / 1000).toFixed(1)}s).
            Intensidade capada a {maxIntensity}/255 (limite duro 96/255).
          </p>

          {showTuning && (
            <div className="space-y-2 rounded border border-amber-500/20 bg-amber-500/5 p-2">
              <div className="flex items-center justify-between">
                <span className="text-[7px] uppercase text-amber-300 font-bold">Parâmetros de teste</span>
                <button
                  onClick={resetTuning}
                  className="text-[7px] text-muted-foreground/70 hover:text-amber-300 flex items-center gap-0.5"
                  title="Reset para padrões seguros"
                >
                  <RotateCcw className="w-2.5 h-2.5" /> Reset
                </button>
              </div>

              {/* Presets persistentes por perfil */}
              <div className="space-y-1 border-b border-amber-500/10 pb-2">
                <div className="flex items-center gap-1 text-[7px] uppercase text-amber-300/80">
                  <BookMarked className="w-2.5 h-2.5" />
                  <span className="font-bold">Presets · {profile.displayName}</span>
                </div>
                <select
                  className="w-full h-7 bg-background border border-amber-500/30 rounded text-[9px] px-1.5"
                  value={selectedPresetId}
                  onChange={(e) => handleLoadPreset(e.target.value)}
                  disabled={!!testHandleRef.current}
                >
                  <option value="">— selecione um preset —</option>
                  <optgroup label="Built-in">
                    {presets.filter(p => p.builtin).map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </optgroup>
                  {presets.some(p => !p.builtin) && (
                    <optgroup label="Meus presets">
                      {presets.filter(p => !p.builtin).map(p => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </optgroup>
                  )}
                </select>
                <div className="flex gap-1">
                  <Button
                    size="sm" variant="outline"
                    onClick={handleSaveAsPreset}
                    disabled={!!testHandleRef.current}
                    className="flex-1 h-6 text-[8px] px-1.5"
                    title="Salvar valores atuais como novo preset"
                  >
                    <Save className="w-2.5 h-2.5 mr-1" /> Salvar…
                  </Button>
                  <Button
                    size="sm" variant="outline"
                    onClick={handleDuplicatePreset}
                    disabled={!selectedPresetId || !!testHandleRef.current}
                    className="flex-1 h-6 text-[8px] px-1.5"
                    title="Duplicar preset selecionado"
                  >
                    <Copy className="w-2.5 h-2.5 mr-1" /> Duplicar
                  </Button>
                  <Button
                    size="sm" variant="outline"
                    onClick={handleDeletePreset}
                    disabled={!selectedPresetId || selectedPresetId.startsWith('builtin:') || !!testHandleRef.current}
                    className="h-6 px-1.5"
                    title="Remover preset (apenas user presets)"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                  </Button>
                </div>
              </div>


              <div className="space-y-1">
                <div className="flex justify-between text-[8px]">
                  <span className="text-muted-foreground">Intensidade máx.</span>
                  <span className="tabular-nums text-amber-200">
                    {maxIntensity}/255 · {Math.round((maxIntensity / 255) * 100)}%
                  </span>
                </div>
                <Slider
                  value={[maxIntensity]}
                  min={LIMITS.intensity.min}
                  max={LIMITS.intensity.max}
                  step={4}
                  onValueChange={([v]) => setMaxIntensity(v)}
                  disabled={!!testHandleRef.current}
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[8px]">
                  <span className="text-muted-foreground">Nº de pulsos</span>
                  <span className="tabular-nums text-amber-200">{pulseCount}</span>
                </div>
                <Slider
                  value={[pulseCount]}
                  min={LIMITS.pulseCount.min}
                  max={LIMITS.pulseCount.max}
                  step={1}
                  onValueChange={([v]) => setPulseCount(v)}
                  disabled={!!testHandleRef.current}
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[8px]">
                  <span className="text-muted-foreground">Duração do pulso (on)</span>
                  <span className="tabular-nums text-amber-200">{pulseOnMs}ms</span>
                </div>
                <Slider
                  value={[pulseOnMs]}
                  min={LIMITS.pulseOnMs.min}
                  max={LIMITS.pulseOnMs.max}
                  step={20}
                  onValueChange={([v]) => setPulseOnMs(v)}
                  disabled={!!testHandleRef.current}
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[8px]">
                  <span className="text-muted-foreground">Intervalo entre pulsos (off)</span>
                  <span className="tabular-nums text-amber-200">{pulseOffMs}ms</span>
                </div>
                <Slider
                  value={[pulseOffMs]}
                  min={LIMITS.pulseOffMs.min}
                  max={LIMITS.pulseOffMs.max}
                  step={20}
                  onValueChange={([v]) => setPulseOffMs(v)}
                  disabled={!!testHandleRef.current}
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[8px]">
                  <span className="text-muted-foreground">Tempo da rampa</span>
                  <span className="tabular-nums text-amber-200">{(rampMs / 1000).toFixed(1)}s</span>
                </div>
                <Slider
                  value={[rampMs]}
                  min={LIMITS.rampMs.min}
                  max={LIMITS.rampMs.max}
                  step={100}
                  onValueChange={([v]) => setRampMs(v)}
                  disabled={!!testHandleRef.current}
                />
              </div>

              <p className="text-[7px] text-muted-foreground/60 leading-tight">
                Limites duros: intensidade {LIMITS.intensity.min}–{LIMITS.intensity.max}/255, pulso {LIMITS.pulseOnMs.min}–{LIMITS.pulseOnMs.max}ms, rampa {LIMITS.rampMs.min}–{LIMITS.rampMs.max}ms.
                Não podem ser ultrapassados.
              </p>
            </div>
          )}

          <Button
            size="sm"
            variant={testHandleRef.current ? 'destructive' : 'outline'}
            onClick={handleTestFixture}
            disabled={!canTestFixture && !testHandleRef.current}
            className="w-full h-7 text-[9px]"
          >
            {testHandleRef.current ? (
              <><Square className="w-3 h-3 mr-1" /> Cancelar teste</>
            ) : (
              <><Activity className="w-3 h-3 mr-1" /> Testar {plan.units.length} unidade{plan.units.length > 1 ? 's' : ''}</>
            )}
          </Button>
          {testPhase && (
            <div className="text-[8px] font-mono bg-amber-500/10 border border-amber-500/30 rounded px-1.5 py-1 flex justify-between">
              <span className="uppercase text-amber-300">{testPhase}</span>
              <span className="tabular-nums text-amber-200">{testValue}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
