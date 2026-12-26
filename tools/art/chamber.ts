import { hex, mix, ramp, type RGB } from './lib/color.ts';
import { Bitmap } from './lib/bitmap.ts';
import { GBuffer, smooth, symmetric, type Material, type PointLight, type Pt } from './lib/gbuffer.ts';
import { C, INK, MAT } from './palette.ts';
import { CHARS, gem, type CharId } from './portraits.ts';
import { paintSigil } from './emblems.ts';

/** Câmara do Conselho Real. A mesa fica numa camada própria para que os personagens passem por trás dela. */
export const ROOM_W = 960;
export const ROOM_H = 640;
const CX = ROOM_W / 2;
const FLOOR = 150;
export const TABLE = { x: CX, y: 262, rx: 172, ry: 62, thick: 20, w: 368, h: 172 };

const WALL: Material = { ramp: ramp('#565068', { shadow: '#0b0a14', light: '#e8d2b0' }), dither: 0.5 };
const STONE: Material = { ramp: ramp('#605a70', { shadow: '#0c0b16', light: '#f0dcb8' }), dither: 0.5 };
const TILE: Material = { ramp: ramp('#464358', { shadow: '#09090f', light: '#d8c4a8' }), dither: 0.5 };
const CARPET: Material = { ramp: ramp('#7a2230', { shadow: '#14060f' }), dither: 0.6 };
const TABLEWOOD: Material = { ramp: ramp('#7a4a2c', { shadow: '#160a10', light: '#ffd79a' }), dither: 0.45, spec: 0.12 };
const DARKWOOD: Material = { ramp: ramp('#4f3022', { shadow: '#0f070c', light: '#ffcf8f' }), dither: 0.45 };

const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const WARM: RGB = [255, 176, 92];
const COLD: RGB = [120, 140, 255];
const GOLDEN: RGB = [255, 214, 120];

export const TORCHES: Pt[] = [[CX - 390, 66], [CX - 250, 66], [CX - 110, 66], [CX + 110, 66], [CX + 250, 66], [CX + 390, 66]];
export const FLOOR_CANDLES: Pt[] = [[CX - 292, 196], [CX + 292, 196], [CX - 372, 262], [CX + 372, 262]];
/** Velas sobre a mesa, relativas ao centro dela. */
export const TABLE_CANDLES: Pt[] = [[-34, -17], [36, -20], [2, -28]];
export const WINDOWS: number[] = [CX - 320, CX - 180, CX + 180, CX + 320];

const LIGHTS: PointLight[] = [
  ...TORCHES.map(([x, y]) => ({ x, y: y - 6, z: 26, radius: 150, power: 1.15, color: WARM })),
  ...FLOOR_CANDLES.map(([x, y]) => ({ x, y: y - 44, z: 30, radius: 120, power: 0.8, color: WARM })),
  { x: CX, y: 225, z: 84, radius: 290, power: 0.86, color: WARM },
  { x: CX, y: 60, z: 40, radius: 120, power: 0.95, color: GOLDEN },
  ...WINDOWS.map((x) => ({ x, y: 75, z: 34, radius: 90, power: 0.34, color: COLD })),
  ...WINDOWS.map((x) => ({ x: x + (x < CX ? 26 : -26), y: 205, z: 40, radius: 100, power: 0.3, color: COLD })),
];

const brick = (bw: number, bh: number) => {
  const cell = (x: number, y: number) => { const r = Math.floor(y / bh); const off = (r % 2) * (bw / 2) + hash(r, 3) * 6; const c = Math.floor((x + off) / bw); return { r, c, fx: (x + off) - c * bw, fy: y - r * bh }; };
  return {
    bump: (x: number, y: number): Pt => { const k = cell(x, y); return [k.fx < 1 ? 0.9 : k.fx > bw - 2 ? 0.5 : 0, k.fy < 1 ? -0.9 : k.fy > bh - 2 ? 0.6 : 0].map((v, i) => v + (hash(k.c + i, k.r) - 0.5) * 0.22) as Pt; },
    shade: (x: number, y: number) => { const k = cell(x, y); const mortar = k.fx < 1 || k.fy < 1 ? 0.45 : 1; const worn = hash(Math.floor(x / 2), Math.floor(y / 2)) > 0.965 ? 0.7 : 1; return mortar * worn * (0.78 + hash(k.c, k.r) * 0.36); },
  };
};

