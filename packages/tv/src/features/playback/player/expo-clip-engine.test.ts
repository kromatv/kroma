import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeListeners } from '#tv/shared/playback/engine.fixture';
import { ExpoClipEngine } from './expo-clip-engine';

const { players, FakePlayer } = vi.hoisted(() => {
  class RecordedPlayer {
    uri: string;
    currentTime = 0;
    duration = 0;
    playing = false;
    playbackRate = 1;
    timeUpdateEventInterval = 0;
    released = false;
    handlers = new Map<string, ((payload: never) => void)[]>();

    constructor(uri: string) {
      this.uri = uri;
    }

    play(): void {
      this.playing = true;
    }
    pause(): void {
      this.playing = false;
    }
    release(): void {
      this.released = true;
    }
    addListener(event: string, handler: (payload: never) => void): { remove(): void } {
      this.handlers.set(event, [...(this.handlers.get(event) ?? []), handler]);
      return {
        remove: () =>
          this.handlers.set(
            event,
            (this.handlers.get(event) ?? []).filter((h) => h !== handler),
          ),
      };
    }
    emit(event: string, payload: unknown = {}): void {
      for (const handler of this.handlers.get(event) ?? []) {
        handler(payload as never);
      }
    }
  }
  return { players: [] as RecordedPlayer[], FakePlayer: RecordedPlayer };
});

vi.mock('expo-video', () => ({
  createVideoPlayer: (source: { uri: string }) => {
    const player = new FakePlayer(source.uri);
    players.push(player);
    return player;
  },
}));

const TRAILER = 'http://kroma.test/api/trailers/tv/1399/KPLWWIOCOOQ/stream?t=tk';

function opened() {
  const listeners = fakeListeners();
  const engine = new ExpoClipEngine(TRAILER, listeners);
  const [player] = players.slice(-1);
  if (!player) {
    throw new Error('the engine opened no player');
  }
  return { engine, listeners, player };
}

afterEach(() => {
  players.length = 0;
});

describe('a clip on the platform player', () => {
  it('opens the file it was given as it is', () => {
    const { player } = opened();

    expect(player.uri).toBe(TRAILER);
  });

  it('tells the surface its player is there to draw', () => {
    const { listeners } = opened();

    expect(listeners.onSurfaceChange).toHaveBeenCalled();
  });

  it('is ready, with its length, once the player can play', () => {
    const { listeners, player } = opened();
    player.duration = 150;

    player.emit('statusChange', { status: 'readyToPlay' });

    expect(listeners.onReady).toHaveBeenCalled();
    expect(listeners.onDuration).toHaveBeenCalledWith(150);
  });

  it('fails when the player cannot open the file', () => {
    const { listeners, player } = opened();

    player.emit('statusChange', { status: 'error' });

    expect(listeners.onError).toHaveBeenCalled();
  });

  it('waits while the player loads, and no longer once it can play', () => {
    const { listeners, player } = opened();

    player.emit('statusChange', { status: 'loading' });
    expect(listeners.onWaiting).toHaveBeenCalledOnce();
    expect(listeners.onPlaying).not.toHaveBeenCalled();
    player.emit('statusChange', { status: 'readyToPlay' });

    expect(listeners.onPlaying).toHaveBeenCalledOnce();
  });

  it('says nothing of a player that is idle', () => {
    const { listeners, player } = opened();

    player.emit('statusChange', { status: 'idle' });

    expect(listeners.onWaiting).not.toHaveBeenCalled();
    expect(listeners.onError).not.toHaveBeenCalled();
    expect(listeners.onReady).not.toHaveBeenCalled();
  });

  it('says whether the player plays', () => {
    const { listeners, player } = opened();

    player.emit('playingChange', { isPlaying: true });
    expect(listeners.onPlay).toHaveBeenCalledOnce();
    expect(listeners.onPause).not.toHaveBeenCalled();
    player.emit('playingChange', { isPlaying: false });

    expect(listeners.onPause).toHaveBeenCalledOnce();
  });

  it('reports the playhead and how far ahead it holds', () => {
    const { engine, listeners, player } = opened();

    player.emit('timeUpdate', { currentTime: 12, bufferedPosition: 40 });

    expect(listeners.onTime).toHaveBeenCalledWith(12);
    expect(listeners.onBuffered).toHaveBeenCalledWith(40);
    expect(engine.bufferedEnd()).toBe(40);
  });

  it('gives its length once, and again only when it changes', () => {
    const { engine, listeners, player } = opened();

    for (const duration of [0, Number.NaN, 150, 150, 151]) {
      player.duration = duration;
      player.emit('timeUpdate', { currentTime: 1, bufferedPosition: 2 });
    }

    expect(listeners.onDuration).toHaveBeenCalledTimes(2);
    expect(engine.duration()).toBe(151);
  });

  it('draws the picture at the shape of its video track', () => {
    const { listeners, player } = opened();

    player.emit('videoTrackChange', { videoTrack: { size: { width: 1920, height: 800 } } });

    expect(listeners.onAspect).toHaveBeenCalledWith(2.4);
  });

  it.each([[null], [{ size: null }], [{ size: { width: 1920, height: 0 } }]])(
    'keeps the shape it has when the track is %j',
    (videoTrack) => {
      const { listeners, player } = opened();

      player.emit('videoTrackChange', { videoTrack });

      expect(listeners.onAspect).not.toHaveBeenCalled();
    },
  );

  it('says it ended when the file runs out', () => {
    const { listeners, player } = opened();

    player.emit('playToEnd');

    expect(listeners.onEnded).toHaveBeenCalled();
  });

  it('pauses the player it opened', () => {
    const { engine } = opened();
    engine.play();

    engine.pause();

    expect(engine.isPaused()).toBe(true);
  });

  it('seeks within the file', () => {
    const { engine } = opened();

    engine.seekTo(30);

    expect(engine.position()).toBe(30);
  });

  it('plays at the rate it is asked for', () => {
    const { engine, player } = opened();

    engine.setRate(1.25);

    expect(player.playbackRate).toBe(1.25);
  });

  it('releases its player when it is destroyed', () => {
    const { engine, player } = opened();

    engine.destroy();

    expect(player.released).toBe(true);
  });

  it('is destroyed quietly when its player is already gone', () => {
    const { engine, player } = opened();
    player.pause = () => {
      throw new Error('released');
    };

    expect(() => engine.destroy()).not.toThrow();
  });

  it('hears nothing from its player once destroyed', () => {
    const { engine, listeners, player } = opened();
    engine.destroy();

    player.emit('playToEnd');

    expect(listeners.onEnded).not.toHaveBeenCalled();
  });
});
