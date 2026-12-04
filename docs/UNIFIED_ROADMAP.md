# FXKONTROL Unified — plano diretor

Fonte de referência: main. Trabalho em revisão: PR #103. Não confundir implementação presente, recuperação histórica e funcionamento validado.

## Estado confirmado
[CI de recuperação VVIZ](https://github.com/minasfx-creator/fxkontrol-online/actions/runs/47448086854): 877 arquivos analisados; 19 referências locais ausentes; 89 arquivos de teste, 1.177 testes aprovados; build em 58,72 s. Os três testes novos de leitura de arquivo passaram. Este resultado não comprova integração com o editor ou validação gráfica. O monitor Datadog continua sem credenciais.

## Fila única de trabalho
| Prioridade | Frente | Critério de conclusão |
| --- | --- | --- |
| P0 | Higiene e credenciais | Revisar configuração privadamente, rotacionar segredos se necessário, CI de novos arquivos verdes |
| P0 | Integridade de imports | Reduzir baseline de 19 a zero, sem ocultar erros ou reintroduzir referências |
| P1 | Infraestrutura visual V2 | Dependências compatíveis, testes de renderização e recuperação de contexto |
| P1 | VVIZ | Comparar leitores em arquivos de teste autorizados, sem alterar dados originais |
| P1 | SwarmGPT | Inventariar módulos e contratos históricos; separar recursos experimentais |
| P2 | Studio e Render Ultra | Definir renderizador principal com evidência de uso, testar paridade |
| P2 | UX do Studio | Validar seleção, câmera, gizmo, arrastar objetos e desfazer |
| P2 | Biblioteca de recursos | Inventariar metadados, dependências e direitos de uso |
| P3 | Distribuição | Validar build Windows e web; substituir artefatos antigos com autorização |
| P3 | Release | Checklist, CI verde, testes de integração, aprovação e rollback |

## Fluxo de manutenção
Uma mudança por objetivo, em branch revisável. Não apagar histórico nem substituir a rota ativa por uma versão experimental. Não mexer em operação física ou mecanismos de segurança neste trabalho de organização. Usar o inventário para definir módulos canônicos antes de mover código.

## Trava de regressão
O baseline em scripts/local-import-baseline.json é extraído das 19 referências do log verificado. O CI deve rejeitar novas referências ausentes, inclusive se o total não aumentar. Após corrigir uma referência, remover a entrada correspondente do baseline no mesmo PR. Não adicionar exceções para ocultar regressões. Quando zerar, adotar modo estrito. A nova trava ainda precisa ser validada em CI.

## Documentação de referência
- [Guia do repositório](REPOSITORY_GUIDE.md)
- [Inventário tecnológico](TECHNOLOGY_INVENTORY.md)
- [Integridade de imports](IMPORT_INTEGRITY.md)
- [Recuperação gráfica](SKYCANVAS_RECOVERY.md)
- [Leitor VVIZ](VVIZ_ARCHIVE_RECOVERY.md)
- [Higiene do repositório](REPOSITORY_HYGIENE.md)
- [Baseline CI](CI_BASELINE.md)
