import {
  ACTIONS, CHARACTER_IDS, CONSPIRACY_CARDS, CONSPIRACY_COPIES, CONSPIRACY_IDS, EVENT_IDS, REALM_EVENTS, RULES,
  type CharacterId, type CoinReason, type ConspiracyId, type EventEnvelope, type GameCommand, type GameEvent,
  type GameMode, type GameSettings, type IntelEntry, type LossReason, type PlayerId,
} from '@conspiracao/shared';
import { actionOptions, blockCharacters, canBribe, conspiracyOptions, costOf, pactTargets, reputationOf } from './options.js';
import { pickIndex, random, shuffle } from './rng.js';
import {
  RuleError, eventActive, hiddenSlots, holds, isAdvanced, livingPlayers, pactBetween, playerOf,
  type CurrentAction, type GameState, type Next, type Phase, type PlayerState,
} from './state.js';

export interface CreateGameInput {
  players: { id: PlayerId; name: string; avatar: CharacterId }[];
  mode: GameMode;
  settings: GameSettings;
  seed: number;
  /** Só para testes e tutorial: baralho já na ordem de compra (a primeira carta sai primeiro). */
  stackedDeck?: CharacterId[] | undefined;
  /** Só para testes e tutorial: mantém a ordem recebida em vez de sortear quem começa. */
  keepOrder?: boolean | undefined;
}

export interface StepResult {
  state: GameState;
  events: EventEnvelope[];
}

/** Contexto mutável de um passo. A função pública sempre trabalha sobre uma cópia. */
interface Ctx {
  s: GameState;
  out: EventEnvelope[];
}

const emit = (c: Ctx, event: GameEvent, to?: PlayerId) => {
  c.out.push({ id: c.s.nextEventId++, round: c.s.round, ...(to === undefined ? {} : { to }), event });
};

const setPhase = (c: Ctx, phase: Phase) => {
  c.s.phase = phase;
  c.s.seq++;
};

const currentOf = (c: Ctx): CurrentAction => {
  if (!c.s.current) throw new Error('Invariante violada: não há ação em andamento.');
  return c.s.current;
};

// ─── Criação ────────────────────────────────────────────────────────────────

export const createGame = (input: CreateGameInput): StepResult => {
  const n = input.players.length;
  if (n < RULES.minPlayers || n > RULES.maxPlayers) throw new RuleError(`A partida precisa de ${RULES.minPlayers} a ${RULES.maxPlayers} jogadores.`);
  if (new Set(input.players.map((p) => p.id)).size !== n) throw new RuleError('Há jogadores repetidos.');

  const rngBox = { rng: input.seed | 0 };
  const fullDeck = CHARACTER_IDS.flatMap((id) => Array<CharacterId>(RULES.copiesPerCharacter).fill(id));
  const deck = input.stackedDeck ? [...input.stackedDeck].reverse() : shuffle(rngBox, fullDeck);
  const order = input.keepOrder ? [...input.players] : shuffle(rngBox, [...input.players]);

  const players: PlayerState[] = order.map((p, seat) => ({
    id: p.id,
    name: p.name,
    avatar: p.avatar,
    seat,
    coins: input.settings.startingCoins,
    cards: [],
    alive: true,
    place: null,
    infamy: 0,
    conspiracy: [],
    premonitionUsed: false,
    forged: false,
    forfeited: false,
    intel: [],
    stats: {
      bluffsMade: 0, bluffsSucceeded: 0, bluffsCaught: 0, challengesWon: 0, challengesLost: 0,
      coinsEarned: 0, eliminations: 0, pactsBroken: 0, influencesLost: 0, everExposed: false,
    },
  }));
  for (const p of players) {
    for (let i = 0; i < RULES.cardsPerPlayer; i++) {
      const character = deck.pop();
      if (!character) throw new RuleError('O baralho não tem cartas suficientes.');
      p.cards.push({ character, lost: false, exposed: false });
    }
  }

  const first = players[0] as PlayerState;
  const s: GameState = {
    mode: input.mode,
    settings: { ...input.settings },
    rng: rngBox.rng,
    seq: 0,
    round: 1,
    turnsThisRound: 0,
    turnPlayerId: first.id,
    direction: 1,
    players,
    deck,
    conspiracyDeck: [],
    conspiracyDiscard: [],
    phase: { kind: 'turn', playerId: first.id },
    current: null,
    pacts: [],
    realmEvents: [],
    pactTried: false,
    conspiracyPlayed: false,
    nextEventId: 1,
    summary: null,
  };
  const c: Ctx = { s, out: [] };
  if (isAdvanced(s)) {
    s.conspiracyDeck = shuffle(s, CONSPIRACY_IDS.flatMap((id) => Array<ConspiracyId>(CONSPIRACY_COPIES).fill(id)));
    for (const p of players) p.conspiracy.push(s.conspiracyDeck.pop() as ConspiracyId);
  }
  emit(c, { type: 'game_started', mode: s.mode, order: players.map((p) => p.id) });
  startTurn(c, first);
  return { state: s, events: c.out };
};

