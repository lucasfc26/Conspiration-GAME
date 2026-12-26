# Arquitetura

```text
apps/web          React (interface) + Phaser (cena)
apps/server       NestJS + Socket.IO: salas, tempo, sessões, histórico
packages/game-engine   Regras puras, sem rede nem tela
packages/shared   Tipos, protocolo, constantes e textos das regras
prisma            Esquema e migrações
tools             Geradores de arte e áudio, simulação e testes manuais
deploy            Nginx
```

`shared` reúne o que o documento original separava em `shared`, `types` e `constants`: são poucos arquivos e sempre mudam juntos. Os módulos de cartas, ações, contestações, alianças e eventos vivem no motor, e não no servidor, para que as regras tenham um só lugar.

## Motor

```ts
applyCommand(state, playerId, seq, command) → { state, events }
```

- **Puro e determinístico.** O gerador aleatório faz parte do estado: a mesma semente e os mesmos comandos dão a mesma partida.
- **`seq` identifica a fase.** Um comando atrasado ou repetido traz um `seq` velho e é recusado. É isso que resolve cliques duplos e duas pessoas agindo ao mesmo tempo.
- **Só há duas saídas.** `viewFor` e `eventsFor` filtram o que cada pessoa pode saber. O servidor nunca envia o estado bruto.

Fases: `turn → challenge → block → challenge (do bloqueio) → lose / interrogate / exchange / consent → turn … → over`.

## Servidor

- `RoomsService`: salas em memória, anfitrião, expulsão, entrada e saída.
- `GameRunner`: prazos, jogadores ausentes e pausa quando ninguém está conectado.
- `GameGateway`: valida cada mensagem com zod e limita o ritmo.
- `HistoryService`: grava partidas **encerradas**, só com eventos públicos.

As partidas em andamento ficam na memória de um processo. Isso mantém as cartas secretas fora do banco e simplifica tudo, com dois custos: reiniciar o servidor encerra as partidas, e o jogo roda em uma única instância. Para várias instâncias, o caminho é o adaptador Redis do Socket.IO e salas fixas por instância. O Redis era opcional e não foi incluído.

## Cliente

React cuida de menus, mão, decisões e histórico. Phaser cuida da câmara, personagens, luz e partículas. Os dois conversam por [`bridge.ts`](../apps/web/src/game/bridge.ts):

- React → Phaser: quem está à mesa e as ordens de direção (animar, focar, tremer).
- Phaser → React: a posição de cada pessoa na tela, para as placas acompanharem a câmera.

O [`presenter.ts`](../apps/web/src/services/presenter.ts) recebe as atualizações, encena os eventos em ordem e só então mostra o novo estado. Assim a interface não entrega o resultado antes da cena.

## Testes

- `rules.test.ts`: cada regra e os cenários obrigatórios do documento.
- `fuzz.test.ts`: partidas aleatórias de 3 a 8 pessoas nos três modos, conferindo conservação das cartas, ausência de vazamento e determinismo.
- `multiplayer.test.ts`: partidas inteiras por WebSocket real, com quedas, abas duplicadas e mensagens malformadas.
- `game-runner.test.ts`: prazos e ausências.
