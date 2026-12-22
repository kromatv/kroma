import { useEffect } from 'react';
import type { RoomSession } from '../../together';

/** What a player now does: play or pause. */
export type PlayerToggle = 'play' | 'pause';

/** A player in a room that tells, until the function `onToggle` returns is
 *  called, of each play or pause made on it without its controls, and whether
 *  it is `away`, out of anyone's sight. */
export interface ToggledPlayer {
  player: { onToggle: (listener: (now: PlayerToggle) => void) => () => void };
  away: boolean;
}

/** Asks the room of `session` for each play or pause made on a player without
 *  its controls, but while it is away, where the system pauses it on its own.
 *  Nothing without a session. */
export function useOutsideToggles(
  session: RoomSession | null,
  { player, away }: ToggledPlayer,
): void {
  useEffect(() => {
    if (!session || away) {
      return undefined;
    }
    return player.onToggle((now) => {
      if (now === 'pause') {
        session.pause();
      } else {
        session.play();
      }
    });
  }, [session, player, away]);
}
