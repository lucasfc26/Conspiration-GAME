import { ACTIONS, eventDuration, type GameEvent, type GameUpdate } from '@conspiracao/shared';
import { stage } from '../game/bridge';
import { nameIn, useGame, type Cinematic } from '../stores/game';
import { usePreferences } from '../stores/preferences';
import { useProgress } from '../stores/progress';
import { audio } from './audio';

/**
 * Encena os eventos do servidor em ordem. A visão da mesa só é atualizada DEPOIS
 * das cenas que a explicam, para que o placar nunca estrague a surpresa.
 */
class Presenter {
  private queue: { update: GameUpdate; at: number }[] = [];
  private running = false;
  /** Invalida cenas em andamento quando a partida é trocada ou abandonada. */
  private generation = 0;
  private skip: (() => void) | null = null;

  push(update: GameUpdate) {
    if (update.snapshot) this.reset();
    this.queue.push({ update, at: performance.now() });
    if (!this.running) void this.run();
  }

  reset() {
    this.generation++;
    this.queue = [];
    this.running = false;
    this.skip?.();
    stage.focus(null);
    useGame.setState({ view: null, log: [], cinematic: null, deadline: null, totalMs: null, sentSeq: null, busy: false });
  }

  /** true se o fim da partida já está na tela ou a caminho dela. */
  reachingEnd() {
    return useGame.getState().view?.phase.kind === 'over' || this.queue.some((q) => q.update.view.phase.kind === 'over') || this.running;
  }

  skipScene() { this.skip?.(); }

  private wait(ms: number) {
    return new Promise<void>((resolve) => {
      const done = () => { clearTimeout(timer); this.skip = null; resolve(); };
      const timer = setTimeout(done, ms);
      this.skip = done;
    });
  }

  private async run() {
    this.running = true;
    const generation = this.generation;
    useGame.setState({ busy: true });
    while (this.queue.length) {
      const item = this.queue[0] as (typeof this.queue)[number];
      const { update } = item;
      if (update.snapshot) {
        useGame.setState({ log: update.events });
      } else {
        // Na primeira atualização a mesa ainda está vazia: mostra os lugares antes da cena de abertura.
        if (!useGame.getState().view) useGame.setState({ view: { ...update.view, phase: { kind: 'turn', seq: -1, playerId: update.view.turnPlayerId } } });
        for (const envelope of update.events) {
          useGame.setState((s) => ({ log: [...s.log, envelope] }));
          const cinematic = this.stageEvent(envelope.event);
          useGame.setState({ cinematic });
          const duration = eventDuration(envelope);
          // Aba escondida ou atraso acumulado: vai direto ao ponto.
          const hurry = document.hidden || this.queue.length > 3;
          if (duration > 0 && !hurry) await this.wait(duration / usePreferences.getState().speed);
          if (generation !== this.generation) return;
        }
      }
      this.queue.shift();
      const over = update.view.phase.kind === 'over';
      useGame.setState({
        view: update.view,
        cinematic: null,
        deadline: update.remainingMs === null ? null : item.at + update.remainingMs,
        totalMs: update.totalMs,
        sentSeq: null,
      });
      stage.focus(null);
      this.score(update);
      if (over && update.view.summary && update.view.meId && !useGame.getState().driver?.tutorial) useProgress.getState().record(update.view.summary, update.view.meId);
    }
    this.running = false;
    useGame.setState({ busy: false });
  }

  /** Trilha conforme o momento da mesa. */
  private score({ view }: GameUpdate) {
    const { phase } = view;
    const tense = phase.kind === 'challenge' || phase.kind === 'lose' || (phase.kind === 'block' && view.current?.action === 'assassinato');
    audio.music(tense ? 'tensao' : 'partida', tense ? 0.7 : 2);
    if (phase.kind === 'turn' && phase.playerId === view.meId) audio.play('sino', 0.6);
  }

