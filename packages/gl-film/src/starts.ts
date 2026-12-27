import { AppState } from 'react-native';

/** Starts in a row that a film may not live through, before the app goes without it. */
const MOST = 2;

/** Keeps a number on the disk, for this build of the app alone. */
export interface KeptStarts {
  lostStarts: () => number;
  /** Kept at once, but for 0: that one waits until the app has gone on for two seconds. */
  setLostStarts: (lost: number) => void;
}

export interface Starts {
  /** False on a device that the film ended the app of, twice in a row. */
  mayPlay: boolean;
  /** Counts this start as lost until the film is taken down, which the function it gives says. */
  begin: () => () => void;
}

function lostIn(kept: KeptStarts): number {
  try {
    return kept.lostStarts();
  } catch {
    return MOST;
  }
}

/**
 * Counts the starts that a film did not live through. A graphics driver that fails on a film ends the
 * whole app, at every start, before anyone can do something about it. A start that somebody left
 * is not one of them.
 */
export function startsOf(kept: KeptStarts): Starts {
  const lost = lostIn(kept);
  let films = 0;
  const lose = () => kept.setLostStarts(lost + 1);
  const live = () => kept.setLostStarts(0);
  const begin = () => {
    films += 1;
    lose();
    const watch = AppState.addEventListener('change', (state) =>
      state === 'active' ? lose() : live(),
    );
    return () => {
      watch.remove();
      films -= 1;
      if (films === 0) {
        live();
      }
    };
  };
  return { mayPlay: lost < MOST, begin };
}
