import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface Preferences {
  nickname: string;
  music: number;
  effects: number;
  ambience: number;
  muted: boolean;
  reduceEffects: boolean;
  /** Multiplicador de velocidade das cenas. */
  speed: 1 | 1.5 | 2.5;
  tutorialDone: boolean;
}
interface PreferencesStore extends Preferences {
  set(change: Partial<Preferences>): void;
}

export const usePreferences = create<PreferencesStore>()(
  persist(
    (set) => ({
      nickname: '',
      music: 0.6,
      effects: 0.8,
      ambience: 0.5,
      muted: false,
      reduceEffects: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
      speed: 1,
      tutorialDone: false,
      set: (change) => set(change),
    }),
    { name: 'conspiracao:preferencias' },
  ),
);