const paintWall = (g: GBuffer) => {
  const b = brick(30, 13);
  g.poly(WALL, [[0, 0], [ROOM_W, 0], [ROOM_W, FLOOR], [0, FLOOR]], { bevel: 1, bump: b.bump, shade: (x, y) => b.shade(x, y) * (0.55 + 0.45 * Math.min(1, y / 60)) });
  // Cornija e rodapé
  g.poly(STONE, [[0, FLOOR - 13], [ROOM_W, FLOOR - 13], [ROOM_W, FLOOR], [0, FLOOR]], { bevel: 5, shade: (x) => (x % 40 < 1 ? 0.5 : 0.9) });
  g.poly(STONE, [[0, 0], [ROOM_W, 0], [ROOM_W, 10], [0, 10]], { bevel: 4, shade: () => 0.55 });
};

const HORIZON = 18;
const paintFloor = (g: GBuffer) => {
  const cell = (x: number, y: number) => {
    const z = 5200 / (y - HORIZON);
    const u = ((x - CX) * z) / 40;
    const row = Math.floor(z / 3.1);
    const uu = u + (row % 2) * 13;
    return { row, col: Math.floor(uu / 26), fu: uu / 26 - Math.floor(uu / 26), fv: z / 3.1 - row, px: 40 / z / 26, pv: 5200 / (y - HORIZON) ** 2 / 3.1 };
  };
  g.poly(TILE, [[0, FLOOR], [ROOM_W, FLOOR], [ROOM_W, ROOM_H], [0, ROOM_H]], {
    bevel: 1, tilt: [0, -0.25],
    bump: (x, y) => { const k = cell(x, y); return [(hash(k.col, k.row) - 0.5) * 0.35, (hash(k.row, k.col) - 0.5) * 0.35]; },
    shade: (x, y) => {
      const k = cell(x, y);
      const seam = k.fu < k.px * 1.1 || k.fv < k.pv * 1.1;
      const wallShadow = Math.min(1, 0.45 + (y - FLOOR) / 26);
      const crack = hash(k.col * 3, k.row * 7) > 0.86 && Math.abs(k.fu - 0.5 - Math.sin(k.fv * 9) * 0.12) < k.px * 0.9;
      return (seam ? 0.35 : crack ? 0.5 : 0.78 + hash(k.col, k.row) * 0.34) * wallShadow;
    },
  });
  // Tapete do trono até a frente
  const edge = (y: number, w: number) => (w * (y - HORIZON)) / 100;
  const strip = (w: number, m: Material, shade: (x: number, y: number) => number) =>
    g.poly(m, [[CX - edge(158, w), 158], [CX + edge(158, w), 158], [CX + edge(ROOM_H, w), ROOM_H], [CX - edge(ROOM_H, w), ROOM_H]], { bevel: 1, tilt: [0, -0.25], shade });
  strip(36, MAT.gold, (x, y) => 0.7 + ((x + y) % 2) * 0.1);
  strip(33, CARPET, (x, y) => { const u = ((x - CX) / (y - HORIZON)) * 100; const v = 5200 / (y - HORIZON); return Math.abs(Math.abs(u) - 26) < 1.3 ? 1.55 : (Math.abs(((v * 1.4) % 9) - 4.5) + Math.abs(u) * 0.35) % 9 < 1 ? 1.35 : 0.92; });
};

