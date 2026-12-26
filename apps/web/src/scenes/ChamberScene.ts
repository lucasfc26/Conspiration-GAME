import Phaser from 'phaser';
import { CHARACTER_IDS, type PlayerId } from '@conspiracao/shared';
import art from '../game/art-manifest.json';
import { anchors, stage, type Anim, type StageDirector, type StageSeat, type StageState } from '../game/bridge';
import { seatLayout, type Seat } from '../game/layout';
import { audio } from '../services/audio';
import { usePreferences } from '../stores/preferences';

const { sprite: SPRITE, room: ROOM, table: TABLE, chair: CHAIR } = art;
const RATE: Record<Anim, number> = { idle: 4, talk: 7, accuse: 8, cheer: 7, defeat: 5, reveal: 8, gesture: 6 };
/** Quantas voltas cada animação dá antes de voltar ao repouso (-1 = contínua). */
const LOOPS: Record<Anim, number> = { idle: -1, talk: 3, accuse: 0, cheer: 5, defeat: 0, reveal: 0, gesture: 0 };
const HOLD: Partial<Record<Anim, number>> = { accuse: 700, reveal: 900 };
const DEPTH = { room: 0, glow: 2, top: 10, table: 20, cards: 24, flame: 26, front: 40, coins: 60, dust: 70, flash: 90 };

interface SeatNode {
  data: StageSeat;
  seat: Seat;
  body: Phaser.GameObjects.Sprite;
  chair: Phaser.GameObjects.Image | null;
  cards: Phaser.GameObjects.Image[];
  coins: Phaser.GameObjects.Image[];
  nextGesture: number;
}

export class ChamberScene extends Phaser.Scene implements StageDirector {
  private state: StageState | null = null;
  private readonly nodes = new Map<PlayerId, SeatNode>();
  private spot!: Phaser.GameObjects.Image;
  private lightning!: Phaser.GameObjects.Image;
  private veil!: Phaser.GameObjects.Rectangle;
  private dust!: Phaser.GameObjects.Particles.ParticleEmitter;
  private flickers: { image: Phaser.GameObjects.Image; base: number; phase: number }[] = [];
  /** Enquadramento atual e desejado: centro em pixels da arte e zoom em pixels de tela. */
  private readonly view = { x: ROOM.w / 2, y: 170, zoom: 1 };
  private focusIds: PlayerId[] | null = null;
  private jolt = 0;
  private settled = false;
  private nextStorm = 6000;

  constructor() { super('camara'); }

  preload() {
    this.load.setPath(`${import.meta.env.BASE_URL}assets`);
    this.load.image('camara', 'environments/camara.png');
    this.load.image('mesa', 'environments/mesa.png');
    this.load.image('cadeira', 'environments/cadeira.png');
    this.load.image('relampago', 'environments/relampago.png');
    this.load.image('halo', 'effects/halo.png');
    this.load.image('moeda-mesa', 'effects/moeda-mesa.png');
    this.load.spritesheet('tocha', 'effects/tocha.png', { frameWidth: 16, frameHeight: 24 });
    this.load.spritesheet('vela', 'effects/vela.png', { frameWidth: 6, frameHeight: 9 });
    this.load.spritesheet('moeda', 'effects/moeda.png', { frameWidth: 12, frameHeight: 12 });
    this.load.spritesheet('mini', 'cards/mini.png', { frameWidth: 22, frameHeight: 30 });
    for (const id of CHARACTER_IDS) this.load.spritesheet(id, `characters/${id}-sprite.png`, { frameWidth: SPRITE.w, frameHeight: SPRITE.h });
  }

