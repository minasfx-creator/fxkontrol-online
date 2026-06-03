/**
 * FireOne IFMx-i32Q Hardware Bridge
 *
 * Connects the Virtual Module to real hardware via:
 * 1. Web Bluetooth BLE → ESP32 (curto alcance ~30m)
 * 2. BLE Long Range (Coded PHY) → ESP32 (~1km)
 * 3. WebSerial USB → ESP32/Arduino
 * 4. WebSocket → ESP32 Wi-Fi AP
 * 5. Wi-Fi Direct (P2P) → ESP32 (antena do celular como "rádio")
 * 6. Direct Relay → Arduino Nano via USB OTG
 *
 * ESP32 Firmware Protocol:
 *   FIRE:pin:durationMs\n     → fires igniter (responds "OK:FIRE:pin\n")
 *   BATCH:mask:durationMs\n   → fire multiple via bitmask
 *   GPIO:pin:HIGH|LOW\n       → set GPIO
 *   CONT:pin\n                → read continuity (responds "CONT:pin:ohms\n")
 *   CDS:pin\n                 → read cap voltage (responds "CDS:pin:volts\n")
 *   STATUS\n                  → responds "BAT:voltage;PINS:mask;RSSI:dbm\n"
 *   HEARTBEAT\n               → responds "PONG\n"
 *   VERSION\n                 → responds "VER:x.y.z\n"
 *   ESTOP\n                   → emergency stop all
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

// ─── Types ─────────────────────────────────────────────────────────────────

export type BridgeTransport =
  | 'ble' | 'ble_lr' | 'usb' | 'websocket' | 'wifi_direct' | 'direct_relay' | 'none';

export type BridgeCommandType =
  | 'FIRE' | 'BATCH' | 'GPIO' | 'ESTOP'                // Physical — never retried
  | 'CONT' | 'CDS' | 'STATUS' | 'HEARTBEAT' | 'VERSION' | 'CONFIRM' // Read — may retry
  | 'HANDSHAKE'                                         // Link lifecycle
  | 'UNKNOWN';                                          // Fallback for untyped/legacy callers

export type BridgeReasonCode =
  | 'NOT_CONNECTED'
  | 'LINK_NOT_HEALTHY'
  | 'TRANSPORT_DISCONNECTED'
  | 'STALE_SESSION'
  | 'RETRY_RATE_LIMITED'
  | 'HEARTBEAT_TIMEOUT'
  | 'COMMAND_TIMEOUT';

/** Retry rule shape consumed by COMMAND_POLICY entries. */
export interface BridgeRetryRule {
  maxRetries: number;
  perAttemptTimeoutMs: number;
}

export type LinkHealth = 'disconnected' | 'handshaking' | 'healthy';

// ─── Retry classification sets ─────────────────────────────────────────────

export const RETRYABLE_COMMAND_TYPES = new Set<BridgeCommandType>([
  'CONT', 'CDS', 'STATUS', 'HEARTBEAT', 'VERSION',
]);
export const NON_RETRYABLE_COMMAND_TYPES = new Set<BridgeCommandType>([
  'FIRE', 'BATCH', 'GPIO', 'ESTOP',
]);
export function isRetryableCommandType(t: BridgeCommandType): boolean {
  return RETRYABLE_COMMAND_TYPES.has(t);
}

// ─── Retry policy ──────────────────────────────────────────────────────────

export interface RetryPolicy {
  CONT: { maxRetries: number; perAttemptTimeoutMs: number };
  CDS:  { maxRetries: number; perAttemptTimeoutMs: number };
}

export const DEFAULT_RETRY_POLICY: RetryPolicy = {
  CONT: { maxRetries: 2, perAttemptTimeoutMs: 2000 },
  CDS:  { maxRetries: 2, perAttemptTimeoutMs: 2000 },
};

// ─── Rate limit ────────────────────────────────────────────────────────────

export interface RetryRateLimit {
  windowMs: number;
  maxRetriesPerKey: number;
  maxRetriesTotal: number;
}

export const DEFAULT_RETRY_RATE_LIMIT: RetryRateLimit = {
  windowMs: 60_000,
  maxRetriesPerKey: 10,
  maxRetriesTotal: 60,
};

