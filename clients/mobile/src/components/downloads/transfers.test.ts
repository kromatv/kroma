import type { MessageKey } from '@kromatv/i18n';
import { describe, expect, it } from 'vitest';
import { episodeOf, movie } from '#mobile/lib/downloads/media-item.fixture';
import { remaining, standingOf, transfersOf } from './transfers';

const t = (key: MessageKey, vars: Record<string, string | number> = {}) =>
  [key.split('.').at(-1), ...Object.values(vars)].join(' ');

const telling = (rate: number | null) => ({ t, bytes: (bytes: number) => `${bytes} B`, rate });

describe('the downloads that have not finished', () => {
  it('come as the ones moving, the ones paused, then the ones waiting', () => {
    const film = movie([]);
    const episode = episodeOf('office');

    const transfers = transfersOf({
      queuedItems: [film],
      paused: [{ item: episode, progress: 0.2 }],
      downloading: [{ item: film, progress: 0.4, mode: 'preparing' }],
    });

    expect(transfers).toEqual([
      { item: film, progress: 0.4, mode: 'preparing' },
      { item: episode, progress: 0.2, mode: 'paused' },
      { item: film, progress: -1, mode: 'queued' },
    ]);
  });
});

describe('where a transfer says it stands', () => {
  it.each([
    {
      mode: 'downloading',
      rate: 5,
      seconds: 90,
      text: 'timeLeft durationMinutes 2\u00a0· speed 5 B',
    },
    { mode: 'downloading', rate: 5, seconds: null, text: 'speed 5 B' },
    { mode: 'downloading', rate: null, seconds: null, text: 'measuring' },
    { mode: 'downloading', rate: 0, seconds: null, text: 'stalled' },
    { mode: 'queued', rate: 5, seconds: 20, text: 'readyIn durationSeconds 20' },
    { mode: 'queued', rate: 5, seconds: null, text: 'queued' },
    { mode: 'paused', rate: 5, seconds: 20, text: 'paused' },
  ] as const)('$mode at $rate bytes a second with $seconds seconds left reads $text', (row) => {
    const { mode, rate, seconds, text } = row;

    expect(standingOf(telling(rate), { mode, progress: 0.5, seconds })).toBe(text);
  });

  it.each([
    [0.5, 'preparing\u00a0· 50%'],
    [0, 'preparing\u00a0· 0%'],
    [-1, 'preparing'],
  ])('prepared at %d reads %s', (progress, text) => {
    expect(standingOf(telling(5), { mode: 'preparing', progress, seconds: 9 })).toBe(text);
  });
});

describe('when everything is here', () => {
  it.each([
    [5, 0, 'timeLeft durationSeconds 5'],
    [5, null, 'measuring'],
    [0, null, 'stalled'],
  ])('reads, at %s bytes a second with %s seconds left, %s', (rate, seconds, text) => {
    expect(remaining(telling(rate), seconds)).toBe(text);
  });
});
