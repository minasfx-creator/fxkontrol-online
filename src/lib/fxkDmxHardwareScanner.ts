/**
 * fxkDmxHardwareScanner — honest multi-transport aggregator for FXK DMX.
 *
 * Delegates Web Serial + WebUSB detection to `autoDetectDmxAdapter` (already
 * canonical in wiredDmxEngine) and adds:
 *   • Capacitor USB native probe (Android app)
 *   • Art-Net Wi-Fi probe (UDP ArtPoll via bridge, timeout-bounded)
 *
 * Honest-hardware layer:
 *   • never invents devices
 *   • returns per-transport `status: found | none | unavailable | timeout | error`
 *   • per-transport hard timeout so a slow transport can't stall the wizard
 */

import { getPlatformCapabilities } from '@/lib/platformCapabilities';
import { autoDetectDmxAdapter, detectAdapterByUsbIds, DMX_USB_ID_MAP, type DmxAutoDetectResult } from '@/lib/wiredDmxEngine';

export type ScanTransport =
  | 'web-serial'
  | 'capacitor-usb'
  | 'webusb-ftdi'
  | 'artnet';

export type ScanStatus = 'found' | 'none' | 'unavailable' | 'timeout' | 'error';

export interface ArtNetDiscoveredNode {
  ip: string;
  shortName: string;
  longName?: string;
  universes: number[];
  source: 'ws-bridge' | 'edge-fn' | 'native';
  lastSeen: number;
}

export interface ScanResult {
  transport: ScanTransport;
  status: ScanStatus;
  label: string;               // human, PT
  device?: {
    adapterId: string;
    adapterName: string;
    vendorId?: number;
    productId?: number;
    displayLabel: string;
  };
  /** Art-Net only — all nodes found on the LAN (deduped by IP). */
  nodes?: ArtNetDiscoveredNode[];
  /** Present when status !== 'found' — actionable PT hint for the UI. */
  hint?: string;
  error?: string;
  ms: number;
}

export interface ScanOptions {
  usbTimeoutMs?: number;       // default 800
  artnetTimeoutMs?: number;    // default 1200
  onProgress?: (partial: ScanResult) => void;
  /** Force skip transports (test/plumbing). */
  skip?: Partial<Record<ScanTransport, boolean>>;
}

const TRANSPORT_LABEL_PT: Record<ScanTransport, string> = {
  'web-serial': 'USB Serial',
  'capacitor-usb': 'USB Nativo',
  'webusb-ftdi': 'WebUSB FTDI',
  'artnet': 'Art-Net Wi-Fi',
};

