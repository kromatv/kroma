// @vitest-environment jsdom
import { clearSession, saveSession } from '@kromatv/client/accounts';
import { ItemId } from '@kromatv/client/media';
import { Room } from '@kromatv/client/together';
import { act, cleanup } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Player } from '#web/features/playback/player.component';
import type { TrailerPlayer } from '#web/features/playback/clip/trailer-player.component';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { person } from '#web/shared/lib/providers/page-stage.fixture';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { visitRoute } from './-route-stage.fixture';
import { Route as TrailerRoute } from './_app._player.trailer.$kind.$tmdbId';
import { Route as WatchRoute } from './_app._player.watch.$id';

type PlayerProps = ComponentProps<typeof Player>;
type TrailerProps = ComponentProps<typeof TrailerPlayer>;

const playing = vi.fn<(props: PlayerProps) => void>();
const trailing = vi.fn<(props: TrailerProps) => void>();

vi.mock('#web/features/playback/player.component', () => ({
  Player: (props: PlayerProps) => {
    playing(props);
    return <p>the player</p>;
  },
}));
vi.mock('#web/features/playback/clip/trailer-player.component', () => ({
  TrailerPlayer: (props: TrailerProps) => {
    trailing(props);
    return <p>the trailer</p>;
  },
}));

const EPISODE = { id: 'e1', kind: 'episode', showId: 's1', season: 1, episode: 1 } as const;

const room = Room.parse({
  id: 'room-1',
  itemId: 'm1',
  phase: 'paused',
  anchor: { positionMs: 0, atServerMs: 0 },
  seq: 4,
  members: [{ userId: 'ana', name: 'Ana', state: 'watching' }],
});

const trailer = (video: string) => ({
  video,
  name: `Trailer ${video}`,
  language: 'en',
  version: 'original',
  kind: 'trailer',
  official: true,
});

const answers = new Map<string, unknown>();
const unanswered = new Set<string>();

const pathOf = (input: RequestInfo | URL) =>
  new URL(input instanceof Request ? input.url : input).pathname;

const fetched = vi.fn(async (input: RequestInfo | URL) => {
  if (unanswered.has(pathOf(input))) {
    return new Promise<Response>(() => undefined);
  }
  const answer = answers.get(pathOf(input));
  return answer === undefined
    ? Response.json({ error: 'not found' }, { status: 404 })
    : Response.json(answer);
});

function serve(id: string, item: object, following: object[] = []) {
  answers.set(`/api/items/${id}`, mediaItem({ id, ...item }));
  answers.set(
    `/api/items/${id}/following`,
    following.map((one) => mediaItem(one)),
  );
}

function drawn<T>(props: T | undefined): T {
  if (!props) {
    throw new Error('the route drew no player');
  }
  return props;
}

const watch = (at: string) => visitRoute(WatchRoute, { path: '/watch/$id', at });
const watching = () => drawn(playing.mock.lastCall?.[0]);

beforeEach(() => {
  vi.stubGlobal('fetch', fetched);
  saveSession({ accessToken: 'ana-access', user: person('ana') });
});

afterEach(() => {
  cleanup();
  clearSession();
  answers.clear();
  unanswered.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  playing.mockReset();
  trailing.mockReset();
  fetched.mockClear();
});

