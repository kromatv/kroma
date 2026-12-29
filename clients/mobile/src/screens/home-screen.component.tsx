import { ContinueRail, HeroCarousel } from '@kromatv/app';
import type { ContinueItem } from '@kromatv/client/media';
import type { HomeEntry } from '@kromatv/core';
import { activeTheme, Box, color, styles, useStyleScope, useThemeVersion } from '@kromatv/ui/kit';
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
import { useQuiet } from '#mobile/lib/quiet.hook';
import { TAB_BAR_CLEARANCE } from '#mobile/lib/theme';
import { ReadyToPlay } from '#mobile/player/ahead/ready-to-play.component';

const VEIL_IN = 24;

export default function Home() {
  const [filter, setFilter] = useState<TitleFilter>(null);
  const { home, featured, resumable, pull } = useHomeQueries();

  if (home.data === undefined) {
    return <NoAnswer lookups={[home]} />;
  }

  const { hero, rows } = planHome(home.data, filter);
  return (
    <HomePage {...pull}>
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
  const { fade, onScroll } = useBarFade(VEIL_IN);
  const top = usePinnedRoom();
  const tint = color('textMuted', activeTheme(scope.theme));

  return (
    <Box style={s.screen}>
      <Animated.ScrollView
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
  const isDrawn = useQuiet();
  const [latest] = entries;

  if (!latest) {
    return null;
  }
  return (
    <Box>
      <SectionTitle>{t('content.continueWatching')}</SectionTitle>
      <ContinueRail entries={entries} />
      {isDrawn ? <ReadyToPlay id={latest.item.id} /> : null}
    </Box>
  );
}

const s = styles({
  screen: { flex: true, bg: 'bg' },
  body: { pb: TAB_BAR_CLEARANCE },
});
