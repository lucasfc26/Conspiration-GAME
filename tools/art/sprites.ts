import { hex, mix, type RGB } from './lib/color.ts';
import { Bitmap } from './lib/bitmap.ts';
import { GBuffer, smooth, symmetric, type Material, type Pt, type ShapeOptions } from './lib/gbuffer.ts';
import { C, INK, MAT } from './palette.ts';
import { CHARS, PAINTERS, RIM, folds, gem, strands, trim, type CharId, type Face, type Painter, type Surface } from './portraits.ts';

export const SPRITE_W = 64;
export const SPRITE_H = 80;
export const ANIMS = { idle: 6, talk: 4, accuse: 4, cheer: 4, defeat: 4, reveal: 4, gesture: 6 } as const;
export type Anim = keyof typeof ANIMS;
export const FRAMES = Object.values(ANIMS).reduce((a, b) => a + b, 0);

interface Pose {
  /** Deslocamento do corpo e, somado a ele, da cabeça. */
  dy: number; dx: number; hx: number; hy: number;
  l: Pt; r: Pt;
  mouth: 0 | 1 | 2; blink: boolean; angry: boolean; look: number;
  card: number; prop: number;
}
const REST: Pose = { dy: 0, dx: 0, hx: 0, hy: 0, l: [21, 66], r: [43, 66], mouth: 0, blink: false, angry: false, look: 0, card: 0, prop: 0 };

const K = 0.4;
/** Versão reduzida: converte as coordenadas do busto (128) para o sprite (64) e dobra a cabeça conforme a pose. */
class SpriteSurface implements Surface {
  private readonly g: GBuffer;
  private readonly p: Pose;
  constructor(g: GBuffer, p: Pose) { this.g = g; this.p = p; }

