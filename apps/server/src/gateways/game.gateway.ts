import { Inject, Logger } from '@nestjs/common';
import {
  ConnectedSocket, MessageBody, SubscribeMessage, WebSocketGateway,
  type OnGatewayConnection, type OnGatewayDisconnect, type OnGatewayInit,
} from '@nestjs/websockets';
import type { Socket } from 'socket.io';
import type { z } from 'zod';
import { RuleError } from '@conspiracao/game-engine';
import {
  avatarSchema, chatSchema, configureSchema, createRoomSchema, emoteSchema, gameCommandSchema, joinRoomSchema, kickSchema, readySchema,
  type Ack, type ClientToServer, type GameCommand, type ServerToClient,
} from '@conspiracao/shared';
import { RateLimiter } from '../common/rate-limit.js';
import { UserError } from '../common/user-error.js';
import { CONFIG, type AppConfig } from '../common/config.js';
import { SessionService } from '../modules/auth/session.service.js';
import type { Outbox } from '../modules/rooms/outbox.js';
import { RoomsService } from '../modules/rooms/rooms.service.js';

interface SocketData {
  playerId: string;
  limiter: RateLimiter;
  chatLimiter: RateLimiter;
}
type GameSocket = Socket<ClientToServer, ServerToClient, Record<string, never>, SocketData>;

@WebSocketGateway()
export class GameGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, Outbox {
  private readonly logger = new Logger('Gateway');
  /** Uma conexão por jogador: a mais recente vence. */
  private readonly sockets = new Map<string, GameSocket>();

  constructor(
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(RoomsService) private readonly rooms: RoomsService,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  afterInit() { this.rooms.attach(this); }

  send<E extends keyof ServerToClient>(playerId: string, event: E, ...args: Parameters<ServerToClient[E]>) {
    // O par evento/argumentos já foi verificado pela assinatura genérica.
    (this.sockets.get(playerId) as Socket | undefined)?.emit(event, ...args);
  }

  handleConnection(socket: GameSocket) {
    const known = this.sessions.verify((socket.handshake.auth as { token?: unknown }).token);
    if (!known && this.config.maselRequired) {
      socket.emit('session:denied');
      socket.disconnect(true);
      return;
    }
    const session = known ?? this.sessions.create();
    const { playerId } = session;
    socket.data = { playerId, limiter: new RateLimiter(25, 10), chatLimiter: new RateLimiter(5, 1) };
    const previous = this.sockets.get(playerId);
    this.sockets.set(playerId, socket);
    if (previous) {
      previous.emit('session:replaced');
      previous.disconnect(true);
    }
    socket.emit('session:ready', session);
    this.rooms.connected(playerId);
  }

  handleDisconnect(socket: GameSocket) {
    const { playerId } = socket.data;
    if (!playerId || this.sockets.get(playerId) !== socket) return;
    this.sockets.delete(playerId);
    this.rooms.disconnected(playerId);
  }

  @SubscribeMessage('room:create')
  create(@ConnectedSocket() s: GameSocket, @MessageBody() body: unknown) {
    return this.handle(s, createRoomSchema, body, (id, p) => ({ code: this.rooms.create(id, p.nickname, p.name) }));
  }
  @SubscribeMessage('room:join')
  join(@ConnectedSocket() s: GameSocket, @MessageBody() body: unknown) {
    return this.handle(s, joinRoomSchema, body, (id, p) => ({ code: this.rooms.join(id, p.nickname, p.code) }));
  }
  @SubscribeMessage('room:leave')
  leave(@ConnectedSocket() s: GameSocket) { return this.handle(s, null, null, (id) => { this.rooms.leave(id); return null; }); }
  @SubscribeMessage('room:list')
  list(@ConnectedSocket() s: GameSocket) { return this.handle(s, null, null, () => this.rooms.listPublic()); }
  @SubscribeMessage('room:ready')
  ready(@ConnectedSocket() s: GameSocket, @MessageBody() body: unknown) {
    return this.handle(s, readySchema, body, (id, p) => { this.rooms.setReady(id, p.ready); return null; });
  }
  @SubscribeMessage('room:avatar')
  avatar(@ConnectedSocket() s: GameSocket, @MessageBody() body: unknown) {
    return this.handle(s, avatarSchema, body, (id, p) => { this.rooms.setAvatar(id, p.avatar); return null; });
  }
  @SubscribeMessage('room:configure')
  configure(@ConnectedSocket() s: GameSocket, @MessageBody() body: unknown) {
    return this.handle(s, configureSchema, body, (id, p) => { this.rooms.configure(id, p); return null; });
  }
  @SubscribeMessage('room:kick')
  kick(@ConnectedSocket() s: GameSocket, @MessageBody() body: unknown) {
    return this.handle(s, kickSchema, body, (id, p) => { this.rooms.kick(id, p.playerId); return null; });
  }
  @SubscribeMessage('room:start')
  start(@ConnectedSocket() s: GameSocket) { return this.handle(s, null, null, (id) => { this.rooms.start(id); return null; }); }

  @SubscribeMessage('game:command')
  command(@ConnectedSocket() s: GameSocket, @MessageBody() body: unknown) {
    return this.handle(s, gameCommandSchema, body, (id, p) => { this.rooms.command(id, p.seq, p.command as GameCommand); return null; });
  }

  @SubscribeMessage('chat:send')
  chat(@ConnectedSocket() s: GameSocket, @MessageBody() body: unknown) {
    return this.handle(s, chatSchema, body, (id, p) => { this.assertChat(s); this.rooms.chat(id, p.text); return null; });
  }
  @SubscribeMessage('chat:emote')
  emote(@ConnectedSocket() s: GameSocket, @MessageBody() body: unknown) {
    return this.handle(s, emoteSchema, body, (id, p) => { this.assertChat(s); this.rooms.emote(id, p.emote); return null; });
  }

  private assertChat(socket: GameSocket) {
    if (!socket.data.chatLimiter.allow()) throw new UserError('Devagar! Espere um instante para falar de novo.');
  }

  /** Limite de ritmo, validação e tradução de erros em um só lugar. O retorno vira o ack do Socket.IO. */
  private handle<S extends z.ZodType, T>(socket: GameSocket, schema: S | null, body: unknown, run: (playerId: string, payload: z.output<S>) => T): Ack<T> {
    const { playerId, limiter } = socket.data;
    if (!limiter.allow()) return { ok: false, error: 'Muitas mensagens em pouco tempo.' };
    if (this.sockets.get(playerId) !== socket) return { ok: false, error: 'Sessão encerrada.' };
    try {
      if (!schema) return { ok: true, data: run(playerId, undefined as z.output<S>) };
      const parsed = schema.safeParse(body);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        const field = String(issue?.path[0] ?? '');
        this.logger.warn({ msg: 'mensagem inválida', playerId, issue: issue?.code, field });
        // Só os campos digitados pela pessoa têm mensagens escritas para ela.
        return { ok: false, error: field === 'nickname' || field === 'code' ? (issue?.message ?? 'Dados inválidos.') : 'Mensagem inválida.' };
      }
      return { ok: true, data: run(playerId, parsed.data) };
    } catch (error) {
      if (error instanceof RuleError || error instanceof UserError) return { ok: false, error: error.message };
      this.logger.error(`Falha inesperada de ${playerId}`, error instanceof Error ? error.stack : String(error));
      return { ok: false, error: 'Algo deu errado no servidor.' };
    }
  }
}