// ─── Pending entry ─────────────────────────────────────────────────────────

interface PendingEntry {
  key: string;
  commandType: BridgeCommandType | 'CONFIRM';
  sessionId: number;
  createdAt: number;
  resolver: (val: string | false) => void;
}

// ─── Diagnostics ───────────────────────────────────────────────────────────

export interface BridgeDiagnostics {
  pendingCount: number;
  pendingKeys: string[];
  oldestPendingAgeMs: number;
  linkHealth: LinkHealth;
  sessionId: number;
  retryCount: number;
  retryByCommandType: Record<string, number>;
  retryByKey: Record<string, number>;
  rateLimitedByKey: Record<string, number>;
  rateLimitedTotal: number;
}

// ─── Status ────────────────────────────────────────────────────────────────

export interface BridgeStatus {
  transport: BridgeTransport;
  connected: boolean;
  deviceName: string;
  batteryVoltage?: number;
  firmwareVersion?: string;
  lastPing: number;
  txBytes: number;
  rxBytes: number;
  rssi?: number;
  estimatedDistance?: number;
  linkHealth: LinkHealth;
  sessionId: number;
  lastErrorCode?: BridgeReasonCode;
  diagnostics?: BridgeDiagnostics;
  /** Populated by the host hook after parsing MODEL:… from VER response. */
  deviceModel?: string;
  channelCount?: number;
  /** Human-readable last error string (UI mirror of lastErrorCode). */
  lastError?: string;
}

export type BridgeEventHandler = (event: string, data: unknown) => void;

// ─── Constants ─────────────────────────────────────────────────────────────

const BLE_SERVICE_UUID  = '0000ffe0-0000-1000-8000-00805f9b34fb';
const BLE_CHAR_TX_UUID  = '0000ffe1-0000-1000-8000-00805f9b34fb';
const BLE_CHAR_RX_UUID  = '0000ffe2-0000-1000-8000-00805f9b34fb';
const HEARTBEAT_INTERVAL      = 5_000;
const HEARTBEAT_REPLY_TIMEOUT = 3_000;
const FIRE_CONFIRM_TIMEOUT    = 2_000;
const HANDSHAKE_TIMEOUT       = 10_000;

// ─── FireOneHardwareBridge ─────────────────────────────────────────────────

export class FireOneHardwareBridge {
  // Transport state
  private transport: BridgeTransport = 'none';
  private connected = false;
  private deviceName = '';
  private firmwareVersion = '';
  private batteryVoltage?: number;
  private txBytes = 0;
  private rxBytes = 0;
  private lastPing = 0;
  private rssi?: number;
  private estimatedDistance?: number;

  // Hardware handles
  private bleDevice: any     = null;
  private bleCharTx: any     = null;
  private bleCharRx: any     = null;
  private serialPort: any    = null;
  private serialReader: any  = null;
  private serialWriter: any  = null;
  private ws: WebSocket | null = null;

  // Session hardening
  private sessionId         = 0;
  private connectingSessionId = 0;
  private linkHealth: LinkHealth = 'disconnected';
  private lastErrorCode?: BridgeReasonCode;

  // Pending resolves (keyed by expected response prefix)
  private pendingResolves: Map<string, PendingEntry> = new Map();

  // Event handler + response buffer
  private responseBuffer = '';
  private onEvent: BridgeEventHandler | null = null;

  // Reconnect tracking
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private rssiTimer: ReturnType<typeof setInterval> | null = null;
  private bleCharValueHandler: ((ev: any) => void) | null = null;
  private bleDisconnectHandler: (() => void) | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 3;
  private lastConnectArgs: { method: string; args?: any } | null = null;

  // Retry / observability
  private _retryPolicy: RetryPolicy = {
    CONT: { ...DEFAULT_RETRY_POLICY.CONT },
    CDS:  { ...DEFAULT_RETRY_POLICY.CDS  },
  };
  private _retryRateLimit: RetryRateLimit = { ...DEFAULT_RETRY_RATE_LIMIT };
  private _retryCount = 0;
  private _retryByCommandType: Record<string, number> = {};
  private _retryByKey: Record<string, number> = {};
  private _rateLimitedByKey: Record<string, number> = {};
  private _rateLimitedTotal = 0;
  /** Sliding window entries for rate limiting: { key, at } */
  private _retryWindow: Array<{ key: string; at: number }> = [];

