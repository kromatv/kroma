// A library stores the name in the language it was enriched in ("Family", "Familial"), so
// everything folds to a slug first.

import type { Translate } from '@kromatv/i18n';
import { genreRowOfSlug } from './genre-glyph';
import { GENRES, type GenreCopyKey, type GenreRow, type GenreSlug } from './genre-table';
import { SUPPORTED_LOCALES, translate } from '../i18n/i18n';
import { perVersion } from '../i18n/per-version';
import { slugify as fold } from './slug';

export type { GenreRow, GenreSlug } from './genre-table';
export { GENRES } from './genre-table';

// Not `\p{M}`: the legacy webOS engine cannot parse unicode property escapes.
function labelKey(slug: GenreSlug): GenreCopyKey {
  return `genre.${slug}`;
}

const BY_TMDB: ReadonlyMap<number | undefined, GenreRow> = new Map(
  GENRES.map((genre) => [genre.tmdb, genre] as const),
);

// "劇情" and "Драма" fold to nothing and would all match the same genre, so they are matched as
// spelled.
function matchKey(name: string): string {
  const folded = fold(name);
  return folded === '' ? name.trim().toLowerCase() : folded;
}

// Matched when asked, never when this module loads: the other catalogs arrive later.
const genresByName = perVersion(() => {
  const genres = new Map<string, GenreRow>();
  for (const genre of GENRES) {
    const copy = labelKey(genre.slug);
    for (const locale of SUPPORTED_LOCALES) {
      const name = translate(locale, copy);
      const key = matchKey(name);
      if (name !== copy && !genres.has(key)) {
        genres.set(key, genre);
      }
    }
  }
  return genres;
});

function localized(key: string): GenreRow | undefined {
  return key === '' ? undefined : genresByName().get(key);
}

function rowOf(nameOrSlug: string): GenreRow | undefined {
  const key = matchKey(nameOrSlug);
  return genreRowOfSlug(key) ?? localized(key);
}

/** The genre a stored display name or a URL slug denotes, in any language the
 * app ships copy for. `undefined` for a genre no provider list names, which is
 * never guessed at. */
export function findGenre(nameOrSlug: string): GenreSlug | undefined {
  return rowOf(nameOrSlug)?.slug;
}

export function genreOfTmdbId(id: number): GenreSlug | undefined {
  return BY_TMDB.get(id)?.slug;
}

export type TitleGenres = {
  readonly tmdbGenreIds?: readonly number[] | null;
  readonly genres?: readonly string[] | null;
};

/** A genre's stable identity, from a display name in any language the app
 * ships copy for or from a slug. Falls back to the folded name for a genre no
 * provider list names, and is idempotent, so a slug resolves to itself. */
export function genreSlug(nameOrSlug: string): string {
  return findGenre(nameOrSlug) ?? fold(nameOrSlug);
}

/** How a genre is addressed in a URL: the provider id when the app knows the
 * genre, so the link carries no language, and the folded name otherwise. */
export function genreSegment(nameOrSlug: string): string {
  const row = rowOf(nameOrSlug);
  return row ? String(row.tmdb) : fold(nameOrSlug);
}

/** The genre a URL segment denotes, reading a provider id, a slug, or a
 * display name a bookmark predates the ids with. Idempotent on a slug it has
 * no id for, so an unknown genre stays reachable. */
export function genreOfSegment(segment: string): string {
  const id = Number(segment);
  if (Number.isInteger(id) && segment.trim() !== '') {
    const slug = genreOfTmdbId(id);
    if (slug) {
      return slug;
    }
  }
  return genreSlug(segment);
}

/** The genre's name in the reader's language, falling back to the spelling
 * handed in for a genre the app has no copy for. */
export function genreLabel(t: Translate, nameOrSlug: string): string {
  const slug = findGenre(nameOrSlug);
  return slug ? t(labelKey(slug)) : nameOrSlug.trim();
}

type EachGenre = (slug: string, name: string) => void;

function tell(each: EachGenre, name: string, id: number | undefined): void {
  const slug = BY_TMDB.get(id)?.slug ?? genreSlug(name);
  if (slug !== '') {
    each(slug, name);
  }
}

/** Calls `each` with every genre a title carries: the slug it resolves to, and
 * the spelling it was stored with. Told one by one, so that counting a whole
 * library makes nothing for each title. */
export function eachGenre(title: TitleGenres | null | undefined, each: EachGenre): void {
  const names = title?.genres ?? [];
  const ids = title?.tmdbGenreIds ?? [];
  const many = ids.length || names.length;
  // Both come from one TMDB list, so they line up by index.
  for (let at = 0; at < many; at += 1) {
    tell(each, names[at] ?? '', ids[at]);
  }
}

/** The identity of each genre a title carries, read off the provider ids where
 * enrichment stored them and off the display names otherwise. */
export function genreSlugs(title: TitleGenres | null | undefined): string[] {
  const slugs: string[] = [];
  eachGenre(title, (slug) => slugs.push(slug));
  return slugs;
}

/** Each genre a title carries, as the slug it resolves to paired with the
 * spelling it was stored with. Paired rather than two lists: a genre with
 * neither a row nor a foldable name is dropped, so a caller indexing the raw
 * `genres` array by position reads a neighbour's name. */
export function genreEntries(
  title: TitleGenres | null | undefined,
): { slug: string; name: string }[] {
  const entries: { slug: string; name: string }[] = [];
  eachGenre(title, (slug, name) => entries.push({ slug, name }));
  return entries;
}

/** Each of a title's genres in the reader's language, falling back to the
 * spelling it was stored with for one the app has no copy for. */
export function genreLabels(t: Translate, title: TitleGenres | null | undefined): string[] {
  return genreEntries(title).map(({ slug, name }) => {
    const row = genreRowOfSlug(slug);
    return row ? t(labelKey(row.slug)) : name.trim();
  });
}
