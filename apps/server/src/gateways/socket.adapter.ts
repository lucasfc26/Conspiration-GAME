import type { INestApplicationContext } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import type { ServerOptions } from 'socket.io';
import type { AppConfig } from '../common/config.js';

export class SocketAdapter extends IoAdapter {
  constructor(app: INestApplicationContext, private readonly config: AppConfig) {
    super(app);
  }

  override createIOServer(port: number, options?: ServerOptions) {
    return super.createIOServer(port, {
      ...options,
      // Mensagens do jogo são minúsculas: qualquer coisa maior é abuso.
      maxHttpBufferSize: 16 * 1024,
      pingInterval: 10_000,
      pingTimeout: 8_000,
      ...(this.config.corsOrigin ? { cors: { origin: this.config.corsOrigin.split(',').map((o) => o.trim()) } } : {}),
    } as ServerOptions);
  }
}
