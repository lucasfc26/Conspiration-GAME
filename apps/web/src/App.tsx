import { useEffect } from 'react';
import { stage, type StageSeat } from './game/bridge';
import { rem, useWide } from './hooks/useViewport';
import { S } from './i18n';
import { Button } from './components/ui';
import { Collection } from './pages/Collection';
import { Game } from './pages/Game';
import { Lobby } from './pages/Lobby';
import { Menu } from './pages/Menu';
import { audio } from './services/audio';
import { reconnectHere } from './socket/client';
import { useGame } from './stores/game';
import { useSession } from './stores/session';

/** Traduz o estado da interface para o que a cena em Phaser deve mostrar. */
const useStage = () => {
  const screen = useSession((s) => s.screen);
  const room = useSession((s) => s.room);
  const view = useGame((s) => s.view);
  const wide = useWide();
  useEffect(() => {
    const sync = () => {
      const r = rem();
      const rotate = <T extends { id: string }>(items: T[], me: string | null) => { const i = Math.max(0, items.findIndex((p) => p.id === me)); return [...items.slice(i), ...items.slice(0, i)]; };
      if (screen === 'partida' && view) {
        const seats: StageSeat[] = rotate(view.players, view.meId).map((p) => ({ id: p.id, avatar: p.avatar, alive: p.alive, coins: p.coins ?? 0, cards: p.cards.map((c) => ({ lost: c.lost, character: c.character })) }));
        stage.apply({ mode: 'mesa', seats, activeId: view.phase.kind === 'over' ? view.phase.winnerId : view.turnPlayerId, insets: { top: (window.innerWidth <= 760 ? 9 : 5.4) * r, right: wide ? 21 * r : 0, bottom: (wide ? (seats.length > 6 ? 16 : 13) : window.innerWidth <= 760 ? 27 : 17) * r, left: 0 } });
      } else if (screen === 'sala' && room) {
        const seats: StageSeat[] = rotate(room.members, room.meId).map((m) => ({ id: m.id, avatar: m.avatar, alive: true, coins: 0, cards: [] }));
        const large = window.innerWidth >= 1024;
        stage.apply({ mode: 'mesa', seats, activeId: null, insets: { top: 5 * r, right: large ? 18 * r : 0, bottom: 14 * r, left: window.innerWidth >= 768 ? 19.5 * r : 0 } });
      } else {
        stage.apply({ mode: 'menu', seats: [], activeId: null, insets: { top: 0, right: 0, bottom: 0, left: 0 } });
      }
    };
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, [screen, room, view, wide]);
  useEffect(() => { if (screen !== 'partida') audio.music(screen === 'sala' ? 'salao' : 'menu'); }, [screen]);
};

export const App = () => {
  const screen = useSession((s) => s.screen);
  const room = useSession((s) => s.room);
  const connection = useSession((s) => s.connection);
  const toasts = useSession((s) => s.toasts);
  const tutorial = useGame((s) => s.driver?.tutorial ?? false);
  useStage();
  return (
    <>
      {screen === 'menu' && <Menu />}
      {screen === 'colecao' && <Collection />}
      {screen === 'sala' && room && <Lobby room={room} />}
      {screen === 'partida' && <Game />}
      <div className="pointer-events-none fixed inset-x-0 top-14 z-[60] flex flex-col items-center gap-1" role="status">
        {toasts.map((t) => <p key={t.id} className={`surgir border-2 bg-[#0e0c15f5] px-4 py-2 text-lg ${t.tone === 'erro' ? 'border-[#b23a44]' : 'border-ouro'}`}>{t.text}</p>)}
      </div>
      {connection === 'caiu' && !tutorial && <p className="fixed inset-x-0 top-0 z-[70] bg-vinho py-1 text-center text-lg" role="alert">{S.connection.lost}</p>}
      {connection === 'negada' && <p className="fixed inset-x-0 top-0 z-[70] bg-vinho py-1 text-center text-lg" role="alert">Entre pela MaselCorp Games para jogar.</p>}
      {connection === 'substituida' && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-[#05040af0]" data-alvo><div className="text-center text-2xl"><p className="mb-4">{S.connection.replaced}</p><Button tone="ouro" onClick={reconnectHere}>{S.connection.here}</Button></div></div>
      )}
    </>
  );
};
