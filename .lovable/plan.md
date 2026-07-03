
# Waveflamer Plug & Play — Mobile UX + Scanner Hardware (v2, gaps corrigidos)

Revisão do plano anterior após checar o código: `autoDetectDmxAdapter` (linha 257 de `wiredDmxEngine.ts`) já cobre 80% do scanner Web Serial+WebUSB. O novo módulo scanner só precisa **agregar Art-Net e Capacitor USB** por cima do que já existe, sem duplicar lógica. Também aparece que `unifiedDiscovery`/`deviceAggregator`/`portRegistry` (memória do projeto) **não estão importados no path DMX** — o wizard fica standalone pro escopo Waveflamer e não invade essa arquitetura maior.

## Gaps identificados & mitigações

| # | Gap | Mitigação |
|---|-----|-----------|
| 1 | `autoDetectDmxAdapter` já existe e faz getPorts()+WebUSB — redundante duplicar | Scanner novo **chama** `autoDetectDmxAdapter({ promptIfMissing: false })` como sub-passo, só adiciona Art-Net + Capacitor USB |
| 2 | `describeTransportFailure` proposto colide com `REASON_LABEL` já existente em `DMXOutputPanel.tsx` | Mover `REASON_LABEL` para `serialBridge.ts` e exportar como `describeTransportFailure()` com ações PT anexadas; painel consome via import |
| 3 | Auto-reopen via `navigator.serial` events pode conflitar com listeners que outras camadas já tenham | Registrar UM listener global idempotente em `wiredDmxEngine.ts` com flag `_dmxAutoReopenInstalled` |
| 4 | localStorage key `fxk.waveflamer.lastPairing.v1` sem cleanup | Cap 1 entrada, versionada, com fallback silencioso em quota-fail (padrão já usado no projeto) |
| 5 | Wizard como `Sheet` do shadcn pode empilhar sobre `GlobalEStopButton` (z-[9999]) | Sheet fica em `z-[9000]` (abaixo do E-STOP) — E-STOP sempre visível |
| 6 | Scanner Art-Net dispara UDP mesmo em iOS (indisponível) | Feature-detect antes: `caps.platform === 'ios' && !caps.hasWebSerial` → só oferece Art-Net Wi-Fi, pula scan USB |
| 7 | `runFixtureTest` cap 25% ignora estado do `SafetyStateMachine` | Bloquear botão de teste quando `workMode === 'real_operation'` (usa `useWorkMode` já existente) — teste é ferramenta de bench, não de show ao vivo |
| 8 | Nada garante que Capacitor plugin resolveu antes do scan terminar | Scanner tem timeout duro por transporte (800ms USB, 1200ms Art-Net) e retorna resultados parciais |
| 9 | Wizard mobile 440px pode cortar linhas de transporte com labels PT longos | Truncate + tooltip; badges usam ícones + texto curto (`✓` `—` `⚠` `⏱`) |
| 10 | Tests atuais cobrem `serialBridge` mas não o novo agregador | Adicionar 5 tests focados: sem hardware, iOS-only-Art-Net, timeout parcial, Capacitor ausente, dedup Web Serial vs WebUSB do mesmo FTDI |

## Fluxo alvo (mobile 440×799, cabe sem scroll)

```text
┌─────────────────────────────┐   ┌─────────────────────────────┐   ┌─────────────────────────────┐
│  ← Waveflamer · Conectar    │   │  ● Escaneando… (2/4)        │   │  ✓ FTDI Enttec pronto       │
│                             │   │                             │   │                             │
│    [ícone antena+cabo]      │   │   USB Serial   ✓ FTDI       │   │   Universe 1 · 44fps        │
│                             │   │   USB Nativo   —            │   │   6× Waveflamer · CH 1–36   │
│    Pluga USB-DMX ou         │   │   WebUSB-FTDI  ✓ fallback   │   │                             │
│    conecta na rede          │   │   Art-Net Wi-Fi ⏱ scan…     │   │   [ Pulso teste (≤25%) ]   │
│                             │   │                             │   │   [ Iniciar streaming  ]    │
│  ┌───────────────────────┐  │   │   [Cancelar]                │   │   ⚙ Configuração manual ▾  │
│  │   ESCANEAR HARDWARE   │  │   │                             │   │                             │
│  └───────────────────────┘  │   │                             │   │                             │
│  ⚙ Configuração manual ▾    │   │                             │   │                             │
└─────────────────────────────┘   └─────────────────────────────┘   └─────────────────────────────┘
      Passo 1 · CTA único              Passo 2 · Scanner live            Passo 3 · Pronto + verify
```

CTAs `min-h-[56px]` iOS-friendly, grid 1-col, `ShowvenQuickPatchPanel` colapsado em "Configuração manual".

## Arquivos

**Criar**
- `src/lib/fxkDmxHardwareScanner.ts` — agregador honesto (~140 linhas; delega Web Serial+WebUSB pra `autoDetectDmxAdapter`, adiciona Art-Net UDP + Capacitor USB, timeouts por transporte)
- `src/lib/waveflamerPairingMemory.ts` — persist/restore last pairing
- `src/components/editor/dmx/WaveflamerPairingWizard.tsx` — Sheet mobile-first, 3 steps (~320 linhas)
- `src/components/editor/dmx/HardwareScanRow.tsx` — linha por transporte com badge honesto
- `src/__tests__/fxkDmxHardwareScanner.spec.ts` — 5 casos (ver gap 10)

**Editar**
- `src/lib/transport/serialBridge.ts` — `openSerialLink({ preferAuthorized })` + export `describeTransportFailure(reason): { label, action }`
- `src/lib/wiredDmxEngine.ts` — `installDmxAutoReopen()` idempotente + `reopenLastKnown()`
- `src/components/editor/dmx/DMXOutputPanel.tsx` — botão primário "Conectar Waveflamers", collapse do painel avançado, consome `describeTransportFailure`

## Fora de escopo (reforçado)

- Zero mudança em `CommandBus` / `SafetyStateMachine` / `workMode` / `uiCommandGateway` / `GlobalEStopButton`.
- Não toca `unifiedDiscovery` / `deviceAggregator` / `portRegistry` (arquitetura hardware maior fica pra outra rodada).
- Não adiciona novo perfil DMX nem novo transporte físico.
- `runFixtureTest` continua exatamente como está (cap 25%, safe-idle no final).

## Verificação

- 5 unit tests novos no scanner (mocks de `navigator.serial`/`usb` + Capacitor ausente + UDP timeout).
- Playwright shell: viewport 440×799, montar `DMXOutputPanel`, screenshot dos 3 passos do wizard, validar `min-h-[56px]` nos CTAs e que scanner retorna 0 resultados sintéticos no sandbox sem hardware.
- Build + typecheck limpos (harness roda automático).
