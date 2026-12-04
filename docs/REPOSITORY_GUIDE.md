# FXKONTROL — Guia de organização do repositório

## Fonte oficial

A branch `main` é a base de referência. Alterações devem ser feitas em branches curtas e revisadas por pull request. Preservar o histórico e evitar force-push. Não mover, excluir ou mesclar código somente por semelhança de nomes.

## Mapa da estrutura existente

| Área | Caminho | Responsabilidade |
| --- | --- | --- |
| Aplicação web | src/App.tsx, src/pages, src/layouts | Rotas e composição da interface |
| Componentes | src/components, src/hooks | Interface e comportamento reutilizável |
| Núcleo | src/core | Domínios e contratos centrais |
| Módulos | src/modules | Funcionalidades agrupadas |
| Visualização | src/render, src/render_ultra | Camadas de apresentação 3D |
| Integração | src/integrations, src/services | Adaptadores de serviços |
| Estado | src/store | Estado da aplicação |
| Desktop | electron | Aplicativo desktop |
| Backend | supabase | Configuração e código backend |
| Testes | src/__tests__, src/test | Validação automatizada |
| Documentação | docs | Referências e decisões |
| Automação | .github/workflows, scripts | CI e utilitários |

Esta tabela é um inventário de diretórios observados, não uma certificação de funcionamento.

## Convenções

- `main`: base de referência; exigir revisão e verificações antes da integração.
- `feat/<tema>`: funcionalidade nova.
- `fix/<tema>`: correção localizada.
- `refactor/<tema>`: reorganização interna sem mudança intencional de comportamento.
- `chore/<tema>`: manutenção de infraestrutura ou repositório.
- Versões distribuídas: tags e releases, com changelog e artefatos reproduzíveis.
- Não criar novas cópias integrais da aplicação para cada versão.

## Critérios para consolidação

1. Inventariar dependências, imports, entradas de execução e testes antes de mover módulos.
2. Identificar a implementação canônica por evidência de uso e validação, não apenas por data de modificação.
3. Preservar contratos externos e evitar alterações comportamentais durante a limpeza estrutural.
4. Não alterar interfaces de hardware ou mecanismos de segurança em um PR de organização.
5. Manter a simulação visual isolada de operações reais.
6. Documentar migrações e verificar regressões antes de remover compatibilidade antiga.

## Política de artefatos e configuração

- A instalação reproduzível usa npm e o package-lock.json, conforme o CI atual. Verificar consumidores de Bun antes de remover lockfiles alternativos.
- Saídas de build e instaladores devem ser distribuídos por um canal de releases autorizado, não misturados ao código-fonte.
- Variáveis locais e credenciais não devem entrar no Git. Usar exemplos com placeholders e mecanismos de configuração apropriados. Nunca registrar valores de credenciais na documentação.
- Ignorar um arquivo não remove versões já rastreadas; qualquer limpeza de histórico deve ser tratada separadamente e aprovada.
- Não publicar artefatos ou alterar a visibilidade do projeto como parte de um PR de organização.

## Verificação de alterações

```sh
npm ci
npm test
npm run build
npm run lint
```

O CI existente executa instalação limpa, testes e build. O lint é uma verificação adicional proposta; validar seu estado antes de exigir aprovação obrigatória. Testar empacotamento desktop e fluxos web em ambiente apropriado antes de uma release.

## Próximos passos

- Revisar branches antigas e confirmar ausência de dependências externas antes da remoção.
- Consolidar documentação redundante sem perder decisões anteriores.
- Inventariar caminhos de renderização e testar paridade visual antes de qualquer unificação.
- Separar artefatos gerados de arquivos-fonte após validar o processo de distribuição.
- Estabelecer release, changelog e critérios de aprovação consistentes.

Nenhuma mudança de runtime é necessária para adotar este guia.
