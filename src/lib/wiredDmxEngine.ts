/**
 * Wired DMX Engine — USB-C / Lightning DMX output for mobile devices
 * ENTTEC Open DMX, ENTTEC DMX USB Pro, Eurolite Pro MK2, DMXking ultraDMX Micro.
 * Uses Web Serial (desktop/Android), Capacitor USB-serial (Android native),
 * or WebUSB FTDI bulk (fallback) — routed through serialBridge.
 */
import {
  openSerialLink,
  listAvailableTransports,
  SerialBridgeError,
  describeTransportFailure,
  type SerialLink,
  type SerialTransportKind,
  type SerialOpenOpts,
} from '@/lib/transport/serialBridge';
import {
  reportDmxConnected,
  reportDmxDisconnected,
  reportDmxFrameSent,
  reportDmxFailure,
  reportDmxUniverse,
} from '@/lib/dmxConnectionStatus';
import { haptics } from '@/lib/haptics';


export interface DMXOutputAdapter {
  id: string;
  name: string;
  type: 'enttec-open' | 'enttec-pro' | 'eurolite-mk2' | 'dmxking-micro' | 'generic';
  baudRate: number;
  dataBits: number;
  stopBits: number;
  parity: string;
  useWidgetProtocol: boolean;
  description: string;
}

export const DMX_ADAPTERS: DMXOutputAdapter[] = [
  {
    id: 'enttec-open',
    name: 'ENTTEC Open DMX USB',
    type: 'enttec-open',
    baudRate: 250000,
    dataBits: 8,
    stopBits: 2,
    parity: 'none',
    useWidgetProtocol: false,
    description: 'Direct DMX output via FTDI — 250kbaud, no framing',
  },
  {
    id: 'enttec-pro',
    name: 'ENTTEC DMX USB Pro',
    type: 'enttec-pro',
    baudRate: 57600,
    dataBits: 8,
    stopBits: 1,
    parity: 'none',
    useWidgetProtocol: true,
    description: 'Widget protocol with packet framing — supports RDM',
  },
  {
    id: 'eurolite-mk2',
    name: 'Eurolite USB-DMX512 Pro MK2',
    type: 'eurolite-mk2',
    baudRate: 250000,
    dataBits: 8,
    stopBits: 2,
    parity: 'none',
    useWidgetProtocol: false,
    description: 'Eurolite dual-universe DMX USB interface',
  },
  {
    id: 'dmxking-micro',
    name: 'DMXking ultraDMX Micro',
    type: 'dmxking-micro',
    baudRate: 57600,
    dataBits: 8,
    stopBits: 1,
    parity: 'none',
    useWidgetProtocol: true,
    description: 'Compact USB-C DMX — ENTTEC Pro compatible protocol',
  },
  {
    id: 'generic',
    name: 'Generic USB-DMX',
    type: 'generic',
    baudRate: 250000,
    dataBits: 8,
    stopBits: 2,
    parity: 'none',
    useWidgetProtocol: false,
    description: 'Generic FTDI-based DMX adapter',
  },
];

export interface DMXOutputStream {
  link: SerialLink;
  adapter: DMXOutputAdapter;
  universe: number;
  fps: number;
  streaming: boolean;
  framesSent: number;
  intervalId: ReturnType<typeof setInterval> | null;
  /** Preallocated frame buffer — zero-GC on the 44Hz hot path. */
  _frameBuf: Uint8Array;
  /** Guard so setTimeout tick never enqueues while a write is in flight. */
  _inFlight: boolean;
  /** Consecutive send failures — watchdog stops stream at threshold. */
  _consecutiveErrors: number;
  /** Recursive setTimeout handle (replaces setInterval to avoid pileup). */
  _timeoutId: ReturnType<typeof setTimeout> | null;
}

let activeStream: DMXOutputStream | null = null;
/** Serialises concurrent openDMXOutput calls so we never leak a link. */
let openInFlight: Promise<DMXOutputStream> | null = null;

/** Max consecutive send failures before the stream self-stops. */
const SEND_ERROR_THRESHOLD = 3;

