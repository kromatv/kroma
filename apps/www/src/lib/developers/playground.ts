import type { FilmId } from '#site/lib/developers/films';

export type View = 'menu' | 'page' | 'row' | 'settings' | 'notice';

export interface Call {
  method: 'GET' | 'POST' | 'DELETE';
  path: string;
}

export interface Picked {
  film: FilmId;
  among: number;
}

/** What the module on the page holds, and the last thing it was asked. */
export interface Playground {
  view: View;
  film: FilmId;
  kept: readonly FilmId[];
  minutes: number;
  picked?: Picked;
  last?: Call;
  /** How many times it was asked something, so the same call twice is seen twice. */
  asked: number;
}

export type Move =
  | { type: 'open'; view: View }
  | { type: 'look'; film: FilmId }
  | { type: 'keep' }
  | { type: 'remove'; film: FilmId }
  | { type: 'pick' }
  | { type: 'allow'; minutes: number };

export const MINUTES = { least: 5, most: 20, step: 5 } as const;

export const START: Playground = {
  view: 'menu',
  film: 'cosmos-laundromat',
  kept: ['sintel', 'spring'],
  minutes: 10,
  asked: 0,
};

const FIRST_CALL: Partial<Record<View, Call>> = {
  page: { method: 'GET', path: '/kept' },
  row: { method: 'POST', path: '/_port/home-row/rows' },
};

function ask(state: Playground, last: Call): Playground {
  return { ...state, last, asked: state.asked + 1 };
}

function open(state: Playground, view: View): Playground {
  const call = FIRST_CALL[view];
  const shown = { ...state, view };
  return call ? ask(shown, call) : { ...shown, last: undefined };
}

function pick(state: Playground): Playground {
  const film = state.kept[state.asked % state.kept.length];
  const asked = ask(state, { method: 'POST', path: '/pick' });
  if (!film) {
    return asked;
  }
  return { ...asked, view: 'notice', picked: { film, among: state.kept.length } };
}

function within(minutes: number): number {
  return Math.min(MINUTES.most, Math.max(MINUTES.least, minutes));
}

/** What the module on the page holds after a reader's move. */
export function play(state: Playground, move: Move): Playground {
  switch (move.type) {
    case 'open':
      return open(state, move.view);
    case 'look':
      return { ...state, film: move.film, last: undefined };
    case 'keep': {
      const kept = [...new Set([...state.kept, state.film])];
      return ask({ ...state, kept }, { method: 'POST', path: '/keep' });
    }
    case 'remove': {
      const kept = state.kept.filter((film) => film !== move.film);
      return ask({ ...state, kept }, { method: 'DELETE', path: `/kept/${move.film}` });
    }
    case 'pick':
      return pick(state);
    default:
      return { ...state, minutes: within(move.minutes), last: undefined };
  }
}
