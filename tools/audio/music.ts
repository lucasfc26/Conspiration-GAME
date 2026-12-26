/** As composições. Tudo em ré menor (com cores dóricas no salão), para que uma trilha se funda na outra. */
import { BELL, Mix, bowed, burst, choir, drum, hz, midi, modes, plucked, rand, SR, type Biquad } from './synth.ts';

interface Piece { seconds: number; mix: Mix; hall: [number, number, number] }
type Chord = readonly string[];
const TAIL = 6;
/** "D5:2 -:1 F5:1" → notas com duração em tempos. */
const line = (text: string) => { let t = 0; return text.trim().split(/\s+/).flatMap((tok) => { const [n = '-', d = '1'] = tok.split(':'); const at = t; t += Number(d); return n === '-' ? [] : [{ at, beats: Number(d), note: midi(n) }]; }); };
const human = () => (rand() - 0.5) * 0.016;

const CH = {
  Dm: ['D2', 'A2', 'F3', 'A3', 'D4'], Bb: ['Bb1', 'F2', 'D3', 'Bb3', 'F4'], F: ['F2', 'C3', 'A3', 'C4', 'F4'], Gm: ['G2', 'D3', 'Bb3', 'D4', 'G4'],
  A: ['A1', 'E2', 'C#3', 'A3', 'E4'], C: ['C2', 'G2', 'E3', 'G3', 'C4'], G: ['G2', 'D3', 'B3', 'D4', 'G4'], Am: ['A1', 'E2', 'C3', 'A3', 'E4'], Eb: ['Eb2', 'Bb2', 'G3', 'Bb3', 'Eb4'],
} as const satisfies Record<string, Chord>;
const chords = (s: string) => s.trim().split(/\s+/).map((c) => CH[c as keyof typeof CH]);
const n = (c: Chord, i: number, up = 0) => midi(c[i] as string) + up;

/** Menu: lento e imponente. Coro e cordas graves abrem espaço para um violino solitário. */
export const menu = (): Piece => {
  const beat = 60 / 63; const bar = beat * 4;
  const prog = chords('Dm Bb F C  Dm Gm A A  Dm F Gm Bb  Gm Dm A Dm'); const seconds = prog.length * bar; const m = new Mix(seconds + TAIL);
  prog.forEach((c, b) => {
    const t = b * bar;
    m.add(t, bowed(n(c, 0), bar * 0.98, { attack: 0.5, release: 1, bright: 0.7 }), 0.4, -0.25, 0.35);
    m.add(t, bowed(n(c, 1), bar * 0.98, { attack: 0.7, release: 1, bright: 0.7 }), 0.24, 0.3, 0.4);
    m.add(t, bowed(n(c, 2), bar * 0.98, { attack: 0.9, release: 1.1, bright: 0.65 }), 0.17, 0.45, 0.5);
    for (const [i, pan] of [[2, -0.5], [3, 0], [4, 0.5]] as const) m.add(t, choir(n(c, i), bar * 0.9, b >= 8 ? 'a' : 'o', 1.1, 1.4), b >= 8 ? 0.2 : 0.13, pan, 0.8);
    [0, 1, 2, 3, 4, 3, 2, 1].forEach((k, i) => m.add(t + i * beat * 0.5 + human(), plucked(n(c, k, 12), 3, { decay: 3, bright: 0.38 }), i === 0 ? 0.2 : 0.13, 0.35 - i * 0.06, 0.45));
    if (b % 2 === 0) { m.add(t, drum(52, 1.4, 0.18), 0.55, 0, 0.45); m.add(t + beat * 3.5, drum(58, 0.9, 0.12), 0.25, 0, 0.4); }
    if (b % 8 === 0) m.add(t, modes(hz(midi('D4')) / 2, 5.5, BELL), 0.085, 0.1, 0.9);
  });
  const tune = line('A4:3 F4:1 D4:4 C5:3 A4:1 G4:4  A4:2 D5:2 Bb4:3 A4:1 A4:4 C#5:4  D5:3 E5:1 F5:2 C5:2 D5:3 Bb4:1 F5:4  G5:2 F5:1 D5:1 F5:2 A4:2 E5:2 C#5:2 D5:4');
  for (const x of tune) m.add(x.at * beat + human(), bowed(x.note, x.beats * beat * 0.97, { attack: 0.16, release: 0.55, bright: 1.05, voices: 2 }), x.at >= 32 ? 0.27 : 0.21, 0.12, 0.6);
  return { seconds, mix: m, hall: [3.6, 3200, 0.55] };
};

