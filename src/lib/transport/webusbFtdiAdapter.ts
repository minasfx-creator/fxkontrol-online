/**
 * webusbFtdiAdapter — minimal FTDI FT232R driver over WebUSB.
 *
 * Enough to drive ENTTEC Open, DMXking Micro, and generic FTDI-based DMX
 * dongles when Web Serial is unavailable (e.g. Chrome Android without
 * WebSerial permission). The framing bytes (DMX null-start / ENTTEC Pro
 * widget packet) are prepared upstream in wiredDmxEngine.
 */

import { SerialBridgeError, type SerialLink, type SerialOpenOpts } from './serialBridge';

const FTDI_VENDOR_IDS = [
  { vendorId: 0x0403 }, // FTDI
  { vendorId: 0x10c4 }, // Silicon Labs CP210x
  { vendorId: 0x1a86 }, // WCH CH340
  { vendorId: 0x067b }, // Prolific PL2303
];

// FT232R vendor requests
const REQ_SET_BAUD_RATE = 0x03;
const REQ_SET_LINE_PROPERTY = 0x04;
const REQ_SET_MODEM_CTRL = 0x01;

/**
 * FT232R baud-rate encoder.
 * Returns wValue and wIndex as a single 32-bit number: (index << 16) | value.
 * Divisor = 3_000_000 / baud, encoded as 14-bit integer + 3-bit fractional
 * subdivisor mapped through FT232_FRAC.
 */
export function encodeFt232Baud(baud: number): { value: number; index: number } {
  if (baud <= 0) throw new Error('invalid baud');
  // Canonical divisors (FTDI AN232B-05). Adding common serial baud rates so
  // console/service protocols line up with the datasheet exactly instead of
  // being reconstructed via the fractional table.
  const CANONICAL: Record<number, { value: number; index: number }> = {
    250000: { value: 0x000C, index: 0x0000 },
    115200: { value: 0x001A, index: 0x0000 },
    57600:  { value: 0x0034, index: 0x0000 },
    38400:  { value: 0x004E, index: 0x0000 },
    19200:  { value: 0x009C, index: 0x0000 },
    9600:   { value: 0x4138, index: 0x0000 },
  };
  if (CANONICAL[baud]) return CANONICAL[baud];
  // General case (approximate). FT232 fractional table.
  const FRAC = [0, 3, 2, 4, 1, 5, 6, 7];
  const divisor3 = Math.round((3_000_000 * 8) / baud); // in eighths
  const intDiv = Math.floor(divisor3 / 8);
  const frac = FRAC[divisor3 % 8] & 0x07;
  const value = (intDiv & 0x3FFF) | ((frac & 0x03) << 14);
  const index = (frac >> 2) & 0x01;
  return { value, index };
}

function encodeLineProperty(dataBits: number, stopBits: number, parity: string): number {
  const parityMap: Record<string, number> = { none: 0, odd: 1, even: 2, mark: 3, space: 4 };
  const p = parityMap[parity] ?? 0;
  // FT232: bits 0-7 data, 8-10 parity, 11-12 stop (0=1, 1=1.5, 2=2)
  const stop = stopBits === 2 ? 2 : stopBits === 1 ? 0 : 1;
  return (dataBits & 0x0F) | (p << 8) | (stop << 11);
}

export async function openWebUsbFtdiLink(opts: SerialOpenOpts): Promise<SerialLink> {
  const nav: any = typeof navigator !== 'undefined' ? navigator : {};
  if (!nav.usb) throw new SerialBridgeError('unavailable', 'WebUSB não disponível');

  let device: any;
  try {
    device = await nav.usb.requestDevice({ filters: FTDI_VENDOR_IDS });
  } catch (err: any) {
    if (err?.name === 'NotFoundError') {
      throw new SerialBridgeError('no-device', 'Nenhum dispositivo FTDI selecionado');
    }
    throw new SerialBridgeError('denied', err?.message || 'Acesso USB negado');
  }

  try {
    await device.open();
    if (device.configuration === null) await device.selectConfiguration(1);
    await device.claimInterface(0);

    const { value, index } = encodeFt232Baud(opts.baudRate);
    await device.controlTransferOut({
      requestType: 'vendor', recipient: 'device',
      request: REQ_SET_BAUD_RATE, value, index,
    });
    const lineProp = encodeLineProperty(opts.dataBits ?? 8, opts.stopBits ?? 1, opts.parity ?? 'none');
    await device.controlTransferOut({
      requestType: 'vendor', recipient: 'device',
      request: REQ_SET_LINE_PROPERTY, value: lineProp, index: 0,
    });
    await device.controlTransferOut({
      requestType: 'vendor', recipient: 'device',
      request: REQ_SET_MODEM_CTRL, value: 0x0303, index: 0,
    });
  } catch (err: any) {
    try { await device.close(); } catch { /* ignore */ }
    throw new SerialBridgeError('io', err?.message || 'Falha ao configurar FTDI');
  }

  // Find first bulk OUT endpoint on the claimed interface
  const iface = device.configuration?.interfaces?.[0]?.alternate;
  const bulkOut = iface?.endpoints?.find((e: any) => e.direction === 'out' && e.type === 'bulk');
  const endpoint = bulkOut?.endpointNumber ?? 2;

  let chain: Promise<void> = Promise.resolve();
  let lastError: string | null = null;
  let disconnected = false;
  let onDisconnectCb: (() => void) | null = null;
  const nav2: any = navigator;
  const disconnectHandler = (evt: any) => {
    if (evt?.device && evt.device === device) {
      disconnected = true;
      lastError = 'Device disconnected';
      onDisconnectCb?.();
    }
  };
  try { nav2.usb?.addEventListener?.('disconnect', disconnectHandler); } catch { /* ignore */ }

  return {
    info: {
      transport: 'webusb-ftdi',
      label: 'WebUSB FTDI',
      vendorId: device.vendorId,
      productId: device.productId,
    },
    write(bytes: Uint8Array) {
      if (disconnected) {
        return Promise.reject(new SerialBridgeError('disconnected', 'Dispositivo USB desconectado'));
      }
      const attempt = chain.then(async () => {
        try {
          await device.transferOut(endpoint, bytes);
          lastError = null;
        } catch (err: any) {
          lastError = err?.message || String(err) || 'transferOut failed';
          throw err;
        }
      });
      chain = attempt.catch(() => {}); // keep queue alive
      return attempt;
    },
    onDisconnect(cb: () => void) { onDisconnectCb = cb; },
    /**
     * Last transferOut error message (null when the last write succeeded).
     * Consumed by HardwareDiagnosticsBanner.
     */
    getLastError(): string | null {
      return lastError;
    },
    async close() {
      try { nav2.usb?.removeEventListener?.('disconnect', disconnectHandler); } catch { /* ignore */ }
      try { await device.releaseInterface(0); } catch { /* ignore */ }
      try { await device.close(); } catch { /* ignore */ }
    },
  } as SerialLink & { getLastError(): string | null };
}
