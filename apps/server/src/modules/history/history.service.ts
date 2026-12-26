import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import type { GameState } from '@conspiracao/game-engine';
import type { EventEnvelope } from '@conspiracao/shared';
import { CONFIG, type AppConfig } from '../../common/config.js';

/** Folga para um banco lento: o padrão do Prisma (5 s) descartava partidas com a máquina sobrecarregada. */
const TRANSACTION = { maxWait: 15_000, timeout: 30_000 };
/** Espera antes de cada nova tentativa, em ms. */
const RETRY_DELAYS = [2_000, 15_000];

export interface MatchRecord {
  room: { code: string; name: string; hostId: string };
  startedAt: Date;
  state: GameState;
  events: EventEnvelope[];
  connectedIds: Set<string>;
}

/**
 * Grava partidas encerradas. O estado secreto fica só na memória durante o jogo,
 * então o banco nunca contém cartas ocultas de uma partida em andamento.
 * Sem DATABASE_URL o serviço fica inativo e o jogo funciona normalmente.
 */
@Injectable()
export class HistoryService implements OnModuleDestroy {
  private readonly logger = new Logger('History');
  private readonly db: PrismaClient | null;

  constructor(@Inject(CONFIG) config: AppConfig) {
    this.db = config.databaseUrl ? new PrismaClient({ datasourceUrl: config.databaseUrl }) : null;
    if (!this.db) this.logger.warn('DATABASE_URL ausente: o histórico de partidas não será salvo.');
  }

  async healthy(): Promise<boolean | null> {
    if (!this.db) return null;
    try {
      await this.db.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }

  /** Uma falha no banco é registrada, mas nunca interrompe a partida. */
  async save(match: MatchRecord): Promise<void> {
    if (!this.db || !match.state.summary) return;
    const { code } = match.room;
    const id = randomUUID();
    const finishedAt = new Date();
    for (let attempt = 0; ; attempt++) {
      try {
        // Se a conexão caiu depois da gravação, a tentativa anterior já valeu.
        const saved = attempt > 0 && (await this.db.gameRoom.findUnique({ where: { id }, select: { id: true } }));
        if (!saved) await this.write(this.db, id, match, match.state.summary.winnerId, finishedAt);
        this.logger.log(`Partida da sala ${code} salva (${match.events.length} eventos).`);
        return;
      } catch (error) {
        const delay = RETRY_DELAYS[attempt];
        if (delay === undefined) {
          this.logger.error(`Não foi possível salvar a partida da sala ${code}`, error instanceof Error ? error.stack : String(error));
          return;
        }
        this.logger.warn(`Falha ao salvar a partida da sala ${code}. Nova tentativa em ${delay / 1000} s.`);
        await sleep(delay);
      }
    }
  }

  private async write(db: PrismaClient, id: string, { room, startedAt, state, events, connectedIds }: MatchRecord, winnerId: string, finishedAt: Date) {
    await db.$transaction(async (tx) => {
      for (const p of state.players) {
        const data = { nickname: p.name, avatar: p.avatar };
        await tx.player.upsert({ where: { id: p.id }, create: { id: p.id, ...data }, update: data });
      }
      await tx.gameRoom.create({
        data: {
          id,
          ...room,
          status: 'encerrada',
          gameMode: state.mode,
          settings: { ...state.settings },
          sessions: {
            create: {
              status: 'encerrada',
              round: state.round,
              currentTurn: state.turnPlayerId,
              startedAt,
              finishedAt,
              players: {
                create: state.players.map((p) => ({
                  playerId: p.id,
                  coins: p.coins,
                  alive: p.alive,
                  seatPosition: p.seat,
                  connected: connectedIds.has(p.id),
                  place: p.place,
                  stats: { ...p.stats },
                })),
              },
              events: {
                create: events.map((e) => ({
                  sequence: e.id,
                  playerId: 'playerId' in e.event ? e.event.playerId : null,
                  eventType: e.event.type,
                  publicPayload: JSON.parse(JSON.stringify(e.event)),
                })),
              },
              result: {
                create: { winnerId, duration: Math.round((finishedAt.getTime() - startedAt.getTime()) / 1000) },
              },
            },
          },
        },
      });
    }, TRANSACTION);
  }

  async onModuleDestroy() {
    await this.db?.$disconnect();
  }
}
