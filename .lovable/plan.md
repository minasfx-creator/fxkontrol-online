# Fase 2 — Laboratório A/B calibrado

## Objetivo
Transformar o Burst Lab em uma comparação reproduzível entre os perfis visuais **Finale Reference** e **Field Realistic**, mantendo o mesmo efeito, calibre e instante nos dois lados.

## Implementação
- Fixar um único calibre compartilhado pelas duas cenas, com seletor explícito e persistência local.
- Substituir o relógio independente por um progresso canônico compartilhado, com posições de captura em **25%, 50%, 75% e 100%**.
- Adicionar controles para reprodução, pausa, redisparo e seleção direta dos quatro marcos.
- Criar os presets **Finale Reference** e **Field Realistic** como dados tipados e persistentes, aplicados localmente ao laboratório sem alterar o render operacional.
- Exibir lado a lado o mesmo padrão e cor, identificando claramente o preset de cada viewport e os parâmetros relevantes da comparação.
- Permitir trocar os lados/presets e manter a comparação determinística ao redisparar.

## Validação
- Testes unitários para presets, calibre persistido, marcos exatos e sincronização A/B.
- Teste da página no desktop e no viewport móvel atual, verificando os quatro marcos e ausência de erros de renderização.
- Build e checagem de tipos sem regressões.

## Detalhes técnicos
Os presets serão uma camada de calibração do laboratório, sem mutar flags globais nem configurações persistentes do editor. O componente de burst receberá ajustes tipados opcionais de fotometria e apresentação, preservando o comportamento atual quando ausentes.