// ─── Utilidades de regra ────────────────────────────────────────────────────

/** Move moedas respeitando o saldo. Retorna quanto de fato mudou. */
const changeCoins = (c: Ctx, p: PlayerState, delta: number, reason: CoinReason, otherId?: PlayerId): number => {
  const real = Math.max(delta, -p.coins);
  if (real === 0) return 0;
  p.coins += real;
  if (real > 0 && reason !== 'reembolso') p.stats.coinsEarned += real;
  emit(c, { type: 'coins', playerId: p.id, delta: real, reason, ...(otherId ? { otherId } : {}) });
  return real;
};

const transfer = (c: Ctx, from: PlayerState, to: PlayerState, amount: number, reason: CoinReason) => {
  const taken = -changeCoins(c, from, -amount, reason, to.id);
  if (taken > 0) changeCoins(c, to, taken, reason, from.id);
};

const addInfamy = (c: Ctx, p: PlayerState, delta: number) => {
  if (!isAdvanced(c.s)) return;
  const before = reputationOf(p);
  p.infamy = Math.min(RULES.traitorAt, Math.max(0, p.infamy + delta));
  const after = reputationOf(p);
  if (before !== after) emit(c, { type: 'reputation', playerId: p.id, reputation: after });
};

const drawConspiracy = (c: Ctx, p: PlayerState) => {
  const { s } = c;
  if (!isAdvanced(s) || !p.alive || p.conspiracy.length >= RULES.maxConspiracyCards) return;
  if (s.conspiracyDeck.length === 0) {
    s.conspiracyDeck = shuffle(s, s.conspiracyDiscard);
    s.conspiracyDiscard = [];
  }
  const card = s.conspiracyDeck.pop();
  if (!card) return;
  p.conspiracy.push(card);
  emit(c, { type: 'conspiracy_drawn', playerId: p.id });
};

const giveIntel = (c: Ctx, to: PlayerState, entry: Omit<IntelEntry, 'round'>) => {
  const full: IntelEntry = { round: c.s.round, ...entry };
  to.intel.push(full);
  emit(c, { type: 'intel', entry: full }, to.id);
};

const removePacts = (c: Ctx, keep: (pact: GameState['pacts'][number]) => boolean, announce: boolean) => {
  const gone = c.s.pacts.filter((p) => !keep(p));
  c.s.pacts = c.s.pacts.filter(keep);
  if (announce) for (const p of gone) emit(c, { type: 'pact_expired', kind: p.kind, aId: p.aId, bId: p.bId });
};

const finish = (c: Ctx, winner: PlayerState, reason: 'ultimo' | 'limite') => {
  const { s } = c;
  winner.place = 1;
  s.current = null;
  s.summary = {
    winnerId: winner.id,
    rounds: s.round,
    ranking: [...s.players]
      .sort((a, b) => (a.place ?? 99) - (b.place ?? 99))
      .map((p) => ({ playerId: p.id, place: p.place ?? 99, cards: p.cards.map((k) => k.character), stats: { ...p.stats } })),
  };
  emit(c, { type: 'game_over', winnerId: winner.id, reason });
  setPhase(c, { kind: 'over', winnerId: winner.id });
};

const isOver = (c: Ctx) => c.s.phase.kind === 'over';

const eliminate = (c: Ctx, p: PlayerState) => {
  const { s } = c;
  p.place = livingPlayers(s).length;
  p.alive = false;
  p.forged = false;
  s.conspiracyDiscard.push(...p.conspiracy);
  p.conspiracy = [];
  changeCoins(c, p, -p.coins, 'eliminado');
  emit(c, { type: 'eliminated', playerId: p.id, place: p.place });
  removePacts(c, (k) => k.aId !== p.id && k.bId !== p.id, false);
  const living = livingPlayers(s);
  // Com dois restantes, acordos travariam a partida.
  if (living.length === 2) removePacts(c, () => false, true);
  if (living.length === 1) finish(c, living[0] as PlayerState, 'ultimo');
};

// ─── Perda de influência ────────────────────────────────────────────────────

const proceed = (c: Ctx, next: Next) => {
  if (isOver(c)) return;
  if (next === 'stands') actionStands(c);
  else if (next === 'resolve') resolveAction(c);
  else endTurn(c);
};

