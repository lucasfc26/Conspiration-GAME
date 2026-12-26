import { CHARACTER_IDS, type GameCommand, type GameView } from '@conspiracao/shared';
import { pickIndex, random } from '../src/rng.js';

/** Joga usando SÓ a visão do jogador, como um cliente faria. */
export const randomCommand = (view: GameView, rng: { rng: number }): GameCommand => {
  const { me, meId: id } = view;
  if (!me) throw new Error('sem visão');
  const pick = <T>(xs: readonly T[]): T => xs[pickIndex(rng, xs.length)] as T;
  const hidden = me.cards.flatMap((c, i) => (c.lost ? [] : [i]));
  switch (view.phase.kind) {
    case 'turn': {
      if (me.pactTargets.length && random(rng) < 0.3) return { type: 'pact', targetId: pick(me.pactTargets), give: Math.min(1, me.coins), take: 0, showSlot: pick(hidden) };
      const card = me.conspiracyOptions.filter((o) => o.enabled);
      if (card.length && random(rng) < 0.4) { const o = pick(card); return { type: 'conspiracy', card: o.card, ...(o.targets.length ? { targetId: pick(o.targets) } : {}) }; }
      const o = pick(me.actions.filter((a) => a.enabled));
      return {
        type: 'action', action: o.action,
        ...(o.targets.length ? { targetId: pick(o.targets) } : {}),
        ...(o.action === 'visao' ? { guess: pick(CHARACTER_IDS) } : {}),
        ...(o.action === 'comercio' && random(rng) < 0.5 ? { deal: { targetId: pick(view.players.filter((p) => p.alive && p.id !== id)).id, give: 1, take: 0 } } : {}),
      };
    }
    case 'challenge': return me.canBribe && random(rng) < 0.3 ? { type: 'bribe' } : { type: random(rng) < 0.15 ? 'challenge' : 'pass' };
    case 'block': return me.blockWith.length && random(rng) < 0.35 ? { type: 'block', character: pick(me.blockWith).character } : { type: 'pass' };
    case 'lose': return { type: 'lose', slot: pick(hidden) };
    case 'interrogate': return { type: 'show', slot: pick(hidden) };
    case 'exchange': return { type: 'keep', picks: view.phase.keep === 1 ? [pickIndex(rng, 3)] : [0, 3] };
    case 'consent': return { type: 'answer', accept: view.phase.take <= me.coins && random(rng) < 0.7 };
    case 'over': throw new Error('acabou');
  }
};
