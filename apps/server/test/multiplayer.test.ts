import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { io, type Socket } from 'socket.io-client';
import type { Ack, ClientToServer, GameUpdate, RoomView, ServerToClient } from '@conspiracao/shared';
import { randomCommand } from '../../../packages/game-engine/test/random-policy.js';
import { createApp } from '../src/app.js';

let app: INestApplication;
let url: string;

beforeAll(async () => {
  app = await createApp({ port: 0, production: false, sessionSecret: 'segredo-de-teste-123', corsOrigin: null, databaseUrl: null, maxRooms: 50, maselApiUrl: null, maselClientId: null, maselClientSecret: null, maselRequired: false }, 'error');
  await app.listen(0, '127.0.0.1');
  url = (await app.getUrl()).replace('[::1]', '127.0.0.1');
});
afterAll(() => app.close());

class Client {
  socket: Socket<ServerToClient, ClientToServer>;
  id = '';
  token = '';
  room: RoomView | null = null;
  updates: GameUpdate[] = [];
  chats: string[] = [];
  replaced = false;
  private readonly rng: { rng: number };

  constructor(readonly name: string, token?: string) {
    this.rng = { rng: name.length * 7919 + name.charCodeAt(name.length - 1) };
    this.socket = io(url, { transports: ['websocket'], auth: { token }, reconnection: false, forceNew: true });
    this.socket.on('session:ready', (s) => { this.id = s.playerId; this.token = s.token; });
    this.socket.on('session:replaced', () => { this.replaced = true; });
    this.socket.on('room:state', (r) => { this.room = r; });
    this.socket.on('game:update', (u) => { this.updates.push(u); });
    this.socket.on('chat:message', (m) => { this.chats.push(m.text); });
  }
  get view() { return this.updates.at(-1)?.view; }
  ready() { return until(() => this.id !== ''); }
  // Os testes também enviam lixo de propósito, por isso o payload é livre.
  ask<T = null>(event: keyof ClientToServer, payload: unknown = {}): Promise<Ack<T>> {
    return (this.socket as unknown as { timeout(ms: number): { emitWithAck(e: string, p: unknown): Promise<Ack<T>> } }).timeout(4000).emitWithAck(event, payload);
  }
  async ok<T = null>(event: keyof ClientToServer, payload: unknown = {}): Promise<T> {
    const r = await this.ask<T>(event, payload);
    if (!r.ok) throw new Error(`${event}: ${r.error}`);
    return r.data;
  }
  play() {
    const { view } = this;
    if (!view) throw new Error('sem partida');
    return this.ask('game:command', { seq: view.phase.seq, command: randomCommand(view, this.rng) });
  }
  get awaited() {
    const p = this.view?.phase;
    if (!p || p.kind === 'over') return false;
    return p.kind === 'challenge' || p.kind === 'block' ? p.waitingFor.includes(this.id) : p.playerId === this.id;
  }
}

const until = async (check: () => boolean, ms = 4000) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > ms) throw new Error('tempo esgotado esperando a condição');
    await new Promise((r) => setTimeout(r, 5));
  }
};

const table = async (n: number, prefix: string, mode?: string) => {
  const clients = Array.from({ length: n }, (_, i) => new Client(`${prefix}${i}`));
  await Promise.all(clients.map((c) => c.ready()));
  const host = clients[0] as Client;
  const { code } = await host.ok<{ code: string }>('room:create', { nickname: host.name });
  for (const c of clients.slice(1)) await c.ok('room:join', { nickname: c.name, code: code.toLowerCase() });
  if (mode) await host.ok('room:configure', { mode });
  await Promise.all(clients.slice(1).map((c) => c.ok('room:ready', { ready: true })));
  return { clients, host, code };
};

const started = async (n: number, prefix: string, mode?: string) => {
  const t = await table(n, prefix, mode);
  await t.host.ok('room:start');
  await until(() => t.clients.every((c) => c.updates.length > 0));
  return t;
};

const playToEnd = async (clients: Client[]) => {
  for (let i = 0; i < 6000; i++) {
    if (clients.every((c) => c.view?.phase.kind === 'over')) return;
    const seqs = clients.map((c) => c.view?.phase.seq);
    const next = new Set(seqs).size === 1 ? clients.find((c) => c.awaited) : undefined;
    if (!next) { await new Promise((r) => setTimeout(r, 1)); continue; }
    const before = next.updates.length;
    const r = await next.play();
    if (r.ok) await until(() => next.updates.length > before);
    else if (r.error.startsWith('Muitas')) await new Promise((x) => setTimeout(x, 100));
    else throw new Error(r.error);
  }
  throw new Error('a partida não terminou');
};

