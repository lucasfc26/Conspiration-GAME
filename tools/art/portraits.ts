import { hex, mix, type RGB } from './lib/color.ts';
import { GBuffer, smooth, symmetric, type Material, type Pt, type ShapeOptions } from './lib/gbuffer.ts';
import type { Bitmap } from './lib/bitmap.ts';
import { C, INK, MAT } from './palette.ts';

/**
 * Superfície de pintura. O retrato usa o GBuffer direto; os sprites de mesa usam uma versão
 * reduzida e deformável das mesmas formas, com o rosto redesenhado pixel a pixel.
 */
export interface Surface {
  newGroup(): number;
  ellipse(m: Material, cx: number, cy: number, rx: number, ry: number, o?: ShapeOptions & { power?: number }): void;
  poly(m: Material, pts: Pt[], o?: ShapeOptions): void;
  stroke(m: Material, pts: Pt[], w0: number, w1?: number, o?: ShapeOptions): void;
  dot(x: number, y: number, c: RGB, onlyOver?: boolean): void;
  stencil(x: number, y: number, rows: string[], colors: Record<string, RGB>, flip?: boolean): void;
  darken(test: (x: number, y: number) => number): void;
  smallFace?(f: Face): void;
  smallGem?(x: number, y: number, c: RGB, r: number): void;
}

/** Busto 128x128 sem fundo. Todo rosto parte da mesma anatomia; o que muda é a ficha do personagem. */
export interface Face {
  skin: Material;
  /** Largura das maçãs, da mandíbula e do queixo. */
  cheek: number; jaw: number; chin: number; long: number;
  iris: RGB; glow?: boolean;
  brow: RGB; browTilt: number; browThick: number; browY?: number;
  eye: 'firm' | 'sly' | 'wide' | 'tired';
  lips: RGB; mouth: 'flat' | 'smirk' | 'frown' | 'soft'; feminine?: boolean;
  wrinkles?: boolean;
}
const CX = 64;
const EY = 56;

const EYES: Record<Face['eye'], string[]> = {
  firm: ['.ddddddddd', 'ddwwiiiwwd', '..wwipiwd.', '...ssiss..'],
  sly: ['ddd.......', '.ddddddddd', '..wiipiwwd', '...ssssss.'],
  wide: ['..dddddd..', '.dwwiiiwdd', 'dwwiipiwwd', '.wwiiiiww.', '..ssssss..'],
  tired: ['..........', '.ddddddddd', 'ddwwipiwd.', '..ssssss..', '....tt....'],
};

