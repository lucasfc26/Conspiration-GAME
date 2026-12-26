import { hex, mix, type RGB } from './lib/color.ts';
import { Bitmap } from './lib/bitmap.ts';
import { GBuffer, smooth, symmetric, type Material, type Pt } from './lib/gbuffer.ts';
import { C, INK, MAT } from './palette.ts';
import { CHARS, RIM, gem, paintBust, type CharId } from './portraits.ts';

const LIT = { ambient: 0.28, lights: [{ dir: [-0.6, -0.65, 0.55] as [number, number, number], power: 0.8 }] };
const draw = (w: number, h: number, paint: (g: GBuffer) => void, outline: RGB | null = INK) => {
  const g = new GBuffer(w, h);
  paint(g);
  return g.render({ ...LIT, outline, inner: 0.9 });
};
const ring = (g: GBuffer, m: Material, cx: number, cy: number, r: number, w: number, from = 0, to = Math.PI * 2) => {
  const pts: Pt[] = [];
  for (let i = 0; i <= 24; i++) { const a = from + ((to - from) * i) / 24; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  g.stroke(m, pts, w);
};

/** Símbolos das facções em 32x32. */
const SIGILS: Record<CharId, (g: GBuffer) => void> = {
  regente: (g) => {
    g.poly(MAT.gold, [[5, 25], [3, 9], [10, 15], [16, 4], [22, 15], [29, 9], [27, 25]], { bevel: 3 });
    g.stroke(MAT.gold, [[5, 26], [27, 26]], 4);
    gem(g, 16, 19, C.red, 2); gem(g, 9, 21, C.blue, 1); gem(g, 23, 21, C.blue, 1);
  },
  espia: (g) => {
    g.poly(MAT.violet, smooth([[2, 16], [9, 8], [16, 6], [23, 8], [30, 16], [23, 24], [16, 26], [9, 24]]), { bevel: 5 });
    g.ellipse(MAT.ivory, 16, 16, 10, 6.5); g.ellipse(MAT.mystic, 16, 16, 5.5, 5.5); g.ellipse(MAT.coal, 16, 16, 1.8, 4.6);
    g.dot(14, 13, C.white); g.dot(13, 14, C.white);
  },
  marechal: (g) => {
    g.poly(MAT.crimson, smooth(symmetric([[16, 5], [6, 6], [5, 15], [8, 23], [15, 29]], 16), 5), { bevel: 4 });
    g.stroke(MAT.silver, [[16, 2], [16, 21]], 4.5, 4); g.stroke(MAT.gold, [[9, 21], [23, 21]], 3); g.stroke(MAT.leather, [[16, 22], [16, 28]], 3); g.ellipse(MAT.gold, 16, 29, 2.4, 2.2);
  },
  mercador: (g) => {
    for (let i = 0; i < 4; i++) g.ellipse(MAT.gold, 10, 27 - i * 4, 7, 3.4);
    for (let i = 0; i < 2; i++) g.ellipse(MAT.gold, 23, 27 - i * 4, 7, 3.4);
    g.ellipse(MAT.gold, 21, 11, 7, 7); g.ellipse(MAT.gold, 21, 11, 4.6, 4.6, { round: 0.3 }); gem(g, 21, 11, C.green, 2);
  },
  inquisidor: (g) => {
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; g.stroke(MAT.gold, [[16 + Math.cos(a) * 8, 16 + Math.sin(a) * 8], [16 + Math.cos(a) * 14, 16 + Math.sin(a) * 14]], 4, 1); }
    g.ellipse(MAT.gold, 16, 16, 9, 9); g.ellipse(MAT.ivory, 16, 16, 7, 4.2); g.ellipse(MAT.crimson, 16, 16, 3, 3.4); g.dot(15, 14, C.white);
  },
  assassino: (g) => {
    for (const s of [-1, 1]) {
      g.stroke(MAT.silver, [[16 + s * 12, 3], [16 - s * 5, 20]], 2, 5); g.stroke(MAT.steel, [[16 - s * 10, 17], [16 - s * 2, 25]], 2.8); g.stroke(MAT.crimson, [[16 - s * 7, 22], [16 - s * 11, 27]], 3.4);
    }
  },
  oracula: (g) => {
    ring(g, MAT.silver, 14, 16, 9, 5.5, 0.75, Math.PI * 2 - 0.75);
    for (const [x, y, r] of [[22, 16, 3], [27, 7, 1], [28, 25, 1]] as const) gem(g, x, y, C.cyan, r);
  },
  diplomata: (g) => {
    g.poly(MAT.parchment, [[5, 6], [24, 4], [27, 26], [8, 28]], { bevel: 2 });
    for (let i = 0; i < 4; i++) for (let x = 9; x < 21 - (i % 2) * 3; x++) g.dot(x + i * 0.4, 10 + i * 3, C.brown);
    g.stroke(MAT.royal, [[29, 3], [21, 14], [15, 24]], 6, 1.2, { bump: (x, y) => [Math.sin((x + y) * 1.6) * 0.4, 0] });
    g.ellipse(MAT.crimson, 21, 24, 3.6, 3.6);
  },
};
export const paintSigil = (id: CharId) => draw(32, 32, SIGILS[id]);

