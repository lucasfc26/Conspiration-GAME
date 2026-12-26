import { CHARACTER_IDS, DEFAULT_SETTINGS, type CharacterId, type GameMode, type GameSettings, type RoomView } from '@conspiracao/shared';
import type { GameRunner } from '../game/game-runner.js';

export interface Member {
  id: string;
  name: string;
  avatar: CharacterId;
  ready: boolean;
  connected: boolean;
  graceTimer: NodeJS.Timeout | null;
}

/** Estado de uma sala. As regras de quem pode o quê ficam em RoomsService. */
export class Room {
  readonly members = new Map<string, Member>();
  isPrivate = true;
  mode: GameMode = 'classico';
  settings: GameSettings = { ...DEFAULT_SETTINGS.classico };
  runner: GameRunner | null = null;
  startedAt: Date | null = null;
  emptyTimer: NodeJS.Timeout | null = null;

  constructor(readonly code: string, public name: string, public hostId: string) {}

  get playing() { return this.runner !== null && !this.runner.finished; }

  freeAvatar(): CharacterId {
    const taken = new Set([...this.members.values()].map((m) => m.avatar));
    return CHARACTER_IDS.find((c) => !taken.has(c)) ?? 'regente';
  }

  viewFor(meId: string): RoomView {
    return {
      code: this.code,
      name: this.name,
      hostId: this.hostId,
      isPrivate: this.isPrivate,
      status: this.playing ? 'jogando' : 'lobby',
      mode: this.mode,
      settings: { ...this.settings },
      members: [...this.members.values()].map((m) => ({ id: m.id, name: m.name, avatar: m.avatar, ready: m.ready, connected: m.connected })),
      meId,
    };
  }
}
