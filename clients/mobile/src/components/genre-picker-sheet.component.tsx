import { collectGenres, type GenreCount, genreLabel } from '@kromatv/core';
import {
  Box,
  radius as cornerRadius,
  genreIcon,
  Icon,
  styles,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { type Ref, useState } from 'react';
import { Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NoAnswer } from '#mobile/components/no-answer.component';
import {
  SheetFlatList,
  type SheetHandle,
  SheetHeader,
  SheetModal,
  SheetTitle,
} from '#mobile/components/ui';
import { genreCatalogueQuery } from '#mobile/lib/genre-catalogue';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';
import { radius, spacing, type } from '#mobile/lib/theme';

interface GenrePickerSheetProps {
  onPick: (slug: string) => void;
  ref?: Ref<SheetHandle>;
}

/** Every genre of the library with its count, asked for once the sheet opens. */
export function GenrePickerSheet({ onPick, ref }: Readonly<GenrePickerSheetProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const [asked, setAsked] = useState(false);
  const catalogue = useQuery({ ...genreCatalogueQuery(useClient()), enabled: asked });

  return (
    <SheetModal
      ref={ref}
      title={t('nav.genres')}
      share="70%"
      width="md"
      onPresent={() => setAsked(true)}
    >
      <SheetHeader style={s.header}>
        <SheetTitle>{t('nav.genres')}</SheetTitle>
      </SheetHeader>
      {catalogue.data === undefined ? (
        <NoAnswer lookups={[catalogue]} />
      ) : (
        <GenreList genres={collectGenres(catalogue.data)} onPick={onPick} />
      )}
    </SheetModal>
  );
}

interface GenreListProps {
  genres: readonly GenreCount[];
  onPick: (slug: string) => void;
}

function GenreList({ genres, onPick }: Readonly<GenreListProps>) {
  const s = useStyles(sDefinition);
  const insets = useSafeAreaInsets();
  return (
    <SheetFlatList
      data={genres}
      keyExtractor={(genre) => genre.slug}
      numColumns={2}
      columnWrapperStyle={s.row}
      contentContainerStyle={[s.list, { paddingBottom: insets.bottom + spacing.lg }]}
      renderItem={({ item }) => <GenreChoice genre={item} onPress={() => onPick(item.slug)} />}
    />
  );
}

function GenreChoice({ genre, onPress }: Readonly<{ genre: GenreCount; onPress: () => void }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const icon = genreIcon(genre.slug) ?? 'category';
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [s.tile, pressed && s.tilePressed]}
      accessibilityRole="button"
    >
      <Box style={s.well}>
        <Icon name={icon} size={18} thickness={1.9} color="accentText" />
      </Box>
      <Box style={s.names}>
        <Text lines={1} style={s.label}>
          {genreLabel(t, genre.name)}
        </Text>
        <Text style={s.count}>{genre.count}</Text>
      </Box>
    </Pressable>
  );
}

const sDefinition = styles({
  header: { px: spacing.md, pt: spacing.sm },
  list: { px: spacing.md, gap: 10 },
  row: { gap: 10 },
  tile: {
    row: true,
    align: 'center',
    flex: true,
    gap: 10,
    minH: 56,
    px: 10,
    bg: 'surface3',
    radius: radius.md,
  },
  tilePressed: { bg: 'surface1' },
  well: { center: true, w: 34, h: 34, bg: 'accentSoft', radius: cornerRadius.md },
  names: { shrink: 1 },
  label: { ...type.body, fontWeight: '600' },
  count: { ...type.small },
});