  private stageEvent(e: GameEvent): Cinematic | null {
    const name = nameIn(useGame.getState().view);
    switch (e.type) {
      case 'game_started':
        audio.play('porta'); audio.play('embaralhar', 0.8);
        return { kind: 'inicio' };
      case 'turn_started':
        return null;
      case 'action_declared':
        stage.anim(e.playerId, e.action === 'golpe' || e.action === 'assassinato' ? 'accuse' : 'talk');
        audio.play(e.action === 'golpe' ? 'espada' : e.action === 'assassinato' ? 'adaga' : e.action === 'troca' ? 'embaralhar' : e.action === 'alianca' ? 'pergaminho' : 'confirmar', 0.8);
        return e.claim ? null : { kind: 'faixa', text: `${name(e.playerId)}: ${ACTIONS[e.action].name}${e.targetId ? ` contra ${name(e.targetId)}` : ''}`, tone: e.action === 'golpe' ? 'vinho' : 'ouro' };
      case 'challenged':
        stage.focus([e.challengerId, e.claimantId]);
        stage.anim(e.challengerId, 'accuse');
        stage.shake(1);
        audio.duck(4); audio.play('soco'); audio.play('acusacao');
        return { kind: 'acusacao', challengerId: e.challengerId, claimantId: e.claimantId, character: e.character };
      case 'proof':
        stage.anim(e.claimantId, e.success ? 'reveal' : 'defeat');
        stage.flash(e.success ? 0xd5a84b : 0x8f2733, 0.3);
        // O carimbo de verdade ou mentira cai quase um segundo depois da carta.
        audio.play('revelacao', 0.7); audio.play(e.success ? 'verdade' : 'mentira', 1, 0.95 / usePreferences.getState().speed);
        return { kind: 'prova', claimantId: e.claimantId, character: e.character, success: e.success };
      case 'block_declared':
        stage.anim(e.playerId, 'accuse');
        audio.play('soco', 0.7);
        return null;
      case 'action_blocked':
        audio.play('espada', 0.5);
        return { kind: 'faixa', text: `${name(e.blockerId)} bloqueou ${name(e.actorId)}`, tone: 'ouro' };
      case 'action_cancelled':
        return { kind: 'faixa', text: e.reason === 'suborno' ? 'Suborno: ação cancelada' : 'A ação foi cancelada', tone: 'vinho' };
      case 'coins':
        if (e.delta > 0 && e.otherId === undefined) stage.coins(null, e.playerId, e.delta);
        else if (e.delta < 0) stage.coins(e.playerId, e.otherId ?? null, -e.delta);
        if (e.delta !== 0 && !(e.delta > 0 && e.otherId)) audio.play('moeda', 0.7);
        return null;
      case 'influence_lost':
        stage.focus([e.playerId]);
        stage.anim(e.playerId, 'defeat');
        stage.flash(0x8f2733, 0.35); stage.shake(e.reason === 'assassinato' ? 1.6 : 0.8);
        audio.duck(3); audio.play(e.reason === 'assassinato' ? 'assassinato' : 'revelacao');
        return { kind: 'perda', playerId: e.playerId, character: e.character };
      case 'eliminated':
        stage.focus([e.playerId]);
        audio.play('eliminacao');
        return { kind: 'eliminado', playerId: e.playerId };
      case 'interrogated':
        stage.anim(e.targetId, 'reveal');
        audio.play('revelacao', 0.8);
        return { kind: 'mostra', playerId: e.targetId, character: e.character };
      case 'investigated':
        stage.anim(e.playerId, 'gesture');
        audio.play('pergaminho');
        return { kind: 'faixa', text: `${name(e.playerId)} descobriu algo sobre ${name(e.targetId)}`, tone: 'ouro' };
      case 'exchanged':
        audio.play('embaralhar');
        return { kind: 'faixa', text: `${name(e.playerId)} trocou de identidade`, tone: 'ouro' };
      case 'proposal':
        stage.anim(e.fromId, 'talk');
        audio.play('pergaminho');
        return null;
      case 'proposal_refused':
        return { kind: 'faixa', text: `${name(e.toId)} recusou`, tone: 'vinho' };
      case 'pact_formed':
        stage.anim(e.aId, 'cheer'); stage.anim(e.bId, 'cheer');
        audio.play('pacto');
        return { kind: 'faixa', text: `${name(e.aId)} e ${name(e.bId)}: ${e.kind === 'alianca' ? 'aliança firmada' : 'pacto firmado'}`, tone: 'ouro' };
      case 'pact_broken':
        stage.shake(1.2); audio.play('adaga');
        return { kind: 'faixa', text: `${name(e.byId)} traiu ${name(e.otherId)}!`, tone: 'vinho' };
      case 'realm_event':
        audio.play('sino');
        return { kind: 'evento', event: e.event };
      case 'conspiracy_played':
        audio.play('carta');
        return { kind: 'conspiracao', playerId: e.playerId, card: e.card, targetId: e.targetId };
      case 'conspiracy_drawn':
        audio.play('carta', 0.6);
        return null;
      case 'game_over':
        stage.anim(e.winnerId, 'cheer');
        audio.play('vitoria');
        return null;
      default:
        return null;
    }
  }
}

export const presenter = new Presenter();
