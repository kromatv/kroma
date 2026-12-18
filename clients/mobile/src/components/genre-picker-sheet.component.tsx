import { BottomSheetFlatList, BottomSheetModal } from '@gorhom/bottom-sheet';
import { collectGenres, type GenreCount, genreLabel } from '@kromatv/core';
import {
  Box,
  radius as cornerRadius,
  genreIcon,
  Icon,
  styles,
  Text,
  useStyleScope,
  useStyles,
  useThemeVersion,
} from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { type Ref, useMemo, useState } from 'react';
import { Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NoAnswer } from '#mobile/components/no-answer.component';
import { SheetTitle, sheetChrome } from '#mobile/components/ui';
import { genreCatalogueQuery } from '#mobile/lib/genre-catalogue';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';
import { radius, spacing, type } from '#mobile/lib/theme';

const SNAP_POINTS = ['70%'];
const COLUMNS = 2;

export function GenrePickerSheet({
  onPick,
  ref,
}: Readonly<{ onPick: (slug: string) => void; ref?: Ref<BottomSheetModal> }>) {
  const scope = useStyleScope();
  useThemeVersion();

  const s = useStyles(sDefinition);

  const t = useT();
  const client = useClient();
  const insets = useSafeAreaInsets();
  const [asked, setAsked] = useState(false);

  const catalogue = useQuery({ ...genreCatalogueQuery(client), enabled: asked });
  const genres = useMemo(() => collectGenres(catalogue.data ?? []), [catalogue.data]);

  return (
    <BottomSheetModal
      ref={ref}
      {...sheetChrome(scope)}
      snapPoints={SNAP_POINTS}
      enableDynamicSizing={false}
      onChange={(index) => {
        if (index >= 0) {
          setAsked(true);
        }
      }}
    >
      <Box style={s.header}>
        <SheetTitle>{t('nav.genres')}</SheetTitle>
      </Box>
      {catalogue.data === undefined ? (
        <NoAnswer lookups={[catalogue]} />
      ) : (
        <BottomSheetFlatList
          data={genres}
          keyExtractor={(genre: GenreCount) => genre.slug}
          numColumns={COLUMNS}
          columnWrapperStyle={s.row}
          contentContainerStyle={[s.list, { paddingBottom: insets.bottom + spacing.lg }]}
          renderItem={({ item }: { item: GenreCount }) => (
            <Pressable
              onPress={() => onPick(item.slug)}
              style={({ pressed }) => [s.tile, pressed && s.tilePressed]}
              accessibilityRole="button"
            >
              <Box style={s.well}>
                <Icon
                  name={genreIcon(item.slug) ?? 'category'}
                  size={18}
                  thickness={1.9}
                  color="accentText"
                />
              </Box>
              <Box style={s.names}>
                <Text lines={1} style={s.label}>
                  {genreLabel(t, item.name)}
                </Text>
                <Text style={s.count}>{item.count}</Text>
              </Box>
            </Pressable>
          )}
        />
      )}
    </BottomSheetModal>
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