  map(x: number, y: number): Pt {
    const head = Math.max(0, Math.min(1, (100 - y) / 16));
    const sy = y >= 125 ? 92 : (y - 128) * K + 58;
    return [(x - 64) * K + 32 + this.p.dx + this.p.hx * head, sy + this.p.dy + this.p.hy * head];
  }
  private back(o: ShapeOptions = {}): ShapeOptions {
    const inv = <T>(f: ((x: number, y: number) => T) | undefined) => f && ((x: number, y: number) => {
      const h = (y - this.p.dy < 46 ? 1 : 0);
      return f((x - 32 - this.p.dx - this.p.hx * h) / K + 64, (y - 58 - this.p.dy - this.p.hy * h) / K + 128);
    });
    return { ...o, bevel: Math.max(1.6, (o.bevel ?? 4) * K), bump: inv(o.bump), shade: inv(o.shade), clip: inv(o.clip) } as ShapeOptions;
  }
  newGroup() { return this.g.newGroup(); }
  ellipse(m: Material, cx: number, cy: number, rx: number, ry: number, o?: ShapeOptions & { power?: number }) {
    const [x, y] = this.map(cx, cy);
    if (rx * K < 0.75) return;
    this.g.ellipse(m, x, y, Math.max(1.1, rx * K), Math.max(1.1, ry * K), { ...this.back(o), ...(o?.power ? { power: o.power } : {}) });
  }
  poly(m: Material, pts: Pt[], o?: ShapeOptions) { this.g.poly(m, pts.map(([x, y]) => this.map(x, y)), this.back(o)); }
  stroke(m: Material, pts: Pt[], w0: number, w1 = w0, o?: ShapeOptions) {
    this.g.stroke(m, pts.map(([x, y]) => this.map(x, y)), Math.max(1.15, w0 * K), Math.max(1, w1 * K), this.back(o));
  }
  dot() { /* detalhe fino do retrato: não cabe nesta escala */ }
  stencil() { /* idem */ }
  darken() { /* idem */ }
  smallGem(x: number, y: number, c: RGB, r: number) {
    if (r < 2) return;
    const [a, b] = this.map(x, y);
    this.g.dot(a - 0.5, b - 0.5, c);
    if (r > 2) { this.g.dot(a - 0.5, b - 1.5, mix(c, C.white, 0.6)); this.g.dot(a + 0.5, b - 0.5, mix(c, C.dark, 0.35)); }
  }
  smallFace(f: Face) {
    const [ex, ey] = this.map(64, 56).map(Math.floor) as Pt;
    const s = f.skin.ramp;
    const { p, g } = this;
    const look = p.look;
    for (const side of [-1, 1]) {
      const x0 = ex + (side < 0 ? -5 : 2);
      for (let i = 0; i < 4; i++) {
        const inner = side < 0 ? i === 3 : i === 0;
        const outer = side < 0 ? i === 0 : i === 3;
        g.dot(x0 + i, ey - 3 + (p.angry ? (inner ? 1 : outer ? -1 : 0) : inner && f.browTilt > 0.25 ? 1 : 0), f.brow);
      }
      if (p.blink) { for (let i = 0; i < 3; i++) g.dot(x0 + i + (side < 0 ? 1 : 0), ey, s[1] as RGB); continue; }
      const e = x0 + (side < 0 ? 1 : 0);
      const iris = Math.max(0, Math.min(2, 1 + look));
      for (let i = 0; i < 3; i++) {
        g.dot(e + i, ey - 1, C.dark);
        g.dot(e + i, ey, i === iris ? (f.glow ? hex('#e8fbff') : mix(f.iris, C.dark, 0.25)) : mix(C.white, s[4] as RGB, f.glow ? 0 : 0.25));
        if (f.eye === 'wide') g.dot(e + i, ey + 1, i === iris ? f.iris : mix(C.white, s[4] as RGB, 0.4));
      }
    }
    g.dot(ex, ey + 3, s[5] as RGB); g.dot(ex - 1, ey + 4, s[3] as RGB); g.dot(ex, ey + 4, s[2] as RGB); g.dot(ex + 1, ey + 4, s[2] as RGB);
    const my = ey + 7;
    const wide = f.feminine ? 2 : 3;
    for (let x = -wide + 1; x <= wide - 1; x++) {
      g.dot(ex + x, my, p.mouth ? hex('#3a0f18') : mix(f.lips, C.dark, 0.45));
      if (p.mouth === 2) g.dot(ex + x, my + 1, hex('#3a0f18'));
      if (f.feminine && !p.mouth) g.dot(ex + x, my, f.lips);
    }
  }
}

// ─── Vista de costas, para quem senta do lado de cá da mesa ─────────────────

const hood = (m: Material): Painter => (g) => g.poly(m, smooth(symmetric([[60, 7], [43, 13], [31, 33], [29, 60], [22, 86], [10, 106], [8, 140]], 64), 6), { bevel: 17, bump: folds(64, 0.3, 0.45) });
const hairBack = (g: Surface, m: Material, long = 80) => g.poly(m, smooth(symmetric([[54, 18], [40, 28], [38, 52], [40, long - 8], [52, long]], 64)), { bevel: 14, bump: strands(1.0, 0.5) });
const cape = (g: Surface, m: Material, w: number) => g.poly(m, smooth(symmetric([[52, 88], [38, 94], [64 - w, 108], [60 - w, 140]], 64), 6), { bevel: 16, bump: folds(64, 0.32, 0.5) });
const neck = (g: Surface, m: Material) => g.poly(m, [[54, 70], [74, 70], [76, 100], [52, 100]], { bevel: 8, shade: () => 0.55 });

