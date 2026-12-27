import { genreSegment } from '@kromatv/core';
import { IconButton, styles } from '@kromatv/ui/kit';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { ScrollView } from 'react-native';
import { GenreDoorChip } from '#mobile/components/genre-chip.component';
import { KindChips } from '#mobile/components/kind-chips.component';
import type { TitleFilter } from '#mobile/lib/home-filter';
import { useT } from '#mobile/lib/i18n';
import { STRIP_REACH, useGutters } from '#mobile/lib/layout';
import { spacing } from '#mobile/lib/theme';

interface HomeFilterChipsProps {
  filter: TitleFilter;
  onFilter: (next: TitleFilter) => void;
}

function ShowAll({ onPress }: Readonly<{ onPress: () => void }>) {
  const t = useT();
  return (
    <IconButton
      variant="glass"
      diameter={36}
      glyph={16}
      icon="x"
      label={t('content.clearFilter')}
      onPress={onPress}
    />
  );
}

/** What the home page can be narrowed to: films, series, or a genre's own page. */
export function HomeFilterChips({ filter, onFilter }: Readonly<HomeFilterChipsProps>) {
  const gutters = useGutters();
  const router = useRouter();
  const openGenre = (slug: string) =>
    router.push({
      pathname: '/genre/[name]',
      params: { name: genreSegment(slug), ...(filter && { kind: filter }) },
    });
  const choose = (next: TitleFilter) => {
    void Haptics.selectionAsync();
    onFilter(next);
  };
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={s.strip}
      contentContainerStyle={[s.row, gutters.style]}
    >
      {filter ? <ShowAll onPress={() => choose(null)} /> : null}
      <KindChips
        variant="outline"
        kinds={filter ? [filter] : undefined}
        kind={filter}
        onKind={choose}
      />
      <GenreDoorChip variant="outline" kind={filter} onPick={openGenre} />
    </ScrollView>
  );
}

const s = styles({
  strip: { mb: -STRIP_REACH },
  row: { row: true, align: 'center', gap: 8, pt: spacing.md, pb: STRIP_REACH },
});
