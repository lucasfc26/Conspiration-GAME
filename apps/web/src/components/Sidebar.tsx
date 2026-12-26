import { useEffect, useRef, useState } from 'react';
import { EMOTES, describeEvent, describeIntel, type GameEvent, type GameView } from '@conspiracao/shared';
import { S } from '../i18n';
import { act } from '../socket/client';
import { nameIn, useGame } from '../stores/game';
import { useSession } from '../stores/session';
import { Button } from './ui';

const TONE: Partial<Record<GameEvent['type'], string>> = {
  challenged: 'text-[#f0b08a]', influence_lost: 'text-[#f0817c]', eliminated: 'text-[#f0817c]', pact_broken: 'text-[#f0817c]', forfeited: 'text-[#f0817c]',
  pact_formed: 'text-[#a9c7f2]', realm_event: 'text-[#ffe0a0]', conspiracy_played: 'text-[#d9c6fa]', intel: 'text-[#c9b1f0]', game_over: 'text-ouro',
};
const QUIET = new Set<GameEvent['type']>(['coins', 'reputation', 'autoplayed', 'conspiracy_drawn', 'pact_expired', 'realm_event_ended']);

const History = ({ view, tutorial }: { view: GameView; tutorial: boolean }) => {
  const log = useGame((s) => s.log);
  const name = nameIn(view);
  const end = useRef<HTMLLIElement>(null);
  // Com chaves: em navegadores recentes scrollIntoView devolve uma Promise, que o React tomaria por função de limpeza.
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [log.length]);
  let round = 0;
  return (
    <ol className="flex flex-col gap-1 pr-1 text-[0.95rem] leading-snug">
      {log.map((e) => {
        // Na partida guiada o nome da pessoa é o pronome "Você", que perde a maiúscula no meio da frase.
        const text = tutorial ? describeEvent(e.event, name)?.replace(/(?<=[^.!?] )Você/g, 'você') : describeEvent(e.event, name);
        const header = e.round !== round;
        round = e.round;
        if (!text) return null;
        return (
          <li key={e.id} className={`${TONE[e.event.type] ?? ''} ${QUIET.has(e.event.type) ? 'text-sm text-pedra' : ''}`}>
            {header && <span className="mb-1 mt-2 block border-b border-[#4b3b2a] text-xs text-pedra">Rodada {e.round}</span>}
            {text}
          </li>
        );
      })}
      <li ref={end} />
    </ol>
  );
};

export const ChatBox = () => {
  const chat = useSession((s) => s.chat);
  const me = useSession((s) => s.playerId);
  const [text, setText] = useState('');
  const end = useRef<HTMLLIElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); useSession.setState({ unreadChat: 0 }); }, [chat.length]);
  const send = () => { const t = text.trim(); if (t) { setText(''); void act('chat:send', { text: t }); } };
  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <ol className="min-h-0 flex-1 overflow-y-auto pr-1 leading-snug">
        {chat.length === 0 && <li className="text-pedra">{S.game.emptyChat}</li>}
        {chat.map((m) => <li key={m.id} className="mb-1 break-words"><strong className={m.playerId === me ? 'text-ouro' : 'text-[#a9c7f2]'}>{m.name}:</strong> {m.text}</li>)}
        <li ref={end} />
      </ol>
      <div className="flex flex-wrap gap-1">{EMOTES.map((e, i) => <button key={e} type="button" className="cursor-pointer border border-[#4b3b2a] bg-[#1c1926] px-1.5 text-sm hover:border-ouro" onClick={() => void act('chat:emote', { emote: i })}>{e}</button>)}</div>
      <form className="flex gap-1" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <input className="campo min-w-0" value={text} maxLength={200} placeholder={S.game.say} aria-label={S.game.say} onChange={(e) => setText(e.target.value)} />
        <Button type="submit">{S.game.send}</Button>
      </form>
    </div>
  );
};

export const Sidebar = ({ view, tutorial }: { view: GameView; tutorial: boolean }) => {
  const [tab, setTab] = useState<'historico' | 'conversa' | 'segredos'>('historico');
  const unread = useSession((s) => s.unreadChat);
  const intel = view.me?.intel ?? [];
  const name = nameIn(view);
  const tabs = [['historico', S.game.history, 0], ...(tutorial ? [] : [['conversa', S.game.chat, tab === 'conversa' ? 0 : unread]]), ['segredos', S.game.secrets, 0]] as [typeof tab, string, number][];
  return (
    <aside className="painel flex h-full w-full flex-col">
      <div className="mb-2 flex gap-1" role="tablist">
        {tabs.map(([id, label, badge]) => <Button key={id} role="tab" aria-selected={tab === id} tone={tab === id ? 'ouro' : 'pedra'} className="flex-1 !px-1 text-sm" onClick={() => setTab(id)}>{label}{badge > 0 && <span className="ml-1 text-ouro">{badge}</span>}</Button>)}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {tab === 'historico' && <History view={view} tutorial={tutorial} />}
        {tab === 'conversa' && <ChatBox />}
        {tab === 'segredos' && (intel.length === 0 ? <p className="text-pedra">{S.game.noSecrets}</p> : (
          <ul className="flex flex-col gap-2">{[...intel].reverse().map((e, i) => <li key={i} className="border-l-4 border-violeta bg-[#1d1730] px-2 py-1"><small className="text-pedra">Rodada {e.round}</small><p>{describeIntel(e, name)}</p></li>)}</ul>
        ))}
      </div>
    </aside>
  );
};
