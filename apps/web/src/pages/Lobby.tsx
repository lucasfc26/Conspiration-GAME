import { useState } from 'react';
import { CHARACTERS, CHARACTER_IDS, GAME_MODES, MODE_INFO, RULES, type GameSettings, type RoomView } from '@conspiracao/shared';
import { asset } from '../asset';
import { SettingsModal } from '../components/modals';
import { EmoteBubble, useAnchors } from '../components/SeatPlates';
import { ChatBox } from '../components/Sidebar';
import { Button } from '../components/ui';
import { S } from '../i18n';
import { act } from '../socket/client';
import { useSession } from '../stores/session';

const Plates = ({ room }: { room: RoomView }) => {
  const box = useAnchors(room);
  const isHost = room.hostId === room.meId;
  return (
    <div ref={box} className="pointer-events-none absolute inset-0 z-10">
      {room.members.map((m) => {
        const ready = m.ready || m.id === room.hostId;
        return (
          <div key={m.id} data-lugar={m.id} className="absolute left-0 top-0 flex flex-col items-center" style={{ visibility: 'hidden' }}>
            <EmoteBubble playerId={m.id} />
            {m.id !== room.meId && <div className={`flex flex-col items-center border-2 bg-[#0e0c15e6] px-2 py-0.5 ${ready ? 'border-ouro' : 'border-[#4b3b2a]'}`}>
              <span className="max-w-[9.5rem] truncate">{m.name}</span>
              <span className={`text-sm ${!m.connected ? 'text-[#e0908c]' : ready ? 'text-[#a9dcb4]' : 'text-pedra'}`}>{!m.connected ? S.lobby.offline : m.id === room.hostId ? S.lobby.host : ready ? S.lobby.isReady : S.lobby.waiting}</span>
              {isHost && <button type="button" className="cursor-pointer text-sm text-[#e0908c] underline hover:text-marfim" onClick={() => void act('room:kick', { playerId: m.id })}>{S.lobby.kick}</button>}
            </div>}
          </div>
        );
      })}
    </div>
  );
};

const Choice = <T extends string | number | boolean>({ label, value, options, format, disabled, onChange }: { label: string; value: T; options: readonly T[]; format: (v: T) => string; disabled: boolean; onChange: (v: T) => void }) => (
  <label className="flex items-center justify-between gap-2">{label}
    <select className="campo !w-auto !py-1 !text-base disabled:opacity-70" disabled={disabled} value={String(value)} onChange={(e) => { const v = options.find((o) => String(o) === e.target.value); if (v !== undefined) onChange(v); }}>
      {(options.includes(value) ? options : [value, ...options]).map((o) => <option key={String(o)} value={String(o)}>{format(o)}</option>)}
    </select>
  </label>
);

