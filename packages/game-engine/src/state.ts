import type {
  ActionType, CharacterId, ConspiracyId, Deal, GameMode, GameSettings, GameSummary,
  IntelEntry, LossReason, PlayerId, PlayerStats, ProposalKind, RealmEventId,
} from '@conspiracao/shared';

export interface CardState {
  character: CharacterId;
  lost: boolean;
  exposed: boolean;
}

export interface PlayerState {
  id: PlayerId;
  name: string;
  avatar: CharacterId;
  seat: number;
  coins: number;
  cards: CardState[];
  alive: boolean;
  place: number | null;
  infamy: number;
  conspiracy: ConspiracyId[];
  premonitionUsed: boolean;
  forged: boolean;
  forfeited: boolean;
  intel: IntelEntry[];
  stats: PlayerStats;
}

export interface CurrentAction {
  actorId: PlayerId;
  action: ActionType;
  claim: CharacterId | null;
  targetId: PlayerId | null;
  paid: number;
  slot: number | null;
  guesses: CharacterId[];
  deal: Deal | null;
  blockerId: PlayerId | null;
  blockCharacter: CharacterId | null;
}

/** O que acontece depois que alguém termina de perder uma influência. */
export type Next = 'stands' | 'resolve' | 'end';

export type Phase =
  | { kind: 'turn'; playerId: PlayerId }
  | { kind: 'challenge'; claimantId: PlayerId; character: CharacterId; isBlock: boolean; waitingFor: PlayerId[] }
  | { kind: 'block'; characters: CharacterId[]; waitingFor: PlayerId[] }
  | { kind: 'lose'; playerId: PlayerId; reason: LossReason; byId: PlayerId | null; next: Next }
  | { kind: 'exchange'; playerId: PlayerId; keep: number; options: CharacterId[] }
  | { kind: 'interrogate'; playerId: PlayerId; byId: PlayerId }
  | { kind: 'consent'; playerId: PlayerId; fromId: PlayerId; proposal: ProposalKind; give: number; take: number; showSlot: number | null }
  | { kind: 'over'; winnerId: PlayerId };

export interface Pact {
  kind: 'alianca' | 'pacto';
  /** Quem propôs: o acordo é contado pelos turnos dessa pessoa. */
  aId: PlayerId;
  bId: PlayerId;
  turnsLeft: number;
}

/**
 * Estado completo e SECRETO da partida. Nunca deve sair do servidor:
 * use `viewFor` para gerar o que cada jogador pode ver.
 */
export interface GameState {
  mode: GameMode;
  settings: GameSettings;
  rng: number;
  /** Cresce a cada mudança de fase. Comandos com seq diferente são recusados. */
  seq: number;
  round: number;
  turnsThisRound: number;
  turnPlayerId: PlayerId;
  direction: 1 | -1;
  players: PlayerState[];
  deck: CharacterId[];
  conspiracyDeck: ConspiracyId[];
  conspiracyDiscard: ConspiracyId[];
  phase: Phase;
  current: CurrentAction | null;
  pacts: Pact[];
  realmEvents: { event: RealmEventId; roundsLeft: number }[];
  pactTried: boolean;
  conspiracyPlayed: boolean;
  nextEventId: number;
  summary: GameSummary | null;
}

/** Erro de regra: a mensagem é segura para mostrar ao jogador. */
export class RuleError extends Error {
  override readonly name = 'RuleError';
}

export const playerOf = (s: GameState, id: PlayerId): PlayerState => {
  const p = s.players.find((x) => x.id === id);
  if (!p) throw new RuleError('Jogador desconhecido.');
  return p;
};

export const livingPlayers = (s: GameState) => s.players.filter((p) => p.alive);
export const hiddenSlots = (p: PlayerState) => p.cards.flatMap((c, i) => (c.lost ? [] : [i]));
export const holds = (p: PlayerState, character: CharacterId) => p.cards.some((c) => !c.lost && c.character === character);
export const isAdvanced = (s: GameState) => s.mode !== 'classico';
export const eventActive = (s: GameState, id: RealmEventId) => s.realmEvents.some((e) => e.event === id);
export const pactBetween = (s: GameState, a: PlayerId, b: PlayerId) =>
  s.pacts.filter((p) => (p.aId === a && p.bId === b) || (p.aId === b && p.bId === a));
export const hasAlliance = (s: GameState, id: PlayerId) => s.pacts.some((p) => p.kind === 'alianca' && (p.aId === id || p.bId === id));
