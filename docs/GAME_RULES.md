# Regras

Os números ficam em [`rules.ts`](../packages/shared/src/rules.ts). O motor em [`engine.ts`](../packages/game-engine/src/engine.ts) é a referência final.

## Preparação

- 24 cartas: 8 identidades, 3 cópias de cada.
- Cada pessoa recebe 2 cartas secretas (suas influências) e 2 moedas.
- Quem perde as duas influências sai e pode assistir. Vence quem sobrar.

## Turno

Uma ação por turno. Com 10 moedas ou mais, o Golpe de Estado é obrigatório.

### Ações públicas (ninguém contesta)

| Ação | Custo | Efeito | Bloqueio |
| --- | --- | --- | --- |
| Renda | 0 | +1 moeda | Não tem |
| Assistência | 0 | +2 moedas | Regente (qualquer pessoa); Diplomata (só quem tem menos moedas que o beneficiado) |
| Golpe de Estado | 7 | O alvo perde uma influência | Não tem |
| Troca | 1 | Compra 2 cartas, escolhe com quais fica e devolve 2 | Não tem |

### Ações de identidade (qualquer um pode contestar)

| Identidade | Ação | Efeito | Quem bloqueia |
| --- | --- | --- | --- |
| Regente | Tributação | +3 moedas | Ninguém |
| Espiã | Investigação | Vê em segredo uma carta do alvo; +1 moeda | Alvo como Espiã ou Inquisidor |
| Marechal | Confisco | Toma até 2 moedas do alvo | Alvo como Marechal |
| Mercador | Comércio | +3 moedas (renda + 2) e pode propor uma troca de moedas | Ninguém |
| Inquisidor | Interrogatório | O alvo escolhe uma carta e a mostra a todos; +1 moeda | Ninguém |
| Assassino | Assassinato | Paga 3; o alvo perde uma influência | Alvo como Assassino ou Diplomata |
| Orácula | Visão | Pergunta se o alvo tem certa identidade; +1 moeda | Ninguém |
| Diplomata | Aliança | Propõe proteção mútua | O alvo pode recusar |

- **Interrogatório:** a carta mostrada volta para a mão. A mesa a vê marcada até ela mudar.
- **Premonição:** uma vez por partida, a Visão pergunta por duas identidades.
- **Aliança:** até o próximo turno de quem propôs, ninguém de fora usa Confisco ou Assassinato contra os dois. Não protege do Golpe, e um aliado pode trair o outro. Com 2 pessoas na mesa, não há aliança.

## Contestação

1. Alguém anuncia uma identidade, para agir ou para bloquear.
2. Os outros têm um tempo para contestar. Vale a primeira contestação que chegar ao servidor.
3. **Era mentira:** quem mentiu perde uma influência, a ação é cancelada e o custo volta.
4. **Era verdade:** quem contestou perde uma influência e a ação continua. A carta provada volta ao baralho e é trocada por outra.

Bloqueios também podem ser contestados. Um Assassinato bloqueado não devolve as 3 moedas.

Quem não responde a tempo deixa passar. No turno, quem não age recebe Renda (ou dá o Golpe, se for obrigatório).

## Modo Conspiração

Tudo do Clássico, mais:

- **Pactos:** antes da ação, uma vez por turno, proponha um pacto com moedas ou com uma carta mostrada só ao parceiro. É uma promessa de não atacar por uma rodada.
- **Reputação:** Honrado, Suspeito ou Traidor. Blefe descoberto e pacto quebrado pioram; provar a verdade melhora.
- **Tramar:** pague 1 moeda e compre uma carta de conspiração (até 3 na mão).
- **Eventos do reino:** o primeiro na rodada 2, depois um a cada 3 rodadas.

| Carta | Efeito |
| --- | --- |
| Traição | Rouba 1 moeda de quem tem acordo com você, sem romper o acordo |
| Suborno | Em resposta, paga 2 moedas e cancela a ação anunciada |
| Documento Falsificado | Esconde suas moedas e reputação até seu próximo turno |
| Informante | Vê uma carta ao acaso de outra pessoa |
| Golpe Interno | Inverte a ordem dos turnos |
| Roubo ao Tesouro | +3 moedas |

| Evento | Efeito |
| --- | --- |
| Guerra Civil | Assassinato custa 2 |
| Crise Econômica | Assistência rende 1 |
| Caçada às Bruxas | Investigação mostra todas as cartas ocultas do alvo |
| Revolta Popular | Golpe contra quem tem mais moedas custa 5 |
| Inverno Rigoroso | Todos pagam 1 moeda |
| Conselho Dividido | Acordos duram uma rodada a mais |

## Modo Caos

Conspiração com 4 moedas iniciais, renda +1, evento em toda rodada e limite de 12 rodadas. No limite, vence quem tiver mais influências e, no empate, mais moedas. O anfitrião pode mudar esses valores.