export async function openDMXOutput(
  adapter: DMXOutputAdapter,
  preferred?: SerialTransportKind,
): Promise<DMXOutputStream> {
  if (openInFlight) {
    try { await openInFlight; } catch { /* previous open failed, proceed */ }
  }
  const attempt = (async (): Promise<DMXOutputStream> => {
    // Close any previous stream cleanly before opening a new link.
    if (activeStream) {
      try { await closeDMXOutput(activeStream); } catch { /* ignore */ }
    }
    let link: SerialLink;
    try {
      link = await openSerialLink({
        baudRate: adapter.baudRate,
        dataBits: adapter.dataBits,
        stopBits: adapter.stopBits,
        parity: adapter.parity,
        preferred,
      } satisfies SerialOpenOpts);
    } catch (err: any) {
      if (err instanceof SerialBridgeError) {
        const d = describeTransportFailure(err.reason);
        reportDmxFailure({ reason: err.reason, message: d.label, action: d.action });
      } else {
        reportDmxFailure({
          reason: 'open-error',
          message: err?.message ?? 'Falha ao abrir porta',
        });
      }
      throw err;
    }

    const stream: DMXOutputStream = {
      link,
      adapter,
      universe: 1,
      fps: 44,
      streaming: false,
      framesSent: 0,
      intervalId: null,
      _frameBuf: new Uint8Array(adapter.useWidgetProtocol ? 518 : 513),
      _inFlight: false,
      _consecutiveErrors: 0,
      _timeoutId: null,
    };

    activeStream = stream;
    reportDmxConnected({
      transport: link.info.transport,
      adapterId: adapter.id,
      adapterName: adapter.name,
      universe: stream.universe,
      fps: stream.fps,
    });
    haptics.toggle().catch(() => {});
    link.onDisconnect?.(() => {
      reportDmxFailure({
        reason: 'disconnected',
        message: 'Cabo/porta desconectada',
        action: 'Reconecte o USB-DMX e reabra a conexão no assistente.',
      });
      haptics.arm().catch(() => {});
      stopDMXStream(stream);
      if (activeStream === stream) activeStream = null;
      reportDmxDisconnected();
    });
    return stream;
  })();
  openInFlight = attempt;
  try { return await attempt; } finally { if (openInFlight === attempt) openInFlight = null; }
}

export function buildDMXFrame(channels: Uint8Array, out?: Uint8Array): Uint8Array {
  const frame = out && out.length >= 513 ? out : new Uint8Array(513);
  frame[0] = 0x00; // Start code
  // Defensive: clamp source to first 512 bytes and zero-fill remainder if short.
  const n = Math.min(512, channels.length);
  for (let i = 0; i < n; i++) frame[i + 1] = channels[i];
  if (n < 512) frame.fill(0, n + 1, 513);
  return out ? frame.subarray(0, 513) : frame;
}

export function buildENTTECProFrame(channels: Uint8Array, out?: Uint8Array): Uint8Array {
  const total = 513 + 5; // 518
  const packet = out && out.length >= total ? out : new Uint8Array(total);
  packet[0] = 0x7E; // Start
  packet[1] = 6;    // Label: Output DMX
  packet[2] = 513 & 0xFF;
  packet[3] = (513 >> 8) & 0xFF;
  packet[4] = 0x00; // DMX start code
  const n = Math.min(512, channels.length);
  for (let i = 0; i < n; i++) packet[i + 5] = channels[i];
  if (n < 512) packet.fill(0, 5 + n, 5 + 512);
  packet[total - 1] = 0xE7; // End
  return out ? packet.subarray(0, total) : packet;
}

export async function sendDMXFrame(
  stream: DMXOutputStream,
  channels: Uint8Array,
): Promise<void> {
  if (!stream.link) throw new Error('DMX output not open');
  if (!(channels instanceof Uint8Array)) {
    throw new TypeError('sendDMXFrame: channels must be Uint8Array');
  }

  const frame = stream.adapter.useWidgetProtocol
    ? buildENTTECProFrame(channels, stream._frameBuf)
    : buildDMXFrame(channels, stream._frameBuf);

  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    await stream.link.write(frame);
  } catch (err: any) {
    stream._consecutiveErrors++;
    reportDmxFailure({
      reason: 'send-error',
      message: err?.message ?? 'Falha ao enviar frame DMX',
      action: stream._consecutiveErrors >= SEND_ERROR_THRESHOLD
        ? 'Link instável: verifique cabo/porta e reconecte no assistente.'
        : undefined,
    });
    throw err;
  }
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  stream.framesSent++;
  stream._consecutiveErrors = 0;
  reportDmxFrameSent(t1 - t0);
}

