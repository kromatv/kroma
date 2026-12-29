import type { MediaItem } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import type { FrameSize } from '@kromatv/core';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type PlaybackBackend,
  PlaybackBackendProvider,
} from '#tv/features/playback/player/playback-backend';
import { useEngineLifecycle } from '#tv/features/playback/player/use-engine-lifecycle.hook';
import { type PlayerRoom, PlayerRoomContext } from '#tv/features/playback/room/player-room';
import type { EngineListeners, Surface } from '#tv/shared/playback/engine';
import { video as pictureOf } from '#tv/shared/media.fixtures';
import { bilingual, movie } from '#tv/shared/playback/engine.fixture';
import { StubEngine } from '#tv/shared/playback/stub-engine.fixture';
import { read, recordedInto } from './engine-journal.fixture';

const CLIENT = fakeClient();
const FILM = bilingual(movie('film'));
const UHD = { ...FILM, video: pictureOf({ width: 3840, height: 2160 }) };
const ASKED = new Set(['position()', 'canChangeRate()']);

interface Opened {
  startSec?: number;
  surface?: Surface;
  item?: MediaItem;
  audioLanguage?: string;
}

function fakeBackend(journal: string[], surface: Surface) {
  const built: { engine: StubEngine; on: EngineListeners }[] = [];
  const frames: (FrameSize | undefined)[] = [];
  const backend: PlaybackBackend = {
    planEngine: (_item, _env, pref) => ({
      eng: pref,
      surface,
      playbackMode: 'direct',
      deviceLabel: 'a television',
      rebuildKey: pref,
    }),
    createTvEngine: ({ plan, item, startSec, rendition, capabilities, listeners }) => {
      frames.push(capabilities?.frameLimits?.h264);
      journal.push(`build ${plan.eng} ${item.id}@${startSec}#${rendition}`);
      const engine = new StubEngine();
      built.push({ engine, on: listeners });
      return recordedInto(journal, engine);
    },
    masterUrl: () => null,
    Surface: () => null,
    pictureInPicture: () => false,
  };
  return { backend, built, frames };
}

function shell(backend: PlaybackBackend, room: PlayerRoom | null) {
  return ({ children }: { children: ReactNode }) => (
    <PlaybackBackendProvider value={backend}>
      <PlayerRoomContext value={room}>{children}</PlayerRoomContext>
    </PlaybackBackendProvider>
  );
}

function open({ startSec = 79, surface = 'video', item = FILM, audioLanguage }: Opened = {}) {
  const journal: string[] = [];
  const { backend, built, frames } = fakeBackend(journal, surface);
  const view = renderHook((film: MediaItem) => useEngineLifecycle(CLIENT, film, audioLanguage), {
    wrapper: shell(backend, { session: null, startSec, see: () => undefined }),
    initialProps: item,
  });
  const hear = (event: keyof EngineListeners, value?: number) => {
    act(() => {
      Reflect.apply(built.at(-1)?.on[event] ?? vi.fn(), undefined, [value]);
    });
  };
  const lines = () => read(journal).filter((line) => !ASKED.has(line));
  return { ...view, built, frames, hear, lines };
}

const wait = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

function stuck() {
  const player = open();
  const engine = player.built[0]?.engine;
  if (!engine) {
    throw new Error('no engine was built');
  }
  engine.at = 100;
  engine.paused = false;
  engine.bufferedEnd = () => 200;
  player.lines();
  return player;
}

let complaints: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.useFakeTimers();
  complaints = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  complaints.mockRestore();
});

