import type { ServerToClient } from '@conspiracao/shared';

/** Porta de saída das mensagens. O gateway a implementa com Socket.IO; os serviços não conhecem sockets. */
export interface Outbox {
  send<E extends keyof ServerToClient>(playerId: string, event: E, ...args: Parameters<ServerToClient[E]>): void;
}
