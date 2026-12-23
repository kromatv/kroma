// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reachedEnd } from './heartbeat';
import {
  beats,
  heard,
  later,
  phone,
  playing,
  resetHeartbeat,
  sleep,
  stage,
  trail,
  watch,
  willing,
} from './use-heartbeat.fixture';

beforeEach(resetHeartbeat);

afterEach(() => {
  vi.useRealTimers();
});

describe('telling the server what plays', () => {
  it('says at once what plays, where and how', () => {
    watch();

    expect(beats).toEqual([
      {
        sessionId: expect.stringMatching(/^mob-pixel-9-[a-z0-9]+-[A-Za-z0-9]*-0$/),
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

describe('a phone that slept past the session', () => {
  it('stays quiet until the title moved', async () => {
    watch();
    sleep(30_000);

    await later(10_000);

    expect(beats).toHaveLength(1);
  });

  it('opens it again once the title moved, under the same name', async () => {
    watch();
    sleep(30_000);
    stage.shown = { ...playing, positionSec: 61 };

    await later(10_000);

    expect(beats).toHaveLength(2);
    expect(beats[1]?.sessionId).toBe(beats[0]?.sessionId);
  });

  it('opens it again at the next beat when it stood still at the first', async () => {
    watch();
    sleep(30_000);

    await later(20_000);

    expect(beats).toHaveLength(2);
  });

  it('does not open it again while the title is paused', async () => {
    watch();
    sleep(30_000);
    stage.shown = { ...playing, positionSec: 90, playing: false };

    await later(20_000);

    expect(beats).toHaveLength(1);
  });

  it('keeps a session whose last beat is thirty seconds old', async () => {
    watch();
    sleep(20_000);

    await later(10_000);

    expect(beats).toHaveLength(2);
  });

  it('has nothing to stop until it is open again', async () => {
    const { unmount } = watch();
    sleep(30_000);
    await later(10_000);
    heard();

    unmount();
    await later(0);

    expect(heard()).toEqual(['hang up', 'home save heat 60000/7200000', 'settle heat']);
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

    expect(heard()).toContain('remember heat 60000/7200000');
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
