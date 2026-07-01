# FXK DMX via USB-C no mobile — plano refinado

**Problema:** Hoje `openDMXOutput()` (`src/lib/wiredDmxEngine.ts:96`) só funciona quando `navigator.serial` existe. No app nativo Capacitor iOS/Android empacotado ele lança "WebSerial não disponível", e no PWA iOS (WKWebView) o mesmo. Também há duplicação: `useUSBDeviceStore` roda um caminho paralelo via `usbEngine` sem timing DMX, e `LinkFailoverPolicy` marca serial como stub permanente. Nada disso está integrado ao `deviceAggregator` / `portRegistry` / `MultiTransportLink`, então mesmo quando funciona não aparece na SafetyBar nem participa do fallback.

**Escopo:** só transporte + UI honesta + integração com a agregação já existente. Zero mudança em `uiCommandGateway`, `SafetyStateMachine`, `CommandBus`, `workMode`, safety gates, pyro firing, protocolos VDL/Finale.

## Matriz de suporte (honesta, sem simular)

| Alvo | Transporte | Adaptadores validáveis | Observação |
|---|---|---|---|
| Chrome/Edge desktop | Web Serial | ENTTEC Open/Pro, DMXking Micro, Eurolite, genérico FTDI | atual |
| Chrome Android (WebSerial + WebUSB) | Web Serial → WebUSB bulk (FTDI) | mesmos, se OTG-C liberar | mantém UX atual, ganha fallback FTDI |
| App nativo Android (Capacitor) | Plugin USB Serial nativo | FT232R, CH340, CP210x, PL2303 | plugin **opcional**, degrada limpo no bundle web |
| iOS PWA/nativo | ❌ USB serial indisponível (MFi bloqueia FTDI genérico) | — | UI mostra chip vermelho + CTA Art-Net Wi-Fi (usa `artnetModuleService` existente) |

## Arquivos novos

1. **`src/lib/platformCapabilities.ts`** — fonte única. Exporta `getPlatformCapabilities()` puro retornando `{ isNative, platform: 'ios'|'android'|'web', hasWebSerial, hasWebUsb, hasCapacitorSerial }`. Detecta `Capacitor.isNativePlatform()` via `import('@capacitor/core')` lazy + presença de `navigator.serial`/`navigator.usb` + `(globalThis as any).CapacitorUsbSerial`. Cache por sessão. Sem side-effects.

2. **`src/lib/transport/serialBridge.ts`** — API unificada:
   ```ts
   export interface SerialLink {
     write(bytes: Uint8Array): Promise<void>;
     close(): Promise<void>;
     readonly info: { transport: SerialTransportKind; label: string; vendorId?: number; productId?: number };
   }
   export type SerialTransportKind = 'web-serial' | 'capacitor-usb' | 'webusb-ftdi';
   export async function openSerialLink(opts: SerialOpenOpts): Promise<SerialLink>;
   export async function listAvailableTransports(): Promise<SerialTransportKind[]>;
   ```
   Ordem: `preferred` → Web Serial → Capacitor USB (lazy) → WebUSB FTDI bulk. Cada tentativa reporta erro tipado (`SerialBridgeError` com `reason: 'unavailable'|'denied'|'no-device'|'plugin-missing'|'io'`). Nunca falha silencioso.

3. **`src/lib/transport/webusbFtdiAdapter.ts`** — mínimo viável para ENTTEC Open / DMXking Micro / genérico FT232R:
   - `requestDevice({ filters: [{ vendorId: 0x0403 }, { vendorId: 0x10c4 }, { vendorId: 0x1a86 }, { vendorId: 0x067b }] })`
   - `claimInterface(0)`, control transfers: `SET_BAUD_RATE` (bRequest 0x03) usando divisor FT232R canônico (250000 baud = divisor 12 = 0x000C, 57600 = 0x0034), `SET_LINE_PROPERTY` (0x04) para 8N2/8N1, `SET_MODEM_CTRL` (0x01).
   - `transferOut(endpoint, bytes)` para frame DMX.
   - ENTTEC Pro (widget) opera igual — os bytes de framing já são preparados pelo `wiredDmxEngine`.

4. **`src/lib/transport/capacitorSerialAdapter.ts`** — wrapper fino sobre plugin. Detecta em runtime: primeiro `(globalThis as any).CapacitorUsbSerial`, senão tenta `await import('@lovable/capacitor-usb-serial').catch(() => null)`. Se ausente → `throw new SerialBridgeError('plugin-missing', 'Instale o plugin USB serial após npx cap add android')`. **NÃO adicionamos ao `package.json`** para não quebrar o bundle Lovable — o usuário instala manualmente quando exportar para Android Studio (documentado).

