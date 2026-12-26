import { useState, type ReactNode } from 'react';
import { ACTIONS, CHARACTERS, type GameView } from '@conspiracao/shared';
import { S } from '../i18n';
import { play } from '../services/play';
import { nameIn, useGame } from '../stores/game';
import { Card } from './Card';
import { Button, Icon, TimerBar } from './ui';

const Frame = ({ children }: { children: ReactNode }) => (
  <section className="painel surgir w-[min(94vw,34rem)]" aria-live="polite">
    <div className="flex flex-col gap-3 p-2 text-center">{children}<TimerBar /></div>
  </section>
);

const Exchange = ({ options, keep }: { options: readonly (keyof typeof CHARACTERS)[]; keep: number }) => {
  const [picks, setPicks] = useState<number[]>([]);
  const toggle = (i: number) => setPicks((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i].slice(-keep)));
  return (
    <>
      <h3 className="text-xl text-ouro">{S.decision.exchange(keep)}</h3>
      <div className="flex flex-wrap justify-center gap-3">{options.map((c, i) => <Card key={i} character={c} selected={picks.includes(i)} onClick={() => toggle(i)} />)}</div>
      <Button tone="ouro" disabled={picks.length !== keep} onClick={() => void play({ type: 'keep', picks })}>{S.decision.keep}</Button>
    </>
  );
};

/** Janela que aparece sempre que a mesa espera uma resposta: sua ou de outra pessoa. */
export const DecisionWindow = ({ view }: { view: GameView }) => {
  const sent = useGame((s) => s.sentSeq === view.phase.seq);
  const { phase, me, meId, current } = view;
  const name = nameIn(view);
  if (phase.kind === 'turn' || phase.kind === 'over') return null;
  const mine = phase.kind === 'challenge' || phase.kind === 'block' ? phase.waitingFor.includes(meId ?? '') : phase.playerId === meId;
  const waitLine = (ids: string[]) => <p className="text-pedra">{mine && sent ? S.decision.sent : `${S.decision.waiting}: ${ids.map(name).join(', ')}`}</p>;

  if (phase.kind === 'challenge') {
    const d = S.decision.declares(name(phase.claimantId), phase.character);
    const action = current && ACTIONS[current.action];
    return (
      <Frame>
        <div className="flex items-center justify-center gap-4 text-left">
          <Icon name={phase.character} size={64} />
          <p className="text-xl leading-snug"><strong className="text-ouro">{d.who}</strong> {d.text} <strong className="text-ouro">{d.of}</strong>.</p>
        </div>
        {action && current && (
          <p className="text-marfim/85">
            {phase.isBlock ? `Para bloquear ${action.name} de ${name(current.actorId)}.` : `${action.name}${current.targetId ? ` contra ${current.targetId === meId ? 'você' : name(current.targetId)}` : ''}. ${action.text}`}
          </p>
        )}
        {mine && !sent ? (
          <>
            <div className="flex justify-center gap-3">
              <Button className="min-w-36 text-xl" onClick={() => void play({ type: 'pass' })}>{S.decision.pass}</Button>
              <Button tone="vinho" className="min-w-36 text-xl" onClick={() => void play({ type: 'challenge' })}>{S.decision.challenge}</Button>
              {me?.canBribe && <Button tone="ouro" onClick={() => void play({ type: 'bribe' })}>{S.decision.bribe}</Button>}
            </div>
            <p className="text-sm text-pedra">{S.decision.challengeHint}</p>
          </>
        ) : waitLine(phase.waitingFor)}
      </Frame>
    );
  }

  if (phase.kind === 'block') {
    const action = current && ACTIONS[current.action];
    return (
      <Frame>
        {action && current && <p className="text-xl"><strong className="text-ouro">{name(current.actorId)}</strong>: {action.name}{current.targetId ? ` contra ${current.targetId === meId ? 'você' : name(current.targetId)}` : ''}</p>}
        {mine && !sent ? (
          <div className="flex flex-wrap justify-center gap-2">
            <Button className="text-lg" onClick={() => void play({ type: 'pass' })}>{S.decision.allow}</Button>
            {me?.blockWith.map((b) => (
              <Button key={b.character} tone={b.bluff ? 'vinho' : 'ouro'} className="flex items-center gap-2 text-lg" onClick={() => void play({ type: 'block', character: b.character })}>
                <Icon name={b.character} /><span>{S.decision.blockAs(b.character)}<small className="block text-xs opacity-80">{b.bluff ? S.game.bluff : S.game.truth}</small></span>
              </Button>
            ))}
            {me?.canBribe && <Button onClick={() => void play({ type: 'bribe' })}>{S.decision.bribe}</Button>}
          </div>
        ) : waitLine(phase.waitingFor)}
      </Frame>
    );
  }

  if (!mine) {
    const text = phase.kind === 'lose' ? S.decision.loseWait : phase.kind === 'exchange' ? S.decision.exchangeWait : phase.kind === 'interrogate' ? S.decision.showWait : S.decision.consentWait;
    return <Frame><p className="text-lg">{text(name(phase.playerId))}</p></Frame>;
  }
  if (sent) return <Frame><p>{S.decision.sent}</p></Frame>;

  if (phase.kind === 'exchange') return <Frame><Exchange key={phase.seq} options={phase.options ?? []} keep={phase.keep} /></Frame>;
  if (phase.kind === 'consent') {
    const cant = phase.take > (me?.coins ?? 0);
    return (
      <Frame>
        <h3 className="text-xl text-ouro">{S.decision.proposal(name(phase.fromId), phase.proposal)}</h3>
        <p>{S.decision.proposalText[phase.proposal]}</p>
        {phase.give > 0 && <p className="text-lg text-[#a9dcb4]">{S.decision.youGet(phase.give)}</p>}
        {phase.take > 0 && <p className="text-lg text-[#f0a39c]">{S.decision.youPay(phase.take)}</p>}
        {phase.showsCard && <p className="text-lg text-[#c9b1f0]">{S.decision.seesCard}</p>}
        <div className="flex justify-center gap-3">
          <Button className="text-xl" onClick={() => void play({ type: 'answer', accept: false })}>{S.decision.refuse}</Button>
          <Button tone="ouro" className="text-xl" disabled={cant} title={cant ? S.decision.cantPay : undefined} onClick={() => void play({ type: 'answer', accept: true })}>{S.decision.accept}</Button>
        </div>
      </Frame>
    );
  }
  const losing = phase.kind === 'lose';
  return (
    <Frame>
      <h3 className={`text-xl ${losing ? 'text-[#f0a39c]' : 'text-ouro'}`}>{losing ? S.decision.lose : S.decision.show}</h3>
      {!losing && <p className="text-sm text-pedra">{S.decision.showNote}</p>}
      <div className="flex justify-center gap-6">
        {me?.cards.map((c, i) => (c.lost ? null : <Card key={i} character={c.character} onClick={() => void play(losing ? { type: 'lose', slot: i } : { type: 'show', slot: i })} />))}
      </div>
    </Frame>
  );
};
