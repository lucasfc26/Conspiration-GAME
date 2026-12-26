import { DEFAULT_SETTINGS, type CharacterId, type GameCommand, type GameEvent, type GameMode, type GameSettings } from '@conspiracao/shared';
import { applyCommand, createGame, forfeit, applyTimeout, type GameState } from '../src/index.js';

export const FILLER: CharacterId[] = ['regente', 'espia', 'marechal', 'mercador', 'inquisidor', 'assassino', 'oracula', 'diplomata'];

/** Mesa de teste: jogadores a, b, c… com mãos definidas e ordem fixa. */
export class Table {
  state: GameState;
  events: GameEvent[] = [];

  constructor(hands: [CharacterId, CharacterId][], options: { mode?: GameMode; settings?: Partial<GameSettings>; coins?: number[]; seed?: number } = {}) {
    const mode = options.mode ?? 'classico';
    const result = createGame({
      players: hands.map((_, i) => ({ id: 'abcdefgh'[i] as string, name: `J${i}`, avatar: FILLER[i] as CharacterId })),
      mode,
      settings: { ...DEFAULT_SETTINGS[mode], events: false, startingCoins: 2, incomeBonus: 0, maxRounds: 0, ...options.settings },
      seed: options.seed ?? 7,
      stackedDeck: [...hands.flat(), ...FILLER],
      keepOrder: true,
    });
    this.state = result.state;
    options.coins?.forEach((coins, i) => { (this.state.players[i] as { coins: number }).coins = coins; });
  }

  do(id: string, command: GameCommand) {
    const r = applyCommand(this.state, id, this.state.seq, command);
    this.state = r.state;
    this.events = r.events.map((e) => e.event);
    return this;
  }
  /** Todos os que ainda não responderam deixam passar. */
  allPass() {
    const { phase } = this.state;
    if (phase.kind !== 'challenge' && phase.kind !== 'block') throw new Error(`fase inesperada: ${phase.kind}`);
    for (const id of [...phase.waitingFor]) this.do(id, { type: 'pass' });
    return this;
  }
  timeout() {
    const r = applyTimeout(this.state);
    this.state = r.state;
    this.events = r.events.map((e) => e.event);
    return this;
  }
  forfeit(id: string) {
    const r = forfeit(this.state, id);
    this.state = r.state;
    this.events = r.events.map((e) => e.event);
    return this;
  }
  p(id: string) {
    const p = this.state.players.find((x) => x.id === id);
    if (!p) throw new Error(id);
    return p;
  }
  influence(id: string) { return this.p(id).cards.filter((c) => !c.lost).length; }
  get phase() { return this.state.phase.kind; }
  get turn() { return this.state.turnPlayerId; }
  has(type: GameEvent['type']) { return this.events.some((e) => e.type === type); }
}
