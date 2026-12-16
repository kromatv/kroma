import type { Translate } from '@kromatv/i18n';
import { genreLabels, type TitleGenres } from './genre';

const MAX_GENRES = 2;

/** The line under a title's name: its year, `length` (a film's runtime, a
 *  show's season count, or nothing) and its first two genres, joined by a
 *  middle dot, each left out where it is unknown. */
export function titleFacts(
  t: Translate,
  title: Readonly<{ year?: number | null; metadata?: TitleGenres | null }>,
  length: string | null,
): string {
  return [
    title.year ? String(title.year) : '',
    length ?? '',
    ...genreLabels(t, title.metadata).slice(0, MAX_GENRES),
  ]
    .filter(Boolean)
    .join(' · ');
}
