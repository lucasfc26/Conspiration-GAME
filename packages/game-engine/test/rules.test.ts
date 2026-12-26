import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '@conspiracao/shared';
import { applyCommand, createGame, viewFor } from '../src/index.js';
import { Table } from './helpers.js';

describe('preparação', () => {
  it('distribui 2 cartas e 2 moedas a cada um, com 24 cartas no total', () => {
    for (const n of [3, 8]) {
      const players = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `p${i}`, avatar: 'regente' as const }));
      const { state } = createGame({ players, mode: 'classico', settings: DEFAULT_SETTINGS.classico, seed: 1 });
      expect(state.players.every((p) => p.cards.length === 2 && p.coins === 2)).toBe(true);
      expect(state.deck.length + n * 2).toBe(24);
    }
  });
  it('recusa menos de 3 e mais de 8 jogadores', () => {
    for (const n of [2, 9]) {
      const players = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `p${i}`, avatar: 'regente' as const }));
      expect(() => createGame({ players, mode: 'classico', settings: DEFAULT_SETTINGS.classico, seed: 1 })).toThrow(/3 a 8/);
    }
  });
});

describe('contestação', () => {
  it('blefe descoberto: perde influência e a ação é cancelada', () => {
    const t = new Table([['espia', 'espia'], ['marechal', 'mercador'], ['oracula', 'diplomata']]);
    t.do('a', { type: 'action', action: 'tributacao' });
    expect(t.phase).toBe('challenge');
    t.do('b', { type: 'challenge' });
    expect(t.events).toContainEqual(expect.objectContaining({ type: 'proof', success: false }));
    expect(t.phase).toBe('lose');
    t.do('a', { type: 'lose', slot: 1 });
    expect(t.influence('a')).toBe(1);
    expect(t.p('a').coins).toBe(2);
    expect(t.turn).toBe('b');
  });

  it('verdade comprovada: o desafiante perde influência e a investigação prossegue', () => {
    const t = new Table([['espia', 'regente'], ['marechal', 'mercador'], ['oracula', 'diplomata']]);
    t.do('a', { type: 'action', action: 'investigacao', targetId: 'b', slot: 0 }).do('c', { type: 'challenge' });
    expect(t.phase).toBe('lose');
    t.do('c', { type: 'lose', slot: 0 });
    expect(t.influence('c')).toBe(1);
    expect(t.phase).toBe('block');
    t.do('b', { type: 'pass' });
    expect(t.p('a').intel).toEqual([expect.objectContaining({ targetId: 'b', characters: ['marechal'] })]);
    expect(t.turn).toBe('b');
  });

  it('a carta provada volta ao baralho e é substituída', () => {
    const t = new Table([['regente', 'espia'], ['marechal', 'mercador'], ['oracula', 'diplomata']]);
    const deck = t.state.deck.length;
    t.do('a', { type: 'action', action: 'tributacao' }).do('b', { type: 'challenge' });
    expect(t.state.deck.length).toBe(deck);
    expect(t.influence('a')).toBe(2);
    t.do('b', { type: 'lose', slot: 0 });
    expect(t.p('a').coins).toBe(5);
  });

  it('ações públicas não podem ser contestadas', () => {
    const t = new Table([['espia', 'espia'], ['marechal', 'mercador'], ['oracula', 'diplomata']]);
    t.do('a', { type: 'action', action: 'assistencia' });
    expect(t.phase).toBe('block');
    expect(() => t.do('b', { type: 'challenge' })).toThrow();
  });

  it('só a primeira contestação vale', () => {
    const t = new Table([['espia', 'espia'], ['marechal', 'mercador'], ['oracula', 'diplomata']]);
    t.do('a', { type: 'action', action: 'tributacao' });
    const { seq } = t.state;
    t.do('b', { type: 'challenge' });
    expect(() => applyCommand(t.state, 'c', seq, { type: 'challenge' })).toThrow(/já avançou/);
  });

  it('blefe sem contestação funciona', () => {
    const t = new Table([['espia', 'espia'], ['marechal', 'mercador'], ['oracula', 'diplomata']]);
    t.do('a', { type: 'action', action: 'tributacao' }).allPass();
    expect(t.p('a').coins).toBe(5);
    expect(t.p('a').stats).toMatchObject({ bluffsMade: 1, bluffsSucceeded: 1, bluffsCaught: 0 });
  });
});

