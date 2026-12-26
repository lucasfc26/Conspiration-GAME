import type { CharacterId } from './characters.js';
import type { ActionType, ConspiracyId, GameMode, GameSettings, RealmEventId, Reputation } from './rules.js';

export type PlayerId = string;

export interface Deal {
  targetId: PlayerId;
  /** Moedas que o proponente entrega. */
  give: number;
  /** Moedas que o proponente recebe. */
  take: number;
}

// ─── Comandos (cliente → servidor) ──────────────────────────────────────────

export type GameCommand =
  | {
      type: 'action';
      action: ActionType;
      targetId?: PlayerId | undefined;
      /** Carta investigada (0 ou 1). */
      slot?: number | undefined;
      /** Identidade perguntada na Visão. */
      guess?: CharacterId | undefined;
      /** Segunda identidade, gasta a Premonição. */
      guess2?: CharacterId | undefined;
      /** Proposta que acompanha o Comércio. */
      deal?: Deal | undefined;
    }
  | { type: 'pass' }
  | { type: 'challenge' }
  | { type: 'block'; character: CharacterId }
  | { type: 'bribe' }
  | { type: 'lose'; slot: number }
  | { type: 'keep'; picks: number[] }
  | { type: 'show'; slot: number }
  | { type: 'answer'; accept: boolean }
  | { type: 'pact'; targetId: PlayerId; give: number; take: number; showSlot?: number | undefined }
  | { type: 'conspiracy'; card: ConspiracyId; targetId?: PlayerId | undefined };

// ─── Eventos ────────────────────────────────────────────────────────────────

export type CoinReason =
  | 'renda'
  | 'assistencia'
  | 'tributacao'
  | 'segredos'
  | 'comercio'
  | 'custo'
  | 'reembolso'
  | 'confisco'
  | 'acordo'
  | 'traicao'
  | 'roubo'
  | 'inverno'
  | 'eliminado';

export type LossReason = 'blefe' | 'contestacao' | 'assassinato' | 'golpe' | 'abandono';

export type GameEvent =
  | { type: 'game_started'; mode: GameMode; order: PlayerId[] }
  | { type: 'turn_started'; playerId: PlayerId; round: number }
  | { type: 'action_declared'; playerId: PlayerId; action: ActionType; claim: CharacterId | null; targetId?: PlayerId | undefined; premonition?: boolean | undefined }
  | { type: 'challenged'; challengerId: PlayerId; claimantId: PlayerId; character: CharacterId }
  | { type: 'proof'; claimantId: PlayerId; challengerId: PlayerId; character: CharacterId; success: boolean }
  | { type: 'block_declared'; playerId: PlayerId; character: CharacterId; action: ActionType; actorId: PlayerId }
  | { type: 'action_blocked'; actorId: PlayerId; blockerId: PlayerId; action: ActionType }
  | { type: 'action_cancelled'; actorId: PlayerId; action: ActionType; reason: 'blefe' | 'suborno'; byId?: PlayerId | undefined }
  | { type: 'coins'; playerId: PlayerId; delta: number; reason: CoinReason; otherId?: PlayerId | undefined }
  | { type: 'influence_lost'; playerId: PlayerId; character: CharacterId; slot: number; reason: LossReason }
  | { type: 'eliminated'; playerId: PlayerId; place: number }
  | { type: 'investigated'; playerId: PlayerId; targetId: PlayerId; kind: 'investigacao' | 'visao' | 'informante' }
  | { type: 'interrogated'; playerId: PlayerId; targetId: PlayerId; character: CharacterId; slot: number }
  | { type: 'intel'; entry: IntelEntry }
  | { type: 'exchanged'; playerId: PlayerId }
  | { type: 'proposal'; kind: ProposalKind; fromId: PlayerId; toId: PlayerId; give: number; take: number; showsCard: boolean }
  | { type: 'proposal_refused'; kind: ProposalKind; fromId: PlayerId; toId: PlayerId }
  | { type: 'pact_formed'; kind: 'alianca' | 'pacto'; aId: PlayerId; bId: PlayerId }
  | { type: 'pact_broken'; kind: 'alianca' | 'pacto'; byId: PlayerId; otherId: PlayerId }
  | { type: 'pact_expired'; kind: 'alianca' | 'pacto'; aId: PlayerId; bId: PlayerId }
  | { type: 'reputation'; playerId: PlayerId; reputation: Reputation }
  | { type: 'realm_event'; event: RealmEventId; rounds: number }
  | { type: 'realm_event_ended'; event: RealmEventId }
  | { type: 'conspiracy_drawn'; playerId: PlayerId }
  | { type: 'conspiracy_played'; playerId: PlayerId; card: ConspiracyId; targetId?: PlayerId | undefined }
  | { type: 'autoplayed'; playerId: PlayerId }
  | { type: 'forfeited'; playerId: PlayerId }
  | { type: 'game_over'; winnerId: PlayerId; reason: 'ultimo' | 'limite' };