describe('the watch route', () => {
  it('plays the title, with what comes after it', async () => {
    serve('e1', EPISODE, [{ ...EPISODE, id: 'e2', episode: 2 }]);

    await watch('/watch/e1');

    expect(watching()).toMatchObject({
      room: null,
      item: { id: 'e1' },
      next: { id: 'e2' },
      following: [{ id: 'e2' }],
    });
  });

  it('plays the title before the server has told what comes after it', async () => {
    serve('e1', EPISODE);
    unanswered.add('/api/items/e1/following');

    await watch('/watch/e1');

    expect(watching()).toMatchObject({ item: { id: 'e1' }, next: undefined });
  });

  it('plays the title when the server cannot tell what comes after it', async () => {
    serve('e1', EPISODE);
    answers.delete('/api/items/e1/following');

    await watch('/watch/e1');

    expect(watching()).toMatchObject({ item: { id: 'e1' }, next: undefined });
  });

  it('asks where the viewer left the title along with the title itself', async () => {
    serve('m1', {});

    await watch('/watch/m1');

    expect(fetched.mock.calls.map(([input]) => pathOf(input))).toContain('/api/progress/m1');
  });

  it('tells which title is pointed at when its page is fetched ahead', async () => {
    serve('m1', {});
    serve('m2', {});
    const runtime = createWebTestRuntime({});
    const pointedAt = () =>
      runtime.queryClient.getQueryData(runtime.queries.catalogQueries.pointedAt().queryKey);
    const visit = { path: '/watch/$id', at: '/watch/m1', runtime };
    const router = await visitRoute(WatchRoute, visit);
    expect(pointedAt()).toBeUndefined();

    await act(() => router.preloadRoute({ to: '/watch/$id', params: { id: 'm2' } }));

    expect(pointedAt()).toBe('m2');
  });

  it('sends a signed-out visitor home before asking the server anything', async () => {
    clearSession();

    const router = await watch('/watch/m1');

    expect(router.state.location.pathname).toBe('/');
    expect(fetched).not.toHaveBeenCalled();
  });

  it('plays in the room its address names', async () => {
    serve('m1', {});
    answers.set('/api/together/rooms/room-1', room);

    await watch('/watch/m1?room=room-1');

    expect(watching().room).toMatchObject({ id: 'room-1' });
    expect(fetched.mock.calls.map(([input]) => pathOf(input))).not.toContain('/api/progress/m1');
  });

  it.each([
    { name: 'an episode', id: 'e1', item: EPISODE, page: '/shows/s1' },
    {
      name: 'an episode of no show',
      id: 'e1',
      item: { ...EPISODE, showId: null },
      page: '/movies/e1',
    },
    { name: 'a film', id: 'm1', item: { showId: 's1' }, page: '/movies/m1' },
  ])('closes $name onto its own page, in the place of the player', async ({ id, item, page }) => {
    serve(id, item);
    const router = await watch(`/watch/${id}`);

    await act(async () => watching().onClose());

    expect(router.state.location.pathname).toBe(page);
    expect(router.history).toHaveLength(1);
  });

  it('goes home in the place of the player', async () => {
    serve('m1', {});
    const router = await watch('/watch/m1');

    await act(async () => watching().onGoHome?.());

    expect(router.state.location.pathname).toBe('/');
    expect(router.history).toHaveLength(1);
  });

  it('plays another title after this one, which Back returns to', async () => {
    serve('m1', {});
    serve('m2', {});
    const router = await watch('/watch/m1');

    await act(async () => watching().onPlayItem(ItemId.parse('m2')));

    expect(router.state.location.pathname).toBe('/watch/m2');
    expect(router.history).toHaveLength(2);
  });

  it('follows its room to the title it moved on to, in the place of this one', async () => {
    serve('m1', {});
    serve('m2', {});
    const router = await watch('/watch/m1');
    const moved = { ...room, itemId: ItemId.parse('m2') };
    answers.set('/api/together/rooms/room-1', moved);

    await act(async () => watching().onFollowRoom(moved));

    expect(router.state.location).toMatchObject({
      pathname: '/watch/m2',
      search: { room: 'room-1' },
    });
    expect(router.history).toHaveLength(1);
  });
});

const open = (at: string) => visitRoute(TrailerRoute, { path: '/trailer/$kind/$tmdbId', at });
const trailers = (list: object) => answers.set('/api/trailers/movie/42', list);

describe('the trailer route', () => {
  it('plays the first trailer of the title, under the name the link gave it', async () => {
    trailers({ playable: true, trailers: [trailer('v1'), trailer('v2')] });

    await open('/trailer/movie/42?title=Dune');

    expect(drawn(trailing.mock.lastCall?.[0])).toMatchObject({
      kind: 'movie',
      tmdbId: 42,
      title: 'Dune',
      trailer: { video: 'v1' },
    });
  });

  it('names the trailer itself when the link names nothing', async () => {
    trailers({ playable: true, trailers: [trailer('v1')] });

    await open('/trailer/movie/42?title=7');

    expect(drawn(trailing.mock.lastCall?.[0]).title).toBe('Trailer v1');
  });

  it('goes home on close when it was opened directly', async () => {
    trailers({ playable: true, trailers: [trailer('v1')] });
    const router = await open('/trailer/movie/42');

    await act(async () => drawn(trailing.mock.lastCall?.[0]).onClose());

    expect(router.state.location.pathname).toBe('/');
  });

  it('goes home at once when this server can play none', async () => {
    trailers({ playable: false, trailers: [trailer('v1')] });

    const router = await open('/trailer/movie/42');

    expect(trailing).not.toHaveBeenCalled();
    expect(router.state.location.pathname).toBe('/');
  });

  it.each([
    { name: 'a kind that is no kind', at: '/trailer/person/42', signedIn: true },
    { name: 'a signed-out visitor', at: '/trailer/movie/42', signedIn: false },
  ])('sends $name home before asking the server anything', async ({ at, signedIn }) => {
    if (!signedIn) {
      clearSession();
    }

    const router = await open(at);

    expect(router.state.location.pathname).toBe('/');
    expect(fetched).not.toHaveBeenCalled();
  });
});