  constructor(eventHandler?: BridgeEventHandler) {
    this.onEvent = eventHandler ?? null;
  }

  // ─── Connection ──────────────────────────────────────────────────────────

  async connectBLE(): Promise<boolean> {
    try {
      const nav = navigator as any;
      if (!nav.bluetooth) throw new Error('Web Bluetooth not supported');
      const device = await nav.bluetooth.requestDevice({
        filters: [{ services: [BLE_SERVICE_UUID] }],
        optionalServices: [BLE_SERVICE_UUID],
      });
      await this.setupBLEDevice(device, 'ble');
      return true;
    } catch (err) {
      console.warn('[HardwareBridge] BLE connect failed:', err);
      return false;
    }
  }

  async connectBLELongRange(): Promise<boolean> {
    try {
      const nav = navigator as any;
      if (!nav.bluetooth) throw new Error('Web Bluetooth not supported');
      const device = await nav.bluetooth.requestDevice({
        filters: [{ services: [BLE_SERVICE_UUID] }, { namePrefix: 'FXK' }],
        optionalServices: [BLE_SERVICE_UUID],
      });
      await this.setupBLEDevice(device, 'ble_lr');
      return true;
    } catch (err) {
      console.warn('[HardwareBridge] BLE LR connect failed:', err);
      return false;
    }
  }

  private async setupBLEDevice(device: any, transport: 'ble' | 'ble_lr'): Promise<void> {
    const server = await device.gatt!.connect();
    const service = await server.getPrimaryService(BLE_SERVICE_UUID);
    this.bleCharTx = await service.getCharacteristic(BLE_CHAR_TX_UUID);
    this.bleCharRx = await service.getCharacteristic(BLE_CHAR_RX_UUID);

    await this.bleCharRx.startNotifications();
    this.bleCharValueHandler = (event: any) => {
      const value = new TextDecoder().decode(event.target.value.buffer);
      this.handleResponse(value);
    };
    this.bleCharRx.addEventListener('characteristicvaluechanged', this.bleCharValueHandler);

    this.bleDisconnectHandler = () => this.handleDisconnect();
    device.addEventListener('gattserverdisconnected', this.bleDisconnectHandler);

    this.bleDevice = device;
    this.transport = transport;
    this.deviceName = device.name || (transport === 'ble_lr' ? 'FXK-LR' : 'ESP32-FXK');
    this.lastConnectArgs = { method: transport };
    this.reconnectAttempts = 0;
    await this.establishHealthyLink(transport, this.deviceName);
  }

  async connectUSB(baudRate = 115200): Promise<boolean> {
    try {
      if (!('serial' in navigator)) throw new Error('WebSerial not supported');
      const port = await (navigator as any).serial.requestPort();
      await port.open({ baudRate });
      this.serialPort = port;
      this.serialReader = port.readable!.getReader();
      this.serialWriter = port.writable!.getWriter();
      this.transport = 'usb';
      this.deviceName = 'ESP32-USB';
      this.lastConnectArgs = { method: 'usb' };
      this.reconnectAttempts = 0;
      this.readSerialLoop();
      await this.establishHealthyLink('usb', 'ESP32-USB');
      return true;
    } catch (err) {
      console.warn('[HardwareBridge] USB connect failed:', err);
      return false;
    }
  }

  async connectDirectRelay(baudRate = 115200): Promise<boolean> {
    try {
      if (!('serial' in navigator)) throw new Error('WebSerial not supported');
      const port = await (navigator as any).serial.requestPort();
      await port.open({ baudRate });
      this.serialPort = port;
      this.serialReader = port.readable!.getReader();
      this.serialWriter = port.writable!.getWriter();
      this.transport = 'direct_relay';
      this.deviceName = 'DirectRelay-USB';
      this.lastConnectArgs = { method: 'direct_relay' };
      this.reconnectAttempts = 0;
      this.readSerialLoop();
      await this.establishHealthyLink('direct_relay', 'DirectRelay-USB');
      return true;
    } catch (err) {
      console.warn('[HardwareBridge] Direct Relay connect failed:', err);
      return false;
    }
  }

