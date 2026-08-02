/**
 * ─── Field Bus — Multi-Transport Abstraction ────────────────────────
 * Routes commands through WiFi (primary), RS-485 (backup), Relay (fallback).
 * Auto-failover with heartbeat monitoring.
 * All transitions logged to BlackBox.
 */

import { blackbox } from '@/core/reliability/blackBoxRecorder';
import { isArtNetAvailable, sendArtNet, type ArtNetSendResult } from './artnetMockDriver';

export interface TransportMessage {
  type: 'pyro' | 'drone' | 'dmx' | 'heartbeat' | 'estop';
  payload: unknown;
  timestamp?: number;
}

export type TransportId = 'wifi' | 'rs485' | 'relay' | 'artnet';

interface Transport {
  id: TransportId;
  send(msg: TransportMessage): boolean;
  isAlive(): boolean;
  lastHeartbeat: number;
  /** Transportes excluídos do anel de failover automático. */
  failoverEligible: boolean;
}

export interface FieldBusState {
  activeTransport: TransportId;
  transports: Record<TransportId, { alive: boolean; lastHeartbeat: number }>;
  failoverCount: number;
  messagesSent: number;
  localBufferSize: number;
  /** Última causa de falha registrada (transporte + motivo). */
  lastFailure: { transport: TransportId; reason: string; at: number } | null;
}


const HEARTBEAT_TIMEOUT = 2000;   // 2s no heartbeat → switch
const FAILOVER_CHECK_MS = 500;
/** Teto do buffer local — evita crescimento ilimitado com todos os links caídos. */
const MAX_LOCAL_BUFFER = 500;

export class FieldBus {
  private _transports: Transport[] = [];
  private _activeIdx = 0;
  private _failoverCount = 0;
  private _messagesSent = 0;
  private _localBuffer: TransportMessage[] = [];
  private _checkInterval: ReturnType<typeof setInterval> | null = null;
  private _lastFailure: FieldBusState['lastFailure'] = null;


  constructor() {
    // Register default transports (simulated — real impl would use WebSocket/Serial)
    this._transports = [
      this._createTransport('wifi'),
      this._createTransport('rs485'),
      this._createTransport('relay'),
      this._createArtNetTransport(),
    ];
  }

  private _createTransport(id: TransportId): Transport {
    return {
      id,
      send: (_msg: TransportMessage) => true, // Simulated: always succeeds
      isAlive: () => true,                     // Simulated: always alive
      lastHeartbeat: Date.now(),
      failoverEligible: true,
    };
  }

  /**
   * Art-Net: driver estrito. Enquanto o firmware fxk32q_artnet não estiver
   * acoplado, o transporte se declara OFFLINE e recusa graciosamente cada
   * frame — nunca finge sucesso e nunca pendura a fila do CommandBus.
   */
  private _createArtNetTransport(): Transport {
    return {
      id: 'artnet',
      send: (msg: TransportMessage) => {
        const payload = msg.payload as { universe?: number; data?: number[] } | undefined;
        const res: ArtNetSendResult = sendArtNet(
          payload?.universe ?? 0,
          payload?.data ?? [0],
        );
        if (!res.ok) {
          this._recordFailure('artnet', res.reason ?? res.code ?? 'Art-Net indisponível');
        }
        return res.ok;
      },
      isAlive: () => isArtNetAvailable(),
      lastHeartbeat: 0,
      failoverEligible: false, // nunca vira transporte ativo por failover automático
    };
  }

  private _recordFailure(transport: TransportId, reason: string): void {
    const prev = this._lastFailure;
    this._lastFailure = { transport, reason, at: Date.now() };
    // Rate-limit: só registra no black box quando a causa muda.
    if (!prev || prev.transport !== transport || prev.reason !== reason) {
      blackbox.record('net', `FieldBus: falha em ${transport} — ${reason}`);
    }
  }

  /** Chamada protegida — um transporte que lança nunca derruba o bus. */
  private _safeSend(t: Transport, msg: TransportMessage): boolean {
    try {
      return t.send(msg) === true;
    } catch (err) {
      this._recordFailure(t.id, err instanceof Error ? err.message : String(err));
      return false;
    }
  }

  private _safeIsAlive(t: Transport): boolean {
    try {
      return t.isAlive() === true;
    } catch {
      return false;
    }
  }

  /** Start heartbeat monitoring. */
  startMonitoring(): void {
    if (this._checkInterval) return;
    this._checkInterval = setInterval(() => this._checkHealth(), FAILOVER_CHECK_MS);
    blackbox.record('net', 'FieldBus: monitoring started');
  }

