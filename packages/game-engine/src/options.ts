import {
  ACTIONS, ACTION_TYPES, BLOCKERS, CONSPIRACY_CARDS, RULES,
  type ActionOption, type ActionType, type CharacterId, type ConspiracyOption, type PlayerId, type Reputation,
} from '@conspiracao/shared';
import {
  eventActive, hasAlliance, holds, isAdvanced, livingPlayers, pactBetween, playerOf,
  type CurrentAction, type GameState, type PlayerState,
} from './state.js';

export const reputationOf = (p: PlayerState): Reputation =>
  p.infamy >= RULES.traitorAt ? 'traidor' : p.infamy >= RULES.suspectAt ? 'suspeito' : 'honrado';

export const costOf = (s: GameState, action: ActionType, targetId: PlayerId | null): number => {
  if (action === 'assassinato' && eventActive(s, 'guerra_civil')) return RULES.assassinateCost - 1;
  if (action === 'golpe' && targetId && eventActive(s, 'revolta')) {
    const richest = Math.max(...livingPlayers(s).map((p) => p.coins));
    if (playerOf(s, targetId).coins === richest) return RULES.coupCost - 2;
  }
  return ACTIONS[action].cost;
};

/** Alvos permitidos pelas regras, sem considerar o custo. */
const targetsOf = (s: GameState, actor: PlayerState, action: ActionType): PlayerId[] => {
  if (!ACTIONS[action].targeted) return [];
  return livingPlayers(s)
    .filter((t) => t.id !== actor.id)
    .filter((t) => {
      if (action === 'confisco' && t.coins === 0 && !t.forged) return false;
      if (action === 'confisco' || action === 'assassinato') {
        // A Aliança protege de todos, exceto do próprio aliado, que pode trair.
        return !hasAlliance(s, t.id) || pactBetween(s, actor.id, t.id).some((p) => p.kind === 'alianca');
      }
      if (action === 'alianca') return !pactBetween(s, actor.id, t.id).some((p) => p.kind === 'alianca');
      return true;
    })
    .map((t) => t.id);
};

const optionFor = (s: GameState, actor: PlayerState, action: ActionType): ActionOption => {
  const info = ACTIONS[action];
  const reachable = targetsOf(s, actor, action);
  const costs = new Map(reachable.map((id) => [id, costOf(s, action, id)]));
  const targets = reachable.filter((id) => actor.coins >= (costs.get(id) ?? 0));
  const baseCost = costOf(s, action, null);
  const cost = targets.length ? Math.min(...targets.map((id) => costs.get(id) ?? baseCost)) : baseCost;
  const varied = targets.some((id) => costs.get(id) !== ACTIONS[action].cost);

  let reason: string | null = null;
  if (actor.coins >= RULES.forcedCoupAt && action !== 'golpe') reason = `Com ${RULES.forcedCoupAt} moedas ou mais, o Golpe é obrigatório.`;
  else if (action === 'alianca' && livingPlayers(s).length <= 2) reason = 'Com dois jogadores não há mais alianças.';
  else if (action === 'tramar' && actor.conspiracy.length >= RULES.maxConspiracyCards) reason = `Você já tem ${RULES.maxConspiracyCards} cartas de conspiração.`;
  else if (action === 'tramar' && s.conspiracyDeck.length + s.conspiracyDiscard.length === 0) reason = 'O baralho de conspiração acabou.';
  else if (info.targeted && reachable.length === 0) reason = action === 'confisco' ? 'Ninguém tem moedas ao seu alcance.' : 'Nenhum alvo disponível.';
  else if (info.targeted ? targets.length === 0 : actor.coins < cost) reason = `Custa ${cost} moedas.`;

  return {
    action,
    enabled: reason === null,
    reason,
    cost,
    targets,
    ...(varied ? { targetCosts: Object.fromEntries(targets.map((id) => [id, costs.get(id) ?? baseCost])) } : {}),
    bluff: info.claim !== null && !holds(actor, info.claim),
  };
};

export const actionOptions = (s: GameState, actor: PlayerState): ActionOption[] =>
  ACTION_TYPES.filter((a) => isAdvanced(s) || !ACTIONS[a].advancedOnly).map((a) => optionFor(s, actor, a));

export const pactTargets = (s: GameState, actor: PlayerState): PlayerId[] => {
  if (!isAdvanced(s) || s.pactTried || actor.coins >= RULES.forcedCoupAt || livingPlayers(s).length <= 2) return [];
  return livingPlayers(s).filter((t) => t.id !== actor.id && pactBetween(s, actor.id, t.id).length === 0).map((t) => t.id);
};

export const conspiracyOptions = (s: GameState, actor: PlayerState): ConspiracyOption[] =>
  [...new Set(actor.conspiracy)].map((card) => {
    const info = CONSPIRACY_CARDS[card];
    const others = livingPlayers(s).filter((t) => t.id !== actor.id);
    const targets = !info.targeted ? [] : (card === 'traicao' ? others.filter((t) => pactBetween(s, actor.id, t.id).length > 0 && (t.coins > 0 || t.forged)) : others).map((t) => t.id);
    let reason: string | null = null;
    if (info.reaction) reason = 'Jogue em resposta à ação de outra pessoa.';
    else if (s.conspiracyPlayed) reason = 'Só uma carta de conspiração por turno.';
    else if (info.targeted && targets.length === 0) reason = card === 'traicao' ? 'Você não tem acordo com ninguém que possua moedas.' : 'Nenhum alvo disponível.';
    return { card, enabled: reason === null, reason, targets };
  });

/** Identidades com que `player` pode bloquear a ação atual. */
export const blockCharacters = (s: GameState, current: CurrentAction, player: PlayerState): CharacterId[] => {
  const rule = BLOCKERS[current.action];
  if (!rule || !player.alive || player.id === current.actorId) return [];
  if (rule.who === 'target') return player.id === current.targetId ? rule.by : [];
  // Mediação: o Diplomata só barra a Assistência de quem é mais rico que ele.
  return rule.by.filter((c) => c !== 'diplomata' || playerOf(s, current.actorId).coins > player.coins);
};

export const canBribe = (s: GameState, player: PlayerState): boolean =>
  (s.phase.kind === 'block' || (s.phase.kind === 'challenge' && !s.phase.isBlock)) &&
  s.phase.waitingFor.includes(player.id) &&
  player.coins >= RULES.bribeCost &&
  player.conspiracy.includes('suborno');