const drawFace = (g: Surface, f: Face) => {
  const skin = f.skin;
  const head = g.newGroup();
  const top = 26;
  const chinY = 84 + f.long;
  const outline = smooth(symmetric([
    [CX - 8, top], [CX - f.cheek + 3, top + 8], [CX - f.cheek, EY - 4], [CX - f.cheek + 0.5, EY + 8],
    [CX - f.jaw, EY + 18], [CX - f.chin, chinY - 3], [CX - f.chin * 0.4, chinY],
  ], CX));
  // Pescoço, com a sombra da mandíbula.
  g.poly(skin, [[CX - 9, 74], [CX + 9, 74], [CX + 11, 104], [CX - 11, 104]], { bevel: 9, shade: (_x, y) => (y < chinY + 7 ? 0.42 : 0.72) });
  // Orelhas
  for (const s of [-1, 1]) g.ellipse(skin, CX + s * (f.cheek + 0.5), EY + 4, 3.5, 6.5, { shade: () => 0.8 });
  g.poly(skin, outline, {
    bevel: 17, round: 0.85, group: head,
    shade: (x, y) => {
      const ax = Math.abs(x - CX);
      let v = 1;
      const socket = Math.exp(-(((ax - 9) / 8) ** 2) - ((y - EY + 1) / 4.5) ** 2);
      v -= socket * 0.34;
      v -= Math.exp(-(((x - CX - 5) / 2.6) ** 2) - ((y - EY - 9) / 7) ** 2) * 0.24;
      v -= Math.exp(-(((ax - f.jaw + 1) / 5) ** 2) - ((y - EY - 17) / 8) ** 2) * (f.feminine ? 0.08 : 0.26);
      v -= Math.exp(-(((x - CX) / 7) ** 2) - ((y - (chinY - 8)) / 1.8) ** 2) * 0.2;
      v += Math.exp(-(((ax - 12) / 5) ** 2) - ((y - EY - 9) / 3.5) ** 2) * 0.12;
      return v;
    },
  });
  // Nariz: ponte iluminada, asa e narinas.
  g.poly(skin, smooth([[CX - 2, EY - 2], [CX + 1.6, EY - 2], [CX + 2.6, EY + 10], [CX + 4.6, EY + 15], [CX, EY + 17.5], [CX - 4.6, EY + 15], [CX - 2.4, EY + 9]]), { bevel: 4, round: 0.8, group: head, shade: (x) => (x > CX + 1 ? 0.78 : 1.06) });
  if (g.smallFace) return g.smallFace(f);
  const deep = skin.ramp[1] as RGB;
  const low = skin.ramp[2] as RGB;
  for (const s of [-3, 3]) { g.dot(CX + s, EY + 16, deep); g.dot(CX + s - Math.sign(s), EY + 17, low); }
  g.dot(CX, EY + 17, low);

  const white = mix(C.white, skin.ramp[3] as RGB, 0.18);
  const colors = { d: C.dark, w: white, i: f.iris, p: f.glow ? hex('#ffffff') : C.dark, s: low, t: low };
  const rows = EYES[f.eye];
  g.stencil(CX - 15, EY - 2, rows, colors);
  g.stencil(CX + 5, EY - 2, rows, colors, true);
  // Reflexo da vela no mesmo lado nos dois olhos.
  if (!f.glow) for (const x of [CX - 11, CX + 8]) g.dot(x, EY + (f.eye === 'firm' ? -1 : 0), hex('#fff6dd'));

  for (const s of [-1, 1]) for (let i = 0; i < 12; i++) {
    const x = CX + s * (4.5 + i);
    const y = EY - 6 + (f.browY ?? 0) - i * f.browTilt + (i > 8 ? (i - 8) * 0.6 : 0);
    const thick = i < 9 ? f.browThick : 1;
    for (let k = 0; k < thick; k++) g.dot(x, y + k, k === 0 && i % 3 === 0 ? mix(f.brow, C.white, 0.2) : f.brow);
  }

  const my = EY + 23;
  const dark = mix(deep, C.dark, 0.4);
  const half = f.feminine ? 6 : 8;
  for (let x = -half; x <= half; x++) {
    const bend = f.mouth === 'frown' ? Math.round((Math.abs(x) / half) ** 2 * 2) : f.mouth === 'soft' ? (Math.abs(x) === half ? -1 : 0) : f.mouth === 'smirk' ? (x > 3 ? -Math.round((x - 3) / 2) : 0) : 0;
    g.dot(CX + x, my + bend, dark);
    if (Math.abs(x) < half - 1) {
      if (f.feminine || Math.abs(x) > 1) g.dot(CX + x, my - 1 + bend, f.lips);
      if (Math.abs(x) < half - 2) { g.dot(CX + x, my + 1 + bend, mix(f.lips, C.white, x < 0 ? 0.28 : 0.08)); if (f.feminine) g.dot(CX + x, my + 2 + bend, f.lips); }
    }
  }
  if (f.wrinkles) {
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) g.dot(CX + s * (6.5 + i * 0.55), EY + 14 + i, low);
    for (const [y, w] of [[36, 8], [40, 10]] as const) for (let x = -w; x <= w; x++) if ((x + w) % 7 !== 3) g.dot(CX + x, y + Math.round(Math.abs(x) / 7), skin.ramp[3] as RGB);
    for (const s of [-1, 1]) { g.dot(CX + s * 17, EY + 2, low); g.dot(CX + s * 18, EY + 4, low); }
  }
};

/** Mechas de cabelo: relevo ondulado ao longo da queda dos fios. */
export const strands = (freq: number, amp: number, slant = 0) => (x: number, y: number): Pt => [Math.sin((x + y * slant) * freq + Math.sin(y * 0.13) * 1.6) * amp, 0];
export const folds = (cx: number, freq: number, amp: number) => (x: number, y: number): Pt => [Math.sin((x - cx) * freq * (1 + (y - 90) * 0.004) + Math.sin(y * 0.09) * 0.9) * amp, 0];

const shoulders = (g: Surface, m: Material, width: number, top: number, o: { fold?: number; group?: number } = {}) => {
  g.poly(m, smooth(symmetric([[CX - 10, top - 4], [CX - 24, top + 2], [CX - width + 5, top + 9], [CX - width, top + 22], [CX - width - 3, 140]], CX), 6),
    { bevel: 16, bump: folds(CX, 0.42, o.fold ?? 0.3), ...(o.group ? { group: o.group } : {}) });
};

export const gem = (g: Surface, x: number, y: number, c: RGB, r = 2) => {
  if (g.smallGem) return g.smallGem(x, y, c, r);
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.abs(dx) + Math.abs(dy) <= r) g.dot(x + dx, y + dy, dx + dy < 0 ? mix(c, C.white, 0.45) : dx + dy > 1 ? mix(c, C.dark, 0.45) : c);
};

