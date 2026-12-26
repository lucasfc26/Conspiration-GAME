/**
 * Gera toda a trilha e os efeitos: npm run assets:audio
 * Cada arquivo é medido antes de ser gravado; um pico estourado, silêncio ou emenda audível interrompe a geração.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createMp3Encoder } from 'wasm-media-encoders';
import { EFFECTS } from './effects.ts';
import * as music from './music.ts';
import { reseed, SR } from './synth.ts';

const ROOT = new URL('../../', import.meta.url);
const OUT = new URL('apps/web/public/assets/audio/', ROOT);
const TRACKS = ['menu', 'salao', 'partida', 'tensao', 'ambiente'] as const;
/** Sobra periódica nas duas pontas: como o conteúdo se repete, o atraso do codec MP3 não afeta a emenda. */
const PAD = 0.3;
/** Volume médio alvo (dBFS RMS das partes com som). */
const TARGET: Record<string, number> = { menu: -19, salao: -21, partida: -21, tensao: -18, ambiente: -30 };

interface Stereo { l: Float32Array; r: Float32Array }
const measure = ({ l, r }: Stereo) => {
  let peak = 0; let dc = 0; const win = Math.round(SR * 0.05); const levels: number[] = [];
  for (let i = 0; i < l.length; i += win) { let e = 0; const end = Math.min(l.length, i + win); for (let j = i; j < end; j++) { const a = l[j] as number; const b = r[j] as number; peak = Math.max(peak, Math.abs(a), Math.abs(b)); dc += a + b; e += (a * a + b * b) / 2; } levels.push(e / (end - i)); }
  const loud = levels.filter((x) => x > 1e-6);
  return { peak, dc: dc / l.length / 2, rms: 10 * Math.log10(loud.reduce((a, b) => a + b, 0) / Math.max(1, loud.length)), min: 10 * Math.log10(Math.min(...levels) + 1e-12) };
};
const scale = (s: Stereo, g: number) => { for (const ch of [s.l, s.r]) for (let i = 0; i < ch.length; i++) { const x = (ch[i] as number) * g; const a = Math.abs(x); ch[i] = a < 0.7 ? x : Math.sign(x) * (0.7 + 0.25 * Math.tanh((a - 0.7) / 0.25)); } };

const save = async (path: string, s: Stereo, kbps: 64 | 96 | 128) => {
  const enc = await createMp3Encoder();
  enc.configure({ sampleRate: SR, channels: 2, bitrate: kbps });
  const parts: Uint8Array[] = [];
  for (let i = 0; i < s.l.length; i += SR) parts.push(enc.encode([s.l.subarray(i, i + SR), s.r.subarray(i, i + SR)]).slice());
  parts.push(enc.finalize().slice());
  writeFileSync(new URL(path, OUT), Buffer.concat(parts));
};
const fail = (name: string, why: string) => { throw new Error(`${name}: ${why}`); };

const track = async (name: (typeof TRACKS)[number]) => {
  reseed(name.length * 7919 + name.charCodeAt(0));
  const piece = music[name]();
  piece.mix.hall(...piece.hall);
  const s: Stereo = piece.mix.loop(piece.seconds);
  const before = measure(s);
  scale(s, 10 ** (((TARGET[name] as number) - before.rms) / 20));
  const m = measure(s);
  // Emenda: o salto entre a última e a primeira amostra não pode destoar dos saltos vizinhos.
  const n = s.l.length; let usual = 0; for (let i = 1; i < 2000; i++) usual = Math.max(usual, Math.abs((s.l[i] as number) - (s.l[i - 1] as number)), Math.abs((s.l[n - i] as number) - (s.l[n - i - 1] as number)));
  const seam = Math.abs((s.l[0] as number) - (s.l[n - 1] as number));
  if (m.peak > 0.96) fail(name, `pico ${m.peak}`); if (seam > usual * 1.5) fail(name, `emenda ${seam} contra ${usual}`); if (m.min < -60) fail(name, `buraco de silêncio (${m.min.toFixed(0)} dB)`); if (Math.abs(m.dc) > 0.003) fail(name, `desvio DC ${m.dc}`);
  const p = Math.round(PAD * SR); const wrap = (c: Float32Array) => { const o = new Float32Array(n + 2 * p); o.set(c.subarray(n - p)); o.set(c, p); o.set(c.subarray(0, p), n + p); return o; };
  await save(`${name}.mp3`, { l: wrap(s.l), r: wrap(s.r) }, name === 'ambiente' ? 96 : 128);
  writeFileSync(new URL(`.${name}.json`, OUT), JSON.stringify(n / SR));
  console.log(`${name.padEnd(12)} ${(n / SR).toFixed(1)} s  pico ${m.peak.toFixed(2)}  rms ${m.rms.toFixed(1)} dB  trecho mais baixo ${m.min.toFixed(0)} dB`);
};

const effects = async () => {
  for (const [name, make] of Object.entries(EFFECTS)) {
    reseed(name.length * 104729 + name.charCodeAt(1));
    const mix = make(); const s: Stereo = { l: mix.l, r: mix.r };
    const fade = Math.min(s.l.length / 4, SR * 0.4); for (const ch of [s.l, s.r]) for (let i = 0; i < fade; i++) ch[ch.length - 1 - i] = (ch[ch.length - 1 - i] as number) * (i / fade);
    const m0 = measure(s); if (!(m0.peak > 0.01)) fail(name, 'sem som');
    scale(s, (name === 'clique' ? 0.45 : 0.82) / m0.peak); const m = measure(s);
    if (m.peak > 0.96 || Math.abs(m.dc) > 0.01) fail(name, `pico ${m.peak}, DC ${m.dc}`);
    await save(`efeitos/${name}.mp3`, s, 96);
    console.log(`${name.padEnd(12)} ${(s.l.length / SR).toFixed(1)} s  pico ${m.peak.toFixed(2)}  rms ${m.rms.toFixed(1)} dB`);
  }
};

mkdirSync(new URL('efeitos/', OUT), { recursive: true });
const only = process.argv[2];
if (only === 'efeitos') await effects();
else if (only) await track(only as (typeof TRACKS)[number]);
else {
  const run = (arg: string) => new Promise<void>((ok, no) => spawn(process.execPath, [fileURLToPath(import.meta.url), arg], { stdio: 'inherit' }).on('exit', (code) => (code ? no(new Error(`Falhou: ${arg}`)) : ok())));
  await Promise.all([...TRACKS, 'efeitos'].map(run));
  const { rmSync } = await import('node:fs');
  const loops = Object.fromEntries(TRACKS.map((t) => { const f = new URL(`.${t}.json`, OUT); const v = JSON.parse(readFileSync(f, 'utf8')) as number; rmSync(f); return [t, v]; }));
  writeFileSync(new URL('apps/web/src/services/audio-manifest.json', ROOT), `${JSON.stringify({ loopStart: PAD / 2, loops }, null, 2)}\n`);
}
