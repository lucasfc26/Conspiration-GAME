/**
 * SÓ PARA DESENVOLVIMENTO. Conecta clientes automáticos a uma sala para testar a interface sozinho.
 * Eles usam o protocolo público, como qualquer navegador; o servidor não sabe que existem e nada disto vai para a produção.
 *
 *   npm run dev:guests -- <CÓDIGO> [quantidade] [ritmo em ms]
 */
import { io, type Socket } from 'socket.io-client';
import type { GameUpdate, RoomView } from '../../packages/shared/dist/index.js';

const [code, count = '3', pace = '1200'] = process.argv.slice(2);
if (!code) { console.error('Informe o código da sala.'); process.exit(1); }
const url = process.env['SERVER_URL'] ?? 'http://localhost:3000';
const NAMES = ['Beatriz', 'Caio', 'Dandara', 'Enzo', 'Flora', 'Gael', 'Helena'];
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)] as T;

const decide = (u: GameUpdate) => {
  const { me, meId, phase } = u.view;
  if (!me) return null;
  const hidden = me.cards.flatMap((c, i) => (c.lost ? [] : [i]));
  switch (phase.kind) {
    case 'turn': {
      if (phase.playerId !== meId) return null;
      const card = me.conspiracyOptions.find((o) => o.enabled);
      if (card && Math.random() < 0.4) return { type: 'conspiracy', card: card.card, ...(card.targets.length ? { targetId: pick(card.targets) } : {}) };
      if (me.pactTargets.length && Math.random() < 0.25) return { type: 'pact', targetId: pick(me.pactTargets), give: 0, take: 0 };
      const open = me.actions.filter((a) => a.enabled);
      const honest = open.filter((a) => !a.bluff);
      const coup = open.find((a) => a.action === 'golpe');
      const o = coup ?? pick(Math.random() < 0.75 ? honest : open);
      return { type: 'action', action: o.action, ...(o.targets.length ? { targetId: pick(o.targets) } : {}), ...(o.action === 'visao' ? { guess: 'regente' } : {}) };
    }
    case 'challenge': return phase.waitingFor.includes(meId ?? '') ? { type: Math.random() < 0.13 ? 'challenge' : 'pass' } : null;
    case 'block': {
      if (!phase.waitingFor.includes(meId ?? '')) return null;
      const b = me.blockWith.find((x) => !x.bluff) ?? (Math.random() < 0.15 ? me.blockWith[0] : undefined);
      return b ? { type: 'block', character: b.character } : { type: 'pass' };
    }
    case 'over': return null;
    default:
      if (phase.playerId !== meId) return null;
      if (phase.kind === 'lose') return { type: 'lose', slot: pick(hidden) };
      if (phase.kind === 'interrogate') return { type: 'show', slot: pick(hidden) };
      if (phase.kind === 'exchange') return { type: 'keep', picks: phase.keep === 1 ? [0] : [0, 1] };
      return { type: 'answer', accept: phase.kind === 'consent' && phase.take <= me.coins && Math.random() < 0.7 };
  }
};

for (const name of NAMES.slice(0, Number(count))) {
  const socket: Socket = io(url, { transports: ['websocket'] });
  let timer: NodeJS.Timeout | undefined;
  socket.on('session:ready', async () => {
    const r = await socket.emitWithAck('room:join', { nickname: name, code });
    console.log(name, r.ok ? 'entrou' : r.error);
    if (!r.ok) socket.disconnect();
  });
  socket.on('room:state', (room: RoomView | null) => {
    const me = room?.members.find((m) => m.id === room.meId);
    if (room?.status === 'lobby' && me && !me.ready && room.hostId !== me.id) setTimeout(() => socket.emit('room:ready', { ready: true }), 400);
  });
  socket.on('game:update', (u: GameUpdate) => {
    const command = decide(u);
    clearTimeout(timer);
    if (command) timer = setTimeout(() => socket.emit('game:command', { seq: u.view.phase.seq, command }), Number(pace) * (0.7 + Math.random() * 0.8) + (Number(pace) >= 200 && u.remainingMs && u.totalMs ? Math.max(0, u.remainingMs - u.totalMs) : 0));
  });
}
