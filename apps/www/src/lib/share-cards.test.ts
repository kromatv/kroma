import { existsSync } from 'node:fs';
import { shareCards } from '@kromatv/site-meta';
import { describe, expect, it } from 'vitest';
import { type SeoInput, seo } from './seo';
import { SHARE_CARDS } from './share-cards';

const imageOf = (page: SeoInput) =>
  seo({ title: 'A page', description: 'What it is about', ...page }).meta.find(
    (tag) => 'property' in tag && tag.property === 'og:image',
  );

describe('share cards', () => {
  it('draws every card in English and in French, over a scene it has', () => {
    expect(SHARE_CARDS).toHaveLength(shareCards.length * 2);
    for (const { scene } of SHARE_CARDS) {
      expect(existsSync(new URL(`../../vite/cards/${scene}.jpg`, import.meta.url))).toBe(true);
    }
  });

  it('writes the words of the language the file is for', () => {
    const titles = SHARE_CARDS.filter((card) => card.scene === 'home').map((card) => [
      card.file,
      card.title,
    ]);

    expect(titles).toEqual([
      ['cards/home.jpg', 'Your films. Every screen.'],
      ['cards/home.fr.jpg', 'Vos films. Tous vos écrans.'],
    ]);
  });
});

describe('the picture of a shared page', () => {
  it('is the card of the page, in the language of the page', () => {
    expect(imageOf({ lang: 'fr', path: '/stats', card: 'stats' })).toMatchObject({
      content: 'https://kroma.tv/cards/stats.fr.jpg',
    });
  });

  it('is the card of the home page when the page names none', () => {
    expect(imageOf({ lang: 'ja', path: '/privacy' })).toMatchObject({
      content: 'https://kroma.tv/cards/home.jpg',
    });
  });

  it('is its own cover when it has one', () => {
    expect(
      imageOf({ lang: 'en', path: '/blog/a-post', card: 'blog', image: '/blog/a-post/cover.jpg' }),
    ).toMatchObject({ content: 'https://kroma.tv/blog/a-post/cover.jpg' });
  });
});
