import { ACTIONS, ACTION_TYPES, BLOCKERS, CHARACTERS, CONSPIRACY_CARDS, CONSPIRACY_IDS, EVENT_IDS, REALM_EVENTS, RULES, coins } from '@conspiracao/shared';
import { S } from '../i18n';
import { audio } from '../services/audio';
import { usePreferences } from '../stores/preferences';
import { Button, Icon, Modal } from './ui';

export const SettingsModal = ({ onClose }: { onClose: () => void }) => {
  const p = usePreferences();
  const slider = (label: string, key: 'music' | 'effects' | 'ambience') => (
    <label className="grid grid-cols-[6rem_1fr_3rem] items-center gap-3 text-lg">{label}
      <input type="range" min={0} max={1} step={0.05} value={p[key]} className="accent-ouro" onChange={(e) => p.set({ [key]: Number(e.target.value) })} onPointerUp={() => { if (key === 'effects') audio.play('moeda'); }} />
      <span className="text-right tabular-nums">{Math.round(p[key] * 100)}%</span>
    </label>
  );
  const check = (label: string, key: 'muted' | 'reduceEffects', note?: string) => (
    <label className="flex cursor-pointer items-start gap-3 text-lg"><input type="checkbox" className="mt-1 size-5 accent-ouro" checked={p[key]} onChange={(e) => p.set({ [key]: e.target.checked })} /><span>{label}{note && <small className="block text-pedra">{note}</small>}</span></label>
  );
  return (
    <Modal title={S.settings.title} onClose={onClose}>
      <div className="flex flex-col gap-4">
        {slider(S.settings.music, 'music')}{slider(S.settings.effects, 'effects')}{slider(S.settings.ambience, 'ambience')}
        {check(S.settings.mute, 'muted')}{check(S.settings.reduce, 'reduceEffects', S.settings.reduceText)}
        <div className="text-lg">{S.settings.speed}<div className="mt-1 flex gap-2">{([1, 1.5, 2.5] as const).map((v) => <Button key={v} tone={p.speed === v ? 'ouro' : 'pedra'} onClick={() => p.set({ speed: v })}>{S.settings.speeds[v]}</Button>)}</div></div>
      </div>
    </Modal>
  );
};

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => <section className="mb-5"><h3 className="mb-1 text-2xl text-ouro">{title}</h3>{children}</section>;

export const RulesModal = ({ onClose, advanced }: { onClose: () => void; advanced: boolean }) => (
  <Modal title={S.menu.howTo} onClose={onClose} wide>
    <div className="text-[1.05rem] leading-relaxed">
      <Section title="Objetivo">
        <p>Cada pessoa começa com duas identidades secretas, que são suas influências, e {coins(RULES.startingCoins)}. Quem perde as duas está fora. Vence quem restar.</p>
      </Section>
      <Section title="No seu turno">
        <p>Faça uma ação. As de identidade você anuncia dizendo ser aquele personagem, seja verdade ou não.</p>
        <div className="mt-2 grid gap-1 md:grid-cols-2">
          {ACTION_TYPES.filter((a) => advanced || !ACTIONS[a].advancedOnly).map((a) => {
            const i = ACTIONS[a];
            const b = BLOCKERS[a];
            return <div key={a} className="flex gap-3 border-l-4 border-[#4b3b2a] bg-[#191722] px-3 py-1.5">{i.claim ? <Icon name={i.claim} /> : <span className="w-8 shrink-0" />}<p><strong className="text-marfim">{i.name}</strong>{i.claim && <span className="text-pedra"> · {CHARACTERS[i.claim].title}</span>}<br />{i.text}{b && <small className="block text-[#f0b08a]">Bloqueio: {b.by.map((c) => CHARACTERS[c].title).join(' ou ')}{b.who === 'target' ? ', só pelo alvo' : ''}</small>}</p></div>;
          })}
        </div>
      </Section>
      <Section title="Contestar">
        <p>Quando alguém diz ser um personagem, qualquer pessoa pode duvidar. Se for mentira, quem mentiu perde uma influência e a ação é cancelada. Se for verdade, quem duvidou perde uma influência, a ação continua e a carta provada é trocada por outra do baralho.</p>
      </Section>
      <Section title="Bloquear">
        <p>Bloquear também é declarar uma identidade, então também pode ser blefe e também pode ser contestado. O Diplomata só bloqueia a Assistência de quem tem mais moedas que ele.</p>
      </Section>
      <Section title="Golpe de Estado">
        <p>Custa {coins(RULES.coupCost)}, não pode ser contestado nem bloqueado e é obrigatório para quem começa o turno com {RULES.forcedCoupAt} ou mais.</p>
      </Section>
      {advanced && (
        <>
          <Section title="Pactos e reputação"><p>Nos modos avançados você pode propor um pacto antes da sua ação, com moedas e até mostrando uma carta. Atacar quem confiou em você rompe o acordo e marca você como Traidor. Ser pego blefando deixa você Suspeito, e provar a verdade limpa seu nome aos poucos.</p></Section>
          <Section title="Cartas de conspiração"><p className="mb-2">Você começa com uma, ganha outra ao perder uma influência e compra mais com a ação Tramar. Só uma por turno, até {RULES.maxConspiracyCards} na mão.</p><div className="grid gap-1 md:grid-cols-2">{CONSPIRACY_IDS.map((c) => <div key={c} className="flex items-center gap-3 bg-[#1d1730] px-3 py-1"><Icon name={c} size={48} /><p><strong>{CONSPIRACY_CARDS[c].name}</strong><br />{CONSPIRACY_CARDS[c].text}</p></div>)}</div></Section>
          <Section title="Eventos do reino"><div className="grid gap-1 md:grid-cols-2">{EVENT_IDS.map((e) => <div key={e} className="flex items-center gap-3 bg-[#191722] px-3 py-1"><Icon name={e} size={48} /><p><strong>{REALM_EVENTS[e].name}</strong><br />{REALM_EVENTS[e].effect}</p></div>)}</div></Section>
        </>
      )}
    </div>
  </Modal>
);
