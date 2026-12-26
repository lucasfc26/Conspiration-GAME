import { useState } from 'react';
import { REALM_EVENTS } from '@conspiracao/shared';
import { CinematicLayer } from '../components/CinematicLayer';
import { DecisionWindow } from '../components/DecisionWindow';
import { HandPanel } from '../components/HandPanel';
import { RulesModal, SettingsModal } from '../components/modals';
import { Results } from '../components/Results';
import { SeatPlates } from '../components/SeatPlates';
import { Sidebar } from '../components/Sidebar';
import { Button, Icon, Modal } from '../components/ui';
import { useCompact, useWide } from '../hooks/useViewport';
import { S } from '../i18n';
import { presenter } from '../services/presenter';
import { nameIn, useGame } from '../stores/game';
import { useSession } from '../stores/session';

export const Game = () => {
  const view = useGame((s) => s.view);
  const driver = useGame((s) => s.driver);
  const cinematic = useGame((s) => s.cinematic);
  const tutorial = useGame((s) => s.tutorial);
  const next = useGame((s) => s.continueTutorial);
  const [modal, setModal] = useState<'regras' | 'config' | 'sair' | 'historico' | null>(null);
  const wide = useWide();
  const compact = useCompact();
  if (!view) return null;
  const over = view.phase.kind === 'over';
  const alive = view.players.filter((p) => p.alive).length;
  const myTurn = view.phase.kind === 'turn' && view.phase.playerId === view.meId;
  const covering = cinematic !== null && cinematic.kind !== 'faixa';
  const finish = () => { presenter.reset(); useSession.getState().go('sala'); };

  /** Pergaminho da partida guiada: no topo da lateral quando há espaço, senão sobre a cena. */
  const scroll = tutorial && !covering && (
    <div className="pergaminho surgir flex flex-col gap-2 p-1" key={tutorial.text} aria-live="polite">
      <p className="whitespace-pre-line text-lg leading-snug">{tutorial.text}</p>
      {tutorial.canContinue && next && <Button tone="ouro" className="self-end" onClick={next}>{tutorial.last ? S.results.finish : S.decision.pass}</Button>}
    </div>
  );

  return (
    <div className="absolute inset-0">
      <header className="faixa absolute inset-x-0 z-20 flex h-12 items-center justify-center gap-6 px-4 max-sm:gap-3 max-sm:text-sm" style={{ top: compact ? '2.6rem' : 0, right: wide ? '21rem' : compact ? 0 : '18rem' }}>
        <span>{S.game.round(view.round, view.settings.maxRounds)}</span>
        <strong className="text-2xl text-ouro max-sm:text-base">{over ? '' : myTurn ? S.game.yourTurn : S.game.turnOf(nameIn(view)(view.turnPlayerId))}</strong>
        <span title={S.game.deck(view.deckCount)}>{S.game.alive(alive, view.players.length)}</span>
        {view.realmEvents.map((e) => <span key={e.event} className="flex items-center gap-1 text-[#ffe0a0]" title={REALM_EVENTS[e.event].effect}><Icon name={e.event} size={24} /><span className="max-md:hidden">{REALM_EVENTS[e.event].name}</span></span>)}
      </header>

      <SeatPlates view={view} />
      {!covering && !over && (
        <div className="absolute inset-x-0 z-20 flex justify-center px-2" style={{ bottom: wide ? '15.5rem' : '19rem', right: wide ? '21rem' : 0 }}>
          <DecisionWindow view={view} />
        </div>
      )}
      <div className="absolute inset-y-0 left-0" style={{ right: wide ? '21rem' : 0 }}><HandPanel view={view} /></div>

      <div className="pointer-events-none absolute right-0 top-0 z-20 flex h-full flex-col" style={{ width: wide ? '21rem' : 'auto' }}>
        <nav className="flex justify-end gap-1 p-1">
          {!wide && <Button onClick={() => setModal('historico')}>{S.game.history}</Button>}
          <Button onClick={() => setModal('regras')}>{S.game.rules}</Button>
          <Button onClick={() => setModal('config')}>Ajustes</Button>
          {!over && <Button onClick={() => setModal('sair')}>Sair</Button>}
        </nav>
        {wide && scroll && <div className="p-1">{scroll}</div>}
        {wide && <div className="min-h-0 flex-1"><Sidebar view={view} tutorial={driver?.tutorial ?? false} /></div>}
      </div>

      <CinematicLayer />
      {!wide && scroll && <div className="absolute left-2 z-30 w-[min(calc(100vw-1rem),25rem)]" style={{ top: compact ? '5.8rem' : '3.6rem' }}>{scroll}</div>}
      {over && !covering && !driver?.tutorial && <Results view={view} onBack={finish} />}
      {modal === 'regras' && <RulesModal advanced={view.mode !== 'classico'} onClose={() => setModal(null)} />}
      {modal === 'config' && <SettingsModal onClose={() => setModal(null)} />}
      {modal === 'historico' && <Modal title={S.game.history} onClose={() => setModal(null)}><div className="h-[70vh]"><Sidebar view={view} tutorial={driver?.tutorial ?? false} /></div></Modal>}
      {modal === 'sair' && (
        <Modal title={S.game.leave} onClose={() => setModal(null)}>
          {!driver?.tutorial && <p className="mb-4 text-lg">{S.game.leaveConfirm}</p>}
          <div className="flex gap-2"><Button tone="vinho" onClick={() => driver?.leave()}>{S.game.leave}</Button><Button onClick={() => setModal(null)}>{S.game.stay}</Button></div>
        </Modal>
      )}
    </div>
  );
};
