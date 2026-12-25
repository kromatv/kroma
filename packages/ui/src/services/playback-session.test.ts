import { KromaApiError, type KromaClient } from '@kromatv/client';
import { ItemId } from '@kromatv/client/media';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isStoppedByServer,
  type PlaybackReport,
  PlaybackSession,
  playbackSessionId,
} from './playback-session';

type Playback = KromaClient['playback'];

const START = new Date('2026-01-01T00:00:00Z').getTime();
const ID = playbackSessionId('web', 'mount');

function server(ping: Playback['ping'] = () => Promise.resolve()) {
  return { ping: vi.fn(ping), stop: vi.fn<Playback['stop']>(() => Promise.resolve()) };
}

const report =
  (positionMs: number, state: PlaybackReport['state'] = 'playing') =>
  () => ({
    itemId: ItemId.parse('item-1'),
    positionMs,
    state,
  });

const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers({ now: START });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('playbackSessionId', () => {
  it('says the platform and the moment, and keeps only letters and digits of the mount', () => {
    expect(playbackSessionId('tv', '«r1:»_B')).toBe(`tv-${START.toString(36)}-r1B`);
  });
});

describe('isStoppedByServer', () => {
  it('is true for a 410 only', () => {
    const gone = new KromaApiError(410, 'gone');
    const missing = new KromaApiError(404, 'missing');

    expect(isStoppedByServer(gone)).toBe(true);
    expect(isStoppedByServer(missing)).toBe(false);
    expect(isStoppedByServer({ status: 410 })).toBe(false);
  });
});

describe('a beat', () => {
  it('carries the session and the report', () => {
    const playback = server();
    const session = new PlaybackSession(ID, vi.fn());

    session.beat(playback, report(12_000));

    expect(playback.ping).toHaveBeenCalledExactlyOnceWith({
      sessionId: ID,
      itemId: 'item-1',
      positionMs: 12_000,
      state: 'playing',
    });
  });

  it('waits for the picture to move before it opens the session', () => {
    const playback = server();
    const session = new PlaybackSession(ID, vi.fn());

    session.beat(playback, report(0, 'buffering'));
    session.beat(playback, report(0, 'paused'));

    expect(playback.ping).not.toHaveBeenCalled();
  });

  it('keeps an open session alive through a pause', () => {
    const playback = server();
    const session = new PlaybackSession(ID, vi.fn());
    session.beat(playback, report(5000));
    vi.setSystemTime(START + 29_999);

    session.beat(playback, report(5000, 'paused'));

    expect(playback.ping).toHaveBeenCalledTimes(2);
  });

  it('is dropped once the server has forgotten the session and the playhead has not moved', () => {
    const playback = server();
    const session = new PlaybackSession(ID, vi.fn());
    session.beat(playback, report(5000));
    vi.setSystemTime(START + 30_000);

    session.beat(playback, report(5000));

    expect(playback.ping).toHaveBeenCalledTimes(1);
  });

  it('opens the session again when the playhead moved while the server forgot it', () => {
    const playback = server();
    const session = new PlaybackSession(ID, vi.fn());
    session.beat(playback, report(5000));
    vi.setSystemTime(START + 60_000);

    session.beat(playback, report(6000));

    expect(playback.ping).toHaveBeenCalledTimes(2);
  });

  it('does not open the session again for a title moved while it is paused', () => {
    const playback = server();
    const session = new PlaybackSession(ID, vi.fn());
    session.beat(playback, report(5000));
    vi.setSystemTime(START + 60_000);

    session.beat(playback, report(6000, 'paused'));

    expect(playback.ping).toHaveBeenCalledTimes(1);
  });

  it('counts the silence from the last beat that was sent', () => {
    const playback = server();
    const session = new PlaybackSession(ID, vi.fn());
    session.beat(playback, report(5000));
    vi.setSystemTime(START + 20_000);
    session.beat(playback, report(5000));
    vi.setSystemTime(START + 40_000);

    session.beat(playback, report(5000));

    expect(playback.ping).toHaveBeenCalledTimes(3);
  });
});

describe('an ending by the server', () => {
  it('is heard once, whether an event or a refused beat brings it', async () => {
    const onTerminated = vi.fn();
    const playback = server(() => Promise.reject(new KromaApiError(410, 'gone')));
    const session = new PlaybackSession(ID, onTerminated);
    session.beat(playback, report(5000));

    session.terminate('Stopped by an admin');
    await settle();

    expect(onTerminated).toHaveBeenCalledExactlyOnceWith('Stopped by an admin');
  });

  it('has no message when only the refused beat says it', async () => {
    const onTerminated = vi.fn();
    const playback = server(() => Promise.reject(new KromaApiError(410, 'gone')));
    const session = new PlaybackSession(ID, onTerminated);

    session.beat(playback, report(5000));
    await settle();

    expect(onTerminated).toHaveBeenCalledExactlyOnceWith('');
  });

  it('is not read into a beat that failed for another reason', async () => {
    const onTerminated = vi.fn();
    const playback = server(() => Promise.reject(new Error('offline')));
    const session = new PlaybackSession(ID, onTerminated);

    session.beat(playback, report(5000));
    await settle();

    expect(onTerminated).not.toHaveBeenCalled();
  });

  it('is followed by no beat and no stop', async () => {
    const playback = server();
    const session = new PlaybackSession(ID, vi.fn());
    const read = vi.fn(report(6000));
    session.beat(playback, report(5000));
    session.terminate('');

    session.beat(playback, read);
    session.close(playback);
    await settle();

    expect(read).not.toHaveBeenCalled();
    expect(playback.ping).toHaveBeenCalledTimes(1);
    expect(playback.stop).not.toHaveBeenCalled();
  });
});

describe('closing', () => {
  it('stops nothing when no beat was sent', async () => {
    const playback = server();
    const session = new PlaybackSession(ID, vi.fn());

    session.close(playback);
    await settle();

    expect(playback.stop).not.toHaveBeenCalled();
  });

  it('waits for the last beat to land', async () => {
    let land: (() => void) | undefined;
    const playback = server(() => new Promise<void>((resolve) => (land = resolve)));
    const session = new PlaybackSession(ID, vi.fn());
    session.beat(playback, report(5000));

    session.close(playback);
    await settle();
    const early = playback.stop.mock.calls.length;
    land?.();
    await settle();

    expect(early).toBe(0);
    expect(playback.stop).toHaveBeenCalledExactlyOnceWith(ID);
  });

  it('goes through after a beat that failed, and survives a stop that fails', async () => {
    const playback = server(() => Promise.reject(new Error('offline')));
    playback.stop.mockRejectedValue(new Error('offline'));
    const session = new PlaybackSession(ID, vi.fn());
    session.beat(playback, report(5000));

    session.close(playback);
    await settle();

    expect(playback.stop).toHaveBeenCalledExactlyOnceWith(ID);
  });
});
