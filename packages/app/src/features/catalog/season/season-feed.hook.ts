import { seasonsDrawn } from '@kromatv/core';
import { startTransition, useState } from 'react';

interface FeedOptions<S> {
  /** The number of the season it begins with until the viewer picks one, or its first. */
  opensOn: number | null | undefined;
  /** How many lines a season takes. */
  linesOf: (season: S) => number;
}

/** A series' episodes as one list that goes on from season to season. */
export interface SeasonFeed<S> {
  /** The seasons drawn so far, in order. */
  drawn: readonly S[];
  /** Whether its last season is drawn. */
  isWhole: boolean;
  /** Draws the season that follows. */
  goOn: () => void;
  /** Begins the list again with the season of that number. */
  pick: (number: number) => void;
}

/** Draws `seasons` one after the other, each as the viewer comes near the end of those before it. */
export function useSeasonFeed<S extends { number: number }>(
  seasons: readonly S[],
  { opensOn, linesOf }: FeedOptions<S>,
): SeasonFeed<S> {
  const [picked, setPicked] = useState<number | null>(null);
  const [turns, setTurns] = useState(1);
  const drawn = seasonsDrawn(seasons, { opensOn: picked ?? opensOn, turns, linesOf });
  const first = drawn[0]?.number ?? null;

  return {
    drawn,
    isWhole: drawn.at(-1) === seasons.at(-1),
    goOn: () =>
      startTransition(() => {
        setPicked(first);
        setTurns(turns + 1);
      }),
    pick: (number) => {
      setPicked(number);
      setTurns(1);
    },
  };
}
