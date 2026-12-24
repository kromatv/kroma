import { describe, expect, it } from 'vitest';
import { shareCardPath, shareCardUrl, shareCards } from './index';

describe('share cards', () => {
  it('gives a French reader the French card and everyone else the English one', () => {
    expect(shareCardPath('home', 'fr')).toBe('/cards/home.fr.jpg');
    expect(shareCardPath('home', 'en')).toBe('/cards/home.jpg');
    expect(shareCardPath('home', 'ja')).toBe('/cards/home.jpg');
  });

  it('serves every card from kroma.tv under a name of its own', () => {
    const urls = shareCards.map(shareCardUrl);

    expect(new Set(urls).size).toBe(shareCards.length);
    expect(urls).toContain('https://kroma.tv/cards/status.jpg');
  });
});