describe('bloqueio', () => {
  it('assassinato bloqueado: moedas perdidas, influência salva', () => {
    const t = new Table([['assassino', 'espia'], ['diplomata', 'mercador'], ['oracula', 'marechal']], { coins: [3] });
    t.do('a', { type: 'action', action: 'assassinato', targetId: 'b' }).allPass();
    t.do('b', { type: 'block', character: 'diplomata' }).allPass();
    expect(t.influence('b')).toBe(2);
    expect(t.p('a').coins).toBe(0);
    expect(t.turn).toBe('b');
  });

  it('bloqueio blefado e contestado: o blefador perde uma e o assassinato leva a outra', () => {
    const t = new Table([['assassino', 'espia'], ['regente', 'mercador'], ['oracula', 'marechal']], { coins: [3] });
    t.do('a', { type: 'action', action: 'assassinato', targetId: 'b' }).allPass();
    t.do('b', { type: 'block', character: 'assassino' }).do('a', { type: 'challenge' }).do('b', { type: 'lose', slot: 0 });
    expect(t.p('b').alive).toBe(false);
    expect(t.p('a').stats.eliminations).toBe(1);
    expect(t.turn).toBe('c');
  });

  it('bloqueio verdadeiro contestado: quem contestou perde e a ação segue bloqueada', () => {
    const t = new Table([['espia', 'espia'], ['regente', 'mercador'], ['oracula', 'marechal']]);
    t.do('a', { type: 'action', action: 'assistencia' }).do('b', { type: 'block', character: 'regente' }).do('c', { type: 'challenge' });
    t.do('c', { type: 'lose', slot: 0 });
    expect(t.p('a').coins).toBe(2);
    expect(t.influence('b')).toBe(2);
  });

  it('assassinato contestado com sucesso devolve as moedas', () => {
    const t = new Table([['espia', 'espia'], ['regente', 'mercador'], ['oracula', 'marechal']], { coins: [3] });
    t.do('a', { type: 'action', action: 'assassinato', targetId: 'b' });
    expect(t.p('a').coins).toBe(0);
    t.do('b', { type: 'challenge' });
    expect(t.p('a').coins).toBe(3);
  });

  it('só o alvo bloqueia ações direcionadas', () => {
    const t = new Table([['marechal', 'espia'], ['regente', 'mercador'], ['marechal', 'marechal']]);
    t.do('a', { type: 'action', action: 'confisco', targetId: 'b' }).allPass();
    expect(() => t.do('c', { type: 'block', character: 'marechal' })).toThrow();
    t.do('b', { type: 'pass' });
    expect([t.p('a').coins, t.p('b').coins]).toEqual([4, 0]);
  });

  it('Mediação só barra a assistência de quem é mais rico', () => {
    const t = new Table([['espia', 'espia'], ['regente', 'mercador'], ['oracula', 'marechal']], { coins: [3, 2, 3] });
    t.do('a', { type: 'action', action: 'assistencia' });
    expect(viewFor(t.state, 'b').me?.blockWith.map((b) => b.character)).toEqual(['regente', 'diplomata']);
    expect(viewFor(t.state, 'c').me?.blockWith.map((b) => b.character)).toEqual(['regente']);
    expect(() => t.do('c', { type: 'block', character: 'diplomata' })).toThrow();
  });
});