describe('useEngineLifecycle building an engine', () => {
  it('builds one where the film starts, then asks it for the soundtrack of the film', () => {
    const { lines } = open();

    expect(lines()).toEqual(['build auto film@79#1', 'setAudioRendition(1)']);
  });

  it('opens on the soundtrack in the language that is asked for', () => {
    const { result, lines } = open({ audioLanguage: 'en' });

    expect(result.current.audioIndex).toBe(0);
    expect(lines()).toEqual(['build auto film@79#0', 'setAudioRendition(0)']);
  });

  it('opens a film without a soundtrack on the first one', () => {
    const { result } = open({ item: movie('silent') });

    expect(result.current.audioIndex).toBe(0);
  });

  it('plays the first time the engine is ready, and never by itself after that', () => {
    const { hear, lines } = open();
    lines();

    hear('onReady');
    hear('onPlay');
    hear('onReady');

    expect(lines()).toEqual(['play()']);
  });

  it('builds none until it knows where the viewer left the film', async () => {
    const journal: string[] = [];
    const { backend } = fakeBackend(journal, 'video');
    const left = { itemId: FILM.id, positionMs: 60_000, durationMs: 360_000, watched: false };
    const client = Object.assign(
      fakeClient({ playback: { itemProgress: async () => ({ ...left, updatedAt: '' }) } }),
      { hasAuth: true },
    );

    renderHook(() => useEngineLifecycle(client, FILM), {
      wrapper: shell(backend, null),
    });
    const early = read(journal);
    await act(async () => undefined);

    expect(early).toEqual([]);
    expect(read(journal)[0]).toBe('build auto film@60#1');
  });

  it('waits for a surface the backend cannot draw on yet', () => {
    const journal: string[] = [];
    const { backend } = fakeBackend(journal, 'video');
    const unmounted: PlaybackBackend = { ...backend, createTvEngine: () => null };

    const { result } = renderHook(() => useEngineLifecycle(CLIENT, FILM), {
      wrapper: shell(unmounted, { session: null, startSec: 79, see: () => undefined }),
    });

    expect(result.current.engineRef.current).toBeNull();
    expect(result.current).toMatchObject({ ready: false, error: null, cur: 79 });
    expect(journal).toEqual([]);
  });

  it('closes the engine when the player goes away', () => {
    const { unmount, lines } = open();
    lines();

    unmount();

    expect(lines()).toEqual(['destroy()']);
  });

  it('closes the engine before it builds the one for the next film', () => {
    const { result, rerender, hear, lines } = open({ audioLanguage: 'en' });
    act(() => result.current.setAudio(1));
    hear('onReady');
    lines();

    rerender(bilingual(movie('next')));

    expect(lines()).toEqual([
      'destroy()',
      'build auto next@0#1',
      'setAudioRendition(1)',
      'setAudioRendition(0)',
    ]);
    expect(result.current).toMatchObject({ audioIndex: 0, ready: false });
  });

  it('rebuilds on the engine the viewer picks, where the film was', () => {
    const { result, built, lines } = open();
    const [first] = built;
    if (first) {
      first.engine.at = 200;
    }
    lines();

    act(() => result.current.setEngine('remux'));

    expect(lines()).toEqual(['destroy()', 'build remux film@200#1']);
    expect(result.current).toMatchObject({ enginePref: 'remux', cur: 200 });
  });

  it('starts at the beginning when another engine is picked before one was built', () => {
    const { result, lines } = open();
    result.current.engineRef.current = null;
    lines();

    act(() => result.current.setEngine('remux'));

    expect(lines()).toContain('build remux film@0#1');
  });

  it('rebuilds for the picture the viewer picks, where the film was, and only once', () => {
    const { result, built, frames, lines } = open({ item: UHD });
    const [first] = built;
    if (first) {
      first.engine.at = 200;
    }
    lines();

    act(() => result.current.setPictureQuality('1080p'));
    act(() => result.current.setPictureQuality('1080p'));

    expect(lines()).toEqual(['destroy()', 'build auto film@200#1']);
    expect(result.current).toMatchObject({ pictureQuality: '1080p', cur: 200 });
    expect(frames).toEqual([undefined, { width: 1920, height: 1080 }]);
  });

  it('keeps its engine when the viewer picks the one that is running', () => {
    const { result, lines } = open();
    lines();

    act(() => result.current.setEngine('auto'));

    expect(lines()).toEqual([]);
  });
});

