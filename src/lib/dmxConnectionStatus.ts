/**
 * dmxConnectionStatus — pub/sub singleton com o estado ao vivo do link DMX.
 *
 * Instrumentado por `wiredDmxEngine`:
 *   - openDMXOutput / closeDMXOutput → connected + transport/universe
 *   - sendDMXFrame → latência (EMA), lastFrameAt, framesSent, framesFailed
 *   - falhas → failureLog (ring 20) com { at, reason, message, action? }
 *
 * Não guarda credenciais. Nenhum efeito colateral safety.
 * `useDmxConnectionStatus` é um hook React 18 (useSyncExternalStore).
 */
import { useSyncExternalStore } from 'react';

export interface DmxConnectionFailure {
  at: number;
  reason: string;        // SerialBridgeReason ou 'send-error' | 'open-error'
  message: string;
  action?: string;       // pista PT-BR mostrada ao operador (opcional)
}

export interface DmxConnectionSnapshot {
  connected: boolean;
  transport: string | null;
  adapterId: string | null;
  adapterName: string | null;
  universe: number | null;
  fps: number | null;
  framesSent: number;
  framesFailed: number;
  lastFrameAt: number | null;   // ms epoch do último frame com sucesso
  latencyMs: number | null;     // EMA α=0.2, ms
  latencyMaxMs: number | null;  // pico observado desde connect
  lastError: DmxConnectionFailure | null;
  failureLog: ReadonlyArray<DmxConnectionFailure>;
}

const EMPTY_FAILURES: ReadonlyArray<DmxConnectionFailure> = Object.freeze([]);

let snapshot: DmxConnectionSnapshot = Object.freeze({
  connected: false,
  transport: null,
  adapterId: null,
  adapterName: null,
  universe: null,
  fps: null,
  framesSent: 0,
  framesFailed: 0,
  lastFrameAt: null,
  latencyMs: null,
  latencyMaxMs: null,
  lastError: null,
  failureLog: EMPTY_FAILURES,
});

const listeners = new Set<() => void>();

function commit(next: DmxConnectionSnapshot) {
  snapshot = Object.freeze(next);
  for (const l of listeners) {
    try { l(); } catch { /* ignore */ }
  }
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function getDmxConnectionSnapshot(): DmxConnectionSnapshot {
  return snapshot;
}

export function useDmxConnectionStatus(): DmxConnectionSnapshot {
  return useSyncExternalStore(subscribe, getDmxConnectionSnapshot, getDmxConnectionSnapshot);
}

// ── Mutators (chamados por wiredDmxEngine) ─────────────────────────

export function reportDmxConnected(info: {
  transport: string;
  adapterId: string;
  adapterName: string;
  universe: number;
  fps: number;
}) {
  commit({
    ...snapshot,
    connected: true,
    transport: info.transport,
    adapterId: info.adapterId,
    adapterName: info.adapterName,
    universe: info.universe,
    fps: info.fps,
    framesSent: 0,
    framesFailed: 0,
    lastFrameAt: null,
    latencyMs: null,
    latencyMaxMs: null,
    lastError: null,
  });
}

export function reportDmxDisconnected() {
  commit({
    ...snapshot,
    connected: false,
    transport: null,
    adapterId: null,
    adapterName: null,
    universe: null,
    fps: null,
    lastFrameAt: null,
    latencyMs: null,
    latencyMaxMs: null,
  });
}

export function reportDmxUniverse(universe: number) {
  if (snapshot.universe === universe) return;
  commit({ ...snapshot, universe });
}

const EMA_ALPHA = 0.2;

export function reportDmxFrameSent(latencyMs: number) {
  const clamped = Math.max(0, Math.min(2000, latencyMs));
  const prev = snapshot.latencyMs;
  const ema = prev == null ? clamped : prev * (1 - EMA_ALPHA) + clamped * EMA_ALPHA;
  const peak = snapshot.latencyMaxMs == null ? clamped : Math.max(snapshot.latencyMaxMs, clamped);
  commit({
    ...snapshot,
    framesSent: snapshot.framesSent + 1,
    lastFrameAt: Date.now(),
    latencyMs: Math.round(ema * 10) / 10,
    latencyMaxMs: Math.round(peak * 10) / 10,
  });
}

const FAILURE_RING_MAX = 20;

export function reportDmxFailure(f: Omit<DmxConnectionFailure, 'at'> & { at?: number }) {
  const entry: DmxConnectionFailure = {
    at: f.at ?? Date.now(),
    reason: f.reason,
    message: f.message,
    action: f.action,
  };
  const log = [entry, ...snapshot.failureLog].slice(0, FAILURE_RING_MAX);
  commit({
    ...snapshot,
    framesFailed: snapshot.framesFailed + (f.reason === 'send-error' ? 1 : 0),
    lastError: entry,
    failureLog: log,
  });
}

export function clearDmxFailureLog() {
  commit({ ...snapshot, failureLog: EMPTY_FAILURES, lastError: null });
}
