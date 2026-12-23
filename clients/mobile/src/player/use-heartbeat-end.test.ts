// @vitest-environment jsdom

import { KromaApiError } from '@kromatv/client';
import { PlaybackSessionId } from '@kromatv/client/playback';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  beats,
  clientOf,
  HEAT,
  heard,
  HOME,
  later,
  resetHeartbeat,
  RONIN,
  sayStop,
  stage,
  trail,
  watch,
  willing,
} from './use-heartbeat.fixture';

beforeEach(resetHeartbeat);

afterEach(() => {
  vi.useRealTimers();
});

describe('a session an admin stops', () => {
  it('passes the message on, once', () => {
    const said: string[] = [];
    watch((message) => said.push(message));

    sayStop();
    sayStop();

    expect(said).toEqual(['bed time']);
  });

  it('beats no more, and is not stopped a second time', async () => {
    const { unmount } = watch();
    sayStop();
    heard();

    await later(10_000);
    unmount();
    await later(0);

    expect(heard()).toEqual([
      'home save heat 60000/7200000',
      'settle heat',
      'hang up',
      'home save heat 60000/7200000',
      'settle heat',
    ]);
  });

  it('ignores the end of another session', () => {
    const said: string[] = [];
    watch((message) => said.push(message));

    sayStop(PlaybackSessionId.parse('someone-else'));

    expect(said).toEqual([]);
  });

  it('ignores any other event', () => {
    const said: string[] = [];
    watch((message) => said.push(message));

    stage.events.onEvent?.({ type: 'library.updated' });

    expect(said).toEqual([]);
  });

  it('learns it from a beat the server says is gone', async () => {
    stage.server = { ...willing, ping: () => Promise.reject(new KromaApiError(410, 'gone')) };
    const said: string[] = [];

    watch((message) => said.push(message));
    await later(0);

    expect(said).toEqual(['']);
  });

  it.each([new KromaApiError(500, 'broken'), new Error('offline')])(
    'plays on when a beat fails with %s',
    async (error) => {
      stage.server = { ...willing, ping: () => Promise.reject(error) };
      const said: string[] = [];

      watch((message) => said.push(message));
      await later(10_000);

      expect(said).toEqual([]);
      expect(beats).toHaveLength(2);
    },
  );

  it('needs no one to listen', () => {
    watch();

    expect(() => sayStop()).not.toThrow();
  });
});

describe('the end of a viewing', () => {
  it('hangs up, saves, then stops the session', async () => {
    const { unmount } = watch();
    await later(0);
    heard();

    unmount();
    await later(0);

    expect(heard()).toEqual([
      'hang up',
      'home save heat 60000/7200000',
      'settle heat',
      'home stop first',
    ]);
  });

  it('waits for a beat still on its way before it stops', async () => {
    const landing: (() => void)[] = [];
    stage.server = { ...willing, ping: () => new Promise((resolve) => landing.push(resolve)) };
    const { unmount } = watch();
    unmount();
    await later(0);
    const before = heard();

    landing.forEach((land) => land());
    await later(0);

    expect(before).not.toContain('home stop first');
    expect(heard()).toEqual(['home stop first']);
  });

  it('survives a stop the server refuses', async () => {
    stage.server = { ...willing, stop: () => Promise.reject(new Error('offline')) };
    const { rerender } = watch();

    rerender({ client: HOME, item: RONIN });
    rerender({ client: HOME, item: HEAT });
    await later(0);

    expect(trail.filter((line) => line.includes('stop'))).toEqual([
      'home stop first',
      'home stop later',
    ]);
  });

  it('gives the next title a session of its own', async () => {
    const { rerender } = watch();
    await later(0);
    heard();

    rerender({ client: HOME, item: RONIN });
    await later(0);

    expect(heard()).toEqual([
      'hang up',
      'home save heat 60000/7200000',
      'home ping ronin playing',
      'listen http://home',
      'connect',
      'settle heat',
      'home stop first',
    ]);
    expect(beats[1]?.sessionId).toMatch(/[^-]-1$/);
  });

  it('keeps one session when the server is reached another way', async () => {
    const { rerender, unmount } = watch();
    await later(0);
    heard();

    rerender({ client: clientOf('away'), item: HEAT });
    await later(0);
    const swapped = heard();
    unmount();
    await later(0);

    expect(swapped).toEqual([
      'hang up',
      'home save heat 60000/7200000',
      'away ping heat playing',
      'listen http://away',
      'connect',
      'settle heat',
    ]);
    expect(beats[1]?.sessionId).toBe(beats[0]?.sessionId);
    expect(heard()).toContain('away stop first');
  });
});

describe('listening to the server', () => {
  it('signs in with the session of the client', async () => {
    const refreshSession = vi.spyOn(HOME, 'refreshSession').mockResolvedValue('fresh');

    watch();

    expect(stage.events.token?.()).toBe('home token');
    await expect(stage.events.refresh?.()).resolves.toBe('fresh');
    expect(refreshSession).toHaveBeenCalledOnce();
  });
});
