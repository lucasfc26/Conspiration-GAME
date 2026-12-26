import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { GameSummary, PlayerId } from '@conspiracao/shared';

/** Estatísticas pessoais. Sem contas nesta versão, ficam só neste navegador. */
export interface Totals {
  played: number; wins: number; losses: number;
  bluffsSucceeded: number; bluffsCaught: number; challengesWon: number; coinsEarned: number; eliminations: number;
}
export const ACHIEVEMENTS = [
  { id: 'mestre', name: 'Mestre da Mentira', text: 'Vença uma partida após três blefes bem-sucedidos.' },
  { id: 'sobrevivente', name: 'Último Sobrevivente', text: 'Vença com apenas uma influência restante.' },
  { id: 'traidor', name: 'Traidor do Reino', text: 'Quebre três alianças na mesma partida.' },
  { id: 'maos', name: 'Mãos Limpas', text: 'Vença sem perder uma influência.' },
  { id: 'invisivel', name: 'O Inimigo Invisível', text: 'Vença sem ter uma única identidade revelada.' },
] as const;
export type AchievementId = (typeof ACHIEVEMENTS)[number]['id'];

interface ProgressStore {
  totals: Totals;
  unlocked: AchievementId[];
  /** Conquistas novas da última partida. */
  fresh: AchievementId[];
  record(summary: GameSummary, meId: PlayerId): void;
}

export const useProgress = create<ProgressStore>()(
  persist(
    (set, get) => ({
      totals: { played: 0, wins: 0, losses: 0, bluffsSucceeded: 0, bluffsCaught: 0, challengesWon: 0, coinsEarned: 0, eliminations: 0 },
      unlocked: [],
      fresh: [],
      record: (summary, meId) => {
        const mine = summary.ranking.find((r) => r.playerId === meId);
        if (!mine) return;
        const { stats } = mine;
        const won = summary.winnerId === meId;
        const earned: AchievementId[] = [];
        if (won && stats.bluffsSucceeded >= 3) earned.push('mestre');
        if (won && stats.influencesLost === 1) earned.push('sobrevivente');
        if (stats.pactsBroken >= 3) earned.push('traidor');
        if (won && stats.influencesLost === 0) earned.push('maos');
        if (won && !stats.everExposed) earned.push('invisivel');
        const { totals: t, unlocked } = get();
        const fresh = earned.filter((a) => !unlocked.includes(a));
        set({
          totals: {
            played: t.played + 1, wins: t.wins + (won ? 1 : 0), losses: t.losses + (won ? 0 : 1),
            bluffsSucceeded: t.bluffsSucceeded + stats.bluffsSucceeded, bluffsCaught: t.bluffsCaught + stats.bluffsCaught,
            challengesWon: t.challengesWon + stats.challengesWon, coinsEarned: t.coinsEarned + stats.coinsEarned, eliminations: t.eliminations + stats.eliminations,
          },
          unlocked: [...unlocked, ...fresh],
          fresh,
        });
      },
    }),
    { name: 'conspiracao:progresso' },
  ),
);
