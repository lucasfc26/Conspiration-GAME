/**
 * Simulação de equilíbrio do modo clássico: npm run balance
 * Jogadores automáticos com um critério simples (jogam o que têm, blefam às vezes, duvidam quando as cartas à vista tornam a alegação improvável).
 * Serve para comparar identidades entre si, não para prever partidas entre pessoas.
 */
import { applyCommand, awaitedPlayers, createGame, viewFor } from '../../packages/game-engine/dist/index.js';
import { ACTIONS, CHARACTER_IDS, DEFAULT_SETTINGS, type CharacterId, type GameCommand, type GameView } from '../../packages/shared/dist/index.js';

const GAMES = Number(process.argv[2] ?? 4000);
let s = 7; const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)] as T;
const VALUE: Record<string, number> = { golpe: 9, assassinato: 6.5, tributacao: 5, comercio: 5, confisco: 4.8, interrogatorio: 2.2, investigacao: 2.4, visao: 2, alianca: 3, assistencia: 2.6, troca: 2.2, renda: 1.6 };

const policy = (v: GameView): GameCommand => {
  const me = v.me as NonNullable<GameView['me']>; const { phase } = v;
  const hidden = me.cards.flatMap((c, i) => (c.lost ? [] : [i]));
  /** Cópias da identidade que já estão à vista de quem decide. */
  const seen = (c: CharacterId) => me.cards.filter((x) => x.character === c).length + v.players.filter((p) => p.id !== v.meId).flatMap((p) => p.cards).filter((x) => x.lost && x.character === c).length;
  const threat = (ids: readonly string[]) => [...ids].sort((a, b) => { const w = (id: string) => { const p = v.players.find((x) => x.id === id); return (p?.coins ?? 0) + (p?.cards.filter((c) => !c.lost).length ?? 0) * 3; }; return w(b) - w(a) + (rnd() - 0.5) * 4; })[0] as string;
  switch (phase.kind) {
    case 'turn': {
      const o = me.actions.filter((a) => a.enabled).map((a) => ({ a, w: (VALUE[a.action] ?? 1) * (a.bluff ? 0.55 : 1) * (0.6 + rnd() * 0.8) })).sort((x, y) => y.w - x.w)[0]?.a as (typeof me.actions)[number];
      return { type: 'action', action: o.action, ...(o.targets.length ? { targetId: threat(o.targets) } : {}), ...(o.action === 'visao' ? { guess: pick(CHARACTER_IDS) } : {}) };
    }
    case 'challenge': return { type: rnd() < [0.05, 0.1, 0.3, 1][seen(phase.character)]! * (v.current?.targetId === v.meId ? 1.8 : 1) ? 'challenge' : 'pass' };
    case 'block': { const own = me.blockWith.find((b) => !b.bluff); if (own) return { type: 'block', character: own.character }; const b = me.blockWith[0]; return b && rnd() < (v.current?.action === 'assassinato' ? 0.45 : 0.1) ? { type: 'block', character: b.character } : { type: 'pass' }; }
    case 'lose': case 'interrogate': { const rank = (i: number) => VALUE[Object.values(ACTIONS).find((a) => a.claim === me.cards[i]?.character)?.type ?? ''] ?? 1; const slot = hidden.sort((a, b) => rank(a) - rank(b))[0] as number; return phase.kind === 'lose' ? { type: 'lose', slot } : { type: 'show', slot }; }
    case 'exchange': return { type: 'keep', picks: phase.keep === 1 ? [0] : [0, 1] };
    case 'consent': return { type: 'answer', accept: phase.take === 0 };
    default: throw new Error('acabou');
  }
};

for (const n of [3, 5, 8]) {
  const won = new Map<CharacterId, [number, number]>(CHARACTER_IDS.map((c) => [c, [0, 0]])); let rounds = 0; let steps = 0; let first = 0;
  const games = Math.round(GAMES / (n / 3));
  for (let g = 0; g < games; g++) {
    let { state } = createGame({ players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, avatar: CHARACTER_IDS[i] as CharacterId })), mode: 'classico', settings: DEFAULT_SETTINGS.classico, seed: g + 1 });
    const start = new Map(state.players.map((p) => [p.id, [...new Set(p.cards.map((c) => c.character))]])); const opener = state.turnPlayerId;
    while (state.phase.kind !== 'over') { const id = pick(awaitedPlayers(state)); state = applyCommand(state, id, state.seq, policy(viewFor(state, id))).state; steps++; }
    const w = state.phase.winnerId; rounds += state.round; if (w === opener) first++;
    for (const [id, cards] of start) for (const c of cards) { const e = won.get(c) as [number, number]; e[1]++; if (id === w) e[0]++; }
  }
  console.log(`\n${n} jogadores, ${games} partidas: ${(rounds / games).toFixed(1)} rodadas, ${(steps / games).toFixed(0)} decisões; quem começa vence ${((first / games) * 100).toFixed(0)}% (justo: ${(100 / n).toFixed(0)}%)`);
  console.log([...won].map(([c, [w, t]]) => `${c} ${((w / t) * n).toFixed(2)}`).join('  '), '(1,00 = na média)');
}
