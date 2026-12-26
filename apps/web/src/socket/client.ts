import { io, type Socket } from 'socket.io-client';
import type { Ack, ClientToServer, GameCommand, ServerToClient } from '@conspiracao/shared';
import { audio } from '../services/audio';
import { presenter } from '../services/presenter';
import { useGame, type GameDriver } from '../stores/game';
import { useSession } from '../stores/session';

/** `?perfil=2` separa a sessão por aba, útil para testar várias pessoas no mesmo navegador. */
const profile = new URLSearchParams(location.search).get('perfil') ?? '';
const TOKEN_KEY = `conspiracao:sessao${profile ? `:${profile}` : ''}`;
const socketPath = `${import.meta.env.BASE_URL}socket.io`;

export const rememberSession = (token: string) => localStorage.setItem(TOKEN_KEY, token);

const socket: Socket<ServerToClient, ClientToServer> = io({
  path: socketPath,
  auth: (send) => send({ token: localStorage.getItem(TOKEN_KEY) }),
  autoConnect: false,
  // WebSocket direto: conecta mais rápido. O polling fica para redes que o bloqueiam.
  transports: ['websocket', 'polling'],
  tryAllTransports: true,
  reconnectionDelayMax: 4000,
});

type Payload<E extends keyof ClientToServer> = Parameters<ClientToServer[E]>[0];
type Data<E extends keyof ClientToServer> = Parameters<Parameters<ClientToServer[E]>[1]>[0] extends Ack<infer T> ? T : never;

/** Envia e espera a confirmação. Erros viram uma resposta comum, nunca uma exceção. */
export const ask = async <E extends keyof ClientToServer>(event: E, payload: Payload<E>): Promise<Ack<Data<E>>> => {
  try {
    const loose = socket.timeout(8000) as unknown as { emitWithAck(e: string, p: unknown): Promise<Ack<Data<E>>> };
    return await loose.emitWithAck(event, payload);
  } catch {
    return { ok: false, error: 'O servidor não respondeu. Verifique sua conexão.' };
  }
};

/** Igual a `ask`, mas mostra o erro na tela. */
export const act = async <E extends keyof ClientToServer>(event: E, payload: Payload<E>): Promise<Data<E> | null> => {
  const r = await ask(event, payload);
  if (r.ok) return r.data;
  useSession.getState().notify(r.error);
  return null;
};

const onlineDriver: GameDriver = {
  tutorial: false,
  send: (seq: number, command: GameCommand) => ask('game:command', { seq, command }),
  leave: () => { void act('room:leave', {}); },
};

let emoteKey = 1;

export const connect = () => {
  const session = useSession;
  socket.on('connect', () => session.setState({ connection: 'conectado' }));
  socket.on('disconnect', () => session.setState((s) => (s.connection === 'substituida' ? s : { connection: 'caiu' })));
  socket.on('session:ready', ({ playerId, token }) => {
    rememberSession(token);
    session.setState({ playerId });
  });
  socket.on('session:replaced', () => {
    session.setState({ connection: 'substituida' });
    socket.disconnect();
  });
  socket.on('session:denied', () => {
    session.setState({ connection: 'negada' });
    socket.disconnect();
  });
  socket.on('room:state', (room) => {
    const { screen, room: before } = session.getState();
    session.setState({ room, ...(room?.code !== before?.code ? { chat: [], unreadChat: 0 } : {}) });
    if (useGame.getState().driver?.tutorial) return;
    if (room && before?.code === room.code && room.status === 'lobby' && room.members.length > before.members.length) audio.play('passos');
    if (!room && (screen === 'sala' || screen === 'partida')) {
      presenter.reset();
      session.getState().go('menu');
    }
    // Durante a tela de resultado a pessoa volta ao salão quando quiser.
    if (room?.status === 'lobby' && (screen === 'menu' || screen === 'colecao')) session.getState().go('sala');
    // Partida encerrada enquanto esta pessoa estava fora: não há mais o que mostrar.
    if (room?.status === 'lobby' && screen === 'partida' && !presenter.reachingEnd()) {
      presenter.reset();
      session.getState().go('sala');
    }
  });
  socket.on('room:kicked', () => session.getState().notify('O anfitrião removeu você da sala.', 'aviso'));
  socket.on('game:update', (update) => {
    if (useGame.getState().driver !== onlineDriver) {
      presenter.reset();
      useGame.setState({ driver: onlineDriver });
    }
    if (session.getState().screen !== 'partida') session.getState().go('partida');
    presenter.push(update);
  });
  socket.on('chat:message', (m) => session.setState((s) => ({ chat: [...s.chat.slice(-99), m], unreadChat: s.unreadChat + (m.playerId === s.playerId ? 0 : 1) })));
  socket.on('chat:emote', ({ playerId, emote }) => {
    const key = emoteKey++;
    session.setState((s) => ({ emotes: { ...s.emotes, [playerId]: { emote, key } } }));
    setTimeout(() => session.setState((s) => {
      if (s.emotes[playerId]?.key !== key) return s;
      const { [playerId]: _gone, ...emotes } = s.emotes;
      return { emotes };
    }), 3200);
  });
  socket.connect();
};

export const reconnectHere = () => {
  useSession.setState({ connection: 'conectando' });
  socket.connect();
};
