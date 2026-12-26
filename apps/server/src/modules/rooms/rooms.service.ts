import { randomInt } from 'node:crypto';
import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import {
  DEFAULT_SETTINGS, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH, RULES,
  type CharacterId, type GameCommand, type GameMode, type GameSettings, type PublicRoom,
} from '@conspiracao/shared';
import { CONFIG, type AppConfig } from '../../common/config.js';
import { UserError } from '../../common/user-error.js';
import { GameRunner } from '../game/game-runner.js';
import { HistoryService } from '../history/history.service.js';
import type { Outbox } from './outbox.js';
import { Room, type Member } from './room.js';

const LOBBY_GRACE_MS = 20_000;
const EMPTY_ROOM_MS = 10 * 60_000;

@Injectable()
export class RoomsService implements OnModuleDestroy {
  private readonly logger = new Logger('Rooms');
  private readonly rooms = new Map<string, Room>();
  private readonly roomOf = new Map<string, Room>();
  private outbox: Outbox = { send: () => undefined };
  private nextChatId = 1;

  constructor(
    @Inject(CONFIG) private readonly config: AppConfig,
    @Inject(HistoryService) private readonly history: HistoryService,
  ) {}

  attach(outbox: Outbox) { this.outbox = outbox; }
  get count() { return this.rooms.size; }

  // ─── Entrada e saída ────────────────────────────────────────────────────

  create(playerId: string, nickname: string, name?: string): string {
    this.assertFree(playerId);
    if (this.rooms.size >= this.config.maxRooms) throw new UserError('O servidor está cheio. Tente de novo em alguns minutos.');
    const room = new Room(this.newCode(), name || `Conselho de ${nickname}`, playerId);
    this.rooms.set(room.code, room);
    this.addMember(room, playerId, nickname);
    this.logger.log({ msg: 'sala criada', room: room.code, playerId });
    return room.code;
  }

  join(playerId: string, nickname: string, code: string): string {
    const room = this.rooms.get(code);
    if (!room) throw new UserError('Não existe sala com esse código.');
    if (this.roomOf.get(playerId) === room) {
      this.broadcast(room);
      return code;
    }
    this.assertFree(playerId);
    if (room.playing) throw new UserError('Essa partida já começou.');
    if (room.members.size >= RULES.maxPlayers) throw new UserError('A sala está cheia.');
    if ([...room.members.values()].some((m) => m.name.toLocaleLowerCase('pt-BR') === nickname.toLocaleLowerCase('pt-BR'))) {
      throw new UserError('Já existe alguém com esse nome na sala.');
    }
    this.addMember(room, playerId, nickname);
    this.logger.log({ msg: 'entrou na sala', room: code, playerId });
    return code;
  }

  leave(playerId: string) {
    const room = this.roomOf.get(playerId);
    if (!room) return;
    room.runner?.forfeit(playerId);
    this.removeMember(room, playerId);
    this.outbox.send(playerId, 'room:state', null);
    this.logger.log({ msg: 'saiu da sala', room: room.code, playerId });
  }

  listPublic(): PublicRoom[] {
    return [...this.rooms.values()]
      .filter((r) => !r.isPrivate && !r.playing && r.members.size < RULES.maxPlayers)
      .slice(0, 30)
      .map((r) => ({ code: r.code, name: r.name, hostName: r.members.get(r.hostId)?.name ?? '', mode: r.mode, players: r.members.size }));
  }

  // ─── Lobby ──────────────────────────────────────────────────────────────

  setReady(playerId: string, ready: boolean) {
    const { room, member } = this.lobbyOf(playerId);
    member.ready = ready;
    this.broadcast(room);
  }

  setAvatar(playerId: string, avatar: CharacterId) {
    const { room, member } = this.lobbyOf(playerId);
    if ([...room.members.values()].some((m) => m.id !== playerId && m.avatar === avatar)) throw new UserError('Outra pessoa já escolheu esse personagem.');
    member.avatar = avatar;
    this.broadcast(room);
  }