const paintWindow = (g: GBuffer, x: number, i: number) => {
  const arch = (r: number, top: number, bottom: number): Pt[] => smooth([[x - r, bottom], [x - r, top + r * 1.1], [x - r * 0.72, top + r * 0.42], [x, top - r * 0.12], [x + r * 0.72, top + r * 0.42], [x + r, top + r * 1.1], [x + r, bottom]], 6).concat([[x - r, bottom]]);
  g.poly(STONE, arch(29, 20, 126), { bevel: 6 });
  const inner = arch(22, 27, 120);
  g.poly(MAT.coal, inner, { bevel: 1 });
  const inside = (px: number, py: number) => { let c = false; for (let a = 0, b = inner.length - 1; a < inner.length; b = a++) { const [x1, y1] = inner[a] as Pt; const [x2, y2] = inner[b] as Pt; if (y1 > py !== y2 > py && px < ((x2 - x1) * (py - y1)) / (y2 - y1) + x1) c = !c; } return c; };
  const palettes = [['#2a4a8f', '#5b3f9c', '#7a2f4c'], ['#24568a', '#3f3a8c', '#8a6a2c'], ['#3a3a94', '#7a2f5c', '#2a5a80'], ['#5b3f9c', '#2a4a8f', '#7a5a2c']] as const;
  const pal = palettes[i] as readonly string[];
  for (let py = 24; py < 121; py++) for (let px = x - 23; px <= x + 23; px++) {
    if (!inside(px + 0.5, py + 0.5)) continue;
    const dx = px - x;
    const rose = Math.hypot(dx, py - 52);
    const sector = Math.floor(((Math.atan2(py - 52, dx) + Math.PI) / (Math.PI * 2)) * 8);
    const inRose = rose < 15;
    const lead = inRose ? Math.abs(rose - 15) < 1 || Math.abs(rose - 6) < 0.7 || (rose > 6 && Math.abs((((Math.atan2(py - 52, dx) + Math.PI) / (Math.PI * 2)) * 8) % 1) < 0.09) : dx % 11 === 0 || Math.abs(((py + Math.abs(dx % 11)) % 16)) < 1 || !inside(px + 1.5, py + 0.5) || !inside(px - 0.5, py + 0.5);
    if (lead) { g.dot(px, py, hex('#0c0b14')); continue; }
    const key = inRose ? (rose < 6 ? 2 : sector % 2) : Math.floor(hash(Math.floor(dx / 11) + 9, Math.floor((py + Math.abs(dx % 11)) / 16) + i) * 3);
    const depth = 0.42 + 0.4 * (1 - (py - 24) / 97) + (hash(px, py) > 0.8 ? 0.08 : 0);
    g.dot(px, py, mix(hex('#0a0d1e'), mix(hex(pal[key] as string), [150, 180, 255], 0.12), depth + (inRose && rose < 6 ? 0.25 : 0)));
  }
  g.poly(STONE, [[x - 33, 120], [x + 33, 120], [x + 35, 128], [x - 35, 128]], { bevel: 3 });
};

const paintColumn = (g: GBuffer, x: number) => {
  g.poly(STONE, [[x - 11, 16], [x + 11, 16], [x + 11, FLOOR + 6], [x - 11, FLOOR + 6]], { bevel: 11, bump: (px, y) => [Math.sin((px - x) * 1.15) * 0.22, y % 34 < 1 ? -0.8 : 0], shade: (px, y) => (y % 34 < 1 ? 0.5 : hash(px >> 1, y >> 1) > 0.96 ? 0.75 : 1) });
  for (const [y, w, h] of [[8, 17, 7], [15, 14, 4], [FLOOR - 4, 14, 5], [FLOOR + 1, 18, 9]] as const) g.poly(STONE, [[x - w, y], [x + w, y], [x + w, y + h], [x - w, y + h]], { bevel: 3 });
};

const paintSconce = (g: GBuffer, [x, y]: Pt) => {
  g.stroke(MAT.darkSteel, [[x, y + 26], [x, y + 8]], 3);
  g.poly(MAT.darkSteel, [[x - 6, y + 4], [x + 6, y + 4], [x + 3, y + 12], [x - 3, y + 12]], { bevel: 2 });
  g.stroke(MAT.wood, [[x, y + 5], [x, y - 2]], 5);
};

