/** mulberry32: pequeno, rápido e determinístico. O estado vive dentro do GameState. */
export interface HasRng {
  rng: number;
}

export const random = (s: HasRng): number => {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const pickIndex = (s: HasRng, length: number): number => Math.floor(random(s) * length);

export const shuffle = <T>(s: HasRng, items: T[]): T[] => {
  for (let i = items.length - 1; i > 0; i--) {
    const j = pickIndex(s, i + 1);
    const a = items[i] as T;
    items[i] = items[j] as T;
    items[j] = a;
  }
  return items;
};
