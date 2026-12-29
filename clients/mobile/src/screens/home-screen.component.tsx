import type { ContinueItem } from '@kromatv/client/media';
import { ContinueTitles } from '@kromatv/app';
import { activeTheme, Box, color, styles, useStyleScope, useThemeVersion } from '@kromatv/ui/kit';
import { type ReactNode, useState } from 'react';
import { RefreshControl } from 'react-native';
import Animated from 'react-native-reanimated';
import { HomeFront } from '#mobile/components/home/home-front.component';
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
import {
  drawsClientMyList,
  featuredFallback,
  featuredRow,
  planHome,
} from '#mobile/lib/home-sections';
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
  const watching = filterResume(resumable, filter);
  return (
    <HomePage {...pull}>
      <HomeFront
        hero={hero ?? featuredRow(featuredFallback(featured, filter))}
        resumable={resumable}
        filter={filter}
        onFilter={setFilter}
      />
      <RoomsNowRail />
      <ContinueTitles
        entries={watching}
        renderHeading={(title) => <SectionTitle>{title}</SectionTitle>}
      />
      <NextReady entries={watching} />
      {drawsClientMyList(home.data) ? <MyListRail filter={filter} /> : null}
      {rows.map((row) => (
        <HomeSection key={row.id} row={row} />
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
        contentContainerStyle={s.body}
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

function NextReady({ entries }: Readonly<{ entries: ContinueItem[] }>) {
  const isDrawn = useQuiet();
  const [latest] = entries;
  return isDrawn && latest ? <ReadyToPlay id={latest.item.id} /> : null;
}

const s = styles({
  screen: { flex: true, bg: 'bg' },
  body: { pb: TAB_BAR_CLEARANCE },
});
