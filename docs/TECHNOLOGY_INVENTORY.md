# FXKONTROL — Inventário tecnológico e recuperação

Snapshot auditado: `6349514592ecaaca361796df26f059b50ae887b6` (main). Árvore Git recursiva completa, sem truncamento. Inspeção estática; build e testes ainda não executados.

## Dimensão
- 2.233 arquivos versionados, 1.218 em src (531 TS e 334 TSX).
- 242 arquivos em src/components/editor; 30 domínios em src/core; 19 arquivos em src/modules/swarmgpt.
- 877 arquivos em public/finale-presets; 88 arquivos src com sufixo test/spec TS/JS.
- Soma dos tamanhos lógicos dos blobs: 150.813.484 bytes. release/: 98.608.079 bytes (65,38%). Não confundir com tamanho comprimido do Git ou do clone.
- 20 grupos de blobs idênticos em src com tamanho superior a 100 bytes, observados em ícones SVG. Não deduplicar antes de validar consumidores.

## Mapa tecnológico
| Área | Evidência atual | Ação |
| --- | --- | --- |
| Studio | src/pages/Index.tsx importa SkyCanvas de forma lazy | Preservar entrada atual e testar fluxos |
| 3D | src/components/editor/SkyCanvas.tsx usa React Three Fiber e importa iluminação, reflexos e exposição de render_ultra | Tratar render_ultra como biblioteca complementar, não como duplicata |
| Navegação | PositionTransformGizmo.tsx integrado ao SkyCanvas | Testar interação e estado visual |
| Água | SkyEnvironment.tsx referencia waterRendering | Verificar integração visual em cenários reproduzíveis |
| WebGPU | skyCanvasRenderer.ts possui fábrica; SkyCanvas2 e hook de capacidade são encontrados na busca | Não declarar WebGPU ativo no Studio sem teste; preservar fallback |
| Visualização V2 | src/components/show3d/v2/SkyCanvas2.tsx | Recuperar dependências em ambiente isolado |
| SwarmGPT | index.ts exporta pipelines V2 e V3; agentes e tipos presentes | Conferir dependências e contratos antes de reativação |
| VVIZ | src/lib/vvizImporter.ts exporta importVVIZ/importVVIZAsync; src/modules/vviz contém index e uploader | Comparar caminhos, preservar formatos e não substituir automaticamente |
| Biblioteca | public/finale-presets; src/assets | Catalogar proveniência e direitos de distribuição |
| Distribuição | electron/, capacitor.config.ts, release/ | Separar artefatos de build após teste de empacotamento |

## Lacunas verificadas

### VVIZ
O barrel src/modules/vviz/index.ts exporta importVvizFile, reduceVvizPayload, validateVvizPayload e normalizeVvizProject; cada arquivo retornou 404 na main. A árvore atual também não contém types.ts desse módulo.
O commit [03e0ce9](https://github.com/minasfx-creator/fxkontrol-online/commit/03e0ce9e7cc0e84ece96080c023c67d9adcf7468) contém os cinco arquivos; leitura histórica confirmada. Um revert posterior aparece em 5ddbe4e.
O código histórico reduz arrays e elimina campos por heurística. Não restaurar cegamente: comparar com o importador atual, testar preservação de dados e validar limites/cancelamento. Não usar redução com perda silenciosa em dados autoritativos.

### SkyCanvas V2
A árvore atual mostra apenas SkyCanvas2.tsx em src/components/show3d/v2, apesar de imports locais de Environment, camadas e componentes de recuperação.
Environment.tsx foi recuperado para inspeção no commit [ce14e34](https://github.com/minasfx-creator/fxkontrol-online/commit/ce14e34964cfd5820df86282ccb2ea29506c1246). O histórico mostra revert em 2acdab6. Investigar fechamento transitivo dos imports antes de restaurar.

### SwarmGPT
O barrel exporta caminhos utils/geometry, advanced, core/validation, core/pipeline, physics, fields, gpu e marketplace que não aparecem na árvore atual. utils/geometry.ts foi confirmado no commit [e037517](https://github.com/minasfx-creator/fxkontrol-online/commit/e0375178e80e6b263857227b6c3ba36952666943). O histórico mostra revert em 2acdab6. Validar cada dependência, sem presumir que os pipelines estejam ativos.

## Ordem de trabalho
1. Proteger configuração e revisar acesso; não reproduzir credenciais.
2. Construir baseline de CI, incluir diagnóstico de TypeScript e registrar falhas.
3. Recuperar módulos isoladamente, com histórico, licença, contratos e testes.
4. Comparar renderizadores com cenas visuais idênticas e métricas de desempenho; evitar troca global.
5. Consolidar interfaces duplicadas apenas com evidência de equivalência.
6. Separar releases e binários sem reescrever histórico nem remover meios de distribuição existentes antes de validar alternativas.

Nenhuma restauração de runtime realizada neste inventário. A presença de um arquivo não demonstra integração funcional. A prioridade é recuperar e validar, não empilhar versões ou alterar mecanismos de segurança/controle físico.
