/** Efeitos curtos. Cada função devolve a mesa pronta; a duração já inclui a cauda da sala. */
import { BELL, Mix, bowed, burst, choir, drum, hit, hz, midi, modes, plucked, rand, stack } from './synth.ts';

type Hall = [number, number, number];
const make = (seconds: number, hall: Hall | null, fill: (m: Mix) => void) => { const m = new Mix(seconds); fill(m); if (hall) m.hall(...hall); return m; };
const ROOM: Hall = [1.1, 3800, 0.3]; const STONE: Hall = [2.6, 3000, 0.5];
const coin = (f: number, d = 0.35) => modes(f, d, [[1, 0.7, d], [1.51, 0.5, d * 0.8], [2.27, 0.45, d * 0.6], [3.4, 0.25, d * 0.35]]);
const knock = (f: number) => modes(f, 0.2, [[1, 1, 0.12], [2.3, 0.5, 0.06], [3.9, 0.3, 0.03]]);
const steel = (f: number, d: number) => modes(f, d, [[1, 0.5, d], [1.34, 0.5, d * 0.9], [1.87, 0.45, d * 0.8], [2.61, 0.35, d * 0.6], [3.42, 0.28, d * 0.45], [4.6, 0.16, d * 0.3]]);
const flick = (g = 1) => burst(0.09, (t) => hit(0.004, 0.06)(t) * g, (t) => 5200 - t * 22000, 'band', 0.8);
const n = midi;