describe('salas', () => {
  it('cria, entra pelo código, recusa nomes repetidos e códigos errados', async () => {
    const { clients, host, code } = await table(3, 'sala');
    expect(code).toMatch(/^[A-Z2-9]{5}$/);
    await until(() => host.room?.members.length === 3);
    expect(new Set(host.room?.members.map((m) => m.avatar)).size).toBe(3);
    const other = new Client('sala1');
    await other.ready();
    expect(await other.ask('room:join', { nickname: 'SALA1', code })).toMatchObject({ ok: false, error: expect.stringMatching(/nome/) });
    expect(await other.ask('room:join', { nickname: 'x', code })).toMatchObject({ ok: false, error: expect.stringMatching(/2 letras/) });
    expect(await other.ask('room:join', { nickname: 'outro', code: 'ZZZZZ' })).toMatchObject({ ok: false });
    expect(JSON.stringify(clients.map((c) => c.room))).not.toContain(host.token);
  });

  it('só o anfitrião configura, expulsa e inicia; a liderança passa quando ele sai', async () => {
    const { clients, host } = await table(4, 'anf');
    const [, b, c, d] = clients as [Client, Client, Client, Client];
    for (const [event, payload] of [['room:configure', { mode: 'caos' }], ['room:kick', { playerId: c.id }], ['room:start', {}]] as const) {
      expect((await b.ask(event, payload)).ok).toBe(false);
    }
    await host.ok('room:kick', { playerId: d.id });
    await until(() => d.room === null && b.room?.members.length === 3);
    await host.ok('room:leave');
    await until(() => b.room?.hostId === b.id);
  });

  it('não inicia com menos de 3 pessoas nem sem todos prontos', async () => {
    const { host, clients } = await table(3, 'pronto');
    await (clients[1] as Client).ok('room:ready', { ready: false });
    expect(await host.ask('room:start')).toMatchObject({ ok: false, error: expect.stringMatching(/prontos/) });
    await (clients[1] as Client).ok('room:leave');
    expect(await host.ask('room:start')).toMatchObject({ ok: false, error: expect.stringMatching(/3 jogadores/) });
  });

  it('sala pública aparece na lista; privada não', async () => {
    const { host, code } = await table(3, 'pub');
    expect((await host.ok<{ code: string }[]>('room:list')).some((r) => r.code === code)).toBe(false);
    await host.ok('room:configure', { isPrivate: false });
    expect((await host.ok<{ code: string }[]>('room:list')).some((r) => r.code === code)).toBe(true);
  });
});

describe('partida real por WebSocket', () => {
  for (const [n, mode] of [[3, 'classico'], [8, 'classico'], [5, 'conspiracao'], [8, 'caos']] as const) {
    it.concurrent(`${n} jogadores, modo ${mode}: joga até o fim sem vazar segredos`, async () => {
      const { clients } = await started(n, `m${n}${mode.slice(0, 2)}`, mode);
      await playToEnd(clients);
      const winners = new Set(clients.map((c) => c.view?.summary?.winnerId));
      expect(winners.size).toBe(1);
      for (const c of clients) {
        for (const u of c.updates) {
          expect(u.view.meId).toBe(c.id);
          expect(u.events.every((e) => e.to === undefined || e.to === c.id)).toBe(true);
          if (u.view.phase.kind === 'over') continue;
          expect(u.view.summary).toBeNull();
          for (const p of u.view.players) for (const k of p.cards) if (!k.lost) expect(k.character).toBeNull();
          if (u.view.phase.kind === 'exchange' && u.view.phase.playerId !== c.id) expect(u.view.phase.options).toBeNull();
        }
        expect(c.room?.status).toBe('lobby');
      }
    }, 60_000);
  }

  it('dois jogadores contestando ao mesmo tempo: só um é aceito', async () => {
    const { clients } = await started(4, 'sim');
    const actor = clients.find((c) => c.awaited) as Client;
    const others = clients.filter((c) => c !== actor);
    await actor.ok('game:command', { seq: actor.view?.phase.seq, command: { type: 'action', action: 'tributacao' } });
    await until(() => others.every((c) => c.view?.phase.kind === 'challenge'));
    const seq = others[0]?.view?.phase.seq;
    const results = await Promise.all(others.map((c) => c.ask('game:command', { seq, command: { type: 'challenge' } })));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });

  it('comando duplicado não age duas vezes', async () => {
    const { clients } = await started(3, 'dup');
    const actor = clients.find((c) => c.awaited) as Client;
    const message = { seq: actor.view?.phase.seq, command: { type: 'action', action: 'renda' } };
    const [a, b] = await Promise.all([actor.ask('game:command', message), actor.ask('game:command', message)]);
    expect([a?.ok, b?.ok]).toEqual([true, false]);
    await until(() => actor.view?.me?.coins === 3);
  });
});

