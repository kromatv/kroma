import type { KromaClient } from '@kromatv/client';
import type { StoredSession } from '@kromatv/client/accounts';
import type { DiscoverEntry, TmdbKind } from '@kromatv/client/discovery';
import type { MediaCard, Show } from '@kromatv/client/media';
import type { ReportSubjectKind } from '@kromatv/client/reports';
import type { Trailer } from '@kromatv/client/trailers';
import { Box, PageMain, PerfHud, useRequiredContext } from '@kromatv/ui/kit';
import {
  type ComponentType,
  createContext,
  type ReactNode,
  Suspense,
  startTransition,
  use,
  useContext,
  useMemo,
  useState,
} from 'react';
import { ARTWORK_SCALE, useArtworkPref, useStoredPref } from '#tv/shared/settings/store';
import { loadDevStack, useDevStackMirror } from './dev-stack';
import { useDevicePreferences } from '#tv/shared/settings/device-preferences';
import { PlayerDockProvider, PlayerSlot } from '#tv/shared/playback/player-dock';
import type { Playing } from '#tv/shared/playback/playing';
import { EntryNavCtx, type NavMoves, NavMovesCtx, navAt } from './entry-nav.component';
import {
  mounted,
  type NavStack,
  popped,
  pushed,
  replaced,
  reseated,
  stackOf,
  swapped,
} from './nav-stack';
import { groupsOf, ScreenScope } from './screen-scope.component';

// The screen registry of the in-memory router: a TV has no address bar, so
// history is a stack. Adding a key here type-checks `go` / `reset` / `<TvOutlet>`.
export interface TvRoutes {
  connect: undefined;
  profiles: undefined;
  addProfile: undefined;
  quick: undefined;
  unowned: undefined;
  deviceSettings: undefined;
  pin: { account: StoredSession; next?: 'addKids' };
  addKids: undefined;
  profileMenu: undefined;
  home: undefined;
  grid: { kind: 'films' | 'series' | 'mylist' };
  genres: undefined;
  genre: { slug: string };
  search: undefined;
  person: { name: string };
  movie: { item: MediaCard };
  show: { show: Show };
  discover: { entry: DiscoverEntry };
  player: Playing;
  trailer: { kind: TmdbKind; tmdbId: number; title: string; trailer: Trailer };
  report: {
    kind: ReportSubjectKind;
    id: string;
    title: string;
    episodes?: ReportEpisode[];
  };
  releases: undefined;
}

export interface ReportEpisode {
  id: string;
  label: string;
}

export type RouteName = keyof TvRoutes;
export type TvRoute = { [K in RouteName]: { name: K; params: TvRoutes[K] } }[RouteName];

type GoArgs<K extends RouteName> = TvRoutes[K] extends undefined
  ? [name: K]
  : [name: K, params: TvRoutes[K]];

export interface TvNav {
  route: TvRoute;
  depth: number;
  canGoBack: boolean;
  canExit: boolean;
  go: <K extends RouteName>(...args: GoArgs<K>) => void;
  back: () => void;
  reset: <K extends RouteName>(...args: GoArgs<K>) => void;
  replace: <K extends RouteName>(...args: GoArgs<K>) => void;
  swap: <K extends RouteName>(...args: GoArgs<K>) => void;
  home: () => void;
}

const PROFILES = { name: 'profiles', params: undefined } as TvRoute;
const HOME = { name: 'home', params: undefined } as TvRoute;
const NavCtx = createContext<TvNav | null>(null);
const StackCtx = createContext<NavStack | null>(null);

/** The route → component registry. Screens take no props; they read their own
 * params and data from hooks. */
export type TvScreens = { [K in RouteName]: ComponentType };
const ScreensCtx = createContext<TvScreens | null>(null);

/**
 * A layer that outlives the screen it belongs to: the outlet renders ONE
 * instance across every route in `routes`, so it neither remounts nor refetches
 * as the viewer moves between them. That is what lets the browse nav pill's
 * lens travel between sections instead of arriving with no previous box to
 * animate from, and what stops the gate's splash cutting to another cover and
 * restarting its pan on every step of a sign-in.
 *
 * `under` is the whole difference between the two kinds. Chrome sits INSIDE the
 * shared <FocusScope> - it is reachable, so its routes share one scope. A
 * backdrop sits under it: decorative, never a focus target, and its routes keep
 * their own scopes.
 */
export interface TvChrome {
  routes: readonly RouteName[];
  render: ComponentType;
  under?: boolean;
}
const NO_CHROME: readonly TvChrome[] = [];
const ChromeCtx = createContext(NO_CHROME);

