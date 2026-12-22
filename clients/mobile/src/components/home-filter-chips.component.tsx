import { genreSegment } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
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
import type { SheetHandle } from '#mobile/components/ui';

type FilterKind = NonNullable<TitleFilter>;

const LABEL: Record<FilterKind, MessageKey> = { movie: 'nav.films', show: 'nav.series' };

interface HomeFilterChipsProps {
  filter: TitleFilter;
  onFilter: (next: TitleFilter) => void;
}

interface KindFiltersProps {
  filter: TitleFilter;
  onChoose: (next: TitleFilter) => void;
}

function KindFilters({ filter, onChoose }: Readonly<KindFiltersProps>) {
  const t = useT();
  const kinds: FilterKind[] = filter ? [filter] : ['movie', 'show'];
  return (
    <>
      {filter ? (
        <IconButton
          variant="glass"
          diameter={36}
          glyph={16}
          icon="x"
          label={t('content.clearFilter')}
          onPress={() => onChoose(null)}
        />
      ) : null}
      {kinds.map((kind) => (
        <Chip
          key={kind}
          variant="outline"
          label={t(LABEL[kind])}
          active={filter === kind}
          pressed={filter === kind}
          onPress={() => onChoose(filter ? null : kind)}
        />
      ))}
    </>
  );
}

function useGenrePicker() {
  const router = useRouter();
  const sheet = useRef<SheetHandle>(null);
  return {
    sheet,
    open: () => sheet.current?.present(),
    pick: (slug: string) => {
      sheet.current?.dismiss();
      router.push(`/genre/${genreSegment(slug)}`);
    },
  };
}

/** What the home page can be narrowed to: films, series, or a genre's own page. */
export function HomeFilterChips({ filter, onFilter }: Readonly<HomeFilterChipsProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const gutters = useGutters();
  const { sheet, open, pick } = useGenrePicker();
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
        <KindFilters filter={filter} onChoose={choose} />
        <Chip variant="outline" label={t('nav.genres')} onPress={open}>
          <Icon name="chevron-down" size={14} thickness={2} color="text" />
        </Chip>
      </ScrollView>
      <GenrePickerSheet ref={sheet} onPick={pick} />
    </>
  );
}

const sDefinition = styles({
  strip: { mb: -STRIP_REACH },
  row: { row: true, align: 'center', gap: 8, pt: spacing.md, pb: STRIP_REACH },
});