const discardInfluence = (c: Ctx, p: PlayerState, slot: number, reason: LossReason, byId: PlayerId | null) => {
  const card = p.cards[slot];
  if (!card || card.lost) throw new RuleError('Essa influência já foi perdida.');
  card.lost = true;
  card.exposed = false;
  p.stats.influencesLost++;
  p.stats.everExposed = true;
  emit(c, { type: 'influence_lost', playerId: p.id, character: card.character, slot, reason });
  if (hiddenSlots(p).length === 0) {
    if (byId && byId !== p.id) playerOf(c.s, byId).stats.eliminations++;
    eliminate(c, p);
  } else {
    drawConspiracy(c, p);
  }
};

const loseInfluence = (c: Ctx, p: PlayerState, reason: LossReason, byId: PlayerId | null, next: Next) => {
  const slots = hiddenSlots(p);
  if (slots.length >= 2) {
    setPhase(c, { kind: 'lose', playerId: p.id, reason, byId, next });
    return;
  }
  if (slots.length === 1) discardInfluence(c, p, slots[0] as number, reason, byId);
  proceed(c, next);
};

// ─── Turnos ─────────────────────────────────────────────────────────────────

const startTurn = (c: Ctx, p: PlayerState) => {
  const { s } = c;
  s.turnPlayerId = p.id;
  s.turnsThisRound++;
  s.current = null;
  s.pactTried = false;
  s.conspiracyPlayed = false;
  p.forged = false;
  for (const pact of s.pacts) if (pact.aId === p.id) pact.turnsLeft--;
  removePacts(c, (k) => k.turnsLeft > 0, true);
  emit(c, { type: 'turn_started', playerId: p.id, round: s.round });
  setPhase(c, { kind: 'turn', playerId: p.id });
};

const triggerRealmEvent = (c: Ctx) => {
  const { s } = c;
  const options = EVENT_IDS.filter((id) => !eventActive(s, id));
  const id = options[pickIndex(s, options.length)];
  if (!id) return;
  const { rounds } = REALM_EVENTS[id];
  s.realmEvents.push({ event: id, roundsLeft: rounds });
  emit(c, { type: 'realm_event', event: id, rounds });
  if (id === 'inverno') for (const p of livingPlayers(s)) changeCoins(c, p, -1, 'inverno');
};

const startRound = (c: Ctx) => {
  const { s } = c;
  s.round++;
  s.turnsThisRound = 0;
  if (s.settings.maxRounds > 0 && s.round > s.settings.maxRounds) {
    s.round--;
    const tiebreak = new Map(livingPlayers(s).map((p) => [p.id, random(s)]));
    const ranked = livingPlayers(s).sort(
      (a, b) => hiddenSlots(b).length - hiddenSlots(a).length || b.coins - a.coins || (tiebreak.get(b.id) ?? 0) - (tiebreak.get(a.id) ?? 0),
    );
    ranked.forEach((p, i) => { p.place = i + 1; });
    finish(c, ranked[0] as PlayerState, 'limite');
    return;
  }
  for (const e of s.realmEvents) e.roundsLeft--;
  for (const e of s.realmEvents.filter((x) => x.roundsLeft <= 0)) emit(c, { type: 'realm_event_ended', event: e.event });
  s.realmEvents = s.realmEvents.filter((e) => e.roundsLeft > 0);
  if (!s.settings.events || !isAdvanced(s)) return;
  const every = s.mode === 'caos' ? 1 : RULES.eventEveryRounds;
  if (s.round >= RULES.firstEventRound && (s.round - RULES.firstEventRound) % every === 0) triggerRealmEvent(c);
};

const removeForfeited = (c: Ctx) => {
  for (const p of c.s.players) {
    if (!p.forfeited || !p.alive || isOver(c)) continue;
    for (const card of p.cards) card.lost = true;
    eliminate(c, p);
  }
};

const endTurn = (c: Ctx) => {
  const { s } = c;
  s.current = null;
  removeForfeited(c);
  if (isOver(c)) return;
  if (s.turnsThisRound >= livingPlayers(s).length) startRound(c);
  if (isOver(c)) return;
  const n = s.players.length;
  let index = s.players.findIndex((p) => p.id === s.turnPlayerId);
  do index = (index + s.direction + n) % n;
  while (!(s.players[index] as PlayerState).alive);
  startTurn(c, s.players[index] as PlayerState);
};

// ─── Anúncio, contestação e bloqueio ────────────────────────────────────────

const openChallenge = (c: Ctx, claimant: PlayerState, character: CharacterId, isBlock: boolean) => {
  if (!holds(claimant, character)) claimant.stats.bluffsMade++;
  setPhase(c, {
    kind: 'challenge',
    claimantId: claimant.id,
    character,
    isBlock,
    waitingFor: livingPlayers(c.s).filter((p) => p.id !== claimant.id).map((p) => p.id),
  });
};