const BACKS: Record<CharId, Painter> = {
  regente: (g) => {
    cape(g, MAT.crimson, 50);
    g.poly(MAT.fur, smooth(symmetric([[54, 86], [34, 96], [22, 108], [40, 118], [58, 121]], 64), 6), { bevel: 8 });
    hairBack(g, MAT.hairGray, 84);
    g.poly(MAT.gold, [[41, 36], [38, 14], [46, 23], [51, 9], [57, 21], [64, 4], [71, 21], [77, 9], [82, 23], [90, 14], [87, 36], [64, 40]], { bevel: 4 });
    for (const x of [38, 51, 64, 77, 90]) g.ellipse(MAT.gold, x, x === 64 ? 4 : x === 51 || x === 77 ? 9 : 14, 2.6, 2.6);
  },
  espia: (g) => { hood(MAT.deepBlue)(g); trim(g, MAT.violet, [[24, 104], [44, 112], [64, 115], [84, 112], [104, 104]], 4); },
  marechal: (g) => {
    cape(g, MAT.crimson, 48);
    for (const s of [-1, 1]) { g.ellipse(MAT.steel, 64 + s * 40, 106, 16, 12); g.stroke(MAT.gold, [[64 + s * 28, 101], [64 + s * 40, 95], [64 + s * 54, 104]], 2.5); }
    neck(g, MAT.skinTan);
    g.ellipse(MAT.skinTan, 64, 56, 21, 26);
    g.poly(MAT.hairBrown, smooth(symmetric([[54, 17], [43, 28], [42, 50], [48, 72], [58, 76]], 64)), { bevel: 12, bump: strands(1.2, 0.4) });
    g.stroke(MAT.darkLeather, [[92, 92], [44, 140]], 11);
    g.stroke(MAT.leather, [[104, 62], [96, 80]], 5);
    g.stroke(MAT.gold, [[86, 76], [106, 88]], 4.5);
    g.ellipse(MAT.gold, 106, 58, 4.5, 4.5);
  },
  mercador: (g) => {
    cape(g, MAT.emerald, 46);
    trim(g, MAT.gold, [[40, 98], [52, 104], [64, 106], [76, 104], [88, 98]], 3.5);
    hairBack(g, MAT.hairAuburn, 88);
    g.stroke(MAT.ivory, [[84, 26], [98, 12], [110, 12], [118, 22]], 9, 3);
    g.poly(MAT.emerald, smooth([[38, 36], [36, 24], [46, 12], [66, 8], [86, 13], [94, 25], [90, 36], [64, 40]]), { bevel: 12 });
    trim(g, MAT.gold, [[39, 36], [52, 40], [64, 41], [76, 40], [90, 36]], 4);
  },
  inquisidor: (g) => {
    cape(g, MAT.wine, 48);
    g.poly(MAT.ivory, smooth(symmetric([[64, 0], [54, 5], [43, 20], [37, 40], [36, 66], [28, 90], [24, 106], [48, 114]], 64), 6), { bevel: 14, bump: folds(64, 0.4, 0.3) });
    trim(g, MAT.gold, [[64, 20], [64, 100]], 3.5);
    trim(g, MAT.gold, [[50, 48], [78, 48]], 3.5);
  },
  assassino: (g) => {
    hood(MAT.coal)(g);
    for (const s of [-1, 1]) {
      g.stroke(MAT.steel, [[64 - s * 6, 122], [64 + s * 30, 92]], 4, 5);
      g.stroke(MAT.leather, [[64 + s * 33, 90], [64 + s * 42, 82]], 5);
      g.stroke(MAT.steel, [[64 + s * 28, 86], [64 + s * 38, 96]], 3);
    }
    g.stroke(MAT.crimson, [[40, 90], [64, 97], [88, 90]], 7);
  },
  oracula: (g) => {
    cape(g, MAT.night, 40);
    g.poly(MAT.hairSilver, smooth(symmetric([[52, 16], [35, 28], [32, 54], [28, 84], [24, 114], [38, 124], [54, 123]], 64), 6), { bevel: 14, bump: (x, y) => [Math.sin(x * 0.7 + Math.sin(y * 0.12) * 2.4) * 0.55, 0] });
    g.stroke(MAT.silver, [[36, 42], [50, 47], [64, 48], [78, 47], [92, 42]], 2.8);
    gem(g, 64, 48, C.cyan, 3);
  },
  diplomata: (g) => {
    cape(g, MAT.royal, 44);
    trim(g, MAT.silver, [[64, 104], [64, 124]], 3);
    for (const s of [-1, 1]) g.ellipse(MAT.silver, 64 + s * 40, 105, 10, 6);
    neck(g, MAT.skinFair);
    for (let i = -4; i <= 4; i++) g.ellipse(MAT.ivory, 64 + i * 4.4, 94 - Math.abs(i) * 0.8, 4, 7);
    hairBack(g, MAT.hairBlond, 80);
    g.stroke(MAT.royal, [[56, 74], [72, 74]], 5);
  },
};

