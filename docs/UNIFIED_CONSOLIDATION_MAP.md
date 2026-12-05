# FXKONTROL Unified — mapa de consolidação

Diagnóstico de 04/12/2026. Base candidata: repositório privado fxkontrol-online-c65f5c4e, branch lovABLE, snapshot 2feeb53ce7c60a7adc18d96b031f7cdca0201e31. Confirmar vínculo no Lovable e aprovação do proprietário antes de escolher a base oficial ou alterar produção.

## Inventário comparativo

Comparação de árvores Git completas, por caminho e SHA de blob, com a base candidata. Arquivos exclusivos são caminhos ausentes na candidata, não necessariamente recursos exclusivos. Contagens incluem arquivos não executáveis.

| Repositório | Arquivos | Caminhos comuns | Blobs iguais no mesmo caminho | Caminhos exclusivos |
| --- | ---: | ---: | ---: | ---: |
| fxkontrol-online-c65f5c4e | 2475 | 2475 | 2475 | 0 |
| fxkontrol-online | 2260 | 2149 | 2032 | 111 |
| fxkontrol-online-f243a765 | 2288 | 2276 | 2176 | 12 |
| fxkontrol-online-2ba439a8 | 2288 | 2276 | 2176 | 12 |
| fxkontrol-online-0cd0b515 | 2288 | 2276 | 2176 | 12 |
| fxkontrol-online-daf82844 | 2288 | 2276 | 2176 | 12 |
| piroexsimulationsoftware | 946 | 900 | 735 | 46 |

As quatro cópias intermediárias apontam para o mesmo snapshot e4ef46eed9de2cf5d41626c6b845240fed2d72cf nas branches padrão. Preservar históricos e verificar branches adicionais, integrações e dependências antes de arquivar.

## Outras bases

- PYROSIM2: 2286 arquivos, estrutura de projeto Unreal; manter separado e avaliar apenas componentes de visualização e infraestrutura compatíveis.
- PyroDroneMS: 70 arquivos, estrutura Unreal e plugin; não integrar automaticamente.
- P-SOURCE: 8 arquivos; classificar origem, licenças e utilidade antes de qualquer importação.
- Hidra: 685 arquivos; arquitetura distinta, manter como produto separado.
- FXKONTROL-, FXKONTROLV2, latest e p: pequenos ou vazios segundo metadados; verificar conteúdo e referências antes de qualquer arquivamento.

## Branches da candidata

Comparadas a lovABLE:
- main: 1 commit à frente, 996 atrás, divergente.
- claude/todo-code-review-fixes-xphcgr: 2 à frente, 0 atrás; 8 arquivos na comparação.
- feat/studio-mode-v3-realism: 17 à frente, 953 atrás; 37 arquivos na comparação.

Não mesclar branches por contagem de commits. Revisar mudanças e dependências por componente.

## Migração

1. Confirmar no Lovable a conexão com este repositório e a branch ativa.
2. Manter produção e históricos intactos; preservar repositórios privados.
3. Comparar as alterações do PR #103 do repositório público com a candidata, portando apenas mudanças compatíveis e revisadas de documentação, testes e infraestrutura.
4. Executar instalação limpa, auditoria de imports e testes na candidata; não extrapolar o CI verde do outro repositório.
5. Definir implementação canônica por componente visual e testar compatibilidade, desempenho e UI antes de ativar.
6. Planejar arquivamento de duplicatas somente após confirmar que não existem branches exclusivas, integrações ou dependências; obter aprovação.
7. Nunca copiar código privado para repositório público sem autorização explícita. Não alterar credenciais, controle físico de equipamentos ou mecanismos de segurança.

Este registro é um inventário estático, não valida o funcionamento ou a atualidade da plataforma. Nenhuma alteração de runtime, publicação, merge ou exclusão efetuada.
