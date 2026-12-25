const SOON_SEC = 2;
const SOON_FOR = 5;
const AS_IT_SAYS_ITSELF = -1;

/** The slice of a Shaka player `lookAhead` drives. */
export interface ShakaTold {
  configure(config: Record<string, unknown>): boolean;
  addEventListener(type: 'segmentappended' | 'manifestupdated', listener: () => void): void;
}

/** Has Shaka ask what follows the beginning of a film as soon as the first piece of
 * it is in, and again every `SOON_SEC` while the server is still writing the first
 * minute. Left to itself, Shaka asks for the list no sooner than its last entry
 * takes to play, and by then what it listed is long in. Not before that piece: Shaka
 * reads it to know the film, and forgets it when the list changes. */
export function lookAhead(player: ShakaTold, stale: () => boolean): void {
  const askEvery = (updatePeriod: number) => {
    if (!stale()) {
      player.configure({ manifest: { updatePeriod } });
    }
  };
  player.addEventListener(
    'segmentappended',
    onTheNth(1, () => askEvery(SOON_SEC)),
  );
  player.addEventListener(
    'manifestupdated',
    onTheNth(SOON_FOR, () => askEvery(AS_IT_SAYS_ITSELF)),
  );
}

function onTheNth(nth: number, then: () => void): () => void {
  let times = 0;
  return () => {
    times += 1;
    if (times === nth) {
      then();
    }
  };
}