function withTimeout<T>(p: Promise<T>, ms: number, tag: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout:${tag}`)), ms);
    p.then(v => { clearTimeout(timer); resolve(v); },
           e => { clearTimeout(timer); reject(e); });
  });
}

function toDevice(r: DmxAutoDetectResult) {
  return {
    adapterId: r.adapter.id,
    adapterName: r.adapter.name,
    vendorId: r.vendorId,
    productId: r.productId,
    displayLabel: r.label,
  };
}

async function probeWebSerial(): Promise<ScanResult> {
  const t0 = performance.now();
  const caps = getPlatformCapabilities();
  if (!caps.hasWebSerial) {
    return { transport: 'web-serial', status: 'unavailable', label: TRANSPORT_LABEL_PT['web-serial'], ms: 0 };
  }
  try {
    const nav: any = navigator;
    const ports: any[] = (await nav.serial?.getPorts?.()) ?? [];
    for (const p of ports) {
      const info = typeof p.getInfo === 'function' ? p.getInfo() : {};
      const a = detectAdapterByUsbIds(info.usbVendorId, info.usbProductId);
      if (a) {
        const label = DMX_USB_ID_MAP.find(
          m => m.vendorId === info.usbVendorId && m.productId === info.usbProductId,
        )?.label ?? a.name;
        return {
          transport: 'web-serial', status: 'found',
          label: TRANSPORT_LABEL_PT['web-serial'],
          device: {
            adapterId: a.id, adapterName: a.name,
            vendorId: info.usbVendorId, productId: info.usbProductId,
            displayLabel: label,
          },
          ms: performance.now() - t0,
        };
      }
    }
    return { transport: 'web-serial', status: 'none', label: TRANSPORT_LABEL_PT['web-serial'], ms: performance.now() - t0 };
  } catch (e: any) {
    return { transport: 'web-serial', status: 'error', label: TRANSPORT_LABEL_PT['web-serial'], error: e?.message, ms: performance.now() - t0 };
  }
}

async function probeWebUsbFtdi(): Promise<ScanResult> {
  const t0 = performance.now();
  const caps = getPlatformCapabilities();
  if (!caps.hasWebUsb) {
    return { transport: 'webusb-ftdi', status: 'unavailable', label: TRANSPORT_LABEL_PT['webusb-ftdi'], ms: 0 };
  }
  try {
    const nav: any = navigator;
    const devices: any[] = (await nav.usb?.getDevices?.()) ?? [];
    for (const d of devices) {
      const a = detectAdapterByUsbIds(d.vendorId, d.productId);
      if (a) {
        const label = DMX_USB_ID_MAP.find(
          m => m.vendorId === d.vendorId && m.productId === d.productId,
        )?.label ?? d.productName ?? a.name;
        return {
          transport: 'webusb-ftdi', status: 'found',
          label: TRANSPORT_LABEL_PT['webusb-ftdi'],
          device: {
            adapterId: a.id, adapterName: a.name,
            vendorId: d.vendorId, productId: d.productId,
            displayLabel: label,
          },
          ms: performance.now() - t0,
        };
      }
    }
    return { transport: 'webusb-ftdi', status: 'none', label: TRANSPORT_LABEL_PT['webusb-ftdi'], ms: performance.now() - t0 };
  } catch (e: any) {
    return { transport: 'webusb-ftdi', status: 'error', label: TRANSPORT_LABEL_PT['webusb-ftdi'], error: e?.message, ms: performance.now() - t0 };
  }
}

async function probeCapacitorUsb(): Promise<ScanResult> {
  const t0 = performance.now();
  const caps = getPlatformCapabilities();
  if (!caps.hasCapacitorSerial) {
    return { transport: 'capacitor-usb', status: 'unavailable', label: TRANSPORT_LABEL_PT['capacitor-usb'], ms: 0 };
  }
  try {
    const g: any = globalThis;
    const plugin = g.CapacitorUsbSerial
      ?? g.Capacitor?.Plugins?.UsbSerial
      ?? g.Capacitor?.Plugins?.CapacitorUsbSerial;
    if (!plugin?.listDevices) {
      return { transport: 'capacitor-usb', status: 'unavailable', label: TRANSPORT_LABEL_PT['capacitor-usb'], ms: performance.now() - t0 };
    }
    const devices: any[] = (await plugin.listDevices()) ?? [];
    const ftdi = devices.find(d => d?.vendorId === 0x0403 || /ftdi|enttec|dmxking/i.test(d?.productName ?? ''));
    if (ftdi) {
      return {
        transport: 'capacitor-usb', status: 'found', label: TRANSPORT_LABEL_PT['capacitor-usb'],
        device: {
          adapterId: 'generic',
          adapterName: ftdi.productName || 'USB DMX (nativo)',
          vendorId: ftdi.vendorId, productId: ftdi.productId,
          displayLabel: ftdi.productName || `USB VID:${ftdi.vendorId?.toString(16)}`,
        },
        ms: performance.now() - t0,
      };
    }
    return { transport: 'capacitor-usb', status: 'none', label: TRANSPORT_LABEL_PT['capacitor-usb'], ms: performance.now() - t0 };
  } catch (e: any) {
    return { transport: 'capacitor-usb', status: 'error', label: TRANSPORT_LABEL_PT['capacitor-usb'], error: e?.message, ms: performance.now() - t0 };
  }
}

async function probeArtNet(timeoutMs: number): Promise<ScanResult> {
  const t0 = performance.now();
  const g: any = globalThis;
  const nodesMap = new Map<string, ArtNetDiscoveredNode>();
  const pushNodes = (list: any[], source: ArtNetDiscoveredNode['source']) => {
    for (const n of list ?? []) {
      const ip = String(n?.ip ?? '').trim();
      if (!ip) continue;
      const prev = nodesMap.get(ip);
      const node: ArtNetDiscoveredNode = {
        ip,
        shortName: n.shortName ?? n.name ?? '',
        longName: n.longName,
        universes: Array.isArray(n.universes) ? n.universes : [],
        source,
        lastSeen: n.lastSeen ?? Date.now(),
      };
      if (!prev || node.lastSeen >= prev.lastSeen) nodesMap.set(ip, node);
    }
  };

  const sources: Array<Promise<void>> = [];
  let anySourceAvailable = false;

  // Source A — Capacitor / Electron native bridge (best on mobile/desktop app).
  const nativeBridge = g.fxkArtNetBridge;
  if (nativeBridge?.artPoll) {
    anySourceAvailable = true;
    sources.push(
      Promise.resolve(nativeBridge.artPoll({ timeoutMs: Math.min(1000, timeoutMs) }))
        .then((res: any[]) => pushNodes(res ?? [], 'native'))
        .catch(() => { /* honest fallthrough */ }),
    );
  }

  // Source B — Local WebSocket ArtPoll bridge (browser).
  // Só importamos o módulo se o marcador global indicar bridge conectado: o
  // `import()` dinâmico pode custar centenas de ms na primeira resolução e
  // consumiria toda a janela de timeout do probe, fazendo o scanner reportar
  // 'timeout' onde a resposta honesta é 'unavailable'.
  let wsBridgeConnected = false;
  if (g.__fxkArtNetBridgeConnected === true) {
    try {
      const { artNetBridge } = await import('@/core/protocols/ArtNetBridge');
      if (artNetBridge.getState() === 'connected') {
        anySourceAvailable = true;
        wsBridgeConnected = true;
        artNetBridge.sendPoll();
        // Aguarda toda a janela do probe (ArtPoll pode chegar até ~1s depois
        // em redes com múltiplos VLAN hops) — antes usávamos 900ms fixos e
        // podíamos perder respostas legítimas.
        const wait = Math.max(150, Math.min(timeoutMs - 100, 1200));
        sources.push(new Promise<void>((r) => setTimeout(r, wait))
          .then(() => pushNodes(artNetBridge.getNodes() as any[], 'ws-bridge')));
      }
    } catch { /* module missing */ }
  }


  // Source C — Supabase edge function relay (Wi-Fi to same VLAN).
  // Só conta como fonte quando há rede de verdade; sem `onLine === true`
  // o relay é inalcançável e reportamos 'unavailable' honestamente.
  const isOnline = typeof navigator !== 'undefined' && navigator.onLine === true;
  if (isOnline) {
    try {
      const { supabase } = await import('@/integrations/supabase/client');
      anySourceAvailable = true;
      sources.push(
        supabase.functions.invoke('artnet-bridge', {
          body: { action: 'poll', timeoutMs: Math.min(1200, timeoutMs) },
        }).then(({ data }: any) => {
          if (Array.isArray(data?.nodes)) pushNodes(data.nodes, 'edge-fn');
        }).catch(() => { /* offline */ }),
      );
    } catch { /* edge fn unavailable */ }
  }

  if (!anySourceAvailable) {
    return {
      transport: 'artnet',
      status: 'unavailable',
      label: TRANSPORT_LABEL_PT['artnet'],
      hint: 'Instale o app nativo, conecte um bridge Art-Net WebSocket ou publique o projeto para usar o relay Wi-Fi.',
      ms: 0,
    };
  }

  await Promise.all(sources);
  const nodes = Array.from(nodesMap.values());
  if (nodes.length === 0) {
    return {
      transport: 'artnet',
      status: 'none',
      label: TRANSPORT_LABEL_PT['artnet'],
      hint: wsBridgeConnected
        ? 'Bridge WebSocket conectado, mas nenhum nó Art-Net respondeu ao ArtPoll. Confirme SSID/VLAN, UDP/6454 liberado no firewall e que o nó está ligado.'
        : 'Nenhum nó Art-Net respondeu. Verifique se o celular e o nó estão no mesmo Wi-Fi (SSID/VLAN) e se o firewall permite UDP/6454.',
      nodes: [],
      ms: performance.now() - t0,
    };
  }
  const first = nodes[0];
  return {
    transport: 'artnet',
    status: 'found',
    label: TRANSPORT_LABEL_PT['artnet'],
    device: {
      adapterId: 'artnet',
      adapterName: first.shortName || 'Art-Net Node',
      displayLabel: `${first.shortName || 'Art-Net'} @ ${first.ip}${nodes.length > 1 ? ` (+${nodes.length - 1})` : ''}`,
    },
    nodes,
    ms: performance.now() - t0,
  };
}

/**
 * Runs all transport probes in parallel with per-transport timeouts.
 * Emits progress as each probe resolves. Returns a merged array (order
 * preserves the transport list) after every probe settles.
 */
export async function scanFxkDmxHardware(opts: ScanOptions = {}): Promise<ScanResult[]> {
  const {
    usbTimeoutMs = 800,
    artnetTimeoutMs = 1200,
    onProgress,
    skip = {},
  } = opts;

  const tasks: Array<Promise<ScanResult>> = [];
  const wrap = (t: ScanTransport, p: Promise<ScanResult>, ms: number) => {
    if (skip[t]) {
      const skipped: ScanResult = { transport: t, status: 'unavailable', label: TRANSPORT_LABEL_PT[t], ms: 0 };
      onProgress?.(skipped);
      return Promise.resolve(skipped);
    }
    const w = withTimeout(p, ms, t).catch<ScanResult>((e: any) => ({
      transport: t,
      status: (typeof e?.message === 'string' && e.message.startsWith('timeout')) ? 'timeout' : 'error',
      label: TRANSPORT_LABEL_PT[t],
      error: e?.message,
      ms,
    })).then(res => { onProgress?.(res); return res; });
    return w;
  };

  tasks.push(wrap('web-serial', probeWebSerial(), usbTimeoutMs));
  tasks.push(wrap('capacitor-usb', probeCapacitorUsb(), usbTimeoutMs));
  tasks.push(wrap('webusb-ftdi', probeWebUsbFtdi(), usbTimeoutMs));
  tasks.push(wrap('artnet', probeArtNet(artnetTimeoutMs), artnetTimeoutMs));

  const results = await Promise.all(tasks);

  // De-dup: Web Serial + WebUSB reporting the same FTDI device → keep Web Serial.
  const bySerial = results.find(r => r.transport === 'web-serial' && r.status === 'found');
  if (bySerial?.device?.vendorId != null) {
    const usbDup = results.find(r =>
      r.transport === 'webusb-ftdi' && r.status === 'found' &&
      r.device?.vendorId === bySerial.device?.vendorId &&
      r.device?.productId === bySerial.device?.productId
    );
    if (usbDup) {
      usbDup.status = 'none';
      usbDup.label = TRANSPORT_LABEL_PT['webusb-ftdi'];
      delete (usbDup as any).device;
    }
  }

  return results;
}

/** UI helper — pick the strongest hit from a scan. */
export function pickBestScan(results: ScanResult[]): ScanResult | null {
  const priority: ScanTransport[] = ['web-serial', 'capacitor-usb', 'webusb-ftdi', 'artnet'];
  for (const t of priority) {
    const hit = results.find(r => r.transport === t && r.status === 'found');
    if (hit) return hit;
  }
  return null;
}
