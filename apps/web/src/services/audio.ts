import { usePreferences } from '../stores/preferences';
import manifest from './audio-manifest.json';

export const TRACKS = ['menu', 'salao', 'partida', 'tensao'] as const;
export type Track = (typeof TRACKS)[number];
export const SOUNDS = [
  'moeda', 'embaralhar', 'carta', 'espada', 'adaga', 'porta', 'passos', 'trovao', 'soco', 'pergaminho', 'revelacao', 'confirmar',
  'acusacao', 'eliminacao', 'verdade', 'mentira', 'vitoria', 'assassinato', 'clique', 'pacto', 'sino',
] as const;
export type Sound = (typeof SOUNDS)[number];

/**
 * Mixer com três canais independentes. As músicas trocam por fusão e a de tensão
 * entra por cima, abaixando a trilha da partida.
 */
class AudioDirector {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private readonly bus = {} as Record<'music' | 'effects' | 'ambience', GainNode>;
  private readonly buffers = new Map<string, Promise<AudioBuffer | null>>();
  private playing: { track: Track; source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private wanted: Track | null = null;

  /** Navegadores só liberam áudio depois de um gesto da pessoa. */
  unlock = () => {
    if (this.ctx) { void this.ctx.resume(); return; }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.ratio.value = 12;
    this.master.connect(limiter).connect(ctx.destination);
    for (const name of ['music', 'effects', 'ambience'] as const) {
      this.bus[name] = ctx.createGain();
      this.bus[name].connect(this.master);
    }
    this.applyVolumes();
    usePreferences.subscribe(() => this.applyVolumes());
    document.addEventListener('visibilitychange', () => { void (document.hidden ? ctx.suspend() : ctx.resume()); });
    void this.startAmbience();
    if (this.wanted) { const t = this.wanted; this.wanted = null; this.music(t); }
    for (const s of SOUNDS) void this.load(`efeitos/${s}`);
  };

  private applyVolumes() {
    if (!this.ctx) return;
    const p = usePreferences.getState();
    const now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(p.muted ? 0 : 1, now, 0.05);
    // Curva quadrática: o controle deslizante soa linear ao ouvido.
    this.bus.music.gain.setTargetAtTime(p.music ** 2, now, 0.05);
    this.bus.effects.gain.setTargetAtTime(p.effects ** 2, now, 0.05);
    this.bus.ambience.gain.setTargetAtTime(p.ambience ** 2, now, 0.05);
  }

  private load(name: string): Promise<AudioBuffer | null> {
    const cached = this.buffers.get(name);
    if (cached) return cached;
    const { ctx } = this;
    const job = !ctx ? Promise.resolve(null) : fetch(`${import.meta.env.BASE_URL}assets/audio/${name}.mp3`)
      .then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.arrayBuffer(); })
      .then((data) => ctx.decodeAudioData(data))
      .catch((error: unknown) => { console.warn(`Áudio indisponível: ${name}`, error); this.buffers.delete(name); return null; });
    this.buffers.set(name, job);
    return job;
  }

  private async startAmbience() {
    const buffer = await this.load('ambiente');
    if (!buffer || !this.ctx) return;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    this.loop(source, 'ambiente');
    source.connect(this.bus.ambience);
    source.start(0, manifest.loopStart);
  }

  /** O arquivo sobra dos dois lados do laço, então a emenda não depende do atraso que o MP3 acrescenta. */
  private loop(source: AudioBufferSourceNode, name: Track | 'ambiente') {
    source.loop = true;
    source.loopStart = manifest.loopStart;
    source.loopEnd = manifest.loopStart + manifest.loops[name];
  }

  music(track: Track, fade = 1.6) {
    if (this.wanted === track) return;
    this.wanted = track;
    if (!this.ctx) return;
    void this.load(track).then((buffer) => {
      const { ctx } = this;
      if (!buffer || !ctx || this.wanted !== track) return;
      const now = ctx.currentTime;
      const old = this.playing;
      if (old) {
        old.gain.gain.setTargetAtTime(0, now, fade / 3);
        old.source.stop(now + fade * 2);
      }
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(1, now, fade / 3);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      this.loop(source, track);
      source.connect(gain).connect(this.bus.music);
      source.start(0, manifest.loopStart);
      this.playing = { track, source, gain };
    });
  }

  /** Abaixa a música por um instante para dar espaço à cena. */
  duck(seconds: number, level = 0.25) {
    if (!this.ctx || !this.playing) return;
    const g = this.playing.gain.gain;
    const now = this.ctx.currentTime;
    g.setTargetAtTime(level, now, 0.12);
    g.setTargetAtTime(1, now + seconds, 0.5);
  }

  /** `delay` alinha o som ao instante da animação, em segundos. */
  play(sound: Sound, volume = 1, delay = 0) {
    const { ctx } = this;
    if (!ctx || ctx.state !== 'running') return;
    void this.load(`efeitos/${sound}`).then((buffer) => {
      if (!buffer) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = 0.98 + Math.random() * 0.04;
      const gain = ctx.createGain();
      gain.gain.value = volume;
      source.connect(gain).connect(sound === 'trovao' ? this.bus.ambience : this.bus.effects);
      source.start(ctx.currentTime + delay);
    });
  }
}

export const audio = new AudioDirector();