export const trim = (g: Surface, m: Material, pts: Pt[], w = 2.5) => g.stroke(m, pts, w, w, { round: 0.7 });

export type Painter = (g: Surface) => void;

const regente: Painter = (g) => {
  // Manto de arminho sobre veludo vermelho.
  shoulders(g, MAT.crimson, 50, 94, { fold: 0.4 });
  g.poly(MAT.black, [[52, 98], [76, 98], [84, 130], [44, 130]], { bevel: 5 });
  for (let i = 0; i < 4; i++) gem(g, CX, 106 + i * 7, C.gold, 1);
  g.poly(MAT.fur, smooth(symmetric([[CX - 10, 90], [CX - 28, 96], [CX - 40, 106], [CX - 36, 116], [CX - 20, 112], [CX - 12, 104]], CX), 6), { bevel: 7, bump: (x, y) => [Math.sin(x * 1.9 + y) * 0.35, Math.cos(y * 1.7 + x * 0.6) * 0.35] });
  for (const [x, y] of [[36, 103], [45, 108], [29, 109], [92, 103], [83, 108], [99, 109], [54, 101], [74, 101]] as const) { g.dot(x, y, C.dark); g.dot(x, y + 1, C.dark); g.dot(x, y + 2, C.dark); g.dot(x + 1, y + 1, C.dark); }
  trim(g, MAT.gold, [[40, 106], [52, 118], [64, 122], [76, 118], [88, 106]], 3.4);
  gem(g, 64, 123, C.red, 4);
  // Cabelo grisalho atrás
  g.poly(MAT.hairGray, smooth(symmetric([[CX - 14, 22], [CX - 25, 34], [CX - 26, 58], [CX - 25, 76], [CX - 14, 80]], CX)), { bevel: 9, bump: strands(1.1, 0.5) });
  drawFace(g, { skin: MAT.skinFair, cheek: 20, jaw: 17, chin: 10, long: 1, iris: hex('#7d8aa0'), brow: hex('#5b5662'), browTilt: 0.32, browThick: 3, browY: 0, eye: 'firm', lips: hex('#9b5a4e'), mouth: 'frown', wrinkles: true });
  // Barba curta com bigode
  const beard = g.newGroup();
  g.poly(MAT.hairGray, smooth([[44, 62], [47, 70], [54, 74], [64, 72], [74, 74], [81, 70], [84, 62], [83, 78], [76, 88], [64, 92], [52, 88], [45, 78]]), { bevel: 6, group: beard, bump: strands(1.5, 0.5), clip: (x, y) => !(Math.abs(x - CX) < 9 && y > 76 && y < 83) });
  g.poly(MAT.hairGray, smooth([[52, 76], [58, 73], [64, 74.5], [70, 73], [76, 76], [70, 78], [64, 77], [58, 78]]), { bevel: 3, group: beard, bump: strands(1.4, 0.4) });
  for (let x = -7; x <= 7; x++) g.dot(CX + x, 79 + (Math.abs(x) > 5 ? 1 : 0), hex('#3a1820'));
  for (let x = -4; x <= 4; x++) g.dot(CX + x, 80, hex('#a3655a'));
  // Têmporas
  for (const s of [-1, 1]) g.poly(MAT.hairGray, [[CX + s * 21, 34], [CX + s * 14, 32], [CX + s * 17, 44], [CX + s * 20, 58], [CX + s * 23, 56]], { bevel: 4, bump: strands(1.3, 0.4) });
  // Coroa
  const crown = g.newGroup();
  g.poly(MAT.gold, [[41, 36], [38, 14], [46, 23], [51, 9], [57, 21], [64, 4], [71, 21], [77, 9], [82, 23], [90, 14], [87, 36], [76, 39], [64, 40], [52, 39]], { bevel: 4, group: crown });
  g.stroke(MAT.gold, [[41, 35], [52, 38.5], [64, 39.5], [76, 38.5], [87, 35]], 4, 4, { group: crown });
  g.stroke(MAT.gold, [[41, 28], [52, 31], [64, 32], [76, 31], [87, 28]], 1.6, 1.6);
  for (const [x, y, c] of [[64, 25, C.red], [52, 26, C.blue], [76, 26, C.blue], [43, 25, C.red], [85, 25, C.red]] as const) gem(g, x, y, c, x === 64 ? 3 : 2);
  for (const [x, y] of [[38, 13], [51, 8], [64, 3], [77, 8], [90, 13]] as const) g.ellipse(MAT.gold, x, y + 1, 2.4, 2.4);
};

