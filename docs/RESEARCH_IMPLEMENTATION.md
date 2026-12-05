# FXKONTROL Unified — execução da pesquisa estratégica
Data: 2026-12-04 (BRT). Base: lovABLE. Fluxo: PR privado, CI, preview, validação, aprovação. Nenhuma migração de engine ou publicação automática.

## Decisões
- React/Three/R3F + WebGL2: preservar base atual; WebGPU somente experimento isolado com benchmark e fallback.
- Electron: preservar até existir evidência de benefício da troca.
- Reutilizar o acabamento central de sceneFinish/getRenderQuality; não criar outro renderer concorrente.
- Priorizar edição e apresentação visual de uma cena de demonstração genérica. Nenhuma integração operacional ou controle físico neste escopo.

## Backlog verificável
| Prioridade | Entrega | Critério | Estado |
|---|---|---|---|
| P0 | CI estrito de imports e lock | npm ci, zero imports não resolvidos, testes/build verdes | Verificado no commit ae2cc414 |
| P0 | Enquadramento visual | alturas e zoom contemplados, testes de projeção | CI verde, navegador pendente |
| P0 | Benchmark local | FPS canvas, média e p95, amostras, sem métricas inventadas | Instrumentação adicionada, CI e hardware pendentes |
| P0 | Navegação visual | sem salto de câmera, foco previsível, cancelar gestos | Teste manual pendente |
| P0 | Cena demo genérica | assets licenciados, abertura e captura repetíveis | Pendente |
| P1 | Edição/apresentação | mesmo estado visual, orçamento gráfico central, comparação | Pendente |
| P1 | Testes Playwright | ambiente isolado, screenshots/trace, sem credenciais de produção | Pendente |
| P2 | WebGPU | comparação com WebGL2, compatibilidade, fallback | Pendente |

## Protocolo de benchmark (metas, não resultados)
1. Usar uma cena local genérica, sem dados de cliente, com câmera e tamanho de viewport constantes. Registrar commit, navegador, SO, GPU, resolução e perfil.
2. Aquecer 10 s. Abrir painel de desempenho (Ctrl+Shift+D, ícone de atividade no desktop).
3. Registrar 10 leituras espaçadas, em repouso e durante navegação da cena. Registrar FPS canvas, média, p95, amostras, draw calls, geometries e textures; capturar screenshots locais. Não trocar de aba durante a medição.
4. Repetir com três execuções por dispositivo. Meta inicial: laptop intermediário >=45 FPS em edição; desktop >=60 FPS em edição e >=30 FPS em apresentação. Não tratar essas metas como medições.
5. O p95 mostrado é nearest-rank dos últimos até 120 intervalos de frame, não tempo de GPU, não p95 de latência de input nem p95 da sessão completa. Leituras com menos de 10 amostras não exibem p95. Aba oculta reseta a janela; valores com mais de 2 s ficam indisponíveis. O monitor global legado tem outros indicadores; não usá-los como benchmark de renderização.
6. Registrar falhas de contexto e verificar sessão de 30 min em hardware real. Nenhum dado enviado a servidor por esta instrumentação.

## Evidência e limites
CI 47452404449: 1424 testes/133 arquivos, 973 arquivos auditados, zero imports locais não resolvidos, build em 63 s. Novo commit requer CI; sem medição real de GPU/navegador nesta etapa.
Referências da pesquisa: https://r3f.docs.pmnd.rs/advanced/scaling-performance ; https://threejs.org/manual/pages/webgpurenderer ; https://playwright.dev/docs/test-snapshots ; https://dev.epicgames.com/documentation/unreal-engine/viewport-controls-in-unreal-engine .

## Viewport UX — interaction hardening
- Rebind OrbitControls start/end and box-selection subscriptions when returning from Fly/ground modes. Release stale user-active flag at cleanup.
- Do not reapply box-selection control state on unrelated display store writes.
- Treat double-click focus as an explicit visual camera request, bypassing the automatic preset grace delay when no drag is active. Ignore invalid focus coordinates and free-look mode.
- Finish camera movement only when both position and aim converge; snap the small residual to the requested view.
- Clear obsolete animation flags when leaving preset navigation or receiving a cancel request.
- Three unit tests cover convergence. Browser checks remain required: return from Fly, drag orbit, double click focus, select box, cancel view animation, switch presets. No edits to scene data, hardware, effects timing or export. No merge or deployment.

