import { useEffect, useRef } from 'react';
import { CHARACTERS, EMOTES, REPUTATION_NAMES, type GameView, type PlayerPublic } from '@conspiracao/shared';
import { anchors } from '../game/bridge';
import { useSession } from '../stores/session';
import { Coin, Icon } from './ui';

/** Segue a posição de cada pessoa na cena sem passar pelo React a cada quadro. */
export const useAnchors = (deps: unknown) => {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      const placed: { l: number; r: number; t: number; b: number }[] = [];
      for (const el of box.current?.querySelectorAll<HTMLElement>('[data-lugar]') ?? []) {
        const a = anchors.get(el.dataset['lugar'] ?? '');
        el.style.visibility = a ? 'visible' : 'hidden';
        if (!a) continue;
        const half = el.offsetWidth / 2;
        const x = Math.max(half + 4, Math.min(window.innerWidth - half - 4, a.x));
        const height = el.offsetHeight;
        let y = Math.max(height + 2, a.y);
        // Com a mesa cheia numa tela estreita, as placas sobem um degrau em vez de se cobrirem.
        for (let tries = 0; tries < 4; tries++) {
          const hit = placed.find((p) => p.l < x + half && p.r > x - half && p.t < y && p.b > y - height);
          if (!hit) break;
          y = hit.t - 2;
        }
        placed.push({ l: x - half, r: x + half, t: y - height, b: y });
        el.style.transform = `translate(-50%, -100%) translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [deps]);
  return box;
};

const REPUTATION_COLOR = { honrado: '#8fc79f', suspeito: '#e2b04a', traidor: '#e0605c' } as const;

export const EmoteBubble = ({ playerId }: { playerId: string }) => {
  const emote = useSession((s) => s.emotes[playerId]);
  if (!emote) return null;
  return <div key={emote.key} className="pergaminho surgir mb-1 whitespace-nowrap px-1 text-center text-sm">{EMOTES[emote.emote]}</div>;
};

const Pips = ({ p }: { p: PlayerPublic }) => (
  <div className="flex gap-1">
    {p.cards.map((c, i) => {
      const known = c.character ?? c.exposed;
      const title = c.lost && c.character ? `Perdida: ${CHARACTERS[c.character].title}` : c.exposed ? `Mostrada à mesa: ${CHARACTERS[c.exposed].title}` : 'Influência oculta';
      return (
        <span key={i} title={title} className={`grid h-6 w-5 place-items-center border ${c.lost ? 'border-[#5a5462] bg-[#1a1820] opacity-60' : 'border-ouro bg-vinho'}`}>
          {known && <Icon name={known} size={16} alt={title} className={c.lost ? 'grayscale' : ''} />}
        </span>
      );
    })}
  </div>
);

export const SeatPlates = ({ view }: { view: GameView }) => {
  const box = useAnchors(view);
  const members = useSession((s) => s.room?.members);
  const { phase } = view;
  const waiting = phase.kind === 'over' ? [] : phase.kind === 'challenge' || phase.kind === 'block' ? phase.waitingFor : [phase.playerId];
  return (
    <div ref={box} className="pointer-events-none absolute inset-0 z-10">
      {view.players.filter((p) => p.id !== view.meId).map((p) => {
        const offline = members?.find((m) => m.id === p.id)?.connected === false;
        const active = view.turnPlayerId === p.id;
        const pact = view.pacts.find((k) => k.aId === p.id || k.bId === p.id);
        const partner = pact && view.players.find((x) => x.id === (pact.aId === p.id ? pact.bId : pact.aId));
        return (
          <div key={p.id} data-lugar={p.id} className="absolute left-0 top-0 flex flex-col items-center" style={{ visibility: 'hidden' }}>
            <EmoteBubble playerId={p.id} />
            <div className={`flex flex-col items-center gap-0.5 border-2 bg-[#0e0c15e6] px-2 py-1 ${active ? 'border-ouro' : 'border-[#4b3b2a]'} ${p.alive ? '' : 'opacity-55'}`}>
              <div className="flex max-w-[9.5rem] items-center gap-1 text-[0.95rem] leading-tight">
                <span className="truncate">{p.name}</span>
                {waiting.includes(p.id) && <span className="pulsar text-ouro" title="Decidindo">…</span>}
              </div>
              {p.alive ? (
                <div className="flex items-center gap-2">
                  <Pips p={p} />
                  <span className="flex items-center gap-1 tabular-nums" title="Moedas"><Coin />{p.coins ?? '?'}</span>
                  {p.conspiracyCount > 0 && <span className="border border-violeta bg-[#2c2146] px-1 text-xs" title="Cartas de conspiração">{p.conspiracyCount}</span>}
                </div>
              ) : <div className="flex items-center gap-2"><Pips p={p} /><span className="text-xs text-pedra">fora</span></div>}
              {p.alive && p.reputation && p.reputation !== 'honrado' && <span className="text-xs" style={{ color: REPUTATION_COLOR[p.reputation] }}>{REPUTATION_NAMES[p.reputation]}</span>}
              {partner && <span className="text-xs text-[#a9c7f2]">{pact.kind === 'alianca' ? 'Aliança' : 'Pacto'}: {partner.name}</span>}
              {offline && p.alive && <span className="text-xs text-[#e0908c]">reconectando…</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
};
