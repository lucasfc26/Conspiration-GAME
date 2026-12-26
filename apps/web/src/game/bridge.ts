import type { CharacterId, PlayerId } from '@conspiracao/shared';

/** Ponte entre React e Phaser. A interface descreve O QUE mostrar; a cena decide COMO. */
export type Anim = 'idle' | 'talk' | 'accuse' | 'cheer' | 'defeat' | 'reveal' | 'gesture';

export interface StageSeat {
  id: PlayerId;
  avatar: CharacterId;
  alive: boolean;
  coins: number;
  cards: { lost: boolean; character: CharacterId | null }[];
}
export interface StageState {
  mode: 'menu' | 'mesa';
  /** Em ordem, começando por quem está olhando. */
  seats: StageSeat[];
  activeId: PlayerId | null;
  /** Área livre da tela, em pixels CSS, descontando os painéis. */
  insets: { top: number; right: number; bottom: number; left: number };
}
export interface StageDirector {
  apply(state: StageState): void;
  anim(id: PlayerId, anim: Anim): void;
  coins(from: PlayerId | null, to: PlayerId | null, amount: number): void;
  focus(ids: PlayerId[] | null): void;
  flash(color: number, power?: number): void;
  shake(power?: number): void;
}

type Listener = (d: StageDirector) => void;
let director: StageDirector | null = null;
const waiting: Listener[] = [];
let lastState: StageState | null = null;

/** Posição na tela, em pixels CSS, da cabeça de cada pessoa sentada. */
export const anchors = new Map<PlayerId, { x: number; y: number; back: boolean }>();

export const stage = {
  attach(d: StageDirector) {
    director = d;
    if (lastState) d.apply(lastState);
    waiting.splice(0).forEach((run) => run(d));
  },
  detach() { director = null; },
  apply(state: StageState) { lastState = state; director?.apply(state); },
  // Efeitos pontuais sem cena pronta são descartados: não faria sentido tocá-los atrasados.
  anim: (id: PlayerId, anim: Anim) => director?.anim(id, anim),
  coins: (from: PlayerId | null, to: PlayerId | null, amount: number) => director?.coins(from, to, amount),
  focus: (ids: PlayerId[] | null) => director?.focus(ids),
  flash: (color: number, power?: number) => director?.flash(color, power),
  shake: (power?: number) => director?.shake(power),
};
