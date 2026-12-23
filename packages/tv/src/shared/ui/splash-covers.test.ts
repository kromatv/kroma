import type { SplashEntry } from '@kromatv/client/media';
import { createTranslator } from '@kromatv/core';
import { describe, expect, it } from 'vitest';
import { coverOf, serverUrls } from '#tv/shared/ui/splash-covers';

const t = createTranslator('en');

const ENTRY: SplashEntry = {
  kind: 'movie',
  title: 'Sintel',
  year: 2010,
  backdropUrl: 'http://nas/api/images/sintel',
  trending: false,
};

describe('the servers a television knows of', () => {
  it('are the active one, the saved ones and the found ones, once each', () => {
    const known = {
      activeServerUrl: 'http://nas',
      servers: [
        { url: 'http://attic', name: null, lastUsedAt: 0 },
        { url: 'http://nas', name: null, lastUsedAt: 0 },
      ],
      discovered: ['http://shed', 'http://attic'],
    };

    expect(serverUrls(known)).toEqual(['http://nas', 'http://attic', 'http://shed']);
  });

  it('are none on a television that has met none', () => {
    expect(serverUrls({ activeServerUrl: null, servers: [], discovered: [] })).toEqual([]);
  });
});

describe('a cover of the sign-in screens', () => {
  it('is asked for no wider than it is drawn, and smaller on a set short of memory', () => {
    const full = coverOf(ENTRY, { t, scale: 1 });
    const medium = coverOf(ENTRY, { t, scale: 0.5 });

    expect(full.url).toBe('http://nas/api/images/sintel?w=960');
    expect(medium.url).toBe('http://nas/api/images/sintel?w=480');
  });

  it('names the title and what it is', () => {
    expect(coverOf(ENTRY, { t, scale: 1 })).toMatchObject({
      caption: 'Sintel · 2010',
      eyebrow: 'Movie',
    });
  });

  it('names a series without a year by its title alone', () => {
    const entry = { ...ENTRY, kind: 'show', title: 'Silo', year: null };

    expect(coverOf(entry, { t, scale: 1 })).toMatchObject({ caption: 'Silo', eyebrow: 'Series' });
  });

  it('keeps an address it cannot size', () => {
    expect(coverOf({ ...ENTRY, backdropUrl: '' }, { t, scale: 1 }).url).toBe('');
  });
});
