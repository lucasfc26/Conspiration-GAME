import { mix, type RGB } from './color.ts';
import { Bitmap } from './bitmap.ts';

export type Pt = [number, number];
export interface Material { ramp: RGB[]; spec?: number; dither?: number; ambient?: number }
export interface Light { dir: [number, number, number]; power: number }
export interface PointLight { x: number; y: number; z: number; radius: number; power: number; color: RGB }
export interface ShapeOptions {
  /** Raio do arredondamento da borda, em pixels. */
  bevel?: number;
  /** Quanto o volume é achatado: 0 = plano, 1 = redondo. */
  round?: number;
  /** Inclinação fixa somada à normal. */
  tilt?: Pt;
  /** Dobras, veios e relevos: altera a normal por pixel. */
  bump?: (x: number, y: number) => Pt;
  /** Multiplicador de luz por pixel (sombra projetada, desgaste). */
  shade?: (x: number, y: number) => number;
  clip?: (x: number, y: number) => boolean;
  /** Formas do mesmo grupo não ganham contorno entre si. */
  group?: number;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.47);
const norm = (x: number, y: number, z: number): [number, number, number] => {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};

/** Curva fechada suave (Catmull-Rom) passando pelos pontos. */
export const smooth = (pts: Pt[], steps = 8): Pt[] => {
  const n = pts.length;
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [pts[(i + n - 1) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]] as [Pt, Pt, Pt, Pt];
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  return out;
};

export const mirror = (pts: Pt[], cx: number): Pt[] => pts.map(([x, y]) => [2 * cx - x, y] as Pt).reverse();
/** Fecha um contorno simétrico a partir da metade esquerda, de cima para baixo. */
export const symmetric = (left: Pt[], cx: number): Pt[] => [...left, ...mirror(left, cx)];

/**
 * Buffer de geometria: cada forma grava material e normal; a luz é calculada de uma vez no fim
 * e quantizada na rampa do material. Isso mantém iluminação e paleta coerentes em todos os sprites.
 */
