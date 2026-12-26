import { CHARACTERS, type GameView } from '@conspiracao/shared';
import { asset } from '../asset';
import { S } from '../i18n';
import { ACHIEVEMENTS, useProgress } from '../stores/progress';
import { nameIn } from '../stores/game';
import { Button, Icon } from './ui';

export const Results = ({ view, onBack }: { view: GameView; onBack: () => void }) => {
  const fresh = useProgress((s) => s.fresh);
  const { summary } = view;
  if (!summary) return null;
  const name = nameIn(view);
  const winner = view.players.find((p) => p.id === summary.winnerId);
  return (
    <div className="vinheta absolute inset-0 z-40 grid place-items-center p-3" data-alvo>
      <div className="painel surgir flex max-h-[94vh] w-full max-w-[50rem] flex-col overflow-y-auto">
        <div className="flex flex-col items-center gap-1 text-center">
          <img src={asset(`assets/characters/${winner?.avatar ?? 'regente'}-portrait.png`)} width={192} height={192} alt="" />
          <h2 className="font-titulo text-6xl text-ouro">{summary.winnerId === view.meId ? S.results.youWin : S.results.wins(name(summary.winnerId))}</h2>
        </div>
        <table className="mt-3 w-full text-left">
          <thead className="text-sm text-pedra"><tr><th /><th>Nome</th><th>Identidades</th><th className="text-right">{S.results.bluffs}</th><th className="text-right">{S.results.caught}</th><th className="text-right">{S.results.right}</th><th className="text-right">{S.results.knock}</th></tr></thead>
          <tbody>
            {summary.ranking.map((r) => (
              <tr key={r.playerId} className={`border-t border-[#4b3b2a] text-lg ${r.playerId === view.meId ? 'text-ouro' : ''}`}>
                <td className="py-1 pr-2">{S.results.place(r.place)}</td><td className="max-w-40 truncate">{name(r.playerId)}</td>
                <td><span className="flex gap-2">{r.cards.map((c, i) => <Icon key={i} name={c} alt={CHARACTERS[c].title} />)}</span></td>
                <td className="text-right tabular-nums">{r.stats.bluffsMade}</td><td className="text-right tabular-nums">{r.stats.bluffsCaught}</td><td className="text-right tabular-nums">{r.stats.challengesWon}</td><td className="text-right tabular-nums">{r.stats.eliminations}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {fresh.map((id) => { const a = ACHIEVEMENTS.find((x) => x.id === id); return a && <p key={id} className="mt-3 bg-[#2a2212] px-3 py-2"><span className="text-ouro">{S.results.newAchievement}: {a.name}.</span> {a.text}</p>; })}
        <Button tone="ouro" className="mx-auto mt-4 text-2xl" onClick={onBack}>{S.results.back}</Button>
      </div>
    </div>
  );
};
