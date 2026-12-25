// @vitest-environment jsdom
import { AppPlatformContext } from '@kromatv/app';
import { testPlatform } from '@kromatv/app/test';
import type { MediaItem } from '@kromatv/client/media';
import type { Room } from '@kromatv/client/together';
import { heldRoom } from '@kromatv/core/test';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { movie } from '#web/features/playback/controller/use-video-playback.fixture';
import { castSession, mediaItem } from '#web/shared/lib/cast/cast.fixture';
import type { MovieView } from '#web/shared/lib/connection/api';
import { WebRuntimeProvider } from '#web/shared/lib/providers/web-runtime';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

type Beat = Parameters<typeof import('@kromatv/ui').usePlaybackHeartbeat>[0];

interface Mocks {
  beat: Beat | null;
  castAt: { positionMs: () => number } | null;
}

const H = vi.hoisted((): Mocks => ({ beat: null, castAt: null }));
const progress = vi.hoisted(() => vi.fn());
const ready = vi.hoisted(() => vi.fn());
const save = vi.hoisted(() => vi.fn(async (..._saved: unknown[]) => ({ watched: false })));

vi.mock('@kromatv/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui')>()),
  useCast: () => castSession(),
  usePlaybackHeartbeat: (beat: Beat) => {
    H.beat = beat;
  },
}));
vi.mock('@kromatv/client/events', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  KromaEvents: class {
    connect = vi.fn();
    close = vi.fn();
  },
}));
vi.mock('#web/shared/lib/providers/auth', () => {
  const client = {
    playback: { itemProgress: progress, save },
  };
  return { useAuth: () => ({ client, user: { id: 'u1' } }), useViewerId: () => 'u1' };
});
vi.mock('#web/shared/lib/providers/watched', () => {
  const watched = { setWatched: vi.fn(), noteWatched: vi.fn() };
  return { useWatched: () => watched };
});
vi.mock('#web/features/playback/ahead/film-ahead.component', () => ({
  FilmAhead: ({ id }: { id: string }) => {
    ready(id);
    return null;
  },
}));
vi.mock('#web/shared/ui/cast/cast-from-player.hook', () => ({
  useCastFromPlayer: (_id: string, at: { positionMs: () => number }) => {
    H.castAt = at;
    return vi.fn();
  },
}));

const { Player } = await import('#web/features/playback/player.component');

const inputHost = createInputTestHost();

const film = (over: Partial<MovieView> = {}): MovieView =>
  movie({
    title: 'Playtime',
    container: 'mp4',
    video: null,
    audio: null,
    markers: [{ kind: 'intro', startMs: 10_000, endMs: 40_000 }],
    ...over,
  });

const EPISODE = mediaItem({
  id: 'm2',
  kind: 'episode',
  title: 'The Show',
  episodeTitle: 'Second Night',
  season: 1,
  episode: 2,
});

function fakeClient() {
  return {
    subtitles: {
      downloaded: async () => [],
      generations: async () => [],
      capabilities: () => new Promise(() => undefined),
    },
    media: {
      chapters: async () => [],
      similar: async () => [],
      storyboard: () => new Promise(() => undefined),
      streamUrl: (id: string) => `stream://${id}`,
      artwork: { posterFor: () => 'poster', backdropFor: () => null, resolve: () => null },
    },
    playback: { following: async () => [] },
  };
}

interface Watched {
  next?: MediaItem;
  room?: Room;
}

async function show(item = film(), { next, room }: Watched = {}) {
  const onClose = vi.fn();
  const onPlayItem = vi.fn();
  const runtime = createWebTestRuntime(fakeClient());
  const platform = testPlatform({ client: runtime.client });
  const { container } = inputHost.render(
    <KitProvider>
      <I18nProvider locale="en">
        <WebRuntimeProvider value={runtime}>
          <QueryClientProvider client={runtime.queryClient}>
            <AppPlatformContext value={platform}>
              <Player
                item={item}
                next={next}
                room={room ?? null}
                onPlayItem={onPlayItem}
                onFollowRoom={vi.fn()}
                onClose={onClose}
              />
            </AppPlatformContext>
          </QueryClientProvider>
        </WebRuntimeProvider>
      </I18nProvider>
    </KitProvider>,
  );
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
  const video = container.querySelector('video');
  if (!video) {
    throw new Error('the player drew no video');
  }
  return { video, onClose, onPlayItem };
}

function playTo(video: HTMLVideoElement, sec: number) {
  act(() => {
    video.currentTime = sec;
    fireEvent(video, new Event('timeupdate'));
  });
}

function start(video: HTMLVideoElement) {
  Object.defineProperties(video, {
    paused: { value: false },
    readyState: { value: HTMLMediaElement.HAVE_ENOUGH_DATA },
  });
  act(() => {
    fireEvent(video, new Event('canplay'));
    fireEvent(video, new Event('play'));
    fireEvent(video, new Event('playing'));
  });
}