const BANNER: Record<CharId, Material> = { regente: MAT.crimson, espia: MAT.violet, marechal: MAT.steel, mercador: MAT.moss, inquisidor: MAT.ivory, assassino: MAT.black, oracula: MAT.night, diplomata: MAT.royal };
const BANNER_X = [CX - 358, CX - 282, CX - 226, CX - 134, CX + 134, CX + 226, CX + 282, CX + 358];
const paintBanner = (g: GBuffer, x: number, id: CharId) => {
  g.stroke(MAT.gold, [[x - 15, 27], [x + 15, 27]], 3);
  for (const s of [-1, 1]) g.ellipse(MAT.gold, x + s * 15, 27, 2.6, 2.6);
  const m = { ...BANNER[id], spec: 0 };
  g.poly(m, [[x - 12, 28], [x + 12, 28], [x + 12, 100], [x + 6, 95], [x, 106], [x - 6, 95], [x - 12, 100]], { bevel: 2, bump: (px, y) => [Math.sin((px - x) * 0.55 + Math.sin(y * 0.05) * 1.5) * 0.4, 0] });
  for (const s of [-1, 1]) g.stroke(MAT.gold, [[x + s * 10.5, 29], [x + s * 10.5, 97]], 1.3);
};

const paintArmor = (g: GBuffer, x: number, flip: number) => {
  g.poly(STONE, [[x - 16, 148], [x + 16, 148], [x + 18, 160], [x - 18, 160]], { bevel: 3 });
  for (const s of [-1, 1]) { g.stroke(MAT.darkSteel, [[x + s * 5, 118], [x + s * 6, 147]], 7, 6); g.stroke(MAT.steel, [[x + s * 12, 82], [x + s * 15, 98], [x + s * 9, 110]], 6, 5); }
  g.poly(MAT.steel, smooth(symmetric([[x - 5, 74], [x - 12, 78], [x - 11, 96], [x - 7, 108], [x - 9, 120]], x)), { bevel: 7 });
  for (const s of [-1, 1]) g.ellipse(MAT.steel, x + s * 11, 80, 6, 5.5);
  g.ellipse(MAT.steel, x, 65, 7, 9); g.stroke(MAT.coal, [[x - 5, 64], [x + 5, 64]], 1.8); g.stroke(MAT.crimson, [[x, 57], [x - flip * 5, 50], [x - flip * 11, 55]], 4, 2);
  g.stroke(MAT.leather, [[x + flip * 15, 46], [x + flip * 15, 148]], 2.4); g.poly(MAT.silver, [[x + flip * 15 - 3, 46], [x + flip * 15, 32], [x + flip * 15 + 3, 46]], { bevel: 2 });
};