export function startDMXStream(
  stream: DMXOutputStream,
  getChannels: () => Uint8Array,
  fps = 44,
): void {
  if (stream.streaming) return;

  stream.fps = Math.max(1, Math.min(44, fps));
  stream.streaming = true;
  stream._inFlight = false;
  stream._consecutiveErrors = 0;
  reportDmxUniverse(stream.universe);

  const intervalMs = Math.max(1, Math.round(1000 / stream.fps));

  // Recursive setTimeout — never enqueues a new write while one is in flight,
  // so a slow write can never cause frames to pile up in the microtask queue.
  const tick = async () => {
    if (!stream.streaming) return;
    if (stream._inFlight) {
      // Wire is behind — skip this slot, keep pacing.
      stream._timeoutId = setTimeout(tick, intervalMs);
      return;
    }
    stream._inFlight = true;
    const started = Date.now();
    try {
      await sendDMXFrame(stream, getChannels());
    } catch {
      if (stream._consecutiveErrors >= SEND_ERROR_THRESHOLD) {
        // Watchdog trip: tear the link down honestly so the UI reflects
        // the truth (was: silent stop that left "CONECTADO" on-screen +
        // leaked writer/reader locks until the tab closed).
        stream._inFlight = false;
        stopDMXStream(stream);
        reportDmxFailure({
          reason: 'send-error',
          message: `Link DMX interrompido após ${SEND_ERROR_THRESHOLD} falhas consecutivas`,
          action: 'Verifique cabo/porta e reabra a conexão no assistente.',
        });
        // Fire-and-forget: close() awaits internal writer flush that may
        // hang on a yanked USB device — don't block the render loop.
        void closeDMXOutput(stream).catch(() => {});
        return;
      }
    } finally {
      stream._inFlight = false;
    }
    if (!stream.streaming) return;
    // Compensate drift so we still average target fps.
    const elapsed = Date.now() - started;
    const wait = Math.max(1, intervalMs - elapsed);
    stream._timeoutId = setTimeout(tick, wait);
  };
  stream._timeoutId = setTimeout(tick, intervalMs);
}

export function stopDMXStream(stream: DMXOutputStream): void {
  if (stream.intervalId) {
    clearInterval(stream.intervalId);
    stream.intervalId = null;
  }
  if (stream._timeoutId) {
    clearTimeout(stream._timeoutId);
    stream._timeoutId = null;
  }
  stream.streaming = false;
}


export async function closeDMXOutput(stream: DMXOutputStream): Promise<void> {
  stopDMXStream(stream);
  try { await stream.link.close(); } catch { /* ignore */ }
  if (activeStream === stream) activeStream = null;
  reportDmxDisconnected();
}

export function getActiveStream(): DMXOutputStream | null {
  return activeStream;
}

/**
 * Panic blackout — zeroes the caller-owned frame buffer and pushes ONE
 * immediate frame to the wire. Non-safety-critical convenience: it does
 * NOT touch the SafetyStateMachine, workMode, or CommandBus. Use for the
 * live "kill the look" operator button; real E-STOP still owns real firing.
 * Returns true if a frame was flushed to hardware, false if there is no
 * open DMX output.
 */
export async function panicDmxBlackout(frame: Uint8Array): Promise<boolean> {
  const s = activeStream;
  frame.fill(0);
  if (!s) return false;
  try {
    await sendDMXFrame(s, frame);
    return true;
  } catch {
    return false;
  }
}

/** UI helper: which transport `openDMXOutput` would try first right now. */
export function getPreferredDmxTransport(): SerialTransportKind | null {
  const list = listAvailableTransports();
  return list[0] ?? null;
}


export function detectAdapter(deviceName: string): DMXOutputAdapter {
  const lower = (deviceName || '').toLowerCase();
  if (lower.includes('pro') && lower.includes('enttec')) return DMX_ADAPTERS[1];
  if (lower.includes('enttec') || lower.includes('open dmx')) return DMX_ADAPTERS[0];
  if (lower.includes('eurolite')) return DMX_ADAPTERS[2];
  if (lower.includes('dmxking') || lower.includes('ultradmx')) return DMX_ADAPTERS[3];
  return DMX_ADAPTERS[4];
}

// ── Auto-detect known USB-DMX interfaces by VID/PID ─────────────────
// FTDI VID 0x0403 covers 90%+ of USB-DMX hardware in the field.
// IMPORTANT: only include PIDs that are DMX-specific or unambiguous.
// Shared FTDI PIDs (0x6015 FT-X, 0x6011 FT4232H) are widely reused by
// generic UART bridges — auto-classifying them as Enttec Pro would send
// widget-framed bytes to arbitrary serial hardware and corrupt any DMX line.
export const DMX_USB_ID_MAP: ReadonlyArray<{
  vendorId: number; productId: number; adapterId: DMXOutputAdapter['id']; label: string;
}> = [
  // FT232R — the classic Enttec Open DMX / DMXking / generic FTDI-DMX chip.
  { vendorId: 0x0403, productId: 0x6001, adapterId: 'enttec-open', label: 'FTDI FT232R (Enttec Open / generic)' },
  // FT2232H — Enttec DMX USB Pro Mk2 (dual-channel HS bridge).
  { vendorId: 0x0403, productId: 0x6010, adapterId: 'enttec-pro',  label: 'FTDI FT2232H (Enttec Pro Mk2)' },
  // FT232H — DMXking ultraDMX Micro.
  { vendorId: 0x0403, productId: 0x6014, adapterId: 'dmxking-micro', label: 'FTDI FT232H (DMXking ultraDMX Micro)' },
  // DMXking assigned VID (Van Ooijen Technische Informatica sub-allocation).
  { vendorId: 0x16C0, productId: 0x088B, adapterId: 'dmxking-micro', label: 'DMXking ultraDMX' },
];