/** Ilustrações 48x48 dos eventos e das cartas de conspiração. */
const SCENES: Record<string, (g: GBuffer) => void> = {
  guerra_civil: (g) => { for (const s of [-1, 1]) { g.stroke(MAT.leather, [[24 - s * 16, 44], [24 + s * 10, 8]], 3); g.poly(s < 0 ? MAT.crimson : MAT.royal, smooth([[24 + s * 10, 6], [24 + s * 22, 9], [24 + s * 20, 18], [24 + s * 23, 25], [24 + s * 4, 21]]), { bevel: 4, bump: (x) => [Math.sin(x * 0.8) * 0.4, 0] }); } g.stroke(MAT.silver, [[24, 12], [24, 34]], 5, 4); g.stroke(MAT.gold, [[17, 34], [31, 34]], 3.4); g.stroke(MAT.leather, [[24, 35], [24, 43]], 3.5); },
  crise: (g) => { g.poly(MAT.wood, [[5, 24], [43, 24], [41, 43], [7, 43]], { bevel: 3 }); g.poly(MAT.wood, smooth([[4, 22], [8, 8], [24, 4], [40, 8], [44, 22]]), { bevel: 4 }); g.poly(MAT.coal, [[7, 21], [41, 21], [40, 27], [8, 27]], { bevel: 1 }); for (const x of [12, 36]) g.stroke(MAT.steel, [[x, 6], [x, 43]], 3); g.ellipse(MAT.steel, 24, 30, 4.5, 5); g.ellipse(MAT.gold, 33, 44, 4, 2.2); },
  cacada: (g) => { for (const [x0, x1] of [[8, 38], [40, 10], [16, 32]] as const) g.stroke(MAT.wood, [[x0, 44], [x1, 36]], 5); const f = (m: Material, k: number) => g.poly(m, smooth(symmetric([[24, 38 - 34 * k], [24 - 7 * k, 38 - 20 * k], [24 - 15 * k, 38 - 8 * k], [24 - 9 * k, 39]], 24)), { bevel: 5, shade: () => 1.4 }); f(MAT.crimson, 1); f(MAT.gold, 0.7); f(MAT.ivory, 0.36); },
  revolta: (g) => { for (const [x, h] of [[9, 12], [24, 5], [39, 12]] as const) { g.stroke(MAT.leather, [[x, 46], [x, h + 8]], 3); for (const d of [-4, 0, 4]) g.stroke(MAT.steel, [[x + d, h + 9], [x + d, h]], 2, 1); g.stroke(MAT.steel, [[x - 4, h + 9], [x + 4, h + 9]], 2.2); } for (const x of [16, 32]) { g.ellipse(MAT.skinTan, x, 32, 5, 5.5); g.stroke(MAT.leather, [[x, 48], [x, 38]], 9); } },
  inverno: (g) => { for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3 - Math.PI / 2; const at = (r: number, o = 0): Pt => [24 + Math.cos(a + o) * r, 24 + Math.sin(a + o) * r]; g.stroke(MAT.silver, [[24, 24], at(20)], 3, 2); g.stroke(MAT.silver, [at(11), at(17, 0.35)], 2); g.stroke(MAT.silver, [at(11), at(17, -0.35)], 2); } gem(g, 24, 24, C.cyan, 4); },
  conselho: (g) => { g.ellipse(MAT.wood, 24, 26, 19, 13); g.ellipse(MAT.wood, 24, 24, 19, 12, { bump: (x) => [Math.sin(x * 1.2) * 0.2, 0] }); g.stroke(MAT.coal, [[27, 10], [21, 19], [27, 26], [22, 38]], 3); for (const [x, y] of [[8, 12], [40, 12], [6, 34], [42, 34]] as const) g.ellipse(MAT.crimson, x, y, 4, 4.5); },
  traicao: (g) => { g.ellipse(MAT.emerald, 24, 30, 15, 14); g.stroke(MAT.gold, [[15, 18], [33, 18]], 4); g.stroke(MAT.silver, [[40, 4], [24, 27]], 3, 6); g.stroke(MAT.steel, [[33, 6], [43, 13]], 3); g.stroke(MAT.crimson, [[40, 7], [45, 0]], 3.5); g.dot(24, 30, C.red); g.dot(23, 32, C.red); g.dot(24, 34, C.red); },
  suborno: (g) => { g.poly(MAT.leather, smooth([[14, 18], [34, 18], [42, 34], [36, 44], [12, 44], [6, 34]]), { bevel: 8, bump: (x) => [Math.sin(x * 0.7) * 0.3, 0] }); g.stroke(MAT.gold, [[13, 18], [35, 18]], 4); g.poly(MAT.leather, smooth([[15, 15], [12, 6], [20, 9], [24, 5], [28, 9], [36, 6], [33, 15]]), { bevel: 4 }); for (const [x, y] of [[8, 43], [40, 42], [33, 45]] as const) g.ellipse(MAT.gold, x, y, 4.5, 2.6); g.ellipse(MAT.gold, 24, 32, 5.5, 5.5); },
  falsificado: (g) => { g.poly(MAT.parchment, [[7, 6], [37, 3], [41, 42], [11, 45]], { bevel: 2 }); for (let i = 0; i < 5; i++) for (let x = 13; x < 33 - (i % 3) * 4; x++) g.dot(x + i * 0.5, 13 + i * 5, C.brown); g.stroke(MAT.crimson, [[12, 14], [37, 36]], 3); g.stroke(MAT.crimson, [[35, 12], [14, 38]], 3); g.ellipse(MAT.crimson, 33, 38, 5.5, 5.5); },
  informante: (g) => { g.poly(MAT.coal, smooth(symmetric([[24, 3], [13, 9], [10, 24], [4, 46]], 24)), { bevel: 9, bump: (x) => [Math.sin(x * 0.5) * 0.3, 0] }); g.poly(MAT.coal, smooth(symmetric([[24, 11], [17, 16], [16, 26], [21, 32]], 24)), { bevel: 2, shade: () => 0.2 }); for (const x of [20, 21, 27, 28]) g.dot(x, 21, C.amber); g.stroke(MAT.parchment, [[17, 39], [33, 36]], 7); g.ellipse(MAT.crimson, 27, 37, 2.6, 2.6); },
  golpe_interno: (g) => { ring(g, MAT.gold, 24, 24, 15, 4.5, -2.6, 0.2); ring(g, MAT.crimson, 24, 24, 15, 4.5, 0.55, 3.3); g.poly(MAT.gold, [[45, 18], [32, 21], [40, 32]], { bevel: 2 }); g.poly(MAT.crimson, [[3, 30], [16, 27], [8, 16]], { bevel: 2 }); g.poly(MAT.gold, [[17, 30], [16, 19], [20, 23], [24, 17], [28, 23], [32, 19], [31, 30]], { bevel: 2 }); },
  roubo: (g) => { g.poly(MAT.steel, [[4, 6], [44, 6], [44, 44], [4, 44]], { bevel: 4 }); g.ellipse(MAT.darkSteel, 24, 25, 15, 15); g.ellipse(MAT.coal, 26, 26, 12, 12, { shade: () => 0.3 }); for (let i = 0; i < 9; i++) g.ellipse(MAT.gold, 18 + (i % 4) * 4.5, 35 - Math.floor(i / 4) * 4, 3.4, 2.4); for (const [x, y] of [[8, 10], [40, 10], [8, 40], [40, 40]] as const) g.ellipse(MAT.gold, x, y, 2, 2); },
};
export const SCENE_IDS = Object.keys(SCENES);
export const paintScene = (id: string) => draw(48, 48, SCENES[id] as (g: GBuffer) => void);

