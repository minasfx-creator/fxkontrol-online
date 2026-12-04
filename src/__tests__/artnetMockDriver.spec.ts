import { describe, it, expect, beforeEach } from 'vitest';
import {
  ArtNetMockDriver,
  artNetMockDriver,
  sendArtNet,
  setArtNetDriver,
  isArtNetAvailable,
  ARTNET_FIRMWARE_PENDING_REASON,
} from '@/core/network/artnetMockDriver';
import { FieldBus } from '@/core/network/fieldBus';

describe('Art-Net mock driver (estrito)', () => {
  beforeEach(() => {
    setArtNetDriver(null);
    artNetMockDriver.reset();
  });

  it('nunca se declara disponível enquanto o firmware não é acoplado', () => {
    expect(isArtNetAvailable()).toBe(false);
  });

  it('recusa graciosamente com código tipado (sem throw)', () => {
    const res = sendArtNet(1, new Uint8Array(512));
    expect(res.ok).toBe(false);
    expect(res.code).toBe('ARTNET_LINK_DOWN');
    expect(res.reason).toBe(ARTNET_FIRMWARE_PENDING_REASON);
  });

  it('valida frame mesmo em modo mock', () => {
    const d = new ArtNetMockDriver();
    expect(d.send(-1, [1]).code).toBe('ARTNET_INVALID_FRAME');
    expect(d.send(0, []).code).toBe('ARTNET_INVALID_FRAME');
    expect(d.send(0, new Uint8Array(513)).code).toBe('ARTNET_INVALID_FRAME');
    expect(d.send(0, [1]).code).toBe('ARTNET_FIRMWARE_PENDING');
  });

  it('driver que lança exceção vira falha tipada, não crash', () => {
    setArtNetDriver({
      id: 'boom',
      isAvailable: () => true,
      send: () => {
        throw new Error('kernel panic');
      },
    });
    const res = sendArtNet(1, [1, 2, 3]);
    expect(res.ok).toBe(false);
    expect(res.code).toBe('ARTNET_LINK_DOWN');
    expect(res.reason).toContain('kernel panic');
    setArtNetDriver(null);
  });
});

describe('FieldBus — Art-Net não trava a fila', () => {
  it('artnet nunca é escolhido por failover automático', () => {
    const bus = new FieldBus();
    expect(bus.getActiveTransport()).toBe('wifi');
    expect(bus.getState().transports.artnet.alive).toBe(false);
  });

  it('sendVia(artnet) devolve falha com causa, sem exceção', () => {
    const bus = new FieldBus();
    const res = bus.sendVia('artnet', { type: 'dmx', payload: { universe: 1, data: [255] } });
    expect(res.ok).toBe(false);
    expect(res.reason).toMatch(/fxk32q_artnet/);
    expect(bus.getState().lastFailure?.transport).toBe('artnet');
  });

  it('transporte desconhecido falha graciosamente', () => {
    const bus = new FieldBus();
    const res = bus.sendVia('nope' as never, { type: 'heartbeat', payload: null });
    expect(res.ok).toBe(false);
  });

  it('buffer local tem teto (não vaza memória com links caídos)', () => {
    const bus = new FieldBus();
    // Força o transporte ativo a falhar.
    (bus as unknown as { _transports: Array<{ id: string; isAlive: () => boolean }> })
      ._transports[0].isAlive = () => false;
    for (let i = 0; i < 2000; i++) bus.send({ type: 'dmx', payload: i });
    expect(bus.getState().localBufferSize).toBeLessThanOrEqual(500);
  });
});
