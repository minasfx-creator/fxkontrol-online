# Realismo 3D — Fase 1

## Objetivo
Eliminar iluminação antecipada no solo e impedir cometas ascendentes invertidos, aproximando o comportamento visual do Finale 3D.

## Implementação
- Criar um snapshot canônico, reutilizável por quadro, para explosões aéreas com fase, tempo real do break, posição, cor, calibre, energia e intensidade.
- Fazer exposição, dispersão atmosférica, iluminação global, LightProbe, lens flare, reflexo do chão e luz dinâmica consumirem o mesmo snapshot, sem varreduras temporais independentes.
- Considerar prefire, altura de ruptura e orientação real do lançamento; nenhuma luz de explosão será emitida durante a subida.
- Consolidar a conversão de heading/pitch/ângulo de leque para um único vetor ascendente e usar esse vetor na física, visual, rastro e diagnóstico do cometa.
- Reduzir a luz móvel do cometa perto do solo, mantendo apenas o clarão curto de ignição e a emissão moderada na cabeça durante a subida.

## Validação
- Testes unitários para fases lift/break/decay, ausência de evento luminoso antes do break e estabilidade ao voltar a timeline.
- Testes de orientação cobrindo convenções históricas de pitch, offsets extremos e garantia de componente vertical positiva.
- Testes existentes de balística e render; inspeção visual no laboratório 3D em desktop e celular.

## Limites desta fase
Fotometria avançada por composição, calibração individual de todas as famílias e laboratório comparativo Finale ficam para as fases seguintes.

## Detalhes técnicos
O snapshot será mantido em buffers prealocados e atualizado uma vez por quadro. Os consumidores lerão a mesma referência, preservando o padrão Zero-GC e evitando divergências de tempo.
