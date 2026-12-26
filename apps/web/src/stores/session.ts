import { create } from 'zustand';
import type { ChatMessage, RoomView } from '@conspiracao/shared';

export type Screen = 'menu' | 'colecao' | 'sala' | 'partida';
export interface Toast { id: number; text: string; tone: 'erro' | 'aviso' }

interface SessionStore {
  connection: 'conectando' | 'conectado' | 'caiu' | 'substituida' | 'negada';
  playerId: string | null;
  room: RoomView | null;
  chat: ChatMessage[];
  unreadChat: number;
  screen: Screen;
  toasts: Toast[];
  emotes: Record<string, { emote: number; key: number }>;
  go(screen: Screen): void;
  notify(text: string, tone?: Toast['tone']): void;
  dismiss(id: number): void;
}

let nextToast = 1;
export const useSession = create<SessionStore>()((set, get) => ({
  connection: 'conectando',
  playerId: null,
  room: null,
  chat: [],
  unreadChat: 0,
  screen: 'menu',
  toasts: [],
  emotes: {},
  go: (screen) => set({ screen }),
  notify: (text, tone = 'erro') => {
    if (get().toasts.some((t) => t.text === text)) return;
    const id = nextToast++;
    set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, tone }] }));
    setTimeout(() => get().dismiss(id), 4500);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