## UX — atalhos de navegação e acessibilidade
F enquadra seleção/cena, Shift+F maximiza, Home enquadra tudo, Esc cancela animação de câmera ou sai de maximizado. Guardas evitam capturar atalhos durante digitação, composição IME, painel ativo, diálogo, pointer lock e repetição automática. Botões do viewport têm nomes acessíveis e estados pressionados. Guia de atalhos corrigido. Quatro testes unitários adicionados; CI e verificação interativa pendentes. Não altera histórico de projetos, coordenadas ou programação operacional.

## UX — paleta flutuante do viewport
Cinco grupos (Câmera, Seleção, Vistas, Mapa, Utilidades) reunidos em uma única paleta desktop arrastável e recolhível. Apenas um grupo ocupa o viewport por vez; os filhos permanecem montados para preservar estado local. Arraste via handle com captura de pointer, cancelamento, setas no handle, reset e posição persistida localmente. Limites são relativos ao canvas, recalculados ao redimensionar. Quatro testes da geometria adicionados. Não substitui ainda os painéis restantes (TacticalDock, bookmarks, inspetores e overlays) nem garante ausência de sobreposição de popovers abertos; validação real no navegador e CI pendentes. Mobile não alterado; nenhum dado do projeto ou controle físico modificado.

## UX — correção desktop: submenus e encaixe
A revisão posterior elimina o dropdown de câmera dentro de outro menu: a aba Câmera exibe controles inline, com rolagem limitada pela altura da paleta. A paleta usa largura/altura máximas relativas ao viewport, recolhe ao clicar novamente na aba, memoriza recolhimento e encaixa nas bordas próximas ao soltar o arraste. Três testes de encaixe adicionados. Outros popovers ainda precisam de validação no navegador. Mudança somente de UI, sem modificar dados de projeto. A branch lovABLE não foi alterada.

## UX — biblioteca compacta
Removido o preview 3D inline (132 px) e sua importação do catálogo principal. Cada linha mantém miniatura estática de 24 px ou fallback visual, nome, metadados existentes e botão independente de detalhes. Clique simples seleciona sem expandir, com arraste/duplo clique e ações existentes preservados sem mudanças. Cabeçalho e busca compactados, texto em português, indicador redundante sobre o campo de busca retirado. Componentes de preview não foram excluídos do repositório. Nenhuma alteração no modelo de dados, efeitos ou lógica de operação. Validar no desktop e no CI; sem merge automático.

## UX — limpeza transversal, rodada 2
- Biblioteca: filtros de origem e família recolhidos por padrão, contador visível de filtros ativos, limpeza explícita, filtros principais com nomes acessíveis. Área de lista flexível com min-height zero. Não altera os critérios de filtragem nem os dados.
- Viewport: primeira visita abre a paleta recolhida; preferência existente continua respeitada.
- Ajuda de atalhos: usa Dialog compartilhado para foco e Escape, reduz cabeçalho e remove versão antiga do rodapé. Mantém a lista de comandos original.
- Commander: não remove indicadores de modo real/teste, estado ou segurança; não modifica operação.
- PR 29 primeira revisão (8dffe13): duas execuções CI aprovadas. Esta revisão requer nova CI e validação visual; não houve merge/deploy automático.

## Direção visual — industrial / técnica
Preferência: interface sóbria, grafite e aço, contraste legível, sem emojis decorativos, sem excesso de cores, brilhos ou animações. Usar a cor existente de seleção de modo discreto, preservar cores de miniaturas e indicadores semânticos (avisos, erros, estados reais). Nesta revisão: navegação lateral com ícones estáveis, sem magnificação por mouse, sombras luminosas removidas, busca revela grupos recolhidos e limpa ao fechar, persistência de favoritos tolera dados inválidos; paleta opaca com cantos discretos; biblioteca com seleção neutra, menos ornamentos e sem brilho nas miniaturas. Sem alterar controles operacionais, dados ou renderização da cena. Escopo inicial: editor desktop. CI e revisão visual pendentes; sem merge automático.

