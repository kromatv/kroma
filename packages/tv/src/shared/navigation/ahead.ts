import { STAY } from './nav-stack';
import type { TvRoute } from './router';

const RESTS_MS = 400;

export interface Ahead {
  /** The viewer may open `route` next. It is made once they rest that long,
   *  and so is the last one of the other sort asked for. */
  expect: (route: TvRoute) => void;
  /** They went somewhere: nothing asked for before that is made. */
  forget: () => void;
  /** The screen in front, by its key. A new one starts with nothing asked for. */
  front: (key: string) => void;
}

/** Decides when the screens a viewer may open next are made. */
export function createAhead(make: (route: TvRoute) => void): Ahead {
  const wanted = new Map<string, TvRoute>();
  let resting: ReturnType<typeof setTimeout> | undefined;
  let shown: string | undefined;
  const forget = () => {
    clearTimeout(resting);
    wanted.clear();
  };
  const makeAll = () => {
    wanted.forEach((route) => make(route));
    wanted.clear();
  };
  return {
    forget,
    front(key) {
      if (key !== shown) {
        shown = key;
        forget();
      }
    },
    expect(route) {
      wanted.set(STAY[route.name], route);
      clearTimeout(resting);
      resting = setTimeout(makeAll, RESTS_MS);
    },
  };
}