const espia: Painter = (g) => {
  // Capuz: volta externa, interior em sombra
  g.poly(MAT.deepBlue, smooth(symmetric([[CX - 4, 8], [CX - 22, 14], [CX - 33, 34], [CX - 35, 62], [CX - 40, 88], [CX - 52, 104], [CX - 54, 140]], CX), 6), { bevel: 15, bump: folds(CX, 0.33, 0.38) });
  g.poly(MAT.coal, smooth(symmetric([[CX - 8, 21], [CX - 21, 30], [CX - 25, 54], [CX - 24, 80], [CX - 14, 96]], CX)), { bevel: 3, shade: () => 0.35 });
  g.poly(MAT.hairBlack, smooth(symmetric([[CX - 10, 24], [CX - 20, 34], [CX - 22, 60], [CX - 23, 88], [CX - 17, 108], [CX - 8, 100]], CX)), { bevel: 7, bump: strands(0.95, 0.55) });
  shoulders(g, MAT.coal, 32, 101, { fold: 0.2 });
  drawFace(g, { skin: MAT.skinPale, cheek: 17, jaw: 13, chin: 6, long: 0, iris: hex('#9a5cf0'), brow: hex('#221a30'), browTilt: 0.42, browThick: 2, browY: 0, eye: 'sly', lips: hex('#8d3a5c'), mouth: 'smirk', feminine: true });
  // Franja lateral
  g.poly(MAT.hairBlack, smooth([[62, 24], [48, 28], [43, 42], [42, 62], [44, 76], [48, 62], [50, 48], [58, 38], [70, 31]]), { bevel: 5, bump: strands(1.1, 0.5, 0.35) });
  g.poly(MAT.hairBlack, smooth([[64, 24], [78, 29], [85, 44], [86, 66], [83, 78], [80, 58], [76, 42], [68, 32]]), { bevel: 5, bump: strands(1.1, 0.5, -0.35) });
  // Borda do capuz com fio violeta
  const edge = smooth([[64, 17], [47, 22], [39, 36], [37, 58], [39, 82], [50, 100]].concat([]) as Pt[], 6).slice(0, 30);
  trim(g, MAT.violet, edge, 4);
  trim(g, MAT.violet, edge.map(([x, y]) => [2 * CX - x, y] as Pt), 4);
  // Gola alta e broche
  g.poly(MAT.violet, smooth(symmetric([[CX - 6, 90], [CX - 18, 96], [CX - 26, 112], [CX - 14, 118], [CX - 4, 108]], CX)), { bevel: 6, bump: folds(CX, 0.5, 0.25) });
  g.ellipse(MAT.silver, 64, 109, 5, 5);
  gem(g, 64, 109, C.violet, 3);
};

