import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { genreSegment } from '@kromatv/core';
import { Chip, Icon, IconButton, styles, useStyles } from '@kromatv/ui/kit';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useRef } from 'react';
import { ScrollView } from 'react-native';
import { GenrePickerSheet } from '#mobile/components/genre-picker-sheet.component';
import type { TitleFilter } from '#mobile/lib/home-filter';
import { useT } from '#mobile/lib/i18n';
import { STRIP_REACH, useGutters } from '#mobile/lib/layout';
import { spacing } from '#mobile/lib/theme';

const CLEAR_DIAMETER = 36;

export function HomeFilterChips({
  filter,
  onFilter,
}: Readonly<{ filter: TitleFilter; onFilter: (next: TitleFilter) => void }>) {
  const s = useStyles(sDefinition);

  const t = useT();
  const router = useRouter();
  const gutters = useGutters();
  const genres = useRef<BottomSheetModal>(null);

  const choose = (next: TitleFilter) => {
    void Haptics.selectionAsync();
    onFilter(next);
  };

  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={s.strip}
        contentContainerStyle={[s.row, gutters.style]}
      >
        {filter === null ? null : (
          <IconButton
            variant="glass"
            diameter={CLEAR_DIAMETER}
            glyph={16}
            icon="x"
            label={t('content.clearFilter')}
            onPress={() => choose(null)}
          />
        )}
        {filter === 'show' ? null : (
          <Chip
            variant="outline"
            label={t('nav.films')}
            active={filter === 'movie'}
            pressed={filter === 'movie'}
            onPress={() => choose(filter === 'movie' ? null : 'movie')}
          />
        )}
        {filter === 'movie' ? null : (
          <Chip
            variant="outline"
            label={t('nav.series')}
            active={filter === 'show'}
            pressed={filter === 'show'}
            onPress={() => choose(filter === 'show' ? null : 'show')}
          />
        )}
        <Chip variant="outline" label={t('nav.genres')} onPress={() => genres.current?.present()}>
          <Icon name="chevron-down" size={14} thickness={2} color="text" />
        </Chip>
      </ScrollView>
      <GenrePickerSheet
        ref={genres}
        onPick={(slug) => {
          genres.current?.dismiss();
          router.push(`/genre/${genreSegment(slug)}` as never);
        }}
      />
    </>
  );
}

const sDefinition = styles({
  strip: { mb: -STRIP_REACH },
  row: { row: true, align: 'center', gap: 8, pt: spacing.md, pb: STRIP_REACH },
});
