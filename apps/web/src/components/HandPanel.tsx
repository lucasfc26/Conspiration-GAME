import { useEffect, useState } from 'react';
import {
  ACTIONS, CHARACTERS, CHARACTER_IDS, CONSPIRACY_CARDS, REPUTATION_NAMES, RULES,
  type ActionOption, type ActionType, type CharacterId, type ConspiracyId, type GameCommand, type GameView, type PlayerId,
} from '@conspiracao/shared';
import { asset } from '../asset';
import { useCardScale, useCompact } from '../hooks/useViewport';
import { S } from '../i18n';
import { play } from '../services/play';
import { nameIn, useGame } from '../stores/game';
import { Card } from './Card';
import { Button, Coin, Icon, TimerBar } from './ui';
import { EmoteBubble } from './SeatPlates';

type Draft =
  | { step: 'alvo'; action: ActionType }
  | { step: 'carta'; action: 'investigacao'; targetId: PlayerId }
  | { step: 'palpite'; action: 'visao'; targetId: PlayerId; second: boolean; first: CharacterId | null }
  | { step: 'comercio' }
  | { step: 'acordo'; kind: 'negocio' | 'pacto'; targetId: PlayerId | null; mode: 'give' | 'take'; amount: number; showSlot: number | null }
  | { step: 'conspiracao'; card: ConspiracyId };

const TargetList = ({ view, ids, costs, onPick }: { view: GameView; ids: PlayerId[]; costs?: Record<PlayerId, number> | undefined; onPick: (id: PlayerId) => void }) => (
  <div className="flex flex-wrap gap-2">
    {view.players.filter((p) => ids.includes(p.id)).map((p) => (
      <Button key={p.id} className="flex items-center gap-2 text-left" onClick={() => onPick(p.id)}>
        <img src={asset(`assets/characters/${p.avatar}-portrait.png`)} width={64} height={64} alt="" className="-my-1" />
        <span className="text-lg">{p.name}
          <small className="flex items-center gap-1 text-pedra"><Coin size={14} />{p.coins ?? '?'} · {p.cards.filter((c) => !c.lost).length} infl.{costs && <> · custa {costs[p.id]}</>}</small>
        </span>
      </Button>
    ))}
  </div>
);

const ActionButton = ({ option, onClick }: { option: ActionOption; onClick: () => void }) => {
  const info = ACTIONS[option.action];
  return (
    <Button
      aria-disabled={!option.enabled}
      tone={option.enabled && option.action === 'golpe' ? 'vinho' : 'pedra'}
      title={option.reason ?? info.text}
      className={`group relative flex min-w-0 items-center gap-2 text-left ${option.enabled ? '' : 'opacity-45'}`}
      onClick={onClick}
    >
      {info.claim ? <Icon name={info.claim} /> : null}
      <span className="min-w-0 leading-tight">
        <span className="block truncate text-[1.05rem]">{info.name}{option.cost > 0 && <span className="ml-1 inline-flex items-center gap-0.5 text-ouro">{option.cost}<Coin size={13} /></span>}</span>
        {info.claim && <small className={`block truncate text-xs ${option.bluff ? 'text-[#e89a94]' : 'text-[#a9dcb4]'}`}>{CHARACTERS[info.claim].title} · {option.bluff ? S.game.bluff.toLowerCase() : 'é sua'}</small>}
      </span>
    </Button>
  );
};

const Stepper = ({ value, max, onChange }: { value: number; max: number; onChange: (n: number) => void }) => (
  <span className="inline-flex items-center gap-2">
    <Button aria-label="Menos" disabled={value <= 1} onClick={() => onChange(value - 1)}>−</Button>
    <span className="flex w-10 items-center justify-center gap-1 text-xl">{value}<Coin /></span>
    <Button aria-label="Mais" disabled={value >= max} onClick={() => onChange(value + 1)}>+</Button>
  </span>
);