/** Coroa rachada atravessada por uma adaga. */
export const paintLogo = () => draw(112, 80, (g) => {
  const crown: Pt[] = [[20, 60], [13, 24], [30, 38], [38, 14], [48, 34], [56, 6], [64, 34], [74, 14], [82, 38], [99, 24], [92, 60]];
  const crack = (x: number, y: number) => { const c = 60 + Math.sin(y * 0.9) * 2.4 + ((y * 7) % 5) * 0.5 - (y - 30) * 0.12; return Math.abs(x - c) < 1.4 + (60 - y) * 0.03; };
  const o = g.newGroup();
  g.poly(MAT.gold, crown, { bevel: 7, group: o, clip: (x, y) => !crack(x, y) });
  g.stroke(MAT.gold, [[20, 59], [38, 63], [56, 64], [74, 63], [92, 59]], 8, 8, { group: o, clip: (x, y) => !crack(x, y) });
  g.stroke(MAT.gold, [[21, 50], [38, 54], [56, 55], [74, 54], [91, 50]], 2.4);
  for (const [x, y] of [[13, 23], [38, 12], [56, 5], [74, 12], [99, 23]] as const) g.ellipse(MAT.gold, x, y, 4.2, 4.2);
  gem(g, 42, 45, C.blue, 4); gem(g, 76, 45, C.blue, 4); gem(g, 28, 48, C.red, 2); gem(g, 88, 47, C.red, 2);
  // Adaga em diagonal: a ponta sai por baixo
  g.stroke(MAT.silver, [[80, 22], [30, 74]], 9, 2);
  g.stroke(MAT.steel, [[78, 25], [36, 68]], 2, 1);
  g.stroke(MAT.crimson, [[36, 68], [29, 75]], 3, 1);
  g.stroke(MAT.gold, [[70, 14], [90, 32]], 5);
  g.stroke(MAT.darkLeather, [[83, 19], [96, 6]], 6, 5, { bump: (x, y) => [Math.sin((x - y) * 1.1) * 0.5, 0] });
  g.ellipse(MAT.gold, 98, 5, 5, 4.6);
  gem(g, 98, 5, C.red, 2);
});

