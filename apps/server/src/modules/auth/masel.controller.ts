import { Body, Controller, HttpException, Inject, Post } from '@nestjs/common';
import { CONFIG, type AppConfig } from '../../common/config.js';
import { SessionService } from './session.service.js';

const clean = (value: string) => value.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, '').replace(/\s+/g, ' ').trim();

/** Nome que cabe na mesa. O da plataforma pode ser maior que 16 letras. */
export const tableName = (displayName: string, username: string) => {
  const chosen = clean(displayName).slice(0, 16).trim();
  if (chosen.length >= 2) return chosen;
  const fallback = clean(username).slice(0, 16).trim();
  return fallback.length >= 2 ? fallback : 'Jogador';
};

@Controller('masel')
export class MaselController {
  constructor(
    @Inject(CONFIG) private readonly config: AppConfig,
    @Inject(SessionService) private readonly sessions: SessionService,
  ) {}

  @Post('session')
  async session(@Body() body: { token?: unknown }) {
    const { maselApiUrl, maselClientId, maselClientSecret } = this.config;
    if (!maselApiUrl || !maselClientId || !maselClientSecret) throw new HttpException('Login da plataforma indisponível.', 503);
    const token = body?.token;
    if (typeof token !== 'string' || token.length < 20 || token.length > 4000) throw new HttpException('Abra o jogo pela MaselCorp Games.', 401);
    const response = await fetch(`${maselApiUrl.replace(/\/$/, '')}/integration/auth/validate`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-masel-client-id': maselClientId,
        'x-masel-client-secret': maselClientSecret,
      },
      body: JSON.stringify({ token }),
    });
    if (!response.ok) throw new HttpException('Abra o jogo pela MaselCorp Games.', 401);
    const player = await response.json() as { userId?: string; username?: string; displayName?: string };
    if (!player.userId || !player.username) throw new HttpException('Abra o jogo pela MaselCorp Games.', 401);
    return { ...this.sessions.forPlayer(player.userId), nickname: tableName(player.displayName ?? '', player.username) };
  }
}