## UX — correção de orientação de modelos cenográficos importados
SiteModelRenderer gravava X/Y/Z mas renderizava apenas Y. Corrigida a conversão para os três eixos. O vínculo do TransformControls usa referência de grupo em estado para também montar quando o modelo já nasce selecionado; a atualização ignora valores não finitos e escala não positiva. Três testes de conversão visual adicionados. Escopo restrito a meshes de cenário importadas, não altera ângulos de lançamento, dispositivos, trajetórias ou comandos reais. CI e teste interativo pendentes.

## Acabamento visual — fumaça no Studio
A opacidade da fumaça desenhada pelo shader matte não respondia ao ajuste Smoke Opacity. Nesta revisão o controle existente alimenta apenas a composição visual de fumaça da prévia de fogos na timeline: 0 a 0,65 de multiplicador de alpha, com 0,5525 no ajuste padrão 0,85. Não é uma medição de quantidade real de fumaça. As demais partículas, máquinas de efeitos dedicadas, dados, duração, geometria, dispositivos e lógica operacional não foram alterados. Três testes unitários verificam limites e entradas inválidas. A aparência final depende da composição de múltiplas camadas e precisa ser validada visualmente; CI desta revisão pendente.

## Studio — superfície contínua da água
A superfície sintética anterior mantinha o chão seco mesmo quando waterEnabled habilitava reflexos. Adicionada base visual opaca no nível de água existente, com ondulação somente de cor, sem furos de alpha ou deslocamento de geometria. Evita sobrepor textura de satélite, neblina de chão, logotipo de piso e camada de piso molhado à superfície. O palco SFX e a visualização geográfica permanecem fora dessa substituição. Nenhuma mudança em trajetórias, programação, acionamento ou controle de equipamento. Validação interativa do shader e dos reflexos em navegador pendente.
## Commander — revisão de apresentação (somente leitura)
A interface contém indicadores de Dry Run, que devem permanecer quando representam estado efetivo, e quatro indicadores de pontes de rede com estado offline fixo. A presença desses indicadores não comprova conexão com equipamento. Não foram realizadas conexões, comandos de teste, alterações de lógica operacional ou mudanças nos estados de segurança. Verificação física precisa ocorrer em ambiente de bancada autorizado, com saídas desenergizadas e equipe qualificada.

## UX — painéis móveis e transparência de conectividade
Arraste com captura por identificador, cancelamento seguro, área independente para recolher, navegação por setas, limites de tela e observação de tamanho. Folha móvel com cancelamento de toque, alvos de 44px e rolagem flexível. Três testes de limites adicionados. Commander: quatro indicadores estáticos substituídos por aviso textual de estado não verificado, sem alterar telemetria, comandos, estados operacionais ou avisos. HPR operacional não alterado. CI e teste em navegador pendentes. Próxima fase visual: contraste, estabilidade de partículas luminosas, composição e apresentação do Studio, sem alterar parâmetros reais de equipamento.

## Commander — remoção de cartões demonstrativos
Retirados das abas overview e systems os cartões de subsistemas com campos simulados/fixos e o resumo agregado de canais e falhas derivado dos mesmos dados. Mantidos TelemetryMini, aviso de integrações não verificadas, indicadores Dry Run e controles/avisos existentes. Não foram alterados protocolos, estado interno dos equipamentos, lógica de acionamento ou conexões. O PR 29 revisão 4705768 teve falha no build por fechamento incorreto do useEffect do painel flutuante; restaurado o cleanup do ResizeObserver/listener e fechamento da função. Nova CI e validação no navegador pendentes.

## Diagnóstico local de disponibilidade Bluetooth
Adicionada seção independente em Configurações, sem integração com Commander, cues, acionamento, identificação, pareamento ou comunicação com equipamentos. Consulta apenas a disponibilidade nominal do navegador e diferencia contexto inseguro, API ausente, disponibilidade desconhecida e erro. Quatro testes unitários. Nenhuma conexão física foi estabelecida; compatibilidade de terceiros com tomadas Smart Life GLA021J permanece não verificada. Referências: https://developer.mozilla.org/en-US/docs/Web/API/Bluetooth/getAvailability e documentação Tuya CB3S/CB2S. CI e verificação em dispositivos reais pendentes.