describe('identidades', () => {
  it('Interrogatório: o alvo escolhe e a carta fica marcada até mudar', () => {
    const t = new Table([['inquisidor', 'espia'], ['regente', 'mercador'], ['oracula', 'marechal']]);
    t.do('a', { type: 'action', action: 'interrogatorio', targetId: 'b' }).allPass().do('b', { type: 'show', slot: 1 });
    expect(viewFor(t.state, 'c').players[1]?.cards[1]).toEqual({ lost: false, character: null, exposed: 'mercador' });
    expect(t.influence('b')).toBe(2);
    t.do('b', { type: 'action', action: 'troca' }).do('b', { type: 'keep', picks: [0, 1] });
    expect(viewFor(t.state, 'c').players[1]?.cards.every((k) => k.exposed === null)).toBe(true);
  });

  it('descobrir algo rende 1 moeda, mas só se a ação acontecer', () => {
    const t = new Table([['espia', 'oracula'], ['espia', 'mercador'], ['regente', 'marechal']]);
    t.do('a', { type: 'action', action: 'investigacao', targetId: 'b', slot: 0 }).allPass().do('b', { type: 'block', character: 'espia' }).allPass();
    expect(t.p('a').coins).toBe(2);
    t.do('b', { type: 'action', action: 'interrogatorio', targetId: 'c' }).allPass().do('c', { type: 'show', slot: 0 });
    expect(t.p('b').coins).toBe(3);
    t.do('c', { type: 'action', action: 'visao', targetId: 'a', guess: 'regente' }).do('a', { type: 'challenge' }).do('c', { type: 'lose', slot: 0 });
    expect(t.p('c').coins).toBe(2);
  });

  it('Visão responde sim ou não; Premonição só uma vez', () => {
    const t = new Table([['oracula', 'espia'], ['regente', 'mercador'], ['espia', 'marechal']]);
    t.do('a', { type: 'action', action: 'visao', targetId: 'b', guess: 'regente', guess2: 'diplomata' }).allPass();
    expect(t.p('a').intel[0]).toMatchObject({ characters: ['regente', 'diplomata'], answers: [true, false] });
    t.do('b', { type: 'action', action: 'renda' }).do('c', { type: 'action', action: 'renda' });
    expect(() => t.do('a', { type: 'action', action: 'visao', targetId: 'b', guess: 'regente', guess2: 'espia' })).toThrow(/Premonição/);
  });

  it('Aliança protege de terceiros por uma rodada e pode ser traída', () => {
    const t = new Table([['diplomata', 'espia'], ['regente', 'mercador'], ['marechal', 'assassino'], ['espia', 'oracula']], { coins: [2, 2, 5, 2] });
    t.do('a', { type: 'action', action: 'alianca', targetId: 'b' }).allPass().do('b', { type: 'answer', accept: true });
    expect(t.state.pacts).toHaveLength(1);
    t.do('b', { type: 'action', action: 'renda' });
    expect(() => t.do('c', { type: 'action', action: 'confisco', targetId: 'a' })).toThrow(/alvo/);
    t.do('c', { type: 'action', action: 'renda' }).do('d', { type: 'action', action: 'renda' });
    expect(t.state.pacts).toHaveLength(0);

    const u = new Table([['diplomata', 'espia'], ['marechal', 'mercador'], ['marechal', 'assassino']]);
    u.do('a', { type: 'action', action: 'alianca', targetId: 'b' }).allPass().do('b', { type: 'answer', accept: true });
    u.do('b', { type: 'action', action: 'confisco', targetId: 'a' });
    expect(u.has('pact_broken')).toBe(true);
    expect(u.state.pacts).toHaveLength(0);
  });

  it('Comércio rende 3 e a negociação exige aceite', () => {
    const t = new Table([['mercador', 'espia'], ['regente', 'mercador'], ['marechal', 'assassino']]);
    t.do('a', { type: 'action', action: 'comercio', deal: { targetId: 'b', give: 0, take: 2 } }).allPass();
    expect(t.phase).toBe('consent');
    t.do('b', { type: 'answer', accept: true });
    expect([t.p('a').coins, t.p('b').coins]).toEqual([7, 0]);
  });

  it('Troca é secreta e exige o número certo de cartas', () => {
    const t = new Table([['mercador', 'espia'], ['regente', 'mercador'], ['marechal', 'assassino']]);
    t.do('a', { type: 'action', action: 'troca' });
    expect(viewFor(t.state, 'a').phase).toMatchObject({ kind: 'exchange', options: expect.any(Array) });
    expect(viewFor(t.state, 'b').phase).toMatchObject({ kind: 'exchange', options: null });
    expect(() => t.do('a', { type: 'keep', picks: [0] })).toThrow(/2 cartas/);
    expect(() => t.do('a', { type: 'keep', picks: [1, 1] })).toThrow();
    t.do('a', { type: 'keep', picks: [2, 3] });
    expect(t.state.deck).toEqual(expect.arrayContaining(['mercador', 'espia']));
  });
});