/** A ação sobreviveu à contestação: abre a janela de bloqueio ou resolve. */
const actionStands = (c: Ctx) => {
  const { s } = c;
  const current = currentOf(c);
  if (current.targetId && !playerOf(s, current.targetId).alive) return endTurn(c);
  const blockers = livingPlayers(s).map((p) => ({ id: p.id, with: blockCharacters(s, current, p) })).filter((b) => b.with.length > 0);
  if (blockers.length === 0) return resolveAction(c);
  setPhase(c, {
    kind: 'block',
    characters: [...new Set(blockers.flatMap((b) => b.with))],
    waitingFor: blockers.map((b) => b.id),
  });
};

const refund = (c: Ctx) => {
  const current = currentOf(c);
  changeCoins(c, playerOf(c.s, current.actorId), current.paid, 'reembolso');
  current.paid = 0;
};

const declareAction = (c: Ctx, actor: PlayerState, cmd: Extract<GameCommand, { type: 'action' }>) => {
  const { s } = c;
  const option = actionOptions(s, actor).find((o) => o.action === cmd.action);
  if (!option) throw new RuleError('Essa ação não existe neste modo.');
  if (!option.enabled) throw new RuleError(option.reason ?? 'Ação indisponível.');
  const info = ACTIONS[cmd.action];

  let target: PlayerState | null = null;
  if (info.targeted) {
    if (!cmd.targetId || !option.targets.includes(cmd.targetId)) throw new RuleError('Escolha um alvo válido.');
    target = playerOf(s, cmd.targetId);
  }

  const guesses: CharacterId[] = [];
  if (cmd.action === 'visao') {
    if (!cmd.guess) throw new RuleError('Escolha a identidade que deseja verificar.');
    guesses.push(cmd.guess);
    if (cmd.guess2) {
      if (actor.premonitionUsed) throw new RuleError('A Premonição já foi usada nesta partida.');
      if (cmd.guess2 === cmd.guess) throw new RuleError('Escolha duas identidades diferentes.');
      guesses.push(cmd.guess2);
      actor.premonitionUsed = true;
    }
  }

  if (cmd.action === 'investigacao' && cmd.slot !== undefined && target?.cards[cmd.slot]?.lost !== false) {
    throw new RuleError('Essa carta já foi revelada.');
  }

  const deal = cmd.action === 'comercio' ? (cmd.deal ?? null) : null;
  if (deal) {
    const partner = playerOf(s, deal.targetId);
    if (!partner.alive || partner.id === actor.id) throw new RuleError('Escolha um parceiro válido para o negócio.');
    if ((deal.give > 0) === (deal.take > 0)) throw new RuleError('O negócio deve oferecer ou pedir moedas.');
    if (deal.give > actor.coins + tradeIncome(s)) throw new RuleError('Você não terá moedas suficientes para esse negócio.');
  }

  if (target && (cmd.action === 'confisco' || cmd.action === 'assassinato' || cmd.action === 'golpe')) betray(c, actor, target);

  const cost = costOf(s, cmd.action, target?.id ?? null);
  s.current = {
    actorId: actor.id,
    action: cmd.action,
    claim: info.claim,
    targetId: target?.id ?? null,
    paid: cost,
    slot: cmd.slot ?? null,
    guesses,
    deal,
    blockerId: null,
    blockCharacter: null,
  };
  emit(c, {
    type: 'action_declared',
    playerId: actor.id,
    action: cmd.action,
    claim: info.claim,
    ...(target ? { targetId: target.id } : {}),
    ...(guesses.length === 2 ? { premonition: true } : {}),
  });
  if (cost > 0) changeCoins(c, actor, -cost, 'custo');

  if (info.claim) openChallenge(c, actor, info.claim, false);
  else actionStands(c);
};

const betray = (c: Ctx, actor: PlayerState, target: PlayerState) => {
  const broken = pactBetween(c.s, actor.id, target.id);
  if (broken.length === 0) return;
  c.s.pacts = c.s.pacts.filter((p) => !broken.includes(p));
  for (const p of broken) emit(c, { type: 'pact_broken', kind: p.kind, byId: actor.id, otherId: target.id });
  actor.stats.pactsBroken += broken.length;
  addInfamy(c, actor, RULES.traitorAt);
};

const blocked = (c: Ctx) => {
  const current = currentOf(c);
  emit(c, { type: 'action_blocked', actorId: current.actorId, blockerId: current.blockerId as PlayerId, action: current.action });
  endTurn(c);
};

/** Ninguém contestou a declaração em aberto. */
const claimAccepted = (c: Ctx, phase: Extract<Phase, { kind: 'challenge' }>) => {
  const claimant = playerOf(c.s, phase.claimantId);
  if (!holds(claimant, phase.character)) claimant.stats.bluffsSucceeded++;
  if (phase.isBlock) blocked(c);
  else actionStands(c);
};