const paintThrone = (g: GBuffer) => {
  // Degraus
  [[70, 152, 14], [56, 143, 11], [43, 135, 10]].forEach(([w, y, h]) => g.poly(STONE, [[CX - (w as number), y as number], [CX + (w as number), y as number], [CX + (w as number) + 4, (y as number) + (h as number)], [CX - (w as number) - 4, (y as number) + (h as number)]], { bevel: 3 }));
  g.poly(CARPET, [[CX - 15, 135], [CX + 15, 135], [CX + 21, 168], [CX - 21, 168]], { bevel: 2, bump: (_x, y) => [0, [143, 152].some((k) => Math.abs(y - k) < 2) ? 0.8 : 0] });
  // Dossel de veludo
  g.poly(MAT.crimson, smooth([[CX, 8], [CX - 30, 16], [CX - 50, 40], [CX - 58, 90], [CX - 62, 136], [CX - 44, 136], [CX - 38, 84], [CX - 26, 42], [CX, 26], [CX + 26, 42], [CX + 38, 84], [CX + 44, 136], [CX + 62, 136], [CX + 58, 90], [CX + 50, 40], [CX + 30, 16]]), { bevel: 8, bump: (x) => [Math.sin(x * 0.6) * 0.5, 0] });
  for (const s of [-1, 1]) g.stroke(MAT.gold, [[CX + s * 45, 134], [CX + s * 40, 88], [CX + s * 34, 60], [CX + s * 25, 42], [CX + s * 13, 31], [CX, 27]], 2);
  // Espaldar
  g.poly(MAT.gold, smooth([[CX - 23, 136], [CX - 25, 66], [CX - 17, 52], [CX, 42], [CX + 17, 52], [CX + 25, 66], [CX + 23, 136]], 5), { bevel: 5 });
  g.poly(MAT.crimson, smooth([[CX - 17, 128], [CX - 18, 72], [CX, 56], [CX + 18, 72], [CX + 17, 128]], 5), { bevel: 5, bump: (x, y) => [Math.sin((x + y) * 0.52) * 0.35, Math.sin((x - y) * 0.52) * 0.35] });
  for (let y = 72; y < 120; y += 12) for (let x = -12; x <= 12; x += 12) g.dot(CX + x + ((y / 12) % 2 ? 6 : 0) - 3, y, C.goldLight);
  for (const s of [-1, 1]) { g.stroke(MAT.gold, [[CX + s * 24, 134], [CX + s * 25, 56]], 5); g.ellipse(MAT.gold, CX + s * 25, 52, 4.5, 5); g.stroke(MAT.gold, [[CX + s * 25, 108], [CX + s * 31, 118], [CX + s * 31, 138]], 6); g.ellipse(MAT.gold, CX + s * 30, 110, 5, 4); }
  g.poly(MAT.crimson, smooth([[CX - 22, 120], [CX + 22, 120], [CX + 25, 132], [CX - 25, 132]]), { bevel: 5 });
  g.poly(MAT.gold, [[CX - 27, 131], [CX + 27, 131], [CX + 28, 139], [CX - 28, 139]], { bevel: 3 });
  // Coroa ausente: só o suporte vazio no alto
  g.poly(MAT.gold, [[CX - 10, 44], [CX - 13, 32], [CX - 5, 37], [CX, 28], [CX + 5, 37], [CX + 13, 32], [CX + 10, 44]], { bevel: 3 });
  gem(g, CX, 40, C.red, 2);
};

const paintCandelabra = (g: GBuffer, [x, y]: Pt) => {
  g.ellipse(MAT.darkSteel, x, y + 2, 11, 4);
  g.stroke(MAT.gold, [[x, y], [x, y - 34]], 3);
  g.stroke(MAT.gold, smooth([[x - 12, y - 38], [x - 10, y - 30], [x, y - 27], [x + 10, y - 30], [x + 12, y - 38], [x, y - 26]]).slice(0, 34), 2.2);
  for (const dx of [-12, 0, 12]) { g.ellipse(MAT.gold, x + dx, y - 38, 4, 2); g.stroke(MAT.ivory, [[x + dx, y - 39], [x + dx, y - 46]], 4); }
};

const shadowAt = (b: Bitmap, cx: number, cy: number, rx: number, ry: number, power: number) => {
  for (let y = Math.floor(cy - ry); y < cy + ry; y++) for (let x = Math.floor(cx - rx); x < cx + rx; x++) {
    const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
    const v = (1 - d) * 3 + ((x + y) & 1 ? 0.18 : -0.18);
    if (v > 0) b.blend(x, y, [6, 5, 12], Math.min(power, Math.ceil(v * 3) / 3 * power));
  }
};

const LIGHTING = { ambient: 0.1, lights: [{ dir: [-0.3, -0.6, 0.7] as [number, number, number], power: 0.13 }] };