const marechal: Painter = (g) => {
  // Capa vermelha
  g.poly(MAT.crimson, smooth(symmetric([[CX - 14, 84], [CX - 36, 90], [CX - 58, 110], [CX - 62, 140]], CX), 6), { bevel: 12, bump: folds(CX, 0.35, 0.42) });
  g.poly(MAT.darkSteel, smooth(symmetric([[CX - 10, 92], [CX - 26, 98], [CX - 34, 114], [CX - 34, 140]], CX), 6), { bevel: 14 });
  g.stroke(MAT.steel, [[64, 98], [64, 130]], 3, 3);
  for (const s of [-1, 1]) {
    const p = g.newGroup();
    // Ombreiras em placas
    for (let i = 2; i >= 0; i--) g.ellipse(i ? MAT.darkSteel : MAT.steel, CX + s * (40 + i * 4), 106 + i * 8, 17 - i, 12, { group: p + 0, clip: (_x, y) => y > 90 + i * 6 });
    g.stroke(MAT.gold, [[CX + s * 27, 101], [CX + s * 38, 95], [CX + s * 50, 98], [CX + s * 56, 107]], 2);
    for (const [dx, y] of [[33, 107], [42, 104], [50, 108]] as const) { g.dot(CX + s * dx, y, C.goldLight); g.dot(CX + s * dx, y + 1, hex('#3a2a18')); }
  }
  // Gorjal
  g.poly(MAT.steel, smooth(symmetric([[CX - 12, 82], [CX - 19, 88], [CX - 23, 100], [CX - 10, 107]], CX)), { bevel: 5 });
  trim(g, MAT.gold, [[42, 98], [52, 105], [64, 107], [76, 105], [86, 98]], 2);
  drawFace(g, { skin: MAT.skinTan, cheek: 21, jaw: 20, chin: 12, long: 1, iris: hex('#6b7f8c'), brow: hex('#33211c'), browTilt: 0.38, browThick: 4, browY: 1, eye: 'firm', lips: hex('#7d4437'), mouth: 'frown', wrinkles: true });
  // Cabelo raspado nas laterais, barba cerrada
  g.poly(MAT.hairBrown, smooth([[43, 46], [42, 30], [50, 19], [64, 16], [79, 19], [86, 31], [85, 46], [81, 36], [72, 31], [58, 30], [48, 35]]), { bevel: 6, bump: strands(1.2, 0.5, 0.5) });
  const stubble = MAT.hairBrown.ramp[2] as RGB;
  for (let y = 68; y < 86; y++) for (let x = 44; x < 85; x++) {
    const ax = Math.abs(x - CX);
    const edge = 21 - Math.max(0, y - 74) * 0.75;
    const mouthGap = ax < 9 && y > 75 && y < 82;
    if (ax < edge && ax > (y < 74 ? 13 : 0) && !mouthGap && (x * 3 + y * 5) % 4 !== 0) g.dot(x, y, (x + y) % 3 === 0 ? (MAT.hairBrown.ramp[3] as RGB) : stubble, true);
  }
  // Cicatriz do supercílio à bochecha
  const scar = MAT.skinTan.ramp[6] as RGB;
  const wound = hex('#8a3a34');
  for (let i = 0; i < 27; i++) { const x = 80 - i * 0.32; const y = 44 + i; if (y > 54 && y < 58) continue; g.dot(x, y, scar); g.dot(x + 1, y, wound); }
  // Punho da espada às costas
  g.stroke(MAT.leather, [[104, 60], [98, 78]], 4.5, 4.5, { bump: (x, y) => [0, Math.sin((y + x * 0.4) * 2) * 0.6] });
  g.stroke(MAT.gold, [[88, 77], [108, 85]], 4);
  g.ellipse(MAT.gold, 105.5, 56, 4, 4);
  gem(g, 105, 56, C.red, 1);
};

const mercador: Painter = (g) => {
  shoulders(g, MAT.emerald, 48, 95, { fold: 0.32 });
  // Colete bordado e camisa
  g.poly(MAT.ivory, [[54, 92], [74, 92], [80, 130], [48, 130]], { bevel: 6, bump: folds(CX, 0.9, 0.35) });
  for (const s of [-1, 1]) {
    g.poly(MAT.emerald, smooth([[CX + s * 9, 92], [CX + s * 24, 95], [CX + s * 30, 112], [CX + s * 24, 134], [CX + s * 10, 134], [CX + s * 13, 112]]), { bevel: 5 });
    trim(g, MAT.gold, [[CX + s * 10, 93], [CX + s * 14, 112], [CX + s * 11, 130]], 2.5);
    for (let i = 0; i < 4; i++) gem(g, CX + s * (21 + (i % 2) * 4), 102 + i * 8, C.gold, 1);
  }
  // Corrente e medalhão
  for (let i = -14; i <= 14; i++) if (i % 2 === 0) g.ellipse(MAT.gold, CX + i * 1.6, 114 - (i * i) * 0.075, 1.7, 1.7);
  g.ellipse(MAT.gold, 64, 118, 6.5, 6.5);
  gem(g, 64, 118, C.green, 3);
  g.poly(MAT.hairAuburn, smooth(symmetric([[CX - 12, 24], [CX - 25, 36], [CX - 26, 58], [CX - 25, 78], [CX - 15, 84]], CX)), { bevel: 8, bump: (x, y) => [Math.sin(x * 0.9 + Math.sin(y * 0.35) * 2) * 0.5, Math.sin(y * 0.6) * 0.25] });
  drawFace(g, { skin: MAT.skinFair, cheek: 20, jaw: 17, chin: 9, long: 0, iris: hex('#4f8f5c'), brow: hex('#4d2a18'), browTilt: 0.05, browThick: 2, browY: -2, eye: 'firm', lips: hex('#a35a4a'), mouth: 'smirk' });
  // Barba aparada com pontas e bigode encerado
  const b = g.newGroup();
  g.poly(MAT.hairAuburn, smooth([[44, 64], [48, 73], [56, 76], [64, 84], [72, 76], [80, 73], [84, 64], [82, 78], [74, 88], [64, 96], [54, 88], [46, 78]]), { bevel: 5, group: b, bump: strands(1.4, 0.45) });
  g.poly(MAT.hairAuburn, smooth([[45, 71], [50, 76], [57, 73.5], [64, 75], [71, 73.5], [78, 76], [83, 71], [79, 79], [70, 78], [64, 77], [58, 78], [49, 79]]), { bevel: 3, group: b, bump: strands(1.2, 0.35) });
  for (let x = -5; x <= 6; x++) g.dot(CX + x, 80 - (x > 3 ? 1 : 0), hex('#3f1a1a'));
  for (let x = -3; x <= 3; x++) g.dot(CX + x, 81, hex('#b56a58'));
  // Boina de veludo com pluma
  g.stroke(MAT.ivory, [[84, 26], [98, 12], [110, 12], [118, 22]], 9, 3, { bump: (x, y) => [Math.sin((x - y) * 1.3) * 0.6, Math.sin((x + y) * 0.9) * 0.3] });
  g.poly(MAT.emerald, smooth([[40, 34], [36, 24], [46, 12], [66, 8], [86, 13], [94, 25], [88, 35], [64, 31]]), { bevel: 11, bump: folds(60, 0.3, 0.3) });
  trim(g, MAT.gold, [[41, 35], [52, 31.5], [64, 30.5], [76, 31.5], [88, 35]], 4.5);
  g.ellipse(MAT.gold, 83, 27, 5, 5);
  gem(g, 83, 27, C.red, 2);
  // Argola
  g.ellipse(MAT.gold, 42.5, 68, 2, 2.5);
};

