import { CHARACTERS, CONSPIRACY_CARDS, REALM_EVENTS } from '@conspiracao/shared';
import { asset } from '../asset';
import { useWide } from '../hooks/useViewport';
import { S } from '../i18n';
import { presenter } from '../services/presenter';
import { nameIn, useGame } from '../stores/game';
import { Card, FlipCard } from './Card';
import { Icon } from './ui';

/** Cenas em primeiro plano: acusação, prova, perda de influência e eventos. Um clique adianta. */
export const CinematicLayer = () => {
  const scene = useGame((s) => s.cinematic);
  const view = useGame((s) => s.view);
  const wide = useWide();
  if (!scene) return null;
  const name = nameIn(view);
  const avatar = (id: string) => view?.players.find((p) => p.id === id)?.avatar ?? 'regente';

  if (scene.kind === 'faixa') {
    return (
      <div className="pointer-events-none absolute inset-x-0 top-[27%] z-30 flex justify-center" style={wide ? { paddingRight: '21rem' } : undefined}>
        <p key={scene.text} className={`faixa surgir px-24 py-2 text-center text-2xl sombra-texto ${scene.tone === 'vinho' ? 'text-[#f0a39c]' : 'text-[#ffe0a0]'}`}>{scene.text}</p>
      </div>
    );
  }

  const content = () => {
    switch (scene.kind) {
      case 'inicio':
        return <><h2 className="surgir font-titulo text-7xl text-ouro sombra-texto">{S.scene.opening}</h2><p className="surgir text-xl sombra-texto" style={{ animationDelay: 'calc(0.5s / var(--vel, 1))' }}>{S.scene.openingText}</p></>;
      case 'acusacao':
        return (
          <>
            <div className="flex items-center gap-8">
              <img src={asset(`assets/characters/${avatar(scene.challengerId)}-portrait.png`)} width={256} height={256} alt="" className="surgir max-sm:w-32" />
              <img src={asset(`assets/characters/${avatar(scene.claimantId)}-portrait.png`)} width={256} height={256} alt="" className="surgir -scale-x-100 max-sm:w-32" style={{ animationDelay: 'calc(0.12s / var(--vel, 1))' }} />
            </div>
            <p className="text-3xl sombra-texto">{S.scene.doubts(name(scene.challengerId), name(scene.claimantId))}</p>
            <p className="carimbo font-titulo text-6xl text-[#f0a39c] sombra-texto" style={{ animationDelay: 'calc(0.45s / var(--vel, 1))' }}>{S.scene.prove}</p>
          </>
        );
      case 'prova':
        return (
          <>
            <p className="text-2xl sombra-texto">{name(scene.claimantId)}: {CHARACTERS[scene.character].title}?</p>
            <div className="relative" style={{ perspective: 900 }}>
              {scene.success ? <FlipCard character={scene.character} scale={2} /> : <div className="tremer"><Card character={null} scale={2} /></div>}
              <span className={`carimbo absolute left-1/2 top-1/2 -ml-40 -mt-8 w-80 border-4 bg-[#0b0910e0] py-2 text-center font-titulo text-5xl ${scene.success ? 'border-ouro text-ouro' : 'border-[#c0484c] text-[#f0817c]'}`} style={{ animationDelay: 'calc(0.95s / var(--vel, 1))' }}>
                {scene.success ? S.scene.truth : S.scene.lie}
              </span>
            </div>
          </>
        );
      case 'perda':
      case 'mostra':
        return (
          <>
            <p className="text-3xl sombra-texto">{scene.kind === 'perda' ? S.scene.lost(name(scene.playerId)) : S.scene.shows(name(scene.playerId))}</p>
            <div style={{ perspective: 900 }}><FlipCard character={scene.character} scale={2} /></div>
            <p className="surgir max-w-xl text-center text-lg italic text-[#d8c79c] sombra-texto" style={{ animationDelay: 'calc(0.7s / var(--vel, 1))' }}>“{CHARACTERS[scene.character].quote}”</p>
          </>
        );
      case 'eliminado':
        return <><img src={asset(`assets/characters/${avatar(scene.playerId)}-portrait.png`)} width={256} height={256} alt="" className="surgir grayscale" /><p className="carimbo font-titulo text-5xl text-[#f0a39c] sombra-texto">{S.scene.out(name(scene.playerId))}</p></>;
      case 'evento': {
        const e = REALM_EVENTS[scene.event];
        return <div className="pergaminho surgir flex max-w-lg flex-col items-center gap-2 p-4 text-center"><span className="text-sm">{S.scene.event}</span><Icon name={scene.event} size={144} /><h3 className="font-titulo text-5xl">{e.name}</h3><p>{e.text}</p><p className="text-lg font-bold">{e.effect}</p></div>;
      }
      case 'conspiracao': {
        const c = CONSPIRACY_CARDS[scene.card];
        return <div className="painel surgir flex max-w-md flex-col items-center gap-2 p-4 text-center"><span>{S.scene.plays(name(scene.playerId), scene.targetId ? name(scene.targetId) : null)}</span><Icon name={scene.card} size={144} /><h3 className="font-titulo text-4xl text-[#c9b1f0]">{c.name}</h3><p className="text-pedra">{c.text}</p></div>;
      }
    }
  };
  return (
    <div data-alvo data-cena={scene.kind} className="vinheta absolute inset-0 z-30 flex cursor-pointer flex-col items-center justify-center gap-4 px-3 text-center" key={JSON.stringify(scene)} style={wide ? { paddingRight: '21rem' } : undefined} onClick={() => presenter.skipScene()} aria-live="assertive">
      {content()}
    </div>
  );
};
