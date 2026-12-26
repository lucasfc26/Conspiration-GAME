import { Controller, Get, Inject } from '@nestjs/common';
import { HistoryService } from '../history/history.service.js';
import { RoomsService } from '../rooms/rooms.service.js';

@Controller('health')
export class HealthController {
  constructor(
    @Inject(RoomsService) private readonly rooms: RoomsService,
    @Inject(HistoryService) private readonly history: HistoryService,
  ) {}

  @Get()
  async check() {
    const db = await this.history.healthy();
    return { status: 'ok', rooms: this.rooms.count, database: db === null ? 'desativado' : db ? 'ok' : 'indisponível' };
  }
}
