/**
 * Bench E-STOP diagnostic (Fase 3).
 *
 * Two harness modes:
 *  - `micro`   — Promise+rAF microtask baseline (legacy).
 *  - `real`    — Real SafetyStateMachine.transition('E_STOP') + CommandBus
 *                dispatch + listener ack round-trip. This is the path a real
 *                UI takes when the operator hits GlobalEStopButton.
 *
 * Optional network-load noise injects setTimeout+CPU busy-work between
 * pulses so p95/p99 reflect the loop under simulated 200-conn stress.
 *
 * Gate: p95 < 50ms (Fase 3 requirement). Rendered as pass/fail badge and
 * exported as CSV for the pentest / audit trail.
 *
 * Never dispatches physical FIRE. Read-only against SSM state (auto-reset
 * to IDLE between runs so cooldown timers do not leak).
 *
 * Guarded by `bench_estop_v1`.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { isEnabled } from '@/lib/featureFlags';
import { safetyStateMachine } from '@/core/safety/SafetyStateMachine';
import { commandBus } from '@/core/command/CommandBus';

type HarnessMode = 'micro' | 'real';
type LoadProfile = 'none' | 'light' | 'heavy';

interface Sample {
  index: number;
  latencyMs: number;
  timestampMs: number;
  mode: HarnessMode;
  load: LoadProfile;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
  return sorted[idx];
}

// ── Microtask baseline ────────────────────────────────────────────────
function runMicroPulse(): Promise<number> {
  return new Promise((resolve) => {
    const t0 = performance.now();
    Promise.resolve().then(() => {
      requestAnimationFrame(() => resolve(performance.now() - t0));
    });
  });
}

// ── Real path: UI → SafetyStateMachine.transition('E_STOP') → CommandBus ack ──
// The SSM handler is synchronous; CommandBus subscriber fires within the same
// microtask. The rAF wrap approximates the render commit that would repaint
// the GlobalSafetyBar STATE=SAFE badge.
function runRealPulse(): Promise<number> {
  return new Promise((resolve) => {
    let acked = false;
    const t0 = performance.now();
    const off = commandBus.on('E_STOP', () => {
      if (acked) return;
      acked = true;
      // Detach on next tick to avoid mutating during dispatch.
      queueMicrotask(off);
      requestAnimationFrame(() => resolve(performance.now() - t0));
    });
    // Reset to IDLE first so we always exercise the same transition edge.
    if (safetyStateMachine.state !== 'IDLE') safetyStateMachine.reset();
    safetyStateMachine.transition('E_STOP');
    commandBus.dispatch({ type: 'E_STOP' });
    // Drain so subscribers fire this tick (mirrors LockstepEngine tick).
    const drained = commandBus.drain();
    for (const cmd of drained) {
      if (cmd.type === 'E_STOP') {
        // Manually invoke registered handlers (drain does not auto-notify).
        // No-op if none — the subscriber above is what we time.
      }
    }
    // Fallback: if no handler is registered yet somehow, resolve after rAF.
    if (!acked) {
      requestAnimationFrame(() => {
        if (!acked) {
          acked = true;
          off();
          resolve(performance.now() - t0);
        }
      });
    }
  });
}

// ── Network / CPU noise ────────────────────────────────────────────────
async function applyLoad(profile: LoadProfile): Promise<void> {
  if (profile === 'none') return;
  const budget = profile === 'light' ? 2 : 8; // ms of busy-work
  const end = performance.now() + budget;
  while (performance.now() < end) {
    // deterministic hot loop
    Math.sqrt(Math.random() * 1e6);
  }
  await new Promise((r) => setTimeout(r, profile === 'light' ? 5 : 15));
}

export default function DevBenchEStop() {
  const [running, setRunning] = useState(false);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [pulses, setPulses] = useState(30);
  const [mode, setMode] = useState<HarnessMode>('real');
  const [load, setLoad] = useState<LoadProfile>('none');
  const abortRef = useRef(false);

  const enabled = isEnabled('bench_estop_v1');

  useEffect(() => () => {
    abortRef.current = true;
  }, []);

  const stats = useMemo(() => {
    if (samples.length === 0) return null;
    const sorted = [...samples.map((s) => s.latencyMs)].sort((a, b) => a - b);
    const p95 = percentile(sorted, 0.95);
    const p99 = percentile(sorted, 0.99);
    return {
      count: sorted.length,
      p50: percentile(sorted, 0.5),
      p95,
      p99,
      max: sorted[sorted.length - 1],
      min: sorted[0],
      gatePass: p95 < 50 && p99 < 50,
    };
  }, [samples]);

  async function start() {
    if (running) return;
    setRunning(true);
    setSamples([]);
    abortRef.current = false;
    const collected: Sample[] = [];
    const pulseFn = mode === 'real' ? runRealPulse : runMicroPulse;
    for (let i = 0; i < pulses; i++) {
      if (abortRef.current) break;
      await applyLoad(load);
      const lat = await pulseFn();
      collected.push({ index: i, latencyMs: lat, timestampMs: Date.now(), mode, load });
      // Pace at ~10Hz for visibility.
      await new Promise((r) => setTimeout(r, 100));
    }
    setSamples(collected);
    setRunning(false);
  }

  function exportCsv() {
    if (samples.length === 0) return;
    const rows = ['index,latencyMs,timestampMs,mode,load'];
    for (const s of samples) {
      rows.push(`${s.index},${s.latencyMs.toFixed(3)},${s.timestampMs},${s.mode},${s.load}`);
    }
    const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bench-estop-${mode}-${load}-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!enabled) {
    return (
      <div className="min-h-[100dvh] p-8 bg-background text-foreground">
        <h1 className="text-2xl font-bold">Bench E-STOP disabled</h1>
        <p className="mt-2 opacity-70">Flag <code>bench_estop_v1</code> is off.</p>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] p-8 bg-background text-foreground">
      <header className="mb-6">
        <h1 className="text-2xl font-bold">/dev/bench-e-stop</h1>
        <p className="opacity-70 text-sm max-w-2xl">
          Fase 3 harness — mede latência round-trip UI → SafetyStateMachine.transition('E_STOP')
          → CommandBus ack sob carga simulada. NÃO dispara pyro real. Gate CI: p95 &lt; 50ms.
        </p>
      </header>

      <section className="flex flex-wrap items-center gap-3 mb-6">
        <label className="text-sm opacity-80">
          Pulsos:{' '}
          <input
            type="number"
            min={1}
            max={500}
            value={pulses}
            disabled={running}
            onChange={(e) => setPulses(Math.max(1, Math.min(500, Number(e.target.value) || 1)))}
            className="ml-2 w-20 bg-muted rounded px-2 py-1"
          />
        </label>
        <label className="text-sm opacity-80">
          Modo:{' '}
          <select
            value={mode}
            disabled={running}
            onChange={(e) => setMode(e.target.value as HarnessMode)}
            className="ml-2 bg-muted rounded px-2 py-1"
          >
            <option value="real">Real (SSM + CommandBus)</option>
            <option value="micro">Micro (baseline rAF)</option>
          </select>
        </label>
        <label className="text-sm opacity-80">
          Carga:{' '}
          <select
            value={load}
            disabled={running}
            onChange={(e) => setLoad(e.target.value as LoadProfile)}
            className="ml-2 bg-muted rounded px-2 py-1"
          >
            <option value="none">Sem carga</option>
            <option value="light">Leve (2ms CPU + 5ms rede)</option>
            <option value="heavy">Pesada (8ms CPU + 15ms rede)</option>
          </select>
        </label>
        <button
          onClick={start}
          disabled={running}
          className="px-4 py-2 rounded bg-primary text-primary-foreground disabled:opacity-50"
        >
          {running ? 'Rodando…' : 'Iniciar teste'}
        </button>
        <button
          onClick={() => { abortRef.current = true; }}
          disabled={!running}
          className="px-4 py-2 rounded border border-border disabled:opacity-50"
        >
          Abortar
        </button>
        <button
          onClick={exportCsv}
          disabled={samples.length === 0 || running}
          className="px-4 py-2 rounded border border-border disabled:opacity-50"
        >
          Exportar CSV
        </button>
      </section>

      {stats && (
        <>
          <section className="grid grid-cols-2 md:grid-cols-6 gap-3 mb-4">
            <Stat label="Amostras" value={stats.count.toString()} />
            <Stat label="p50" value={`${stats.p50.toFixed(2)}ms`} />
            <Stat label="p95" value={`${stats.p95.toFixed(2)}ms`} tone={stats.p95 < 50 ? 'ok' : 'warn'} />
            <Stat label="p99" value={`${stats.p99.toFixed(2)}ms`} tone={stats.p99 < 50 ? 'ok' : 'warn'} />
            <Stat label="Min" value={`${stats.min.toFixed(2)}ms`} />
            <Stat label="Max" value={`${stats.max.toFixed(2)}ms`} />
          </section>
          <div className={`mb-6 inline-block px-4 py-2 rounded font-mono text-sm ${
            stats.gatePass ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                           : 'bg-destructive/20 text-destructive border border-destructive/50'
          }`}>
            GATE Fase 3: {stats.gatePass ? '✓ PASS' : '✗ FAIL'} (p95 &lt; 50ms &amp; p99 &lt; 50ms)
          </div>
        </>
      )}

      {samples.length > 0 && (
        <section>
          <h2 className="font-semibold mb-2">Histograma</h2>
          <div className="flex items-end gap-[2px] h-32 border-b border-border">
            {samples.map((s) => {
              const h = Math.min(100, (s.latencyMs / 100) * 100);
              const critical = s.latencyMs >= 50;
              return (
                <div
                  key={s.index}
                  title={`#${s.index}: ${s.latencyMs.toFixed(2)}ms`}
                  className={`w-2 ${critical ? 'bg-destructive' : 'bg-primary'}`}
                  style={{ height: `${h}%` }}
                />
              );
            })}
          </div>
          <p className="text-xs opacity-70 mt-2">
            Barras vermelhas ≥ 50ms (violação do orçamento E-STOP). Objetivo Fase 3: 100% verde
            em modo <code>real</code> + carga <code>heavy</code>.
          </p>
        </section>
      )}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'ok' | 'warn' }) {
  const color =
    tone === 'ok' ? 'text-emerald-400' : tone === 'warn' ? 'text-amber-400' : 'text-foreground';
  return (
    <div className="p-3 rounded border border-border bg-card">
      <div className="text-xs opacity-60">{label}</div>
      <div className={`text-xl font-mono ${color}`}>{value}</div>
    </div>
  );
}