describe('reconexão e integridade', () => {
  it('quem cai volta para a mesma mão, inclusive durante uma contestação', async () => {
    const { clients } = await started(3, 'rec');
    const actor = clients.find((c) => c.awaited) as Client;
    const dropped = clients.find((c) => c !== actor) as Client;
    const watcher = clients.find((c) => c !== actor && c !== dropped) as Client;
    const hand = dropped.view?.me?.cards;
    await actor.ok('game:command', { seq: actor.view?.phase.seq, command: { type: 'action', action: 'tributacao' } });
    dropped.socket.disconnect();
    await until(() => watcher.room?.members.find((m) => m.id === dropped.id)?.connected === false);

    const back = new Client('rec-volta', dropped.token);
    await until(() => back.updates.length > 0);
    expect(back.id).toBe(dropped.id);
    expect(back.updates[0]?.snapshot).toBe(true);
    expect(back.view?.me?.cards).toEqual(hand);
    expect(back.view?.phase.kind).toBe('challenge');
    expect(back.updates[0]?.events.some((e) => e.event.type === 'action_declared')).toBe(true);
    expect((await back.ask('game:command', { seq: back.view?.phase.seq, command: { type: 'pass' } })).ok).toBe(true);
  });

  it('token adulterado não assume a identidade de outra pessoa', async () => {
    const { host } = await started(3, 'tok');
    const thief = new Client('ladrao', `${host.id}.assinaturafalsa`);
    await thief.ready();
    expect(thief.id).not.toBe(host.id);
    expect(thief.updates).toHaveLength(0);
  });

  it('segunda aba assume e a primeira é encerrada', async () => {
    const { host } = await table(3, 'aba');
    const second = new Client('aba-nova', host.token);
    await until(() => host.replaced && second.room !== null);
    expect(second.room?.members.find((m) => m.id === host.id)?.connected).toBe(true);
  });

  it('recusa mensagens malformadas, jogadas fora da vez e enxurradas', async () => {
    const { clients } = await started(3, 'mal');
    const idle = clients.find((c) => !c.awaited) as Client;
    const seq = idle.view?.phase.seq;
    for (const bad of [null, 'x', {}, { seq, command: { type: 'nada' } }, { seq, command: { type: 'action', action: 'renda', coins: 99 } }, { seq: -1, command: { type: 'pass' } }]) {
      expect((await idle.ask('game:command', bad)).ok).toBe(false);
    }
    expect((await idle.ask('game:command', { seq, command: { type: 'action', action: 'renda' } })).ok).toBe(false);
    const flood = await Promise.all(Array.from({ length: 60 }, () => idle.ask('room:list')));
    expect(flood.some((r) => !r.ok)).toBe(true);
  });

  it('abandonar a partida elimina o jogador e a mesa continua', async () => {
    const { clients } = await started(3, 'aba2');
    const [a, b, c] = clients as [Client, Client, Client];
    await a.ok('room:leave');
    await until(() => b.view?.players.find((p) => p.id === a.id)?.alive === false);
    await playToEnd([b, c]);
  });

  it('chat remove caracteres de controle e chega a todos', async () => {
    const { clients, host } = await table(3, 'chat');
    await host.ok('chat:send', { text: '  olá\u202e   conselho ' });
    await until(() => clients.every((c) => c.chats[0] === 'olá conselho'));
    expect((await host.ask('chat:send', { text: '   ' })).ok).toBe(false);
  });
});