export const Lobby = ({ room }: { room: RoomView }) => {
  const [copied, setCopied] = useState(false);
  const [config, setConfig] = useState(false);
  const isHost = room.hostId === room.meId;
  const me = room.members.find((m) => m.id === room.meId);
  const missing = Math.max(0, RULES.minPlayers - room.members.length);
  const allReady = room.members.every((m) => m.connected && (m.ready || m.id === room.hostId));
  const set = (settings: Partial<GameSettings>) => void act('room:configure', { settings });
  const copy = (text: string) => {
    navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => useSession.getState().notify(`Copie manualmente: ${text}`, 'aviso'));
  };
  const seconds = S.lobby.seconds;
  return (
    <div className="absolute inset-0">
      <Plates room={room} />
      <aside className="painel absolute left-2 top-2 z-20 flex max-h-[calc(100vh-1rem)] w-[19.5rem] flex-col overflow-y-auto max-md:w-[calc(100vw-1rem)] max-md:top-12 max-md:max-h-[38vh]">
        <h2 className="shrink-0 truncate font-titulo text-3xl text-ouro">{room.name}</h2>
        <p className="mt-1 text-pedra">{S.lobby.code}</p>
        <p className="select-all text-center font-corpo text-5xl tracking-[0.18em] text-marfim" data-alvo>{room.code}</p>
        <div className="mt-1 grid grid-cols-2 gap-1">
          <Button onClick={() => copy(room.code)}>{copied ? S.lobby.copied : S.lobby.copy}</Button>
          <Button onClick={() => copy(`${location.origin}/?sala=${room.code}`)}>{S.lobby.copyLink}</Button>
        </div>
        <h3 className="mt-4 text-xl text-ouro">{S.lobby.mode}</h3>
        <div className="mt-1 flex gap-1">{GAME_MODES.map((m) => <Button key={m} tone={room.mode === m ? 'ouro' : 'pedra'} disabled={!isHost && room.mode !== m} className="flex-auto !px-1 text-sm" onClick={() => { if (isHost && room.mode !== m) void act('room:configure', { mode: m }); }}>{MODE_INFO[m].name}</Button>)}</div>
        <p className="mt-1 text-sm text-pedra">{MODE_INFO[room.mode].text}</p>
        <h3 className="mt-4 text-xl text-ouro">{S.lobby.settings}</h3>
        <div className="mt-1 flex flex-col gap-1">
          <Choice label={S.lobby.turnTime} value={room.settings.turnSeconds} options={[30, 45, 60, 75, 90, 120, 180]} format={seconds} disabled={!isHost} onChange={(turnSeconds) => set({ turnSeconds })} />
          <Choice label={S.lobby.responseTime} value={room.settings.responseSeconds} options={[10, 15, 20, 30, 45, 60]} format={seconds} disabled={!isHost} onChange={(responseSeconds) => set({ responseSeconds })} />
          <Choice label={S.lobby.grace} value={room.settings.graceSeconds} options={[15, 30, 45, 60, 120, 300]} format={seconds} disabled={!isHost} onChange={(graceSeconds) => set({ graceSeconds })} />
          {room.mode !== 'classico' && (
            <>
              <Choice label={S.lobby.events} value={room.settings.events} options={[true, false]} format={(v) => (v ? S.lobby.on : S.lobby.off)} disabled={!isHost} onChange={(events) => set({ events })} />
              <Choice label={S.lobby.startingCoins} value={room.settings.startingCoins} options={[0, 1, 2, 3, 4, 5, 6]} format={String} disabled={!isHost} onChange={(startingCoins) => set({ startingCoins })} />
              <Choice label={S.lobby.incomeBonus} value={room.settings.incomeBonus} options={[0, 1, 2]} format={(v) => `+${v}`} disabled={!isHost} onChange={(incomeBonus) => set({ incomeBonus })} />
              <Choice label={S.lobby.maxRounds} value={room.settings.maxRounds} options={[0, 6, 8, 10, 12, 16, 20]} format={(v) => (v === 0 ? S.lobby.noLimit : String(v))} disabled={!isHost} onChange={(maxRounds) => set({ maxRounds })} />
            </>
          )}
          <Choice label="Acesso" value={room.isPrivate} options={[true, false]} format={(v) => (v ? 'Privada' : 'Aberta')} disabled={!isHost} onChange={(isPrivate) => void act('room:configure', { isPrivate })} />
        </div>
      </aside>

      <aside className="painel absolute bottom-2 right-2 top-14 z-20 w-[18rem] max-lg:hidden"><ChatBox /></aside>
      <div className="absolute right-2 top-2 z-20 flex gap-1"><Button onClick={() => setConfig(true)}>{S.menu.settings}</Button><Button onClick={() => void act('room:leave', {})}>{S.lobby.leave}</Button></div>

      <section className="painel absolute bottom-2 left-1/2 z-20 w-[min(96vw,41rem)] -translate-x-1/2">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-xl text-ouro">{S.lobby.avatar}</h3><span className="text-pedra">{S.lobby.count(room.members.length)}</span></div>
        <div className="mt-1 grid grid-cols-8 gap-1">
          {CHARACTER_IDS.map((c) => {
            const owner = room.members.find((m) => m.avatar === c);
            const taken = owner !== undefined && owner.id !== room.meId;
            return (
              <button key={c} type="button" disabled={taken} title={taken ? `${CHARACTERS[c].name} (com ${owner.name})` : CHARACTERS[c].name} aria-pressed={me?.avatar === c} onClick={() => void act('room:avatar', { avatar: c })}
                className={`cursor-pointer overflow-hidden border-2 bg-[#1c1926] disabled:cursor-not-allowed disabled:opacity-35 ${me?.avatar === c ? 'border-ouro' : 'border-[#4b3b2a] hover:border-marfim'}`}>
                <img src={asset(`assets/characters/${c}-portrait.png`)} width={64} height={64} alt={CHARACTERS[c].name} className="mx-auto max-w-full" />
              </button>
            );
          })}
        </div>
        <p className="mt-1 text-sm text-pedra">{S.lobby.avatarNote}</p>
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className="text-lg">{missing > 0 ? S.lobby.needPlayers(missing) : !allReady ? S.lobby.needReady : isHost ? '' : S.lobby.hostStarts}</span>
          {isHost
            ? <Button tone="ouro" className="text-2xl" disabled={missing > 0 || !allReady} onClick={() => void act('room:start', {})}>{S.lobby.start}</Button>
            : <Button tone={me?.ready ? 'pedra' : 'ouro'} className="text-2xl" onClick={() => void act('room:ready', { ready: !me?.ready })}>{me?.ready ? S.lobby.notReady : S.lobby.ready}</Button>}
        </div>
      </section>
      {config && <SettingsModal onClose={() => setConfig(false)} />}
    </div>
  );
};