const TurnControls = ({ view }: { view: GameView }) => {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [hint, setHint] = useState<ActionOption | null>(null);
  const sent = useGame((s) => s.sentSeq === view.phase.seq);
  const me = view.me;
  useEffect(() => setDraft(null), [view.phase.seq]);
  if (!me) return null;
  const name = nameIn(view);
  const send = (command: GameCommand) => { void play(command).then((ok) => { if (ok) setDraft(null); }); };
  const optionOf = (a: ActionType) => me.actions.find((o) => o.action === a);
  const back = <Button onClick={() => setDraft(null)}>{S.game.cancel}</Button>;

  if (sent) return <p className="p-4 text-xl text-pedra">{S.decision.sent}</p>;

  const choose = (o: ActionOption) => {
    if (!o.enabled) { setHint(o); return; }
    if (o.action === 'comercio') setDraft({ step: 'comercio' });
    else if (ACTIONS[o.action].targeted) setDraft({ step: 'alvo', action: o.action });
    else send({ type: 'action', action: o.action });
  };

  if (draft) {
    const others = view.players.filter((p) => p.alive && p.id !== view.meId).map((p) => p.id);
    switch (draft.step) {
      case 'alvo': {
        const o = optionOf(draft.action);
        return (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-3"><h3 className="text-xl text-ouro">{ACTIONS[draft.action].name}: {draft.action === 'alianca' ? S.game.chooseAlly.toLowerCase() : S.game.chooseTarget.toLowerCase()}</h3>{back}</div>
            <TargetList view={view} ids={o?.targets ?? []} costs={o?.targetCosts} onPick={(targetId) => {
              const target = view.players.find((p) => p.id === targetId);
              if (draft.action === 'visao') setDraft({ step: 'palpite', action: 'visao', targetId, second: false, first: null });
              else if (draft.action === 'investigacao' && target?.cards.every((c) => !c.lost)) setDraft({ step: 'carta', action: 'investigacao', targetId });
              else send({ type: 'action', action: draft.action, targetId });
            }} />
          </div>
        );
      }
      case 'carta': {
        const cards = view.players.find((p) => p.id === draft.targetId)?.cards ?? [];
        return (
          <div className="flex flex-col gap-2">
            <h3 className="text-xl text-ouro">{S.game.chooseCard(name(draft.targetId))}</h3>
            <div className="flex gap-2">
              {[S.game.left, S.game.right].map((label, slot) => <Button key={slot} className="text-lg" onClick={() => send({ type: 'action', action: 'investigacao', targetId: draft.targetId, slot })}>{label}{cards[slot]?.exposed ? ' (já mostrada)' : ''}</Button>)}
              {back}
            </div>
          </div>
        );
      }
      case 'palpite':
        return (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-3"><h3 className="text-xl text-ouro">{S.game.chooseGuess(name(draft.targetId))}</h3>
              {!me.premonitionUsed && <label className="flex cursor-pointer items-center gap-2" data-alvo><input type="checkbox" className="size-4 accent-ouro" checked={draft.second} onChange={(e) => setDraft({ ...draft, second: e.target.checked, first: null })} />{S.game.second}</label>}{back}</div>
            <div className="flex flex-wrap gap-1.5">
              {CHARACTER_IDS.map((c) => (
                <Button key={c} tone={draft.first === c ? 'ouro' : 'pedra'} className="flex items-center gap-1.5" onClick={() => {
                  if (!draft.second) send({ type: 'action', action: 'visao', targetId: draft.targetId, guess: c });
                  else if (!draft.first || draft.first === c) setDraft({ ...draft, first: draft.first === c ? null : c });
                  else send({ type: 'action', action: 'visao', targetId: draft.targetId, guess: draft.first, guess2: c });
                }}><Icon name={c} />{CHARACTERS[c].title}</Button>
              ))}
            </div>
          </div>
        );
      case 'comercio':
        return (
          <div className="flex flex-col gap-2">
            <h3 className="text-xl text-ouro">{ACTIONS.comercio.name}</h3>
            <div className="flex gap-2">
              <Button tone="ouro" className="text-lg" onClick={() => send({ type: 'action', action: 'comercio' })}>{S.game.noDeal}</Button>
              <Button className="text-lg" onClick={() => setDraft({ step: 'acordo', kind: 'negocio', targetId: null, mode: 'take', amount: 1, showSlot: null })}>{S.game.deal}</Button>
              {back}
            </div>
          </div>
        );
      case 'acordo': {
        const pact = draft.kind === 'pacto';
        if (!draft.targetId) return <div className="flex flex-col gap-2"><div className="flex items-center gap-3"><h3 className="text-xl text-ouro">{S.game.chooseAlly}</h3>{back}</div>{pact && <p className="text-pedra">{S.game.pactText}</p>}<TargetList view={view} ids={pact ? me.pactTargets : others} onPick={(targetId) => setDraft({ ...draft, targetId })} /></div>;
        const max = Math.min(RULES.maxDealCoins, draft.mode === 'give' ? me.coins + (pact ? 0 : RULES.incomeCoins + RULES.tradeBonusCoins) : RULES.maxDealCoins);
        const n = draft.amount;
        const terms = { give: draft.mode === 'give' ? n : 0, take: draft.mode === 'take' ? n : 0 };
        return (
          <div className="flex flex-col gap-2">
            <h3 className="text-xl text-ouro">{pact ? S.game.pact : S.game.deal}: {name(draft.targetId)}</h3>
            <div className="flex flex-wrap items-center gap-2">
              {pact && <Button tone={n === 0 ? 'ouro' : 'pedra'} onClick={() => setDraft({ ...draft, amount: 0 })}>Sem moedas</Button>}
              {(['give', 'take'] as const).map((m) => <Button key={m} tone={n > 0 && draft.mode === m ? 'ouro' : 'pedra'} disabled={m === 'give' && pact && me.coins === 0} onClick={() => setDraft({ ...draft, mode: m, amount: 1 })}>{m === 'give' ? S.game.give : S.game.take}</Button>)}
              {n > 0 && <Stepper value={n} max={max} onChange={(amount) => setDraft({ ...draft, amount })} />}
              {pact && me.cards.map((c, i) => (c.lost ? null : <Button key={i} tone={draft.showSlot === i ? 'ouro' : 'pedra'} className="flex items-center gap-1" onClick={() => setDraft({ ...draft, showSlot: draft.showSlot === i ? null : i })}><Icon name={c.character} size={16} />Mostrar {CHARACTERS[c.character].title}</Button>))}
            </div>
            <div className="flex gap-2">
              <Button tone="ouro" className="text-lg" onClick={() => send(pact
                ? { type: 'pact', targetId: draft.targetId as string, ...terms, ...(draft.showSlot === null ? {} : { showSlot: draft.showSlot }) }
                : { type: 'action', action: 'comercio', deal: { targetId: draft.targetId as string, ...terms } })}>{S.game.confirm}</Button>
              {back}
            </div>
          </div>
        );
      }
      case 'conspiracao':
        return <div className="flex flex-col gap-2"><div className="flex items-center gap-3"><h3 className="text-xl text-ouro">{CONSPIRACY_CARDS[draft.card].name}: {S.game.chooseTarget.toLowerCase()}</h3>{back}</div><TargetList view={view} ids={me.conspiracyOptions.find((o) => o.card === draft.card)?.targets ?? []} onPick={(targetId) => send({ type: 'conspiracy', card: draft.card, targetId })} /></div>;
    }
  }

  const forced = me.coins >= RULES.forcedCoupAt;
  const shown = hint && me.actions.find((o) => o.action === hint.action);
  return (
    <div className="flex flex-col gap-1.5" onMouseLeave={() => setHint(null)}>
      <div className="grid grid-cols-2 gap-1 md:flex md:[&_button]:flex-auto">
        {me.actions.filter((o) => !ACTIONS[o.action].claim).map((o) => <div key={o.action} className="contents" onMouseEnter={() => setHint(o)} onFocus={() => setHint(o)}><ActionButton option={o} onClick={() => choose(o)} /></div>)}
      </div>
      <div className="grid grid-cols-2 gap-1 md:grid-cols-4">
        {me.actions.filter((o) => ACTIONS[o.action].claim).map((o) => <div key={o.action} className="contents" onMouseEnter={() => setHint(o)} onFocus={() => setHint(o)}><ActionButton option={o} onClick={() => choose(o)} /></div>)}
      </div>
      <div className="flex min-h-6 flex-wrap items-center gap-x-3 gap-y-1">
        <p className={`flex-1 text-sm ${forced || shown?.reason ? 'text-[#f0a39c]' : 'text-pedra'}`}>
          {shown ? (shown.reason ?? ACTIONS[shown.action].text) : forced ? S.game.forced : S.game.chooseAction}
        </p>
        {me.pactTargets.length > 0 && <Button onClick={() => setDraft({ step: 'acordo', kind: 'pacto', targetId: null, mode: 'give', amount: 0, showSlot: null })}>{S.game.pact}</Button>}
        {me.conspiracyOptions.filter((o) => !CONSPIRACY_CARDS[o.card].reaction).map((o) => (
          <Button key={o.card} disabled={!o.enabled} title={o.reason ?? CONSPIRACY_CARDS[o.card].text} className="flex items-center gap-1 text-[#d9c6fa]" onClick={() => (o.targets.length ? setDraft({ step: 'conspiracao', card: o.card }) : send({ type: 'conspiracy', card: o.card }))}>
            <Icon name={o.card} size={24} />{CONSPIRACY_CARDS[o.card].name}
          </Button>
        ))}
      </div>
    </div>
  );
};

