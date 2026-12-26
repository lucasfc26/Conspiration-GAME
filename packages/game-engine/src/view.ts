import type { EventEnvelope, GameView, PhaseView, PlayerId, PrivateView } from '@conspiracao/shared';
import { actionOptions, blockCharacters, canBribe, conspiracyOptions, pactTargets, reputationOf } from './options.js';
import { holds, isAdvanced, type GameState, type PlayerState } from './state.js';

const phaseView = (s: GameState, meId: PlayerId | null): PhaseView => {
  const p = s.phase;
  const seq = s.seq;
  switch (p.kind) {
    case 'turn': return { kind: 'turn', seq, playerId: p.playerId };
    case 'challenge': return { kind: 'challenge', seq, claimantId: p.claimantId, character: p.character, isBlock: p.isBlock, waitingFor: [...p.waitingFor] };
    case 'block': return { kind: 'block', seq, characters: [...p.characters], waitingFor: [...p.waitingFor] };
    case 'lose': return { kind: 'lose', seq, playerId: p.playerId, reason: p.reason };
    case 'exchange': return { kind: 'exchange', seq, playerId: p.playerId, keep: p.keep, options: p.playerId === meId ? [...p.options] : null };
    case 'interrogate': return { kind: 'interrogate', seq, playerId: p.playerId, byId: p.byId };
    case 'consent': return { kind: 'consent', seq, playerId: p.playerId, fromId: p.fromId, proposal: p.proposal, give: p.give, take: p.take, showsCard: p.showSlot !== null };
    case 'over': return { kind: 'over', seq, winnerId: p.winnerId };
  }
};

const privateView = (s: GameState, me: PlayerState): PrivateView => {
  const p = s.phase;
  const myTurn = p.kind === 'turn' && p.playerId === me.id;
  return {
    cards: me.cards.map((c) => ({ character: c.character, lost: c.lost })),
    coins: me.coins,
    reputation: reputationOf(me),
    intel: structuredClone(me.intel),
    conspiracy: [...me.conspiracy],
    premonitionUsed: me.premonitionUsed,
    actions: myTurn ? actionOptions(s, me) : [],
    conspiracyOptions: myTurn ? conspiracyOptions(s, me) : [],
    pactTargets: myTurn ? pactTargets(s, me) : [],
    canChallenge: p.kind === 'challenge' && p.waitingFor.includes(me.id),
    blockWith:
      p.kind === 'block' && p.waitingFor.includes(me.id) && s.current
        ? blockCharacters(s, s.current, me).map((character) => ({ character, bluff: !holds(me, character) }))
        : [],
    canBribe: canBribe(s, me),
  };
};

/**
 * Única porta de saída do estado: monta a visão de UM jogador.
 * Campos são copiados um a um, de propósito, para que nada novo no estado vaze por acidente.
 */
export const viewFor = (s: GameState, meId: PlayerId | null): GameView => {
  const over = s.phase.kind === 'over';
  const me = s.players.find((p) => p.id === meId) ?? null;
  return {
    mode: s.mode,
    settings: { ...s.settings },
    round: s.round,
    turnPlayerId: s.turnPlayerId,
    direction: s.direction,
    deckCount: s.deck.length,
    players: s.players.map((p) => {
      const concealed = p.forged && p.id !== meId && !over;
      return {
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        seat: p.seat,
        coins: concealed ? null : p.coins,
        reputation: !isAdvanced(s) || concealed ? null : reputationOf(p),
        cards: p.cards.map((c) => ({
          lost: c.lost,
          character: c.lost || over ? c.character : null,
          exposed: !c.lost && c.exposed ? c.character : null,
        })),
        alive: p.alive,
        conspiracyCount: p.conspiracy.length,
      };
    }),
    phase: phaseView(s, meId),
    current: s.current
      ? {
          actorId: s.current.actorId,
          action: s.current.action,
          claim: s.current.claim,
          targetId: s.current.targetId,
          blockerId: s.current.blockerId,
          blockCharacter: s.current.blockCharacter,
        }
      : null,
    pacts: s.pacts.map((p) => ({ kind: p.kind, aId: p.aId, bId: p.bId, turnsLeft: p.turnsLeft })),
    realmEvents: s.realmEvents.map((e) => ({ ...e })),
    meId: me?.id ?? null,
    me: me ? privateView(s, me) : null,
    summary: over && s.summary ? structuredClone(s.summary) : null,
  };
};

export const eventsFor = (events: EventEnvelope[], meId: PlayerId | null): EventEnvelope[] =>
  events.filter((e) => e.to === undefined || e.to === meId);
