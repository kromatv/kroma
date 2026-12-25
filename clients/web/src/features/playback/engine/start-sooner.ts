import { CUSHION_SEC } from '@kromatv/core';

const STARTED_SEC = 0.75;

/** The slice of a Shaka player `startSooner` drives. */
export interface ShakaCushioned {
  configure(config: Record<string, unknown>): boolean;
  isBuffering(): boolean;
  addEventListener(type: 'buffering', listener: () => void): void;
}

const cushion = (seconds: number) => ({ streaming: { rebufferingGoal: seconds } });

/** Starts the film once `startable` settles rather than once a whole cushion is
 * in, and asks for the cushion again from then on. Shaka waits for that whole
 * cushion as soon as less than half a second is left, so the film starts with
 * more than it plays before Shaka looks again. */
export function startSooner(
  player: ShakaCushioned,
  startable: Promise<void>,
  stale: () => boolean,
): void {
  startable.then(
    () => !stale() && player.configure(cushion(STARTED_SEC)),
    () => undefined,
  );
  player.addEventListener('buffering', () => {
    if (!stale() && !player.isBuffering()) {
      player.configure(cushion(CUSHION_SEC));
    }
  });
}
