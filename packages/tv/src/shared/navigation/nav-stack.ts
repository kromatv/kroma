import { playingKey } from '#tv/shared/playback/playing';
import type { RouteName, TvRoute } from './router';

/** One screen of the history. Its `key` names the instance that draws it. */
export interface StackEntry {
  readonly key: string;
  readonly route: TvRoute;
  readonly depth: number;
  /** Whether it has been on screen, so there is a place in it to go back to. */
  readonly seen: boolean;
}

export interface NavStack {
  readonly behind: readonly StackEntry[];
  readonly top: StackEntry;
  /** Screens made before anyone opens them: a section and a title at most. */
  readonly ahead: readonly StackEntry[];
  /** How many entries this stack has made, which is what keys the next one. */
  readonly made: number;
}

const HOME: TvRoute = { name: 'home', params: undefined };

type Stay = 'always' | 'recent' | 'never';

/** How long the screen of a route is kept once another covers it. */
export const STAY: Record<RouteName, Stay> = {
  home: 'always',
  grid: 'always',
  genres: 'always',
  genre: 'always',
  search: 'always',
  profileMenu: 'always',
  person: 'recent',
  movie: 'recent',
  show: 'recent',
  discover: 'recent',
  releases: 'recent',
  connect: 'never',
  profiles: 'never',
  addProfile: 'never',
  quick: 'never',
  unowned: 'never',
  deviceSettings: 'never',
  pin: 'never',
  addKids: 'never',
  player: 'never',
  trailer: 'never',
  report: 'never',
  reading: 'never',
};

const RECENT = 3;

// Two routes can replace their own subject without changing name: an "up next"
// swap, a suggestion opened from a film's page. Keyed by name alone they would
// reconcile in place, keeping the previous engine and leaving the ring on a card
// that has just unmounted; keyed by the subject they remount.
function subjectKey(route: TvRoute): string {
  if (route.name === 'player') {
    return playingKey(route.params);
  }
  if (route.name === 'movie') {
    return `movie:${route.params.item.id}`;
  }
  if (route.name === 'discover') {
    return `discover:${route.params.entry.tmdbId}`;
  }
  return route.name;
}

function pageKey(route: TvRoute): string {
  if (route.name === 'show') {
    return `show:${route.params.show.id}`;
  }
  return route.name === 'grid' ? `grid:${route.params.kind}` : subjectKey(route);
}

const draws = (route: TvRoute) => (entry: StackEntry) => pageKey(entry.route) === pageKey(route);

type Making = Pick<NavStack, 'made' | 'ahead'>;

function entered({ made, ahead }: Making, behind: readonly StackEntry[], route: TvRoute): NavStack {
  const depth = behind.length + 1;
  const ready = ahead.find(draws(route));
  if (ready) {
    const top = ready.depth === depth ? ready : { ...ready, depth };
    return { behind, top, made, ahead: ahead.filter((entry) => entry !== ready) };
  }
  const key = `${subjectKey(route)}#${made}`;
  return { behind, top: { key, route, depth, seen: true }, made: made + 1, ahead };
}

/** The same history, with the screen of `route` mounted unseen until it is
 *  opened. It takes the place of the one of its sort made before. */
export function madeAhead(stack: NavStack, route: TvRoute): NavStack {
  const { behind, top, made, ahead } = stack;
  const stay = STAY[route.name];
  if (stay === 'never' || [top, ...ahead].some(draws(route))) {
    return stack;
  }
  const others = ahead.filter((entry) => STAY[entry.route.name] !== stay);
  const key = `${subjectKey(route)}#${made}`;
  const next = { key, route, depth: behind.length + 2, seen: true };
  return { behind, top, made: made + 1, ahead: [...others, next] };
}

/** The same history, with the screen made ahead for `route` given that route. */
export function filledAhead(stack: NavStack, route: TvRoute): NavStack {
  const isIts = draws(route);
  return {
    ...stack,
    ahead: stack.ahead.map((entry) => (isIts(entry) ? { ...entry, route } : entry)),
  };
}

function arrived(stack: NavStack, behind: readonly StackEntry[], route: TvRoute): NavStack {
  const isMade = stack.ahead.some(draws(route));
  if (isMade || subjectKey(stack.top.route) !== subjectKey(route)) {
    return entered(stack, behind, route);
  }
  return { ...stack, behind, top: { ...stack.top, route, depth: behind.length + 1 } };
}

/** A history that opens on the last of `routes`, the others not drawn yet. */
export function stackOf(routes: readonly TvRoute[]): NavStack {
  const behind = routes.slice(0, -1).map((route, at) => ({
    key: `${subjectKey(route)}#${at}`,
    route,
    depth: at + 1,
    seen: false,
  }));
  return entered({ made: behind.length, ahead: [] }, behind, routes.at(-1) ?? HOME);
}

/** The routes of the history, the one on screen last. */
export function routesOf({ behind, top }: NavStack): TvRoute[] {
  return [...behind, top].map((entry) => entry.route);
}

/** `route` over the screen shown now. */
export function pushed(stack: NavStack, route: TvRoute): NavStack {
  return entered(stack, [...stack.behind, stack.top], route);
}

/** The screen behind, or the same history on its first screen. */
export function popped(stack: NavStack): NavStack {
  const top = stack.behind.at(-1);
  if (!top) {
    return stack;
  }
  return { ...stack, behind: stack.behind.slice(0, -1), top: top.seen ? top : seenNow(top) };
}

const seenNow = (entry: StackEntry): StackEntry => ({ ...entry, seen: true });

/** `route` alone. The screen shown now stays when it draws the same subject. */
export function replaced(stack: NavStack, route: TvRoute): NavStack {
  return arrived({ ...stack, ahead: [] }, [], route);
}

/** `route` in the place of the screen shown now. */
export function swapped(stack: NavStack, route: TvRoute): NavStack {
  return arrived(stack, stack.behind, route);
}

/** `route` with only Home behind it: the Home already there, else one that is
 *  drawn when Back reaches it. */
export function reseated(stack: NavStack, route: TvRoute): NavStack {
  if (route.name === 'home') {
    return replaced(stack, route);
  }
  const bottom = stack.behind[0] ?? stack.top;
  if (bottom.route.name === 'home') {
    return arrived(stack, [bottom], route);
  }
  const home = { key: `home#${stack.made}`, route: HOME, depth: 1, seen: false };
  return arrived({ ...stack, made: stack.made + 1 }, [home], route);
}

/** The screens that are mounted, the one shown now last: those made ahead, the
 *  sections already opened, and the last few titles and people, whose pages are
 *  the heavy ones. Anything else is drawn again when Back reaches it. */
export function mounted({ behind, top, ahead }: NavStack): readonly StackEntry[] {
  const seen = behind.filter((entry) => entry.seen);
  const recent = new Set(
    seen.filter((entry) => STAY[entry.route.name] === 'recent').slice(-RECENT),
  );
  const kept = seen.filter((entry) => STAY[entry.route.name] === 'always' || recent.has(entry));
  return [...ahead, ...kept, top];
}
