import { describe, expect, it } from 'vitest';
import { createTranslator } from '../i18n';
import { playLabel } from './play-label';

const t = createTranslator('en');

describe('what a play button says', () => {
  it('names the episode it starts, or goes on with', () => {
    const item = { season: 2, episode: 1 };

    expect(playLabel(t, { item, resume: false })).toBe('Play S2E1');
    expect(playLabel(t, { item, resume: true })).toBe('Resume S2E1');
  });

  it('names a special of season 0', () => {
    expect(playLabel(t, { item: { season: 0, episode: 0 }, resume: false })).toBe('Play S0E0');
  });

  it.each([
    { season: null, episode: 4 },
    { season: 1, episode: null },
  ])('says the verb alone for an episode numbered %o', (item) => {
    expect(playLabel(t, { item, resume: false })).toBe('Play');
    expect(playLabel(t, { item, resume: true })).toBe('Resume');
  });
});
