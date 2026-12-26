import type { CharacterId } from './characters.js';

/** Constantes de equilíbrio. Todas as regras numéricas do jogo ficam aqui. */
export const RULES = {
  minPlayers: 3,
  maxPlayers: 8,
  copiesPerCharacter: 3,
  cardsPerPlayer: 2,
  startingCoins: 2,
  incomeCoins: 1,
  aidCoins: 2,
  taxCoins: 3,
  tradeBonusCoins: 2,
  /** Descobrir algo gasta o turno inteiro: sem este pagamento, Espiã, Inquisidor e Orácula ficam bem abaixo das demais. */
  intelCoins: 1,
  seizeCoins: 2,
  coupCost: 7,
  assassinateCost: 3,
  exchangeCost: 1,
  exchangeDraw: 2,
  forcedCoupAt: 10,
  maxDealCoins: 5,
  // Modos avançados
  plotCost: 1,
  maxConspiracyCards: 3,
  bribeCost: 2,
  vaultCoins: 3,
  betrayalCoins: 1,
  forgeryRounds: 1,
  eventEveryRounds: 3,
  firstEventRound: 2,
  suspectAt: 1,
  traitorAt: 2,
} as const;

export const GAME_MODES = ['classico', 'conspiracao', 'caos'] as const;
export type GameMode = (typeof GAME_MODES)[number];

export const ACTION_TYPES = [
  'renda',
  'assistencia',
  'golpe',
  'troca',
  'tributacao',
  'investigacao',
  'confisco',
  'comercio',
  'interrogatorio',
  'assassinato',
  'visao',
  'alianca',
  'tramar',
] as const;
export type ActionType = (typeof ACTION_TYPES)[number];

export interface ActionInfo {
  type: ActionType;
  name: string;
  text: string;
  /** Identidade que o jogador declara possuir ao anunciar a ação. */
  claim: CharacterId | null;
  targeted: boolean;
  cost: number;
  advancedOnly?: boolean;
}

export const ACTIONS: Record<ActionType, ActionInfo> = {
  renda: { type: 'renda', name: 'Renda', text: 'Receba 1 moeda. Ninguém pode impedir.', claim: null, targeted: false, cost: 0 },
  assistencia: { type: 'assistencia', name: 'Assistência', text: 'Receba 2 moedas. O Regente ou o Diplomata podem bloquear.', claim: null, targeted: false, cost: 0 },
  golpe: { type: 'golpe', name: 'Golpe de Estado', text: 'Pague 7 moedas: o alvo perde uma influência. Não pode ser bloqueado.', claim: null, targeted: true, cost: RULES.coupCost },
  troca: { type: 'troca', name: 'Troca', text: 'Pague 1 moeda, compre 2 cartas em segredo e escolha com quais fica.', claim: null, targeted: false, cost: RULES.exchangeCost },
  tributacao: { type: 'tributacao', name: 'Tributação', text: 'Receba 3 moedas do tesouro real.', claim: 'regente', targeted: false, cost: 0 },
  investigacao: { type: 'investigacao', name: 'Investigação', text: 'Olhe em segredo uma identidade do alvo e receba 1 moeda.', claim: 'espia', targeted: true, cost: 0 },
  confisco: { type: 'confisco', name: 'Confisco', text: 'Tome até 2 moedas do alvo.', claim: 'marechal', targeted: true, cost: 0 },
  comercio: { type: 'comercio', name: 'Comércio', text: 'Receba 3 moedas. Se quiser, proponha uma troca de moedas.', claim: 'mercador', targeted: false, cost: 0 },
  interrogatorio: { type: 'interrogatorio', name: 'Interrogatório', text: 'O alvo mostra à mesa uma identidade à escolha dele. Você recebe 1 moeda.', claim: 'inquisidor', targeted: true, cost: 0 },
  assassinato: { type: 'assassinato', name: 'Assassinato', text: 'Pague 3 moedas: o alvo perde uma influência.', claim: 'assassino', targeted: true, cost: RULES.assassinateCost },
  visao: { type: 'visao', name: 'Visão', text: 'Pergunte se o alvo possui certa identidade e receba 1 moeda.', claim: 'oracula', targeted: true, cost: 0 },
  alianca: { type: 'alianca', name: 'Aliança', text: 'Proponha proteção mútua contra Confisco e Assassinato por uma rodada.', claim: 'diplomata', targeted: true, cost: 0 },
  tramar: { type: 'tramar', name: 'Tramar', text: 'Pague 1 moeda e compre uma carta de conspiração.', claim: null, targeted: false, cost: RULES.plotCost, advancedOnly: true },
};

/** Quem pode bloquear cada ação e com qual identidade. */
export const BLOCKERS: Partial<Record<ActionType, { by: CharacterId[]; who: 'target' | 'anyone' }>> = {
  assistencia: { by: ['regente', 'diplomata'], who: 'anyone' },
  investigacao: { by: ['espia', 'inquisidor'], who: 'target' },
  confisco: { by: ['marechal'], who: 'target' },
  assassinato: { by: ['assassino', 'diplomata'], who: 'target' },
};

