import { type GenreCount, genreLabel } from '@kromatv/core';
import { useMemo } from 'react';
import { Grid } from '#ui/components/atoms/grid';
import { useEntryDefaults } from '#ui/lib/field/field-shell';
import { useLocaleDefault, useTDefault } from '#ui/services/i18n';
import { AllTile, GenreTile, type GenreTileSize } from './genre-choice-tile.component';

const CELL: Record<GenreTileSize, { min: number; gap: number }> = {
  sm: { min: 136, gap: 8 },
  tv: { min: 260, gap: 16 },
};

export interface GenreChoiceProps {
  /** In any order: they are sorted by their name in the reader's language. */
  genres: readonly GenreCount[];
  /** The picture behind a genre, by its slug. Its colour alone without one. */
  artOf?: (slug: string) => string | null | undefined;
  /** The genre picked, or `null` for every one of them. */
  value?: string | null;
  onPick: (slug: string | null) => void;
  /** How many titles there are in all, which offers every genre first. */
  all?: number;
  /** Defaults to the form factor's. */
  size?: GenreTileSize;
  /** The room it has, when the caller knows it before the first layout. */
  width?: number;
}

function useByName(genres: readonly GenreCount[]) {
  const t = useTDefault();
  const locale = useLocaleDefault();
  return useMemo(() => {
    const { compare } = new Intl.Collator(locale);
    return genres
      .map(({ slug, name, count }) => ({ slug, count, label: genreLabel(t, name) }))
      .sort((a, b) => compare(a.label, b.label));
  }, [genres, locale, t]);
}

function useTileSize(asked: GenreTileSize | undefined): GenreTileSize {
  const entry = useEntryDefaults();
  return asked ?? (entry.size === 'tv' ? 'tv' : 'sm');
}

/** A genre picked from all of them at a glance: tiles near a square, in each genre's own
 *  colour, over a picture of one of its titles, in alphabetical order. */
export function GenreChoice(props: Readonly<GenreChoiceProps>) {
  const { genres, artOf, value, onPick, all, width } = props;
  const size = useTileSize(props.size);
  const rows = useByName(genres);
  const { min, gap } = CELL[size];
  return (
    <Grid min={min} gap={gap} width={width}>
      {all === undefined ? null : (
        <AllTile
          key="all"
          size={size}
          count={all}
          picked={value === null}
          onPress={() => onPick(null)}
        />
      )}
      {rows.map((genre) => (
        <GenreTile
          key={genre.slug}
          {...genre}
          size={size}
          art={artOf?.(genre.slug)}
          picked={value === undefined ? undefined : value === genre.slug}
          onPress={() => onPick(genre.slug)}
        />
      ))}
    </Grid>
  );
}
