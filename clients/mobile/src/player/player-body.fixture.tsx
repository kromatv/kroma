import { MediaItem } from '@kromatv/client/media';
import type { PlayerOnScreenProps } from '@kromatv/ui';
import { QueryClient } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';
import type { ComponentProps, ReactNode } from 'react';
import { vi } from 'vitest';
import { dub, episodeOf, movie } from '#mobile/lib/downloads/media-item.fixture';
import type { EngineRequest } from './engine/engine.hook';
import type { HeartbeatSnapshot } from './heartbeat';
import type { PlayerDetails } from './player-details.component';
import type { PlayerVideo } from './player-video.component';
import type { PortraitHeader } from './portrait-header.component';
import type { PortraitPlaybackStrip } from './portrait-playback-strip.component';
import type { SceneSheet } from './scene-sheet.component';
import type { TrackSheet } from './track-sheet.component';
import type { Heartbeat } from './use-heartbeat.hook';
import type { useSubtitles } from './use-subtitles.hook';

export const FILM = MediaItem.parse({
  ...movie([dub(0, 'fr'), dub(1, 'en')]),
  id: 'heat',
});

export const NEXT = MediaItem.parse({ ...FILM, id: 'heat-2', title: 'Heat 2' });

export const EPISODE = episodeOf('office');

/** What the player does to the world outside it, in order. */
export const trail: string[] = [];

const quiet = () => undefined;

const engine = {
  player: { isExternalPlaybackActive: false, addListener: () => ({ remove: quiet }) },
  cur: 60,
  dur: 7200,
  buffered: 90,
  playing: true,
  waiting: false,
  ready: true,
  failed: false,
  endedNonce: 0,
  mode: 'direct',
  audioIndex: 0,
  filter: 'off',
  offline: false,
  rate: 1,
  togglePlay: quiet,
  seekTo: quiet,
  skip: quiet,
  setAudio: (index: number) => {
    trail.push(`audio ${index}`);
  },
  setFilter: quiet,
  setRate: quiet,
  positionSec: () => 60,
  shutdown: () => {
    trail.push('shutdown');
  },
};

interface Subs {
  tracks: { index: number; language: string | null; nativeSource?: string }[];
  active: number | null;
  loading: boolean;
  failed: ReadonlySet<number>;
  pick: (index: number | null) => void;
  cueAt: () => string;
  pictures: null;
}

interface Surroundings {
  engine: typeof engine & {
    failure: { kind: string; detail?: string } | null;
    localAudio: { language: string | null }[];
  };
  prefs: { audio: string | null; subtitle: string | null };
  subs: Subs;
  presentation: { fullscreen: boolean; fold: null };
  following: () => Promise<MediaItem | null>;
  asked: Partial<EngineRequest>;
  opensOn: Pick<Parameters<typeof useSubtitles>[0], 'chosen' | 'preferredLanguage'>;
  queries: Record<string, boolean>;
  onScreen: PlayerOnScreenProps;
  phone: QueryClient;
  leave: () => void;
  reachable: boolean;
}

const opening = (): Surroundings => ({
  engine: { ...engine, failure: null, localAudio: [] },
  prefs: { audio: null, subtitle: null },
  subs: {
    tracks: [],
    active: null,
    loading: false,
    failed: new Set(),
    pick: (index) => {
      trail.push(`subtitle ${index}`);
    },
    cueAt: () => 'a cue',
    pictures: null,
  },
  presentation: { fullscreen: false, fold: null },
  following: () => Promise.resolve(null),
  asked: {},
  opensOn: {},
  queries: {},
  onScreen: {},
  phone: new QueryClient(),
  leave: quiet,
  reachable: true,
});

/** The player's surroundings, for a test to change before it renders. */
export const stage = opening();

interface Drawn {
  video: ComponentProps<typeof PlayerVideo>;
  details: ComponentProps<typeof PlayerDetails>;
  header: ComponentProps<typeof PortraitHeader>;
  transport: ComponentProps<typeof PortraitPlaybackStrip>;
  sheet: ComponentProps<typeof TrackSheet>;
  scenes: ComponentProps<typeof SceneSheet>;
  cast: { visible: boolean; onClose: () => void; onHanded: () => void; positionMs: () => number };
  beat: { snapshot: () => HeartbeatSnapshot; terminate: (message: string) => void };
}

const drawn: Partial<Drawn> = {};

/** What the player last handed to one of its parts. */
export function part<Name extends keyof Drawn>(name: Name): NonNullable<Partial<Drawn>[Name]> {
  const props = drawn[name];
  if (!props) {
    throw new Error(`${name} is not drawn`);
  }
  return props;
}