describe('useEngineLifecycle hearing its engine', () => {
  it('keeps the start on the bar until the engine has reached it', () => {
    const { result, hear } = open();

    hear('onTime', 0);
    expect(result.current.cur).toBe(79);
    hear('onTime', 77);
    expect(result.current.cur).toBe(77);
    hear('onPlay');
    hear('onTime', 3);
    expect(result.current.cur).toBe(3);
  });

  it('takes the length and the buffer from the engine, and no length of zero', () => {
    const { result, hear } = open();

    hear('onDuration', 0);
    expect(result.current.dur).toBe(360);
    hear('onDuration', 400);
    hear('onBuffered', 120);

    expect(result.current).toMatchObject({ dur: 400, bufEnd: 120 });
  });

  it('says whether it plays and whether it waits', () => {
    const { result, hear } = open();
    expect(result.current).toMatchObject({ playing: false, waiting: true });

    hear('onPlay');
    expect(result.current).toMatchObject({ playing: true, waiting: false });
    hear('onWaiting');
    expect(result.current).toMatchObject({ playing: true, waiting: true });
    hear('onPlaying');
    hear('onPause');

    expect(result.current).toMatchObject({ playing: false, waiting: false });
  });

  it('takes only a real shape for the picture, and forgets it with the engine', () => {
    const { result, hear } = open();

    hear('onAspect', 2.4);
    expect(result.current.decodedAspect).toBe(2.4);
    hear('onAspect', Number.POSITIVE_INFINITY);
    expect(result.current.decodedAspect).toBeUndefined();
    hear('onAspect', 2.4);
    act(() => result.current.setEngine('remux'));

    expect(result.current.decodedAspect).toBeUndefined();
  });

  it('counts the ends and the new surfaces, and learns there is no filter', () => {
    const { result, hear } = open();
    expect(result.current.audioFilterSupported).toBe(true);

    hear('onEnded');
    hear('onSurfaceChange');
    hear('onSurfaceChange');
    hear('onAudioFilterUnavailable');

    expect(result.current).toMatchObject({
      endedNonce: 1,
      surfaceNonce: 2,
      audioFilterSupported: false,
    });
  });

  it('stops waiting on a failure, and forgets the failure once the film is ready', () => {
    const { result, hear } = open();

    hear('onError');
    expect(result.current.error).toEqual({
      messageKey: 'player.cantPlay',
      hintKey: 'player.cantPlayHint',
    });
    expect(result.current.waiting).toBe(false);
    hear('onReady');

    expect(result.current.error).toBeNull();
  });
});

describe('useEngineLifecycle watching a picture that stands still', () => {
  it('pushes the engine on and says it waits, once the film was ready', () => {
    const { result, hear, lines } = stuck();
    hear('onReady');
    hear('onPlay');

    wait(60_000);

    expect(lines()).toContain('nudge()');
    expect(result.current.waiting).toBe(true);
  });

  it('leaves an engine that is still loading alone', () => {
    const { lines } = stuck();

    wait(10_000);

    expect(lines()).not.toContain('nudge()');
  });
});

describe('useEngineLifecycle waiting for a film that never loads', () => {
  it.each<[Surface, number]>([
    ['video', 15_000],
    ['vlc', 15_000],
    ['mpv', 30_000],
  ])('gives up on %s after %i ms of silence', (surface, graceMs) => {
    const { result } = open({ surface });

    wait(graceMs - 1);
    expect(result.current.error).toBeNull();
    wait(1);

    expect(result.current.error).not.toBeNull();
  });

  it('starts counting again each time the engine says it is buffering', () => {
    const { result, hear } = open();

    wait(14_999);
    hear('onWaiting');
    wait(14_999);

    expect(result.current.error).toBeNull();
  });

  it.each<[Surface, string]>([
    ['video', 'player.av1Unsupported'],
    ['mpv', 'player.cantPlay'],
  ])('says why on %s, where the codecs of the page decide it', (surface, messageKey) => {
    const video = { codec: 'av1', width: 1920, height: 1080, hdr: false, bitDepth: 8 };
    const { result } = open({ surface, item: { ...FILM, video } });

    wait(30_000);

    expect(result.current.error).toMatchObject({ messageKey });
  });

  it('leaves AVPlay alone, because it reports its own failures', () => {
    const { result } = open({ surface: 'avplay' });

    wait(60_000);

    expect(result.current.error).toBeNull();
  });

  it('stops counting once the film is ready', () => {
    const { result, hear } = open();
    hear('onReady');

    wait(60_000);

    expect(result.current.error).toBeNull();
  });

  it('writes down what the element was doing', () => {
    const { result } = open();
    const video = document.createElement('video');
    video.src = 'https://kroma.test/film.mp4';
    Object.defineProperty(video, 'error', { value: { code: 4, message: 'no decoder' } });
    result.current.videoRef.current = video;

    wait(15_000);

    expect(complaints).toHaveBeenCalledExactlyOnceWith(
      '[KROMA] stream did not load in 15s: networkState=0 readyState=0 ' +
        'errorCode=4 no decoder src=https://kroma.test/film.mp4',
    );
  });

  it('writes down that there was no element, or that mpv stayed silent', () => {
    open();
    wait(15_000);
    open({ surface: 'mpv' });
    wait(30_000);

    expect(complaints.mock.calls).toEqual([
      [
        '[KROMA] stream did not load in 15s: networkState=undefined readyState=undefined ' +
          'errorCode=-  src=(none)',
      ],
      ['[KROMA] mpv engine did not signal ready in 30s'],
    ]);
  });
});
