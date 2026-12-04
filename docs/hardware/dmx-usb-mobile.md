# DMX via USB-C em Mobile

Guia operacional para saída DMX512 pelo cabo USB-C em desktop, PWA e apps Capacitor nativos.

## Matriz de suporte

| Alvo | Transporte usado | Observações |
|---|---|---|
| Chrome/Edge desktop | **Web Serial** | ENTTEC Open/Pro, DMXking Micro, Eurolite, genérico FTDI |
| Chrome Android (WebSerial ativado) | **Web Serial** → fallback **WebUSB FTDI** | Requer OTG-C liberado pelo fabricante |
| Android nativo (Capacitor) | **Plugin USB-serial nativo** | Instalar o plugin ao exportar (ver abaixo) |
| iOS PWA e nativo | ❌ **Indisponível** | Adaptadores FTDI genéricos não passam pelo MFi. Use Art-Net Wi-Fi |

## VIDs testáveis (WebUSB FTDI)

| Fabricante | VID |
|---|---|
| FTDI | `0x0403` |
| Silicon Labs CP210x | `0x10c4` |
| WCH CH340 | `0x1a86` |
| Prolific PL2303 | `0x067b` |

## Diagnóstico

Abra `/dev/dmx-usb-mobile`:
- **Platform**: mostra flags puros (`hasWebSerial`, `hasWebUsb`, `hasCapacitorSerial`, `platform`, `isNative`).
- **Transportes disponíveis**: lista em ordem de tentativa.
- **Bench**: escolhe adapter + transporte preferido, envia UM frame all-zeros e mede latência ida-e-volta (nenhuma fixture é energizada).

## Instalação do plugin USB-serial no Android nativo

O plugin é **opcional**: não está declarado em `package.json` para não quebrar o bundle web. Após exportar o projeto para o Android Studio:

```bash
npm install
npx cap add android
# instale o plugin de USB serial de sua escolha, ex.:
npm install @lovable/capacitor-usb-serial
npx cap sync android
```

O bridge detecta o plugin em runtime (`globalThis.CapacitorUsbSerial` ou `Capacitor.Plugins.UsbSerial`). Se estiver ausente, o UI mostra o motivo `plugin-missing` e não silencia o erro.

## iOS

Não há caminho legítimo para DMX via USB-C em iOS com adaptadores FTDI genéricos (bloqueio MFi). O painel `DMXOutputPanel` mostra um banner explícito e um CTA para trocar por Art-Net Wi-Fi. Não simulamos sucesso.

## Referência cruzada

- Protocolo de dois-fios CDS: [`docs/reference/two-wire-cds-protocol.md`](../reference/two-wire-cds-protocol.md)
- Art-Net / sACN: `src/lib/dmxNexusEngine.ts`