  async connectWebSocket(url = 'ws://192.168.4.1:81'): Promise<boolean> {
    const ok = await this.tryWebSocketConnect(url, 'websocket', 5000);
    if (ok) {
      this.lastConnectArgs = { method: 'websocket', args: url };
      this.reconnectAttempts = 0;
    }
    return ok;
  }

  async connectWiFiDirect(url?: string): Promise<boolean> {
    const endpoints = [
      url,
      'ws://fxk-esp32.local:81',
      'ws://192.168.4.1:81',
      'ws://192.168.1.1:81',
    ].filter(Boolean) as string[];
    for (const endpoint of endpoints) {
      const ok = await this.tryWebSocketConnect(endpoint, 'wifi_direct', 3000);
      if (ok) {
        this.lastConnectArgs = { method: 'wifi_direct', args: endpoint };
        this.reconnectAttempts = 0;
        return true;
      }
    }
    return false;
  }

  private async tryWebSocketConnect(url: string, transport: BridgeTransport, timeout = 5000): Promise<boolean> {
    return new Promise((resolve) => {
      try {
        const ws = new WebSocket(url);
        const timer = setTimeout(() => { ws.close(); resolve(false); }, timeout);
        ws.onopen = () => {
          clearTimeout(timer);
          this.ws = ws;
          this.transport = transport;
          this.deviceName = `FXK-${transport === 'wifi_direct' ? 'P2P' : 'WS'}(${url})`;
          this.lastPing = Date.now();
          this.establishHealthyLink(transport, this.deviceName).then(resolve);
        };
        ws.onmessage = (ev) => this.handleResponse(String(ev.data));
        ws.onclose   = () => { clearTimeout(timer); this.handleDisconnect(); };
        ws.onerror   = () => { clearTimeout(timer); resolve(false); };
      } catch { resolve(false); }
    });
  }

  async disconnect(): Promise<void> {
    this.lastConnectArgs = null; // Prevent auto-reconnect
    this.stopHeartbeat();
    this.stopRssiPolling();
    if (this.bleCharRx && this.bleCharValueHandler) {
      this.bleCharRx.removeEventListener('characteristicvaluechanged', this.bleCharValueHandler);
      this.bleCharValueHandler = null;
    }
    if (this.bleDevice && this.bleDisconnectHandler) {
      this.bleDevice.removeEventListener('gattserverdisconnected', this.bleDisconnectHandler);
      this.bleDisconnectHandler = null;
    }
    if (this.bleDevice?.gatt?.connected) this.bleDevice.gatt.disconnect();
    if (this.serialReader) { await this.serialReader.cancel().catch(() => {}); this.serialReader = null; }
    if (this.serialWriter) { await this.serialWriter.close().catch(() => {}); this.serialWriter = null; }
    if (this.serialPort)   { await this.serialPort.close().catch(() => {});   this.serialPort   = null; }
    if (this.ws)           { this.ws.close(); this.ws = null; }
    this.handleDisconnect();
  }

  // ─── Commands ────────────────────────────────────────────────────────────

  async fire(pin: number, durationMs: number): Promise<boolean> {
    if (!this.connected) {
      this.lastErrorCode = 'NOT_CONNECTED';
      return false;
    }
    if (this.linkHealth !== 'healthy') {
      this.lastErrorCode = 'LINK_NOT_HEALTHY';
      return false;
    }
    return this.sendAndWaitConfirm(`FIRE:${pin}:${durationMs}\n`, `OK:FIRE:${pin}`, 'FIRE');
  }

  async fireBatch(mask: number, durationMs: number): Promise<boolean> {
    if (!this.connected) { this.lastErrorCode = 'NOT_CONNECTED'; return false; }
    if (this.linkHealth !== 'healthy') { this.lastErrorCode = 'LINK_NOT_HEALTHY'; return false; }
    const maskHex = (mask >>> 0).toString(16).padStart(8, '0');
    return this.sendAndWaitConfirm(`BATCH:${maskHex}:${durationMs}\n`, 'OK:BATCH', 'BATCH');
  }