// ─── Braços e objetos ───────────────────────────────────────────────────────

const SLEEVE: Record<CharId, { arm: Material; cuff: Material; hand: Material }> = {
  regente: { arm: MAT.crimson, cuff: MAT.fur, hand: MAT.skinFair },
  espia: { arm: MAT.deepBlue, cuff: MAT.violet, hand: MAT.black },
  marechal: { arm: MAT.darkSteel, cuff: MAT.steel, hand: MAT.darkLeather },
  mercador: { arm: MAT.emerald, cuff: MAT.gold, hand: MAT.skinFair },
  inquisidor: { arm: MAT.wine, cuff: MAT.ivory, hand: MAT.skinAsh },
  assassino: { arm: MAT.coal, cuff: MAT.leather, hand: MAT.black },
  oracula: { arm: MAT.night, cuff: MAT.silver, hand: MAT.skinPale },
  diplomata: { arm: MAT.royal, cuff: MAT.ivory, hand: MAT.skinFair },
};

const arm = (g: GBuffer, id: CharId, p: Pose, side: -1 | 1, hand: Pt) => {
  const s = SLEEVE[id];
  const sx = 32 + p.dx + side * 14.5;
  const sy = 50 + p.dy;
  const [hx, hy] = [hand[0] + p.dx, hand[1] + p.dy * 0.5];
  // Cotovelo abre para fora quando a mão está perto do corpo.
  const reach = Math.min(1, Math.hypot(hx - sx, hy - sy) / 24);
  const elbow: Pt = [(sx + hx) / 2 + side * (1 - reach) * 9 + side * 1.5, (sy + hy) / 2 + (1 - reach) * 4 + 1];
  g.stroke(s.arm, [[sx, sy], elbow, [hx, hy]], 8.5, 6.5, { bump: (x, y) => [0, Math.sin((x + y) * 1.1) * 0.25] });
  const dx = hx - elbow[0];
  const dy = hy - elbow[1];
  const l = Math.hypot(dx, dy) || 1;
  const at = (d: number): Pt => [hx + (dx / l) * d, hy + (dy / l) * d];
  g.stroke(s.cuff, [at(-1), at(0.8)], 6.4);
  g.ellipse(s.hand, ...at(3.2), 2.9, 2.7);
  return at(3.4);
};

const card = (g: GBuffer, x: number, y: number) => {
  g.poly(MAT.gold, [[x - 5, y - 8], [x + 5, y - 8], [x + 5, y + 7], [x - 5, y + 7]], { bevel: 1.2 });
  g.poly(MAT.card, [[x - 4, y - 7], [x + 4, y - 7], [x + 4, y + 6], [x - 4, y + 6]], { bevel: 1 });
  for (const [dx, dy] of [[0, -4], [-1, -3], [0, -3], [1, -3], [-2, -2], [-1, -2], [0, -2], [1, -2], [2, -2], [-1, -1], [0, -1], [1, -1], [0, 0], [0, 2], [-1, 3], [1, 3]] as const) g.dot(x + dx, y + dy + 0.5, C.goldLight);
};

