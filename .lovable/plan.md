## Objetivo

Plataforma inicia em **Performance**, World Shows posicionados corretamente sobre água/local proposto, templates mais detalhados, e auditoria de bugs/gaps em coreografia, scripts e formações de drones.

## Escopo

### 1. Boot default: `qualityPreset: 'performance'`

**Arquivo:** `src/store/useSceneStore.ts`

- Linha 816: trocar `qualityPreset: 'show'` → `qualityPreset: 'performance'`.
- Linha 851 (`resetToDefault`): idem `'show'` → `'performance'`.
- `DEFAULT_SETTINGS` (no topo do store) recebe override do bloco `QUALITY_PRESETS.performance.settings` para que o primeiro frame já carregue partículas reduzidas (sem flash de qualidade ultra antes do preset aplicar).
- `SceneEditorPanel` continua permitindo trocar para Show/Realistic manualmente — só o boot muda.

### 2. World Shows — bug de posicionamento (balsas no meio da cidade)

**Causa raiz:** `worldShowPresets.ts` define posições em coords locais (`x`, `z` em metros) assumindo que `+z` aponta para terra firme e `-z` para água. Quando o `gpsOrigin` é aplicado, `preset.gps.heading` **não é usado para rotacionar** o conjunto de balsas — então shows como Copacabana, Sydney, Thames, Seine renderizam o array de balsas atravessando a costa ou dentro da cidade, dependendo do azimute real da praia/rio.

**Correção:**

- Adicionar helper `applyHeading(positions, headingDeg)` em `worldShowPresets.ts` que rotaciona `(x, z)` em torno da origem usando `preset.gps.heading` antes de retornar `positions`.
- Cada `generate*()` chama `applyHeading(all, preset.gps.heading)` no return final.
- Auditar e corrigir `gps.heading` por preset (Copacabana ≈ 35° NE p/ oceano; Sydney ≈ 0° N; Thames ≈ depende do trecho; Seine ≈ 100°; Dubai/Burj fica em terra firme — heading irrelevante).
- Adicionar campo opcional `surface: 'water' | 'ground' | 'mixed'` em cada preset; quando `water`, `VenueShowOverlay` força `terrainHeight=0` e desabilita raycast ao terreno Google Tiles (que pode colocar balsas em telhados).
- `VenueShowOverlay.tsx` ao chamar `addPosition(p)`, se `surface === 'water'` força `p.y = 0` (nível do mar) ignorando elevação do tileset.

**Testes:** estender `worldShowPresetsCaliber.spec.ts` (ou novo `worldShowPresetsPlacement.spec.ts`) verificando que após `applyHeading`, o centroide do conjunto fica do lado correto da costa (validação simples: para shows `water`, distância média do ponto à origem > 50m e dispersão em x/z coerente com `surface`).

### 3. Refinar templates (detalhamento + realismo + performance)

Mantém a política já consolidada (`EFFECT_REMAP` ≤6", `tighten()` reduz intervalo):

- Aumentar densidade de mines/comets de baixa altitude nas fases de abertura (1.5× mais cues simultâneos, calibres 3"–4").
- Substituir as poucas referências residuais a `shell-12`, `shell-13`, `shell-14` (visíveis em Copacabana fase 6) pelo `EFFECT_REMAP` → `shell-05`/`shell-17` (já existe; só validar cobertura).
- Inserir camadas paralelas (mine + comet + shell baixo) nas fases 2–4 para preencher silêncios visuais.
- Atualizar `stats.calibers` para refletir o pós-remap (`"3-6"`).
- Adicionar `tighten()` faltante em chamadas de `alternating()` ainda em delay bruto.

### 4. Auditoria de coreografia / scripts / formações de drones

Quatro itens conhecidos a corrigir (escopo cirúrgico, sem mexer em SafetyStateMachine/CommandBus):

a) **`SwarmGPTPanel`** — quando IA gera formação > N drones disponíveis, falha silenciosa. Adicionar guard em `joiChoreographyHelpers.ts` (`generateFormation`) que clampa `count` ao `fleetSize` e emite warning toast em vez de no-op.

b) **`formationMaterializer.ts`** — formações geradas por IA herdam `heading=0` mesmo quando o vento/palco exige rotação; expor parâmetro `orientationDeg` propagado da intent JOI (`textFormation.ts` já tem o campo, faltava ligação no materializer → cue).

c) **`fireoneScriptParser.ts`** — cues com `chainCount` > devices reais produzem rows órfãs no export. Adicionar validação que retorna `ChainOverflowWarning` em `verificationEngine` (severity: warn, não bloqueia em design/simulation).

d) **`textFormation.ts`** — sampler de texto não respeita aspect ratio quando string contém emoji/acento alto; trocar para `formationSampler.sampleGlyphs()` (já existe) e remover caminho legado.

Cada item ganha 1 teste pinando o contrato.

## O que NÃO muda

- Não toco em `SafetyStateMachine`, `CommandBus`, `uiCommandGateway`, `FieldBus`, `executor`, `workMode`, `requestRealOperation`.
- Não altero `EFFECT_LIBRARY` nem renderers (`CometEffect`, `MineEffect`, `ShellBurst`).
- Não removo presets Show/Realistic — só o default inicial muda.
- Não toco em edge functions, schema do banco, ou exportadores (FireOne/Skybrush).

## Detalhes técnicos

```
src/store/useSceneStore.ts
  ├─ DEFAULT_SETTINGS: merge com QUALITY_PRESETS.performance.settings
  ├─ initial qualityPreset: 'performance'
  └─ resetToDefault → 'performance'

src/data/worldShowPresets.ts
  ├─ applyHeading(positions, deg) helper (rotação 2D em x/z)
  ├─ surface?: 'water' | 'ground' | 'mixed' por preset
  ├─ heading corrigido para 8 presets aquáticos
  ├─ densidade aumentada em fases 1-4
  └─ resíduos shell-12/13/14 → REMAP

src/components/editor/VenueShowOverlay.tsx
  └─ if preset.surface === 'water': p.y = 0, skip terrain raycast

src/utils/joiChoreographyHelpers.ts
  └─ generateFormation: clamp count ao fleetSize + toast warning

src/lib/formationMaterializer.ts
  └─ propagar orientationDeg → cue.heading

src/lib/textFormation.ts
  └─ remover caminho legado, usar formationSampler.sampleGlyphs

src/lib/fireoneScriptParser.ts (ou verificationEngine)
  └─ ChainOverflowWarning (warn, não bloqueia simulation)

Tests:
  ├─ worldShowPresetsPlacement.spec.ts (heading + surface)
  ├─ defaultPerformancePreset.spec.ts (boot state)
  ├─ joiChoreographyHelpers.formationClamp.spec.ts
  └─ fireoneChainOverflowWarning.spec.ts
```

## Critério de aceite

- App abre com chip "Performance" ativo em SceneEditorPanel.
- Selecionar Copacabana/Sydney/Thames/Seine renderiza balsas sobre a água do tileset (não em ruas/telhados).
- Templates não usam mais shells > 6" (teste de calibre já existente continua verde).
- IA não trava ao pedir formação maior que a frota — aplica clamp e avisa.
- Suite de testes existente continua verde + 4 novos arquivos passam.