## Arquivos modificados

5. **`src/lib/wiredDmxEngine.ts`** — refactor mínimo. `openDMXOutput()` passa a chamar `openSerialLink({ preferred, baudRate, dataBits, stopBits, parity })` e guarda o `SerialLink` no `DMXOutputStream` (novo campo `link: SerialLink`, mantém `writer` como shim que chama `link.write`). `closeDMXOutput` chama `link.close()`. Assinaturas públicas preservadas. Adiciona `export function getPreferredDmxTransport(): SerialTransportKind | null` para UI.

6. **`src/components/editor/dmx/DMXOutputPanel.tsx`** — usa `getPlatformCapabilities()` + `listAvailableTransports()`:
   - Chip de transporte ativo (**Web Serial** / **USB Nativo** / **WebUSB FTDI** / **Indisponível**).
   - Botão "Conectar" habilitado se **qualquer** transporte disponível.
   - iOS PWA/nativo sem MFi: banner honesto "USB-C DMX indisponível em iOS — use Art-Net Wi-Fi" + botão que dispara `onSwitchToArtNet` (ou toast com deep link se prop ausente).
   - Mensagem de erro exibe `SerialBridgeError.reason` traduzido.

7. **`src/core/protocols/LinkFailoverPolicy.ts`** — `_check()` deixa de tratar serial como stub. Consulta `getActiveStream()` do `wiredDmxEngine`; se stream vivo → `serial: 'connected'`. Failover Art-Net → serial só promove serial quando `connected`. Sem mudar prioridade (Art-Net continua preferido).

8. **`src/store/useUSBDeviceStore.ts`** — só ajuste de comentário indicando que este store é o caminho **legacy per-device**; para o pipeline principal `openDMXOutput` é a fonte. Sem mudança de comportamento.

## Diagnóstico e docs

9. **`src/pages/DevDmxUsbMobile.tsx` + rota `/dev/dmx-usb-mobile`** — página read-only:
   - Dump `platformCapabilities`.
   - Lista transportes disponíveis (`listAvailableTransports()`).
   - Botão "Abrir & enviar frame all-zeros" reporta transport, bytes escritos, latência ms.
   - Ring buffer 50 eventos (transport, ok/err, ms).
   - Nenhum canal ativo, nenhuma fixture ligada — puramente bench.

10. **`docs/hardware/dmx-usb-mobile.md`** — matriz de suporte, VIDs testáveis, passos: `npx cap add android` → instalar plugin USB serial (comando exato) → `npx cap sync`. Nota MFi iOS. Link para `docs/reference/two-wire-cds-protocol.md` para contexto de outros transportes.

## Testes (Vitest, puros)

- `src/__tests__/platformCapabilities.spec.ts` — matriz iOS/Android/web com `navigator.serial`/`usb`/`Capacitor` mockados.
- `src/__tests__/serialBridge.spec.ts` — ordem de tentativa, propagação de `SerialBridgeError.reason`, `preferred` respeitado, todos ausentes → erro final claro.
- `src/__tests__/webusbFtdiAdapter.divisor.spec.ts` — tabela de divisores FT232R (250000→0x000C, 57600→0x0034, 115200→0x001A com sub-integer bits).
- `src/__tests__/wiredDmxEngine.transport.spec.ts` — `openDMXOutput` chama `openSerialLink` com params do adapter; `sendDMXFrame` roteia via `link.write`; `closeDMXOutput` chama `link.close`.
- `src/__tests__/linkFailoverPolicy.serial.spec.ts` — quando `getActiveStream()` retorna stream vivo, status.serial = connected e failover Art-Net→serial funciona.

## Fora de escopo

- Nenhuma mudança em safety/CommandBus/gateway/workMode.
- Não publicar plugin próprio; adapter degrada limpo se ausente.
- Sem alterar Art-Net/sACN engines.
- Sem tocar em VDL, Finale, pyro fire, drone formation.
- Sem integrar ao `deviceAggregator` nesta rodada — feito em rodada seguinte, quando o transporte estiver estável (esta memory já prevê `preferredTransport` no `portRegistry`).

## Riscos

- **Plugin Capacitor ausente no bundle web** → import dinâmico com try/catch retorna `plugin-missing`; UI mostra reason.
- **iOS sem MFi** → chip explícito, sem simular sucesso.
- **FT232R divisor não-inteiro para 115200** → tabela cobre sub-integer bits (0, 3, 2, 4, 1, 5, 6, 7 mapeados no bit 14-16 do wValue), testes fixam.
- **Concorrência writer** → `serialBridge.write` awaita a promise anterior antes de emitir a próxima (queue interna simples) para evitar `InvalidStateError` no WebSerial em 44 fps.
