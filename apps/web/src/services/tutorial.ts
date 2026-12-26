import { applyCommand, awaitedPlayers, createGame, eventsFor, RuleError, viewFor, type GameState } from '@conspiracao/game-engine';
import { CHARACTER_IDS, DEFAULT_SETTINGS, type CharacterId, type EventEnvelope, type GameCommand } from '@conspiracao/shared';
import { useGame, type GameDriver } from '../stores/game';
import { usePreferences } from '../stores/preferences';
import { useSession } from '../stores/session';
import { audio } from './audio';
import { presenter } from './presenter';

/**
 * Partida guiada: roda o MESMO motor de regras, só que no navegador, com baralho arrumado
 * e dois personagens que seguem um roteiro. Não existe no multiplayer.
 */
const ME = 'voce';
const HANDS: [string, string, CharacterId, [CharacterId, CharacterId]][] = [
  [ME, 'Você', 'diplomata', ['regente', 'espia']],
  ['lucien', 'Lucien', 'mercador', ['mercador', 'inquisidor']],
  ['garron', 'Garron', 'marechal', ['marechal', 'oracula']],
];

type Beat =
  | { say: string }
  /** Espera a pessoa fazer a jogada pedida. */
  | { say: string; expect: (c: GameCommand) => boolean; hint: string }
  | { bot: string; play: GameCommand }
  /** Pula o trecho se a condição não valer mais. */
  | { when: (s: GameState) => boolean; beats: Beat[] };

const action = (name: string, targetId?: string) => (c: GameCommand) => c.type === 'action' && c.action === name && (!targetId || c.targetId === targetId);
const alive = (s: GameState, id: string) => s.players.find((p) => p.id === id)?.alive === true;

const SCRIPT: Beat[] = [
  { say: 'Bem-vindo ao Conselho.\n\nAs duas cartas embaixo são suas identidades secretas. Só você as vê. Cada uma é uma influência: quem perde as duas está fora.' },
  { say: 'Você é o Regente e a Espiã. O Regente cobra impostos: anuncie Tributação e receba 3 moedas.', expect: action('tributacao'), hint: 'Escolha Tributação, na linha das identidades.' },
  { say: 'Ninguém duvidou, e você recebeu as moedas. Repare: o jogo nunca diz à mesa se era verdade.' },
  { bot: 'lucien', play: { type: 'action', action: 'confisco', targetId: ME } },
  { say: 'Lucien diz ser o Marechal e quer 2 das suas moedas.\n\nSe você contestar e ele estiver mentindo, ele perde uma influência. Se for verdade, quem perde é você. Desta vez, confie em mim: conteste.', expect: (c) => c.type === 'challenge', hint: 'Escolha Contestar.' },
  { bot: 'lucien', play: { type: 'lose', slot: 1 } },
  { say: 'Mentira descoberta. Lucien virou uma carta para cima e só tem mais uma influência. As cartas perdidas ficam à vista: use-as para calcular o que ainda pode estar na mão dos outros.' },
  { bot: 'garron', play: { type: 'action', action: 'assistencia' } },
  { say: 'Garron pediu Assistência. É uma ação pública, então não dá para contestar, mas o Regente pode bloquear. E você tem o Regente.', expect: (c) => c.type === 'block' && c.character === 'regente', hint: 'Escolha Bloquear como Regente.' },
  { bot: 'garron', play: { type: 'challenge' } },
  { bot: 'garron', play: { type: 'lose', slot: 1 } },
  { say: 'Garron duvidou de você e errou: ele perdeu uma influência.\n\nSua carta provada voltou ao baralho e você comprou outra no lugar. Assim ninguém sabe o que você tem agora.' },
  { say: 'Agora use a Espiã para olhar a carta que restou a Lucien.', expect: action('investigacao', 'lucien'), hint: 'Escolha Investigação e depois Lucien.' },
  { say: 'O resultado é só seu e fica guardado na aba Segredos. Cada descoberta também rende 1 moeda.' },
  { bot: 'lucien', play: { type: 'action', action: 'renda' } },
  { bot: 'garron', play: { type: 'action', action: 'renda' } },
  { say: 'Hora de mentir. Você pode anunciar qualquer identidade, mesmo sem ter a carta. Os botões mostram quando é blefe.\n\nDiga ser o Mercador e use Comércio.', expect: action('comercio'), hint: 'Escolha Comércio e depois Só comerciar.' },
  { say: 'Passou! Um blefe só é mentira se alguém tiver coragem de contestar.' },
  { bot: 'lucien', play: { type: 'action', action: 'renda' } },
  { bot: 'garron', play: { type: 'action', action: 'assassinato', targetId: ME } },
  { say: 'Garron pagou 3 moedas para assassinar você. Ele diz ser o Assassino.\n\nVocê pode contestar agora ou continuar e bloquear em seguida, dizendo ser o Assassino ou o Diplomata. A escolha é sua.', expect: (c) => c.type === 'challenge' || c.type === 'pass', hint: 'Escolha Contestar ou Continuar.' },
  { when: (s) => s.phase.kind === 'block', beats: [{ say: 'Agora o bloqueio. Permitir custa uma influência. Bloquear pode ser um blefe, mas costuma funcionar.', expect: (c) => c.type === 'block' || c.type === 'pass', hint: 'Escolha um bloqueio ou Permitir.' }] },
  { when: (s) => s.phase.kind === 'lose' && s.phase.playerId === ME, beats: [{ say: 'O golpe acertou. Escolha qual influência perder.', expect: (c) => c.type === 'lose', hint: 'Escolha uma das cartas.' }] },
  { say: 'Você tem moedas para o Golpe de Estado. Ele custa 7 e ninguém pode contestar nem bloquear. Com 10 moedas ele é obrigatório.\n\nDerrube Lucien.', expect: action('golpe', 'lucien'), hint: 'Escolha Golpe de Estado e depois Lucien.' },
  { say: 'Lucien está fora do Conselho.\n\nVocê já sabe tudo o que precisa: declarar, duvidar, bloquear e derrubar. O resto é olhar nos olhos dos seus amigos e mentir bem.' },
];

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

