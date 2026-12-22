import { createTranslator } from '@kromatv/core';
import { describe, expect, it } from 'vitest';
import { entryBadge, entryLine } from '#tv/features/catalog/browse/entry-line';
import { mediaCard, show, video } from '#tv/shared/media.fixtures';

const t = createTranslator('en');

describe('the line under a title’s name', () => {
  it('gives a film its runtime', () => {
    const item = mediaCard({ year: 1979, durationMs: 117 * 60_000 });

    expect(entryLine(t, { kind: 'movie', item })).toBe('1979 · 1h57');
  });

  it('gives a series its number of seasons', () => {
    const item = show({ year: 2023, seasonCount: 2 });

    expect(entryLine(t, { kind: 'show', item })).toBe('2023 · 2 seasons');
  });
});

describe('the quality badge of a title', () => {
  it('names the best quality it is held in', () => {
    const uhd = video({ width: 3840, height: 2160 });

    expect(entryBadge({ kind: 'movie', item: mediaCard({ video: uhd }) })).toBe('4K');
    expect(entryBadge({ kind: 'show', item: show({ video: uhd }) })).toBe('4K');
  });

  it('is absent where nobody read its files', () => {
    expect(entryBadge({ kind: 'movie', item: mediaCard({}) })).toBeNull();
  });
});
