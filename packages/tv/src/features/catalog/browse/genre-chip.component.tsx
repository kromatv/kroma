import type { MediaCard, ShowCard } from '@kromatv/client/media';
import { type GenreCount, genreLabel, genreShowcaseOf } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Chip, GenrePicker, genreIcon } from '@kromatv/ui/kit';
import { useMemo } from 'react';
import { useClient } from '#tv/shared/navigation/router';

const ART_WIDTH = 420;

export interface GenreChipProps {
  genres: readonly GenreCount[];
  titles: readonly (MediaCard | ShowCard)[];
  genre: string | undefined;
  onGenre: (slug: string | undefined) => void;
}

/** What narrows a section to one of its genres: a chip that names the pick and
 * opens them all, each under the picture of one of its titles. */
export function GenreChip({ genres, titles, genre, onGenre }: Readonly<GenreChipProps>) {
  const t = useT();
  const { artwork } = useClient().media;
  const showcaseOf = useMemo(() => genreShowcaseOf(titles), [titles]);
  const picked = genres.find(({ slug }) => slug === genre);
  const artOf = (slug: string) => {
    const showcase = showcaseOf(slug);
    return showcase ? artwork.backdropFor(showcase, ART_WIDTH) : null;
  };
  return (
    <GenrePicker
      genres={genres}
      artOf={artOf}
      value={genre ?? null}
      all={titles.length}
      onPick={(slug) => onGenre(slug ?? undefined)}
    >
      <Chip
        size="tv"
        variant="subtle"
        focusScale={1.06}
        active={picked !== undefined}
        icon={picked ? genreIcon(picked.slug) : 'category'}
        label={picked ? genreLabel(t, picked.name) : t('nav.genres')}
      />
    </GenrePicker>
  );
}
