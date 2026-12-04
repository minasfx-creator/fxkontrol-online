# Plano: 3D de fogos em nível Finale (cometas + bombas + fim da luz no chão)

Objetivo: deixar cometas e bombas parecidos com fogos reais, sem a luz falsa embaixo dos fogos, sem adicionar módulos novos e sem pesar a abertura do app. Tudo é validado primeiro no laboratório A/B (/dev/burst-lab) e só depois entra no editor.

## Etapa 1 — Acabar com a luz no chão (rápido, primeiro)
- Retirar o clarão esférico de boca do morteiro durante a subida (fica só uma faísca pequena e curta na boca do tubo, sem luz projetada).
- A luz de cena só acende no momento da abertura da bomba, na altura da abertura, e se apaga junto com as estrelas.
- O reflexo no chão fica fraco e só aparece depois da abertura, proporcional à altura (bomba alta = chão quase não ilumina).
- Conferir: nenhum clarão no chão nos marcos 0–25% da subida.

## Etapa 2 — Cometas reais
- Cabeça pequena e muito brilhante (núcleo branco-quente com borda colorida), alinhada à direção do voo.
- Cauda feita de muitas faíscas que ficam para trás, perdem velocidade, esfriam de cor e caem — no lugar da fita lisa atual.
- Variações: compacto, glitter (pisca), crackling (estala no fim), troca de cor.
- Cometa apaga antes do topo da trajetória, como no real.

## Etapa 3 — Bombas aéreas realistas
- Estrelas esticadas na direção do movimento (rastro curto), não pontos redondos.
- Flash de abertura rápido e separado das estrelas.
- Arrasto do ar: estrelas abrem rápido, freiam e caem; willow cai longo e dourado; palm com braços grossos; ring plano.
- Leve irregularidade na esfera (não perfeita).
- Fumaça iluminada por trás pela própria bomba, sumindo devagar.

## Etapa 4 — Brilho e acabamento de cena
- Ajuste de brilho/contraste para o núcleo não "estourar" em branco e as cores ficarem saturadas.
- Brilho em volta das estrelas (bloom) calibrado para não lavar a tela.
- Céu noturno mais escuro e limpo para dar contraste.

## Etapa 5 — Celular e desempenho
- Qualidade automática: menos faíscas e bloom mais leve em celular.
- Meta: manter fluidez em tela pequena e não aumentar o tempo de abertura.

## Validação em cada etapa
- Laboratório A/B: mesmo calibre, cor e semente; capturas 25/50/75/100%.
- Antes/depois lado a lado para você aprovar.
- Para comparar com o Finale de verdade: preciso de vídeos/capturas do Finale com calibre e duração conhecidos (ex.: peony 6", cometa vermelho).

## O que não muda
- Disparo físico, segurança, timeline, biblioteca, exportação.
- Nenhum módulo ou página nova para clientes.

## Detalhes técnicos
- Etapa 1: PrefireShell (remover muzzle sphere aditiva no lift), LightingSystem/GroundReflections lendo só o burst snapshot com intensidade 0 em phase=lift e atenuação por altura de break.
- Etapa 2: CometEffect troca ribbonTrailRenderer por pool de pontos (InstancedBufferGeometry) com idade/velocidade, cor via cometVisualState LUT, tudo em simTime.
- Etapa 3: ShellBurstRenderer com fxkMotionStretch nas estrelas, flash de abertura como sprite curto, arrasto por perfil já existente (star ballistics), fumaça com uBurstLight.
- Etapa 4: calibrar tonemapping/bloom existentes (sem pass novo).
- Etapa 5: fator de qualidade por dispositivo reduzindo contagem de partículas e níveis de bloom.
- Testes: atualizar unifiedBurstLighting.spec (luz zero no lift) e testes de cometa existentes.