export const EFFECTS: Record<string, () => Mix> = {
  moeda: () => make(0.9, ROOM, (m) => { [0, 0.07, 0.13, 0.175].forEach((t, i) => { m.add(t, coin(3100 + rand() * 1300, 0.4 - i * 0.06), 0.3 - i * 0.05, rand() * 0.5 - 0.25, 0.3); m.add(t, knock(420 + rand() * 90), 0.22 - i * 0.04, 0, 0.2); }); }),
  embaralhar: () => make(1.3, ROOM, (m) => { for (let i = 0; i < 22; i++) m.add(0.02 + i * 0.027 + rand() * 0.006, flick(), 0.32 + 0.2 * Math.sin((i / 22) * Math.PI), i % 2 ? 0.3 : -0.3, 0.2); m.add(0.78, knock(230), 0.35, 0, 0.3); m.add(0.78, flick(), 0.7, 0, 0.3); }),
  carta: () => make(0.5, ROOM, (m) => { m.add(0, burst(0.16, hit(0.05, 0.1), (t) => 2200 + t * 14000, 'band', 0.9), 0.5, 0, 0.2); m.add(0.13, knock(260), 0.4, 0, 0.3); m.add(0.13, flick(), 0.6, 0, 0.2); }),
  espada: () => make(1.9, STONE, (m) => { m.add(0, burst(0.5, (t) => Math.min(1, t / 0.32) * (t > 0.36 ? Math.exp(-(t - 0.36) * 18) : 1), (t) => 2400 + t * 9500, 'band', 4), 0.6, -0.1, 0.4); m.add(0.34, steel(1650, 1.3), 0.28, 0.1, 0.5); }),
  adaga: () => make(1.1, ROOM, (m) => { m.add(0, burst(0.26, (t) => Math.sin(Math.min(1, t / 0.26) * Math.PI) ** 2, (t) => 1300 + t * 9000, 'band', 2.5), 0.8, -0.4, 0.2); m.add(0.25, knock(190), 0.8, 0.15, 0.3); m.add(0.25, steel(2650, 0.5), 0.22, 0.15, 0.3); m.add(0.25, burst(0.05, hit(0.001, 0.03), () => 3000), 0.8, 0.15, 0.3); }),
  porta: () => make(2.5, STONE, (m) => {
    // Dobradiça: atrito em soquinhos cada vez mais rápidos, depois o baque da folha.
    let t = 0.05; for (let i = 0; i < 46 && t < 1.05; i++) { m.add(t, modes(310 + i * 5 + rand() * 30, 0.06, [[1, 1, 0.04], [2.1, 0.7, 0.03], [3.3, 0.5, 0.02]]), 0.1 + 0.1 * Math.sin((i / 46) * Math.PI), -0.2, 0.4); t += 0.042 - i * 0.0005 + rand() * 0.008; }
    m.add(1.18, drum(62, 0.7, 0.8), 0.9, 0, 0.6); m.add(1.18, knock(140), 0.7, 0, 0.5); m.add(1.27, steel(720, 0.25), 0.12, 0.2, 0.5);
  }),
  passos: () => make(1.9, STONE, (m) => { [0, 0.42, 0.86].forEach((t, i) => { m.add(t, stack(0.25, [[0, knock(105), 0.8], [0, burst(0.1, hit(0.003, 0.05), () => 850, 'low'), 0.9], [0.06, burst(0.12, hit(0.03, 0.08), () => 2600), 0.14]]), 0.65 - i * 0.05, -0.5 + i * 0.4, 0.55); }); }),
  trovao: () => make(6, [4, 900, 0.7], (m) => { for (let i = 0; i < 9; i++) { const t = i * 0.24 + rand() * 0.2; m.add(t, burst(2.6, hit(0.05 + rand() * 0.2, 1.4 + rand()), (x) => 260 - x * 50, 'low', 0.6), 0.9 * Math.exp(-i * 0.24), rand() * 1.4 - 0.7, 0.5); } m.add(0.05, burst(0.4, hit(0.01, 0.3), (t) => 900 - t * 1500, 'low'), 0.35, 0.2, 0.6); }),
  soco: () => make(1, ROOM, (m) => { m.add(0, drum(74, 0.5, 0.9), 0.95, 0, 0.4); m.add(0, knock(165), 0.75, 0, 0.3); for (let i = 0; i < 3; i++) m.add(0.05 + i * 0.05, coin(2700 + rand() * 900, 0.12), 0.07, 0.4 - i * 0.3, 0.3); }),
  pergaminho: () => make(1.1, ROOM, (m) => { for (let i = 0; i < 34; i++) { const f = 1700 + rand() * 4200; m.add(0.02 + (i / 34) ** 0.8 * 0.7 + rand() * 0.02, burst(0.05, hit(0.004, 0.03 + rand() * 0.02), () => f, 'band', 1.2), 0.18 + rand() * 0.42, rand() * 0.8 - 0.4, 0.2); } m.add(0, burst(0.75, (t) => 0.35 * Math.sin(Math.min(1, t / 0.75) * Math.PI), () => 3300, 'band', 0.7), 0.35, 0, 0.2); }),
  /** Pequeno tema da revelação: quarta suspensa que resolve para ré. */
  revelacao: () => make(3.6, STONE, (m) => { ['A4', 'D5', 'E5', 'A5'].forEach((x, i) => m.add(i * 0.095, plucked(n(x), 2.6, { decay: 2.4, bright: 0.6 }), 0.34, -0.3 + i * 0.2, 0.7)); for (const x of ['D3', 'A3', 'F4']) m.add(0.3, bowed(n(x), 1.4, { attack: 0.35, release: 1, bright: 0.8 }), 0.2, 0, 0.6); m.add(0.34, modes(hz(n('D5')) / 2, 3, BELL), 0.12, 0, 0.8); }),
  confirmar: () => make(0.8, ROOM, (m) => { m.add(0, knock(310), 0.4, 0, 0.2); m.add(0, plucked(n('D4'), 0.6, { decay: 0.6, bright: 0.5 }), 0.4, -0.1, 0.3); m.add(0.07, plucked(n('A4'), 0.6, { decay: 0.6, bright: 0.5 }), 0.35, 0.1, 0.3); }),
  acusacao: () => make(2.8, STONE, (m) => { m.add(0, drum(48, 1.2, 0.7), 0.85, 0, 0.5); for (const [x, p] of [['D3', -0.3], ['Eb3', 0.3], ['A3', 0], ['G#4', 0.1]] as const) m.add(0.02, bowed(n(x), 1, { attack: 0.03, release: 0.9, bright: 1.2, tremolo: 13, vibrato: 0 }), 0.24, p, 0.5); }),
  eliminacao: () => make(5, [3.4, 2600, 0.6], (m) => { m.add(0, drum(44, 1.8, 0.3), 0.8, 0, 0.6); [['D3', 0, 0.9], ['C3', 0.8, 0.8], ['Bb2', 1.5, 0.8], ['A2', 2.2, 1.6]].forEach(([x, t, d]) => m.add(t as number, bowed(n(x as string), d as number, { attack: 0.14, release: 0.8, bright: 0.8 }), 0.45, -0.1, 0.6)); for (const x of ['D3', 'F3', 'A3']) m.add(0.3, choir(n(x), 2.8, 'u', 0.9, 1.2), 0.2, 0, 0.8); m.add(0, modes(hz(n('A3')) / 2, 4.5, BELL), 0.12, 0, 0.8); }),
  verdade: () => make(2.6, STONE, (m) => { ['D4', 'F#4', 'A4', 'D5'].forEach((x, i) => { m.add(0.05 * i, plucked(n(x), 2.2, { decay: 2.2, bright: 0.55 }), 0.36, -0.3 + i * 0.2, 0.5); m.add(0.05, bowed(n(x), 0.9, { attack: 0.12, release: 0.8 }), 0.13, 0.3 - i * 0.2, 0.6); }); }),
  mentira: () => make(2.6, STONE, (m) => { [['A3', 0], ['G#3', 0.16], ['F3', 0.32], ['D3', 0.5]].forEach(([x, t]) => m.add(t as number, bowed(n(x as string), t === 0.5 ? 0.9 : 0.14, { attack: 0.02, release: t === 0.5 ? 0.8 : 0.1, bright: 1.1 }), 0.5, -0.1, 0.5)); m.add(0.5, bowed(n('Eb3'), 0.9, { attack: 0.03, release: 0.8 }), 0.3, 0.2, 0.5); m.add(0.5, drum(50, 1, 0.6), 0.75, 0, 0.5); }),
  vitoria: () => make(11, [3.6, 3600, 0.5], (m) => {
    const b = 0.62; const prog: [string[], number, number][] = [[['D3', 'A3', 'D4', 'F4'], 0, 2], [['Bb2', 'F3', 'D4', 'F4'], 2, 2], [['C3', 'G3', 'E4', 'G4'], 4, 2], [['D3', 'A3', 'D4', 'F#4'], 6, 6]];
    for (const [c, at, d] of prog) { c.forEach((x, i) => { m.add(at * b, bowed(n(x), d * b * 0.98, { attack: 0.08, release: 0.9, bright: 1.1 }), 0.24, -0.45 + i * 0.3, 0.45); m.add(at * b, choir(n(x) + (i > 1 ? 12 : 0), d * b * 0.95, 'a', 0.25, 1.3), 0.17, 0.45 - i * 0.3, 0.8); }); m.add(at * b, bowed(n(c[0] as string) - 12, d * b, { attack: 0.1, release: 1, bright: 0.8 }), 0.35, 0, 0.3); m.add(at * b, drum(50, 1.3, 0.4), 0.7, 0, 0.5); }
    [['A4', 0, 1], ['D5', 1, 1], ['F5', 2, 1.5], ['E5', 3.5, 0.5], ['E5', 4, 1], ['G5', 5, 1], ['F#5', 6, 1], ['A5', 7, 4]].forEach(([x, t, d]) => m.add((t as number) * b, bowed(n(x as string), (d as number) * b * 0.96, { attack: 0.07, release: 0.8, bright: 1.2, voices: 2 }), 0.3, 0.1, 0.55));
    for (let i = 0; i < 8; i++) m.add((5 + i * 0.125) * b, drum(105, 0.22, 0.4, 1.2), 0.08 + i * 0.03, 0.2, 0.3);
    for (const t of [6, 8]) m.add(t * b, modes(hz(n('D4')), 4.5, BELL), 0.1, 0, 0.9);
    ['D4', 'A4', 'D5', 'F#5', 'A5', 'D6'].forEach((x, i) => m.add((6 + i * 0.12) * b, plucked(n(x), 3.5, { decay: 3.2, bright: 0.55 }), 0.24, -0.5 + i * 0.2, 0.6));
  }),
  assassinato: () => make(3.8, [3, 2400, 0.55], (m) => { m.add(0, burst(0.24, (t) => (t / 0.24) ** 3, (t) => 900 + t * 14000, 'band', 1.5), 0.7, -0.3, 0.4); m.add(0.24, drum(40, 1.9, 0.9, 2.2), 1, 0, 0.6); m.add(0.24, steel(1900, 0.7), 0.2, 0.2, 0.5); for (const [x, p] of [['D2', 0], ['Ab2', -0.3], ['D3', 0.3], ['C#4', 0]] as const) m.add(0.25, bowed(n(x), 1.4, { attack: 0.02, release: 1.4, bright: 1.1, vibrato: 0 }), 0.3, p, 0.5); m.add(0.3, choir(n('D3'), 1.4, 'a', 0.1, 1.4), 0.22, 0, 0.8); }),
  clique: () => make(0.14, null, (m) => { m.add(0, knock(520), 0.4); m.add(0, burst(0.02, hit(0.001, 0.012), () => 3200), 0.3); }),
  pacto: () => make(2.4, STONE, (m) => { m.add(0, knock(240), 0.45, 0, 0.3); ['D4', 'A4', 'F5'].forEach((x, i) => m.add(0.08 + i * 0.1, plucked(n(x), 2, { decay: 2, bright: 0.45 }), 0.34, i * 0.3 - 0.3, 0.6)); for (const x of ['D3', 'A3']) m.add(0.1, choir(n(x), 0.9, 'o', 0.3, 0.9), 0.24, 0, 0.7); }),
  sino: () => make(3.4, STONE, (m) => { m.add(0, modes(hz(n('D5')) / 2, 3.2, BELL, 0.002), 0.3, 0, 0.5); }),
};
