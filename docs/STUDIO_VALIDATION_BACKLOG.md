# FXK Studio — revisão de continuidade (05/12/2026)

Base auditada: PR 30, commit 325bbe4b08fd688bc05119251f84cb82690cb83b. Dois workflows concluídos com sucesso. Inventário: 2405 arquivos no repositório e 140 arquivos de teste em src. Os resultados não comprovam comportamento de browser, GPU, equipamento ou todas as rotas.

| Área | Evidência / estado | Validação restante |
| --- | --- | --- |
| Workspace | Biblioteca e cena destacáveis; testes puros de geometria | Teste visual de foco, drag, resize, reencaixe, persistência, múltiplas resoluções; perfis personalizados ainda não implementados |
| Ambiente | Studio Clean e preferências de grade; correção de névoa | Comparar qualidade visual em desktop e mobile |
| Água | Removida duplicidade de superfícies externas | Verificar superfície, reflexos e comportamento em GPU real |
| Renderização | Correções de HDR, bloom e opacidade padrão | Inspeção visual de cor, contraste, artefatos e FPS; shapes específicos não alterados |
| Modelos importados | Correção de materiais múltiplos | Teste de GLTF com múltiplos materiais e falha de carregamento |
| Google Earth | Reconhecimento de superfície cenográfica solicitado; não implementado | Validar carregamento e legibilidade de modelos; geometria fotogramétrica não constitui levantamento certificado |
| Câmera | Framing e cancelamento de animações previamente revisados | Testar navegação genérica do cenário e atalhos |
| Projetos | Corrigida interface de listagem e recuperação de erros | Testes de interface com dados de demonstração, erro de rede e abertura/fechamento |
| Configurações | Recuperação de falha de envio de perfil | Teste de formulário e estado de carregamento |
| Commander | Cartões demonstrativos removidos; estados não verificados identificados | Verificação de apresentação e distinção entre dados reais e não verificados; manter avisos existentes |
| Virtual Devices | Laboratório local visual implementado | Confirmar interface; não representa conexão nem acionamento físico |
| Desktop e mobile | CI passou na revisão auditada | Testar navegador e Electron em dispositivos reais; sem validação física |
| Segurança | Roadmap mestre de agosto descreve quarentena ativa e pendências de hardware | Estado atual de operação não validado; preservar bloqueios, nenhuma liberação ou integração física nesta auditoria |

Escopo desta revisão: interface, recuperação de erros, apresentação e inventário de pendências. Não é certificação de segurança, teste end-to-end de todos os módulos nem aprovação operacional. Não altera a lógica de acionamento, posicionamentos operacionais ou as proteções existentes.

### Biblioteca — verificação de apresentação por entrada
Nova suíte `src/data/__tests__/catalogPresentation.spec.ts` percorre as sete fontes estáticas sem deduplicação, com teste individual por entrada para nome, identificador, resolução de miniatura e swatch de fallback. Entradas do usuário em runtime não fazem parte da suíte. Resultados de CI, carregamento real das imagens, comparação de frames e revisão artística ainda pendentes. Miniatura de família não certifica o shape. Altura, dimensão, duração física e desempenho real de efeitos não são validados por este teste; nenhuma tabela técnica foi modificada.

### Scene Assets — coleção inicial
Aba Cenografia no marketplace existente, aberta por padrão. Seis modelos originais ilustrativos glTF autocontidos, gerados localmente, sem arquivos externos ou dependência de internet. Quatro referências externas de cenografia e materiais com licença declarada e links; os binários externos não foram baixados nem validados. O catálogo não fornece dimensões de engenharia, configurações de rigging, equipamentos ou pontos operacionais. Oito testes de estrutura e referências. Inserção usa o fluxo cenográfico existente, na sessão atual; persistência dos blobs e renderização GPU ainda não validadas. CI pendente.

### Scene Assets — revisão de robustez
CI anterior d895e49 aprovado em 47477906020 e 47477902587. Importação local verifica formato, cabeçalho GLB e glTF autocontido antes de criar URL; não substitui validação completa de geometria/material. Mensagens distinguem envio ao carregador de confirmação de render. Resultados obsoletos de pesquisas/escaneamentos são ignorados ao trocar aba. Cada modelo possui Suspense independente e erro de render com aviso; modelos ocultos não são carregados. Quatro testes de admissão de arquivos. Download da biblioteca já possuía tratamento no hook; proteção adicional na interface. CI desta revisão e teste WebGL pendentes. Importação de arquivos de fornecedores, perfis de workspace, persistência cenográfica, redução de marcadores e validação visual de efeitos continuam abertas. Nenhum ajuste operacional ou de segurança.

### Refinamento de importação e pesquisa cenográfica
CI de fd68f07: 2910 testes passaram e dois falharam na leitura Blob em jsdom; build não executado (run 47480257861, job 145549253817). Acrescentado fallback FileReader, preservando a validação e os testes existentes. Incluído teste de fallback e três testes para pesquisa/filtro de modelos originais; a aba Cenografia agora tem busca sem distinção de acentos, filtro por categoria, contagem e recuperação de resultado vazio. Sem mudança de coordenadas ou parâmetros de efeitos, equipamentos e segurança. CI e inspeção visual da revisão pendentes.
