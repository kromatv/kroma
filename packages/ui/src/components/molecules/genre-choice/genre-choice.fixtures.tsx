import type { GenreCount } from '@kromatv/core';
import { useState } from 'react';
import { stillArt } from '#ui/lib/image/sample-art';
import { GenreChoice, type GenreChoiceProps } from './genre-choice.component';

export const GENRES: readonly GenreCount[] = [
  { slug: 'drama', name: 'Drama', count: 214 },
  { slug: 'science-fiction', name: 'Science Fiction', count: 88 },
  { slug: 'comedy', name: 'Comedy', count: 71 },
  { slug: 'thriller', name: 'Thriller', count: 64 },
  { slug: 'animation', name: 'Animation', count: 41 },
  { slug: 'sci-fi-fantasy', name: 'Sci-Fi & Fantasy', count: 23 },
  { slug: 'western', name: 'Western', count: 6 },
];

const TOTAL = 412;

export const artOf = (slug: string) => stillArt(GENRES.findIndex((genre) => genre.slug === slug));

export function Narrowing(
  props: Readonly<Partial<Pick<GenreChoiceProps, 'artOf' | 'size' | 'width'>>>,
) {
  const [genre, setGenre] = useState<string | null>('comedy');
  return <GenreChoice {...props} genres={GENRES} all={TOTAL} value={genre} onPick={setGenre} />;
}

export function Leading(props: Readonly<Pick<GenreChoiceProps, 'artOf'>>) {
  return <GenreChoice {...props} genres={GENRES} onPick={() => undefined} />;
}
