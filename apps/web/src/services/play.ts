import type { GameCommand } from '@conspiracao/shared';
import { useGame } from '../stores/game';
import { useSession } from '../stores/session';

/** Envia uma jogada para a fase que está na tela. */
export const play = async (command: GameCommand): Promise<boolean> => {
  const { driver, view, sentSeq } = useGame.getState();
  if (!driver || !view || sentSeq === view.phase.seq) return false;
  const { seq } = view.phase;
  useGame.setState({ sentSeq: seq });
  const r = await driver.send(seq, command);
  if (!r.ok) {
    useSession.getState().notify(r.error);
    useGame.setState((s) => (s.sentSeq === seq ? { sentSeq: null } : s));
  }
  return r.ok;
};
