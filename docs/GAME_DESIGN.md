# Design

O rei Aldric IV morreu, a coroa sumiu e ninguém ao redor da mesa quer eleger um sucessor honesto. Cada partida é uma pequena história de intriga contada pelos próprios jogadores.

A história aparece aos poucos: na abertura, nas frases ditas quando uma carta é revelada, nos eventos do reino e nos documentos da Coleção. Nenhum texto interrompe a partida.

## Decisões onde o documento original deixava em aberto

| Tema | Decisão | Motivo |
| --- | --- | --- |
| Comércio, "2 moedas adicionais" | Renda do turno + 2 = 3 moedas | Fica em par com a Tributação; a negociação é a diferença |
| Diplomata bloqueando Assistência | Só de quem tem mais moedas que ele | A "regra específica" pedida; evita que dois personagens anulem a ação sempre |
| Quem bloqueia o Assassinato | Assassino ou Diplomata | O texto dizia "habilidade apropriada" |
| Interrogatório | A carta é mostrada a todos, mas não é perdida | Perder a carta faria dele um Golpe gratuito |
| Premonição | Uma segunda pergunta na mesma Visão, uma vez por partida | Dá uso claro à "informação adicional" |
| Troca | Ação pública de 1 moeda | A tabela não dá essa ação a nenhuma identidade |
| Investigação, Visão e Interrogatório | Pagam 1 moeda | Ver "Equilíbrio" |
| Reputação e pactos | Só nos modos Conspiração e Caos | O Clássico pede "apenas identidades e habilidades" |

## Equilíbrio

`npm run balance` joga partidas entre jogadores automáticos e mede quanto cada identidade inicial ajuda a vencer (1,00 = média).

- Quem começa não leva vantagem relevante: 35% com 3 pessoas (o justo seria 33%), 22% com 5 (20%) e 14% com 8 (13%).
- As partidas duram de 7 a 8 rodadas.
- Tributação e Comércio ficam perto da média.
- Assassino e Marechal ficam acima (até 1,39 e 1,28).
- Espiã, Inquisidor e Orácula ficam abaixo (de 0,59 a 0,87), mesmo recebendo 1 moeda por descoberta.

**Limite do método:** os jogadores automáticos não usam o que descobrem, então o valor das identidades de informação está subestimado. Os números servem para achar extremos, não para provar equilíbrio. O ajuste fino depende de partidas entre pessoas. Os valores para mexer estão em `RULES`.

## Tempo e fluidez

- As cenas duram de 0,7 a 3 segundos, podem ser puladas com um clique e aceleradas nas configurações.
- O tempo de uma cena é somado ao prazo de resposta. Ninguém perde tempo de decisão assistindo.
- A partida guiada usa o mesmo motor de regras, com um baralho arrumado.

## O que ficou para depois

- Skins, molduras, temas de carta, mesas e títulos.
- Cenários secundários (taberna, biblioteca, cofre, catacumbas).
- Contas. Estatísticas e conquistas ficam só no navegador de cada pessoa.
- Outros idiomas. Os textos da interface estão em `apps/web/src/i18n`; os de regras e personagens, em `packages/shared`.
