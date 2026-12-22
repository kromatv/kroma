import type { MessageKey } from '@kromatv/i18n';
import { describe, expect, it } from 'vitest';
import { episodeOf, movie } from '#mobile/lib/downloads/media-item.fixture';
import { type Transfer, transferLabel, transfersOf } from './transfers';

const PERCENT = 'Téléchargement : {percent} %';

const t = (key: MessageKey, vars?: Record<string, string | number>) =>
  key === 'offline.downloading' ? PERCENT.replace('{percent}', String(vars?.['percent'])) : key;

const label = (mode: Transfer['mode'], progress: number) => transferLabel(t, { mode, progress });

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
    ['downloading', 0.426, 'Téléchargement : 43 %'],
    ['downloading', 0, 'Téléchargement : 0 %'],
    ['downloading', -1, 'Téléchargement :'],
    ['paused', 0, 'offline.paused · 0%'],
    ['paused', 0.25, 'offline.paused · 25%'],
    ['preparing', 0.5, 'offline.preparing · 50%'],
    ['preparing', -1, 'offline.preparing'],
    ['queued', 0.5, 'offline.queued'],
  ] as const)('%s at %d reads %s', (mode, progress, text) => {
    const said = label(mode, progress);

    expect(said).toBe(text);
  });
});
