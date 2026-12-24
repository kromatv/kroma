// @vitest-environment jsdom
import { fakeVideo } from '@kromatv/core/test';
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { movie } from '#web/features/playback/controller/use-video-playback.fixture';

type Heartbeat = Parameters<typeof import('@kromatv/ui').usePlaybackHeartbeat>[0];

const H = vi.hoisted((): { beats: Heartbeat[]; user: { id: string } | null } => ({
  beats: [],
  user: null,
}));

vi.mock('@kromatv/ui', () => ({
  usePlaybackHeartbeat: (beat: Heartbeat) => {
    H.beats.push(beat);
  },
}));
vi.mock('#web/shared/lib/providers/auth', () => ({
  useAuth: () => ({ client: {}, user: H.user }),
}));

const { usePlaybackSession } = await import('#web/features/playback/use-playback-session.hook');

type Session = Parameters<typeof usePlaybackSession>[0];

function beatOf(over: Partial<Session> = {}): Heartbeat {
  const session: Session = {
    item: movie(),
    getPosition: () => 12,
    videoRef: { current: null },
    baseSec: 0,
    playing: true,
    waiting: false,
    mode: 'direct',
    ...over,
  };
  renderHook(() => usePlaybackSession(session));
  const beat = H.beats.at(-1);
  if (!beat) {
    throw new Error('no heartbeat was set up');
  }
  return beat;
}

const buffering = (currentTime: number, ranges: [number, number][]) => {
  const video = fakeVideo({ currentTime });
  video.setBuffered(ranges);
  return { current: video.el };
};

function named(userAgent: string) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  const { player, device } = beatOf();
  return { player, device };
}

beforeEach(() => {
  H.beats.length = 0;
  H.user = { id: 'u1' };
});

describe('usePlaybackSession', () => {
  it('reports a signed-in viewing with its length and its mode', () => {
    const beat = beatOf({ mode: 'remux' });

    expect(beat).toMatchObject({ enabled: true, itemId: 'm1', durationMs: 100_000, mode: 'remux' });
    expect(beat.getPosition()).toBe(12);
  });

  it('reports nothing while nobody is signed in', () => {
    H.user = null;

    expect(beatOf().enabled).toBe(false);
  });

  it('says it does not know the length of a title that has none', () => {
    expect(beatOf({ item: movie({ durationMs: undefined }) }).durationMs).toBeNull();
  });

  it.each([
    ['paused', { playing: false, waiting: true }],
    ['buffering', { playing: true, waiting: true }],
    ['playing', { playing: true, waiting: false }],
  ])('reads a viewing as %s', (state, over) => {
    expect(beatOf(over).getState()).toBe(state);
  });

  it('reports the end of the range the playhead is in, on the clock of the title', () => {
    const videoRef = buffering(12, [
      [0, 5],
      [10, 30],
      [40, 50],
    ]);

    expect(beatOf({ videoRef, baseSec: 100 }).getBuffered?.()).toBe(130);
  });

  it('reports no buffer for a playhead outside every range, or without an element', () => {
    expect(beatOf({ videoRef: buffering(7, [[0, 5]]) }).getBuffered?.()).toBeUndefined();
    expect(beatOf().getBuffered?.()).toBeUndefined();
  });

  it('pings again when the state or a track changes', () => {
    const plain = beatOf().pingSignal;
    const labelled = beatOf({ audioLabel: 'English', subtitleLabel: 'Off' });

    expect(plain).toBe('true|false||');
    expect(labelled.pingSignal).toBe('true|false|English|Off');
    expect(labelled.getAudio?.()).toBe('English');
    expect(labelled.getSubtitle?.()).toBe('Off');
  });

  it('hands over the message of an administrator who stops it', () => {
    const onTerminated = vi.fn();

    beatOf({ onTerminated }).onTerminated?.('enough');

    expect(onTerminated).toHaveBeenCalledWith('enough');
    expect(() => beatOf().onTerminated?.('enough')).not.toThrow();
  });
});

describe('usePlaybackSession naming the browser', () => {
  it.each([
    ['Mozilla/5.0 (Windows NT 10.0) Chrome/140 Safari/537 Edg/140', 'Edge', 'Windows'],
    ['Mozilla/5.0 (X11; Linux x86_64) Gecko/2010 Firefox/140', 'Firefox', 'Linux'],
    ['Mozilla/5.0 (Linux; Android 16) Chrome/140 Mobile Safari/537', 'Chrome', 'Android'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 15) Version/26 Safari/605', 'Safari', 'macOS'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 26 like Mac OS X) Safari/604', 'Safari', 'iOS'],
    ['curl/8', 'Navigateur', 'Web'],
  ])('reads %s', (userAgent, player, device) => {
    expect(named(userAgent)).toEqual({ player, device });
  });

  it('has a name where there is no navigator', () => {
    vi.stubGlobal('navigator', undefined);

    const { player, device } = beatOf();

    expect({ player, device }).toEqual({ player: 'KROMA Web', device: 'Navigateur' });
  });
});
