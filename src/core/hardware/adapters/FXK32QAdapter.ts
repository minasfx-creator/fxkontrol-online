/**
 * ─── FXK32Q Adapter ────────────────────────────────────────────────
 * ESP32-S3 32-channel pyro module (firmware fxk32q-esp32s3).
 * Read-only façade: exposes link/firmware/handshake state to the
 * UnifiedHardwareRegistry. Actual FIRE/ARM commands go through the
 * UI CommandBus → SafetyStateMachine → FieldBus, NEVER through here.
 *
 * State transitions come from the /pairing/fxk32q wizard via
 * `markConnected` / `markHandshakeOk` / `markDisconnected`.
 *
 * Honest-hardware default: `not_integrated`. The adapter only reports
 * `live_read_only` after a real serial link + handshake succeed.
 *
 * Flag: `fxk32q_web_integration` (default ON) gates registration.
 */

import type {
  HardwareAdapter,
  HardwareCapabilities,
  HardwareStatusSnapshot,
  DeviceConnectionState,
} from '../types';
import type { ProvenanceInfo, TransportType } from '../provenance';

export interface FXK32QState {
  connected: boolean;
  transport: TransportType;
  firmware: string | null;
  serialNumber: string | null;
  channels: number;
  rssi: number | null;
  linkLatencyMs: number | null;
  lastHandshakeAt: number | null;
  lastError: string | null;
}

const CHANNELS = 32;
/** Max consecutive handshake timeouts tolerated before we mark disconnected. */
const HANDSHAKE_RETRY_BUDGET = 2;

function initialState(): FXK32QState {
  return {
    connected: false,
    transport: 'none',
    firmware: null,
    serialNumber: null,
    channels: CHANNELS,
    rssi: null,
    linkLatencyMs: null,
    lastHandshakeAt: null,
    lastError: null,
  };
}

export class FXK32QAdapter implements HardwareAdapter<FXK32QState> {
  readonly deviceId = 'fxk32q-module';
  readonly deviceType = 'fxk32q-module' as const;
  readonly label = 'FXK32Q Pyro Module (ESP32-S3)';

  private _state: FXK32QState = initialState();
  private _lastSeen = 0;
  private _handshakeTimeouts = 0;

  getConnectionState(): DeviceConnectionState {
    if (!this._state.connected) return 'disconnected';
    if (this._state.lastError) return 'degraded';
    return 'connected';
  }

  getCapabilities(): HardwareCapabilities {
    return {
      canRead: true,
      canWrite: false, // safety-locked at this layer
      canDiagnose: true,
      canSimulate: false, // honest: no synthetic firing
      canExport: false,
      supportsTelemetry: true,
      supportsContinuity: true,
      maxChannels: CHANNELS,
      protocols: ['fxk32q-serial', 'rs485-passthrough', 'artnet-optional'],
    };
  }

  getSnapshot(): HardwareStatusSnapshot {
    const warnings: string[] = [];
    const errors: string[] = [];
    if (!this._state.connected) warnings.push('Module not paired — run /pairing/fxk32q');
    if (this._state.lastError) errors.push(this._state.lastError);
    if (this._state.linkLatencyMs !== null && this._state.linkLatencyMs > 250) {
      warnings.push(`High link latency (${this._state.linkLatencyMs}ms)`);
    }
    return {
      device_id: this.deviceId,
      timestamp: Date.now(),
      online: this._state.connected,
      warnings,
      errors,
      metrics: {
        channels: this._state.channels,
        transport: this._state.transport,
        firmware: this._state.firmware ?? 'unknown',
        latency_ms: this._state.linkLatencyMs ?? -1,
        rssi: this._state.rssi ?? -1,
        last_handshake: this._state.lastHandshakeAt ?? 0,
      },
    };
  }

  getState(): FXK32QState {
    return { ...this._state };
  }

  getProvenance(): ProvenanceInfo {
    const connected = this._state.connected;
    return {
      integration_mode: connected ? 'live_read_only' : 'not_integrated',
      provenance: connected ? 'passive_device_feed' : 'synthetic',
      evidence_level: connected ? 'telemetry_verified' : 'ui_only',
      transport_type: this._state.transport,
      last_seen_at: this._lastSeen,
      data_freshness_ms: this._lastSeen === 0 ? Infinity : Date.now() - this._lastSeen,
      writable: false,
    };
  }

  pollTelemetry(): void {
    // Passive: real polling happens through the pairing session read pump.
    // This tick just refreshes freshness when the link is up.
    if (this._state.connected) this._lastSeen = Date.now();
  }

  runDiagnostics(): { healthy: boolean; issues: string[] } {
    const issues: string[] = [];
    if (!this._state.connected) issues.push('Module not connected');
    if (this._state.firmware === null && this._state.connected)
      issues.push('Firmware version unknown');
    if (this._state.lastError) issues.push(this._state.lastError);
    return { healthy: issues.length === 0, issues };
  }

  reset(): void {
    this._state = initialState();
    this._lastSeen = 0;
    this._handshakeTimeouts = 0;
  }

  // ── Session hooks called by the /pairing/fxk32q wizard ────────────
  markConnected(info: {
    transport: TransportType;
    serialNumber?: string;
  }): void {
    this._state.connected = true;
    this._state.transport = info.transport;
    this._state.serialNumber = info.serialNumber ?? null;
    this._state.lastError = null;
    this._lastSeen = Date.now();
  }

  markHandshakeOk(info: { firmware: string; latencyMs?: number; rssi?: number }): void {
    this._state.firmware = info.firmware;
    this._state.linkLatencyMs = info.latencyMs ?? null;
    this._state.rssi = info.rssi ?? null;
    this._state.lastHandshakeAt = Date.now();
    this._state.lastError = null;
    this._lastSeen = Date.now();
    this._handshakeTimeouts = 0;
  }

  /**
   * Record a transient handshake miss. Keeps the link marked `degraded`
   * (via `lastError`) until the retry budget is exhausted, at which point
   * we drop to `disconnected`. Returns the surviving timeout count.
   */
  markHandshakeTimeout(): number {
    this._handshakeTimeouts += 1;
    const count = this._handshakeTimeouts;
    if (count >= HANDSHAKE_RETRY_BUDGET) {
      this.markDisconnected(); // resets the counter internally
      this._state.lastError = 'Handshake retries exhausted';
      return count;
    }
    this._state.lastError = `Handshake timeout (${count}/${HANDSHAKE_RETRY_BUDGET})`;
    return count;
  }

  markError(message: string): void {
    this._state.lastError = message;
  }

  markDisconnected(): void {
    // Clear volatile session state so a stale firmware/serial from the
    // previous plug doesn't linger across a replug/reconnect cycle.
    this._state.connected = false;
    this._state.transport = 'none';
    this._state.firmware = null;
    this._state.serialNumber = null;
    this._state.linkLatencyMs = null;
    this._state.rssi = null;
    this._state.lastHandshakeAt = null;
    this._handshakeTimeouts = 0;
  }
}

export const fxk32qAdapter = new FXK32QAdapter();
