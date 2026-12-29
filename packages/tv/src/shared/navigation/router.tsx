import type { KromaClient } from '@kromatv/client';
import type { StoredSession } from '@kromatv/client/accounts';
import type { DiscoverEntry, TmdbKind } from '@kromatv/client/discovery';
import type { MediaCard, Show } from '@kromatv/client/media';
import type { ReportSubjectKind } from '@kromatv/client/reports';
import type { Trailer } from '@kromatv/client/trailers';
import { Feature } from '@kromatv/core/react';
import { Box, type NodeHandle, PageMain, PerfHud, useRequiredContext } from '@kromatv/ui/kit';
import {
  type ComponentType,
  createContext,
  type ReactNode,
  Suspense,
  startTransition,
  use,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ARTWORK_SCALE, useArtworkPref, useStoredPref } from '#tv/shared/settings/store';
import { loadDevStack, useDevStackMirror } from './dev-stack';
import { useDevicePreferences } from '#tv/shared/settings/device-preferences';
import { PlayerDockProvider, PlayerSlot } from '#tv/shared/playback/player-dock';
import type { Playing } from '#tv/shared/playback/playing';
import type { Ahead } from './ahead';
import { EntryNavCtx, type NavMoves, NavMovesCtx, navAt } from './entry-nav.component';
import { type NavStack, popped, pushed, replaced, reseated, stackOf, swapped } from './nav-stack';
import { type Scene, settled } from './move-stages';
import { createMoveStore } from './move-store';
import { MoveStoreCtx, SceneCtx } from './moves-context';
import { useAhead } from './use-ahead.hook';
import { groupsOf, ScreenScope } from './screen-scope.component';
import { TitleGrowth } from './title-growth.component';
import { TopBarCtx } from './focus-places';
import { TvClientContext } from './tv-client';

export { useClient } from './tv-client';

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
  reading: { kicker: string; title: string; text: string };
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
  /** `go` for an answer that comes late: it does nothing once the viewer has
   *  left the screen it is called from. */
  goFromHere: <K extends RouteName>(...args: GoArgs<K>) => void;
  back: () => void;
  reset: <K extends RouteName>(...args: GoArgs<K>) => void;
  replace: <K extends RouteName>(...args: GoArgs<K>) => void;
  swap: <K extends RouteName>(...args: GoArgs<K>) => void;
  home: () => void;
  /** Makes the screen of a route the viewer may open next, unseen, once they
   *  rest on what opens it. `whole` asks the server for what the params lack. */
  expect: <K extends RouteName>(
    name: K,
    params: TvRoutes[K],
    whole?: () => Promise<TvRoutes[K]>,
  ) => void;
}

const PROFILES = { name: 'profiles', params: undefined } as TvRoute;
const HOME = { name: 'home', params: undefined } as TvRoute;
const NavCtx = createContext<TvNav | null>(null);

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

function navMoves(
  take: (step: Step) => void,
  ahead: Ahead,
  onExit: (() => void) | undefined,
): NavMoves {
  const to = (step: Step) => {
    ahead.forget();
    take(step);
  };
  return {
    expect: (name, params, whole) =>
      ahead.expect(make(name, params), whole && (() => whole().then((all) => make(name, all)))),
    go: (name, params?) => to((stack) => pushed(stack, make(name, params))),
    goFrom: (key, name, params?) =>
      to((stack) => (stack.top.key === key ? pushed(stack, make(name, params)) : stack)),
    reset: (name, params?) => to((stack) => reseated(stack, make(name, params))),
    replace: (name, params?) => to((stack) => replaced(stack, make(name, params))),
    swap: (name, params?) => to((stack) => swapped(stack, make(name, params))),
    home: () => to((stack) => replaced(stack, HOME)),
    pop: () => to(popped),
    leave: () => onExit?.(),
    canExit: onExit != null,
  };
}

interface History {
  screens: TvScreens;
  onExit?: () => void;
}

function storeOf(stack: NavStack, setScene: (scene: Scene) => void) {
  const store = createMoveStore(stack);
  const draw = (scene: Scene) => startTransition(() => setScene(scene));
  return {
    store,
    take: (step: Step) => store.take(step, draw),
    beside: (step: Step) => store.beside(step, draw),
  };
}

function useHistory({ screens, onExit }: History) {
  const [scene, setScene] = useState(() => settled(stackOf(loadDevStack(screens) ?? [PROFILES])));
  const { stack, front } = scene;
  const [{ store, take, beside }] = useState(() => storeOf(stack, setScene));
  const ahead = useAhead(beside, front.key);
  const moves = useMemo(() => navMoves(take, ahead, onExit), [take, ahead, onExit]);
  const nav = useMemo(() => navAt(front, moves), [front, moves]);

  useDevStackMirror(stack);
  useLayoutEffect(() => store.drew(scene), [store, scene]);
  return { moves, store, nav, scene };
}

export function TvNavProvider({
  screens,
  chrome = NO_CHROME,
  onExit,
  children,
}: Readonly<History & { chrome?: readonly TvChrome[]; children: ReactNode }>) {
  const { moves, store, nav, scene } = useHistory({ screens, onExit });
  const bar = useRef<NodeHandle>(null);

  return (
    <NavMovesCtx.Provider value={moves}>
      <MoveStoreCtx.Provider value={store}>
        <NavCtx.Provider value={nav}>
          <SceneCtx.Provider value={scene}>
            <ScreensCtx.Provider value={screens}>
              <ChromeCtx.Provider value={chrome}>
                <TopBarCtx.Provider value={bar}>
                  <PlayerDockProvider>{children}</PlayerDockProvider>
                </TopBarCtx.Provider>
              </ChromeCtx.Provider>
            </ScreensCtx.Provider>
          </SceneCtx.Provider>
        </NavCtx.Provider>
      </MoveStoreCtx.Provider>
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

export function TvClientProvider({
  client,
  children,
}: Readonly<{
  client: KromaClient | null;
  children: ReactNode;
}>) {
  return <TvClientContext.Provider value={client}>{children}</TvClientContext.Provider>;
}

const OUTSIDE = '<TvOutlet> must be inside <TvNavProvider screens={…}>';

export function TvOutlet() {
  const scene = useRequiredContext(SceneCtx, OUTSIDE);
  const screens = useRequiredContext(ScreensCtx, OUTSIDE);
  const chrome = useContext(ChromeCtx);
  const { front } = scene;
  const under = chrome.filter((layer) => layer.under && layer.routes.includes(front.route.name));
  const groups = useMemo(
    () =>
      groupsOf(
        scene,
        chrome.filter((layer) => !layer.under),
      ),
    [scene, chrome],
  );
  return (
    <PageMain>
      {/* Behind, and outside the scope: the remote never lands on one and a change of route never
          remounts it. */}
      {under.map((layer) => (
        <layer.render key={layer.routes[0]} />
      ))}
      <PlayerSlot
        top={front.route.name === 'player' ? front.route.params : null}
        Screen={screens.player}
      />
      <Suspense fallback={<Box fill bg="bg" />}>
        {groups.map((group) => (
          <ScreenScope key={group.key} group={group} screens={screens} />
        ))}
      </Suspense>
      <Feature flag="newTv">
        <TitleGrowth />
      </Feature>
      {/* Outside the scope: the remote must not land on it. */}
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
