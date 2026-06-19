## Gaps mapeados em TODAS as esferas de criação de formação

Auditei: `formations.ts` (16 shapes geométricos), `textFormation.ts`, `modelToFormation.ts` (OBJ/STL/GLTF/SKP), `videoToFormation.ts`, `formationMaterializer.ts`, `trajectoryOptimizer.ts`, `boidsEngine.ts`, edge `generate-formation` (AI), slice `droneFormationSlice.ts`, painel `SwarmGPTPanel.tsx`, exporter `exportEngine.exportVVIZ`.

### Gaps confirmados

1. **Orientação rígida** — `DroneFormation.points: {x,z}[]` força tudo no plano horizontal. Texto / coração / smiley / imagem / silhueta de vídeo / silhueta de modelo viram outdoor deitado. O próprio system-prompt da IA diz "Vertical axis (z in your output) is MORE impactful", contradizendo o materializador.
2. **Texto invertido** — sinal de Y do canvas mapeado para plano horizontal vira o glyph quando lido pela plateia.
3. **Sampling primário** — Fisher-Yates random no texto/imagem/vídeo → clusters e buracos. Nenhuma garantia de `minSeparation` (regra de 2 m só vive no prompt da IA).
4. **AI sem validação** — edge function devolve `[{x,z}]` da LLM cru: não confere contagem, não normaliza centroide, não impõe espaçamento, sem re-sample se vier esparso.
5. **Modelos 3D** — projeção fixa "top-down" (XZ). Não há opção de projetar pela vista frontal (XY) que é o que a plateia vê.
6. **Trajetórias se cruzam** — `materializeFormation` faz pareamento pad↔ponto por **índice**, não por vizinho mais próximo (Hungarian). Drones cruzam o ar em transições.
7. **Sem otimizador** — `trajectoryOptimizer.ts` (vel/accel/jerk/separation) existe mas **nunca é chamado**. Resultado: nada respeita 8 m/s, sem suavização Catmull-Rom, sem aviso de violação.
8. **Bézier handles fixos** — control-in/out idênticos para todas as trajetórias, ignorando distância e direção → curvas estranhas em transições curtas.
9. **Reuso de pads quebrado** — quando contagem cresce, materializer cria pads novos e abandona os antigos órfãos.
10. **Outlines vazios em N grande** — círculo/estrela/coração/diamante/cruz só geram contorno; 500 drones num círculo ficam num anel fininho com vão central.
11. **Preview 3D fixo** — mesmo se ponto for vertical, o renderer assume plano horizontal.
12. **Aspect ratio quebrado** — texto longo é forçado em `2*radius` independente da altura do glyph; imagem perde proporção.
13. **Sem persistência de orientação / depth / yaw** — não dá pra inclinar parede de drones, mirar a plateia, ou empilhar formações.
14. **Drone count vs área** — nenhum cap automático para evitar pedir 800 drones num coração de raio 10 m (densidade impossível ≥ 2 m).

### Refatoração proposta — 5 frentes ortogonais

#### F1 · Tipo unificado de ponto + orientação

`projectTypes.ts`: `points: FormationPoint3D[]` onde `FormationPoint3D = { x: number; y?: number; z?: number }`. Compatível com legado (campo `z` continua válido).

```ts
orientation?:
  | 'horizontal'                 // chão (atual)
  | 'vertical'                   // parede XY mirando audiência
  | { pitchDeg: number;          // -90..+90, 0 = vertical
      yawDeg?: number;           // rotação Y para alinhar à plateia
      depth?: number };          // Z no mundo
```

Default por `formationType`:
- `text`, `image-traced`, `video-traced`, `model-traced`, `heart`, `smiley`, `pattern`, `arrow`, `crown`, `anchor`, `phoenix`, `treble-clef`, `butterfly` → **vertical**
- `grid`, `circle`, `spiral`, `wave`, `firework`, `vortex`, `geodesic-sphere`, `cube`, `mandala`, `globe` → **horizontal**

#### F2 · Materializer 2.0

`formationMaterializer.ts`:
- Detecta `vertical | tilted` e mapeia `(px, py)` para world `(px, height + py*cos(pitch), depth + py*sin(pitch))`, com rotação `yaw` em torno de Y.
- **Hungarian assignment** pad↔ponto (algoritmo `O(N³)` com poda; barato até 1000 drones) → trajetórias paralelas, zero cruzamentos.
- **Bézier dinâmico**: handles proporcionais à distância e direção (`|control| = dist * 0.25`, alinhado ao vetor de movimento) — curvas suaves em qualquer escala.
- **Reuso correto de pads**: se contagem mudou, mantém pads existentes e cria/remove só a diferença; mapeia trajetórias para os pads pelo Hungarian.
- Pluga `trajectoryOptimizer.ts` opcionalmente (flag `optimizeTrajectories`): suaviza Catmull-Rom, limita velocidade/aceleração/jerk, reporta violações.

