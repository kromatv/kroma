import { useState } from 'react';

/** The seasons of a series and the one on screen: the first until `choose`
 *  names another by its place, and the last when that place is gone. */
export interface ChosenSeason<S> {
  all: readonly S[];
  chosen: number;
  season: S | undefined;
  choose: (place: number) => void;
}

export function useChosenSeason<S>(all: readonly S[]): ChosenSeason<S> {
  const [chosen, setChosen] = useState(0);
  return { all, chosen, season: all[Math.min(chosen, all.length - 1)], choose: setChosen };
}
