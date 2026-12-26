import { hex, ramp } from './lib/color.ts';
import type { Material } from './lib/gbuffer.ts';

const cloth = (base: string, extra: Partial<Material> = {}): Material => ({ ramp: ramp(base), ...extra });

export const MAT = {
  skinFair: { ramp: ramp('#d9a27e', { shadow: '#3a1524', light: '#ffeccb' }), dither: 0.22 } as Material,
  skinPale: { ramp: ramp('#d8b3a0', { shadow: '#2e1a3a', light: '#fff4e4' }), dither: 0.22 } as Material,
  skinTan: { ramp: ramp('#b67a54', { shadow: '#2f1220', light: '#ffdfae' }), dither: 0.22 } as Material,
  skinAsh: { ramp: ramp('#b99a8c', { shadow: '#1f1628', light: '#f3e6d6' }), dither: 0.22 } as Material,
  gold: { ramp: ramp('#c9973c', { shadow: '#2a1210', light: '#fff3b8', contrast: 1.2 }), spec: 0.9, dither: 0.35 } as Material,
  silver: { ramp: ramp('#8f9bb0', { shadow: '#11131f', light: '#ffffff', contrast: 1.15 }), spec: 0.8, dither: 0.35 } as Material,
  steel: { ramp: ramp('#5c6675', { shadow: '#0c0d16', light: '#e9f0ff', contrast: 1.1 }), spec: 0.8, dither: 0.4 } as Material,
  darkSteel: { ramp: ramp('#3f4652', { shadow: '#08080f', light: '#cfd8ea', contrast: 1.1 }), spec: 0.7, dither: 0.4 } as Material,
  crimson: cloth('#8f2733'),
  wine: cloth('#652d3a'),
  black: cloth('#2b2833'),
  coal: cloth('#1f1d28'),
  leather: cloth('#5a3a2a'),
  darkLeather: cloth('#35262a'),
  violet: cloth('#4a3478'),
  deepBlue: cloth('#232c5a'),
  night: cloth('#1f2a55'),
  mystic: cloth('#5a3f96'),
  royal: cloth('#2f56a3'),
  emerald: cloth('#2f6b4c'),
  moss: cloth('#426b53'),
  ivory: cloth('#cdbf9f'),
  parchment: cloth('#d8c79c', { dither: 0.12 }),
  fur: cloth('#d9cdb8', { dither: 0.9 }),
  hairGray: cloth('#85818c', { dither: 0.7 }),
  hairBlack: { ramp: ramp('#2c2740', { light: '#a9a0e0', contrast: 0.8 }), dither: 0.5 } as Material,
  hairBrown: cloth('#5b3826', { dither: 0.6 }),
  hairAuburn: cloth('#7c4526', { dither: 0.6 }),
  hairSilver: { ramp: ramp('#aeb7d2', { shadow: '#23264a', light: '#ffffff' }), dither: 0.5 } as Material,
  hairBlond: cloth('#b98a4b', { dither: 0.6 }),
  wood: cloth('#6b432b', { dither: 0.6 }),
  card: cloth('#3a2440'),
};

export const INK = hex('#0b0910');
export const C = {
  white: hex('#f4ead6'), dark: hex('#120d18'), red: hex('#c23b3b'), gold: hex('#d5a84b'), goldLight: hex('#ffe6a0'),
  violet: hex('#a77bf0'), cyan: hex('#9fd8ff'), blue: hex('#4f7fd0'), green: hex('#5fb27a'), brown: hex('#6b3f22'), steel: hex('#9fb0c8'), amber: hex('#e9a23b'),
};
