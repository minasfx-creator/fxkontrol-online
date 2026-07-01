
# Plano de Execução — Curto Prazo (30d) + Fechamento de Gaps Técnicos

Combino os dois eixos escolhidos em uma sprint única de ~30 dias, com entregas verificáveis por semana. Nada aqui altera `workMode`, política de transporte pyro, `SafetyStateMachine` ou o Safety Gate — apenas fecha wiring e amplia catálogo.

---

## Semana 1 — Fase 3 Bench Físico (FXK16 + E-STOP end-to-end)

**Objetivo:** provar E-STOP <50ms com hardware real conectado.

- Nova rota `/dev/bench-e-stop` (não indexada) com:
  - Painel de conexão FXK16 (reusa `fxk16BleHandshake` + `useFXK16Bridge`).
  - Botão "Iniciar teste" que envia N pulsos ARM→FIRE→E-STOP simulados contra LEDs de teste.
  - Cronômetro de round-trip por UI→gateway→CommandBus→FieldBus→ack, com histograma p50/p95/p99.
  - Registro automático em `safetyBlackBox` com nota `bench-e-stop-<seed>`.
- Guard: só habilita quando `deviceAggregator` reporta FXK16 `live_read_only` + provenance verified.
- 4-6 testes cobrindo cronometragem, gating por provenance e persistência do relatório.

## Semana 2 — Integração FXK32Q na aplicação web

**Objetivo:** tirar o firmware `firmware/fxk32q-esp32s3` do isolamento.

- Novo adapter `src/lib/transport/esp32Fxk32qAdapter.ts` (Web Serial + WebUSB) espelhando contrato do FXK16 (`CommandResponse` tipado, auto-disarm em link-loss 500ms).
- Registrar adapter no `UnifiedHardwareRegistry` e no `DeviceAggregator` (aliases cross-transport, provenance honesto por default `unknown/disconnected`).
- Wizard `/pairing/fxk32q` (4 passos, espelhando `/pairing/ble`): welcome → cable/wifi → handshake VERSION+STATUS 3s → success.
- Painel `FXK32QConnectionPanel` embutido no `PyroFireOnePanel` ao lado do FXK16, com Hold-to-Confirm 800ms.
- Stub honesto de OTA (endpoint `POST /firmware/update` do device, sem executar fisicamente) — sinalizado como `pilot`.
- Flag `fxk32q_web_integration` default ON, fallback OFF preserva estado atual.
- 6-8 testes: adapter discovery, handshake, auto-disarm, aliases.

## Semana 3 — Fechamento de gaps técnicos (VDL→renderer + FWsim Step 5)

**Objetivo:** parar de decodificar VDL sem renderizar; concluir wiring FWsim.

### VDL → renderer wiring (metadados que o parser já decodifica mas o motor ignora)
Bridge única `src/render/vdl/vdlRenderBridge.ts` consumindo `resolveEffect` + parser output:
- `firingPatterns` (STR/STL/FN*/BL*/TRI/VSS…) → offsets angulares de spawn em `ShellBurst` e `CakeRenderer`.
- `htmOverride` / `fanAngleDeg` → altura de abertura e leque físico.
- `cakeSegments` (HTM/DUR/LFT/DLY per-segment) → timeline interna do cake, sem re-parsear.
- `exactTubes[]` → posições determinísticas quando `isExactSimulationCake`.
- `withModifiers[]` (mine/bouquet/petal/tail/mixedStars) → materialização visual (mine burst secundária, tail nos stars, cauda mista).
- `chainCount + chainEffects + chainDelays` → sequência visual encadeada com delay real.
- `TypedAdjustment[]` (slightly/very × 18 categorias) → multiplicadores em spread/speed/lifetime.
Flag guarda-chuva `r_vdl_render_bridge_v1` default ON, subflags por área (`r_vdl_firing_patterns`, `r_vdl_cake_segments`, `r_vdl_chains_visual`, `r_vdl_adjustments`) para rollback cirúrgico.
Testes: 12-16 pinando output do bridge para cada família (não pixels — vetores/tempos).

### FWsim Wiring Step 5 (último pendente)
Ativar `r_fwsim_extended_palette` no path de resolução de cor + tunar shell burst com `perTypeStars` restantes já parseados em `fwsimGraphicsConfig.json`. Fallback OFF preservado. 4-5 testes.

## Semana 4 — 5 novos Golden Shows

**Objetivo:** cobrir os nichos de venda faltantes no `/strategy`.

Adicionar a `src/data/goldenShows/catalog.ts` (mantendo pipeline `goldenShowExport` + disclaimer + validation):

| Seed | Nicho | Duração | Módulos | Claim |
|---|---|---|---|---|
| `reveillon-copacabana-90s` | Praça urbana de grande porte, balsa | 90s | 6× FXK16 | pilot |
| `estadio-indoor-nfpa1126` | Indoor arena com proximidade de público | 45s | 2× FXK16 (só ≤3", sem shells) | pilot |
| `drone-fireworks-hybrid` | Enxame + pyro sincronizado | 120s | 4× FXK16 + Skybrush ZIP | marketing_hypothesis |
| `wedding-boutique-indoor` | Cerimônia privada / cold-spark | 60s | 2× FXK16 + SPARKULAR (CubeMesh) | pilot |
| `corporate-launch-outdoor` | Lançamento comercial sincronizado a música | 75s | 3× FXK16 | pilot |

Cada seed: pyroCues + modules canônicos, passa por `evaluatePhase1Gate` sem error-severity, `fingerprint` determinístico, export ZIP `.fir+CSV+BoM+PDF+disclaimer` funcional. Estende `phase1ExitCatalog.test.ts` (parametrizado — cobre automaticamente os novos).

---

## O que NÃO faço nesta rodada
- Nenhuma mudança em `SafetyStateMachine`, `uiCommandGateway`, `phase1/phase2Transition`, `pyroTransportPolicy` — hierarquia canônica preservada.
- Sem tocar `src/integrations/supabase/client.ts`, `.env`, `supabase/config.toml`.
- Sem BLE em `real_operation`. Sem auto-arm em qualquer path novo.
- Sem migrar claim de SwarmGPT/Skybrush de `marketing_hypothesis` (só validado após field-test real).
- Sem instrumentar funil `/pitch/us` (fica para o eixo de médio prazo se você aprovar depois).

## Entregáveis mensuráveis
- 3 rotas novas: `/dev/bench-e-stop`, `/pairing/fxk32q`, atualizações em `/strategy` e `/dev/golden-shows`.
- ~30 testes novos (bench, adapter, wizard, VDL bridge, FWsim step 5, 5 seeds).
- Suite total esperada: 1263 → ~1295 verdes.
- 4 memórias novas: bench-e-stop, fxk32q-web-integration, vdl-render-bridge-v1, golden-shows-catalog-v2.

Aprove para eu iniciar pela Semana 1, ou reordene as semanas se preferir começar pelo wiring VDL (menor risco, sem hardware).