export const CARD_W = 96;
export const CARD_H = 144;
const FIELD: Record<CharId, string> = { regente: '#5e1f2b', espia: '#33245c', marechal: '#3a4350', mercador: '#234a37', inquisidor: '#5b4326', assassino: '#2b1a24', oracula: '#1f2c5e', diplomata: '#1f3d70' };

const frame = (g: GBuffer) => {
  g.poly(MAT.coal, [[0, 0], [CARD_W, 0], [CARD_W, CARD_H], [0, CARD_H]], { bevel: 1 });
  g.poly(MAT.gold, [[2, 2], [CARD_W - 2, 2], [CARD_W - 2, CARD_H - 2], [2, CARD_H - 2]], { bevel: 3 });
};
const corners = (g: GBuffer) => {
  for (const [x, y] of [[6, 6], [CARD_W - 6, 6], [6, CARD_H - 6], [CARD_W - 6, CARD_H - 6]] as const) { g.ellipse(MAT.gold, x, y, 5, 5); gem(g, Math.floor(x), Math.floor(y), C.red, 1); }
};

export const paintCard = (id: CharId): Bitmap => {
  const base = draw(CARD_W, CARD_H, (g) => {
    frame(g);
    g.poly(MAT.coal, [[7, 7], [89, 7], [89, 137], [7, 137]], { bevel: 1 });
  }, null);
  const field = hex(FIELD[id]);
  const sigil = paintSigil(id);
  // Fundo do retrato: halo atrás da cabeça, em faixas pontilhadas.
  for (let y = 8; y < 108; y++) for (let x = 8; x < 88; x++) {
    const d = Math.hypot((x - 48) / 44, (y - 46) / 56);
    const v = Math.max(0, 1 - d) + (((x + y) & 1) ? 0.035 : -0.035) + ((x * 3 + y * 5) % 7 === 0 ? 0.02 : 0);
    const level = Math.floor(v * 6) / 6;
    base.set(x, y, mix(mix(field, C.dark, 0.62), mix(field, RIM[id], 0.5), level));
  }
  for (const [dx, dy] of [[10, 10], [54, 10]] as const) for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) if (sigil.alpha(x, y)) base.blend(dx + x, dy + y, mix(field, C.dark, 0.35), 0.55);
  base.paste(paintBust(id), 8, 9, { x: 24, y: 0, w: 80, h: 99 });
  const plate = draw(CARD_W, 40, (g) => {
    g.poly(MAT.gold, [[5, 6], [91, 6], [91, 36], [5, 36]], { bevel: 2 });
    g.poly(MAT.parchment, [[8, 9], [88, 9], [88, 33], [8, 33]], { bevel: 2, shade: () => 0.92 });
    g.ellipse(MAT.gold, 48, 7, 9, 6.6);
  }, null);
  base.paste(plate, 0, 102);
  // Símbolo reduzido no medalhão
  for (let y = 0; y < 12; y++) for (let x = 0; x < 14; x++) {
    const sx = Math.floor((x + 0.5) * (32 / 14));
    const sy = Math.floor((y + 0.5) * (32 / 12));
    if (sigil.alpha(sx, sy)) base.set(41 + x, 103 + y, sigil.get(sx, sy));
  }
  const trimmed = draw(CARD_W, CARD_H, corners, null);
  base.paste(trimmed, 0, 0);
  return round(base);
};