const inquisidor: Painter = (g) => {
  // Mitra-capuz alto
  g.poly(MAT.ivory, smooth(symmetric([[CX, 0], [CX - 10, 5], [CX - 21, 20], [CX - 27, 40], [CX - 27, 62], [CX - 33, 84], [CX - 20, 98]], CX), 6), { bevel: 11, bump: folds(CX, 0.4, 0.22) });
  g.poly(MAT.coal, smooth(symmetric([[CX - 8, 25], [CX - 20, 32], [CX - 22, 56], [CX - 20, 80]], CX)), { bevel: 3, shade: () => 0.4 });
  shoulders(g, MAT.wine, 50, 95, { fold: 0.36 });
  g.poly(MAT.ivory, smooth(symmetric([[CX - 10, 88], [CX - 28, 95], [CX - 42, 106], [CX - 34, 113], [CX - 14, 107]], CX)), { bevel: 6, bump: folds(CX, 0.5, 0.25) });
  // Estola com símbolo: olho dentro do sol
  g.poly(MAT.ivory, [[53, 100], [75, 100], [77, 134], [51, 134]], { bevel: 4 });
  for (const x of [54, 74]) trim(g, MAT.gold, [[x, 101], [x + (x < 64 ? -1 : 1), 130]], 2);
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; g.stroke(MAT.gold, [[64 + Math.cos(a) * 5, 115 + Math.sin(a) * 5], [64 + Math.cos(a) * 10, 115 + Math.sin(a) * 10]], 2.2, 1); }
  g.ellipse(MAT.gold, 64, 115, 6, 6);
  g.stencil(60, 113, ['..ddddd..', '.dwwpwwd.', '..ddddd..'].map((r) => r.slice(0, 9)), { d: hex('#4a1520'), w: C.white, p: C.red });
  drawFace(g, { skin: MAT.skinAsh, cheek: 18, jaw: 15, chin: 9, long: 4, iris: hex('#e0a63a'), brow: hex('#3d3238'), browTilt: 0.5, browThick: 2, browY: 1, eye: 'tired', lips: hex('#7c5450'), mouth: 'flat', wrinkles: true });
  // Faixa dourada da mitra
  const band = smooth([[64, 27], [50, 30], [42, 42], [41, 60], [42, 78], [50, 92]] as Pt[], 6).slice(0, 30);
  trim(g, MAT.gold, band, 3);
  trim(g, MAT.gold, band.map(([x, y]) => [2 * CX - x, y] as Pt), 3);
  g.stroke(MAT.gold, [[64, 6], [64, 24]], 3);
  g.stroke(MAT.gold, [[57, 13], [71, 13]], 3);
  gem(g, 64, 13, C.red, 2);
};