class Tutorial implements GameDriver {
  readonly tutorial = true;
  private state: GameState;
  private readonly beats: Beat[] = [...SCRIPT];
  private expecting: Extract<Beat, { expect: unknown }> | null = null;
  private stopped = false;

  constructor() {
    const dealt = HANDS.flatMap((h) => h[3]);
    const rest = CHARACTER_IDS.flatMap((c) => Array<CharacterId>(3).fill(c));
    for (const c of dealt) rest.splice(rest.indexOf(c), 1);
    const first = createGame({
      players: HANDS.map(([id, name, avatar]) => ({ id, name, avatar })),
      mode: 'classico', settings: DEFAULT_SETTINGS.classico, seed: 11, stackedDeck: [...dealt, ...rest], keepOrder: true,
    });
    this.state = first.state;
    this.publish(first.events);
  }

  private publish(events: EventEnvelope[]) {
    presenter.push({ view: viewFor(this.state, ME), events: eventsFor(events, ME), snapshot: false, remainingMs: null, totalMs: null });
  }
  private apply(id: string, command: GameCommand) {
    const r = applyCommand(this.state, id, this.state.seq, command);
    this.state = r.state;
    this.publish(r.events);
  }
  /** Os coadjuvantes deixam passar tudo o que o roteiro não mandar contestar. */
  private passBots() {
    for (let guard = 0; guard < 10; guard++) {
      const { phase } = this.state;
      const next = this.beats[0];
      if (phase.kind !== 'challenge' && phase.kind !== 'block') return;
      if (next && 'bot' in next && phase.waitingFor.includes(next.bot)) return;
      const bot = awaitedPlayers(this.state).find((id) => id !== ME);
      if (!bot) return;
      this.apply(bot, { type: 'pass' });
    }
  }
  private async quiet() {
    while (useGame.getState().busy && !this.stopped) await delay(80);
  }

  async run(): Promise<void> {
    while (!this.stopped) {
      this.passBots();
      await this.quiet();
      if (this.stopped) return;
      const beat = this.beats.shift();
      if (!beat) return this.finish();
      if ('when' in beat) { if (beat.when(this.state)) this.beats.unshift(...beat.beats); continue; }
      if ('bot' in beat) {
        await delay(600);
        if (this.stopped) return;
        if (alive(this.state, beat.bot)) this.apply(beat.bot, beat.play);
        continue;
      }
      if ('expect' in beat) {
        this.expecting = beat;
        useGame.setState({ tutorial: { text: beat.say, canContinue: false, last: false }, continueTutorial: null });
        return;
      }
      await new Promise<void>((resolve) => useGame.setState({ tutorial: { text: beat.say, canContinue: true, last: this.beats.length === 0 }, continueTutorial: resolve }));
      useGame.setState({ tutorial: null, continueTutorial: null });
    }
  }

  async send(_seq: number, command: GameCommand) {
    const beat = this.expecting;
    if (!beat) return { ok: false as const, error: 'Leia o pergaminho e continue.' };
    if (!beat.expect(command)) return { ok: false as const, error: beat.hint };
    try {
      this.apply(ME, command);
    } catch (error) {
      return { ok: false as const, error: error instanceof RuleError ? error.message : 'Jogada inválida.' };
    }
    this.expecting = null;
    useGame.setState({ tutorial: null });
    void this.run();
    return { ok: true as const, data: null };
  }

  private finish() {
    usePreferences.getState().set({ tutorialDone: true });
    this.leave();
  }
  leave() {
    this.stopped = true;
    presenter.reset();
    useGame.setState({ driver: null, tutorial: null, continueTutorial: null });
    audio.music('menu');
    useSession.getState().go('menu');
  }
}

export const startTutorial = () => {
  presenter.reset();
  const tutorial = new Tutorial();
  useGame.setState({ driver: tutorial });
  useSession.getState().go('partida');
  void tutorial.run();
};