export const paintRoom = (): Bitmap => {
  const g = new GBuffer(ROOM_W, ROOM_H);
  paintWall(g);
  paintFloor(g);
  WINDOWS.forEach((x, i) => paintWindow(g, x, i));
  BANNER_X.forEach((x, i) => paintBanner(g, x, CHARS[i] as CharId));
  for (const x of [CX - 390, CX - 250, CX - 110, CX + 110, CX + 250, CX + 390]) paintColumn(g, x);
  TORCHES.forEach((t) => paintSconce(g, t));
  paintArmor(g, CX - 436, 1);
  paintArmor(g, CX + 436, -1);
  paintThrone(g);
  FLOOR_CANDLES.forEach((c) => paintCandelabra(g, c));
  const b = g.render({ ...LIGHTING, points: LIGHTS, inner: 1.2 });
  // Símbolos nas bandeiras
  BANNER_X.forEach((x, i) => {
    const s = paintSigil(CHARS[i] as CharId);
    for (let y = 0; y < 20; y++) for (let sx = 0; sx < 20; sx++) { const u = Math.floor((sx + 0.5) * 1.6); const v = Math.floor((y + 0.5) * 1.6); if (s.alpha(u, v)) b.blend(x - 10 + sx, 50 + y, s.get(u, v), 0.78); }
  });
  shadowAt(b, CX, TABLE.y + 26, TABLE.rx + 34, TABLE.ry + 26, 0.72);
  // Vinheta em degraus
  for (let y = 0; y < ROOM_H; y++) for (let x = 0; x < ROOM_W; x++) {
    const d = Math.max(0, Math.hypot((x - CX) / 540, (y - 210) / 262) - 0.62);
    const k = Math.floor(d * 9 + ((x + y * 3) % 4) * 0.22) / 9;
    if (k > 0) b.blend(x, y, [7, 6, 14], Math.min(0.88, k * 1.7));
  }
  return b;
};