/** Salão: alaúde e harpa em compasso ternário, quase uma dança antiga. */
export const salao = (): Piece => {
  const beat = 60 / 92; const bar = beat * 3;
  const prog = chords('Dm C Dm Am  F C G G  Dm C Dm Am  F C Dm Dm  Bb F C Dm  Bb F A A  Dm C Dm Am  F C Dm Dm'); const seconds = prog.length * bar; const m = new Mix(seconds + TAIL);
  prog.forEach((c, b) => {
    const t = b * bar;
    m.add(t + human(), plucked(n(c, 0), 2.6, { decay: 2.2, bright: 0.3 }), 0.34, -0.15, 0.25);
    [2, 3, 4].forEach((k, i) => { if (i) m.add(t + i * beat + human(), plucked(n(c, k), 1.8, { decay: 1.6, bright: 0.45 }), 0.17, 0.35, 0.25); });
    m.add(t + beat * 1.5 + human(), plucked(n(c, 3), 1.4, { decay: 1.4, bright: 0.4 }), 0.11, 0.35, 0.25);
    if (b % 2 === 0) for (const [k, pan] of [[1, -0.4], [2, 0.4]] as const) m.add(t, bowed(n(c, k), bar * 1.9, { attack: 0.9, release: 0.9, bright: 0.55 }), 0.1, pan, 0.5);
    m.add(t + human(), drum(88, 0.45, 0.22, 1.3), 0.2, 0.05, 0.2);
    m.add(t + beat * 2 + human(), drum(130, 0.25, 0.3, 1.2), 0.08, 0.1, 0.2);
    if (b >= 16) m.add(t, plucked(n(c, 4, 12), 3, { decay: 3.2, bright: 0.35 }), 0.11, 0.6, 0.6);
  });
  const a = 'D5:1.5 E5:.5 F5:1 E5:2 C5:1 D5:1.5 C5:.5 A4:1 A4:3  C5:1.5 D5:.5 C5:1 E5:1.5 D5:.5 C5:1 B4:2 D5:1 D5:3';
  const a2 = 'D5:1.5 E5:.5 F5:1 E5:2 C5:1 D5:1.5 C5:.5 A4:1 A4:3  A4:1 C5:1 F5:1 E5:1.5 D5:.5 C5:1 D5:3 -:3';
  const b = 'F5:1.5 E5:.5 D5:1 C5:2 A4:1 G5:1.5 F5:.5 E5:1 F5:3  F5:1.5 E5:.5 D5:1 C5:1 D5:1 F5:1 E5:3 C#5:3';
  for (const x of line(`${a} ${a2} ${b} ${a2}`)) {
    const t = x.at * beat + human();
    m.add(t, plucked(x.note, Math.min(3, x.beats * beat + 1.4), { decay: 1.9, bright: 0.72, pick: 0.12 }), 0.32, -0.1, 0.3);
    if (x.at >= 48 && x.at < 72) m.add(t, bowed(x.note - 12, x.beats * beat * 0.95, { attack: 0.18, release: 0.4, bright: 0.8 }), 0.13, 0.25, 0.5);
  }
  return { seconds, mix: m, hall: [2.1, 3800, 0.42] };
};

/** Partida: suspense contido. Pizzicato irregular, coração distante e poucos acordes. */
export const partida = (): Piece => {
  const beat = 60 / 76; const bar = beat * 4;
  const prog = chords('Dm Dm Bb Bb  Gm Gm A A  Dm Dm Eb Eb  Bb Gm A A'); const seconds = prog.length * bar; const m = new Mix(seconds + TAIL);
  prog.forEach((c, b) => {
    const t = b * bar;
    m.add(t, bowed(n(c, 0), bar, { attack: 0.8, release: 0.8, bright: 0.5 }), 0.25, -0.2, 0.35);
    if (b % 2 === 0) for (const [k, pan] of [[2, -0.45], [3, 0.45]] as const) m.add(t + beat, bowed(n(c, k), bar * 1.6, { attack: 1.6, release: 1.4, bright: 0.45 }), 0.12, pan, 0.6);
    for (const [at, k, g] of [[0, 0, 1], [0.75, 1, 0.6], [1.5, 0, 0.75], [2.5, 1, 0.7], [3.25, 2, 0.5]] as const) m.add(t + at * beat + human(), plucked(n(c, k, k === 0 ? 12 : 0), 0.9, { decay: 0.6, bright: 0.32, pick: 0.3 }), 0.4 * g, -0.1, 0.3);
    m.add(t, drum(46, 0.8, 0.1), 0.36, 0, 0.3); m.add(t + beat * 0.42, drum(43, 0.7, 0.06), 0.22, 0, 0.3);
    if (b % 4 === 3) for (let i = 0; i < 4; i++) m.add(t + (2 + i * 0.5) * beat, drum(120, 0.2, 0.35, 1.2), 0.05 + i * 0.022, 0.2, 0.4);
    if (b >= 8) for (const [k, pan] of [[3, -0.3], [4, 0.3]] as const) m.add(t, choir(n(c, k), bar * 0.85, 'u', 1.4, 1.5), 0.17, pan, 0.8);
  });
  const motif = '-:2 D5:.5 F5:.5 E5:1 -:4 -:2 D5:.5 Bb4:.5 A4:1 -:4  -:2 G4:.5 Bb4:.5 D5:1 -:4 -:2 C#5:.5 E5:.5 A4:1 -:4';
  for (const x of line(`${motif} ${motif.replace('A4:1 -:4  -:2 G4', 'G4:1 -:4  -:2 F4')}`)) m.add(x.at * beat + human(), plucked(x.note, 3, { decay: 2.6, bright: 0.5 }), 0.2, 0.4, 0.75);
  for (const x of line('-:32 A4:6 Bb4:2 G4:4 Eb5:4 D5:4 Bb4:4 A4:5 C#5:3')) m.add(x.at * beat, bowed(x.note, x.beats * beat * 0.95, { attack: 0.5, release: 0.9, bright: 0.7, voices: 2 }), 0.15, 0.15, 0.7);
  return { seconds, mix: m, hall: [3, 3000, 0.5] };
};

