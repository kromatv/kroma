import { genreColors, genreLabel, genreScrim } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { CategoryTile, tintGradient } from '@kromatv/ui/kit';
import type { ComponentProps } from 'react';
import type { LibraryGenres } from '#tv/features/catalog/library-genres.hook';
import { useClient, useNav } from '#tv/shared/navigation/router';

interface GenreTileProps extends Pick<
  ComponentProps<typeof CategoryTile>,
  'aspect' | 'autoFocus' | 'icon' | 'meta'
> {
  genre: LibraryGenres['genres'][number];
  /** The titles that picture each genre. */
  showcases: LibraryGenres['showcases'];
  /** How wide a picture to ask for. */
  artWidth: number;
}

/** A genre in its colour, over the picture of one of its titles. OK opens all of them. */
export function GenreTile({ genre, showcases, artWidth, ...tile }: Readonly<GenreTileProps>) {
  const t = useT();
  const { artwork } = useClient().media;
  const { go } = useNav();
  const { slug, name } = genre;
  const showcase = showcases.get(slug);
  return (
    <CategoryTile
      {...tile}
      label={genreLabel(t, name)}
      art={showcase ? artwork.backdropFor(showcase, artWidth) : null}
      background={tintGradient(genreColors(slug))}
      wash={genreScrim(slug)}
      onPress={() => go('genre', { slug })}
    />
  );
}
