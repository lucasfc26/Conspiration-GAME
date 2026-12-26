import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS, DEFAULT_SETTINGS, GAME_MODES, type GameMode } from '@conspiracao/shared';
import { applyCommand, awaitedPlayers, createGame, eventsFor, viewFor, type GameState } from '../src/index.js';
import { pickIndex } from '../src/rng.js';
import { randomCommand } from './random-policy.js';

const checkInvariants = (s: GameState) => {
  const drawn = s.phase.kind === 'exchange' ? s.phase.options.length - s.phase.keep : 0;
  expect(s.deck.length + drawn + s.players.length * 2).toBe(24);
  expect(s.players.every((p) => p.coins >= 0 && p.alive === p.cards.some((c) => !c.lost))).toBe(true);
  if (s.phase.kind !== 'over') expect(awaitedPlayers(s).length).toBeGreaterThan(0);
};

/** Nenhuma visão pode depender das cartas ocultas de outra pessoa: trocar as cartas dela não muda nada. */
const checkNoLeak = (s: GameState) => {
  if (s.phase.kind === 'over') return;
  for (const me of s.players) {
    const altered = structuredClone(s);
    for (const p of altered.players) if (p.id !== me.id) for (const c of p.cards) if (!c.lost && !c.exposed) c.character = c.character === 'regente' ? 'espia' : 'regente';
    altered.deck.reverse();
    altered.players.forEach((p) => { if (p.id !== me.id) { p.intel = []; p.conspiracy = p.conspiracy.map(() => 'roubo'); } });
    if (altered.phase.kind === 'exchange' && altered.phase.playerId !== me.id) altered.phase.options = altered.phase.options.map(() => 'regente');
    expect(viewFor(altered, me.id)).toEqual(viewFor(s, me.id));
  }
};

const play = (mode: GameMode, n: number, seed: number, deep: boolean) => {
  const rng = { rng: seed * 31 };
  const players = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, avatar: CHARACTER_IDS[i] as (typeof CHARACTER_IDS)[number] }));
  let { state } = createGame({ players, mode, settings: DEFAULT_SETTINGS[mode], seed });
  let steps = 0;
  const trace: number[] = [];
  while (state.phase.kind !== 'over') {
    if (++steps > 6000) throw new Error('a partida não termina');
    const waiting = awaitedPlayers(state);
    const id = waiting[pickIndex(rng, waiting.length)] as string;
    const r = applyCommand(state, id, state.seq, randomCommand(viewFor(state, id), rng));
    state = r.state;
    trace.push(state.rng, state.seq);
    if (deep) {
      checkInvariants(state);
      if (steps % 5 === 0) checkNoLeak(state);
      for (const p of players) for (const e of eventsFor(r.events, p.id)) if (e.event.type === 'intel') expect(e.to).toBe(p.id);
    }
  }
  return { state, trace };
};

describe('partidas aleatórias', () => {
  for (const mode of GAME_MODES) {
    it(`${mode}: termina, conserva cartas e não vaza segredos (3 a 8 jogadores)`, () => {
      for (let n = 3; n <= 8; n++) for (let seed = 1; seed <= 6; seed++) {
        const { state } = play(mode, n, seed * 100 + n, true);
        expect(state.summary?.ranking).toHaveLength(n);
        expect(new Set(state.summary?.ranking.map((r) => r.place)).size).toBe(n);
      }
    });
  }
  it('é determinístico: mesma semente e mesmas jogadas, mesmo resultado', () => {
    expect(play('caos', 6, 42, false)).toEqual(play('caos', 6, 42, false));
  });
});
