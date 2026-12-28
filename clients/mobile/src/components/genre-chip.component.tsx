import type { MediaCard, ShowCard } from '@kromatv/client/media';
import { type GenreCount, genreLabel } from '@kromatv/core';
import { type ChipProps, genreIcon } from '@kromatv/ui/kit';
import { useRef, useState } from 'react';
import type { SheetHandle } from '#mobile/components/ui';
import { useGenreCatalogue } from '#mobile/lib/genre-catalogue.hook';
import type { TitleFilter } from '#mobile/lib/home-filter';
import { useT } from '#mobile/lib/i18n';
import { GenrePickerSheet } from './genre-picker-sheet.component';
import { NoAnswer } from './no-answer.component';
import { PickChip } from './pick-chip.component';

function useSheet() {
  const sheet = useRef<SheetHandle>(null);
  const picking =
    <Args extends unknown[]>(then: (...args: Args) => void) =>
    (...args: Args) => {
      sheet.current?.dismiss();
      then(...args);
    };
  return { sheet, open: () => sheet.current?.present(), picking };
}

export interface GenreFilterChipProps {
  titles: readonly (MediaCard | ShowCard)[];
  genre: GenreCount | null;
  onGenre: (slug: string | null) => void;
}

/** What narrows a page to one genre of its `titles`: named after the genre in
 *  force, and lit while there is one. */
export function GenreFilterChip({ titles, genre, onGenre }: Readonly<GenreFilterChipProps>) {
  const t = useT();
  const { sheet, open, picking } = useSheet();
  return (
    <>
      <PickChip
        active={genre !== null}
        icon={genre ? genreIcon(genre.slug) : 'category'}
        label={genre ? genreLabel(t, genre.name) : t('nav.genres')}
        onPress={open}
      />
      <GenrePickerSheet
        ref={sheet}
        titles={titles}
        genre={genre?.slug}
        onPick={picking(onGenre)}
        onClear={picking(() => onGenre(null))}
      />
    </>
  );
}

export interface GenreDoorChipProps extends Pick<ChipProps, 'variant' | 'icon'> {
  kind: TitleFilter;
  genre?: string;
  onPick: (slug: string) => void;
}

/** What leads to a genre's own page, from every genre of the library. The
 *  library is asked for once it opens. */
export function GenreDoorChip(props: Readonly<GenreDoorChipProps>) {
  const { kind, genre, onPick, variant, icon } = props;
  const t = useT();
  const { sheet, open, picking } = useSheet();
  const [asked, setAsked] = useState(false);
  const catalogue = useGenreCatalogue({ enabled: asked, kind });
  return (
    <>
      <PickChip variant={variant} icon={icon} label={t('nav.genres')} onPress={open} />
      <GenrePickerSheet
        ref={sheet}
        titles={catalogue.data}
        waiting={<NoAnswer lookups={[catalogue]} />}
        genre={genre}
        onPick={picking(onPick)}
        onPresent={() => setAsked(true)}
      />
    </>
  );
}