const round = (b: Bitmap) => {
  for (const [x, y] of [[0, 0], [1, 0], [0, 1]] as const) for (const [ax, ay] of [[x, y], [b.w - 1 - x, y], [x, b.h - 1 - y], [b.w - 1 - x, b.h - 1 - y]] as const) b.set(ax, ay, [0, 0, 0], 0);
  return b;
};

export const paintCardBack = (accent: 'identidade' | 'conspiracao' = 'identidade'): Bitmap => {
  const m = accent === 'identidade' ? MAT.wine : MAT.violet;
  const b = draw(CARD_W, CARD_H, (g) => {
    frame(g);
    g.poly(m, [[7, 7], [89, 7], [89, 137], [7, 137]], { bevel: 5, bump: (x, y) => { const a = (x + y) % 12; const c = (x - y + 240) % 12; return [a < 2 ? 0.45 : c < 2 ? -0.45 : 0, a < 2 || c < 2 ? 0.35 : 0]; }, shade: () => 0.72 });
    ring(g, MAT.gold, 48, 72, 28, 3);
    ring(g, MAT.gold, 48, 72, 22, 1.4);
    g.ellipse(m, 48, 72, 21, 21, { shade: () => 0.6 });
    if (accent === 'identidade') {
      g.poly(MAT.gold, [[34, 82], [31, 62], [40, 69], [48, 56], [56, 69], [65, 62], [62, 82]], { bevel: 4, clip: (x, y) => Math.abs(x - (48 + Math.sin(y * 1.2) * 1.6)) > 1 });
      g.stroke(MAT.gold, [[34, 84], [62, 84]], 4);
    } else {
      g.poly(MAT.ivory, smooth([[30, 72], [39, 64], [48, 61], [57, 64], [66, 72], [57, 80], [48, 83], [39, 80]]), { bevel: 4 });
      g.ellipse(MAT.crimson, 48, 72, 8, 8); g.ellipse(MAT.coal, 48, 72, 3, 7);
    }
    for (const y of [28, 116]) { g.stroke(MAT.gold, [[30, y], [66, y]], 2); gem(g, 48, y, C.red, 3); }
    corners(g);
  }, null);
  return round(b);
};

/** Cartas em miniatura sobre a mesa: verso, conspiração e uma por identidade. */
export const paintMiniCards = (): Bitmap => {
  const sheet = new Bitmap(22 * 10, 30);
  const small = (m: Material) => draw(22, 30, (g) => { g.poly(MAT.gold, [[1, 1], [21, 1], [21, 29], [1, 29]], { bevel: 1.5 }); g.poly(m, [[3, 3], [19, 3], [19, 27], [3, 27]], { bevel: 2 }); });
  const back = small(MAT.wine);
  for (const [x, y] of [[11, 10], [10, 11], [12, 11], [9, 12], [13, 12], [8, 13], [14, 13], [8, 14], [11, 14], [14, 14], [8, 15], [9, 15], [10, 15], [11, 15], [12, 15], [13, 15], [14, 15], [8, 17], [9, 17], [10, 17], [11, 17], [12, 17], [13, 17], [14, 17]] as const) back.set(x, y, C.gold);
  sheet.paste(back, 0, 0);
  const plot = small(MAT.violet);
  for (let x = 6; x <= 15; x++) for (const y of [14, 15]) plot.set(x, y, C.white);
  for (const y of [13, 14, 15, 16]) for (const x of [10, 11]) plot.set(x, y, C.red);
  sheet.paste(plot, 22, 0);
  CHARS.forEach((id, i) => {
    const front = small({ ramp: MAT.parchment.ramp });
    front.rect(4, 4, 14, 22, mix(hex(FIELD[id]), C.white, 0.08));
    const s = paintSigil(id);
    for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) { const sx = Math.floor((x + 0.5) * (32 / 14)); const sy = Math.floor((y + 0.5) * (32 / 14)); if (s.alpha(sx, sy)) front.set(4 + x, 8 + y, s.get(sx, sy)); }
    sheet.paste(front, 22 * (i + 2), 0);
  });
  return sheet;
};

