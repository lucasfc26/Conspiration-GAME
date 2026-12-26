import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { CONFIG, type AppConfig } from '../../common/config.js';

export interface Session {
  playerId: string;
  token: string;
}

/**
 * Identidade temporária sem cadastro. O token é `<playerId>.<hmac>`:
 * o id é público (aparece na mesa), mas só o servidor consegue assiná-lo.
 */
@Injectable()
export class SessionService {
  constructor(@Inject(CONFIG) private readonly config: AppConfig) {}

  private sign(playerId: string): string {
    return createHmac('sha256', this.config.sessionSecret).update(playerId).digest('base64url');
  }

  create(): Session {
    const playerId = `j${randomBytes(9).toString('base64url')}`;
    return { playerId, token: `${playerId}.${this.sign(playerId)}` };
  }

  /** Mesma pessoa da plataforma, mesmo assento ao voltar. */
  forPlayer(userId: string): Session {
    const playerId = `m${userId.replace(/[^a-zA-Z0-9]/g, '')}`;
    return { playerId, token: `${playerId}.${this.sign(playerId)}` };
  }

  verify(token: unknown): Session | null {
    if (typeof token !== 'string' || token.length > 200) return null;
    const dot = token.indexOf('.');
    if (dot < 1) return null;
    const playerId = token.slice(0, dot);
    const given = Buffer.from(token.slice(dot + 1));
    const expected = Buffer.from(this.sign(playerId));
    return given.length === expected.length && timingSafeEqual(given, expected) ? { playerId, token } : null;
  }
}