beforeEach(() => {
  inputHost.clearPressGuard();
  localStorage.setItem('kroma:web-engine', 'direct');
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ headers: { get: () => null } })),
  );
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockReturnValue();
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockReturnValue();
  progress.mockResolvedValue(null);
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(HTMLVideoElement.prototype, 'webkitShowPlaybackTargetPicker');
  localStorage.clear();
  save.mockClear();
  ready.mockClear();
});

describe('Player', () => {
  it('names the title and plays its file', async () => {
    const { video } = await show();

    expect(screen.getAllByText('Playtime').length).toBeGreaterThan(0);
    expect(video.src).toBe('stream://m1');
  });

  it('hands the screen it casts to the second the film is at', async () => {
    const { video } = await show();

    playTo(video, 12.3456);

    expect(H.castAt?.positionMs()).toBe(12_346);
  });

  it('gets the next episode ready as the end comes near', async () => {
    const { video } = await show(film(), { next: EPISODE });
    playTo(video, 69);
    expect(ready).not.toHaveBeenCalled();

    playTo(video, 70);

    expect(ready).toHaveBeenCalledWith('m2');
  });

  it('gets nothing ready where nothing comes next', async () => {
    const { video } = await show();

    playTo(video, 70);

    expect(ready).not.toHaveBeenCalled();
  });

  it('saves the second the film is at when it closes', async () => {
    const { video } = await show();
    playTo(video, 48);

    cleanup();

    expect(save.mock.calls).toEqual([['m1', 48_000, 100_000]]);
  });

  it('offers to skip the intro only while it plays', async () => {
    const { video } = await show();
    expect(screen.queryByRole('button', { name: /skip intro/i })).toBeNull();

    playTo(video, 12);
    fireEvent.click(screen.getByRole('button', { name: /skip intro/i }));

    expect(video.currentTime).toBe(40);
  });

  it('says why a file the browser may refuse has no sound', async () => {
    await show(
      film({ audio: { index: 0, codec: 'truehd', channels: 8, language: null, default: true } }),
    );

    expect(screen.getByText(/can't play TRUEHD audio/)).toBeTruthy();
  });

  it('proposes the next episode by its own title', async () => {
    const { video } = await show(film({ markers: null }), { next: EPISODE });

    playTo(video, 99);

    expect(screen.getByText('Second Night')).toBeTruthy();
    expect(screen.getByText('S1 E2')).toBeTruthy();
  });

  it('proposes the next film by its title alone', async () => {
    const { video } = await show(film({ markers: null }), {
      next: mediaItem({ id: 'm3', title: 'Mon Oncle' }),
    });

    playTo(video, 99);

    expect(screen.getByText('Mon Oncle')).toBeTruthy();
    expect(screen.queryByText(/^S\d/)).toBeNull();
  });
});

describe('Player opening a title already begun', () => {
  beforeEach(() => progress.mockResolvedValue({ positionMs: 40_000, durationMs: 100_000 }));

  it('says where it resumed', async () => {
    start((await show()).video);

    expect(screen.getByText('Resumed at 0:40')).toBeTruthy();
  });

  it('says nothing of it in a room, which opens where the others are', async () => {
    start((await show(film(), { room: heldRoom() })).video);

    expect(screen.queryByText('Resumed at 0:40')).toBeNull();
  });
});

describe('Player on an AirPlay screen', () => {
  it('says the picture is elsewhere while the screen has it', async () => {
    Object.assign(HTMLVideoElement.prototype, { webkitShowPlaybackTargetPicker: vi.fn() });
    const { video } = await show();
    Object.assign(video, { webkitCurrentPlaybackTargetIsWireless: true });

    act(() => {
      fireEvent(video, new Event('webkitcurrentplaybacktargetiswirelesschanged'));
    });

    expect(screen.getByText('Playing on AirPlay')).toBeTruthy();
  });
});

describe('Player stopped by an administrator', () => {
  it('pauses the film and says why, with the way back', async () => {
    const { video, onClose } = await show();
    const pause = vi.spyOn(video, 'pause');

    act(() => H.beat?.onTerminated?.('  Maintenance tonight '));
    const [, back] = screen.getAllByRole('button', { name: 'Back' });
    fireEvent.click(back ?? video);

    expect(pause).toHaveBeenCalled();
    expect(screen.getByText('Maintenance tonight')).toBeTruthy();
    expect(onClose).toHaveBeenCalled();
  });

  it('has words of its own when the administrator gave none', async () => {
    const { video } = await show();
    vi.spyOn(video, 'pause').mockImplementation(() => {
      throw new Error('gone');
    });

    act(() => H.beat?.onTerminated?.('  '));

    expect(screen.getByText('Playback was stopped by the administrator.')).toBeTruthy();
  });
});
