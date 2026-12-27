import { useState } from 'react';
import { Chip } from '#ui/components/atoms/chip';
import { GENRES, artOf } from '#ui/components/molecules/genre-choice/genre-choice.fixtures';
import type { SurfacePresentation } from '#ui/lib/surface/surface-presentation.hook';
import { GenrePicker } from './genre-picker.component';

const TOTAL = 412;

export function FilterChip({ presentation }: Readonly<{ presentation?: SurfacePresentation }>) {
  const [genre, setGenre] = useState<string | null>(null);
  const picked = GENRES.find(({ slug }) => slug === genre);
  return (
    <GenrePicker
      genres={GENRES}
      artOf={artOf}
      value={genre}
      all={TOTAL}
      onPick={setGenre}
      presentation={presentation}
    >
      <Chip icon="category" label={picked?.name ?? 'Genres'} active={picked !== undefined} />
    </GenrePicker>
  );
}
