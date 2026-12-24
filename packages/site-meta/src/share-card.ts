import { site } from './site-meta.ts';

/** The pictures kroma.tv draws at build time for a shared link, each named after the page or the site it stands for. */
export const shareCards = [
  'home',
  'download',
  'plus',
  'modules',
  'sponsor',
  'docs',
  'blog',
  'stats',
  'support',
  'android',
  'status',
  'kit',
  'lingua',
  'synology',
  'demo',
] as const;

export type ShareCard = (typeof shareCards)[number];

/** Where a card is on kroma.tv. A language with no card of its own gets the English one. */
export function shareCardPath(card: ShareCard, lang = 'en'): string {
  return lang === 'fr' ? `/cards/${card}.fr.jpg` : `/cards/${card}.jpg`;
}

/** The address of a card, for a site that is not kroma.tv. */
export function shareCardUrl(card: ShareCard): string {
  return `${site.url}${shareCardPath(card)}`;
}