const resolveChallenge = (c: Ctx, phase: Extract<Phase, { kind: 'challenge' }>, challenger: PlayerState) => {
  const { s } = c;
  const claimant = playerOf(s, phase.claimantId);
  const { character } = phase;
  emit(c, { type: 'challenged', challengerId: challenger.id, claimantId: claimant.id, character });
  const slot = claimant.cards.findIndex((k) => !k.lost && k.character === character);
  const success = slot >= 0;
  emit(c, { type: 'proof', claimantId: claimant.id, challengerId: challenger.id, character, success });

  if (success) {
    // A carta provada volta ao baralho e é substituída, para não ficar conhecida.
    s.deck.push(character);
    shuffle(s, s.deck);
    claimant.cards[slot] = { character: s.deck.pop() as CharacterId, lost: false, exposed: false };
    claimant.stats.everExposed = true;
    challenger.stats.challengesLost++;
    addInfamy(c, claimant, -1);
    if (phase.isBlock) {
      const current = currentOf(c);
      emit(c, { type: 'action_blocked', actorId: current.actorId, blockerId: claimant.id, action: current.action });
    }
    loseInfluence(c, challenger, 'contestacao', claimant.id, phase.isBlock ? 'end' : 'stands');
    return;
  }

  claimant.stats.bluffsCaught++;
  challenger.stats.challengesWon++;
  addInfamy(c, claimant, 1);
  if (phase.isBlock) {
    const current = currentOf(c);
    current.blockerId = null;
    current.blockCharacter = null;
    loseInfluence(c, claimant, 'blefe', challenger.id, 'resolve');
  } else {
    const current = currentOf(c);
    emit(c, { type: 'action_cancelled', actorId: current.actorId, action: current.action, reason: 'blefe' });
    refund(c);
    loseInfluence(c, claimant, 'blefe', challenger.id, 'end');
  }
};

// ─── Efeitos ────────────────────────────────────────────────────────────────

const incomeOf = (s: GameState) => RULES.incomeCoins + s.settings.incomeBonus;
const tradeIncome = (s: GameState) => incomeOf(s) + RULES.tradeBonusCoins;

const resolveAction = (c: Ctx) => {
  const { s } = c;
  const current = currentOf(c);
  const actor = playerOf(s, current.actorId);
  const target = current.targetId ? playerOf(s, current.targetId) : null;
  if (!actor.alive || (target && !target.alive)) return endTurn(c);

  switch (current.action) {
    case 'renda':
      changeCoins(c, actor, incomeOf(s), 'renda');
      return endTurn(c);
    case 'assistencia':
      changeCoins(c, actor, eventActive(s, 'crise') ? RULES.aidCoins - 1 : RULES.aidCoins, 'assistencia');
      return endTurn(c);
    case 'tributacao':
      changeCoins(c, actor, RULES.taxCoins, 'tributacao');
      return endTurn(c);
    case 'comercio': {
      changeCoins(c, actor, tradeIncome(s), 'comercio');
      const { deal } = current;
      if (!deal || !playerOf(s, deal.targetId).alive) return endTurn(c);
      emit(c, { type: 'proposal', kind: 'negocio', fromId: actor.id, toId: deal.targetId, give: deal.give, take: deal.take, showsCard: false });
      return setPhase(c, { kind: 'consent', playerId: deal.targetId, fromId: actor.id, proposal: 'negocio', give: deal.give, take: deal.take, showSlot: null });
    }
    case 'confisco':
      transfer(c, target as PlayerState, actor, RULES.seizeCoins, 'confisco');
      return endTurn(c);
    case 'golpe':
      return loseInfluence(c, target as PlayerState, 'golpe', actor.id, 'end');
    case 'assassinato':
      return loseInfluence(c, target as PlayerState, 'assassinato', actor.id, 'end');
    case 'investigacao': {
      const t = target as PlayerState;
      changeCoins(c, actor, RULES.intelCoins, 'segredos');
      const hidden = hiddenSlots(t);
      const chosen = current.slot !== null && hidden.includes(current.slot) ? current.slot : (hidden[pickIndex(s, hidden.length)] as number);
      const slots = eventActive(s, 'cacada') ? hidden : [chosen];
      emit(c, { type: 'investigated', playerId: actor.id, targetId: t.id, kind: 'investigacao' });
      giveIntel(c, actor, { targetId: t.id, kind: 'investigacao', characters: slots.map((i) => (t.cards[i] as { character: CharacterId }).character) });
      return endTurn(c);
    }
    case 'visao': {
      const t = target as PlayerState;
      changeCoins(c, actor, RULES.intelCoins, 'segredos');
      emit(c, { type: 'investigated', playerId: actor.id, targetId: t.id, kind: 'visao' });
      giveIntel(c, actor, { targetId: t.id, kind: 'visao', characters: current.guesses, answers: current.guesses.map((g) => holds(t, g)) });
      return endTurn(c);
    }
    case 'interrogatorio': {
      const t = target as PlayerState;
      changeCoins(c, actor, RULES.intelCoins, 'segredos');
      const hidden = hiddenSlots(t);
      if (hidden.length === 1) return showCard(c, t, hidden[0] as number);
      return setPhase(c, { kind: 'interrogate', playerId: t.id, byId: actor.id });
    }
    case 'alianca': {
      const t = target as PlayerState;
      if (livingPlayers(s).length <= 2) return endTurn(c);
      emit(c, { type: 'proposal', kind: 'alianca', fromId: actor.id, toId: t.id, give: 0, take: 0, showsCard: false });
      return setPhase(c, { kind: 'consent', playerId: t.id, fromId: actor.id, proposal: 'alianca', give: 0, take: 0, showSlot: null });
    }
    case 'troca': {
      const kept = hiddenSlots(actor).map((i) => (actor.cards[i] as { character: CharacterId }).character);
      const drawn = s.deck.splice(-RULES.exchangeDraw);
      return setPhase(c, { kind: 'exchange', playerId: actor.id, keep: kept.length, options: [...kept, ...drawn] });
    }
    case 'tramar':
      drawConspiracy(c, actor);
      return endTurn(c);
  }
};

