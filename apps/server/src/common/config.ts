import { randomBytes } from 'node:crypto';
import { Logger } from '@nestjs/common';

export interface AppConfig {
  port: number;
  production: boolean;
  sessionSecret: string;
  corsOrigin: string | null;
  databaseUrl: string | null;
  maxRooms: number;
}

export const CONFIG = Symbol('CONFIG');

export const loadConfig = (env: NodeJS.ProcessEnv = process.env): AppConfig => {
  const production = env['NODE_ENV'] === 'production';
  let sessionSecret = env['SESSION_SECRET'] ?? '';
  if (sessionSecret.length < 16 || sessionSecret.startsWith('troque-')) {
    if (production) throw new Error('Defina SESSION_SECRET com pelo menos 16 caracteres aleatórios.');
    sessionSecret = randomBytes(32).toString('hex');
    new Logger('Config').warn('SESSION_SECRET ausente: usando um segredo temporário. Reconexões não sobrevivem a um reinício do servidor.');
  }
  return {
    port: Number(env['PORT'] ?? 3000),
    production,
    sessionSecret,
    corsOrigin: env['CORS_ORIGIN'] || null,
    databaseUrl: env['DATABASE_URL'] || null,
    maxRooms: Number(env['MAX_ROOMS'] ?? 500),
  };
};
