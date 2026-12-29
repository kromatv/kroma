import type { MediaItem } from '@kromatv/client/media';
import type { PlaybackPing } from '@kromatv/client/playback';
import { fakeClient } from '@kromatv/client/test';
import { I18nProvider } from '@kromatv/ui';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type PlaybackBackend,
  PlaybackBackendProvider,
} from '#tv/features/playback/player/playback-backend';
import { useDirectPlayback } from '#tv/features/playback/player/use-direct-playback.hook';
import { type PlayerRoom, PlayerRoomContext } from '#tv/features/playback/room/player-room';
import { bilingual, movie } from '#tv/shared/playback/engine.fixture';
import { fakeTvBackend } from './tv-backend.fixture';

const FILM = bilingual(movie('film'));

const ROOM: PlayerRoom = { session: null, startSec: 100, see: () => undefined };

class SilentSocket {
  static last: SilentSocket | null = null;
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: ((frame: { data: string }) => void) | null = null;
  constructor() {
    SilentSocket.last = this;
  }
  readonly send = vi.fn();
  readonly close = vi.fn();
}

function signedIn() {
  const beats: PlaybackPing[] = [];
  const saved: number[] = [];
  const client = fakeClient({
    playback: {
      ping: async (beat) => {
        beats.push(beat);
      },
      stop: async () => undefined,
      save: async (_id, positionMs) => {
        saved.push(positionMs);
        return { watched: false };
      },
      markWatched: async () => undefined,
    },
  });
  return {
    client: Object.assign(client, { hasAuth: true, sessionToken: 'a-token' }),
    beats,
    saved,
  };
}

function shell(backend: PlaybackBackend) {
  return ({ children }: { children: ReactNode }) => (
    <I18nProvider locale="en">
      <PlaybackBackendProvider value={backend}>
        <PlayerRoomContext value={ROOM}>{children}</PlayerRoomContext>
      </PlaybackBackendProvider>
    </I18nProvider>
  );
}

function open(item: MediaItem = FILM) {
  const { backend, built } = fakeTvBackend();
  const { client, beats, saved } = signedIn();
  const view = renderHook(() => useDirectPlayback(client, item), { wrapper: shell(backend) });
  const last = built.at(-1);
  if (!last) {
    throw new Error('no engine was built');
  }
  return { ...view, ...last, beats, saved };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', SilentSocket);
});
afterEach(() => {
  SilentSocket.last = null;
});

describe('playing and pausing a title', () => {
  it('pauses the engine that plays and plays the one that is paused', () => {
    const { result, engine } = open();

    act(() => result.current.togglePlay());
    const afterOne = engine.isPaused();
    act(() => result.current.togglePlay());

    expect(afterOne).toBe(false);
    expect(engine.isPaused()).toBe(true);
  });

  it('does nothing once the engine is gone', () => {
    const { result, unmount, engine } = open();
    const { togglePlay, seekTo, getPosition, setPlaneRect, setAudioFilter } = result.current;

    unmount();
    togglePlay();
    act(() => {
      seekTo(500);
      setPlaneRect(null);
      setAudioFilter('night');
    });

    expect(getPosition()).toBe(0);
    expect(engine.isPaused()).toBe(true);
    expect(engine.seeks).toEqual([]);
  });

  it('says how the title plays, for the bar and for the server', () => {
    const { result } = open();

    expect(result.current).toMatchObject({
      surface: 'video',
      audioTracks: FILM.audioTracks,
      terminated: null,
      seekNonce: 0,
      seekPreview: null,
    });
  });
});