const showCard = (c: Ctx, target: PlayerState, slot: number) => {
  const card = target.cards[slot];
  if (!card || card.lost) throw new RuleError('Escolha uma identidade que ainda esteja oculta.');
  card.exposed = true;
  target.stats.everExposed = true;
  emit(c, { type: 'interrogated', playerId: currentOf(c).actorId, targetId: target.id, character: card.character, slot });
  endTurn(c);
};

const keepCards = (c: Ctx, phase: Extract<Phase, { kind: 'exchange' }>, picks: number[]) => {
  const { s } = c;
  if (picks.length !== phase.keep || new Set(picks).size !== picks.length || picks.some((i) => i < 0 || i >= phase.options.length)) {
    throw new RuleError(phase.keep === 1 ? 'Escolha exatamente 1 carta.' : `Escolha exatamente ${phase.keep} cartas.`);
  }
  const p = playerOf(s, phase.playerId);
  // Embaralhar as mantidas impede que a posição denuncie qual carta é nova.
  const kept = shuffle(s, picks.map((i) => phase.options[i] as CharacterId));
  s.deck.push(...phase.options.filter((_, i) => !picks.includes(i)));
  shuffle(s, s.deck);
  hiddenSlots(p).forEach((slot, i) => { p.cards[slot] = { character: kept[i] as CharacterId, lost: false, exposed: false }; });
  emit(c, { type: 'exchanged', playerId: p.id });
  endTurn(c);
};

const answerProposal = (c: Ctx, phase: Extract<Phase, { kind: 'consent' }>, accept: boolean) => {
  const { s } = c;
  const from = playerOf(s, phase.fromId);
  const to = playerOf(s, phase.playerId);
  if (!accept) {
    emit(c, { type: 'proposal_refused', kind: phase.proposal, fromId: from.id, toId: to.id });
  } else {
    if (phase.take > to.coins) throw new RuleError('Você não tem moedas suficientes para aceitar.');
    if (phase.give > 0) transfer(c, from, to, phase.give, 'acordo');
    if (phase.take > 0) transfer(c, to, from, phase.take, 'acordo');
    if (phase.proposal !== 'negocio') {
      s.pacts.push({ kind: phase.proposal, aId: from.id, bId: to.id, turnsLeft: eventActive(s, 'conselho') ? 2 : 1 });
      emit(c, { type: 'pact_formed', kind: phase.proposal, aId: from.id, bId: to.id });
    }
    const card = phase.showSlot === null ? undefined : from.cards[phase.showSlot];
    if (card && !card.lost) giveIntel(c, to, { targetId: from.id, kind: 'pacto', characters: [card.character] });
  }
  if (phase.proposal === 'pacto') setPhase(c, { kind: 'turn', playerId: from.id });
  else endTurn(c);
};

const proposePact = (c: Ctx, actor: PlayerState, cmd: Extract<GameCommand, { type: 'pact' }>) => {
  const { s } = c;
  if (!pactTargets(s, actor).includes(cmd.targetId)) throw new RuleError('Você não pode propor um pacto a essa pessoa agora.');
  if (cmd.give > 0 && cmd.take > 0) throw new RuleError('O pacto deve oferecer ou pedir moedas, não as duas coisas.');
  if (cmd.give > actor.coins) throw new RuleError('Você não tem tantas moedas.');
  if (cmd.showSlot !== undefined && actor.cards[cmd.showSlot]?.lost !== false) throw new RuleError('Essa carta já foi revelada.');
  s.pactTried = true;
  emit(c, { type: 'proposal', kind: 'pacto', fromId: actor.id, toId: cmd.targetId, give: cmd.give, take: cmd.take, showsCard: cmd.showSlot !== undefined });
  setPhase(c, { kind: 'consent', playerId: cmd.targetId, fromId: actor.id, proposal: 'pacto', give: cmd.give, take: cmd.take, showSlot: cmd.showSlot ?? null });
};