## FXK Virtual Devices — laboratório exclusivamente visual
Seção independente em Configurações com oito lâmpadas ilustrativas, botões que modificam apenas estado React local, histórico limitado a 50 eventos e reinicialização. Modelo puro com cinco testes unitários. Nenhum adaptador de hardware, API de Bluetooth, rede, persistência, barramento, cue ou lógica de acionamento é utilizado. Não é uma console de operação nem um teste de comunicação com equipamento. CI e validação visual pendentes.

## Studio Clean — acabamento visual e modelos de cenário
Novo preset visual não destrutivo para o ambiente, piso neutro, grade discreta, sem névoa de chão ou fumaça no preset. Novos projetos e reset usam piso neutro; opacidade de fumaça zero no perfil Performance. Presets anteriores continuam disponíveis. Modelos de cenário reutilizam materiais/geometrias GLTF sem clonagem incorreta de arrays, e alteração da URL permite recuperar a tentativa de importação. Proteção contra valores não finitos em bloom com teste. Sem alteração de trajetórias, cues, parâmetros físicos ou controle de equipamentos. CI e inspeção visual pendentes.

## Workspace de edição visual
Primeira etapa desktop: biblioteca e cena destacáveis, coexistência de janelas, arraste e redimensionamento por mouse ou teclado, reencaixe e fechamento. Geometria e lista de janelas persistidas localmente; área de janelas limitada entre barra superior e timeline. O workspace flutuante fica oculto no modo live e em viewport maximizado. Nenhuma alteração em lógica dos painéis, comandos, cues ou equipamentos. Quatro testes puros de layout. A reancoragem remonta o conteúdo do painel; preferências transitórias locais podem reiniciar. CI e teste visual pendentes.

## Workspace e acabamento visual — segunda etapa
Mantida a ordem DOM estável ao trazer janelas à frente; redimensionamento com canto de origem fixo e botão de restaurar posição e tamanho. Duas novas verificações de geometria. Corrigida duplicação de superfícies de água no ambiente externo (StageGround mantém a superfície existente). Grade respeita a cor configurada, intensidade visual e zero oculta a grade; sem alterar tamanho de células ou coordenadas. Intervalo de névoa protegido contra valores inválidos, cor atmosférica atualizada para Fog linear e exponencial. Sharpen não recorta mais o intervalo HDR antes do tone mapping e preserva alpha. Três novos testes de preferências visuais. Alterações exclusivamente de apresentação; nenhum ajuste de shapes físicos, trajetórias, cues ou equipamentos. CI e validação GPU desta revisão pendentes.

## Auditoria transversal — 05/12/2026
PR 30 revisão 325bbe4: duas execuções CI concluídas com sucesso (47475179862, 47475175969). Inventário Git: 2405 arquivos, 140 arquivos de testes em src. Revisão direcionada, não equivale à execução de todos os módulos. Navegador de projetos: diferenciar erro de consulta e lista vazia, recuperar spinner, ignorar respostas de consultas obsoletas, prevenir cliques concorrentes, botões acessíveis e data inválida. Perfil: recuperação após falha e bloqueio de envio repetido. Prefetch: página inicial correta e cache somente de rotas reconhecidas. Sem mudanças na serialização de projetos, programação, coordenadas, segurança ou hardware. Registro de pendências em docs/STUDIO_VALIDATION_BACKLOG.md. CI desta revisão pendente.

## Biblioteca — QA de apresentação
Verificação individual das entradas das sete fontes estáticas do menu, inclusive IDs repetidos entre fontes, para presença de metadados visuais e resolução de miniatura/swatch. Componente decorativo compartilhado entre lista e tabela com fallback em erro de imagem, imagem contida sem corte e tratamento de override vazio. Cores de fallback limitadas a hex válido; não altera valores originais. CI pendente. Não é teste de renderização 3D nem aferição de tamanho, altura, duração física ou operação real. Dados de equipamentos e importações privadas em runtime não inspecionados.