const orb = (g: GBuffer, x: number, y: number, pulse: number) => {
  for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
    const d = Math.hypot(dx, dy);
    if (d <= 4.4) g.dot(x + dx, y + dy, mix(mix(hex('#dff6ff'), hex('#3b49a8'), Math.min(1, Math.hypot(dx + 1.5, dy + 1.5) / 5)), C.cyan, pulse * 0.25));
  }
  if (pulse > 0.5) for (const [dx, dy] of [[0, -7], [6, -3], [-6, -3], [5, 5], [-5, 5]] as const) g.dot(x + dx, y + dy, C.cyan);
};

const handsApart = (L: Pt, R: Pt) => Math.hypot(L[0] - R[0], L[1] - R[1]) > 31 || Math.abs(L[1] - R[1]) > 6;

const propFor = (g: GBuffer, id: CharId, p: Pose, L: Pt, R: Pt) => {
  switch (id) {
    case 'regente': {
      const [x, y] = R;
      g.stroke(MAT.gold, [[x, Math.min(79, y + 12)], [x + 1, y - 17]], 2.2);
      g.ellipse(MAT.gold, x + 1, y - 19, 3.4, 3.4);
      g.dot(x + 0.5, y - 20, C.red); g.dot(x + 1.5, y - 20, C.red); g.dot(x + 0.5, y - 19, hex('#7e1f26'));
      g.ellipse(SLEEVE.regente.hand, x, y, 2.8, 2.5);
      break;
    }
    case 'inquisidor': {
      // Com os braços abertos o livro fica numa das mãos, longe do rosto.
      const apart = handsApart(L, R);
      const [x, y] = apart ? [L[0], L[1] - 4] : [(L[0] + R[0]) / 2, Math.min(L[1], R[1]) - 2];
      if (p.prop) {
        g.poly(MAT.parchment, [[x - 10, y - 5], [x, y - 3], [x, y + 6], [x - 10, y + 4]], { bevel: 1.5 });
        g.poly(MAT.parchment, [[x + 10, y - 5], [x, y - 3], [x, y + 6], [x + 10, y + 4]], { bevel: 1.5 });
        if (p.prop > 1) g.poly(MAT.ivory, [[x, y - 3], [x + (p.prop - 3) * 5, y - 10], [x + (p.prop - 3) * 5, y - 2], [x, y + 6]], { bevel: 1 });
        for (const dy of [-1, 1, 3]) for (let i = 2; i < 9; i++) if (i % 4) { g.dot(x - i, y + dy - 1, C.brown); g.dot(x + i, y + dy - 1, C.brown); }
      } else {
        g.poly(MAT.wine, [[x - 6, y - 6], [x + 6, y - 6], [x + 6, y + 8], [x - 6, y + 8]], { bevel: 2 });
        for (const [dx, dy] of [[0, -3], [0, -2], [0, -1], [0, 0], [0, 1], [0, 2], [-1, -1], [1, -1], [-2, -1], [2, -1]] as const) g.dot(x + dx, y + dy + 1, C.gold);
      }
      break;
    }
    case 'assassino': {
      if (p.prop === 9) break;
      const a = -Math.PI / 2 + 0.35 + p.prop * (Math.PI / 2);
      const [x, y] = R;
      const v: Pt = [Math.cos(a), Math.sin(a)];
      g.stroke(MAT.silver, [[x + v[0] * 2, y + v[1] * 2], [x + v[0] * 14, y + v[1] * 14]], 3, 1);
      g.stroke(MAT.steel, [[x + v[0] * 2 - v[1] * 3, y + v[1] * 2 + v[0] * 3], [x + v[0] * 2 + v[1] * 3, y + v[1] * 2 - v[0] * 3]], 1.6);
      g.ellipse(SLEEVE.assassino.hand, x, y, 2.8, 2.6);
      break;
    }
    case 'oracula':
      if (handsApart(L, R)) orb(g, L[0], L[1] - 8, 0.6);
      else orb(g, (L[0] + R[0]) / 2, Math.min(L[1], R[1]) - 5 - p.prop * 0.5, p.prop / 4);
      break;
    case 'diplomata': {
      const [x, y] = L;
      g.ellipse(MAT.silver, x, y - 7, 3.6, 4);
      for (let i = -2; i <= 2; i++) g.dot(x + i, y - 10, hex('#7b1e34'));
      g.stroke(MAT.silver, [[x, y - 4], [x, y + 2]], 1.5);
      g.ellipse(SLEEVE.diplomata.hand, x, y, 2.8, 2.4);
      break;
    }
    case 'mercador': {
      if (p.prop) {
        const y = R[1] - 4 - p.prop;
        const thin = p.prop % 3 === 1 ? 1.2 : 3;
        g.ellipse(MAT.gold, R[0], y, thin, 3.2);
        g.dot(R[0], y - 1, C.goldLight);
      }
      g.ellipse(MAT.leather, L[0] - 2, L[1] + 5, 6, 6.5, { bump: (x) => [Math.sin(x * 1.4) * 0.4, 0] });
      g.stroke(MAT.gold, [[L[0] - 5, L[1]], [L[0] + 1, L[1]]], 2);
      break;
    }
    default:
  }
};