function make<K extends RouteName>(name: K, params?: TvRoutes[K]): TvRoute {
  return { name, params } as TvRoute;
}

type Step = (stack: NavStack) => NavStack;

function navMoves(take: (step: Step) => void, onExit: (() => void) | undefined): NavMoves {
  const to = (step: Step) => startTransition(() => take(step));
  return {
    go: (name, params?) => to((stack) => pushed(stack, make(name, params))),
    reset: (name, params?) => to((stack) => reseated(stack, make(name, params))),
    replace: (name, params?) => to((stack) => replaced(stack, make(name, params))),
    swap: (name, params?) => to((stack) => swapped(stack, make(name, params))),
    home: () => to((stack) => replaced(stack, HOME)),
    pop: () => to(popped),
    leave: () => onExit?.(),
    canExit: onExit != null,
  };
}

export function TvNavProvider({
  screens,
  chrome = NO_CHROME,
  onExit,
  children,
}: Readonly<{
  screens: TvScreens;
  chrome?: readonly TvChrome[];
  onExit?: () => void;
  children: ReactNode;
}>) {
  const [stack, setStack] = useState(() => stackOf(loadDevStack(screens) ?? [PROFILES]));
  const { top } = stack;
  const moves = useMemo(() => navMoves(setStack, onExit), [onExit]);
  const nav = useMemo(() => navAt(top, moves), [top, moves]);

  useDevStackMirror(stack);

  return (
    <NavMovesCtx.Provider value={moves}>
      <NavCtx.Provider value={nav}>
        <StackCtx.Provider value={stack}>
          <ScreensCtx.Provider value={screens}>
            <ChromeCtx.Provider value={chrome}>
              <PlayerDockProvider>{children}</PlayerDockProvider>
            </ChromeCtx.Provider>
          </ScreensCtx.Provider>
        </StackCtx.Provider>
      </NavCtx.Provider>
    </NavMovesCtx.Provider>
  );
}

export function useNav(): TvNav {
  const nav = use(EntryNavCtx) ?? use(NavCtx);
  if (!nav) {
    throw new Error('useNav() must be used inside <TvNavProvider>');
  }
  return nav;
}

/** Typed access to the current route's params; throws on any other route. */
export function useParams<K extends RouteName>(name: K): TvRoutes[K] {
  const { route } = useNav();
  if (route.name !== name) {
    throw new Error(`useParams('${name}') called on route '${route.name}'`);
  }
  return route.params as TvRoutes[K];
}

const ClientCtx = createContext<KromaClient | null>(null);

export function TvClientProvider({
  client,
  children,
}: Readonly<{
  client: KromaClient | null;
  children: ReactNode;
}>) {
  return <ClientCtx.Provider value={client}>{children}</ClientCtx.Provider>;
}

/** The KromaClient; throws if read before a server is reached. */
export function useClient(): KromaClient {
  return useRequiredContext(ClientCtx, 'useClient() called before the server was reached');
}

const OUTSIDE = '<TvOutlet> must be inside <TvNavProvider screens={…}>';

export function TvOutlet() {
  const stack = useRequiredContext(StackCtx, OUTSIDE);
  const screens = useRequiredContext(ScreensCtx, OUTSIDE);
  const chrome = useContext(ChromeCtx);
  const { top } = stack;
  const under = chrome.filter((layer) => layer.under && layer.routes.includes(top.route.name));
  const groups = useMemo(
    () =>
      groupsOf(
        mounted(stack).filter((entry) => entry.route.name !== 'player'),
        chrome.filter((layer) => !layer.under),
      ),
    [stack, chrome],
  );
  return (
    <PageMain>
      {/* First, so they paint behind, and outside the scope, so the remote can
          never land on one and a route change never remounts it. */}
      {under.map((layer) => (
        <layer.render key={layer.routes[0]} />
      ))}
      <PlayerSlot
        top={top.route.name === 'player' ? top.route.params : null}
        Screen={screens.player}
      />
      <Suspense fallback={<Box fill bg="bg" />}>
        {groups.map((group) => (
          <ScreenScope
            key={group.key}
            group={group}
            shown={group.front === top}
            screens={screens}
          />
        ))}
      </Suspense>
      {/* Outside the scope on purpose: the remote must not be able to land on it. */}
      <PerfHud
        enabled={usePerfHud()}
        artworkScale={ARTWORK_SCALE[useStoredPref(useArtworkPref())[0]]}
      />
    </PageMain>
  );
}

function usePerfHud(): boolean {
  return useStoredPref(useDevicePreferences().perfHud)[0] === 'on';
}
