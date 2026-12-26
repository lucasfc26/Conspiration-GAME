import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { PNG } from 'pngjs';
import { mix, type RGB } from './color.ts';

export class Bitmap {
  readonly w: number;
  readonly h: number;
  readonly data: Uint8Array;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.data = new Uint8Array(w * h * 4);
  }
  private index(x: number, y: number) { return (y * this.w + x) * 4; }
  inside(x: number, y: number) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  set(x: number, y: number, c: RGB, a = 255) {
    if (!this.inside(x, y)) return;
    this.data.set([Math.round(c[0]), Math.round(c[1]), Math.round(c[2]), a], this.index(x, y));
  }
  alpha(x: number, y: number) { return this.inside(x, y) ? (this.data[this.index(x, y) + 3] as number) : 0; }
  get(x: number, y: number): RGB { const i = this.index(x, y); return [this.data[i], this.data[i + 1], this.data[i + 2]] as RGB; }
  blend(x: number, y: number, c: RGB, t: number) { if (this.alpha(x, y)) this.set(x, y, mix(this.get(x, y), c, t), this.alpha(x, y)); else this.set(x, y, c, Math.round(t * 255)); }
  rect(x: number, y: number, w: number, h: number, c: RGB, a = 255) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c, a); }
  paste(src: Bitmap, dx: number, dy: number, crop: { x: number; y: number; w: number; h: number } = { x: 0, y: 0, w: src.w, h: src.h }, flip = false) {
    for (let y = 0; y < crop.h; y++) for (let x = 0; x < crop.w; x++) {
      const sx = crop.x + (flip ? crop.w - 1 - x : x);
      const a = src.alpha(sx, crop.y + y);
      if (a === 255) this.set(dx + x, dy + y, src.get(sx, crop.y + y));
      else if (a > 0) this.blend(dx + x, dy + y, src.get(sx, crop.y + y), a / 255);
    }
  }
  outline(c: RGB) {
    const edge: [number, number][] = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.alpha(x, y)) continue;
      if (this.alpha(x + 1, y) || this.alpha(x - 1, y) || this.alpha(x, y + 1) || this.alpha(x, y - 1)) edge.push([x, y]);
    }
    for (const [x, y] of edge) this.set(x, y, c);
  }
  scaled(k: number): Bitmap {
    const out = new Bitmap(this.w * k, this.h * k);
    for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) {
      const sx = Math.floor(x / k);
      const sy = Math.floor(y / k);
      out.set(x, y, this.get(sx, sy), this.alpha(sx, sy));
    }
    return out;
  }
  save(path: string) {
    const png = new PNG({ width: this.w, height: this.h });
    png.data = Buffer.from(this.data);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, PNG.sync.write(png, { deflateLevel: 9 }));
  }
}