const POSES: Record<Anim, (id: CharId, i: number) => Partial<Pose>> = {
  idle: (_id, i) => {
    const b = [0, 0, 1, 1, 1, 0][i] as number;
    return { hy: b, dy: 0, l: [21, 66 + b], r: [43, 66 + b], blink: i === 4, prop: 0 };
  },
  talk: (_id, i) => ({ mouth: ([1, 2, 1, 0] as const)[i] as Pose['mouth'], hy: i % 2 ? -1 : 0, r: ([[44, 60], [47, 54], [48, 53], [46, 58]] as Pt[])[i] as Pt }),
  accuse: (_id, i) => ([
    { dx: -1, hx: -1, angry: true, r: [44, 50] as Pt },
    { dx: 1, hx: 3, hy: 0, angry: true, mouth: 2, r: [57, 45] as Pt },
    { dx: 2, hx: 3, hy: 1, angry: true, mouth: 2, r: [58, 45] as Pt },
    { dx: 1, hx: 3, hy: 0, angry: true, mouth: 1, r: [58, 46] as Pt },
  ] as Partial<Pose>[])[i] as Partial<Pose>,
  cheer: (_id, i) => ({ dy: [2, -1, -2, 0][i] as number, mouth: 2, l: [[16, 50], [9, 34], [8, 31], [10, 35]][i] as Pt, r: [[48, 50], [55, 34], [56, 31], [54, 35]][i] as Pt }),
  defeat: (_id, i) => ({ dy: [1, 3, 6, 7][i] as number, hy: [1, 3, 5, 6][i] as number, blink: i > 0, mouth: i === 0 ? 1 : 0, l: [23, 64 - i * 1.5] as Pt, r: [41, 64 - i * 1.5] as Pt, prop: 9 }),
  reveal: (_id, i) => ({ hx: -1, look: 1, r: [[43, 62], [48, 54], [50, 46], [50, 45]][i] as Pt, card: i === 0 ? 0 : 1, prop: 9 }),
  gesture: (id, i) => {
    switch (id) {
      case 'regente': return { l: [[21, 60], [15, 40], [15, 27], [16, 25], [15, 27], [18, 46]][i] as Pt, hx: i > 1 && i < 5 ? (i % 2 ? 1 : 0) : 0, blink: i === 3 };
      case 'espia': return { look: [-1, -1, 0, 1, 1, 0][i] as number, hx: [-2, -3, -1, 2, 3, 1][i] as number, l: [[21, 60], [25, 48], [27, 45], [27, 45], [25, 50], [21, 60]][i] as Pt };
      case 'marechal': return { r: [[45, 52], [48, 38], [48, 34], [44, 66], [44, 68], [43, 66]][i] as Pt, dy: [0, 0, -1, 2, 1, 0][i] as number, angry: true, mouth: i === 3 || i === 4 ? 2 : 0 };
      case 'mercador': return { r: [44, [62, 58, 57, 58, 60, 63][i] as number], prop: [3, 13, 20, 22, 14, 4][i] as number, hy: i > 0 && i < 5 ? -1 : 0, look: i > 0 && i < 5 ? 1 : 0 };
      case 'inquisidor': return { prop: [1, 1, 2, 3, 4, 1][i] as number, l: [22, 62], r: [42, 62], hy: 2, look: i > 3 ? 1 : 0 };
      case 'assassino': return { prop: [0, 1, 2, 3, 0, 9][i] as number, r: [[44, 58], [45, 55], [45, 55], [45, 56], [42, 60], [37, 62]][i] as Pt };
      case 'oracula': return { prop: [1, 2, 3, 4, 3, 2][i] as number, l: [[20, 65], [19, 63], [19, 61], [19, 60], [19, 62], [20, 65]][i] as Pt, r: [[44, 65], [45, 63], [45, 61], [45, 60], [45, 62], [44, 65]][i] as Pt, blink: i > 1 && i < 5 };
      case 'diplomata': return { dy: [0, 2, 4, 5, 3, 1][i] as number, hy: [0, 3, 6, 6, 4, 1][i] as number, blink: i > 1 && i < 5, r: [[43, 60], [40, 56], [36, 55], [36, 55], [40, 57], [43, 63]][i] as Pt, l: [[18, 60], [13, 54], [9, 51], [9, 51], [13, 55], [18, 62]][i] as Pt };
    }
  },
};

