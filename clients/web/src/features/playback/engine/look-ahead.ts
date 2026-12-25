const ASKED_TOGETHER = 2;

/** The slice of a Shaka player `lookAhead` drives. */
export interface ShakaTold {
  configure(config: Record<string, unknown>): boolean;
  addEventListener(type: 'manifestparsed' | 'manifestupdated', listener: () => void): void;
}

/** Has Shaka ask what follows the beginning of a film as soon as it has read that
 * beginning, rather than once it has been played, and from the answer on ask for
 * each piece while the one before it comes. Shaka loses its place in a list that
 * ends before it has asked for two pieces of it, so it asks for one until then. */
export function lookAhead(player: ShakaTold, stale: () => boolean): void {
  const once = (config: Record<string, unknown>) => {
    let done = false;
    return () => {
      if (!(done || stale())) {
        done = true;
        player.configure(config);
      }
    };
  };
  player.addEventListener('manifestparsed', once({ manifest: { updatePeriod: 0 } }));
  player.addEventListener(
    'manifestupdated',
    once({ streaming: { segmentPrefetchLimit: ASKED_TOGETHER } }),
  );
}
