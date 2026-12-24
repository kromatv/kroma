import { describe, expect, it, vi } from 'vitest';
import {
  attachHlsRecovery,
  driveStallRecovery,
  type HlsClassLike,
  recoverMse,
  streamRefusal,
} from './playback-stall';
import { STALL_POLL_MS } from './stall-watch';

const HLS_CLASS: HlsClassLike = {
  Events: { ERROR: 'hlsError' },
  ErrorTypes: { NETWORK_ERROR: 'networkError', MEDIA_ERROR: 'mediaError' },
};

type HlsErrorData = { type: string; fatal: boolean; response?: { code?: number } };

const unset = () => undefined;

function fakeHls() {
  let listener: (event: string, data: HlsErrorData) => void = unset;
  const hls = {
    on: (_event: string, fn: typeof listener) => {
      listener = fn;
    },
    startLoad: vi.fn(),
    recoverMediaError: vi.fn(),
  };

  return {
    hls,
    fire: (type: string, fatal = true, code?: number) =>
      listener('hlsError', { type, fatal, response: code === undefined ? undefined : { code } }),
  };
}

describe('attachHlsRecovery', () => {
  it('reloads on a fatal network error and recovers a fatal media one', () => {
    const giveUp = vi.fn();
    const { hls, fire } = fakeHls();
    attachHlsRecovery(HLS_CLASS, hls, giveUp);

    fire('networkError');
    fire('mediaError');

    expect(hls.startLoad).toHaveBeenCalledTimes(1);
    expect(hls.recoverMediaError).toHaveBeenCalledTimes(1);
    expect(giveUp).not.toHaveBeenCalled();
  });

  it('leaves a non-fatal error to hls.js', () => {
    const giveUp = vi.fn();
    const { hls, fire } = fakeHls();
    attachHlsRecovery(HLS_CLASS, hls, giveUp);

    fire('mediaError', false);

    expect(hls.recoverMediaError).not.toHaveBeenCalled();
    expect(giveUp).not.toHaveBeenCalled();
  });

  it('gives up once the same failure has survived its recoveries', () => {
    const giveUp = vi.fn();
    const { hls, fire } = fakeHls();
    attachHlsRecovery(HLS_CLASS, hls, giveUp);

    fire('mediaError');
    fire('mediaError');
    fire('mediaError');

    expect(hls.recoverMediaError).toHaveBeenCalledTimes(2);
    expect(giveUp).toHaveBeenCalledTimes(1);
  });

  it('forgives a failure the film has since played through', () => {
    const giveUp = vi.fn();
    const { hls, fire } = fakeHls();
    attachHlsRecovery(HLS_CLASS, hls, giveUp);
    const clock = vi.spyOn(Date, 'now');

    clock.mockReturnValue(0);
    fire('mediaError');
    fire('mediaError');
    clock.mockReturnValue(120_000);
    fire('mediaError');

    expect(hls.recoverMediaError).toHaveBeenCalledTimes(3);
    expect(giveUp).not.toHaveBeenCalled();
    clock.mockRestore();
  });

  it('hands a request the server refused to the caller instead of reloading it', () => {
    const giveUp = vi.fn();
    const refused = vi.fn();
    const { hls, fire } = fakeHls();
    attachHlsRecovery(HLS_CLASS, hls, giveUp, refused);

    fire('networkError', true, 401);

    expect(refused).toHaveBeenCalledWith(401);
    expect(hls.startLoad).not.toHaveBeenCalled();
    expect(giveUp).not.toHaveBeenCalled();
  });

  it('reloads a refused request where the caller has no answer to a refusal', () => {
    const { hls, fire } = fakeHls();
    attachHlsRecovery(HLS_CLASS, hls, vi.fn());

    fire('networkError', true, 401);

    expect(hls.startLoad).toHaveBeenCalledTimes(1);
  });

  it('counts the recoveries of each class of failure on its own', () => {
    const giveUp = vi.fn();
    const { hls, fire } = fakeHls();
    attachHlsRecovery(HLS_CLASS, hls, giveUp);

    fire('networkError');
    fire('networkError');
    fire('mediaError');

    expect(hls.recoverMediaError).toHaveBeenCalledTimes(1);
    expect(giveUp).not.toHaveBeenCalled();
  });

  it('gives up at once on a fatal failure it has no recovery for', () => {
    const giveUp = vi.fn();
    const { hls, fire } = fakeHls();
    attachHlsRecovery(HLS_CLASS, hls, giveUp);

    fire('muxError');

    expect(giveUp).toHaveBeenCalledTimes(1);
  });

  it('still reloads a server error, which a retry may get past', () => {
    const refused = vi.fn();
    const { hls, fire } = fakeHls();
    attachHlsRecovery(HLS_CLASS, hls, vi.fn(), refused);

    fire('networkError', true, 503);

    expect(hls.startLoad).toHaveBeenCalledTimes(1);
    expect(refused).not.toHaveBeenCalled();
  });
});