  configure(playerId: string, change: { mode?: GameMode | undefined; isPrivate?: boolean | undefined; settings?: { [K in keyof GameSettings]?: GameSettings[K] | undefined } | undefined }) {
    const { room } = this.lobbyOf(playerId);
    this.assertHost(room, playerId);
    if (change.mode && change.mode !== room.mode) {
      room.mode = change.mode;
      const { responseSeconds, turnSeconds, graceSeconds } = room.settings;
      room.settings = { ...DEFAULT_SETTINGS[change.mode], responseSeconds, turnSeconds, graceSeconds };
    }
    if (change.isPrivate !== undefined) room.isPrivate = change.isPrivate;
    if (change.settings) {
      const defined = Object.fromEntries(Object.entries(change.settings).filter(([, v]) => v !== undefined));
      room.settings = { ...room.settings, ...defined };
    }
    if (room.mode === 'classico') {
      // O clássico é a experiência balanceada: só os tempos podem mudar.
      const { responseSeconds, turnSeconds, graceSeconds } = room.settings;
      room.settings = { ...DEFAULT_SETTINGS.classico, responseSeconds, turnSeconds, graceSeconds };
    }
    // Mudou a regra, todos confirmam de novo.
    for (const m of room.members.values()) if (m.id !== room.hostId) m.ready = false;
    this.broadcast(room);
  }

  kick(playerId: string, targetId: string) {
    const { room } = this.lobbyOf(playerId);
    this.assertHost(room, playerId);
    if (targetId === playerId || !room.members.has(targetId)) throw new UserError('Não é possível expulsar essa pessoa.');
    this.removeMember(room, targetId);
    this.outbox.send(targetId, 'room:kicked');
    this.outbox.send(targetId, 'room:state', null);
    this.logger.log({ msg: 'expulso', room: room.code, playerId: targetId, by: playerId });
  }

  start(playerId: string) {
    const { room } = this.lobbyOf(playerId);
    this.assertHost(room, playerId);
    const members = [...room.members.values()];
    if (members.length < RULES.minPlayers) throw new UserError(`São necessários pelo menos ${RULES.minPlayers} jogadores.`);
    if (members.some((m) => !m.connected)) throw new UserError('Há alguém desconectado. Aguarde ou expulse antes de começar.');
    if (members.some((m) => m.id !== room.hostId && !m.ready)) throw new UserError('Nem todos estão prontos.');

    room.startedAt = new Date();
    room.runner = new GameRunner(
      {
        players: members.map((m) => ({ id: m.id, name: m.name, avatar: m.avatar })),
        mode: room.mode,
        settings: room.settings,
        seed: randomInt(0, 2 ** 31),
      },
      {
        send: (id, update) => this.outbox.send(id, 'game:update', update),
        failed: (error) => this.logger.error(`Falha na jogada automática da sala ${room.code}`, error instanceof Error ? error.stack : String(error)),
        finished: (state, events) => {
          const connectedIds = new Set([...room.members.values()].filter((m) => m.connected).map((m) => m.id));
          void this.history.save({
            room: { code: room.code, name: room.name, hostId: room.hostId },
            startedAt: room.startedAt ?? new Date(),
            state, events, connectedIds,
          });
          this.logger.log({ msg: 'partida encerrada', room: room.code, rounds: state.round, winnerId: state.summary?.winnerId });
          this.returnToLobby(room);
        },
      },
    );
    this.logger.log({ msg: 'partida iniciada', room: room.code, mode: room.mode, players: members.length });
    this.broadcast(room);
  }

  // ─── Partida e conversa ─────────────────────────────────────────────────

  command(playerId: string, seq: number, command: GameCommand) {
    const room = this.roomOf.get(playerId);
    if (!room?.runner || !room.playing) throw new UserError('Não há partida em andamento.');
    room.runner.command(playerId, seq, command);
    // Auditoria: só o tipo do comando, nunca o conteúdo secreto.
    this.logger.debug({ msg: 'comando', room: room.code, playerId, type: command.type, seq });
  }

  chat(playerId: string, text: string) {
    const { room, member } = this.memberOf(playerId);
    const message = { id: this.nextChatId++, playerId, name: member.name, text };
    for (const id of room.members.keys()) this.outbox.send(id, 'chat:message', message);
  }

  emote(playerId: string, emote: number) {
    const { room } = this.memberOf(playerId);
    for (const id of room.members.keys()) this.outbox.send(id, 'chat:emote', { playerId, emote });
  }

  // ─── Conexão ────────────────────────────────────────────────────────────