export class GBuffer {
  readonly w: number;
  readonly h: number;
  private readonly mat: (Material | null)[];
  private readonly nx: Float32Array;
  private readonly ny: Float32Array;
  private readonly nz: Float32Array;
  private readonly lum: Float32Array;
  private readonly group: Int32Array;
  private readonly flat: (RGB | null)[];
  private nextGroup = 1;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    const n = w * h;
    this.mat = Array<Material | null>(n).fill(null);
    this.nx = new Float32Array(n);
    this.ny = new Float32Array(n);
    this.nz = new Float32Array(n).fill(1);
    this.lum = new Float32Array(n).fill(1);
    this.group = new Int32Array(n);
    this.flat = Array<RGB | null>(n).fill(null);
  }

  newGroup() { return this.nextGroup++; }

  private put(x: number, y: number, m: Material, nx: number, ny: number, o: ShapeOptions, group: number) {
    if (o.clip && !o.clip(x, y)) return;
    const i = y * this.w + x;
    const b = o.bump?.(x, y) ?? [0, 0];
    const ax = nx + b[0] + (o.tilt?.[0] ?? 0);
    const ay = ny + b[1] + (o.tilt?.[1] ?? 0);
    const flatZ = Math.sqrt(Math.max(0.08, 1 - nx * nx - ny * ny));
    const v = norm(ax, ay, flatZ);
    this.mat[i] = m;
    this.nx[i] = v[0]; this.ny[i] = v[1]; this.nz[i] = v[2];
    this.lum[i] = o.shade?.(x, y) ?? 1;
    this.group[i] = group;
    this.flat[i] = null;
  }

  ellipse(m: Material, cx: number, cy: number, rx: number, ry: number, o: ShapeOptions & { power?: number } = {}) {
    const g = o.group ?? this.nextGroup++;
    const p = o.power ?? 2;
    const round = o.round ?? 0.95;
    for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(this.h - 1, Math.ceil(cy + ry)); y++) {
      for (let x = Math.max(0, Math.floor(cx - rx)); x <= Math.min(this.w - 1, Math.ceil(cx + rx)); x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (Math.abs(dx) ** p + Math.abs(dy) ** p <= 1) this.put(x, y, m, dx * round, dy * round, o, g);
      }
    }
  }

  poly(m: Material, pts: Pt[], o: ShapeOptions = {}) {
    const g = o.group ?? this.nextGroup++;
    const bevel = o.bevel ?? 4;
    const round = o.round ?? 0.9;
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(this.h - 1, Math.ceil(Math.max(...ys))); y++) {
      for (let x = Math.max(0, Math.floor(Math.min(...xs))); x <= Math.min(this.w - 1, Math.ceil(Math.max(...xs))); x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        let inside = false;
        let best = Infinity;
        let bx = 0;
        let by = 0;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [x1, y1] = pts[i] as Pt;
          const [x2, y2] = pts[j] as Pt;
          if (y1 > py !== y2 > py && px < ((x2 - x1) * (py - y1)) / (y2 - y1) + x1) inside = !inside;
          const ex = x2 - x1;
          const ey = y2 - y1;
          const t = Math.max(0, Math.min(1, ((px - x1) * ex + (py - y1) * ey) / (ex * ex + ey * ey || 1)));
          const qx = x1 + ex * t - px;
          const qy = y1 + ey * t - py;
          const d = qx * qx + qy * qy;
          if (d < best) { best = d; bx = qx; by = qy; }
        }
        if (!inside) continue;
        const d = Math.sqrt(best);
        const k = d < bevel && d > 0 ? ((1 - d / bevel) * round) / d : 0;
        this.put(x, y, m, bx * k, by * k, o, g);
      }
    }
  }

  /** Traço com volume cilíndrico. A largura pode variar do início ao fim. */
  stroke(m: Material, pts: Pt[], w0: number, w1 = w0, o: ShapeOptions = {}) {
    const g = o.group ?? this.nextGroup++;
    const round = o.round ?? 0.9;
    const seg = pts.slice(1).map((p, i) => ({ a: pts[i] as Pt, b: p, len: Math.hypot(p[0] - (pts[i] as Pt)[0], p[1] - (pts[i] as Pt)[1]) }));
    const total = seg.reduce((s, v) => s + v.len, 0) || 1;
    const pad = Math.max(w0, w1) / 2 + 1;
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    for (let y = Math.max(0, Math.floor(Math.min(...ys) - pad)); y <= Math.min(this.h - 1, Math.ceil(Math.max(...ys) + pad)); y++) {
      for (let x = Math.max(0, Math.floor(Math.min(...xs) - pad)); x <= Math.min(this.w - 1, Math.ceil(Math.max(...xs) + pad)); x++) {
        let best = Infinity;
        let hit: Pt | null = null;
        let run = 0;
        for (const { a, b, len } of seg) {
          const ex = b[0] - a[0];
          const ey = b[1] - a[1];
          const t = Math.max(0, Math.min(1, ((x + 0.5 - a[0]) * ex + (y + 0.5 - a[1]) * ey) / (len * len || 1)));
          const dx = x + 0.5 - (a[0] + ex * t);
          const dy = y + 0.5 - (a[1] + ey * t);
          const r = (w0 + ((w1 - w0) * (run + t * len)) / total) / 2;
          const d = Math.hypot(dx, dy) / Math.max(0.35, r);
          if (d <= 1 && d < best) { best = d; hit = [(dx / r) * round, (dy / r) * round]; }
          run += len;
        }
        if (hit) this.put(x, y, m, hit[0], hit[1], o, g);
      }
    }
  }

  /** Cor direta, sem iluminação: olhos, brilhos, pedras. */
  dot(x: number, y: number, c: RGB, onlyOver = false) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
    const i = iy * this.w + ix;
    if (onlyOver && !this.mat[i]) return;
    this.flat[i] = c;
    if (!this.mat[i]) { this.mat[i] = { ramp: [c] }; this.group[i] = this.nextGroup; }
  }

  /** Desenho por estêncil: cada caractere é um pixel. Ponto e espaço são transparentes. */
  stencil(x: number, y: number, rows: string[], colors: Record<string, RGB>, flip = false) {
    rows.forEach((row, dy) => [...row].forEach((ch, dx) => {
      const c = colors[ch];
      if (c) this.dot(x + (flip ? row.length - 1 - dx : dx), y + dy, c);
    }));
  }

  darken(test: (x: number, y: number) => number) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const i = y * this.w + x;
      if (this.mat[i]) this.lum[i] = (this.lum[i] as number) * test(x, y);
    }
  }

  render(o: { lights: Light[]; points?: PointLight[]; ambient: number; rim?: { dir: Pt; color: RGB; power: number }; outline?: RGB | null; inner?: number }): Bitmap {
    const out = new Bitmap(this.w, this.h);
    const lights = o.lights.map((l) => ({ d: norm(...l.dir), p: l.power }));
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.mat[y * this.w + x] ? (this.group[y * this.w + x] as number) : 0);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const i = y * this.w + x;
      const m = this.mat[i];
      if (!m) continue;
      const f = this.flat[i];
      if (f) { out.set(x, y, f); continue; }
      const nx = this.nx[i] as number;
      const ny = this.ny[i] as number;
      const nz = this.nz[i] as number;
      let light = o.ambient + (m.ambient ?? 0);
      let spec = 0;
      let tint: RGB | null = null;
      let tintPower = 0;
      for (const l of lights) {
        const d = nx * l.d[0] + ny * l.d[1] + nz * l.d[2];
        if (d > 0) light += d * l.p;
        if (m.spec) {
          const h = norm(l.d[0], l.d[1], l.d[2] + 1);
          spec += Math.max(0, nx * h[0] + ny * h[1] + nz * h[2]) ** 14 * m.spec * l.p;
        }
      }
      for (const p of o.points ?? []) {
        const dx = p.x - x;
        const dy = p.y - y;
        const dist = Math.hypot(dx, dy, p.z);
        if (dist > p.radius) continue;
        const fall = (1 - dist / p.radius) ** 2;
        const d = Math.max(0, (nx * dx + ny * dy + nz * p.z) / dist) * 0.75 + 0.25;
        const a = d * fall * p.power;
        light += a;
        if (m.spec) spec += a * m.spec * 0.4;
        if (a > tintPower) { tintPower = a; tint = p.color; }
      }
      const occ = this.lum[i] as number;
      const top = m.ramp.length - 1;
      const dither = (BAYER[(y & 3) * 4 + (x & 3)] as number) * (m.dither ?? 0.55);
      let level = (light * occ + spec * occ) * 5.2 + dither;
      let c: RGB;
      // Contorno interno: onde outra forma passa na frente, o tom cai.
      const g = this.group[i];
      if (o.inner && (at(x, y + 1) > (g as number) || at(x + 1, y) > (g as number) || at(x - 1, y) > (g as number))) level -= o.inner;
      c = m.ramp[Math.max(0, Math.min(top, Math.round(level)))] as RGB;
      if (tint && tintPower > 0.05) c = mix(c, [Math.min(255, c[0] * 1.25 * (tint[0] / 200)), Math.min(255, c[1] * 1.25 * (tint[1] / 200)), Math.min(255, c[2] * 1.25 * (tint[2] / 200))], Math.min(0.55, tintPower * 0.6));
      if (o.rim) {
        const edge = at(x + Math.sign(o.rim.dir[0]), y) === 0 || at(x, y + Math.sign(o.rim.dir[1] || -1)) === 0;
        const facing = nx * o.rim.dir[0] + ny * o.rim.dir[1];
        if (edge && facing > 0.25) c = mix(c, o.rim.color, o.rim.power);
      }
      out.set(x, y, c);
    }
    if (o.outline) out.outline(o.outline);
    return out;
  }
}
