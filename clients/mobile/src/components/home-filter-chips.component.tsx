import { genreSegment } from '@kromatv/core';
import { type ChipProps, IconButton, styles } from '@kromatv/ui/kit';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView } from 'react-native';
import { GenreDoorChip } from '#mobile/components/genre-chip.component';
import { KindChips } from '#mobile/components/kind-chips.component';
import type { TitleFilter } from '#mobile/lib/home-filter';
import { useT } from '#mobile/lib/i18n';
import { STRIP_REACH, useGutters } from '#mobile/lib/layout';
import { spacing } from '#mobile/lib/theme';

const CLEAR = { outline: 'glass', scrim: 'scrim' } as const;

interface HomeFilterChipsProps {
  filter: TitleFilter;
  /** `scrim` over a picture, `outline` on the page. */
  variant: Extract<ChipProps['variant'], 'outline' | 'scrim'>;
  onFilter: (next: TitleFilter) => void;
}

const genrePage = (slug: string, kind: TitleFilter) => ({
  pathname: '/genre/[name]' as const,
  params: { name: genreSegment(slug), ...(kind && { kind }) },
});

function Strip({ children }: Readonly<{ children: ReactNode }>) {
  const gutters = useGutters();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={s.strip}
      contentContainerStyle={[s.row, gutters.style]}
    >
      {children}
    </ScrollView>
  );
}

/** What the home page can be narrowed to: films, series, or a genre's own page. */
export function HomeFilterChips({ filter, variant, onFilter }: Readonly<HomeFilterChipsProps>) {
  const t = useT();
  const router = useRouter();
  const choose = (next: TitleFilter) => {
    void Haptics.selectionAsync();
    onFilter(next);
  };
  const kinds = filter ? [filter] : undefined;
  return (
    <Strip>
      {filter ? (
        <IconButton
          variant={CLEAR[variant]}
          diameter={36}
          glyph={16}
          icon="x"
          label={t('content.clearFilter')}
          onPress={() => choose(null)}
        />
      ) : null}
      <KindChips variant={variant} kinds={kinds} kind={filter} onKind={choose} />
      <GenreDoorChip
        variant={variant}
        kind={filter}
        onPick={(slug) => router.push(genrePage(slug, filter))}
      />
    </Strip>
  );
}

const s = styles({
  strip: { mb: -STRIP_REACH },
  row: { row: true, align: 'center', gap: 8, pt: spacing.md, pb: STRIP_REACH },
});
