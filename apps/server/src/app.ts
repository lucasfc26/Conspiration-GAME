import 'reflect-metadata';
import { ConsoleLogger, type INestApplication, type LogLevel } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import type { AppConfig } from './common/config.js';
import { SocketAdapter } from './gateways/socket.adapter.js';

const LEVELS: LogLevel[] = ['fatal', 'error', 'warn', 'log', 'debug', 'verbose'];
const levelsUpTo = (name: string): LogLevel[] => {
  const index = LEVELS.indexOf((name === 'info' ? 'log' : name) as LogLevel);
  return LEVELS.slice(0, (index < 0 ? 3 : index) + 1);
};

export const createApp = async (config: AppConfig, logLevel = 'info'): Promise<INestApplication> => {
  const app = await NestFactory.create(AppModule.with(config), {
    logger: new ConsoleLogger({ json: config.production, logLevels: levelsUpTo(logLevel) }),
  });
  app.useWebSocketAdapter(new SocketAdapter(app, config));
  app.enableShutdownHooks();
  return app;
};