  create() {
    this.cameras.main.setBackgroundColor('#07060d');
    this.add.image(0, 0, 'camara').setOrigin(0).setDepth(DEPTH.room);
    this.lightning = this.add.image(0, 0, 'relampago').setOrigin(0).setDepth(DEPTH.glow).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
    this.add.image(TABLE.x - TABLE.w / 2, TABLE.y - TABLE.ry - 10, 'mesa').setOrigin(0).setDepth(DEPTH.table);
    // O teto some na escuridão quando a tela é mais alta que a sala.
    this.add.graphics().fillGradientStyle(0x07060d, 0x07060d, 0x07060d, 0x07060d, 1, 1, 0, 0).fillRect(0, 0, ROOM.w, 46).setDepth(DEPTH.glow + 2);
    this.spot = this.add.image(0, 0, 'halo').setBlendMode(Phaser.BlendModes.ADD).setTint(0xd5a84b).setAlpha(0).setDepth(DEPTH.top - 1);
    this.veil = this.add.rectangle(0, 0, ROOM.w, ROOM.h, 0xffffff).setOrigin(0).setDepth(DEPTH.flash).setAlpha(0);
    this.createAnimations();
    this.createFlames();
    this.createWeather();
    this.scale.on(Phaser.Scale.Events.RESIZE, () => { this.settled = false; });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => stage.detach());
    stage.attach(this);
  }

  // ─── Preparação ───────────────────────────────────────────────────────────

  private createAnimations() {
    for (const id of CHARACTER_IDS) for (const side of ['front', 'back'] as const) {
      const offset = side === 'back' ? SPRITE.framesPerSide : 0;
      for (const [name, range] of Object.entries(SPRITE.animations)) {
        const [first, count] = range as [number, number];
        this.anims.create({
          key: `${id}:${side}:${name}`,
          frames: this.anims.generateFrameNumbers(id, { start: offset + first, end: offset + first + count - 1 }),
          frameRate: RATE[name as Anim],
          repeat: LOOPS[name as Anim],
        });
      }
    }
    this.anims.create({ key: 'tocha', frames: this.anims.generateFrameNumbers('tocha'), frameRate: 9, repeat: -1 });
    this.anims.create({ key: 'vela', frames: this.anims.generateFrameNumbers('vela'), frameRate: 7, repeat: -1 });
    this.anims.create({ key: 'moeda', frames: this.anims.generateFrameNumbers('moeda'), frameRate: 16, repeat: -1 });
  }

  private glow(x: number, y: number, size: number, alpha: number, tint: number, depth: number) {
    const image = this.add.image(x, y, 'halo').setBlendMode(Phaser.BlendModes.ADD).setTint(tint).setAlpha(alpha).setScale(size / 128).setDepth(depth);
    this.flickers.push({ image, base: alpha, phase: Math.random() * 100 });
  }

  private createFlames() {
    const flame = (x: number, y: number, key: 'tocha' | 'vela', depth: number) =>
      this.add.sprite(x, y, key).setOrigin(0.5, 1).setDepth(depth).play({ key, startFrame: Phaser.Math.Between(0, 3) });
    for (const [x, y] of ROOM.torches as [number, number][]) {
      flame(x, y, 'tocha', DEPTH.glow + 1);
      this.glow(x, y - 10, 120, 0.42, 0xff9a40, DEPTH.glow);
    }
    for (const [x, y] of ROOM.floorCandles as [number, number][]) {
      for (const dx of [-12, 0, 12]) flame(x + dx, y - 45, 'vela', DEPTH.glow + 1);
      this.glow(x, y - 48, 84, 0.3, 0xffa850, DEPTH.glow);
    }
    for (const [dx, dy] of ROOM.tableCandles as [number, number][]) {
      flame(TABLE.x + dx, TABLE.y + dy - 9, 'vela', DEPTH.flame);
      this.glow(TABLE.x + dx, TABLE.y + dy - 12, 60, 0.24, 0xffb25a, DEPTH.flame);
    }
    // Luz fraca e dourada sobre o trono vazio.
    this.glow(TABLE.x, 78, 150, 0.2, 0xffd070, DEPTH.glow);
  }

  private createWeather() {
    const g = this.make.graphics({}, false);
    g.fillStyle(0xffffff).fillRect(0, 0, 1, 5).generateTexture('chuva', 1, 5);
    g.clear().fillStyle(0xffffff).fillRect(0, 0, 1, 1).generateTexture('poeira', 1, 1);
    g.destroy();
    for (const x of ROOM.windows as number[]) {
      this.add.particles(0, 0, 'chuva', {
        x: { min: x - 16, max: x + 20 }, y: { min: 40, max: 52 }, speedY: { min: 170, max: 230 }, speedX: -22,
        lifespan: 300, frequency: 60, alpha: { start: 0.34, end: 0.12 }, tint: 0xa9c4ff,
      }).setDepth(DEPTH.glow);
    }
    this.dust = this.add.particles(0, 0, 'poeira', {
      x: { min: 220, max: 740 }, y: { min: 60, max: 330 }, speedX: { min: -4, max: 5 }, speedY: { min: -5, max: -1 },
      lifespan: 7000, frequency: 190, alpha: { start: 0, end: 0.5, ease: (t: number) => Math.sin(t * Math.PI) }, tint: [0xffd9a0, 0xffc070, 0xcfd6ff],
    }).setDepth(DEPTH.dust);
  }

  // ─── Direção (chamada pela interface) ─────────────────────────────────────

  apply(state: StageState) {
    const key = (s: StageState | null) => s?.seats.map((p) => `${p.id}/${p.avatar}`).join('|');
    const rebuilt = key(this.state) !== key(state) || this.state?.mode !== state.mode;
    if (this.state?.mode !== state.mode || JSON.stringify(this.state?.insets) !== JSON.stringify(state.insets)) this.settled = false;
    this.state = state;
    if (rebuilt) this.rebuild(state);
    for (const s of state.seats) this.refresh(s);
    const active = state.activeId ? this.nodes.get(state.activeId) : undefined;
    this.tweens.killTweensOf(this.spot);
    if (active) this.spot.setPosition(active.seat.x, active.seat.y - 44).setDepth(active.seat.back ? DEPTH.front - 1 : DEPTH.top - 1).setScale(1.05);
    this.tweens.add({ targets: this.spot, alpha: active ? 0.62 : 0, duration: 260 });
  }

  private rebuild(state: StageState) {
    for (const n of this.nodes.values()) [n.body, n.chair, ...n.cards, ...n.coins].forEach((o) => o?.destroy());
    this.nodes.clear();
    anchors.clear();
    const layout = seatLayout(state.seats.length, TABLE);
    state.seats.forEach((data, i) => {
      const seat = layout[i] as Seat;
      const depth = seat.back ? DEPTH.front + seat.y / 1000 : DEPTH.top + seat.y / 1000;
      const body = this.add.sprite(seat.x, seat.y - (seat.back ? 8 : 0), data.avatar).setOrigin(0.5, 1).setDepth(depth);
      const chair = seat.back ? this.add.image(seat.x, seat.y + CHAIR.h - 46, 'cadeira').setOrigin(0.5, 1).setDepth(depth + 0.0005) : null;
      this.nodes.set(data.id, { data, seat, body, chair, cards: [], coins: [], nextGesture: this.time.now + Phaser.Math.Between(2500, 12_000) });
      this.rest(this.nodes.get(data.id) as SeatNode);
    });
  }

  private side(n: SeatNode) { return n.seat.back ? 'back' : 'front'; }
  private rest(n: SeatNode) {
    if (!n.data.alive) {
      n.body.play(`${n.data.avatar}:${this.side(n)}:defeat`, true).setTint(0x4a4760).setAlpha(0.6);
    } else {
      n.body.clearTint().setAlpha(1).play({ key: `${n.data.avatar}:${this.side(n)}:idle`, startFrame: Phaser.Math.Between(0, 5) }, true);
    }
  }

  /** Ponto da mesa em frente a cada lugar. */
  private spotOnTable(seat: Seat) {
    const dx = seat.x - TABLE.x;
    const rim = TABLE.ry * Math.sqrt(Math.max(0.05, 1 - (dx / TABLE.rx) ** 2));
    return seat.back ? { x: TABLE.x + dx * 0.86, y: TABLE.y + rim - 20 } : { x: TABLE.x + dx * 0.84, y: TABLE.y - rim * 0.86 + 15 };
  }

  private refresh(data: StageSeat) {
    const n = this.nodes.get(data.id);
    if (!n) return;
    const wasAlive = n.data.alive;
    n.data = data;
    if (wasAlive !== data.alive) this.rest(n);
    const at = this.spotOnTable(n.seat);
    data.cards.forEach((c, i) => {
      const card = (n.cards[i] ??= this.add.image(0, 0, 'mini').setDepth(DEPTH.cards));
      const frame = c.lost && c.character ? 2 + CHARACTER_IDS.indexOf(c.character) : 0;
      card.setPosition(at.x - 9 + i * 13, at.y + (i ? 1 : 0)).setFrame(frame).setScale(0.62, 0.5).setAngle(i ? 5 : -5).setTint(c.lost ? 0x8f8796 : 0xffffff);
    });
    const count = Math.min(12, data.alive ? data.coins : 0);
    while (n.coins.length > count) n.coins.pop()?.destroy();
    for (let i = 0; i < count; i++) {
      const pile = Math.floor(i / 4);
      const coin = (n.coins[i] ??= this.add.image(0, 0, 'moeda-mesa').setScale(0.8));
      coin.setPosition(at.x + 17 + pile * 8 - (pile === 2 ? 12 : 0), at.y + 4 - (i % 4) * 2 + (pile === 2 ? 5 : 0)).setDepth(DEPTH.cards + 0.5 + pile * 0.1 + i * 0.001);
    }
  }

  anim(id: PlayerId, anim: Anim) {
    const n = this.nodes.get(id);
    if (!n || (!n.data.alive && anim !== 'defeat')) return;
    n.nextGesture = this.time.now + Phaser.Math.Between(7000, 16_000);
    n.body.play(`${n.data.avatar}:${this.side(n)}:${anim}`, true);
    n.body.off(Phaser.Animations.Events.ANIMATION_COMPLETE);
    if (anim === 'defeat') return;
    n.body.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => this.time.delayedCall(HOLD[anim] ?? 0, () => {
      if (this.nodes.get(id) === n && n.body.anims.getName().endsWith(anim)) this.rest(n);
    }));
  }

  coins(from: PlayerId | null, to: PlayerId | null, amount: number) {
    const place = (id: PlayerId | null) => {
      const n = id ? this.nodes.get(id) : undefined;
      return n ? this.spotOnTable(n.seat) : { x: TABLE.x, y: TABLE.y - 4 };
    };
    const a = place(from);
    const b = place(to);
    for (let i = 0; i < Math.min(7, amount); i++) {
      const coin = this.add.sprite(a.x, a.y, 'moeda').play('moeda').setDepth(DEPTH.coins).setScale(0.8).setVisible(false);
      const progress = { t: 0 };
      this.tweens.add({
        targets: progress, t: 1, duration: 420, delay: i * 60, ease: 'Sine.easeInOut',
        onStart: () => coin.setVisible(true),
        onUpdate: () => coin.setPosition(Phaser.Math.Linear(a.x, b.x, progress.t), Phaser.Math.Linear(a.y, b.y, progress.t) - Math.sin(progress.t * Math.PI) * 34),
        onComplete: () => coin.destroy(),
      });
    }
  }

  focus(ids: PlayerId[] | null) { this.focusIds = ids; this.settled = false; }

  flash(color: number, power = 0.4) {
    if (usePreferences.getState().reduceEffects) return;
    this.veil.setFillStyle(color).setAlpha(power);
    this.tweens.add({ targets: this.veil, alpha: 0, duration: 420, ease: 'Quad.easeOut' });
  }

  shake(power = 1) { if (!usePreferences.getState().reduceEffects) this.jolt = Math.max(this.jolt, power); }

  // ─── Quadro a quadro ──────────────────────────────────────────────────────

  private target() {
    const w = this.scale.width;
    const h = this.scale.height;
    const dpr = w / Math.max(1, window.innerWidth);
    const s = this.state;
    if (!s || s.mode === 'menu') return { x: ROOM.w / 2, y: 168, zoom: Math.max(w / 780, h / 336), sx: w / 2, sy: h / 2 };
    const { top, right, bottom, left } = s.insets;
    const free = { x: left * dpr, y: top * dpr, w: w - (left + right) * dpr, h: h - (top + bottom) * dpr };
    const crowded = s.seats.length > 6;
    const zoom = Math.min(free.w / 452, free.h / (crowded ? 232 : 224));
    const base = { x: TABLE.x, y: crowded ? 238 : 234, zoom, sx: free.x + free.w / 2, sy: free.y + free.h / 2 };
    if (!this.focusIds) return base;
    const seats = this.focusIds.flatMap((id) => this.nodes.get(id)?.seat ?? []);
    if (!seats.length) return base;
    const cx = seats.reduce((a, p) => a + p.x, 0) / seats.length;
    const cy = seats.reduce((a, p) => a + p.y - 50, 0) / seats.length;
    return { ...base, x: Phaser.Math.Linear(base.x, cx, 0.35), y: Phaser.Math.Linear(base.y, cy, 0.3), zoom: zoom * 1.16 };
  }

  override update(time: number, delta: number) {
    const calm = usePreferences.getState().reduceEffects;
    this.dust.emitting = !calm;

    // Câmera
    const goal = this.target();
    const k = this.settled ? 1 : 1 - Math.exp(-delta / 190);
    if (this.view.zoom === 1) Object.assign(this.view, { x: goal.x, y: goal.y, zoom: goal.zoom });
    this.view.x += (goal.x - this.view.x) * k;
    this.view.y += (goal.y - this.view.y) * k;
    this.view.zoom += (goal.zoom - this.view.zoom) * k;
    if (Math.abs(goal.zoom - this.view.zoom) < 0.002 && Math.abs(goal.x - this.view.x) + Math.abs(goal.y - this.view.y) < 0.1) this.settled = true;
    this.jolt *= Math.exp(-delta / 110);
    const drift = calm ? 0 : 1;
    const x = this.view.x + Math.sin(time / 5200) * 1.4 * drift + (Math.random() - 0.5) * this.jolt * 5;
    const y = this.view.y + Math.cos(time / 6700) * 0.8 * drift + (Math.random() - 0.5) * this.jolt * 5;
    const { width: w, height: h } = this.scale;
    const cam = this.cameras.main;
    cam.setZoom(this.view.zoom);
    cam.setScroll(x - w / 2 - (goal.sx - w / 2) / this.view.zoom, y - h / 2 - (goal.sy - h / 2) / this.view.zoom);

    const dpr = w / Math.max(1, window.innerWidth);
    for (const [id, n] of this.nodes) {
      // Quem está de costas ganha a placa ao lado, por fora da mesa, para não cobrir as próprias cartas.
      const aside = n.seat.back ? Math.sign(n.seat.x - TABLE.x) * 58 : 0;
      const top = n.seat.y - (n.seat.back ? 48 : SPRITE.h);
      anchors.set(id, { x: ((n.seat.x + aside - x) * this.view.zoom + goal.sx) / dpr, y: ((top - y) * this.view.zoom + goal.sy) / dpr, back: n.seat.back });
      if (n.data.alive && time > n.nextGesture && n.body.anims.getName().endsWith('idle')) this.anim(id, 'gesture');
    }

    if (!calm) for (const f of this.flickers) f.image.setAlpha(f.base * (0.86 + 0.1 * Math.sin(time / 130 + f.phase) + 0.07 * Math.sin(time / 47 + f.phase * 2.3)));
    if (time > this.nextStorm) this.strike(time, calm);
  }

  private strike(time: number, calm: boolean) {
    this.nextStorm = time + Phaser.Math.Between(11_000, 27_000);
    if (!calm) {
      this.tweens.chain({
        targets: this.lightning,
        tweens: [{ alpha: 0.85, duration: 50 }, { alpha: 0.15, duration: 90 }, { alpha: 0.6, duration: 40 }, { alpha: 0, duration: 650 }],
      });
    }
    this.time.delayedCall(Phaser.Math.Between(500, 1500), () => audio.play('trovao', 0.7));
  }

}