const face = (name: keyof Drawn) => (props: object) => {
  Object.assign(drawn, { [name]: props });
  return null;
};

const note = (what: string) => (to?: string | number) => {
  trail.push(to === undefined ? what : `${what} ${to}`);
};

const router = {
  canGoBack: () => true,
  back: note('back'),
  replace: note('replace'),
  dismissTo: note('dismiss to'),
};

const translate = (key: string) => key;

vi.doMock('expo-router', () => ({
  useRouter: () => router,
  usePreventRemove: (...[guarded, handle]: [boolean, (left: { repeat: () => void }) => void]) => {
    stage.leave = guarded ? () => handle({ repeat: () => note('leave')() }) : quiet;
  },
}));
vi.doMock('#mobile/lib/i18n', () => ({ useT: () => translate }));
vi.doMock('@kromatv/app', async (load) => ({
  ...(await load<object>()),
  usePlayerOnScreen: () => stage.onScreen,
}));
vi.doMock('#mobile/lib/offline/offline', () => ({
  useServerReachable: () => stage.reachable,
  useRecheckServer: () => note('recheck'),
}));
vi.doMock('#mobile/lib/lang-prefs.hook', () => ({ useLangPrefs: () => stage.prefs }));
const client = {
  query: {
    playback: { nextEpisode: () => ({ kind: 'next' }) },
    media: { similar: () => ({ kind: 'similar' }) },
  },
  playback: { nextEpisode: () => stage.following() },
};
vi.doMock('#mobile/lib/session', () => ({ useClient: () => client }));
vi.doMock('@tanstack/react-query', () => ({
  useQueryClient: () => stage.phone,
  useQuery: ({ kind, enabled }: { kind: string; enabled: boolean }) => {
    stage.queries[kind] = enabled;
    return { data: undefined };
  },
}));
vi.doMock('#mobile/player/engine', () => ({
  useKromaEngine: (request: EngineRequest) => {
    stage.asked = request;
    return stage.engine;
  },
}));
vi.doMock('#mobile/player/use-subtitles.hook', () => ({
  useSubtitles: ({ chosen, preferredLanguage }: Parameters<typeof useSubtitles>[0]) => {
    stage.opensOn = { chosen, preferredLanguage };
    return stage.subs;
  },
}));
vi.doMock('#mobile/player/use-heartbeat.hook', () => ({
  useHeartbeat: ({ snapshot, onTerminated }: Heartbeat) => {
    Object.assign(drawn, { beat: { snapshot, terminate: onTerminated } });
  },
}));
vi.doMock('#mobile/player/use-player-presentation.hook', () => ({
  usePlayerPresentation: () => ({
    ...stage.presentation,
    toggle: note('toggle fullscreen'),
    collapse: note('collapse'),
  }),
}));
vi.doMock('#mobile/player/use-player-chapters.hook', () => ({ usePlayerChapters: () => [] }));
vi.doMock('#mobile/player/use-scrub-tiles.hook', () => ({ useScrubTiles: () => () => null }));
vi.doMock('#mobile/player/use-sub-appearance.hook', () => ({
  useSubAppearance: () => [{}, quiet],
}));
vi.doMock('#mobile/components/cast/cast-panel.component', () => ({ CastPanel: face('cast') }));
vi.doMock('#mobile/player/track-sheet.component', () => ({ TrackSheet: face('sheet') }));
vi.doMock('#mobile/player/scene-sheet.component', () => ({ SceneSheet: face('scenes') }));
vi.doMock('#mobile/player/player-details.component', () => ({ PlayerDetails: face('details') }));
vi.doMock('#mobile/player/player-video.component', () => ({ PlayerVideo: face('video') }));
vi.doMock('#mobile/player/portrait-header.component', () => ({ PortraitHeader: face('header') }));
vi.doMock('#mobile/player/portrait-playback-strip.component', () => ({
  PortraitPlaybackStrip: face('transport'),
}));
vi.doMock('#mobile/player/room/room-offer.component', () => ({
  OfferRoom: ({ children }: { children: ReactNode }) => children,
}));

const { PlayerBody } = await import('./player-body.component');

type BodyProps = Partial<ComponentProps<typeof PlayerBody>>;

const body = (props: BodyProps) => (
  <PlayerBody
    item={FILM}
    startSec={30}
    onRetry={note('retry at')}
    onPosition={note('position')}
    {...props}
  />
);

export function openPlayer(props: BodyProps = {}) {
  const view = render(body(props));
  return { ...view, again: () => act(() => view.rerender(body(props))) };
}

export function resetStage() {
  Object.assign(stage, opening());
  for (const name of Object.keys(drawn)) {
    Reflect.deleteProperty(drawn, name);
  }
  trail.length = 0;
}