  async eStop(): Promise<boolean> {
    this.onEvent?.('estop_attempt', {
      linkHealth: this.linkHealth,
      connected: this.connected,
      transport: this.transport,
      sessionId: this.sessionId,
      at: Date.now(),
    });
    const ok = await this.sendCommand('ESTOP\n');
    this.onEvent?.('estop_result', { ok, sessionId: this.sessionId, at: Date.now() });
    return ok;
  }

  async readContinuity(pin: number): Promise<number> {
    const p = this._retryPolicy.CONT;
    return this.readWithRetry('CONT', pin, p.maxRetries, p.perAttemptTimeoutMs);
  }

  async readCdsVoltage(pin: number): Promise<number> {
    const p = this._retryPolicy.CDS;
    return this.readWithRetry('CDS', pin, p.maxRetries, p.perAttemptTimeoutMs);
  }

  async setGpio(pin: number, high: boolean): Promise<boolean> {
    return this.sendCommand(`GPIO:${pin}:${high ? 'HIGH' : 'LOW'}\n`);
  }

  async requestStatus(): Promise<void> {
    await this.sendCommand('STATUS\n');
  }

  // ─── Public accessors ────────────────────────────────────────────────────

  isHealthy(): boolean {
    return this.connected && this.linkHealth === 'healthy';
  }

  getStatus(): BridgeStatus {
    return {
      transport:         this.transport,
      connected:         this.connected,
      deviceName:        this.deviceName,
      batteryVoltage:    this.batteryVoltage,
      firmwareVersion:   this.firmwareVersion,
      lastPing:          this.lastPing,
      txBytes:           this.txBytes,
      rxBytes:           this.rxBytes,
      rssi:              this.rssi,
      estimatedDistance: this.estimatedDistance,
      linkHealth:        this.linkHealth,
      sessionId:         this.sessionId,
      lastErrorCode:     this.lastErrorCode,
      diagnostics:       this.getDiagnostics(),
    };
  }

  getDiagnostics(): BridgeDiagnostics {
    const now = Date.now();
    const entries = Array.from(this.pendingResolves.entries());
    const oldestAge = entries.length > 0
      ? Math.max(0, now - Math.min(...entries.map(([, e]) => e.createdAt)))
      : 0;
    return {
      pendingCount:       this.pendingResolves.size,
      pendingKeys:        entries.map(([k]) => k),
      oldestPendingAgeMs: oldestAge,
      linkHealth:         this.linkHealth,
      sessionId:          this.sessionId,
      retryCount:         this._retryCount,
      retryByCommandType: { ...this._retryByCommandType },
      retryByKey:         { ...this._retryByKey },
      rateLimitedByKey:   { ...this._rateLimitedByKey },
      rateLimitedTotal:   this._rateLimitedTotal,
    };
  }

  setRetryPolicy(policy: Partial<RetryPolicy>): void {
    if (policy.CONT) this._retryPolicy.CONT = { ...this._retryPolicy.CONT, ...policy.CONT };
    if (policy.CDS)  this._retryPolicy.CDS  = { ...this._retryPolicy.CDS,  ...policy.CDS  };
  }

  getRetryPolicy(): RetryPolicy {
    return {
      CONT: { ...this._retryPolicy.CONT },
      CDS:  { ...this._retryPolicy.CDS  },
    };
  }

  setRetryRateLimit(limit: Partial<RetryRateLimit>): void {
    this._retryRateLimit = { ...this._retryRateLimit, ...limit };
  }

  // ─── Private — handshake ─────────────────────────────────────────────────