export function detectAdapterByUsbIds(vendorId?: number, productId?: number): DMXOutputAdapter | null {
  if (vendorId == null || productId == null) return null;
  const hit = DMX_USB_ID_MAP.find(m => m.vendorId === vendorId && m.productId === productId);
  if (hit) return DMX_ADAPTERS.find(a => a.id === hit.adapterId) ?? null;
  // FTDI VID with unknown PID → assume generic FTDI DMX open interface.
  if (vendorId === 0x0403) return DMX_ADAPTERS[0];
  return null;
}

export interface DmxAutoDetectResult {
  adapter: DMXOutputAdapter;
  vendorId?: number;
  productId?: number;
  label: string;
  source: 'granted-port' | 'webusb-device' | 'user-picker' | 'fallback';
}

/**
 * Auto-detect a plugged USB-DMX interface.
 * 1. Scan Web Serial ports already granted (silent, no prompt).
 * 2. Scan WebUSB devices already granted (silent).
 * 3. If `promptIfMissing`, open a Web Serial picker filtered to FTDI VID.
 * Never opens the link — caller decides.
 */
export async function autoDetectDmxAdapter(
  opts: { promptIfMissing?: boolean } = {},
): Promise<DmxAutoDetectResult | null> {
  const nav: any = typeof navigator !== 'undefined' ? navigator : {};

  // 1) Web Serial: already-granted ports
  if (nav.serial?.getPorts) {
    try {
      const ports: any[] = await nav.serial.getPorts();
      for (const p of ports) {
        const info = typeof p.getInfo === 'function' ? p.getInfo() : {};
        const a = detectAdapterByUsbIds(info.usbVendorId, info.usbProductId);
        if (a) {
          const label = DMX_USB_ID_MAP.find(
            m => m.vendorId === info.usbVendorId && m.productId === info.usbProductId,
          )?.label ?? a.name;
          return {
            adapter: a, vendorId: info.usbVendorId, productId: info.usbProductId,
            label, source: 'granted-port',
          };
        }
      }
    } catch { /* ignore */ }
  }

  // 2) WebUSB: already-granted devices
  if (nav.usb?.getDevices) {
    try {
      const devices: any[] = await nav.usb.getDevices();
      for (const d of devices) {
        const a = detectAdapterByUsbIds(d.vendorId, d.productId);
        if (a) {
          const label = DMX_USB_ID_MAP.find(
            m => m.vendorId === d.vendorId && m.productId === d.productId,
          )?.label ?? d.productName ?? a.name;
          return {
            adapter: a, vendorId: d.vendorId, productId: d.productId,
            label, source: 'webusb-device',
          };
        }
      }
    } catch { /* ignore */ }
  }

  // 3) Optional picker filtered to FTDI VID
  if (opts.promptIfMissing && nav.serial?.requestPort) {
    try {
      const port = await nav.serial.requestPort({
        filters: DMX_USB_ID_MAP.map(m => ({ usbVendorId: m.vendorId, usbProductId: m.productId })),
      });
      const info = typeof port.getInfo === 'function' ? port.getInfo() : {};
      const a = detectAdapterByUsbIds(info.usbVendorId, info.usbProductId) ?? DMX_ADAPTERS[4];
      const label = DMX_USB_ID_MAP.find(
        m => m.vendorId === info.usbVendorId && m.productId === info.usbProductId,
      )?.label ?? a.name;
      return {
        adapter: a, vendorId: info.usbVendorId, productId: info.usbProductId,
        label, source: 'user-picker',
      };
    } catch { /* user cancelled */ }
  }

  return null;
}

// ── Star Lighting Artnet8 (Ethernet-based, NOT USB serial) ──────────
// Manual ref: "1055 Manual Interface Art-Net DMX 8 Saídas rev6"
// This device uses Ethernet (Art-Net / sACN), not USB serial.
// It is NOT compatible with WebSerial — use the Art-Net network stack instead.
// Specs: 8 bidirectional DMX512 outputs (XLR 5-pin), 2 fixed DMX inputs,
//        Art-Net + sACN protocols, RDM compatible, 1500V optical isolation,
//        10/100 Ethernet RJ45. See dmxNexusEngine.ts for Art-Net support.
export const ARTNET8_INFO = {
  name: 'Star Lighting Artnet8',
  type: 'ethernet' as const,
  universes: 8,
  inputs: 2,
  protocols: ['artnet', 'sacn'] as const,
  rdm: true,
  isolation: 1500, // volts
  connector: 'XLR 5-pin',
  note: 'Ethernet-based — use Art-Net/sACN network stack, not WebSerial',
} as const;