export const paintTable = (): Bitmap => {
  const { rx, ry, thick, w, h } = TABLE;
  const cx = w / 2;
  const cy = ry + 10;
  const g = new GBuffer(w, h);
  // Pé central
  g.poly(DARKWOOD, smooth([[cx - 44, cy + 40], [cx - 30, cy + 70], [cx - 58, cy + 92], [cx + 58, cy + 92], [cx + 30, cy + 70], [cx + 44, cy + 40]]), { bevel: 12, shade: () => 0.55 });
  // Lateral entalhada
  for (let k = thick; k >= 0; k--) g.ellipse(DARKWOOD, cx, cy + k, rx, ry, { round: 0.9, group: 5000, shade: (x) => 0.72 + (Math.sin(Math.acos(Math.max(-1, Math.min(1, (x - cx) / rx))) * 44) > 0.6 ? 0.35 : 0) });
  g.ellipse(MAT.gold, cx, cy + 1.5, rx, ry, { round: 0.6 });
  const plank = (y: number) => Math.floor((y - cy + ry) / 11);
  g.ellipse(TABLEWOOD, cx, cy, rx - 3, ry - 2, {
    round: 0.12, tilt: [0, -0.15],
    bump: (x, y) => [0, (Math.sin((y + Math.sin(x * 0.035 + plank(y) * 4) * 3) * 2.1) * 0.12) + ((y - cy + ry) % 11 < 1 ? -0.7 : 0)],
    shade: (x, y) => ((y - cy + ry) % 11 < 1 ? 0.5 : 1) * (0.84 + hash(plank(y), Math.floor((x + plank(y) * 57) / 90)) * 0.26) * (hash(x, y >> 1) > 0.985 ? 0.7 : 1),
  });
  // Marchetaria: anel, oito pontas e a coroa rachada
  const arc = (r: number, wdt: number, m: Material) => { const pts: Pt[] = []; for (let i = 0; i <= 72; i++) { const a = (i / 72) * Math.PI * 2; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * (ry / rx)]); } g.stroke(m, pts, wdt, wdt, { round: 0.35 }); };
  arc(rx - 16, 2, MAT.gold);
  arc(74, 1.8, MAT.gold);
  arc(66, 1.4, DARKWOOD);
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 + Math.PI / 8; const p = (r: number): Pt => [cx + Math.cos(a) * r, cy + Math.sin(a) * r * (ry / rx)]; g.stroke(MAT.gold, [p(78), p(118)], 2.4, 1, { round: 0.35 }); }
  const crown: Pt[] = [[-26, 9], [-31, -8], [-17, -1], [-12, -13], [-5, -3], [0, -16], [6, -3], [12, -13], [17, -1], [31, -8], [26, 9]];
  g.poly(MAT.gold, crown.map(([x, y]) => [cx + x, cy + y + 2]), { bevel: 2, round: 0.45, clip: (x, y) => Math.abs(x - (cx + 2 + Math.sin(y * 1.1) * 2)) > 1 });
  // Castiçais e objetos espalhados
  for (const [dx, dy] of TABLE_CANDLES) { const [x, y] = [cx + dx, cy + dy]; g.ellipse(MAT.gold, x, y + 2, 7, 3); g.stroke(MAT.ivory, [[x, y + 1], [x, y - 9]], 5, 4.4); g.ellipse(MAT.ivory, x + 2, y - 2, 1.6, 3); }
  g.poly(MAT.parchment, [[cx - 112, cy - 12], [cx - 84, cy - 17], [cx - 78, cy - 5], [cx - 107, cy]], { bevel: 1.5 });
  for (let i = 0; i < 3; i++) for (let k = 0; k < 16 - i * 3; k++) g.dot(cx - 105 + k + i * 1.4, cy - 11 + i * 3 - k * 0.17, C.brown);
  g.stroke(MAT.silver, [[cx + 84, cy + 2], [cx + 112, cy - 10]], 3.4, 1.4); g.stroke(MAT.crimson, [[cx + 82, cy + 3], [cx + 74, cy + 6]], 3.6); g.stroke(MAT.gold, [[cx + 80, cy - 1], [cx + 85, cy + 7]], 2.2);
  g.ellipse(MAT.silver, cx - 62, cy + 22, 6, 3); g.stroke(MAT.silver, [[cx - 62, cy + 21], [cx - 62, cy + 15]], 2); g.ellipse(MAT.silver, cx - 62, cy + 11, 5, 5); for (let i = -3; i <= 3; i++) g.dot(cx - 62 + i, cy + 7, hex('#6f1c30'));
  const ox = TABLE.x - cx;
  const oy = TABLE.y - cy;
  const points = [...LIGHTS.map((l) => ({ ...l, x: l.x - ox, y: l.y - oy })), ...TABLE_CANDLES.map(([dx, dy]) => ({ x: cx + dx, y: cy + dy - 14, z: 22, radius: 70, power: 0.22, color: WARM }))];
  return g.render({ ambient: 0.16, lights: [{ dir: [-0.3, -0.5, 0.8], power: 0.2 }], points, outline: INK, inner: 1.1 });
};

/** Cadeira vista por trás: cobre quem senta do lado de cá da mesa. */
export const CHAIR = { w: 60, h: 66 };
export const paintChair = (): Bitmap => {
  const g = new GBuffer(CHAIR.w, CHAIR.h);
  const c = CHAIR.w / 2;
  for (const s of [-1, 1]) g.stroke(DARKWOOD, [[c + s * 20, 40], [c + s * 22, 64]], 5);
  g.poly(DARKWOOD, smooth([[c - 24, 48], [c - 23, 14], [c - 14, 6], [c, 2], [c + 14, 6], [c + 23, 14], [c + 24, 48]], 6), { bevel: 5, bump: (x, y) => [0, Math.sin(y * 0.9 + Math.sin(x * 0.2) * 2) * 0.2] });
  g.poly(MAT.wine, smooth([[c - 17, 42], [c - 17, 17], [c, 9], [c + 17, 17], [c + 17, 42]], 6), { bevel: 5, bump: (x, y) => [Math.sin((x + y) * 0.7) * 0.3, Math.sin((x - y) * 0.7) * 0.3] });
  for (const s of [-1, 1]) { g.stroke(MAT.gold, [[c + s * 23, 50], [c + s * 23, 13]], 2); g.ellipse(MAT.gold, c + s * 23, 11, 3.4, 3.8); }
  g.stroke(MAT.gold, [[c - 6, 20], [c - 4, 27], [c, 22], [c + 4, 27], [c + 6, 20]], 1.8); g.stroke(MAT.gold, [[c - 6, 30], [c + 6, 30]], 2);
  g.poly(DARKWOOD, [[c - 26, 47], [c + 26, 47], [c + 26, 54], [c - 26, 54]], { bevel: 3 });
  return g.render({ ambient: 0.2, lights: [{ dir: [-0.2, -0.9, 0.45], power: 0.62 }], outline: INK, inner: 1.1 });
};

