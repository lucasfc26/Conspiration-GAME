/** Gera todas as imagens do jogo em apps/web/public/assets. Uso: npm run assets:art */
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Bitmap } from './lib/bitmap.ts';
import { hex } from './lib/color.ts';
import { CHARS, paintBust } from './portraits.ts';
import { ANIMS, FRAMES, SPRITE_H, SPRITE_W, paintSheet } from './sprites.ts';
import * as E from './emblems.ts';
import * as R from './chamber.ts';

const out = (p: string) => fileURLToPath(new URL(`../../apps/web/public/assets/${p}`, import.meta.url));

// As folhas de personagem dominam o tempo: cada parte roda em seu próprio processo.
const part = process.argv[2];
if (!part) {
  const parts = ['0', '1', '2', 'resto'];
  const codes = await Promise.all(parts.map((p) => new Promise<number>((done) => spawn(process.execPath, [fileURLToPath(import.meta.url), p], { stdio: 'inherit' }).on('exit', (c) => done(c ?? 1)))));
  process.exit(Math.max(...codes));
}
if (part !== 'resto') {
  CHARS.filter((_, i) => i % 3 === Number(part)).forEach((id) => paintSheet(id).save(out(`characters/${id}-sprite.png`)));
  process.exit(0);
}

for (const id of CHARS) {
  paintBust(id).save(out(`characters/${id}-portrait.png`));
  E.paintSigil(id).save(out(`icons/${id}.png`));
  E.paintCard(id).save(out(`cards/${id}.png`));
}
for (const id of E.SCENE_IDS) E.paintScene(id).save(out(`icons/${id}.png`));
E.paintCardBack().save(out('cards/verso.png'));
E.paintCardBack('conspiracao').save(out('cards/verso-conspiracao.png'));
E.paintMiniCards().save(out('cards/mini.png'));
E.paintCoinSpin().save(out('effects/moeda.png'));
E.paintCoinFlat().save(out('effects/moeda-mesa.png'));
E.paintLogo().save(out('icons/logo.png'));
E.paintPanel('madeira').save(out('ui/painel.png'));
E.paintPanel('pergaminho').save(out('ui/pergaminho.png'));
for (const tone of ['ouro', 'vinho', 'pedra', 'pressionado'] as const) E.paintButton(tone).save(out(`ui/botao-${tone}.png`));
R.paintRoom().save(out('environments/camara.png'));
R.paintTable().save(out('environments/mesa.png'));
R.paintChair().save(out('environments/cadeira.png'));
R.paintLightning().save(out('environments/relampago.png'));
R.paintFlames().save(out('effects/tocha.png'));
R.paintCandleFlames().save(out('effects/vela.png'));
R.paintGlow().save(out('effects/halo.png'));

const favicon = new Bitmap(32, 32);
favicon.rect(0, 0, 32, 32, hex('#171e35'));
favicon.paste(E.paintSigil('regente'), 0, 0);
favicon.save(fileURLToPath(new URL('../../apps/web/public/favicon.png', import.meta.url)));

// Coordenadas usadas pela cena: uma única fonte para o desenho e para o jogo.
const animations: Record<string, [number, number]> = {};
let first = 0;
for (const [name, count] of Object.entries(ANIMS)) { animations[name] = [first, count]; first += count; }
writeFileSync(fileURLToPath(new URL('../../apps/web/src/game/art-manifest.json', import.meta.url)), `${JSON.stringify({
  sprite: { w: SPRITE_W, h: SPRITE_H, framesPerSide: FRAMES, animations },
  room: { w: R.ROOM_W, h: R.ROOM_H, torches: R.TORCHES, floorCandles: R.FLOOR_CANDLES, tableCandles: R.TABLE_CANDLES, windows: R.WINDOWS },
  table: R.TABLE,
  chair: R.CHAIR,
}, null, 2)}\n`);
