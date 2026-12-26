# Rede e segurança

O protocolo completo, com tipos e validação, está em [`protocol.ts`](../packages/shared/src/protocol.ts).

## Sessão

1. O cliente conecta. Sem token, o servidor cria um identificador e devolve `id.assinatura` (HMAC com `SESSION_SECRET`).
2. O navegador guarda o token e o reapresenta ao reconectar. Um token alterado vira uma sessão nova.
3. Cada pessoa tem uma conexão ativa. Abrir outra aba assume o lugar da anterior.

## Mensagens

- Todo pedido tem resposta: `{ ok: true, data }` ou `{ ok: false, error }`, com texto pronto para mostrar.
- `game:command` leva `{ seq, command }`.
- `game:update` leva a visão **daquela pessoa**, os eventos que ela pode ver e o tempo restante. O relógio do cliente não é usado para decidir nada.

## Quedas

| Situação | O que acontece |
| --- | --- |
| Queda durante a partida | O lugar, as cartas e as moedas ficam guardados |
| Volta | Recebe a visão atual e o histórico, sem repetir cenas |
| Passa da tolerância (45 s por padrão) | Suas decisões são tomadas por ela até voltar: deixa passar, usa Renda |
| Todos caem | A partida pausa; a sala some depois de 10 minutos vazia |
| Anfitrião sai ou cai | Outra pessoa conectada assume |
| Alguém abandona | Perde as influências e a partida segue |

## O que protege o segredo

- O cliente nunca recebe a carta oculta de outra pessoa, nem em campo escondido. O teste aleatório verifica isso em todas as visões.
- Resultados de Investigação e Visão vão só para quem perguntou. A mesa vê que houve uma investigação, não o que ela mostrou.
- Todo comando passa por validação de formato, de ritmo (rajada de 25, 10 por segundo), de vez, de fase e de regra.
- Mensagens acima de 16 KB derrubam a conexão.
- O banco recebe apenas partidas encerradas e eventos públicos.
- Em produção o servidor não inicia sem um `SESSION_SECRET` próprio. Só o Nginx fica exposto; o Postgres atende apenas em `127.0.0.1`.
