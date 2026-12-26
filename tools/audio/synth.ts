/** Síntese sonora do zero: cordas friccionadas e dedilhadas, coro, percussão, ruído e sala. Tudo determinístico. */
export const SR = 44100;
const TAU = Math.PI * 2;

let seed = 1;
export const reseed = (n: number) => { seed = n >>> 0 || 1; };
export const rand = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const noise = () => rand() * 2 - 1;
export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** "D4", "Bb3", "C#5" → número MIDI. */
export const midi = (name: string) => {
  const m = /^([A-G])([#b]?)(\d)$/.exec(name);
  if (!m) throw new Error(`Nota inválida: ${name}`);
  return (STEP[m[1] as string] as number) + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12;
};

type Kind = 'low' | 'high' | 'band' | 'peak';
/** Filtro biquad (receitas de R. Bristow-Johnson). */
export class Biquad {
  private b0 = 0; private b1 = 0; private b2 = 0; private a1 = 0; private a2 = 0; private z1 = 0; private z2 = 0;
  private readonly kind: Kind;
  constructor(kind: Kind, f: number, q = 0.707, gainDb = 0) { this.kind = kind; this.set(f, q, gainDb); }
  set(f: number, q = 0.707, gainDb = 0) {
    const w = (TAU * Math.min(f, SR * 0.45)) / SR;
    const c = Math.cos(w); const al = Math.sin(w) / (2 * q);
    let [b0, b1, b2, a0, a1, a2] = [0, 0, 0, 1 + al, -2 * c, 1 - al];
    if (this.kind === 'low') [b0, b1, b2] = [(1 - c) / 2, 1 - c, (1 - c) / 2];
    else if (this.kind === 'high') [b0, b1, b2] = [(1 + c) / 2, -(1 + c), (1 + c) / 2];
    else if (this.kind === 'band') [b0, b1, b2] = [al, 0, -al];
    else { const A = 10 ** (gainDb / 40); [b0, b1, b2, a0, a1, a2] = [1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A]; }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
  }
  run(x: number) { const y = this.b0 * x + this.z1; this.z1 = this.b1 * x - this.a1 * y + this.z2; this.z2 = this.b2 * x - this.a2 * y; return y; }
}

/** Mesa estéreo com um envio para a reverberação. */
export class Mix {
  readonly n: number;
  readonly l: Float32Array; readonly r: Float32Array; readonly sl: Float32Array; readonly sr: Float32Array;
  constructor(seconds: number) { this.n = Math.ceil(seconds * SR); [this.l, this.r, this.sl, this.sr] = [0, 0, 0, 0].map(() => new Float32Array(this.n)) as [Float32Array, Float32Array, Float32Array, Float32Array]; }
  add(at: number, mono: Float32Array, gain = 1, pan = 0, send = 0.3) {
    const start = Math.round(at * SR);
    const a = ((pan + 1) * Math.PI) / 4;
    const gl = Math.cos(a) * gain; const gr = Math.sin(a) * gain;
    for (let i = 0; i < mono.length; i++) {
      const j = start + i;
      if (j < 0 || j >= this.n) continue;
      const v = mono[i] as number;
      this.l[j] = (this.l[j] as number) + v * gl; this.r[j] = (this.r[j] as number) + v * gr;
      this.sl[j] = (this.sl[j] as number) + v * gl * send; this.sr[j] = (this.sr[j] as number) + v * gr * send;
    }
  }
  /** Sala de pedra: 8 linhas de atraso realimentadas por uma matriz de Householder. */
  hall(seconds = 2.8, damp = 3600, wet = 1) {
    const len = [1487, 1693, 1907, 2131, 2381, 2657, 2953, 3299];
    const lines = len.map((d) => new Float32Array(d));
    const lp = len.map(() => 0);
    const g = len.map((d) => 10 ** ((-3 * d) / SR / seconds));
    const k = 1 - Math.exp((-TAU * damp) / SR);
    const pre = Math.round(0.022 * SR);
    const hpL = new Biquad('high', 110); const hpR = new Biquad('high', 110);
    for (let i = 0; i < this.n; i++) {
      const inL = i >= pre ? hpL.run(this.sl[i - pre] as number) : 0;
      const inR = i >= pre ? hpR.run(this.sr[i - pre] as number) : 0;
      const out = lines.map((line) => line[i % line.length] as number);
      const sum = (out.reduce((a, b) => a + b, 0) * 2) / 8;
      let wl = 0; let wr = 0;
      for (let j = 0; j < 8; j++) {
        const v = ((out[j] as number) - sum) * (g[j] as number) + (j % 2 ? inR : inL) * 0.5;
        lp[j] = (lp[j] as number) + k * (v - (lp[j] as number));
        const line = lines[j] as Float32Array;
        line[i % line.length] = lp[j] as number;
        if (j % 2) wr += (out[j] as number) * (j % 4 === 1 ? 1 : -1); else wl += (out[j] as number) * (j % 4 === 0 ? 1 : -1);
      }
      this.l[i] = (this.l[i] as number) + wl * wet; this.r[i] = (this.r[i] as number) + wr * wet;
    }
    return this;
  }
  /** Dobra a cauda sobre o começo: o fim do trecho emenda no início sem corte. */
  loop(seconds: number) {
    const n = Math.round(seconds * SR);
    for (const ch of [this.l, this.r]) for (let i = n; i < this.n; i++) ch[i % n] = (ch[i % n] as number) + (ch[i] as number);
    return { l: this.l.slice(0, n), r: this.r.slice(0, n) };
  }
}

const buffer = (seconds: number) => new Float32Array(Math.ceil(seconds * SR));

export interface Bow { attack?: number; release?: number; bright?: number; vibrato?: number; tremolo?: number; voices?: number }
/** Corda friccionada: dentes de serra levemente desafinados, vibrato tardio, ressonâncias de caixa e ruído do arco. */
export const bowed = (note: number, dur: number, { attack = 0.22, release = 0.4, bright = 1, vibrato = 1, tremolo = 0, voices = 3 }: Bow = {}) => {
  const f = hz(note);
  const out = buffer(dur + release);
  const phase = Array.from({ length: voices }, () => rand());
  const detune = phase.map((_, i) => 1 + (i - (voices - 1) / 2) * 0.0022 + noise() * 0.0006);
  const rate = 5 + rand() * 0.7; const vp = rand() * TAU;
  const lp = new Biquad('low', 900); const lp2 = new Biquad('low', 5200);
  const body = [new Biquad('peak', 280, 1.6, 5), new Biquad('peak', 460, 2.2, 4), new Biquad('peak', 1100, 1.4, -3), new Biquad('peak', 2500, 1.2, 3)];
  const hiss = new Biquad('band', Math.min(5000, f * 5), 0.8);
  const hp = new Biquad('high', Math.max(45, f * 0.6));
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    const env = Math.min(1, t / attack) ** 1.3 * (t > dur ? Math.max(0, 1 - (t - dur) / release) ** 1.6 : 1);
    const swell = 0.86 + 0.14 * Math.sin((Math.PI * Math.min(t, dur)) / Math.max(dur, 0.01));
    const vib = 1 + Math.sin(TAU * rate * t + vp) * 0.0036 * vibrato * Math.min(1, Math.max(0, (t - 0.25) / 0.6));
    if (i % 64 === 0) lp.set((500 + f * 3.4) * bright * (0.55 + 0.45 * env), 0.6);
    let s = 0;
    for (let v = 0; v < voices; v++) {
      const inc = (f * (detune[v] as number) * vib) / SR;
      let p = (phase[v] as number) + inc; if (p >= 1) p -= 1; phase[v] = p;
      // Correção polyBLEP para não gerar chiado metálico (aliasing).
      let saw = 2 * p - 1;
      if (p < inc) { const x = p / inc; saw -= x + x - x * x - 1; } else if (p > 1 - inc) { const x = (p - 1) / inc; saw -= x * x + x + x + 1; }
      s += saw;
    }
    s = s / voices + hiss.run(noise()) * 0.05;
    for (const b of body) s = b.run(s);
    const trem = tremolo ? 0.45 + 0.55 * Math.abs(Math.sin(Math.PI * tremolo * t)) : 1;
    out[i] = hp.run(lp2.run(lp.run(s))) * env * swell * trem * 0.5;
  }
  return out;
};

export interface Pluck { decay?: number; bright?: number; pick?: number }
/** Corda dedilhada (Karplus-Strong com afinação fracionária): alaúde, harpa e pizzicato conforme decaimento e brilho. */
export const plucked = (note: number, dur: number, { decay = 2.5, bright = 0.5, pick = 0.18 }: Pluck = {}) => {
  const f = hz(note);
  const out = buffer(dur);
  const period = SR / f - 0.5;
  // O atraso total é o anel inteiro + o passa-tudo; frações pequenas demais soam metálicas, então ficam entre 0,2 e 1,2.
  const size = Math.floor(period - 0.2); const frac = period - size;
  const line = new Float32Array(size);
  let prev = 0;
  for (let i = 0; i < line.length; i++) { prev += (noise() - prev) * (0.15 + bright * 0.75); line[i] = prev; }
  const comb = Math.max(1, Math.floor(size * pick)); const src = line.slice();
  for (let i = 0; i < line.length; i++) line[i] = (src[i] as number) - (src[(i + comb) % line.length] as number) * 0.8;
  const mean = line.reduce((a, b) => a + b, 0) / line.length;
  for (let i = 0; i < line.length; i++) line[i] = (line[i] as number) - mean;
  const g = 10 ** (-3 / (f * decay));
  const body = [new Biquad('peak', 190, 1.4, 4), new Biquad('peak', 420, 2, 3)];
  const N = line.length; let last = 0; let ap = 0; let apIn = 0;
  const c = (1 - frac) / (1 + frac);
  for (let i = 0; i < out.length; i++) {
    const v = line[i % N] as number;
    const avg = 0.5 * (v + last); last = v;
    ap = c * avg + apIn - c * ap; apIn = avg;
    line[i % N] = ap * g;
    let s = v; for (const b of body) s = b.run(s);
    out[i] = s * Math.min(1, (out.length - i) / (0.05 * SR)) * Math.min(1, i / 20);
  }
  // Mesma intensidade em qualquer altura.
  let peak = 0; for (const v of out) peak = Math.max(peak, Math.abs(v));
  if (peak) for (let i = 0; i < out.length; i++) out[i] = ((out[i] as number) / peak) * 0.7;
  return out;
};

const VOWEL = { a: [[700, 1], [1150, 0.5], [2600, 0.16]], o: [[430, 1], [800, 0.42], [2500, 0.07]], u: [[320, 1], [640, 0.2], [2300, 0.03]] } as const;
/** Coro discreto: vozes de serra filtradas por formantes. */
export const choir = (note: number, dur: number, vowel: keyof typeof VOWEL = 'o', attack = 0.9, release = 1.2) => {
  const f = hz(note); const out = buffer(dur + release);
  const V = Array.from({ length: 5 }, () => ({ p: rand(), d: 1 + noise() * 0.005, r: 4.6 + rand() * 1.2, w: rand() * TAU }));
  const form = VOWEL[vowel].map(([fr, g]) => ({ b: new Biquad('band', Math.max(fr, f), 5), g }));
  const lp = new Biquad('low', 3200);
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    const env = Math.min(1, t / attack) ** 1.5 * (t > dur ? Math.max(0, 1 - (t - dur) / release) ** 1.5 : 1);
    let s = 0;
    for (const v of V) { v.p = (v.p + (f * v.d * (1 + 0.005 * Math.sin(TAU * v.r * t + v.w))) / SR) % 1; s += 2 * v.p - 1; }
    s = s / 5 + noise() * 0.03;
    let y = 0; for (const x of form) y += x.b.run(s) * x.g;
    out[i] = lp.run(y) * env * 1.5;
  }
  return out;
};

