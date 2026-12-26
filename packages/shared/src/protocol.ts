import { z } from 'zod';
import { CHARACTER_IDS, type CharacterId } from './characters.js';
import type { EventEnvelope, GameCommand, GameView, PlayerId } from './game.js';
import { ACTION_TYPES, CONSPIRACY_IDS, GAME_MODES, RULES, type GameMode, type GameSettings } from './rules.js';

// Antes de qualquer esquema. Sem compilação dinâmica: a política de segurança do Nginx proíbe eval no navegador.
z.config({ jitless: true });

// ─── Validação de tudo que chega do cliente ─────────────────────────────────

const character = z.enum(CHARACTER_IDS);
const playerId = z.string().min(1).max(40);
const slot = z.number().int().min(0).max(1);
const dealCoins = z.number().int().min(0).max(RULES.maxDealCoins);

export const commandSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('action'),
    action: z.enum(ACTION_TYPES),
    targetId: playerId.optional(),
    slot: slot.optional(),
    guess: character.optional(),
    guess2: character.optional(),
    deal: z.strictObject({ targetId: playerId, give: dealCoins, take: dealCoins }).optional(),
  }),
  z.strictObject({ type: z.literal('pass') }),
  z.strictObject({ type: z.literal('challenge') }),
  z.strictObject({ type: z.literal('block'), character }),
  z.strictObject({ type: z.literal('bribe') }),
  z.strictObject({ type: z.literal('lose'), slot }),
  z.strictObject({ type: z.literal('keep'), picks: z.array(z.number().int().min(0).max(3)).min(1).max(2) }),
  z.strictObject({ type: z.literal('show'), slot }),
  z.strictObject({ type: z.literal('answer'), accept: z.boolean() }),
  z.strictObject({ type: z.literal('pact'), targetId: playerId, give: dealCoins, take: dealCoins, showSlot: slot.optional() }),
  z.strictObject({ type: z.literal('conspiracy'), card: z.enum(CONSPIRACY_IDS), targetId: playerId.optional() }),
]);

/** `seq` identifica a fase em que o cliente tomou a decisão: comandos atrasados ou repetidos são recusados. */
export const gameCommandSchema = z.strictObject({ seq: z.number().int().min(0), command: commandSchema });