export const paintCoinSpin = (): Bitmap => {
  const sheet = new Bitmap(12 * 6, 12);
  [5, 4, 2.2, 0.9, 2.2, 4].forEach((rx, i) => sheet.paste(draw(12, 12, (g) => { g.ellipse(MAT.gold, 6, 6, Math.max(1, rx), 5); if (rx > 3) g.ellipse(MAT.gold, 6, 6, rx - 1.8, 3, { round: 0.2, tilt: [0.3, 0.3] }); }), i * 12, 0));
  return sheet;
};
/** Moeda deitada, para empilhar na mesa. */
export const paintCoinFlat = () => draw(11, 7, (g) => { g.ellipse(MAT.gold, 5.5, 3.9, 4.6, 2.6, { shade: () => 0.6 }); g.ellipse(MAT.gold, 5.5, 2.9, 4.6, 2.3, { round: 0.4 }); });

// ─── Molduras de interface (border-image) ───────────────────────────────────

export const paintPanel = (kind: 'madeira' | 'pergaminho'): Bitmap => {
  const n = 48;
  return draw(n, n, (g) => {
    if (kind === 'madeira') {
      g.poly(MAT.coal, [[0, 0], [n, 0], [n, n], [0, n]], { bevel: 1 });
      g.poly(MAT.wood, [[1, 1], [n - 1, 1], [n - 1, n - 1], [1, n - 1]], { bevel: 3, bump: (x, y) => [0, Math.sin(y * 1.7 + Math.sin(x * 0.4)) * 0.3] });
      g.poly(MAT.gold, [[6, 6], [n - 6, 6], [n - 6, n - 6], [6, n - 6]], { bevel: 1.2 });
      g.poly({ ramp: Array.from({ length: 8 }, () => hex('#14121d')) }, [[8, 8], [n - 8, 8], [n - 8, n - 8], [8, n - 8]], { bevel: 1 });
      for (const [x, y] of [[6, 6], [n - 6, 6], [6, n - 6], [n - 6, n - 6]] as const) { g.poly(MAT.gold, [[x - 6, y], [x, y - 6], [x + 6, y], [x, y + 6]], { bevel: 3 }); gem(g, Math.floor(x), Math.floor(y), C.red, 1); }
    } else {
      g.poly(MAT.parchment, smooth([[2, 3], [16, 1], [32, 2], [46, 2], [46, 16], [47, 32], [46, 46], [30, 46], [14, 47], [2, 46], [1, 30], [2, 14]], 4), { bevel: 5, round: 0.6, shade: (x, y) => (Math.min(x, y, n - x, n - y) < 4 ? 0.7 : 0.95) });
    }
  }, null);
};

export const paintButton = (tone: 'ouro' | 'vinho' | 'pedra' | 'pressionado'): Bitmap => {
  const fill = { ouro: '#7a5420', vinho: '#6a2232', pedra: '#2b2c40', pressionado: '#1c1b28' }[tone];
  const c = hex(fill);
  const b = new Bitmap(24, 24);
  b.rect(1, 0, 22, 24, C.dark); b.rect(0, 1, 24, 22, C.dark);
  b.rect(1, 1, 22, 22, tone === 'pressionado' ? hex('#5a4a2c') : hex('#a27a35'));
  b.rect(1, 1, 22, 1, tone === 'pressionado' ? hex('#6b5832') : hex('#f0cf82'));
  b.rect(1, 22, 22, 1, hex('#4b3318'));
  b.rect(2, 2, 20, 20, C.dark);
  b.rect(3, 3, 18, 18, c);
  b.rect(3, 3, 18, 2, mix(c, C.goldLight, tone === 'pressionado' ? 0.05 : 0.28));
  b.rect(3, 18, 18, 3, mix(c, C.dark, 0.4));
  for (const [x, y] of [[2, 2], [21, 2], [2, 21], [21, 21]] as const) b.set(x, y, hex('#d5a84b'));
  return b;
};