/** Tambor de pele: queda rápida de afinação e estalo filtrado. */
export const drum = (f: number, dur: number, snap = 0.3, bend = 1.6) => {
  const out = buffer(dur); let p = 0; const bp = new Biquad('low', 1400); const hit = new Biquad('band', f * 7, 1);
  for (let i = 0; i < out.length; i++) {
    const t = i / SR; p += (f * (1 + (bend - 1) * Math.exp(-t * 28))) / SR;
    const e = Math.exp((-t * 5.5) / dur);
    out[i] = (Math.sin(TAU * p) + 0.35 * Math.sin(TAU * p * 1.59) * Math.exp(-t * 14)) * e * 0.8 * Math.min(1, i / 60) + (bp.run(noise()) * 0.7 + hit.run(noise())) * snap * Math.exp(-t * 45);
  }
  return out;
};

/** Corpos rígidos (sino, metal, madeira) como soma de modos: [razão, ganho, duração em s]. */
export const modes = (f: number, dur: number, list: readonly (readonly [number, number, number])[], attack = 0.001) => {
  const out = buffer(dur); const ph = list.map(() => rand() * TAU);
  for (let i = 0; i < out.length; i++) {
    const t = i / SR; let s = 0;
    list.forEach(([r, g, d], k) => { if (f * r < 16000) s += Math.sin(TAU * f * r * t + (ph[k] as number)) * g * Math.exp((-4.6 * t) / d); });
    out[i] = s * Math.min(1, t / attack) * Math.min(1, (out.length - i) / 400);
  }
  return out;
};
export const BELL = [[0.5, 0.5, 5], [1, 0.9, 4], [1.19, 0.55, 3], [1.5, 0.35, 2.4], [2, 0.6, 2.2], [2.52, 0.3, 1.4], [2.67, 0.25, 1.2], [3.01, 0.22, 1], [4.17, 0.15, 0.6], [5.43, 0.09, 0.4]] as const;

/** Ruído moldado por envelope e filtro, ambos funções do tempo. */
export const burst = (dur: number, env: (t: number) => number, cutoff: (t: number) => number, kind: Kind = 'band', q = 1) => {
  const out = buffer(dur); const f = new Biquad(kind, cutoff(0), q);
  for (let i = 0; i < out.length; i++) { const t = i / SR; if (i % 32 === 0) f.set(Math.max(30, cutoff(t)), q); out[i] = f.run(noise()) * env(t); }
  return out;
};
export const hit = (a: number, d: number) => (t: number) => Math.min(1, t / a) * Math.exp((-4.6 * Math.max(0, t - a)) / d);

/** Junta sons mono em sequência: [instante, som, ganho]. */
export const stack = (dur: number, parts: readonly (readonly [number, Float32Array, number?])[]) => {
  const out = buffer(dur);
  for (const [at, s, g = 1] of parts) { const o = Math.round(at * SR); for (let i = 0; i < s.length && o + i < out.length; i++) out[o + i] = (out[o + i] as number) + (s[i] as number) * g; }
  return out;
};
