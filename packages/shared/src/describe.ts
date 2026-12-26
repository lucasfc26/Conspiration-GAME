import { CHARACTERS } from './characters.js';
import type { CoinReason, GameEvent, IntelEntry, PlayerId } from './game.js';
import { ACTIONS, CONSPIRACY_CARDS, REALM_EVENTS, REPUTATION_NAMES } from './rules.js';

type NameOf = (id: PlayerId) => string;

export const coins = (n: number) => `${n} ${Math.abs(n) === 1 ? 'moeda' : 'moedas'}`;

const reasonText: Record<CoinReason, string> = {
  renda: 'da renda',
  assistencia: 'da assistência',
  tributacao: 'da tributação',
  segredos: 'pelos segredos que descobriu',
  comercio: 'do comércio',
  custo: 'pelo custo',
  reembolso: 'de volta',
  confisco: 'no confisco',
  acordo: 'no acordo',
  traicao: 'por traição',
  roubo: 'do tesouro',
  inverno: 'pelo inverno',
  eliminado: 'ao tesouro',
};

const list = (items: string[]) => (items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} e ${items.at(-1)}`);

export const describeIntel = (entry: IntelEntry, nameOf: NameOf): string => {
  const who = nameOf(entry.targetId);
  if (entry.kind === 'visao') {
    return entry.characters
      .map((c, i) => `${who} ${entry.answers?.[i] ? 'TEM' : 'NÃO tem'} ${CHARACTERS[c].withArticle}.`)
      .join(' ');
  }
  return `Você viu com ${who}: ${list(entry.characters.map((c) => CHARACTERS[c].withArticle))}.`;
};

/** Texto do histórico. Retorna null para eventos que não merecem uma linha própria. */
export const describeEvent = (e: GameEvent, nameOf: NameOf): string | null => {
  switch (e.type) {
    case 'game_started': return 'O Conselho Real está reunido.';
    case 'turn_started': return null;
    case 'action_declared': {
      const action = ACTIONS[e.action];
      const target = e.targetId ? ` contra ${nameOf(e.targetId)}` : '';
      const preposition = e.action === 'alianca' && e.targetId ? ` a ${nameOf(e.targetId)}` : target;
      const claim = e.claim ? `, dizendo ser ${CHARACTERS[e.claim].withArticle}` : '';
      return `${nameOf(e.playerId)} anuncia ${action.name}${preposition}${claim}${e.premonition ? ', com Premonição' : ''}.`;
    }
    case 'challenged': return `${nameOf(e.challengerId)} contesta: duvida que ${nameOf(e.claimantId)} seja ${CHARACTERS[e.character].withArticle}!`;
    case 'proof':
      return e.success
        ? `${nameOf(e.claimantId)} prova ser ${CHARACTERS[e.character].withArticle}. A carta volta ao baralho e outra é comprada.`
        : `${nameOf(e.claimantId)} estava blefando!`;
    case 'block_declared': return `${nameOf(e.playerId)} bloqueia, dizendo ser ${CHARACTERS[e.character].withArticle}.`;
    case 'action_blocked': return `${nameOf(e.blockerId)} impediu ${nameOf(e.actorId)} (${ACTIONS[e.action].name}).`;
    case 'action_cancelled':
      return e.reason === 'suborno' && e.byId
        ? `${nameOf(e.byId)} subornou os guardas e cancelou a ação de ${nameOf(e.actorId)}.`
        : `A ação de ${nameOf(e.actorId)} foi cancelada (${ACTIONS[e.action].name}).`;
    case 'coins': {
      if (e.delta === 0) return null;
      const verb = e.delta > 0 ? 'recebe' : 'perde';
      if (e.reason === 'custo') return `${nameOf(e.playerId)} paga ${coins(-e.delta)}.`;
      return `${nameOf(e.playerId)} ${verb} ${coins(Math.abs(e.delta))} ${reasonText[e.reason]}.`;
    }
    case 'influence_lost': return `${nameOf(e.playerId)} perde uma influência: era ${CHARACTERS[e.character].withArticle}.`;
    case 'eliminated': return `${nameOf(e.playerId)} está fora do Conselho.`;
    case 'investigated':
      return e.kind === 'visao'
        ? `${nameOf(e.playerId)} teve uma visão sobre ${nameOf(e.targetId)}.`
        : `${nameOf(e.playerId)} olhou uma identidade de ${nameOf(e.targetId)}.`;
    case 'interrogated': return `${nameOf(e.targetId)} mostra à mesa ${CHARACTERS[e.character].withArticle}.`;
    case 'intel': return describeIntel(e.entry, nameOf);
    case 'exchanged': return `${nameOf(e.playerId)} trocou cartas em segredo.`;
    case 'proposal': {
      const kind = e.kind === 'alianca' ? 'uma aliança' : e.kind === 'pacto' ? 'um pacto' : 'um negócio';
      const terms = [
        e.give > 0 ? `oferece ${coins(e.give)}` : null,
        e.take > 0 ? `pede ${coins(e.take)}` : null,
        e.showsCard ? 'mostra uma carta' : null,
      ].filter((t): t is string => t !== null);
      return `${nameOf(e.fromId)} propõe ${kind} a ${nameOf(e.toId)}${terms.length ? ` (${list(terms)})` : ''}.`;
    }
    case 'proposal_refused': return `${nameOf(e.toId)} recusou a proposta de ${nameOf(e.fromId)}.`;
    case 'pact_formed': return `${nameOf(e.aId)} e ${nameOf(e.bId)} firmaram ${e.kind === 'alianca' ? 'uma aliança' : 'um pacto'}.`;
    case 'pact_broken': return `${nameOf(e.byId)} traiu ${nameOf(e.otherId)} e rompeu ${e.kind === 'alianca' ? 'a aliança' : 'o pacto'}!`;
    case 'pact_expired': return `Terminou ${e.kind === 'alianca' ? 'a aliança' : 'o pacto'} entre ${nameOf(e.aId)} e ${nameOf(e.bId)}.`;
    case 'reputation': return `Reputação de ${nameOf(e.playerId)}: ${REPUTATION_NAMES[e.reputation]}.`;
    case 'realm_event': return `${REALM_EVENTS[e.event].name}: ${REALM_EVENTS[e.event].effect}`;
    case 'realm_event_ended': return `${REALM_EVENTS[e.event].name} chegou ao fim.`;
    case 'conspiracy_drawn': return `${nameOf(e.playerId)} comprou uma carta de conspiração.`;
    case 'conspiracy_played': return `${nameOf(e.playerId)} joga ${CONSPIRACY_CARDS[e.card].name}${e.targetId ? ` contra ${nameOf(e.targetId)}` : ''}.`;
    case 'autoplayed': return `O tempo de ${nameOf(e.playerId)} acabou.`;
    case 'forfeited': return `${nameOf(e.playerId)} abandonou o Conselho.`;
    case 'game_over': return `${nameOf(e.winnerId)} toma o trono de Vhaldris.`;
  }
};
