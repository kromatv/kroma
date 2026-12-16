import { type GenreCount, genreLabel, genreOfSegment, genreSegment } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { genreIcon, Select, styles, useStyles } from '@kromatv/ui/kit';

// The "no genre picked" sentinel: Select treats '' as nothing-picked.
const ALL_GENRES = '*';

const sDefinition = styles({
  trigger: {
    grow: { base: 1, md: 0 },
    shrink: 1,
    basis: { base: 0, md: 'auto' },
    minW: { base: 0, md: 150 },
  },
});

export interface GenreSelectProps {
  genres: GenreCount[];
  genre?: string;
  onGenre: (genre: string | undefined) => void;
}

/** Every genre of a catalogue page with how many titles have it, named Genres
 * until one is picked. */
export function GenreSelect({ genres, genre, onGenre }: Readonly<GenreSelectProps>) {
  const t = useT();
  const s = useStyles(sDefinition);
  const active = genre ? genreOfSegment(genre) : undefined;
  return (
    <Select.Root
      label={t('browse.genres')}
      placeholder={t('browse.genres')}
      value={active ? genreSegment(active) : ''}
      onValueChange={(v) => onGenre(v === ALL_GENRES ? undefined : v)}
    >
      <Select.Trigger size="sm" style={s.trigger} />
      <Select.Item value={ALL_GENRES} label={t('browse.allGenres')} />
      {genres.map((g) => (
        <Select.Item
          key={g.slug}
          value={genreSegment(g.slug)}
          label={genreLabel(t, g.name)}
          icon={genreIcon(g.slug)}
          note={String(g.count)}
        />
      ))}
    </Select.Root>
  );
}
