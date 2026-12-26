import {
  applyCommand, applyDefault, applyTimeout, awaitedPlayers, createGame, eventsFor, forfeit, viewFor,
  type CreateGameInput, type GameState, type StepResult,
} from '@conspiracao/game-engine';
import { eventDuration, type EventEnvelope, type GameCommand, type GameUpdate, type PlayerId } from '@conspiracao/shared';

export interface RunnerHooks {
  send(playerId: PlayerId, update: GameUpdate): void;
  /** Chamado uma única vez, quando a partida termina. */
  finished(state: GameState, publicEvents: EventEnvelope[]): void;
  /** Falha inesperada numa jogada automática. */
  failed(error: unknown): void;
}

/** Ritmo das jogadas automáticas de quem passou do tempo de tolerância. */
const ABSENT_DELAY_MS = 1200;

/**
 * Conduz UMA partida: guarda o estado secreto, controla os prazos e entrega a cada
 * jogador apenas a visão dele. Não conhece sockets nem salas.
 */
export class GameRunner {
  private state: GameState;
  private readonly history: EventEnvelope[] = [];
  private readonly connected: Set<PlayerId>;
  /** Jogadores fora além da tolerância: o servidor responde por eles. */
  private readonly absent = new Set<PlayerId>();
  private phaseTimer: NodeJS.Timeout | null = null;
  private absentTimer: NodeJS.Timeout | null = null;
  private deadline: number | null = null;
  private totalMs: number | null = null;
  private done = false;

  constructor(input: CreateGameInput, private readonly hooks: RunnerHooks) {
    this.connected = new Set(input.players.map((p) => p.id));
    const first = createGame(input);
    this.state = first.state;
    this.history.push(...first.events);
    this.schedule(this.sceneTime(first.events));
    this.broadcast(first.events);
  }

  get finished() { return this.done; }
  get round() { return this.state.round; }
  isPlayer(id: PlayerId) { return this.state.players.some((p) => p.id === id); }

  command(playerId: PlayerId, seq: number, command: GameCommand) {
    this.commit(applyCommand(this.state, playerId, seq, command));
  }

  forfeit(playerId: PlayerId) {
    if (this.done || !this.isPlayer(playerId)) return;
    this.connected.delete(playerId);
    this.commit(forfeit(this.state, playerId));
  }

  snapshot(playerId: PlayerId): GameUpdate {
    return { ...this.updateFor(playerId, this.history), snapshot: true };
  }

  playerConnected(playerId: PlayerId) {
    const wasPaused = this.connected.size === 0;
    this.connected.add(playerId);
    this.absent.delete(playerId);
    if (wasPaused) this.schedule(0);
  }

  playerDisconnected(playerId: PlayerId) {
    this.connected.delete(playerId);
    // Sem ninguém na mesa a partida espera: não faz sentido jogar sozinha.
    if (this.connected.size === 0) this.clearTimers();
  }

  /** O tempo de tolerância acabou. */
  playerAbsent(playerId: PlayerId) {
    if (this.connected.has(playerId)) return;
    this.absent.add(playerId);
    this.scheduleAbsent(0);
  }

  dispose() {
    this.done = true;
    this.clearTimers();
  }

  private commit({ state, events }: StepResult) {
    const changedPhase = state.seq !== this.state.seq;
    this.state = state;
    this.history.push(...events);
    if (state.phase.kind === 'over') {
      this.done = true;
      this.clearTimers();
      this.deadline = null;
      this.totalMs = null;
    } else {
      const scene = this.sceneTime(events);
      if (changedPhase) this.schedule(scene);
      else this.scheduleAbsent(scene);
    }
    this.broadcast(events);
    if (this.done) this.hooks.finished(state, this.history.filter((e) => e.to === undefined));
  }

  /** Jogadas disparadas por relógio: um erro aqui não pode derrubar o processo e as outras salas. */
  private auto(play: () => StepResult) {
    try {
      this.commit(play());
    } catch (error) {
      this.hooks.failed(error);
    }
  }

  private sceneTime(events: EventEnvelope[]) {
    return events.filter((e) => e.to === undefined).reduce((sum, e) => sum + eventDuration(e), 0);
  }

  private clearTimers() {
    if (this.phaseTimer) clearTimeout(this.phaseTimer);
    if (this.absentTimer) clearTimeout(this.absentTimer);
    this.phaseTimer = this.absentTimer = null;
  }

  private schedule(sceneMs: number) {
    this.clearTimers();
    if (this.done) return;
    const { settings, phase } = this.state;
    this.totalMs = (phase.kind === 'turn' ? settings.turnSeconds : settings.responseSeconds) * 1000;
    this.deadline = Date.now() + sceneMs + this.totalMs;
    if (this.connected.size === 0) return;
    this.phaseTimer = setTimeout(() => this.auto(() => applyTimeout(this.state)), sceneMs + this.totalMs);
    this.scheduleAbsent(sceneMs);
  }

  private scheduleAbsent(sceneMs: number) {
    if (this.absentTimer) clearTimeout(this.absentTimer);
    this.absentTimer = null;
    if (this.done || this.connected.size === 0) return;
    const id = awaitedPlayers(this.state).find((x) => this.absent.has(x));
    if (!id) return;
    this.absentTimer = setTimeout(() => {
      if (this.absent.has(id)) this.auto(() => applyDefault(this.state, id));
      else this.scheduleAbsent(0);
    }, sceneMs + ABSENT_DELAY_MS);
  }

  private updateFor(playerId: PlayerId, events: EventEnvelope[]): GameUpdate {
    return {
      view: viewFor(this.state, playerId),
      events: eventsFor(events, playerId),
      snapshot: false,
      remainingMs: this.deadline === null ? null : Math.max(0, this.deadline - Date.now()),
      totalMs: this.totalMs,
    };
  }

  private broadcast(events: EventEnvelope[]) {
    for (const p of this.state.players) if (this.connected.has(p.id)) this.hooks.send(p.id, this.updateFor(p.id, events));
  }
}
