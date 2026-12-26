import { useEffect, useState } from 'react';
import { MODE_INFO, nicknameSchema, type PublicRoom } from '@conspiracao/shared';
import { RulesModal, SettingsModal } from '../components/modals';
import { Button, Modal } from '../components/ui';
import { S } from '../i18n';
import { startTutorial } from '../services/tutorial';
import { asset } from '../asset';
import { act } from '../socket/client';
import { usePreferences } from '../stores/preferences';
import { useSession } from '../stores/session';

type Panel = 'jogar' | 'criar' | 'entrar' | 'config' | 'creditos' | 'regras' | null;
/** Convite aberto pelo link: ?sala=ABCDE */
const invited = new URLSearchParams(location.search).get('sala')?.toUpperCase() ?? '';

const NameField = () => {
  const p = usePreferences();
  return <label className="block text-lg">{S.menu.name}<input autoFocus={!p.nickname} className="campo mt-1" value={p.nickname} maxLength={16} placeholder={S.menu.namePlaceholder} onChange={(e) => p.set({ nickname: e.target.value })} /></label>;
};
const validName = () => {
  const r = nicknameSchema.safeParse(usePreferences.getState().nickname);
  if (!r.success) useSession.getState().notify(S.menu.nameNeeded, 'aviso');
  return r.success ? r.data : null;
};

const JoinPanel = () => {
  const [code, setCode] = useState(invited);
  const [rooms, setRooms] = useState<PublicRoom[] | null>(null);
  const load = () => { void act('room:list', {}).then((r) => setRooms(r ?? [])); };
  useEffect(load, []);
  const join = (c: string) => { const nickname = validName(); if (nickname) void act('room:join', { nickname, code: c }); };
  return (
    <div className="flex flex-col gap-4">
      <NameField />
      <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); join(code); }}>
        <label className="flex-1 text-lg">{S.menu.code}<input className="campo mt-1 text-center !text-3xl uppercase tracking-[0.35em]" value={code} maxLength={5} autoComplete="off" spellCheck={false} placeholder={S.menu.codePlaceholder} onChange={(e) => setCode(e.target.value.toUpperCase())} /></label>
        <Button type="submit" tone="ouro" className="text-2xl" disabled={code.trim().length !== 5}>{S.menu.enter}</Button>
      </form>
      <div>
        <div className="flex items-center justify-between"><h3 className="text-xl text-ouro">{S.menu.publicRooms}</h3><Button onClick={load}>{S.menu.refresh}</Button></div>
        {rooms?.length === 0 && <p className="mt-1 text-pedra">{S.menu.noPublic}</p>}
        <ul className="mt-2 flex flex-col gap-1">{rooms?.map((r) => <li key={r.code}><Button className="flex w-full justify-between text-left" onClick={() => join(r.code)}><span>{r.name} <small className="text-pedra">{MODE_INFO[r.mode].name}</small></span><span>{S.menu.players(r.players)}</span></Button></li>)}</ul>
      </div>
    </div>
  );
};

const CreatePanel = () => {
  const [name, setName] = useState('');
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); const nickname = validName(); if (nickname) void act('room:create', { nickname, ...(name.trim() ? { name } : {}) }); }}>
      <NameField />
      <label className="text-lg">{S.menu.roomName}<input className="campo mt-1" value={name} maxLength={28} onChange={(e) => setName(e.target.value)} /></label>
      <Button type="submit" tone="ouro" className="text-2xl">{S.menu.create}</Button>
    </form>
  );
};

export const Menu = () => {
  const [panel, setPanel] = useState<Panel>(invited ? 'entrar' : null);
  const close = () => setPanel(null);
  const tutorialDone = usePreferences((s) => s.tutorialDone);
  const item = (label: string, target: Panel, tone: 'pedra' | 'ouro' = 'pedra') => <Button tone={tone} className="w-full py-1.5 text-2xl" onClick={() => setPanel(target)}>{label}</Button>;
  return (
    <main className="absolute inset-0 flex flex-col items-center justify-between overflow-y-auto bg-[radial-gradient(ellipse_at_center,#05040a99,#05040a55_45%,#05040ae0)] p-4">
      <div className="surgir mt-[3vh] flex flex-col items-center text-center">
        <img src={asset('assets/icons/logo.png')} width={224} height={160} alt="" />
        <h1 className="-mt-3 font-titulo text-[clamp(3.4rem,9vw,7.5rem)] leading-none text-ouro sombra-texto">Conspiração</h1>
        <p className="mt-2 text-xl sombra-texto">{S.tagline}</p>
      </div>
      <nav className="my-4 flex w-72 flex-col gap-1.5">
        {item(S.menu.play, 'jogar', 'ouro')}
        {item(S.menu.create, 'criar')}
        {item(S.menu.join, 'entrar')}
        <Button className="w-full py-1.5 text-2xl" onClick={() => useSession.getState().go('colecao')}>{S.menu.collection}</Button>
        {item(S.menu.settings, 'config')}
      </nav>
      <div className="flex gap-2"><Button onClick={() => setPanel('regras')}>{S.menu.howTo}</Button><Button onClick={() => setPanel('creditos')}>{S.menu.credits}</Button></div>

      {panel === 'jogar' && (
        <Modal title={S.menu.play} onClose={close}>
          <div className="flex flex-col gap-2">
            <Button tone={tutorialDone ? 'pedra' : 'ouro'} className="py-2 text-xl" onClick={startTutorial}>{S.menu.tutorial}</Button>
            <Button tone={tutorialDone ? 'ouro' : 'pedra'} className="py-2 text-xl" onClick={() => setPanel('criar')}>{S.menu.create}</Button>
            <Button className="py-2 text-xl" onClick={() => setPanel('entrar')}>{S.menu.join}</Button>
            {!tutorialDone && <p className="mt-1 text-pedra">{S.menu.playHint}</p>}
          </div>
        </Modal>
      )}
      {panel === 'criar' && <Modal title={S.menu.create} onClose={close}><CreatePanel /></Modal>}
      {panel === 'entrar' && <Modal title={S.menu.join} onClose={close}><JoinPanel /></Modal>}
      {panel === 'config' && <SettingsModal onClose={close} />}
      {panel === 'regras' && <RulesModal advanced onClose={close} />}
      {panel === 'creditos' && <Modal title={S.menu.credits} onClose={close}><div className="flex flex-col gap-2 text-lg">{S.credits.map((c) => <p key={c}>{c}</p>)}</div></Modal>}
    </main>
  );
};
