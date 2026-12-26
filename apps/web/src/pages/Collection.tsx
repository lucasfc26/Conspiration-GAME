import { useEffect, useState } from 'react';
import { CHARACTERS, CHARACTER_IDS, type CharacterId } from '@conspiracao/shared';
import { asset } from '../asset';
import art from '../game/art-manifest.json';
import { Card } from '../components/Card';
import { Button, Icon } from '../components/ui';
import { S } from '../i18n';
import { ACHIEVEMENTS, useProgress } from '../stores/progress';
import { useSession } from '../stores/session';

const { sprite } = art;
/** Sprite animado em CSS, com o gesto característico do personagem. */
const Gesture = ({ id }: { id: CharacterId }) => {
  const [i, setI] = useState(0);
  const order = ['idle', 'gesture', 'idle', 'talk'] as const;
  const frames = order.flatMap((a) => { const [first, n] = sprite.animations[a] as [number, number]; return Array.from({ length: n }, (_, k) => first + k); });
  useEffect(() => { const t = setInterval(() => setI((v) => v + 1), 170); return () => clearInterval(t); }, []);
  const f = frames[i % frames.length] as number;
  const k = 3;
  return <div aria-hidden style={{ width: sprite.w * k, height: sprite.h * k, imageRendering: 'pixelated', background: `url(${asset(`assets/characters/${id}-sprite.png`)}) -${(f % 8) * sprite.w * k}px -${Math.floor(f / 8) * sprite.h * k}px / ${sprite.w * 8 * k}px auto` }} />;
};

export const Collection = () => {
  const [id, setId] = useState<CharacterId>('regente');
  const { totals: t, unlocked } = useProgress();
  const c = CHARACTERS[id];
  const stats = [[S.collection.played, t.played], [S.collection.wins, t.wins], [S.collection.losses, t.losses], [S.collection.bluffs, t.bluffsSucceeded], [S.collection.caught, t.bluffsCaught], [S.collection.right, t.challengesWon], [S.collection.kills, t.eliminations], [S.collection.coins, t.coinsEarned]] as const;
  return (
    <main className="absolute inset-0 overflow-y-auto bg-[#05040ad0] p-3" data-alvo>
      <div className="painel mx-auto max-w-[76rem]">
        <div className="flex items-center justify-between"><h1 className="font-titulo text-5xl text-ouro">{S.collection.title}</h1><Button onClick={() => useSession.getState().go(useSession.getState().room ? 'sala' : 'menu')}>{S.menu.back}</Button></div>
        <div className="mt-2 flex flex-wrap gap-1">{CHARACTER_IDS.map((k) => <Button key={k} tone={k === id ? 'ouro' : 'pedra'} className="flex items-center gap-2" onClick={() => setId(k)}><Icon name={k} />{CHARACTERS[k].title}</Button>)}</div>
        <section className="mt-4 grid gap-6 md:grid-cols-[auto_auto_1fr]" key={id}>
          <div className="surgir"><Card character={id} scale={2} /></div>
          <Gesture id={id} />
          <div className="surgir min-w-0">
            <h2 className="font-titulo text-5xl" style={{ color: c.accent }}>{c.name}</h2>
            <p className="text-pedra">{c.faction}. {c.personality}</p>
            <p className="mt-2 text-xl italic text-[#ffe0a0]">“{c.quote}”</p>
            <p className="mt-2 max-w-[60ch] text-lg leading-snug">{c.bio}</p>
            <p className="mt-3"><strong className="text-ouro">{S.collection.ability}: {c.actionName}.</strong> {c.actionText}</p>
            <p><strong className="text-ouro">{S.collection.passive}: {c.passiveName}.</strong> {c.passiveText}</p>
            <div className="pergaminho mt-3 max-w-[60ch]"><small>{S.collection.document}: {c.document.title}</small><p className="text-lg leading-snug">{c.document.text}</p></div>
          </div>
        </section>
        <section className="mt-6 grid gap-6 md:grid-cols-2">
          <div><h2 className="text-2xl text-ouro">{S.collection.stats}</h2><dl className="mt-1 grid grid-cols-2 gap-x-6">{stats.map(([k, v]) => <div key={k} className="flex justify-between border-b border-[#33293a] py-0.5"><dt>{k}</dt><dd className="tabular-nums text-ouro">{v}</dd></div>)}</dl><p className="mt-1 text-sm text-pedra">{S.collection.localNote}</p></div>
          <div><h2 className="text-2xl text-ouro">{S.collection.achievements}</h2><ul className="mt-1 flex flex-col gap-1">{ACHIEVEMENTS.map((a) => { const has = unlocked.includes(a.id); return <li key={a.id} className={`px-2 py-1 ${has ? 'bg-[#2a2212]' : 'bg-[#191722] text-pedra'}`} title={has ? undefined : S.collection.locked}><strong className={has ? 'text-ouro' : ''}>{a.name}</strong>: {a.text}</li>; })}</ul></div>
        </section>
      </div>
    </main>
  );
};
