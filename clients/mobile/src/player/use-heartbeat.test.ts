// @vitest-environment jsdom

import { AppState } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { reachedEnd } from './heartbeat';
import {
  beats,
  cache,
  clientOf,
  heard,
  HEAT,
  HOME,
  later,
  phone,
  playing,
  resetHeartbeat,
  RONIN,
  sayStop,
  stage,
  trail,
  watch,
  willing,
} from './use-heartbeat.fixture';

beforeEach(resetHeartbeat);

describe('telling the server what plays', () => {
  it('says at once what plays, where and how', () => {
    watch();

    expect(beats).toEqual([
      {
        sessionId: expect.stringMatching(/^mob-[a-z0-9]+-[A-Za-z0-9]+$/),
        itemId: 'heat',
        positionMs: 60_000,
        durationMs: 7_200_000,
        state: 'playing',
        mode: 'direct',
        player: 'Kroma Mobile',
        device: 'Pixel 9',
        audio: 'fr',
        subtitle: 'en',
      },
    ]);
  });

  it.each([
    { mode: 'direct', aac: true, sent: 'direct' },
    { mode: 'master', aac: false, sent: 'remux' },
    { mode: 'master', aac: true, sent: 'transcode' },
  ] as const)('calls $mode with aac $aac a $sent', ({ mode, aac, sent }) => {
    stage.shown = { ...playing, mode, aac };

    watch();

    expect(beats[0]?.mode).toBe(sent);
  });

  it.each([
    { OS: 'ios', device: 'iPhone' },
    { OS: 'android', device: 'Android' },
  ])('names a $OS phone without a model $device', ({ OS, device }) => {
    Object.assign(phone, { modelName: null, OS });

    watch();

    expect(beats[0]?.device).toBe(device);
  });

  it('gives no length while the length is unknown', async () => {
    stage.shown = { ...playing, durationSec: 0 };

    watch();
    await later(10_000);

    expect(beats[0]?.durationMs).toBeNull();
    expect(trail).toContain('home save heat 60000/null');
  });

  it('beats, then saves, every ten seconds', async () => {
    watch();
    heard();

    await later(9_999);
    const before = heard();
    await later(1);

    expect(before).toEqual([]);
    expect(heard()).toEqual([
      'home ping heat playing',
      'remember heat 60000/7200000',
      'home save heat 60000/7200000',
      'settle heat',
    ]);
  });

  it.each([
    { what: 'a paused title', state: { playing: false } },
    { what: 'a title that still loads', state: { waiting: true } },
  ])('does not register $what, nor stop it', async ({ state }) => {
    stage.shown = { ...playing, ...state };

    const { unmount } = watch();
    await later(10_000);
    unmount();
    await later(0);

    expect(beats).toEqual([]);
    expect(trail.filter((line) => line.includes('stop'))).toEqual([]);
  });

  it('keeps reporting a title paused once it is known', async () => {
    watch();
    stage.shown = { ...playing, playing: false };

    await later(10_000);

    expect(beats.map(({ state }) => state)).toEqual(['playing', 'paused']);
  });
});

describe('a session an admin stops', () => {
  it('passes the message on', () => {
    const said: string[] = [];
    watch((message) => said.push(message));

    sayStop();

    expect(said).toEqual(['bed time']);
  });

  it('needs no one to listen', () => {
    watch();

    expect(() => sayStop()).not.toThrow();
  });
});

describe('keeping the position', () => {
  it('saves nothing at the very start', async () => {
    stage.shown = { ...playing, positionSec: 0 };

    const { unmount } = watch();
    await later(10_000);
    unmount();

    expect(trail.filter((line) => line.includes('save'))).toEqual([]);
  });

  it('holds a position the server refused', async () => {
    stage.server = { ...willing, save: () => Promise.reject(new Error('offline')) };
    watch();
    heard();

    await later(10_000);

    expect(heard()).toEqual([
      'home ping heat playing',
      'remember heat 60000/7200000',
      'home save heat 60000/7200000',
      'remember heat 60000/7200000',
    ]);
  });

  it('saves at once when the app leaves the screen, and not when it comes back', async () => {
    const leaves = vi.spyOn(AppState, 'addEventListener');
    watch();
    await later(0);
    heard();
    const [, becomes] = leaves.mock.lastCall ?? [];

    becomes?.('active');
    const back = heard();
    becomes?.('background');

    expect(back).toEqual([]);
    expect(heard()).toEqual(['remember heat 60000/7200000', 'home save heat 60000/7200000']);
  });

  it('saves once more when the player closes', async () => {
    const { unmount } = watch();
    await later(0);
    heard();

    unmount();

    expect(heard()).toContain('home save heat 60000/7200000');
  });

  it('saves the title it leaves for another on the server it was playing from', async () => {
    const { rerender } = watch();
    await later(0);
    heard();

    rerender({ client: clientOf('away'), item: RONIN });

    expect(heard().filter((line) => line.includes('save'))).toEqual([
      'home save heat 60000/7200000',
    ]);
  });

  it('says a held position ran the file out', async () => {
    stage.server = { ...willing, save: () => Promise.reject(new Error('offline')) };
    stage.shown = { ...playing, positionSec: 7195 };
    watch();

    await later(10_000);

    expect(trail).toContain('remember heat 7195000/7200000 ended');
  });

  it('rounds to the millisecond', async () => {
    stage.shown = { ...playing, positionSec: 1.23456, durationSec: 9.87654 };
    watch();

    await later(10_000);

    expect(trail).toContain('home save heat 1235/9877');
  });

  it.each([
    { positionSec: 7195, durationSec: 7200, ended: true },
    { positionSec: 7194.9, durationSec: 7200, ended: false },
    { positionSec: 0, durationSec: 0, ended: false },
  ])('at $positionSec of $durationSec, ran out: $ended', ({ ended, ...at }) => {
    expect(reachedEnd({ ...playing, ...at })).toBe(ended);
  });
});

describe('showing the position on this phone', () => {
  const reads = HOME.query.playback;
  const held = () => ({
    page: cache.getQueryData(reads.itemProgress(HEAT.id).queryKey)?.positionMs,
    list: cache.getQueryData(reads.progress().queryKey)?.map(({ positionMs }) => positionMs),
  });

  it('gives it to the page of the title as it plays, and to the lists once it closes', async () => {
    const { unmount } = watch();

    await later(10_000);
    const meanwhile = held();
    stage.shown = { ...stage.shown, positionSec: 65 };
    unmount();

    expect(meanwhile).toEqual({ page: 60_000, list: undefined });
    expect(held()).toEqual({ page: 65_000, list: [65_000] });
  });

  it('asks the server again once it took the last one', async () => {
    const { unmount } = watch();

    unmount();
    await later(0);

    expect(cache.getQueryState(reads.progress().queryKey)?.isInvalidated).toBe(true);
  });

  it('stays as this phone left it while the server refuses it', async () => {
    stage.server = { ...willing, save: () => Promise.reject(new Error('offline')) };
    const { unmount } = watch();

    unmount();
    await later(0);

    expect(cache.getQueryState(reads.progress().queryKey)?.isInvalidated).toBe(false);
  });
});