describe('golpe e fim de jogo', () => {
  it('com 10 moedas o Golpe é obrigatório', () => {
    const t = new Table([['mercador', 'espia'], ['regente', 'mercador'], ['marechal', 'assassino']], { coins: [10] });
    expect(() => t.do('a', { type: 'action', action: 'renda' })).toThrow(/obrigatório/);
    t.do('a', { type: 'action', action: 'golpe', targetId: 'b' });
    expect(t.phase).toBe('lose');
    expect(t.p('a').coins).toBe(3);
  });

  it('elimina, mantém como espectador e declara o vencedor', () => {
    const t = new Table([['mercador', 'espia'], ['regente', 'mercador'], ['marechal', 'assassino']], { coins: [9] });
    for (const id of ['b', 'c']) (t.p(id).cards[0] as { lost: boolean }).lost = true;
    t.do('a', { type: 'action', action: 'golpe', targetId: 'b' });
    expect(t.p('b').alive).toBe(false);
    expect(t.turn).toBe('c');
    expect(() => applyCommand(t.state, 'b', t.state.seq, { type: 'action', action: 'renda' })).toThrow(/fora do Conselho/);
    t.p('c').coins = 0;
    t.do('c', { type: 'action', action: 'renda' });
    t.p('a').coins = 7;
    t.do('a', { type: 'action', action: 'golpe', targetId: 'c' });
    expect(t.state.phase).toMatchObject({ kind: 'over', winnerId: 'a' });
    expect(viewFor(t.state, 'b').summary?.ranking.map((r) => r.playerId)).toEqual(['a', 'c', 'b']);
  });
});

describe('ordem, tempo e abandono', () => {
  it('não aceita jogada fora do turno nem comando repetido', () => {
    const t = new Table([['mercador', 'espia'], ['regente', 'mercador'], ['marechal', 'assassino']]);
    const before = t.state;
    expect(() => t.do('b', { type: 'action', action: 'renda' })).toThrow(/vez/);
    t.do('a', { type: 'action', action: 'renda' });
    expect(() => applyCommand(t.state, 'a', before.seq, { type: 'action', action: 'renda' })).toThrow(/já avançou/);
    expect(before.players[0]?.coins).toBe(2);
  });

  it('tempo esgotado: renda no turno, silêncio na contestação, recusa na proposta', () => {
    const t = new Table([['mercador', 'espia'], ['regente', 'mercador'], ['marechal', 'assassino']]);
    t.timeout();
    expect(t.p('a').coins).toBe(3);
    t.do('b', { type: 'action', action: 'tributacao' }).timeout();
    expect(t.p('b').coins).toBe(5);
    t.do('c', { type: 'action', action: 'alianca', targetId: 'a' }).allPass().timeout();
    expect(t.state.pacts).toHaveLength(0);
  });

  it('abandono no meio de uma contestação não trava a mesa', () => {
    const t = new Table([['espia', 'espia'], ['regente', 'mercador'], ['marechal', 'assassino'], ['oracula', 'oracula']]);
    t.do('a', { type: 'action', action: 'tributacao' }).do('b', { type: 'challenge' });
    expect(t.phase).toBe('lose');
    t.forfeit('a');
    expect(t.p('a').alive).toBe(false);
    expect(t.turn).toBe('b');
    t.forfeit('c').forfeit('d');
    expect(t.state.phase).toMatchObject({ kind: 'over', winnerId: 'b' });
  });
});

