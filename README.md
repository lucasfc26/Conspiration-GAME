# CONSPIRAÇÃO

> No reino dos mentirosos, a verdade é a arma mais perigosa.

Jogo online de blefe e dedução para 3 a 8 pessoas, em salas privadas com código de convite. Roda no navegador, sem cadastro.

## Jogar agora (Docker)

Com o Docker aberto e o Node 22.18 ou mais novo:

```powershell
npm run docker
```

Abra <http://localhost:8080>. O comando cria o `.env` com segredos aleatórios, monta as imagens, prepara o banco e sobe tudo. Para parar: `docker compose down` (os dados ficam no volume).

> Use `npm run docker` em vez de `docker compose up --build`. O BuildKit não aceita acentos no caminho, e esta pasta se chama `CONSPIRAÇÃO`; o comando contorna isso.

**Com amigos na mesma rede:** no `.env`, troque para `WEB_HOST=0.0.0.0`, rode `npm run docker` de novo e passe o endereço com o IP do seu computador, por exemplo `http://192.168.0.10:8080`. Use esse mesmo endereço no seu navegador.

Por padrão o jogo só abre neste computador. Para jogar pela internet, veja [Publicar em uma VPS](#publicar-em-uma-vps).

## Desenvolver

```powershell
npm install
npm run db:generate
npm run dev
```

Cliente em <http://localhost:5173>, servidor na porta 3000. Sem `DATABASE_URL`, o jogo funciona e só não grava o histórico.

| Comando | O que faz |
| --- | --- |
| `npm test` | Testes de regras, partidas aleatórias, rede e reconexão |
| `npm run typecheck` | Verifica os tipos de todos os pacotes |
| `npm run dev:guests -- CÓDIGO 3` | Conecta 3 jogadores automáticos à sala, para testar sozinho. Só existe em desenvolvimento |
| `npm run balance` | Simula milhares de partidas e compara as identidades |
| `npm run assets:art` | Gera de novo toda a pixel art |
| `npm run assets:audio` | Gera de novo a trilha e os efeitos |

Para abrir duas pessoas no mesmo navegador, use `http://localhost:5173/?perfil=2` na segunda aba.

## Publicar em uma VPS

Em um Ubuntu com Docker, Node 22.18+, portas 80 e 443 abertas e um domínio apontando para o servidor:

1. Copie o projeto e rode `npm run setup`.
2. No `.env`, preencha `DOMAIN` com o domínio, sem `https://`.
3. Emita o primeiro certificado:

   ```bash
   docker compose -f docker-compose.yml -f docker-compose.https.yml run --rm -p 80:80 --entrypoint certbot certbot certonly --standalone -d SEU_DOMINIO
   ```

4. Suba o jogo:

   ```bash
   npm run docker -- --https
   ```

A renovação do certificado é automática. Para atualizar, copie a nova versão e repita o passo 4. **Reiniciar o servidor encerra as partidas em andamento**, porque elas vivem só na memória.

Cópia de segurança do histórico: `docker compose exec db pg_dump -U conspiracao conspiracao > historico.sql`

## Documentação

- [Regras](docs/GAME_RULES.md)
- [Design](docs/GAME_DESIGN.md): decisões, equilíbrio e o que ficou para depois
- [Arquitetura](docs/ARCHITECTURE.md)
- [Rede e segurança](docs/NETWORKING.md)
- [Arte e áudio](docs/ART_GUIDE.md)

Fontes: Jacquard 24, Pixelify Sans e Jersey 15 (SIL Open Font License).
