import type { ArtOffer } from '@kromatv/client/media';
import { originalLanguageName } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';

/** The choice that keeps the pictures of every language. */
export const EVERY_LANGUAGE = '*';

const TEXTLESS = '-';

const languageOf = ({ language }: ArtOffer) => language ?? TEXTLESS;

function nameOf(t: Translate, language: string): string {
  if (language === TEXTLESS) {
    return t('artwork.textless');
  }
  return originalLanguageName(t, language) ?? language.toUpperCase();
}

/** One language the pictures offered have words in, with how many have. */
export interface OfferLanguage {
  value: string;
  label: string;
  note: string;
}

/** The languages of the pictures offered, no words at all being one of them,
 * the most common first. */
export function offerLanguages(t: Translate, offers: readonly ArtOffer[]): OfferLanguage[] {
  const counts = new Map<string, number>();
  for (const language of offers.map(languageOf)) {
    counts.set(language, (counts.get(language) ?? 0) + 1);
  }
  return [...counts]
    .sort(([, a], [, b]) => b - a)
    .map(([value, count]) => ({ value, label: nameOf(t, value), note: String(count) }));
}

/** The pictures in the language picked among `offerLanguages`. */
export function offersIn(offers: readonly ArtOffer[], language: string): readonly ArtOffer[] {
  return language === EVERY_LANGUAGE
    ? offers
    : offers.filter((offer) => languageOf(offer) === language);
}

/** What tells one picture from the next: its language and its size in pixels. */
export function offerCaption(t: Translate, offer: ArtOffer): { language: string; size: string } {
  return {
    language: nameOf(t, languageOf(offer)),
    size: `${offer.width} × ${offer.height}`,
  };
}
