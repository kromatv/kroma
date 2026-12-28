import type { MediaCard, ShowCard } from '@kromatv/client/media';
import { collectGenres, genreShowcases } from '@kromatv/core';
import { GenreChoice, styles } from '@kromatv/ui/kit';
import type { ReactNode, Ref } from 'react';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  type SheetHandle,
  SheetHeader,
  SheetModal,
  SheetScroll,
  SheetTitle,
} from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';
import { spacing } from '#mobile/lib/theme';

const ART_WIDTH = 420;
const DIALOG_ROOM = 560;

type Titles = readonly (MediaCard | ShowCard)[];

export interface GenrePickerSheetProps {
  titles: Titles | undefined;
  waiting?: ReactNode;
  genre?: string;
  onPick: (slug: string) => void;
  onClear?: () => void;
  onPresent?: () => void;
  ref?: Ref<SheetHandle>;
}

/** Every genre of the titles, each a tile in its own colour. */
export function GenrePickerSheet(props: Readonly<GenrePickerSheetProps>) {
  const { titles, waiting, onPresent, ref } = props;
  const t = useT();

  return (
    <SheetModal ref={ref} title={t('nav.genres')} share="85%" width="md" onPresent={onPresent}>
      <SheetHeader style={s.header}>
        <SheetTitle>{t('nav.genres')}</SheetTitle>
      </SheetHeader>
      {titles === undefined ? waiting : <Genres {...props} titles={titles} />}
    </SheetModal>
  );
}

function Genres(props: Readonly<GenrePickerSheetProps & { titles: Titles }>) {
  const { titles, genre, onPick, onClear } = props;
  const { artwork } = useClient().media;
  const { bottom } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const showcases = genreShowcases(titles);
  const artOf = (slug: string) => {
    const showcase = showcases.get(slug);
    return showcase ? artwork.backdropFor(showcase, ART_WIDTH) : null;
  };
  return (
    <SheetScroll style={{ paddingHorizontal: spacing.md, paddingBottom: bottom + spacing.lg }}>
      <GenreChoice
        width={Math.min(width - 2 * spacing.md, DIALOG_ROOM)}
        genres={collectGenres(titles)}
        artOf={artOf}
        value={genre ?? (onClear ? null : undefined)}
        all={onClear ? titles.length : undefined}
        onPick={(slug) => (slug === null ? onClear?.() : onPick(slug))}
      />
    </SheetScroll>
  );
}

const s = styles({ header: { px: spacing.md, pt: spacing.sm } });