export const paintSprite = (id: CharId, anim: Anim, i: number, back: boolean): Bitmap => {
  const p: Pose = { ...REST, ...POSES[anim](id, i) };
  const g = new GBuffer(SPRITE_W, SPRITE_H);
  const surface = new SpriteSurface(g, p);
  if (back) {
    // De costas os braços ficam do outro lado do corpo.
    const L = arm(g, id, p, -1, p.l);
    const R = arm(g, id, p, 1, p.r);
    if (p.card) card(g, R[0], R[1] - 8);
    else if (id !== 'inquisidor' && id !== 'oracula') propFor(g, id, p, L, R);
    BACKS[id](surface);
  } else {
    PAINTERS[id](surface);
    const L = arm(g, id, p, -1, p.l);
    const R = arm(g, id, p, 1, p.r);
    if (p.card) card(g, R[0], R[1] - 8);
    else if (p.prop !== 9 || id === 'assassino') propFor(g, id, p, L, R);
  }
  return g.render({
    ambient: 0.24,
    lights: back ? [{ dir: [-0.5, -0.8, 0.5], power: 0.62 }] : [{ dir: [-0.6, -0.55, 0.6], power: 0.78 }],
    rim: { dir: [1, -0.3], color: RIM[id], power: 0.45 },
    outline: INK,
    inner: 1.2,
  });
};

/** Uma folha por personagem: 32 quadros de frente e 32 de costas, em grade de 8 colunas. */
export const paintSheet = (id: CharId): Bitmap => {
  const cols = 8;
  const rows = Math.ceil(FRAMES / cols);
  const sheet = new Bitmap(SPRITE_W * cols, SPRITE_H * rows * 2);
  [false, true].forEach((back, b) => {
    let n = 0;
    for (const anim of Object.keys(ANIMS) as Anim[]) for (let i = 0; i < ANIMS[anim]; i++, n++) {
      sheet.paste(paintSprite(id, anim, i, back), (n % cols) * SPRITE_W, (Math.floor(n / cols) + b * rows) * SPRITE_H);
    }
  });
  return sheet;
};
export { CHARS };
