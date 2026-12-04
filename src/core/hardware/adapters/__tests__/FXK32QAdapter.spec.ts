import { describe, it, expect, beforeEach } from 'vitest';
import { fxk32qAdapter, FXK32QAdapter } from '../FXK32QAdapter';
import { unifiedHardwareRegistry } from '../../UnifiedHardwareRegistry';

describe('FXK32QAdapter', () => {
  beforeEach(() => {
    fxk32qAdapter.reset();
  });

  it('reports honest defaults when unpaired', () => {
    const prov = fxk32qAdapter.getProvenance();
    expect(prov.integration_mode).toBe('not_integrated');
    expect(prov.writable).toBe(false);
    expect(fxk32qAdapter.getConnectionState()).toBe('disconnected');
    const snap = fxk32qAdapter.getSnapshot();
    expect(snap.online).toBe(false);
    expect(snap.warnings.join(' ')).toMatch(/pairing/i);
  });

  it('advertises 32 channels and safety-locked capabilities', () => {
    const caps = fxk32qAdapter.getCapabilities();
    expect(caps.maxChannels).toBe(32);
    expect(caps.canWrite).toBe(false);
    expect(caps.canSimulate).toBe(false);
    expect(caps.protocols).toContain('fxk32q-serial');
  });

  it('transitions to live_read_only after handshake', () => {
    fxk32qAdapter.markConnected({ transport: 'serial_usb', serialNumber: 'SN-XYZ' });
    fxk32qAdapter.markHandshakeOk({ firmware: '1.2.3', latencyMs: 42 });
    expect(fxk32qAdapter.getConnectionState()).toBe('connected');
    const prov = fxk32qAdapter.getProvenance();
    expect(prov.integration_mode).toBe('live_read_only');
    expect(prov.evidence_level).toBe('telemetry_verified');
    const state = fxk32qAdapter.getState();
    expect(state.firmware).toBe('1.2.3');
    expect(state.linkLatencyMs).toBe(42);
    expect(state.serialNumber).toBe('SN-XYZ');
  });

  it('degrades on error, disconnects cleanly', () => {
    fxk32qAdapter.markConnected({ transport: 'serial_usb' });
    fxk32qAdapter.markError('bus timeout');
    expect(fxk32qAdapter.getConnectionState()).toBe('degraded');
    fxk32qAdapter.markDisconnected();
    expect(fxk32qAdapter.getConnectionState()).toBe('disconnected');
    expect(fxk32qAdapter.getState().transport).toBe('none');
  });

  it('is registered in the UnifiedHardwareRegistry as a managed device', () => {
    const devices = unifiedHardwareRegistry.getDevices();
    const fxk = devices.find(d => d.id === 'fxk32q-module');
    expect(fxk, 'fxk32q-module must appear in device list').toBeDefined();
    expect(fxk?.type).toBe('fxk32q-module');
    expect(fxk?.capabilities.maxChannels).toBe(32);
  });

  it('constructs independent instances cleanly', () => {
    const a = new FXK32QAdapter();
    a.markConnected({ transport: 'serial_usb' });
    a.markHandshakeOk({ firmware: 'x' });
    expect(a.getState().firmware).toBe('x');
    // singleton unaffected
    expect(fxk32qAdapter.getState().firmware).toBeNull();
  });
});
