import { Module, type DynamicModule } from '@nestjs/common';
import { CONFIG, type AppConfig } from './common/config.js';
import { GameGateway } from './gateways/game.gateway.js';
import { MaselController } from './modules/auth/masel.controller.js';
import { SessionService } from './modules/auth/session.service.js';
import { HealthController } from './modules/health/health.controller.js';
import { HistoryService } from './modules/history/history.service.js';
import { RoomsService } from './modules/rooms/rooms.service.js';

@Module({})
export class AppModule {
  static with(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      controllers: [HealthController, MaselController],
      providers: [{ provide: CONFIG, useValue: config }, SessionService, HistoryService, RoomsService, GameGateway],
    };
  }
}