const assassino: Painter = (g) => {
  g.poly(MAT.coal, smooth(symmetric([[CX - 3, 6], [CX - 21, 13], [CX - 33, 33], [CX - 34, 60], [CX - 42, 84], [CX - 56, 104], [CX - 58, 140]], CX), 6), { bevel: 15, bump: folds(CX, 0.3, 0.42) });
  g.poly(MAT.coal, smooth(symmetric([[CX - 8, 20], [CX - 22, 30], [CX - 26, 54], [CX - 24, 82], [CX - 12, 96]], CX)), { bevel: 3, shade: () => 0.25 });
  // Couro cruzado
  shoulders(g, MAT.darkLeather, 34, 99, { fold: 0.15 });
  for (const s of [-1, 1]) g.stroke(MAT.leather, [[CX + s * 30, 100], [CX - s * 18, 132]], 6, 6, { bump: (x, y) => [0, Math.sin((x * s + y) * 0.8) * 0.2] });
  g.ellipse(MAT.steel, 64, 114, 5, 5);
  drawFace(g, { skin: MAT.skinAsh, cheek: 18, jaw: 15, chin: 8, long: 0, iris: hex('#e0463c'), brow: hex('#1a1620'), browTilt: 0.45, browThick: 3, browY: 1, eye: 'firm', lips: hex('#6a3d40'), mouth: 'flat' });
  // Sombra do capuz sobre a testa
  g.darken((x, y) => (Math.abs(x - CX) < 22 && y > 20 && y < 50 ? 0.35 + Math.max(0, (y - 34) / 16) * 0.65 : 1));
  // Meia-máscara com respiros
  const mask = g.newGroup();
  g.poly(MAT.black, smooth([[45, 65], [55, 66], [64, 62], [73, 66], [83, 65], [82, 78], [75, 88], [64, 93], [53, 88], [46, 78]]), { bevel: 7, group: mask, bump: folds(CX, 0.6, 0.15) });
  g.stroke(MAT.crimson, [[45, 66], [55, 67.5], [64, 63.5], [73, 67.5], [83, 66]], 1.8, 1.8, { group: mask });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) g.dot(CX + s * (6 + i * 3) , 76 + i + k, C.dark);
  // Borda do capuz e lenço vermelho
  g.poly(MAT.crimson, smooth(symmetric([[CX - 8, 90], [CX - 22, 92], [CX - 32, 104], [CX - 18, 112], [CX - 4, 104]], CX)), { bevel: 6, bump: folds(CX, 0.55, 0.4) });
  const edge = smooth([[64, 15], [46, 21], [38, 36], [36, 58], [38, 80], [46, 94]] as Pt[], 6).slice(0, 30);
  trim(g, MAT.black, edge, 4.5);
  trim(g, MAT.black, edge.map(([x, y]) => [2 * CX - x, y] as Pt), 4.5);
  // Duas adagas às costas
  for (const s of [-1, 1]) {
    g.stroke(MAT.darkLeather, [[CX + s * 46, 62], [CX + s * 40, 80]], 4, 4, { bump: (_x, y) => [0, Math.sin(y * 2.2) * 0.6] });
    g.stroke(MAT.steel, [[CX + s * 32, 78], [CX + s * 47, 84]], 3);
    g.ellipse(MAT.steel, CX + s * 47, 59, 3, 3);
  }
};

const oracula: Painter = (g) => {
  // Cabelos longos e halo de luas
  g.poly(MAT.hairSilver, smooth(symmetric([[CX - 12, 16], [CX - 29, 28], [CX - 32, 54], [CX - 36, 84], [CX - 42, 112], [CX - 34, 140]], CX), 6), { bevel: 12, bump: (x, y) => [Math.sin(x * 0.7 + Math.sin(y * 0.12) * 2.4) * 0.55, 0] });
  shoulders(g, MAT.night, 40, 98, { fold: 0.36 });
  g.poly(MAT.mystic, smooth(symmetric([[CX - 8, 94], [CX - 26, 98], [CX - 34, 110], [CX - 18, 122], [CX - 4, 134]], CX)), { bevel: 7, bump: folds(CX, 0.45, 0.35) });
  for (const [x, y] of [[36, 118], [44, 126], [90, 116], [84, 127], [30, 125], [97, 125], [50, 116], [78, 115]] as const) { g.dot(x, y, hex('#dfe6ff')); if ((x + y) % 2) { g.dot(x + 1, y, hex('#7f8fd0')); g.dot(x - 1, y, hex('#7f8fd0')); g.dot(x, y + 1, hex('#7f8fd0')); g.dot(x, y - 1, hex('#7f8fd0')); } }
  drawFace(g, { skin: MAT.skinPale, cheek: 17.5, jaw: 13, chin: 6, long: 0, iris: hex('#8fd4ff'), glow: true, brow: hex('#8b90ac'), browTilt: 0.02, browThick: 2, browY: -2, eye: 'wide', lips: hex('#a5607a'), mouth: 'soft', feminine: true });
  // Repartido ao meio
  g.poly(MAT.hairSilver, smooth([[64, 19], [48, 23], [41, 38], [38, 62], [34, 88], [30, 116], [40, 108], [45, 84], [46, 58], [52, 40], [64, 29]]), { bevel: 6, bump: strands(1.0, 0.5, 0.25) });
  g.poly(MAT.hairSilver, smooth([[64, 19], [80, 23], [87, 38], [90, 62], [94, 88], [98, 116], [88, 108], [83, 84], [82, 58], [76, 40], [64, 29]]), { bevel: 6, bump: strands(1.0, 0.5, -0.25) });
  // Diadema com lua crescente
  g.stroke(MAT.silver, [[42, 40], [52, 35], [64, 37], [76, 35], [86, 40]], 2.2);
  g.stroke(MAT.silver, [[57, 25], [58, 32], [64, 35], [70, 32], [71, 25]], 3, 3);
  gem(g, 64, 41, C.cyan, 3);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) g.dot(CX + s * 21, 66 + i * 3, i === 3 ? C.cyan : hex('#c8d2ea'));
  // Marca na testa e colar
  for (let i = -9; i <= 9; i++) if (i % 2) g.dot(CX + i * 1.6, 103 - (i * i) * 0.09 + 6, hex('#dbe4f8'));
  gem(g, 64, 113, C.violet, 4);
};

