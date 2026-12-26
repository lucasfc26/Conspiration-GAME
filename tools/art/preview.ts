/** Montagem rápida da sala para conferir a arte. Uso: node tools/art/preview.ts <pasta> */
import { seatLayout } from '../../apps/web/src/game/layout.ts';
import * as R from './chamber.ts';
import { CHARS } from './portraits.ts';
import { paintSprite } from './sprites.ts';
const dir = process.argv[2] as string;
const room = R.paintRoom();
const table = R.paintTable();
const seats = seatLayout(Number(process.argv[3] ?? 8), R.TABLE).map((s, i) => ({ ...s, c: CHARS[i] as (typeof CHARS)[number] }));
const chair = R.paintChair();
for (const s of seats.filter((k) => !k.back)) room.paste(paintSprite(s.c, 'idle', 0, false), Math.round(s.x - 32), Math.round(s.y - 80));
room.paste(table, R.TABLE.x - R.TABLE.w / 2, R.TABLE.y - R.TABLE.ry - 10);
for (const s of seats.filter((k) => k.back)) { room.paste(paintSprite(s.c, 'idle', 0, true), Math.round(s.x - 32), Math.round(s.y - 88)); room.paste(chair, Math.round(s.x - 30), Math.round(s.y - 46)); }
room.scaled(2).save(`${dir}/room.png`);