const spendConspiracy = (c: Ctx, p: PlayerState, card: ConspiracyId, targetId?: PlayerId) => {
  p.conspiracy.splice(p.conspiracy.indexOf(card), 1);
  c.s.conspiracyDiscard.push(card);
  emit(c, { type: 'conspiracy_played', playerId: p.id, card, ...(targetId ? { targetId } : {}) });
};

const playConspiracy = (c: Ctx, actor: PlayerState, card: ConspiracyId, targetId: PlayerId | undefined) => {
  const { s } = c;
  const option = conspiracyOptions(s, actor).find((o) => o.card === card);
  if (!option) throw new RuleError('Você não tem essa carta.');
  if (!option.enabled) throw new RuleError(option.reason ?? 'Carta indisponível.');
  const targeted = CONSPIRACY_CARDS[card].targeted;
  if (targeted && (!targetId || !option.targets.includes(targetId))) throw new RuleError('Escolha um alvo válido.');
  const target = targeted ? playerOf(s, targetId as PlayerId) : null;
  s.conspiracyPlayed = true;
  spendConspiracy(c, actor, card, target?.id);
  switch (card) {
    case 'traicao':
      transfer(c, target as PlayerState, actor, RULES.betrayalCoins, 'traicao');
      break;
    case 'falsificado':
      actor.forged = true;
      break;
    case 'informante': {
      const t = target as PlayerState;
      const hidden = hiddenSlots(t);
      const slot = hidden[pickIndex(s, hidden.length)] as number;
      emit(c, { type: 'investigated', playerId: actor.id, targetId: t.id, kind: 'informante' });
      giveIntel(c, actor, { targetId: t.id, kind: 'informante', characters: [(t.cards[slot] as { character: CharacterId }).character] });
      break;
    }
    case 'golpe_interno':
      s.direction = s.direction === 1 ? -1 : 1;
      break;
    case 'roubo':
      changeCoins(c, actor, RULES.vaultCoins, 'roubo');
      break;
    case 'suborno':
      throw new RuleError('O Suborno só responde a ações de outras pessoas.');
  }
  setPhase(c, { kind: 'turn', playerId: actor.id });
};

const bribe = (c: Ctx, player: PlayerState) => {
  if (!canBribe(c.s, player)) throw new RuleError('Você não pode usar o Suborno agora.');
  const current = currentOf(c);
  spendConspiracy(c, player, 'suborno');
  changeCoins(c, player, -RULES.bribeCost, 'custo');
  emit(c, { type: 'action_cancelled', actorId: current.actorId, action: current.action, reason: 'suborno', byId: player.id });
  refund(c);
  endTurn(c);
};

// ─── Porta de entrada ───────────────────────────────────────────────────────

export const awaitedPlayers = (s: GameState): PlayerId[] => {
  const p = s.phase;
  switch (p.kind) {
    case 'over': return [];
    case 'challenge': case 'block': return [...p.waitingFor];
    default: return [p.playerId];
  }
};

const requirePhase = <K extends Phase['kind']>(c: Ctx, kind: K, playerId: PlayerId): Extract<Phase, { kind: K }> => {
  if (c.s.phase.kind !== kind) throw new RuleError('Essa jogada não é possível agora.');
  if (!awaitedPlayers(c.s).includes(playerId)) throw new RuleError('Não é a sua vez de decidir.');
  return c.s.phase as Extract<Phase, { kind: K }>;
};