const diplomata: Painter = (g) => {
  shoulders(g, MAT.royal, 46, 95, { fold: 0.3 });
  // Rufo e lapelas
  for (const s of [-1, 1]) {
    g.poly(MAT.royal, smooth([[CX + s * 6, 98], [CX + s * 24, 94], [CX + s * 33, 108], [CX + s * 20, 134], [CX + s * 8, 134]]), { bevel: 5 });
    trim(g, MAT.silver, [[CX + s * 24, 95], [CX + s * 32, 108], [CX + s * 21, 131]], 2.4);
    // Dragonas
    g.ellipse(MAT.silver, CX + s * 41, 104, 9, 5);
    for (let i = -3; i <= 3; i++) g.stroke(MAT.silver, [[CX + s * 41 + i * 2.6, 107], [CX + s * 41 + i * 2.8, 114]], 1.6);
  }
  // Faixa com medalha
  g.stroke(MAT.crimson, [[90, 99], [74, 131]], 6);
  g.ellipse(MAT.gold, 86, 112, 4, 4);
  g.poly(MAT.hairBlond, smooth(symmetric([[CX - 12, 22], [CX - 24, 34], [CX - 25, 56], [CX - 24, 74], [CX - 14, 78]], CX)), { bevel: 8, bump: strands(1.0, 0.45) });
  drawFace(g, { skin: MAT.skinFair, cheek: 18.5, jaw: 15, chin: 8, long: 0, iris: hex('#5f9be0'), brow: hex('#80582c'), browTilt: 0.16, browThick: 2, browY: -1, eye: 'firm', lips: hex('#a8625a'), mouth: 'smirk' });
  // Penteado para trás com onda
  g.poly(MAT.hairBlond, smooth([[42, 50], [40, 34], [47, 20], [62, 13], [80, 16], [88, 30], [87, 50], [82, 40], [76, 33], [62, 34], [50, 32], [45, 40]]), { bevel: 7, bump: strands(0.9, 0.55, -0.7) });
  // Rufo e jabô por cima do pescoço
  for (let i = -5; i <= 5; i++) g.ellipse(MAT.ivory, CX + i * 3.7, 95 - Math.abs(i) * 0.8, 3.4, 7, { bump: () => [i * 0.05, 0] });
  g.poly(MAT.ivory, smooth([[58, 100], [70, 100], [74, 116], [64, 127], [54, 116]]), { bevel: 4, bump: folds(CX, 1.2, 0.45) });
  g.ellipse(MAT.silver, 64, 102, 4.5, 4.5);
  gem(g, 64, 102, C.blue, 3);
};

export const PAINTERS = { regente, espia, marechal, mercador, inquisidor, assassino, oracula, diplomata };
export type CharId = keyof typeof PAINTERS;
export const CHARS = Object.keys(PAINTERS) as CharId[];

export const RIM: Record<CharId, RGB> = {
  regente: hex('#ffb35c'), espia: hex('#a77bf0'), marechal: hex('#ff7a5c'), mercador: hex('#8fe0a0'),
  inquisidor: hex('#ffd98a'), assassino: hex('#e04a4a'), oracula: hex('#8fc8ff'), diplomata: hex('#8fb8ff'),
};

export const paintBust = (id: CharId): Bitmap => {
  const g = new GBuffer(128, 128);
  PAINTERS[id](g);
  return g.render({
    ambient: 0.2,
    lights: [{ dir: [-0.62, -0.6, 0.62], power: 0.72 }, { dir: [0.8, 0.1, 0.35], power: 0.16 }],
    rim: { dir: [1, -0.2], color: RIM[id], power: 0.55 },
    outline: INK,
    inner: 1.1,
  });
};