describe('streamRefusal', () => {
  it('calls a refused credential denied and a vanished title missing', () => {
    expect([401, 403].map((s) => streamRefusal(s))).toEqual(['denied', 'denied']);
    expect([404, 410].map((s) => streamRefusal(s))).toEqual(['missing', 'missing']);
  });

  it('leaves a status a retry may get past alone', () => {
    expect([200, 206, 429, 500, 503].map((s) => streamRefusal(s))).toEqual([
      null,
      null,
      null,
      null,
      null,
    ]);
  });
});

describe('recoverMse', () => {
  it('asks Shaka to retry its stream, and answers what Shaka did', () => {
    const { hls } = fakeHls();
    const shaka = { retryStreaming: vi.fn(() => false) };

    const recovered = recoverMse(shaka, hls);

    expect(recovered).toBe(false);
    expect(hls.recoverMediaError).not.toHaveBeenCalled();
  });

  it('recovers the media error where only hls.js is attached', () => {
    const { hls } = fakeHls();

    const recovered = recoverMse(null, hls);

    expect(recovered).toBe(true);
    expect(hls.recoverMediaError).toHaveBeenCalledTimes(1);
  });

  it('leaves the caller to start over where no engine is attached', () => {
    expect(recoverMse(null, null)).toBe(false);
  });
});

function target(over: Partial<Record<string, unknown>> = {}) {
  let at = 100;
  const calls = {
    sample: () => ({ currentTime: at, bufferedEnd: at + 60, paused: false }),
    nudge: vi.fn(() => {
      at += 0.1;
    }),
    recover: vi.fn(() => true),
    restart: vi.fn(),
    ...over,
  };
  return { calls, move: (by: number) => (at += by) };
}

describe('driveStallRecovery', () => {
  it('climbs the ladder in order and stops the interval when told', () => {
    vi.useFakeTimers();
    const t = target({ nudge: vi.fn() });

    const stop = driveStallRecovery(t.calls, vi.fn());
    vi.advanceTimersByTime(STALL_POLL_MS * 18);
    stop();
    vi.advanceTimersByTime(STALL_POLL_MS * 18);

    expect(t.calls.nudge).toHaveBeenCalledTimes(2);
    expect(t.calls.recover).toHaveBeenCalledTimes(1);
    expect(t.calls.restart).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('falls through to a fresh source when the recovery declines', () => {
    vi.useFakeTimers();
    const t = target({ nudge: vi.fn(), recover: vi.fn(() => false) });

    driveStallRecovery(t.calls, vi.fn());
    vi.advanceTimersByTime(STALL_POLL_MS * 14);

    expect(t.calls.recover).toHaveBeenCalledTimes(1);
    expect(t.calls.restart).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('reports the stuck state, and clears it on the way out', () => {
    vi.useFakeTimers();
    const t = target({ nudge: vi.fn() });
    const onStalled = vi.fn();

    const stop = driveStallRecovery(t.calls, onStalled);
    vi.advanceTimersByTime(STALL_POLL_MS * 6);
    const whileStuck = onStalled.mock.calls.at(-1)?.[0];
    stop();

    expect(whileStuck).toBe(true);
    expect(onStalled).toHaveBeenLastCalledWith(false);
    vi.useRealTimers();
  });

  it('polls nothing into the watch while the target has no sample', () => {
    vi.useFakeTimers();
    const t = target({ sample: () => null, nudge: vi.fn() });

    driveStallRecovery(t.calls, vi.fn());
    vi.advanceTimersByTime(STALL_POLL_MS * 18);

    expect(t.calls.nudge).not.toHaveBeenCalled();
    expect(t.calls.restart).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('holds a restart to one per cooldown', () => {
    vi.useFakeTimers();
    const t = target({ nudge: vi.fn() });

    driveStallRecovery(t.calls, vi.fn());
    vi.advanceTimersByTime(STALL_POLL_MS * 18);
    t.move(5);
    vi.advanceTimersByTime(STALL_POLL_MS);
    t.move(5);
    vi.advanceTimersByTime(STALL_POLL_MS);
    vi.advanceTimersByTime(STALL_POLL_MS * 18);

    expect(t.calls.restart).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});
