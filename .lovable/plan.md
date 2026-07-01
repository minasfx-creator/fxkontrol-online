
# Gap & Bug Sweep — Rodada 3

Foco em fechar dívidas conhecidas nas memórias recentes (Behavior Map Pass B, VDL wiring residual, resiliência HW e higiene de debug). Zero mudança em safety/workMode/CommandBus.

## 1. Render / Behavior Map — Pass B (parcial)

`Effect Behavior Map v1` só tem wiring em Comet/Mine/Salute/FallingLeaves (Pass A). Faltam 17 famílias. Nesta rodada faço as 4 de maior impacto visual:

- **Peony / Chrysanthemum** (`ShellBurstRenderer.tsx`): substituir cálculo de `initialSpeed`/`gravity` ad-hoc por `resolveEffectVector({kind:'peony'|'chrysanthemum', pts})` — respeita `motion.initialSpeed` e `gravity` canônicos.
- **Willow / Kamuro** (`ShellBurstRenderer.tsx` branch willow): usar `behavior.motion.initialSpeed` + `tail.decay` para droop consistente (hoje usa constante 1.2 m/s do Shape Polish v1).
- **Crossette** (`ShellBurstRenderer.tsx`): consumir `behavior.split` (se ausente, fallback legacy preservado).

Flag: reusa `r_behavior_map_v1` (default ON, fallback OFF bit-equivalent).

## 2. VDL wiring residual

Dois docs canônicos ainda sem consumo em runtime:

- **`vdlAdjustments.toTypedAdjustments`** — hoje só existe como helper puro. Wiring em `vdlToEffect` para propagar `TypedAdjustment[]` no `vdlPlan.adjustments`, e em `CakeEffect`/`ShellBurstRenderer` para aplicar `size/brightness/lifetime/speed` **por-parte** (hoje só por-effect). Ganho: `Very Bright Red Peony to Slightly Dim Blue Willow` respeita escopo `To`.
- **`finalePrefireRules.resolvePrefireWithOverrides`** — wiring em `CakeEffect` para reconciliar `PFT`/`LFT`/`DLY` por segmento (hoje `cakeSegments.lftOverride/dlyOverride` são lidos mas prefire ainda usa fallback global). Elimina drift de ~50–150ms em cakes multi-shell.

Flag nova: `r_vdl_typed_adjustments_v1` (default ON).

## 3. Hardware — resiliência

- **`FXK32QAdapter`**: adicionar timeout de handshake (2s) + retry único antes de `markDisconnected`. Hoje um pacote perdido derruba o adapter.
- **`webusbFtdiAdapter`**: expor `getLastError()` para o `HardwareDiagnosticsBanner` (hoje erros de `controlTransferOut` somem em `catch{}`).
- **`multiTransportLink`**: quando `quarantineTransport` promove fallback, emitir evento `sync.transportSwitched` para o `FXK16StatusBar` mostrar chip amber (hoje só aparece após próximo TX).

## 4. Higiene de debug / dev-only

- **`effectVectorDebug`**: adicionar `maxAgeMs` configurável (hoje TTL 1500ms fixo) — útil para inspeção pausada.
- **`/dev/effects-e2e`**: baseline hoje não distingue effects com `r_behavior_map_v1` ON vs OFF; adicionar coluna `flagsHash` no snapshot para evitar falso-positivo de regressão quando um flag muda.

## 5. Testes

Novos specs (todos `.spec.ts`, sem impacto em suíte de safety):
- `shellBurstBehaviorWiring.spec.ts` (4 famílias × ON/OFF = 8 casos)
- `vdlTypedAdjustmentsWiring.spec.ts` (escopo `To`/`With`)
- `finalePrefireRulesWiring.spec.ts` (LFT override por segmento)
- `fxk32qHandshakeRetry.spec.ts`
- `effectVectorDebugTtl.spec.ts`

## Fora de escopo (rodadas futuras)
- Pass B completo (17 famílias restantes)
- Cesium install no Unreal
- Skybrush FAA Part 107 validação server-side
- FXK32Q OTA
- iOS MFi / Art-Net gateway

## Entregáveis
~12 arquivos tocados, ~5 flags novos (todos com fallback), suíte alvo +25 tests. Typecheck limpo esperado.