/** Parte inferior da tela: suas cartas, suas moedas e o que você pode fazer agora. */
export const HandPanel = ({ view }: { view: GameView }) => {
  const scale = useCardScale();
  const compact = useCompact();
  const { me, meId, phase } = view;
  const name = nameIn(view);
  const mine = view.players.find((p) => p.id === meId);
  if (!me || !mine) return null;
  const myTurn = phase.kind === 'turn' && phase.playerId === meId;
  const waiting = phase.kind === 'over' ? [] : phase.kind === 'challenge' || phase.kind === 'block' ? phase.waitingFor : [phase.playerId];
  const pact = view.pacts.find((k) => k.aId === meId || k.bId === meId);
  return (
    <div className={`absolute inset-x-0 bottom-0 z-20 flex ${compact ? 'flex-col' : 'items-end'}`}>
      {!(compact && myTurn) && <div className={`pointer-events-none relative z-10 flex shrink-0 items-end pl-3 ${compact ? '-mb-2' : '-mr-3 pb-2'}`} style={{ gap: 6 }}>
        {me.cards.map((c, i) => (
          <div key={i} className="pointer-events-auto relative transition-transform hover:-translate-y-2" title={`${CHARACTERS[c.character].actionName}: ${CHARACTERS[c.character].actionText}\n${CHARACTERS[c.character].passiveName}: ${CHARACTERS[c.character].passiveText}`}>
            <Card character={c.character} scale={scale} lost={c.lost} />
            {c.lost && <span className="absolute inset-x-0 top-1/3 bg-[#0b0910d0] py-1 text-center text-[#f0a39c]">perdida</span>}
            {mine.cards[i]?.exposed && !c.lost && <span className="absolute inset-x-0 top-0 bg-[#0b0910d0] text-center text-xs text-[#ffe0a0]">a mesa sabe</span>}
          </div>
        ))}
      </div>}
      <div className="painel min-w-0 flex-1">
        <div className="flex max-h-[46vh] flex-col gap-1.5 overflow-y-auto px-1">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <span className="flex items-center gap-1.5 text-2xl tabular-nums text-ouro" title={S.game.coins}><Coin size={24} />{me.coins}</span>
            <span className={`text-xl ${myTurn ? 'text-ouro' : 'text-marfim'}`}>{!mine.alive ? S.game.spectator : myTurn ? S.game.yourTurn : phase.kind === 'over' ? '' : S.game.waitingFor(waiting.map((id) => (id === meId ? 'você' : name(id))).join(', '))}</span>
            {compact && myTurn && me.cards.map((c, i) => (c.lost ? null : <span key={i} className="flex items-center gap-1"><Icon name={c.character} size={24} />{CHARACTERS[c.character].title}</span>))}
            {mine.reputation && <span className="text-pedra">{REPUTATION_NAMES[mine.reputation]}</span>}
            {pact && <span className="text-[#a9c7f2]">{pact.kind === 'alianca' ? 'Aliança' : 'Pacto'} com {name(pact.aId === meId ? pact.bId : pact.aId)}</span>}
            {meId && <EmoteBubble playerId={meId} />}
            {phase.kind !== 'over' && <TimerBar className="ml-auto w-44" />}
          </div>
          {myTurn && mine.alive ? <TurnControls view={view} /> : (
            <div className="flex min-h-10 flex-wrap items-center gap-2 text-pedra">
              {me.conspiracy.map((c, i) => <span key={i} className="flex items-center gap-1 border border-violeta/60 bg-[#1d1730] px-2 py-1 text-sm text-[#d9c6fa]" title={CONSPIRACY_CARDS[c].text}><Icon name={c} size={24} />{CONSPIRACY_CARDS[c].name}</span>)}
              {mine.alive && me.cards.filter((c) => !c.lost).map((c, i) => <span key={`h${i}`} className="text-sm"><strong className="text-marfim">{CHARACTERS[c.character].passiveName}:</strong> {CHARACTERS[c.character].passiveText}</span>)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