describe('modos avançados', () => {
  const hands: ConstructorParameters<typeof Table>[0] = [['marechal', 'espia'], ['regente', 'mercador'], ['marechal', 'assassino'], ['oracula', 'oracula']];

  it('pacto transfere moedas, mostra uma carta e quebrá-lo torna traidor', () => {
    const t = new Table(hands, { mode: 'conspiracao' });
    t.do('a', { type: 'pact', targetId: 'b', give: 1, take: 0, showSlot: 1 }).do('b', { type: 'answer', accept: true });
    expect([t.p('a').coins, t.p('b').coins]).toEqual([1, 3]);
    expect(t.p('b').intel[0]).toMatchObject({ kind: 'pacto', characters: ['espia'] });
    expect(t.phase).toBe('turn');
    expect(() => t.do('a', { type: 'pact', targetId: 'c', give: 0, take: 0 })).toThrow();
    t.do('a', { type: 'action', action: 'confisco', targetId: 'b' });
    expect(viewFor(t.state, 'c').players[0]?.reputation).toBe('traidor');
  });

  it('blefe descoberto torna suspeito', () => {
    const t = new Table(hands, { mode: 'conspiracao' });
    t.do('a', { type: 'action', action: 'tributacao' }).do('b', { type: 'challenge' });
    expect(viewFor(t.state, 'c').players[0]?.reputation).toBe('suspeito');
  });

  it('cartas de conspiração: suborno, documento falsificado e golpe interno', () => {
    const t = new Table(hands, { mode: 'conspiracao' });
    t.p('a').conspiracy = ['falsificado', 'golpe_interno'];
    t.p('b').conspiracy = ['suborno'];
    t.do('a', { type: 'conspiracy', card: 'falsificado' });
    expect(viewFor(t.state, 'b').players[0]?.coins).toBeNull();
    expect(viewFor(t.state, 'a').players[0]?.coins).toBe(2);
    expect(() => t.do('a', { type: 'conspiracy', card: 'golpe_interno' })).toThrow(/por turno/);
    t.do('a', { type: 'action', action: 'confisco', targetId: 'b' }).do('b', { type: 'bribe' });
    expect(t.has('action_cancelled')).toBe(true);
    expect(t.p('b').coins).toBe(0);
    expect(t.turn).toBe('b');
  });

  it('Golpe Interno inverte a ordem', () => {
    const t = new Table(hands, { mode: 'conspiracao' });
    t.p('a').conspiracy = ['golpe_interno'];
    t.do('a', { type: 'conspiracy', card: 'golpe_interno' }).do('a', { type: 'action', action: 'renda' });
    expect(t.turn).toBe('d');
  });

  it('eventos: guerra civil barateia o assassinato e revolta barateia o golpe contra o mais rico', () => {
    const t = new Table(hands, { mode: 'conspiracao', coins: [5, 6, 1, 1] });
    t.state.realmEvents = [{ event: 'guerra_civil', roundsLeft: 1 }, { event: 'revolta', roundsLeft: 1 }];
    const actions = viewFor(t.state, 'a').me?.actions ?? [];
    expect(actions.find((o) => o.action === 'assassinato')?.cost).toBe(2);
    expect(actions.find((o) => o.action === 'golpe')).toMatchObject({ enabled: true, targets: ['b'], cost: 5 });
  });

  it('limite de rodadas encerra a partida', () => {
    const t = new Table(hands, { mode: 'caos', settings: { maxRounds: 1 }, coins: [2, 9, 2, 2] });
    for (const id of ['a', 'b', 'c', 'd']) t.do(id, { type: 'action', action: 'renda' });
    expect(t.state.phase).toMatchObject({ kind: 'over', winnerId: 'b' });
  });
});
