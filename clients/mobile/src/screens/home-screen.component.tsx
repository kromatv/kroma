import { homeScroller } from '#mobile/lib/lab.hook';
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
import { type ReactNode, useState } from 'react';
import { RefreshControl } from 'react-native';
import Animated from 'react-native-reanimated';
import { HomeFilterChips } from '#mobile/components/home-filter-chips.component';
import { HomeHeader } from '#mobile/components/home/home-header.component';
import { HomeSection } from '#mobile/components/home/home-section.component';
import { MyListRail } from '#mobile/components/home/my-list-rail.component';
import { RoomsNowRail } from '#mobile/components/home/rooms-now-rail.component';
import { NoAnswer } from '#mobile/components/no-answer.component';
import { usePinnedRoom } from '#mobile/components/pinned-top.component';
import { SectionTitle } from '#mobile/components/ui';
import { useBarFade } from '#mobile/lib/bar-fade.hook';
import { filterResume, type TitleFilter } from '#mobile/lib/home-filter';
import { useHomeQueries } from '#mobile/lib/home-queries.hook';
import { drawsClientMyList, featuredFallback, planHome } from '#mobile/lib/home-sections';
import { useT } from '#mobile/lib/i18n';
import { TAB_BAR_CLEARANCE } from '#mobile/lib/theme';

const VEIL_IN = 24;

export default function Home() {
  const [filter, setFilter] = useState<TitleFilter>(null);
  const { home, featured, resumable, refresh } = useHomeQueries();

  if (home.data === undefined) {
    return <NoAnswer lookups={[home]} />;
  }

  const { hero, rows } = planHome(home.data, filter);
  return (
    <HomePage refreshing={home.isRefetching} onRefresh={refresh}>
      <HomeFilterChips filter={filter} onFilter={setFilter} />
      {hero ? <HomeSection row={hero} resumable={resumable} /> : null}
      <Featured pick={featuredFallback(featured, filter)} resumable={resumable} />
      <RoomsNowRail />
      <ContinueWatching entries={filterResume(resumable, filter)} />
      {drawsClientMyList(home.data) ? <MyListRail filter={filter} /> : null}
      {rows.map((row) => (
        <HomeSection key={row.id} row={row} resumable={resumable} />
      ))}
    </HomePage>
  );
}

interface HomePageProps {
  refreshing: boolean;
  onRefresh: () => void;
  children: ReactNode;
}

function HomePage({ children, ...pull }: Readonly<HomePageProps>) {
  const scope = useStyleScope();
  useThemeVersion();
  const s = useStyles(sDefinition);
  const { fade, onScroll } = useBarFade(VEIL_IN);
  const top = usePinnedRoom();
  const tint = color('textMuted', activeTheme(scope.theme));

  return (
    <Box style={s.screen}>
      <Animated.ScrollView
        ref={(at: any) => { if (at) homeScroller.current = at; }}
        contentContainerStyle={[s.body, { paddingTop: top }]}
        onScroll={onScroll}
        scrollEventThrottle={16}
        refreshControl={<RefreshControl {...pull} progressViewOffset={top} tintColor={tint} />}
      >
        {children}
      </Animated.ScrollView>
      <HomeHeader fade={fade} />
    </Box>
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
  body: { pb: TAB_BAR_CLEARANCE },
});
