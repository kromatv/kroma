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

function phone(start: Readonly<{ connected: boolean }> = { connected: true }): Phone {
  let onNetwork: (connected: boolean) => void = NOTHING;
  let onForeground: () => void = NOTHING;
  const probe = vi.fn((_signal: AbortSignal) =>
    state.answers ? Promise.resolve({}) : Promise.reject(new TypeError('Network request failed')),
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

beforeEach(() => {
  vi.useFakeTimers();
  onlineManager.setOnline(true);
});

afterEach(() => {
  onlineManager.setOnline(true);
});

describe('which failures say the server is out of reach', () => {
  it('counts a request that never left the phone', () => {
    expect(isUnreachable(new TypeError('Network request failed'))).toBe(true);
  });

  it('counts a proxy in front of the server finding it gone', () => {
    expect(isUnreachable(new KromaApiError(502, 'Bad gateway'))).toBe(true);
    expect(isUnreachable(new KromaApiError(530, 'Origin unreachable'))).toBe(true);
  });

  it('does not count an answer from the server itself', () => {
    expect(isUnreachable(new KromaApiError(500, 'boom'))).toBe(false);
    expect(isUnreachable(new KromaApiError(404, 'missing'))).toBe(false);
  });
});

describe('watching whether the server answers', () => {
  it('stays online when a failed read was a fluke and the server answers', async () => {
    const watched = phone();
    const reach = watchServerReach(watched.platform);

    reach.suspect(new TypeError('Network request failed'));
    await vi.advanceTimersByTimeAsync(0);

    expect(watched.probes()).toBe(1);
    expect(onlineManager.isOnline()).toBe(true);
    reach.stop();
  });

  it('goes offline when the server does not answer, and online again when it does', async () => {
    const watched = phone();
    watched.answers = false;
    const reach = watchServerReach(watched.platform);

    reach.suspect(new TypeError('Network request failed'));
    await vi.advanceTimersByTimeAsync(0);
    const offline = onlineManager.isOnline();
    watched.answers = true;
    await vi.advanceTimersByTimeAsync(5000);

    expect(offline).toBe(false);
    expect(onlineManager.isOnline()).toBe(true);
    reach.stop();
  });

  it('asks less often the longer the server stays silent', async () => {
    const watched = phone();
    watched.answers = false;
    const reach = watchServerReach(watched.platform);

    reach.recheck();
    await vi.advanceTimersByTimeAsync(5000);
    const afterFive = watched.probes();
    await vi.advanceTimersByTimeAsync(14_000);
    const beforeFifteen = watched.probes();
    await vi.advanceTimersByTimeAsync(1000);

    expect(afterFive).toBe(2);
    expect(beforeFifteen).toBe(2);
    expect(watched.probes()).toBe(3);
    reach.stop();
  });

  it('does not ask about a failure the server answered', async () => {
    const watched = phone();
    const reach = watchServerReach(watched.platform);

    await vi.advanceTimersByTimeAsync(0);
    const asItStarted = watched.probes();

    reach.suspect(new KromaApiError(404, 'missing'));
    await vi.advanceTimersByTimeAsync(0);

    expect(watched.probes()).toBe(asItStarted);
    reach.stop();
  });

  it('goes offline at once when the phone loses its network, and asks when it is back', async () => {
    const watched = phone();
    const reach = watchServerReach(watched.platform);

    watched.network(false);
    const offline = onlineManager.isOnline();
    watched.network(true);
    await vi.advanceTimersByTimeAsync(0);

    expect(offline).toBe(false);
    expect(onlineManager.isOnline()).toBe(true);
    reach.stop();
  });

  it('asks the server as it starts, before any read had to fail', async () => {
    const watched = phone();
    watched.answers = false;

    const reach = watchServerReach(watched.platform);
    await vi.advanceTimersByTimeAsync(0);

    expect(watched.probes()).toBe(1);
    expect(onlineManager.isOnline()).toBe(false);
    reach.stop();
  });

  it('asks nothing for an account that left before the radio was read', async () => {
    const watched = phone();
    const unplugged = phone({ connected: false });

    watchServerReach(watched.platform).stop();
    watchServerReach(unplugged.platform).stop();
    await vi.advanceTimersByTimeAsync(0);

    expect(watched.probes()).toBe(0);
    expect(onlineManager.isOnline()).toBe(true);
  });

  it('starts offline on a phone with no network', async () => {
    const reach = watchServerReach(phone({ connected: false }).platform);

    await vi.advanceTimersByTimeAsync(0);

    expect(onlineManager.isOnline()).toBe(false);
    reach.stop();
  });

  it('asks again on coming back to the foreground while offline', async () => {
    const watched = phone();
    const reach = watchServerReach(watched.platform);
    watched.network(false);

    watched.foreground();
    await vi.advanceTimersByTimeAsync(0);

    expect(watched.probes()).toBe(1);
    expect(onlineManager.isOnline()).toBe(true);
    reach.stop();
  });

  it('asks nothing on coming back to the foreground while the server answers', async () => {
    const watched = phone();
    const reach = watchServerReach(watched.platform);
    await vi.advanceTimersByTimeAsync(0);

    watched.foreground();
    await vi.advanceTimersByTimeAsync(0);

    expect(watched.probes()).toBe(1);
    reach.stop();
  });

  it.each([
    ['once the server stayed silent', 0],
    ['while the server is being asked', undefined],
  ])('leaves the next account online when it stops %s', async (_when, waited) => {
    const watched = phone();
    watched.answers = false;
    const reach = watchServerReach(watched.platform);
    reach.recheck();
    await (waited === undefined ? undefined : vi.advanceTimersByTimeAsync(waited));

    reach.stop();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(onlineManager.isOnline()).toBe(true);
    expect(watched.probes()).toBe(1);
  });
});
