import { ContinueRail, HeroCarousel } from '@kromatv/app';
import type { ContinueItem } from '@kromatv/client/media';
import type { HomeEntry } from '@kromatv/core';
import {
  activeTheme,
  Box,
  color,
  styles,
  useStyleScope,
  useStyles,
  useThemeVersion,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { RefreshControl, ScrollView } from 'react-native';
import { HomeFilterChips } from '#mobile/components/home-filter-chips.component';
import { HomeHeader } from '#mobile/components/home/home-header.component';
import { HomeSection } from '#mobile/components/home/home-section.component';
import { MyListRail } from '#mobile/components/home/my-list-rail.component';
import { RoomsNowRail } from '#mobile/components/home/rooms-now-rail.component';
import { NoAnswer } from '#mobile/components/no-answer.component';
import { SectionTitle } from '#mobile/components/ui';
import { filterResume, type TitleFilter } from '#mobile/lib/home-filter';
import { useHomeQueries } from '#mobile/lib/home-queries.hook';
import { drawsClientMyList, featuredFallback, planHome } from '#mobile/lib/home-sections';
import { useT } from '#mobile/lib/i18n';
import { TAB_BAR_CLEARANCE } from '#mobile/lib/theme';

export default function Home() {
  const scope = useStyleScope();
  useThemeVersion();
  const s = useStyles(sDefinition);
  const [filter, setFilter] = useState<TitleFilter>(null);
  const { home, featured, resumable, refresh } = useHomeQueries();

  if (home.data === undefined) {
    return <NoAnswer lookups={[home]} />;
  }

  const { hero, rows } = planHome(home.data, filter);
  const tint = color('textMuted', activeTheme(scope.theme));
  return (
    <ScrollView
      style={s.screen}
      refreshControl={
        <RefreshControl refreshing={home.isRefetching} onRefresh={refresh} tintColor={tint} />
      }
    >
      <HomeHeader />
      <HomeFilterChips filter={filter} onFilter={setFilter} />
      {hero ? <HomeSection row={hero} resumable={resumable} /> : null}
      <Featured pick={featuredFallback(featured, filter)} resumable={resumable} />
      <RoomsNowRail />
      <ContinueWatching entries={filterResume(resumable, filter)} />
      {drawsClientMyList(home.data) ? <MyListRail filter={filter} /> : null}
      {rows.map((row) => (
        <HomeSection key={row.id} row={row} resumable={resumable} />
      ))}
      <Box style={s.end} />
    </ScrollView>
  );
}

interface FeaturedProps {
  pick: HomeEntry | null;
  resumable: ContinueItem[];
}

function Featured({ pick, resumable }: Readonly<FeaturedProps>) {
  if (!pick) {
    return null;
  }
  return <HeroCarousel entries={[{ entry: pick, rank: 1, note: null }]} resumable={resumable} />;
}

function ContinueWatching({ entries }: Readonly<{ entries: ContinueItem[] }>) {
  const t = useT();

  if (entries.length === 0) {
    return null;
  }
  return (
    <Box>
      <SectionTitle>{t('content.continueWatching')}</SectionTitle>
      <ContinueRail entries={entries} />
    </Box>
  );
}

const sDefinition = styles({
  screen: { flex: true, bg: 'bg' },
  end: { h: TAB_BAR_CLEARANCE },
});