export const REPUTATIONS = ['honrado', 'suspeito', 'traidor'] as const;
export type Reputation = (typeof REPUTATIONS)[number];
export const REPUTATION_NAMES: Record<Reputation, string> = {
  honrado: 'Honrado',
  suspeito: 'Suspeito',
  traidor: 'Traidor',
};

export const CONSPIRACY_IDS = ['traicao', 'suborno', 'falsificado', 'informante', 'golpe_interno', 'roubo'] as const;
export type ConspiracyId = (typeof CONSPIRACY_IDS)[number];
export interface ConspiracyInfo {
  id: ConspiracyId;
  name: string;
  text: string;
  targeted: boolean;
  /** Cartas de reação são jogadas em resposta à ação de outra pessoa. */
  reaction: boolean;
}
export const CONSPIRACY_CARDS: Record<ConspiracyId, ConspiracyInfo> = {
  traicao: { id: 'traicao', name: 'Traição', text: 'Roube 1 moeda de quem tem aliança ou pacto com você, sem romper o acordo.', targeted: true, reaction: false },
  suborno: { id: 'suborno', name: 'Suborno', text: 'Pague 2 moedas e cancele a ação que está sendo anunciada.', targeted: false, reaction: true },
  falsificado: { id: 'falsificado', name: 'Documento Falsificado', text: 'Esconda suas moedas e sua reputação até o seu próximo turno.', targeted: false, reaction: false },
  informante: { id: 'informante', name: 'Informante', text: 'Olhe em segredo uma identidade de outro jogador, ao acaso.', targeted: true, reaction: false },
  golpe_interno: { id: 'golpe_interno', name: 'Golpe Interno', text: 'Inverta a ordem dos turnos.', targeted: false, reaction: false },
  roubo: { id: 'roubo', name: 'Roubo ao Tesouro', text: 'Retire 3 moedas do tesouro central.', targeted: false, reaction: false },
};
export const CONSPIRACY_COPIES = 4;

export const EVENT_IDS = ['guerra_civil', 'crise', 'cacada', 'revolta', 'inverno', 'conselho'] as const;
export type RealmEventId = (typeof EVENT_IDS)[number];
export interface RealmEventInfo {
  id: RealmEventId;
  name: string;
  text: string;
  effect: string;
  rounds: number;
}
export const REALM_EVENTS: Record<RealmEventId, RealmEventInfo> = {
  guerra_civil: { id: 'guerra_civil', name: 'Guerra Civil', text: 'Os estandartes foram rasgados. Uma lâmina custa menos que o pão.', effect: 'Assassinato custa 2 moedas.', rounds: 2 },
  crise: { id: 'crise', name: 'Crise Econômica', text: 'As arcas ecoam. Os credores batem à porta do castelo.', effect: 'Assistência rende só 1 moeda.', rounds: 2 },
  cacada: { id: 'cacada', name: 'Caçada às Bruxas', text: 'Há fogueiras em todas as praças e um nome em cada boca.', effect: 'Investigação mostra todas as identidades ocultas do alvo.', rounds: 1 },
  revolta: { id: 'revolta', name: 'Revolta Popular', text: 'A multidão sabe quem comeu bem neste inverno.', effect: 'Golpe contra quem tem mais moedas custa 5.', rounds: 2 },
  inverno: { id: 'inverno', name: 'Inverno Rigoroso', text: 'A neve fechou as estradas. O tesouro exige lenha.', effect: 'Todos pagam 1 moeda ao tesouro agora.', rounds: 1 },
  conselho: { id: 'conselho', name: 'Conselho Dividido', text: 'Ninguém confia em ninguém. Por isso todos assinam.', effect: 'Alianças e pactos duram uma rodada a mais.', rounds: 3 },
};

export interface GameSettings {
  /** Segundos para contestar, bloquear ou responder. */
  responseSeconds: number;
  /** Segundos para escolher a ação do turno. */
  turnSeconds: number;
  /** Segundos de tolerância antes de o turno de um ausente ser jogado automaticamente. */
  graceSeconds: number;
  events: boolean;
  startingCoins: number;
  /** Moedas extras em cada Renda (modo caos). */
  incomeBonus: number;
  /** 0 = sem limite. No limite, vence quem tem mais influência e depois mais moedas. */
  maxRounds: number;
}

export const DEFAULT_SETTINGS: Record<GameMode, GameSettings> = {
  classico: { responseSeconds: 20, turnSeconds: 60, graceSeconds: 45, events: false, startingCoins: 2, incomeBonus: 0, maxRounds: 0 },
  conspiracao: { responseSeconds: 20, turnSeconds: 75, graceSeconds: 45, events: true, startingCoins: 2, incomeBonus: 0, maxRounds: 0 },
  caos: { responseSeconds: 15, turnSeconds: 60, graceSeconds: 45, events: true, startingCoins: 4, incomeBonus: 1, maxRounds: 12 },
};

export const MODE_INFO: Record<GameMode, { name: string; text: string }> = {
  classico: { name: 'Clássico', text: 'Identidades, blefe e dedução. O ponto de partida ideal.' },
  conspiracao: { name: 'Conspiração', text: 'Pactos, reputação, cartas de conspiração e eventos do reino.' },
  caos: { name: 'Caos', text: 'Um evento por rodada, economia alterada e fim com hora marcada.' },
};
