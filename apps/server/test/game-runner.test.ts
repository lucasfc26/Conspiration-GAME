import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type GameUpdate } from '@conspiracao/shared';
import { GameRunner } from '../src/modules/game/game-runner.js';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

const setup = () => {
  const last = new Map<string, GameUpdate>();
  const finished = vi.fn();
  const failed = vi.fn();
  const runner = new GameRunner(
    { players: ['a', 'b', 'c'].map((id) => ({ id, name: id, avatar: 'regente' })), mode: 'classico', settings: { ...DEFAULT_SETTINGS.classico, turnSeconds: 30, responseSeconds: 10 }, seed: 5, keepOrder: true },
    { send: (id, u) => { last.set(id, u); }, finished, failed },
  );
  const view = (id = 'a') => (last.get(id) as GameUpdate).view;
  return { runner, last, finished, failed, view };
};

describe('GameRunner', () => {
  it('estourou o prazo do turno: joga Renda e segue', () => {
    const { view, last } = setup();
    expect(last.get('a')?.totalMs).toBe(30_000);
    vi.advanceTimersByTime(35_000);
    expect(view().players[0]?.coins).toBe(3);
    expect(view().turnPlayerId).toBe('b');
  });

  it('ausente além da tolerância não segura a mesa', () => {
    const { runner, view } = setup();
    runner.playerDisconnected('a');
    runner.playerAbsent('a');
    vi.advanceTimersByTime(1500);
    expect(view('b').turnPlayerId).toBe('b');
  });

  it('sem ninguém conectado a partida pausa e retoma na reconexão', () => {
    const { runner, view } = setup();
    for (const id of ['a', 'b', 'c']) runner.playerDisconnected(id);
    vi.advanceTimersByTime(10 * 60_000);
    runner.playerConnected('b');
    expect(runner.snapshot('b').view.turnPlayerId).toBe('a');
    vi.advanceTimersByTime(31_000);
    expect(view('b').turnPlayerId).toBe('b');
  });

  it('mesa inteira parada ainda assim termina a partida', () => {
    const { finished, failed } = setup();
    vi.advanceTimersByTime(6 * 3_600_000);
    expect(failed).not.toHaveBeenCalled();
    expect(finished).toHaveBeenCalledTimes(1);
  });
});
