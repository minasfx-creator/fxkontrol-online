# FX KONTROL / SKYCANVAS NEXUS — MASTER ROADMAP

**STATUS ATUAL:** 🟡 QUARENTENA DE SEGURANÇA ATIVA (MODO TESTES)
**DATA DE AVALIAÇÃO:** 02/08/2026
**VERSÃO:** Revisão Pós-Simulação / Pre-Hardware Bench

> Fonte canônica do estado real da plataforma. Qualquer divergência entre este
> documento e memória/testes deve ser resolvida atualizando este arquivo.

---

## 🟢 FASES CONCLUÍDAS (SOFTWARE & SIMULATION)

### Phase 0: Readiness Audit & Architecture
- [x] Superfície de código estabilizada (~1030 arquivos TS/TSX, 23 páginas, 26 rotas).
- [x] TypeScript strict (`tsgo --noEmit` = 0 erros).
- [x] Pipeline de testes validada (1365 testes / 114 arquivos).
- [x] Setup GTM/SEO, Search Console verificado, sitemap submetido.

### Phase 1: Engine 3D & Show VDL
- [x] VDL completo (firing patterns, HTM/DUR, chains, cakes, exact syntax, timing solver, PTS/HPR).
- [x] Importação de biblioteca (1132 efeitos: 527 Finale + 605 Standard).
- [x] Calibração de render FWsim (bloom, tonemapping, mine, smoke).
- [x] Balística de estrelas / cometas / mines; ECS kernel com frame budget.
- [x] Timeline: drag-drop com snapping, undo/redo, resize por alças.

### Phase 2: Safety Core (Software Gates)
- [x] Porta única `uiCommandGateway` → CommandBus → SafetyStateMachine → FieldBus.
- [x] E-STOP global sempre visível e imutável na UI.
- [x] AI Guardrail ativo (bloqueio de ARM / FIRE / E-STOP por agente).
- [x] Black box forense com cadeia SHA-256 (`/dev/blackbox-inspector`).
- [x] Discovery unificado multi-transport (Serial/USB/BLE/Art-Net) + fallback automático.
- [x] Gates de fase: Fase 0 readiness audit, Fase 1 golden shows + exit catalog,
      Fase 2 (6 condições + Hold-1.2s), `requestRealOperation` com production oath,
      plan hash e política de transporte pyro (BLE banido em `real_operation`).

---

## 🟡 FASES ABERTAS (HARDWARE & FIELD OPS)

### Phase 3: Hardware Bench Validation
**Objetivo:** Transição de simulação / `live_read_only` para integração física em bancada.
- [ ] **Firmware FXK32Q:** implementar e integrar `fxk32q_artnet.{h,cpp}`.
- [ ] **Scripts de build:** acoplar `scripts/` (SEO audit, vite plugins, local-bridge, iOS/Windows prep) ao pipeline.
- [ ] **Microcontroladores:** teste de estresse ESP32-S3, relés 16ch, conversores USB-RS485.
- [ ] **Telemetria RF:** latência e confiabilidade CC1101 / SX127x em bancada.
- [ ] **DMX:** validar presets e status de link físico Waveflamer / Showven.

### Phase 4: Hardwares Pendentes / Dry Run (sem carga)
- [ ] Topologia de rede de campo (Art-Net + backup RF).
- [ ] Timeline complexa disparando relés em vazio (carga de canais).
- [ ] Validar bloqueio BLE imposto pela `pyroTransportPolicy`.

### Phase 5: Field-Test & Quarantine Lift
- [ ] **Safety review:** restaurar bloqueios a partir de `src/_quarantine/safety/` de forma auditável.
- [ ] Validar `requestRealOperation` fim-a-fim (oath + plan hash + freshness Fase 2).
- [ ] Disparo controlado de testes (single cue, chains) com auditoria black box.

### Phase 6: Production Real Operation
- [ ] Operação completa (pyro, flame bars, morteiros, Showven/FireOne).
- [ ] Field-test dos claims `marketing_hypothesis` (Skybrush, presets FWsim).

---

## Bloqueios Conhecidos

| # | Bloqueio | Impacto |
|---|---|---|
| 1 | Quarentena de safety ativa (`src/_quarantine/safety/`) | Nenhuma operação real permitida |
| 2 | Hardware físico não validado em bancada | Fases 3-6 abertas |
| 3 | Firmware FXK32Q Art-Net pendente | Bloqueia Fase 3 |
| 4 | `scripts/` standalone (não plugado no build) | Rastreabilidade de release |
| 5 | Claims `marketing_hypothesis` sem validação de campo | Comunicação comercial limitada |

**Veredito:** plataforma madura em software e simulação (verde em tipos e testes),
**não liberada para disparo real** enquanto a quarentena de safety estiver ativa e
as fases de bancada/campo não forem executadas e auditadas.
