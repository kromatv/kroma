const FEWEST_LINES = 8;

interface FeedSeason {
  number: number;
}

/** Where a list of episodes that goes on from season to season stands. */
export interface SeasonFeed<S> {
  /** The number of the season it begins with, or none for the first. */
  opensOn: number | null | undefined;
  /** How often the reader came to its end, and once for its start. */
  turns: number;
  /** How many lines a season takes. */
  linesOf: (season: S) => number;
}

/** The seasons such a list has drawn: from the one it begins with, one more each turn, short ones
 *  together. */
export function seasonsDrawn<S extends FeedSeason>(
  seasons: readonly S[],
  { opensOn, turns, linesOf }: SeasonFeed<S>,
): readonly S[] {
  const first = seasons.findIndex(({ number }) => number === opensOn);
  let turn = 1;
  let lines = 0;
  return seasons.slice(Math.max(0, first)).filter((season) => {
    if (lines >= FEWEST_LINES) {
      turn += 1;
      lines = 0;
    }
    lines += linesOf(season);
    return turn <= turns;
  });
}
