export type RGB = [number, number, number];

export const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
export const mix = (a: RGB, b: RGB, t: number): RGB => a.map((v, i) => v + ((b[i] as number) - v) * t) as RGB;

const SHADOW = hex('#0d0b16');
const LIGHT = hex('#ffe4b0');

/** Rampa de 8 tons: sombras puxam para o azul-violeta e luzes para o âmbar das velas. */
export const ramp = (base: string, o: { shadow?: string; light?: string; contrast?: number } = {}): RGB[] => {
  const b = hex(base);
  const s = o.shadow ? hex(o.shadow) : SHADOW;
  const l = o.light ? hex(o.light) : LIGHT;
  const k = o.contrast ?? 1;
  return [mix(b, s, 0.86), mix(b, s, 0.7), mix(b, s, 0.5), mix(b, s, 0.27), b, mix(b, l, 0.2 * k), mix(b, l, 0.45 * k), mix(b, l, 0.72 * k)]
    .map((c) => c.map(Math.round) as RGB);
};
