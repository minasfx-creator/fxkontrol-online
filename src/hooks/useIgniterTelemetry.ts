/**
 * useIgniterTelemetry — telemetria de impedância em tempo real.
 *
 * Faz polling do ContinuityCheckService (leitura, nunca disparo), alimenta
 * o buffer de séries e devolve análise preditiva por pino + alertas
 * antecipados de curto. Timer em useRef, limpo no unmount.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { continuityCheckService } from '@/core/safety/ContinuityCheckService';
import {
  ImpedanceTelemetryBuffer,
  worstRisk,
  RISK_SEVERITY,
  type ImpedanceAnalysis,
  type ImpedanceRisk,
} from '@/lib/igniterImpedanceTelemetry';

export interface IgniterTelemetryState {
  analyses: ImpedanceAnalysis[];
  alerts: ImpedanceAnalysis[];
  worst: ImpedanceRisk;
  running: boolean;
  lastSweepAt: number;
  sweeps: number;
}

export function useIgniterTelemetry(intervalMs = 2000, autoStart = true) {
  const bufferRef = useRef(new ImpedanceTelemetryBuffer());
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);

  const [running, setRunning] = useState(autoStart);
  const [analyses, setAnalyses] = useState<ImpedanceAnalysis[]>([]);
  const [lastSweepAt, setLastSweepAt] = useState(0);
  const [sweeps, setSweeps] = useState(0);

  const sweep = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      await continuityCheckService.runFullCheck();
      const at = Date.now();
      for (const pin of continuityCheckService.getAllPins()) {
        bufferRef.current.push(pin.pin, pin.ohms, at);
      }
      if (!mountedRef.current) return;
      setAnalyses(bufferRef.current.analyzeAll());
      setLastSweepAt(at);
      setSweeps((n) => n + 1);
    } catch {
      /* leitura falha = sem amostra; nunca derruba a UI de campo */
    } finally {
      busyRef.current = false;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    if (!running) return;
    void sweep();
    timerRef.current = setInterval(() => void sweep(), Math.max(500, intervalMs));
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = null;
    };
  }, [running, intervalMs, sweep]);

  const alerts = useMemo(
    () =>
      analyses
        .filter((a) => RISK_SEVERITY[a.risk] >= RISK_SEVERITY.PRE_OPEN)
        .sort((a, b) => RISK_SEVERITY[b.risk] - RISK_SEVERITY[a.risk]),
    [analyses],
  );

  const worst = useMemo(() => worstRisk(analyses), [analyses]);

  const reset = useCallback(() => {
    bufferRef.current.clear();
    setAnalyses([]);
    setSweeps(0);
  }, []);

  return {
    analyses,
    alerts,
    worst,
    running,
    lastSweepAt,
    sweeps,
    setRunning,
    sweepNow: sweep,
    reset,
  } as const;
}