/** Só os vitrais, claros: a cena os acende durante os relâmpagos. */
export const paintLightning = (): Bitmap => {
  const g = new GBuffer(ROOM_W, 170);
  WINDOWS.forEach((x, i) => paintWindow(g, x, i));
  const lit = g.render({ ambient: 1, lights: [] });
  const b = new Bitmap(ROOM_W, 170);
  for (const x of WINDOWS) for (let y = 22; y < 122; y++) for (let px = x - 23; px <= x + 23; px++) {
    if (!lit.alpha(px, y)) continue;
    const c = lit.get(px, y);
    if (c[2] > 38 && c[2] > c[1]) b.set(px, y, mix(c, [225, 235, 255], 0.72));
  }
  return b;
};

export const paintFlames = (): Bitmap => {
  const frames = 6;
  const sheet = new Bitmap(16 * frames, 24);
  for (let f = 0; f < frames; f++) {
    const sway = Math.sin((f / frames) * Math.PI * 2);
    const h = 17 + Math.sin((f / frames) * Math.PI * 4) * 2.4;
    for (let y = 0; y < 24; y++) for (let x = 0; x < 16; x++) {
      const t = (22 - y) / h;
      if (t < 0 || t > 1) continue;
      const c = 8 + sway * t * t * 3 + Math.sin(t * 7 + f * 1.05) * 0.7;
      const wdt = 4.6 * Math.sin(Math.min(1, t * 1.15 + 0.22) * Math.PI) ** 0.8 * (1 - t * 0.35);
      const d = Math.abs(x + 0.5 - c) / Math.max(0.3, wdt);
      if (d > 1) continue;
      const heat = (1 - d) * (1.15 - t);
      sheet.set(f * 16 + x, y, heat > 0.62 ? hex('#fff6cf') : heat > 0.36 ? hex('#ffd061') : heat > 0.15 ? hex('#f28b2c') : hex('#b93a22'));
    }
  }
  return sheet;
};

export const paintCandleFlames = (): Bitmap => {
  const sheet = new Bitmap(6 * 4, 9);
  const shapes = [['..y...', '..y...', '.oyo..', '.ywy..', '.ywyo.', '.owwo.', '..wy..'], ['...y..', '..yy..', '..yo..', '.oyyo.', '.ywwo.', '.owwo.', '..wy..'], ['......', '..y...', '.oyo..', '.oyyo.', '.ywwy.', '.owwo.', '..wy..'], ['.y....', '.yy...', '..yo..', '.oyy..', '.owwy.', '.owwo.', '..wy..']];
  const col: Record<string, RGB> = { y: hex('#ffd061'), o: hex('#f28b2c'), w: hex('#fff6cf') };
  shapes.forEach((rows, f) => rows.forEach((r, y) => [...r].forEach((ch, x) => { const c = col[ch]; if (c) sheet.set(f * 6 + x, y + 1, c); })));
  return sheet;
};

/** Halo branco pontilhado, tingido em tempo real. */
export const paintGlow = (): Bitmap => {
  const n = 128;
  const b = new Bitmap(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = Math.max(0, 1 - Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2)) ** 1.8;
    const k = Math.floor(v * 14 + ((x + y * 2) % 4) * 0.25) / 14;
    if (k > 0) b.set(x, y, [255, 255, 255], Math.round(Math.min(1, k) * 255));
  }
  return b;
};