const collapse = (s: string) => s.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, '').replace(/\s+/g, ' ').trim();
export const nicknameSchema = z.string().max(60, 'Use no máximo 16 letras.').transform(collapse).pipe(z.string().min(2, 'Use pelo menos 2 letras.').max(16, 'Use no máximo 16 letras.'));
export const ROOM_CODE_ALPHABET = 'ACDEFGHJKLMNPQRTUVWXY346789';
export const ROOM_CODE_LENGTH = 5;
export const roomCodeSchema = z.string().max(20, 'Código de sala inválido.').transform((s) => s.trim().toUpperCase()).pipe(z.string().regex(new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`), 'Código de sala inválido.'));

export const settingsSchema = z.strictObject({
  responseSeconds: z.number().int().min(8).max(90),
  turnSeconds: z.number().int().min(20).max(240),
  graceSeconds: z.number().int().min(10).max(300),
  events: z.boolean(),
  startingCoins: z.number().int().min(0).max(6),
  incomeBonus: z.number().int().min(0).max(2),
  maxRounds: z.number().int().min(0).max(40),
}) satisfies z.ZodType<GameSettings>;

export const createRoomSchema = z.strictObject({ nickname: nicknameSchema, name: z.string().max(80).transform(collapse).pipe(z.string().max(28)).optional() });
export const joinRoomSchema = z.strictObject({ nickname: nicknameSchema, code: roomCodeSchema });
export const readySchema = z.strictObject({ ready: z.boolean() });
export const avatarSchema = z.strictObject({ avatar: character });
export const configureSchema = z.strictObject({
  mode: z.enum(GAME_MODES).optional(),
  isPrivate: z.boolean().optional(),
  settings: settingsSchema.partial().optional(),
});
export const kickSchema = z.strictObject({ playerId });
export const chatSchema = z.strictObject({ text: z.string().max(400).transform(collapse).pipe(z.string().min(1).max(200)) });
export const EMOTES = ['Mentira!', 'Confie em mim.', 'Eu vi isso.', 'Que conveniente…', 'Bela jogada.', 'Cuidado.', 'Não fui eu.', 'Ha! Ha! Ha!'] as const;
export const emoteSchema = z.strictObject({ emote: z.number().int().min(0).max(EMOTES.length - 1) });

// ─── Mensagens ──────────────────────────────────────────────────────────────

export interface RoomMember {
  id: PlayerId;
  name: string;
  avatar: CharacterId;
  ready: boolean;
  connected: boolean;
}

export interface RoomView {
  code: string;
  name: string;
  hostId: PlayerId;
  isPrivate: boolean;
  status: 'lobby' | 'jogando';
  mode: GameMode;
  settings: GameSettings;
  members: RoomMember[];
  meId: PlayerId;
}

export interface PublicRoom {
  code: string;
  name: string;
  hostName: string;
  mode: GameMode;
  players: number;
}

export interface GameUpdate {
  view: GameView;
  events: EventEnvelope[];
  /** true ao entrar ou reconectar: `events` é o histórico completo e não deve ser animado. */
  snapshot: boolean;
  /** Tempo restante da fase no instante do envio. null = sem limite. */
  remainingMs: number | null;
  /** Duração total da fase, para desenhar a barra. */
  totalMs: number | null;
}

export interface ChatMessage {
  id: number;
  playerId: PlayerId;
  name: string;
  text: string;
}

export type Ack<T = null> = { ok: true; data: T } | { ok: false; error: string };
type Reply<T = null> = (response: Ack<T>) => void;

export interface ClientToServer {
  'room:create': (p: { nickname: string; name?: string }, reply: Reply<{ code: string }>) => void;
  'room:join': (p: { nickname: string; code: string }, reply: Reply<{ code: string }>) => void;
  'room:leave': (p: Record<string, never>, reply: Reply) => void;
  'room:list': (p: Record<string, never>, reply: Reply<PublicRoom[]>) => void;
  'room:ready': (p: { ready: boolean }, reply: Reply) => void;
  'room:avatar': (p: { avatar: CharacterId }, reply: Reply) => void;
  'room:configure': (p: z.input<typeof configureSchema>, reply: Reply) => void;
  'room:kick': (p: { playerId: PlayerId }, reply: Reply) => void;
  'room:start': (p: Record<string, never>, reply: Reply) => void;
  'game:command': (p: { seq: number; command: GameCommand }, reply: Reply) => void;
  'chat:send': (p: { text: string }, reply: Reply) => void;
  'chat:emote': (p: { emote: number }, reply: Reply) => void;
}

export interface ServerToClient {
  'session:ready': (p: { playerId: PlayerId; token: string }) => void;
  'session:replaced': () => void;
  'session:denied': () => void;
  'room:state': (room: RoomView | null) => void;
  'room:kicked': () => void;
  'game:update': (update: GameUpdate) => void;
  'chat:message': (message: ChatMessage) => void;
  'chat:emote': (p: { playerId: PlayerId; emote: number }) => void;
}

/**
 * Tempo que o cliente leva para encenar cada evento, em ms.
 * O servidor soma esse valor ao prazo da fase seguinte para que ninguém perca tempo de resposta assistindo à cena.
 */
export const eventDuration = (envelope: EventEnvelope): number => {
  switch (envelope.event.type) {
    case 'game_started': return 2600;
    case 'turn_started': return 250;
    case 'action_declared': return envelope.event.claim ? 500 : 900;
    case 'challenged': return 1500;
    case 'proof': return 2600;
    case 'block_declared': return 500;
    case 'action_blocked': return 1000;
    case 'action_cancelled': return 700;
    case 'influence_lost': return 2200;
    case 'eliminated': return 1700;
    case 'interrogated': return 2200;
    case 'investigated': return 700;
    case 'intel': return 0;
    case 'coins': return 450;
    case 'realm_event': return 2600;
    case 'pact_formed': case 'pact_broken': return 1100;
    case 'proposal_refused': return 700;
    case 'conspiracy_played': return 1500;
    case 'exchanged': return 600;
    default: return 0;
  }
};
