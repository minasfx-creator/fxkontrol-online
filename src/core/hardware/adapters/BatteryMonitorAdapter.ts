/**
 * ─── Battery Monitor Adapter ───────────────────────────────────────
 * Read-only monitoring of 12V field battery state.
 * Triggers low-battery alarms that block hardware sync.
 */

import type { HardwareAdapter, HardwareCapabilities, HardwareStatusSnapshot, DeviceConnectionState, BatteryState } from '../types';
import { createNotIntegratedProvenance, markHandshakeOk, markHandshakeLost, type ProvenanceInfo, type TransportType } from '../provenance';

export class BatteryMonitorAdapter implements HardwareAdapter<BatteryState> {
  readonly deviceId = 'battery-12v';
  readonly deviceType = 'battery' as const;
  readonly label = '12V Field Battery';
  private _provenance: ProvenanceInfo = createNotIntegratedProvenance('analog_mux');

  private _connected: DeviceConnectionState = 'disconnected';
  private _state: BatteryState = {
    voltage: 0, source: 'battery', percentage: 0,
    low_battery_alarm: false, charging: false,
  };

  getConnectionState(): DeviceConnectionState { return this._connected; }

  getCapabilities(): HardwareCapabilities {
    return {
      canRead: true, canWrite: false, canDiagnose: true, canSimulate: true,
      canExport: false, supportsTelemetry: true, supportsContinuity: false,
      maxChannels: 1, protocols: ['adc-voltage-divider'],
    };
  }

  getSnapshot(): HardwareStatusSnapshot {
    const warnings: string[] = [];
    const errors: string[] = [];
    if (this._state.low_battery_alarm) errors.push('LOW BATTERY — blocks hardware sync');
    if (this._state.voltage > 0 && this._state.voltage < 11.5) warnings.push(`Voltage dropping: ${this._state.voltage.toFixed(1)}V`);
    return {
      device_id: this.deviceId, timestamp: Date.now(),
      online: this._connected === 'connected', warnings, errors,
      metrics: {
        voltage: this._state.voltage,
        percentage: this._state.percentage,
        source: this._state.source,
        charging: this._state.charging ? 1 : 0,
      },
    };
  }

  getState(): BatteryState { return { ...this._state }; }
  getProvenance(): ProvenanceInfo { return { ...this._provenance, last_seen_at: Date.now(), data_freshness_ms: 0 }; }

  pollTelemetry(): void {
    if (this._connected !== 'connected') return;
    // Simulate slow discharge
    if (!this._state.charging && this._state.voltage > 10.5) {
      this._state.voltage -= 0.001 + Math.random() * 0.002;
    }
    this._state.percentage = Math.max(0, Math.min(100,
      ((this._state.voltage - 10.5) / (12.6 - 10.5)) * 100));
    this._state.low_battery_alarm = this._state.voltage < 11.0;
  }

  runDiagnostics(): { healthy: boolean; issues: string[] } {
    const issues: string[] = [];
    if (this._connected !== 'connected') issues.push('Battery monitor not connected');
    if (this._state.low_battery_alarm) issues.push('LOW BATTERY ALARM');
    if (this._state.voltage < 11.5 && this._state.voltage > 0) issues.push('Voltage below nominal');
    return { healthy: issues.length === 0, issues };
  }

  reset(): void {
    this._connected = 'disconnected';
    markHandshakeLost(this._provenance);
    this._state = { voltage: 0, source: 'battery', percentage: 0, low_battery_alarm: false, charging: false };
  }

  markHandshakeOk(transport: TransportType = 'analog_mux'): void {
    this._connected = 'connected';
    markHandshakeOk(this._provenance, transport);
  }

  markHandshakeLost(): void {
    this._connected = 'disconnected';
    markHandshakeLost(this._provenance);
  }

  simulateConnect(voltage: number = 12.4): void {
    this._connected = 'connected';
    this._state.voltage = voltage;
    this._state.percentage = ((voltage - 10.5) / (12.6 - 10.5)) * 100;
    this._state.low_battery_alarm = voltage < 11.0;
  }

  simulateLowBattery(): void {
    this._state.voltage = 10.8;
    this._state.percentage = 15;
    this._state.low_battery_alarm = true;
  }

  simulateDisconnect(): void { this._connected = 'disconnected'; this._state.voltage = 0; }
}

export const batteryMonitorAdapter = new BatteryMonitorAdapter();
