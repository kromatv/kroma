import { STAY } from './nav-stack';
import type { TvRoute } from './router';

const RESTS_MS = 400;
const FRESH_MS = 60_000;

/** `route` with what the server says of its title, so its screen opens whole. */
export type WholeRoute = () => Promise<TvRoute>;

export interface Ahead {
  /** The viewer may open `route` next. It is made once they rest that long,
   *  and so is the last one of the other sort asked for. */
  expect: (route: TvRoute, whole?: WholeRoute) => void;
  /** They went somewhere: nothing asked for before that is made. */
  forget: () => void;
  /** The screen in front, by its key. A new one starts with nothing asked for. */
  front: (key: string) => void;
}

/** What to do with the screens a viewer may open next. */
export interface AheadScreens {
  make: (route: TvRoute) => void;
  /** Gives the screen made for `route` that route instead of the one it has. */
  fill: (route: TvRoute) => void;
}

interface Wanted {
  route: TvRoute;
  whole?: WholeRoute;
}

function maker({ make, fill }: AheadScreens) {
  let ageing: ReturnType<typeof setTimeout> | undefined;
  return ({ route, whole }: Wanted) => {
    make(route);
    const filled = (answer: TvRoute) => {
      fill(answer);
      clearTimeout(ageing);
      ageing = setTimeout(fill, FRESH_MS, route);
    };
    whole?.().then(filled, () => undefined);
  };
}

/** Decides when the screens a viewer may open next are made, and how long what
 *  the server said of them is kept. */
export function createAhead(screens: AheadScreens): Ahead {
  const wanted = new Map<string, Wanted>();
  const makeOne = maker(screens);
  let resting: ReturnType<typeof setTimeout> | undefined;
  let shown: string | undefined;
  const forget = () => {
    clearTimeout(resting);
    wanted.clear();
  };
  const makeAll = () => {
    wanted.forEach((next) => makeOne(next));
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
    expect(route, whole) {
      wanted.set(STAY[route.name], { route, whole });
      clearTimeout(resting);
      resting = setTimeout(makeAll, RESTS_MS);
    },
  };
}