#### F3 · Sampler universal sem buracos

Novo `src/lib/formationSampler.ts` consumido por `textFormation`, `modelToFormation` (projeção 2D) e `videoToFormation`:

```text
1. Raster alta-res (≥ √N · 24, cap 512) ou silhueta 3D projetada
2. Máscara binária (alpha > 96 / threshold configurável)
3. Distance Transform (chamfer 3-4-5)
4. Bridson Poisson-disk com r = √(maskArea / N) · 0.92
5. Se candidatos < N: relaxa r 10%, re-tenta (máx 4×)
6. Se > N: lloyd-relaxation (3 iter) sobre Voronoi → distribui uniforme
7. Garante minSeparation 2.0 m absoluto pós-escala
```

Suporta **outline** ou **filled**; oferece versão filled para todas as shapes geométricas (resolve outlines vazios em N grande).

#### F4 · IA com validação e auto-reparo

Edge `generate-formation` retorna pontos → cliente valida:
- Conta exata; se faltar, completa com Poisson em torno do centroide; se sobrar, descarta os mais próximos.
- Normaliza centroide a (0,0).
- Escala para `radius` solicitado preservando aspect ratio.
- Força `minSeparation = 2 m` via Lloyd.
- Detecta plano natural (variância XY vs XZ); se shape "lê" verticalmente (texto/coração/smiley), promove a orientation `vertical` automaticamente.
- Adiciona ao system-prompt: "output (x,y) where +Y is up; we will materialize vertically by default".

#### F5 · UX + preview + export

- Card de formação em `SwarmGPTPanel.tsx`: chip Horizontal / Vertical / Inclinado (slider pitch −90..+90), input depth (m), input yaw (°), botão "Auto-mirar plateia" (yaw a partir da posição da câmera).
- Preview 3D respeita a orientação ao desenhar pontos de formação.
- Botão "Otimizar trajetórias" no card (chama `trajectoryOptimizer.optimize`).
- Aviso "Densidade alta — reduza drones ou aumente raio" quando Poisson não consegue colocar N pontos com 2 m.
- Snapshot test: texto "FX" + coração + smiley vertical → VVIZ tem `y > 0` no waypoint final e Hungarian deixa max-cross-distance menor que materialização ingênua.

### Arquivos tocados

- `src/types/projectTypes.ts` — `FormationPoint3D`, `orientation`.
- `src/lib/formations.ts` — `defaultOrientation` por type; opção `filled` em circle/heart/star/diamond/cross/wave/spiral.
- `src/lib/textFormation.ts` — retorno {x,y}, sampler novo, raster maior.
- `src/lib/modelToFormation.ts` — projeção configurável (top / front / iso), sampler novo, retorno 3D opcional.
- `src/lib/videoToFormation.ts` — retorno {x,y}, sampler novo.
- `src/lib/formationSampler.ts` — **NOVO** (Poisson-disk + Lloyd + Hungarian helpers).
- `src/lib/formationMaterializer.ts` — orientação, Hungarian, Bézier dinâmico, reuso de pads, hook do otimizador.
- `src/lib/trajectoryOptimizer.ts` — exporta `optimizeFormationTrajectories(trajs, constraints)` consumível pelo materializer.
- `src/store/slices/droneFormationSlice.ts` — propaga `orientation` em add/update, re-materializa em updates relevantes.
- `src/components/editor/SwarmGPTPanel.tsx` — UI de orientação/inclinação/depth/yaw/auto-mirar/otimizar.
- `supabase/functions/generate-formation/index.ts` — system-prompt atualizado (Y up, vertical default p/ pictóricas).
- Tests novos: `formationSampler.spec.ts`, `formationMaterializerOrientation.spec.ts`, `hungarianAssignment.spec.ts`, `textFormationVertical.spec.ts`, `aiFormationValidation.spec.ts`.

### Fora de escopo

- ARM/FIRE, safety state machine, command bus, Lovable Cloud schemas — zero impacto.
- Coordenada do `exportEngine` (já correta).
- Persistência server-side de orientação (campo opcional, retrocompatível).

### Validação

- Vitest cobre: contagem exata, minSeparation real ≥ 2 m, orientation vertical materializa y > height, Hungarian reduz soma de distâncias vs índice direto, AI inválido é auto-reparado.
- Manual em `/swarm-gpt`: gerar "MINAS 2027" + coração + smiley + Brazilian flag + foto importada + clipe de vídeo + modelo OBJ → todos em pé, sem buracos, exportar VVIZ e abrir no Finale para validar.
