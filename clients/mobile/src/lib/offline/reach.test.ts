import { KromaApiError } from '@kromatv/client';
import { onlineManager } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isUnreachable, type ReachPlatform, watchServerReach } from './reach';

interface Phone {
  platform: ReachPlatform;
  answers: boolean;
  network(connected: boolean): void;
  foreground(): void;
  probes(): number;
}

const NOTHING = () => undefined;
const NO_NETWORK = new TypeError('Network request failed');

function phone(start: Readonly<{ connected: boolean }> = { connected: true }): Phone {
  let onNetwork: (connected: boolean) => void = NOTHING;
  let onForeground: () => void = NOTHING;
  const probe = vi.fn((_signal: AbortSignal) =>
    state.answers ? Promise.resolve({}) : Promise.reject(NO_NETWORK),
  );
  const state: Phone = {
    answers: true,
    platform: {
      probe,
      connected: () => Promise.resolve(start.connected),
      onNetwork: (listener) => {
        onNetwork = listener;
        return () => undefined;
      },
      onForeground: (listener) => {
        onForeground = listener;
        return () => undefined;
      },
    },
    network: (now) => onNetwork(now),
    foreground: () => onForeground(),
    probes: () => probe.mock.calls.length,
  };
  return state;
}

const started: { stop: () => void }[] = [];

function watching({ platform }: Phone) {
  const reach = watchServerReach(platform);
  started.push(reach);
  return reach;
}

const answered = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  onlineManager.setOnline(true);
});

afterEach(() => {
  for (const reach of started.splice(0)) {
    reach.stop();
  }
  onlineManager.setOnline(true);
});

describe('which failures say the server is out of reach', () => {
  it.each([
    ['counts a request that never left the phone', NO_NETWORK, true],
    ['counts a proxy that finds the server gone', new KromaApiError(502, 'Bad gateway'), true],
    ['counts an origin out of reach', new KromaApiError(530, 'Origin unreachable'), true],
    ['does not count a failure of the server itself', new KromaApiError(500, 'boom'), false],
    ['does not count a page it does not have', new KromaApiError(404, 'missing'), false],
  ])('%s', (_, error, unreachable) => {
    expect(isUnreachable(error)).toBe(unreachable);
  });
});

describe('watching whether the server answers', () => {
  it('stays online when a failed read was a fluke and the server answers', async () => {
    const watched = phone();
    const reach = watching(watched);

    reach.suspect(NO_NETWORK);
    await answered();

    expect(watched.probes()).toBe(1);
    expect(onlineManager.isOnline()).toBe(true);
  });

  it('goes offline when the server does not answer, and online again when it does', async () => {
    const watched = phone();
    watched.answers = false;
    const reach = watching(watched);

    reach.suspect(NO_NETWORK);
    await answered();
    const offline = onlineManager.isOnline();
    watched.answers = true;
    await vi.advanceTimersByTimeAsync(5000);

    expect(offline).toBe(false);
    expect(onlineManager.isOnline()).toBe(true);
  });

  it('asks less often the longer the server stays silent', async () => {
    const watched = phone();
    watched.answers = false;
    const reach = watching(watched);

    reach.recheck();
    await vi.advanceTimersByTimeAsync(5000);
    const afterFive = watched.probes();
    await vi.advanceTimersByTimeAsync(14_000);
    const beforeFifteen = watched.probes();
    await vi.advanceTimersByTimeAsync(1000);

    expect(afterFive).toBe(2);
    expect(beforeFifteen).toBe(2);
    expect(watched.probes()).toBe(3);
  });

  it('does not ask about a failure the server answered', async () => {
    const watched = phone();
    const reach = watching(watched);

    await answered();
    const asItStarted = watched.probes();

    reach.suspect(new KromaApiError(404, 'missing'));
    await answered();

    expect(watched.probes()).toBe(asItStarted);
  });

  it('goes offline at once when the phone loses its network, and asks when it is back', async () => {
    const watched = phone();
    watching(watched);

    watched.network(false);
    const offline = onlineManager.isOnline();
    watched.network(true);
    await answered();

    expect(offline).toBe(false);
    expect(onlineManager.isOnline()).toBe(true);
  });

  it('asks the server as it starts, before any read had to fail', async () => {
    const watched = phone();
    watched.answers = false;

    watching(watched);
    await answered();

    expect(watched.probes()).toBe(1);
    expect(onlineManager.isOnline()).toBe(false);
  });

  it('asks nothing for an account that left before the radio was read', async () => {
    const watched = phone();
    const unplugged = phone({ connected: false });

    watchServerReach(watched.platform).stop();
    watchServerReach(unplugged.platform).stop();
    await answered();

    expect(watched.probes()).toBe(0);
    expect(onlineManager.isOnline()).toBe(true);
  });

  it('starts offline on a phone with no network', async () => {
    watching(phone({ connected: false }));

    await answered();

    expect(onlineManager.isOnline()).toBe(false);
  });

  it('asks again on coming back to the foreground while offline', async () => {
    const watched = phone();
    watching(watched);
    watched.network(false);

    watched.foreground();
    await answered();

    expect(watched.probes()).toBe(1);
    expect(onlineManager.isOnline()).toBe(true);
  });

  it('asks nothing on coming back to the foreground while the server answers', async () => {
    const watched = phone();
    watching(watched);
    await answered();

    watched.foreground();
    await answered();

    expect(watched.probes()).toBe(1);
  });

  it.each([
    ['once the server stayed silent', 0],
    ['while the server is being asked', undefined],
  ])('leaves the next account online when it stops %s', async (_when, waited) => {
    const watched = phone();
    watched.answers = false;
    const reach = watching(watched);
    reach.recheck();
    await (waited === undefined ? undefined : vi.advanceTimersByTimeAsync(waited));

    reach.stop();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(onlineManager.isOnline()).toBe(true);
    expect(watched.probes()).toBe(1);
  });
});