describe('seeking in a title', () => {
  it('moves the bar at once and the engine with it', () => {
    const { result, engine } = open();

    act(() => result.current.seekTo(500));

    expect(engine.seeks).toEqual([500]);
    expect(result.current.cur).toBe(500);
    expect(result.current.seekNonce).toBe(1);
  });

  it.each([
    ['half a second before the end', 9000, 7199.5],
    ['at the start', -20, 0],
  ])('stops %s', (_where, asked, landed) => {
    const { result, engine } = open();

    act(() => result.current.seekTo(asked));

    expect(engine.seeks).toEqual([landed]);
  });

  it('skips from where the engine is', () => {
    const { result, engine } = open();
    engine.at = 300;

    act(() => result.current.skip(-10));

    expect(engine.seeks).toEqual([290]);
  });

  it('ends where the catalog says while the engine knows no length', () => {
    const { result, engine } = open();
    vi.spyOn(engine, 'duration').mockReturnValue(0);

    act(() => result.current.seekTo(9000));

    expect(engine.seeks).toEqual([359.5]);
  });

  it('stops the bar at the end of the catalog while there is no engine', () => {
    const { result, engine } = open();
    result.current.engineRef.current = null;

    act(() => result.current.seekTo(9000));

    expect(result.current.cur).toBe(359.5);
    expect(engine.seeks).toEqual([]);
  });

  it('goes as far as asked while nobody knows a length', () => {
    const { result, engine } = open({ ...FILM, durationMs: null });
    vi.spyOn(engine, 'duration').mockReturnValue(0);

    act(() => result.current.seekTo(9000));

    expect(engine.seeks).toEqual([9000]);
  });

  it('shows where a scrub would land and seeks once it is let go', () => {
    const { result, engine } = open();

    act(() => result.current.scrubPreview(1200));
    const previewed = result.current.seekPreview;
    const seeksBefore = [...engine.seeks];
    act(() => result.current.scrubCommit());

    expect(previewed).toBe(1200);
    expect(seeksBefore).toEqual([]);
    expect(engine.seeks).toEqual([1200]);
    expect(result.current.seekPreview).toBeNull();
  });
});

describe('handing the picture and the sound on to the engine', () => {
  it('passes the box of the picture and the filter of the sound', () => {
    const { result, engine } = open();
    const setRect = vi.fn();
    const setAudioFilter = vi.fn();
    Object.assign(engine, { setRect, setAudioFilter });
    const box = { x: 1, y: 2, w: 3, h: 4 };

    act(() => {
      result.current.setPlaneRect(box);
      result.current.setAudioFilter('night');
    });

    expect(setRect).toHaveBeenCalledExactlyOnceWith(box);
    expect(setAudioFilter).toHaveBeenCalledExactlyOnceWith('night');
  });
});

describe('what the server hears of a title that plays', () => {
  it('tells it plays, then waits, then is paused, with the track that is heard', async () => {
    const { on, beats } = open();

    await act(async () => on.onPlay());
    await act(async () => on.onWaiting());
    await act(async () => on.onPause());

    expect(beats.map((beat) => beat.state)).toEqual(['playing', 'buffering', 'paused']);
    expect(beats[0]).toMatchObject({
      positionMs: 100_000,
      mode: 'direct',
      device: 'a television',
      audio: expect.stringContaining('Français'),
    });
  });

  it('keeps the place when the title is paused', async () => {
    const { on, saved, engine } = open();
    await act(async () => on.onPlay());
    saved.length = 0;
    engine.at = 640;

    await act(async () => on.onPause());

    expect(saved).toEqual([640_000]);
  });

  it('keeps the place as the viewer leaves, before the engine is closed', async () => {
    const { on, saved, engine, unmount } = open();
    await act(async () => on.onPlay());
    saved.length = 0;
    engine.at = 640;

    unmount();

    expect(saved).toEqual([640_000]);
  });

  it.each([
    ['with what it says', '  An admin stopped it  ', 'An admin stopped it'],
    ['with nothing to say', '   ', ''],
  ])('pauses when the server ends the viewing %s', async (_how, message, shown) => {
    const { result, on, engine, beats } = open();
    await act(async () => on.onPlay());
    engine.play();
    const sessionId = beats[0]?.sessionId;
    const data = JSON.stringify({ type: 'playback.terminate', sessionId, message });

    await act(async () => SilentSocket.last?.onmessage?.({ data }));

    expect(engine.isPaused()).toBe(true);
    expect(result.current.terminated).toBe(shown);
  });
});
