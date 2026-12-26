# Arte e áudio

Tudo é gerado pelo código em `tools/`. Nenhuma imagem ou som veio de fora, e não há material provisório.

## Pixel art

`npm run assets:art` grava em `apps/web/public/assets` e escreve `art-manifest.json`, com as medidas que a cena usa.

Cada forma vira um relevo, recebe luz de uma direção e é reduzida a uma rampa curta de cores com pontilhado ordenado. Todas as figuras passam pelo mesmo processo, e por isso combinam.

| Peça | Tamanho | Observação |
| --- | --- | --- |
| Sprite de mesa | 64×80 | 64 quadros: 32 de frente e 32 de costas |
| Retrato | 128×128 | |
| Carta | 96×144 | Verso próprio para identidades e conspirações |
| Ícone | 32×32 | |
| Câmara | 960×640 | Cobre telas largas e celulares em pé |

Quadros por lado: repouso 6, fala 4, acusação 4, comemoração 4, derrota 4, revelação 4, gesto próprio 6.

**Trocar por arte feita à mão:** substitua o PNG mantendo nome, tamanho e ordem dos quadros. Nenhum código muda. Só não rode `assets:art` depois, porque ele sobrescreve os arquivos.

Regras de estilo: escalas inteiras sempre que couber, sem suavização, luz vinda do alto à esquerda, contorno escuro, dourado reservado a moedas e destaque.

### Fontes

- Jacquard 24: títulos.
- Pixelify Sans: textos.
- Jersey 15: só os algarismos, porque na Pixelify o 2 parece 8 e o 5 parece S. Pelo mesmo motivo, os códigos de sala não usam B, I, O, S, Z, 0, 1, 2 e 5.

## Áudio

`npm run assets:audio` sintetiza tudo e grava em MP3.

- [`synth.ts`](../tools/audio/synth.ts): cordas friccionadas, cordas dedilhadas, coro, tambores, sinos e a reverberação.
- [`music.ts`](../tools/audio/music.ts): as composições.
- [`effects.ts`](../tools/audio/effects.ts): 21 efeitos.

| Trilha | Uso | Caráter |
| --- | --- | --- |
| menu | Tela inicial | Coro, violoncelo, harpa e violino; ré menor, 63 bpm |
| salao | Lobby | Alaúde e harpa em três tempos |
| partida | Turnos | Pizzicato e um pulso distante |
| tensao | Contestação e perda | Ostinato de violoncelos, tremolos e tambores |
| ambiente | Sempre | Chuva, vento e velas |

O gerador interrompe se um arquivo tiver pico estourado, silêncio inesperado ou emenda audível. Para trocar uma trilha por uma gravação, substitua o MP3 e ajuste a duração do laço em `apps/web/src/services/audio-manifest.json`.