/** Contestação: ostinato de violoncelos, tremolos que sobem e tambores. */
export const tensao = (): Piece => {
  const beat = 60 / 112; const bar = beat * 4;
  const roots = ['D2', 'D2', 'Eb2', 'D2', 'F2', 'E2', 'Eb2', 'A1', 'D2', 'D2', 'Eb2', 'D2', 'G2', 'F2', 'Eb2', 'A1']; const seconds = roots.length * bar; const m = new Mix(seconds + TAIL);
  roots.forEach((r, b) => {
    const t = b * bar; const root = midi(r); const grow = 0.7 + 0.3 * ((b % 8) / 7);
    [0, 0, 1, 0, 0, 3, 1, 0].forEach((step, i) => m.add(t + i * beat * 0.5 + human() * 0.5, bowed(root + 12 + step, beat * 0.3, { attack: 0.02, release: 0.12, bright: 1.15, vibrato: 0 }), (i % 4 === 0 ? 0.42 : 0.27) * grow, -0.25, 0.25));
    m.add(t, bowed(root, bar, { attack: 0.3, release: 0.4, bright: 0.7 }), 0.28, 0, 0.3);
    const high = [62, 62, 63, 65, 65, 67, 68, 69][b % 8] as number;
    for (const [d, pan] of [[0, -0.5], [1, 0.5], [7, 0.1]] as const) m.add(t, bowed(high + d, bar * 0.98, { attack: 0.4, release: 0.3, bright: 0.85, tremolo: 11, vibrato: 0 }), 0.085 * grow, pan, 0.6);
    for (const [at, g] of [[0, 1], [1.5, 0.55], [2, 0.8], [3.5, 0.5]] as const) m.add(t + at * beat, drum(56, 0.6, 0.35), 0.55 * g * grow, 0, 0.3);
    if (b % 4 === 3) for (let i = 0; i < 8; i++) m.add(t + (2 + i * 0.25) * beat, drum(100 + i * 4, 0.25, 0.4, 1.3), 0.08 + i * 0.03, 0.25, 0.3);
    if (b % 8 >= 4) for (const [k, pan] of [[24, -0.3], [27, 0.3]] as const) m.add(t, choir(root + k, bar * 0.9, 'a', 0.5, 0.5), 0.13 * grow, pan, 0.7);
  });
  return { seconds, mix: m, hall: [1.9, 3600, 0.4] };
};

/** Chuva nos vitrais, vento na chaminé e o estalo das velas. */
export const ambiente = (): Piece => {
  const seconds = 30; const m = new Mix(seconds + TAIL); const at = (t: number) => (Math.PI * 2 * t) / seconds;
  // Os envelopes têm período igual ao do laço, e as bordas do ruído se cruzam por 2 s.
  const edge = (t: number) => Math.min(1, t / 2, (seconds + 2 - t) / 2);
  const cross = (t: number) => Math.sqrt(Math.max(0, edge(t)));
  for (const pan of [-0.7, 0.7]) {
    m.add(0, burst(seconds + 2, (t) => cross(t) * (0.8 + 0.2 * Math.sin(at(t) * 3 + pan)), () => 2300, 'low', 0.5), 0.1, pan, 0.1);
    m.add(0, burst(seconds + 2, (t) => cross(t) * 0.8, () => 6200, 'band', 0.6), 0.045, pan, 0.1);
    m.add(0, burst(seconds + 2, (t) => cross(t) * (0.5 + 0.5 * Math.sin(at(t) * 2 + pan * 2)) ** 2, (t) => 330 + 150 * Math.sin(at(t) * 3 + pan), 'band', 5), 0.42, pan * 0.6, 0.4);
  }
  for (let i = 0; i < 130; i++) { const f = 1500 + rand() * 5000; m.add(rand() * seconds, burst(0.03, (t) => Math.exp(-t * (200 + rand() * 40)), () => f, 'band', 2), 0.05 + rand() ** 3 * 0.4, rand() * 1.2 - 0.6, 0.15); }
  for (let i = 0; i < 46; i++) m.add(rand() * seconds, modes(900 + rand() * 1700, 0.09, [[1, 1, 0.05], [1.8, 0.4, 0.03]]), 0.012 + rand() * 0.02, rand() * 1.6 - 0.8, 0.6);
  return { seconds, mix: m, hall: [2.4, 2600, 0.5] };
};
export type { Piece, Biquad };
export { SR };