  /** Stop heartbeat monitoring. */
  stopMonitoring(): void {
    if (this._checkInterval) {
      clearInterval(this._checkInterval);
      this._checkInterval = null;
    }
  }

  private _checkHealth(): void {
    const now = Date.now();
    const active = this._transports[this._activeIdx];

    if (!this._safeIsAlive(active) || (now - active.lastHeartbeat > HEARTBEAT_TIMEOUT)) {
      // Try next transport
      for (let i = 0; i < this._transports.length; i++) {
        const idx = (this._activeIdx + 1 + i) % this._transports.length;
        const t = this._transports[idx];
        if (!t.failoverEligible) continue;
        if (this._safeIsAlive(t) && (now - t.lastHeartbeat <= HEARTBEAT_TIMEOUT)) {
          const from = active.id;
          this._activeIdx = idx;
          this._failoverCount++;
          blackbox.record('net', `FieldBus: failover ${from} → ${t.id}`, { failoverCount: this._failoverCount });
          this._flushLocalBuffer();
          return;
        }
      }
      // All transports down
      this._recordFailure(active.id, 'todos os transportes elegíveis offline');
      blackbox.record('emergency', 'FieldBus: ALL TRANSPORTS DOWN');
    }
  }

  /** Send a message through the active transport. Buffers locally if all down. */
  send(msg: TransportMessage): boolean {
    msg.timestamp = Date.now();
    const active = this._transports[this._activeIdx];

    if (this._safeIsAlive(active)) {
      if (this._safeSend(active, msg)) {
        this._messagesSent++;
        return true;
      }
    } else {
      this._recordFailure(active.id, 'transporte ativo offline');
    }

    // Buffer locally
    this._localBuffer.push(msg);
    if (this._localBuffer.length > MAX_LOCAL_BUFFER) this._localBuffer.shift();
    if (this._localBuffer.length <= 1) {
      blackbox.record('net', 'FieldBus: buffering locally (transport down)');
    }
    return false;
  }

  /**
   * Envio explícito por transporte (não altera o transporte ativo).
   * Devolve falha tipada — usado por camadas que precisam saber a causa.
   */
  sendVia(id: TransportId, msg: TransportMessage): { ok: boolean; reason?: string } {
    const t = this._transports.find(tr => tr.id === id);
    if (!t) return { ok: false, reason: `Transporte desconhecido: ${id}` };
    if (!this._safeIsAlive(t)) {
      const reason = id === 'artnet'
        ? 'Art-Net indisponível: firmware fxk32q_artnet não acoplado (Fase 3 pendente).'
        : `Transporte ${id} offline`;
      this._recordFailure(id, reason);
      return { ok: false, reason };
    }
    msg.timestamp = Date.now();
    const ok = this._safeSend(t, msg);
    if (ok) this._messagesSent++;
    return ok ? { ok } : { ok: false, reason: this._lastFailure?.reason };
  }

  private _flushLocalBuffer(): void {
    if (this._localBuffer.length === 0) return;
    const active = this._transports[this._activeIdx];
    const count = this._localBuffer.length;
    for (const msg of this._localBuffer) {
      if (this._safeSend(active, msg)) this._messagesSent++;
    }
    this._localBuffer.length = 0;
    blackbox.record('net', `FieldBus: flushed ${count} buffered messages`);
  }


  /** Record a heartbeat for a transport. */
  heartbeat(id: TransportId): void {
    const t = this._transports.find(tr => tr.id === id);
    if (t) t.lastHeartbeat = Date.now();
  }

  /** Check if any transport is alive. */
  isAlive(): boolean {
    return this._transports.some(t => t.isAlive());
  }

  getActiveTransport(): TransportId {
    return this._transports[this._activeIdx].id;
  }

  /** Última causa de falha conhecida (para UI/diagnóstico). */
  getLastFailure(): FieldBusState['lastFailure'] {
    return this._lastFailure ? { ...this._lastFailure } : null;
  }

  getState(): FieldBusState {
    const transports = {} as FieldBusState['transports'];
    for (const t of this._transports) {
      transports[t.id] = { alive: this._safeIsAlive(t), lastHeartbeat: t.lastHeartbeat };
    }
    return {
      activeTransport: this._transports[this._activeIdx].id,
      transports,
      failoverCount: this._failoverCount,
      messagesSent: this._messagesSent,
      localBufferSize: this._localBuffer.length,
      lastFailure: this.getLastFailure(),
    };
  }

}

export const fieldBus = new FieldBus();
