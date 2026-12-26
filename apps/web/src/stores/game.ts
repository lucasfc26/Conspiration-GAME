import { create } from 'zustand';
import type { Ack, CharacterId, ConspiracyId, EventEnvelope, GameCommand, GameView, PlayerId, RealmEventId } from '@conspiracao/shared';

/** Cena em primeiro plano que o encenador está mostrando. */
export type Cinematic =
  | { kind: 'inicio' }
  | { kind: 'acusacao'; challengerId: PlayerId; claimantId: PlayerId; character: CharacterId }
  | { kind: 'prova'; claimantId: PlayerId; character: CharacterId; success: boolean }
  | { kind: 'perda'; playerId: PlayerId; character: CharacterId }
  | { kind: 'mostra'; playerId: PlayerId; character: CharacterId }
  | { kind: 'eliminado'; playerId: PlayerId }
  | { kind: 'evento'; event: RealmEventId }
  | { kind: 'conspiracao'; playerId: PlayerId; card: ConspiracyId; targetId?: PlayerId | undefined }
  | { kind: 'faixa'; text: string; tone: 'ouro' | 'vinho' };

/** Quem recebe as jogadas: o servidor numa partida real, ou o motor local no tutorial. */
export interface GameDriver {
  send(seq: number, command: GameCommand): Promise<Ack>;
  leave(): void;
  tutorial: boolean;
}

export interface TutorialPrompt { text: string; canContinue: boolean; last: boolean }

interface GameStore {
  driver: GameDriver | null;
  view: GameView | null;
  log: EventEnvelope[];
  cinematic: Cinematic | null;
  /** Prazo da fase atual no relógio local. */
  deadline: number | null;
  totalMs: number | null;
  /** seq da fase já respondida, para esconder os botões até a confirmação. */
  sentSeq: number | null;
  /** true enquanto há cenas na fila. */
  busy: boolean;
  tutorial: TutorialPrompt | null;
  continueTutorial: (() => void) | null;
}

export const useGame = create<GameStore>()(() => ({
  driver: null,
  view: null,
  log: [],
  cinematic: null,
  deadline: null,
  totalMs: null,
  sentSeq: null,
  busy: false,
  tutorial: null,
  continueTutorial: null,
}));

export const nameIn = (view: GameView | null) => (id: PlayerId) => view?.players.find((p) => p.id === id)?.name ?? 'Alguém';