const run = (c: Ctx, playerId: PlayerId, cmd: GameCommand) => {
  const player = playerOf(c.s, playerId);
  if (!player.alive) throw new RuleError('Você já está fora do Conselho.');
  switch (cmd.type) {
    case 'action':
      requirePhase(c, 'turn', playerId);
      return declareAction(c, player, cmd);
    case 'pact':
      requirePhase(c, 'turn', playerId);
      return proposePact(c, player, cmd);
    case 'conspiracy':
      requirePhase(c, 'turn', playerId);
      return playConspiracy(c, player, cmd.card, cmd.targetId);
    case 'pass': {
      const kind = c.s.phase.kind === 'block' ? 'block' : 'challenge';
      const phase = requirePhase(c, kind, playerId);
      phase.waitingFor = phase.waitingFor.filter((id) => id !== playerId);
      if (phase.waitingFor.length > 0) return;
      return phase.kind === 'challenge' ? claimAccepted(c, phase) : resolveAction(c);
    }
    case 'challenge':
      return resolveChallenge(c, requirePhase(c, 'challenge', playerId), player);
    case 'block': {
      requirePhase(c, 'block', playerId);
      const current = currentOf(c);
      if (!blockCharacters(c.s, current, player).includes(cmd.character)) throw new RuleError('Essa identidade não bloqueia esta ação.');
      current.blockerId = playerId;
      current.blockCharacter = cmd.character;
      emit(c, { type: 'block_declared', playerId, character: cmd.character, action: current.action, actorId: current.actorId });
      return openChallenge(c, player, cmd.character, true);
    }
    case 'bribe':
      return bribe(c, player);
    case 'lose': {
      const phase = requirePhase(c, 'lose', playerId);
      discardInfluence(c, player, cmd.slot, phase.reason, phase.byId);
      return proceed(c, phase.next);
    }
    case 'keep':
      return keepCards(c, requirePhase(c, 'exchange', playerId), cmd.picks);
    case 'show':
      requirePhase(c, 'interrogate', playerId);
      return showCard(c, player, cmd.slot);
    case 'answer':
      return answerProposal(c, requirePhase(c, 'consent', playerId), cmd.accept);
  }
};

const defaultCommand = (c: Ctx, playerId: PlayerId): GameCommand => {
  const { s } = c;
  const p = playerOf(s, playerId);
  switch (s.phase.kind) {
    case 'turn': {
      if (p.coins < RULES.forcedCoupAt) return { type: 'action', action: 'renda' };
      const targets = livingPlayers(s).filter((t) => t.id !== playerId);
      return { type: 'action', action: 'golpe', targetId: (targets[pickIndex(s, targets.length)] as PlayerState).id };
    }
    case 'challenge': case 'block': return { type: 'pass' };
    case 'lose': return { type: 'lose', slot: hiddenSlots(p)[0] as number };
    case 'interrogate': return { type: 'show', slot: hiddenSlots(p)[0] as number };
    case 'exchange': return { type: 'keep', picks: Array.from({ length: s.phase.keep }, (_, i) => i) };
    case 'consent': return { type: 'answer', accept: false };
    case 'over': throw new RuleError('A partida terminou.');
  }
};

/** Quem abandonou nunca segura a mesa: suas decisões pendentes são tomadas na hora. */
const settle = (c: Ctx) => {
  for (;;) {
    const id = awaitedPlayers(c.s).find((x) => playerOf(c.s, x).forfeited);
    if (!id) return;
    if (c.s.phase.kind === 'turn') endTurn(c);
    else run(c, id, defaultCommand(c, id));
  }
};

const step = (state: GameState, change: (c: Ctx) => void): StepResult => {
  const c: Ctx = { s: structuredClone(state), out: [] };
  change(c);
  settle(c);
  return { state: c.s, events: c.out };
};

/** Aplica a jogada de um jogador. Lança RuleError se for inválida; o estado original nunca é alterado. */
export const applyCommand = (state: GameState, playerId: PlayerId, seq: number, command: GameCommand): StepResult => {
  if (state.phase.kind === 'over') throw new RuleError('A partida terminou.');
  if (seq !== state.seq) throw new RuleError('A mesa já avançou: alguém agiu antes de você.');
  return step(state, (c) => run(c, playerId, command));
};

/** Decide por um jogador ausente com a opção mais neutra da fase. */
export const applyDefault = (state: GameState, playerId: PlayerId): StepResult =>
  step(state, (c) => {
    if (!awaitedPlayers(c.s).includes(playerId)) return;
    if (c.s.phase.kind !== 'challenge' && c.s.phase.kind !== 'block') emit(c, { type: 'autoplayed', playerId });
    run(c, playerId, defaultCommand(c, playerId));
  });

/** O tempo da fase acabou: decide por todos que ainda não responderam. */
export const applyTimeout = (state: GameState): StepResult => {
  const events: EventEnvelope[] = [];
  let next = state;
  for (const id of awaitedPlayers(state)) {
    if (next.seq !== state.seq) break;
    const result = applyDefault(next, id);
    next = result.state;
    events.push(...result.events);
  }
  return { state: next, events };
};

export const forfeit = (state: GameState, playerId: PlayerId): StepResult =>
  step(state, (c) => {
    const p = playerOf(c.s, playerId);
    if (!p.alive || p.forfeited || isOver(c)) return;
    p.forfeited = true;
    emit(c, { type: 'forfeited', playerId });
    // Sem ação em andamento a saída é imediata; senão, ela acontece no fim do turno.
    if (c.s.phase.kind === 'turn') removeForfeited(c);
  });