  connected(playerId: string) {
    const room = this.roomOf.get(playerId);
    const member = room?.members.get(playerId);
    if (!room || !member) {
      this.outbox.send(playerId, 'room:state', null);
      return;
    }
    member.connected = true;
    if (member.graceTimer) clearTimeout(member.graceTimer);
    member.graceTimer = null;
    if (room.emptyTimer) clearTimeout(room.emptyTimer);
    room.emptyTimer = null;
    this.broadcast(room);
    if (room.runner && room.playing && room.runner.isPlayer(playerId)) {
      room.runner.playerConnected(playerId);
      this.outbox.send(playerId, 'game:update', room.runner.snapshot(playerId));
    }
    this.logger.log({ msg: 'reconectou', room: room.code, playerId });
  }

  disconnected(playerId: string) {
    const room = this.roomOf.get(playerId);
    const member = room?.members.get(playerId);
    if (!room || !member) return;
    member.connected = false;
    member.ready = false;
    if (room.playing) room.runner?.playerDisconnected(playerId);
    this.startGrace(room, member);
    if (![...room.members.values()].some((m) => m.connected)) {
      room.emptyTimer ??= setTimeout(() => this.destroy(room), EMPTY_ROOM_MS);
    }
    this.broadcast(room);
    this.logger.log({ msg: 'desconectou', room: room.code, playerId });
  }

  onModuleDestroy() {
    for (const room of [...this.rooms.values()]) this.destroy(room);
  }

  // ─── Internos ───────────────────────────────────────────────────────────

  private startGrace(room: Room, member: Member) {
    if (member.graceTimer) clearTimeout(member.graceTimer);
    const ms = room.playing ? room.settings.graceSeconds * 1000 : LOBBY_GRACE_MS;
    member.graceTimer = setTimeout(() => {
      member.graceTimer = null;
      if (!room.playing) return this.removeMember(room, member.id);
      room.runner?.playerAbsent(member.id);
      if (room.hostId === member.id) this.passHost(room);
      this.broadcast(room);
    }, ms);
  }

  private returnToLobby(room: Room) {
    for (const m of room.members.values()) {
      m.ready = false;
      if (!m.connected) this.startGrace(room, m);
    }
    this.broadcast(room);
  }

  private newCode(): string {
    for (;;) {
      const code = Array.from({ length: ROOM_CODE_LENGTH }, () => ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)]).join('');
      if (!this.rooms.has(code)) return code;
    }
  }

  private assertFree(playerId: string) {
    if (this.roomOf.has(playerId)) throw new UserError('Você já está em uma sala.');
  }

  private assertHost(room: Room, playerId: string) {
    if (room.hostId !== playerId) throw new UserError('Só o anfitrião pode fazer isso.');
  }

  private memberOf(playerId: string): { room: Room; member: Member } {
    const room = this.roomOf.get(playerId);
    const member = room?.members.get(playerId);
    if (!room || !member) throw new UserError('Você não está em uma sala.');
    return { room, member };
  }

  private lobbyOf(playerId: string) {
    const found = this.memberOf(playerId);
    if (found.room.playing) throw new UserError('A partida está em andamento.');
    return found;
  }

  private addMember(room: Room, id: string, name: string) {
    room.members.set(id, { id, name, avatar: room.freeAvatar(), ready: false, connected: true, graceTimer: null });
    this.roomOf.set(id, room);
    this.broadcast(room);
  }

  private removeMember(room: Room, playerId: string) {
    const member = room.members.get(playerId);
    if (!member) return;
    if (member.graceTimer) clearTimeout(member.graceTimer);
    room.members.delete(playerId);
    this.roomOf.delete(playerId);
    if (room.members.size === 0) return this.destroy(room);
    if (room.hostId === playerId) this.passHost(room);
    this.broadcast(room);
  }

  private passHost(room: Room) {
    const members = [...room.members.values()].filter((m) => m.id !== room.hostId);
    const next = members.find((m) => m.connected) ?? members[0];
    if (next) room.hostId = next.id;
  }

  private destroy(room: Room) {
    room.runner?.dispose();
    if (room.emptyTimer) clearTimeout(room.emptyTimer);
    for (const m of room.members.values()) {
      if (m.graceTimer) clearTimeout(m.graceTimer);
      this.roomOf.delete(m.id);
    }
    room.members.clear();
    this.rooms.delete(room.code);
    this.logger.log({ msg: 'sala encerrada', room: room.code });
  }

  private broadcast(room: Room) {
    for (const m of room.members.values()) if (m.connected) this.outbox.send(m.id, 'room:state', room.viewFor(m.id));
  }
}