  /**
   * Complete the session handshake by sending HEARTBEAT and waiting for PONG.
   * On success: sets connected=true, linkHealth='healthy', increments sessionId.
   * On failure (timeout / stale): returns false.
   */
  private async establishHealthyLink(transport: BridgeTransport, deviceName: string): Promise<boolean> {
    const attemptSessionId = this.connectingSessionId;
    this.linkHealth = 'handshaking';

    return new Promise<boolean>((resolve) => {
      let settled = false;
      const settle = (ok: boolean) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };

      const timeoutId = setTimeout(() => {
        this.pendingResolves.delete('PONG');
        settle(false);
      }, HANDSHAKE_TIMEOUT);

      this.pendingResolves.set('PONG', {
        key:         'PONG',
        commandType: 'HEARTBEAT',
        sessionId:   attemptSessionId,
        createdAt:   Date.now(),
        resolver: (val: string | false) => {
          clearTimeout(timeoutId);

          if (val === false) {
            // Transport disconnected mid-handshake
            settle(false);
            return;
          }

          // Stale session check — another connect attempt invalidated this one
          if (this.connectingSessionId !== attemptSessionId) {
            this.lastErrorCode = 'STALE_SESSION';
            settle(false);
            return;
          }

          // Successful handshake
          this.connected  = true;
          this.linkHealth = 'healthy';
          this.sessionId++;
          this.lastErrorCode = undefined;
          this.lastPing = Date.now();
          this.onEvent?.('connected', { transport, device: deviceName });
          this.startHeartbeat();
          if (transport === 'ble' || transport === 'ble_lr') this.startRssiPolling();
          settle(true);
        },
      });

      this.sendCommand('HEARTBEAT\n');
    });
  }

  // ─── Private — retry ─────────────────────────────────────────────────────

  private async readWithRetry(
    commandType: 'CONT' | 'CDS',
    pin: number,
    maxRetries: number,
    perAttemptTimeoutMs: number,
  ): Promise<number> {
    const key             = `${commandType}:${pin}`;
    const entrySessionId  = this.sessionId;
    let lastReason: 'timeout' | 'parse_miss' = 'timeout';

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      if (attempt > 0) {
        // Rate limit check
        const limitScope = this._checkRateLimit(key);
        if (limitScope) {
          this.lastErrorCode = 'RETRY_RATE_LIMITED';
          this._rateLimitedByKey[key] = (this._rateLimitedByKey[key] ?? 0) + 1;
          this._rateLimitedTotal++;
          this.onEvent?.('retry_rate_limited', { key, scope: limitScope, at: Date.now() });
          return 0;
        }

        // Abort if link went unhealthy or session changed
        if (this.linkHealth !== 'healthy' || this.sessionId !== entrySessionId) return 0;

        // Record retry
        this._retryCount++;
        this._retryByCommandType[commandType] = (this._retryByCommandType[commandType] ?? 0) + 1;
        this._retryByKey[key] = (this._retryByKey[key] ?? 0) + 1;
        this._recordRetryTimestamp(key);

        this.onEvent?.('retry', {
          commandType,
          key,
          attempt,
          maxRetries,
          linkHealth:  this.linkHealth,
          reason:      lastReason,
          at:          Date.now(),
          sessionId:   this.sessionId,
        });
      }

      const result = await this._sendReadOnce(commandType, pin, key, entrySessionId, perAttemptTimeoutMs);
      if (result.ok) return result.value;
      lastReason = result.reason;
    }

    return 0;
  }

  private _sendReadOnce(
    commandType: 'CONT' | 'CDS',
    pin: number,
    key: string,
    entrySessionId: number,
    timeoutMs: number,
  ): Promise<{ ok: boolean; value: number; reason: 'timeout' | 'parse_miss' }> {
    return new Promise((resolve) => {
      let settled = false;
      const settle = (r: { ok: boolean; value: number; reason: 'timeout' | 'parse_miss' }) => {
        if (settled) return;
        settled = true;
        resolve(r);
      };

      const timeoutId = setTimeout(() => {
        this.pendingResolves.delete(key);
        settle({ ok: false, value: 0, reason: 'timeout' });
      }, timeoutMs);

      this.pendingResolves.set(key, {
        key,
        commandType,
        sessionId: entrySessionId,
        createdAt: Date.now(),
        resolver: (val: string | false) => {
          clearTimeout(timeoutId);
          if (val === false) {
            settle({ ok: false, value: 0, reason: 'timeout' });
            return;
          }
          const parts = val.split(':');
          if (parts.length < 3) {
            settle({ ok: false, value: 0, reason: 'parse_miss' });
            return;
          }
          const v = parseFloat(parts[2]);
          settle({ ok: true, value: isNaN(v) ? 0 : v, reason: 'timeout' });
        },
      });

      this.sendCommand(`${commandType}:${pin}\n`);
    });
  }

  // ─── Private — rate limit helpers ────────────────────────────────────────

  private _checkRateLimit(key: string): 'per_key' | 'total' | null {
    const now         = Date.now();
    const windowStart = now - this._retryRateLimit.windowMs;
    // Prune expired entries
    this._retryWindow = this._retryWindow.filter((r) => r.at >= windowStart);

    const perKey = this._retryWindow.filter((r) => r.key === key).length;
    if (perKey >= this._retryRateLimit.maxRetriesPerKey) return 'per_key';
    if (this._retryWindow.length >= this._retryRateLimit.maxRetriesTotal) return 'total';
    return null;
  }

  private _recordRetryTimestamp(key: string): void {
    this._retryWindow.push({ key, at: Date.now() });
  }

  // ─── Private — sendAndWaitConfirm ────────────────────────────────────────

  private async sendAndWaitConfirm(
    cmd: string,
    confirmKey: string,
    commandType: BridgeCommandType,
  ): Promise<boolean> {
    const entrySessionId = this.sessionId;
    return new Promise<boolean>((resolve) => {
      let settled = false;
      const settle = (ok: boolean) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };

      this.pendingResolves.set(confirmKey, {
        key:         confirmKey,
        commandType,
        sessionId:   entrySessionId,
        createdAt:   Date.now(),
        resolver: (val: string | false) => settle(val !== false),
      });

      this.sendCommand(cmd);

      setTimeout(() => {
        if (this.pendingResolves.has(confirmKey)) this.pendingResolves.delete(confirmKey);
        settle(false);
      }, FIRE_CONFIRM_TIMEOUT);
    });
  }

  // ─── Private — handleResponse ────────────────────────────────────────────

  private handleResponse(data: string): void {
    this.rxBytes += data.length;
    this.lastPing = Date.now();
    this.responseBuffer += data;

    const lines = this.responseBuffer.split('\n');
    this.responseBuffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      // Parse telemetry frames
      if (trimmed.startsWith('VER:')) {
        this.firmwareVersion = trimmed.substring(4);
        this.onEvent?.('firmware_version', this.firmwareVersion);
        continue;
      }
      if (trimmed.startsWith('BAT:')) {
        this.batteryVoltage = parseFloat(trimmed.substring(4));
      }
      if (trimmed.startsWith('RSSI:')) {
        this.rssi = parseInt(trimmed.substring(5));
        this.estimatedDistance = this.estimateDistance(this.rssi);
      }

      // Match against pending resolvers
      for (const [key, entry] of this.pendingResolves) {
        if (trimmed.startsWith(key) || trimmed === key) {
          // Stale session check — skip for HEARTBEAT (handshake manages its own)
          if (entry.commandType !== 'HEARTBEAT' && entry.sessionId < this.sessionId) {
            this.onEvent?.('stale_response_dropped', {
              key,
              sessionId:        entry.sessionId,
              currentSessionId: this.sessionId,
            });
            this.pendingResolves.delete(key);
            break;
          }
          entry.resolver(trimmed);
          this.pendingResolves.delete(key);
          break;
        }
      }

      this.onEvent?.('data', trimmed);
    }
  }

  // ─── Private — handleDisconnect ──────────────────────────────────────────

  private handleDisconnect(): void {
    const wasConnected = this.connected;
    this.connected          = false;
    this.linkHealth         = 'disconnected';
    this.lastErrorCode      = 'TRANSPORT_DISCONNECTED';
    this.connectingSessionId++;   // Invalidate any in-flight handshake attempt
    this.transport          = 'none';
    this.stopHeartbeat();
    this.stopRssiPolling();

    // Drain all pending resolves — prevents false confirms on reconnect
    for (const entry of this.pendingResolves.values()) {
      entry.resolver(false);
    }
    this.pendingResolves.clear();

    this.onEvent?.('disconnected', {
      reasonCode:  'TRANSPORT_DISCONNECTED' as BridgeReasonCode,
      transport:   'none',
      linkHealth:  'disconnected',
      sessionId:   this.sessionId,
      at:          Date.now(),
    });

    if (wasConnected && this.lastConnectArgs) {
      this.attemptReconnect();
    }
  }

  // ─── Private — heartbeat ─────────────────────────────────────────────────

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(async () => {
      if (!this.connected || this.linkHealth !== 'healthy') return;
      const hbSessionId = this.sessionId;
      const responded = await new Promise<boolean>((resolve) => {
        let done = false;
        const key = 'PONG';

        const timeoutId = setTimeout(() => {
          if (!done) {
            done = true;
            this.pendingResolves.delete(key);
            resolve(false);
          }
        }, HEARTBEAT_REPLY_TIMEOUT);

        this.pendingResolves.set(key, {
          key,
          commandType: 'HEARTBEAT',
          sessionId:   hbSessionId,
          createdAt:   Date.now(),
          resolver: (val: string | false) => {
            clearTimeout(timeoutId);
            if (!done) { done = true; resolve(val !== false); }
          },
        });
        this.sendCommand('HEARTBEAT\n');
      });

      if (!responded && this.connected) {
        console.warn('[HardwareBridge] Heartbeat timeout — disconnecting');
        this.handleDisconnect();
        this.onEvent?.('heartbeat_timeout', null);
      }
    }, HEARTBEAT_INTERVAL);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) { clearInterval(this.heartbeatTimer); this.heartbeatTimer = null; }
  }

  // ─── Private — RSSI polling ──────────────────────────────────────────────

  private startRssiPolling(): void {
    this.stopRssiPolling();
    if (this.transport !== 'ble' && this.transport !== 'ble_lr') return;
    this.rssiTimer = setInterval(async () => {
      if (!this.connected || !this.bleDevice?.gatt?.connected) return;
      try { await this.sendCommand('STATUS\n'); } catch { /* ignore */ }
    }, 3000);
  }

  private stopRssiPolling(): void {
    if (this.rssiTimer) { clearInterval(this.rssiTimer); this.rssiTimer = null; }
  }

  private estimateDistance(rssi: number): number {
    const txPower = -59;
    const n       = 2.0;
    return Math.round(Math.pow(10, (txPower - rssi) / (10 * n)) * 10) / 10;
  }

  // ─── Private — reconnect ─────────────────────────────────────────────────

  private async attemptReconnect(): Promise<void> {
    if (!this.lastConnectArgs || this.reconnectAttempts >= this.maxReconnectAttempts) return;
    this.reconnectAttempts++;
    const delay = Math.pow(2, this.reconnectAttempts) * 1000;
    this.onEvent?.('reconnecting', { attempt: this.reconnectAttempts, delay });
    await new Promise((r) => setTimeout(r, delay));
    let ok = false;
    switch (this.lastConnectArgs.method) {
      case 'ble':          ok = await this.connectBLE(); break;
      case 'ble_lr':       ok = await this.connectBLELongRange(); break;
      case 'websocket':    ok = await this.connectWebSocket(this.lastConnectArgs.args); break;
      case 'wifi_direct':  ok = await this.connectWiFiDirect(this.lastConnectArgs.args); break;
    }
    if (!ok && this.reconnectAttempts < this.maxReconnectAttempts) {
      this.attemptReconnect();
    }
  }

  // ─── Private — sendCommand ───────────────────────────────────────────────

  private async sendCommand(cmd: string): Promise<boolean> {
    const bytes = new TextEncoder().encode(cmd);
    this.txBytes += bytes.length;
    try {
      switch (this.transport) {
        case 'ble':
        case 'ble_lr':
          if (this.bleCharTx) { await this.bleCharTx.writeValue(bytes); return true; }
          break;
        case 'usb':
        case 'direct_relay':
          if (this.serialWriter) { await this.serialWriter.write(bytes); return true; }
          break;
        case 'websocket':
        case 'wifi_direct':
          if (this.ws?.readyState === WebSocket.OPEN) { this.ws.send(cmd); return true; }
          break;
      }
    } catch (err) {
      console.warn('[HardwareBridge] Send failed:', err);
    }
    return false;
  }

  private async readSerialLoop(): Promise<void> {
    const reader = this.serialReader;
    if (!reader) return;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done || !value) break;
        this.handleResponse(new TextDecoder().decode(value));
      }
    } catch { /* Port closed */ }
  }
}
