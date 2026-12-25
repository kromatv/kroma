// Apart from `genre.ts`, which loads the catalogs: the published kit draws a genre's icon from its
// slug alone.

import { GENRES, type GenreRow } from './genre-table';
import { slugify as fold } from './slug';

const BY_SLUG: ReadonlyMap<string, GenreRow> = new Map(
  GENRES.map((genre) => [genre.slug, genre] as const),
);

/** The row a SLUG denotes. A display name resolves through `findGenre`, which
 *  reads the catalogs. */
export function genreRowOfSlug(slug: string): GenreRow | undefined {
  return BY_SLUG.get(fold(slug));
}

/** The glyph the design gives a genre, by slug. */
export function genreGlyphOfSlug(slug: string): string | undefined {
  return genreRowOfSlug(slug)?.glyph;
}