export type ProposalKind = 'alianca' | 'pacto' | 'negocio';

export interface EventEnvelope {
  id: number;
  round: number;
  /** Ausente = público. Presente = enviado só a esse jogador. */
  to?: PlayerId | undefined;
  event: GameEvent;
}

/** Informação secreta que um jogador obteve. Só ele a recebe. */
export interface IntelEntry {
  round: number;
  targetId: PlayerId;
  kind: 'investigacao' | 'visao' | 'informante' | 'pacto';
  characters: CharacterId[];
  /** Só na Visão: resposta para cada identidade perguntada. */
  answers?: boolean[] | undefined;
}

// ─── Visão individual (servidor → cliente) ──────────────────────────────────

export interface PublicCard {
  lost: boolean;
  /** Preenchido só quando a carta foi perdida e está virada na mesa. */
  character: CharacterId | null;
  /** Identidade mostrada num Interrogatório e que ainda não mudou. */
  exposed: CharacterId | null;
}

export interface PlayerPublic {
  id: PlayerId;
  name: string;
  avatar: CharacterId;
  seat: number;
  /** null = escondido por um Documento Falsificado. */
  coins: number | null;
  reputation: Reputation | null;
  cards: PublicCard[];
  alive: boolean;
  conspiracyCount: number;
}

export interface PactView {
  kind: 'alianca' | 'pacto';
  aId: PlayerId;
  bId: PlayerId;
  turnsLeft: number;
}

export interface CurrentActionView {
  actorId: PlayerId;
  action: ActionType;
  claim: CharacterId | null;
  targetId: PlayerId | null;
  blockerId: PlayerId | null;
  blockCharacter: CharacterId | null;
}

export type PhaseView =
  | { kind: 'turn'; seq: number; playerId: PlayerId }
  | { kind: 'challenge'; seq: number; claimantId: PlayerId; character: CharacterId; isBlock: boolean; waitingFor: PlayerId[] }
  | { kind: 'block'; seq: number; characters: CharacterId[]; waitingFor: PlayerId[] }
  | { kind: 'lose'; seq: number; playerId: PlayerId; reason: LossReason }
  | { kind: 'exchange'; seq: number; playerId: PlayerId; keep: number; options: CharacterId[] | null }
  | { kind: 'interrogate'; seq: number; playerId: PlayerId; byId: PlayerId }
  | { kind: 'consent'; seq: number; playerId: PlayerId; fromId: PlayerId; proposal: ProposalKind; give: number; take: number; showsCard: boolean }
  | { kind: 'over'; seq: number; winnerId: PlayerId };

export interface ActionOption {
  action: ActionType;
  enabled: boolean;
  /** Motivo para estar indisponível, em texto pronto para a tela. */
  reason: string | null;
  cost: number;
  targets: PlayerId[];
  /** Custo por alvo quando um evento do reino o altera. */
  targetCosts?: Record<PlayerId, number> | undefined;
  /** true quando declarar esta ação seria um blefe. */
  bluff: boolean;
}

export interface ConspiracyOption {
  card: ConspiracyId;
  enabled: boolean;
  reason: string | null;
  targets: PlayerId[];
}

export interface PrivateView {
  cards: { character: CharacterId; lost: boolean }[];
  coins: number;
  reputation: Reputation;
  intel: IntelEntry[];
  conspiracy: ConspiracyId[];
  premonitionUsed: boolean;
  /** Preenchido só no próprio turno. */
  actions: ActionOption[];
  conspiracyOptions: ConspiracyOption[];
  pactTargets: PlayerId[];
  canChallenge: boolean;
  blockWith: { character: CharacterId; bluff: boolean }[];
  canBribe: boolean;
}

export interface PlayerStats {
  bluffsMade: number;
  bluffsSucceeded: number;
  bluffsCaught: number;
  challengesWon: number;
  challengesLost: number;
  coinsEarned: number;
  eliminations: number;
  pactsBroken: number;
  influencesLost: number;
  everExposed: boolean;
}

export interface GameSummary {
  winnerId: PlayerId;
  rounds: number;
  /** Do primeiro ao último colocado. */
  ranking: { playerId: PlayerId; place: number; cards: CharacterId[]; stats: PlayerStats }[];
}

export interface GameView {
  mode: GameMode;
  settings: GameSettings;
  round: number;
  turnPlayerId: PlayerId;
  direction: 1 | -1;
  deckCount: number;
  players: PlayerPublic[];
  phase: PhaseView;
  current: CurrentActionView | null;
  pacts: PactView[];
  realmEvents: { event: RealmEventId; roundsLeft: number }[];
  meId: PlayerId | null;
  /** null para quem não participa da partida. */
  me: PrivateView | null;
  /** Só existe depois do fim da partida. */
  summary: GameSummary | null;
}
