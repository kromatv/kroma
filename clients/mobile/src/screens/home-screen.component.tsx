import {
  activeTheme,
  Box,
  color,
  styles,
  useStyleScope,
  useStyles,
  useThemeVersion,
} from '@kromatv/ui/kit';
import { ContinueRail, HeroCarousel } from '@kromatv/app';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { RefreshControl, ScrollView } from 'react-native';
import { HomeFilterChips } from '#mobile/components/home-filter-chips.component';
import { HomeHeader } from '#mobile/components/home/home-header.component';
import { HomeSection } from '#mobile/components/home/home-section.component';
import { MyListRail } from '#mobile/components/home/my-list-rail.component';
import { RoomsNowRail } from '#mobile/components/home/rooms-now-rail.component';
import { NoAnswer } from '#mobile/components/no-answer.component';
import { SectionTitle } from '#mobile/components/ui';
import { useHomeFeed } from '#mobile/lib/home-feed.hook';
import {
  drawsClientMyList,
  featuredFallback,
  planHome,
  servesHero,
} from '#mobile/lib/home-sections';
import { filterResume, type TitleFilter } from '#mobile/lib/home-filter';
import { useT } from '#mobile/lib/i18n';
import { useRecheckServer } from '#mobile/lib/offline/offline';
import { useClient } from '#mobile/lib/session';
import { TAB_BAR_CLEARANCE } from '#mobile/lib/theme';

export default function Home() {
  const scope = useStyleScope();
  useThemeVersion();

  const s = useStyles(sDefinition);

  const t = useT();
  const client = useClient();
  const recheck = useRecheckServer();
  const [filter, setFilter] = useState<TitleFilter>(null);

  const home = useHomeFeed();
  const olderServer = home.data !== undefined && !servesHero(home.data);
  const featured = useQuery({
    ...client.query.media.featured(),
    staleTime: 5 * 60_000,
    enabled: olderServer,
  });
  const cont = useQuery({
    ...client.query.playback.continueWatching(),
    staleTime: 30_000,
  });

  if (home.data === undefined) {
    return <NoAnswer lookups={[home]} />;
  }

  const plan = planHome(home.data, filter);
  const resumable = cont.data ?? [];
  const resume = filterResume(resumable, filter);
  const featuredPick = olderServer ? featuredFallback(featured.data, filter) : null;

  return (
    <ScrollView
      style={s.screen}
      refreshControl={
        <RefreshControl
          refreshing={home.isRefetching}
          onRefresh={() => {
            recheck();
            void home.refetch();
            void cont.refetch();
            if (olderServer) {
              void featured.refetch();
            }
          }}
          tintColor={color('textMuted', activeTheme(scope.theme))}
        />
      }
    >
      <HomeHeader />
      <HomeFilterChips filter={filter} onFilter={setFilter} />
      {plan.hero ? <HomeSection row={plan.hero} resumable={resumable} /> : null}
      {featuredPick ? (
        <HeroCarousel
          entries={[{ entry: featuredPick, rank: 1, note: null }]}
          resumable={resumable}
        />
      ) : null}
      <RoomsNowRail />
      {resume.length > 0 ? (
        <Box>
          <SectionTitle>{t('content.continueWatching')}</SectionTitle>
          <ContinueRail entries={resume} />
        </Box>
      ) : null}
      {drawsClientMyList(home.data) ? <MyListRail filter={filter} /> : null}
      {plan.rows.map((row) => (
        <HomeSection key={row.id} row={row} resumable={resumable} />
      ))}
      <Box style={{ height: TAB_BAR_CLEARANCE }} />
    </ScrollView>
  );
}

const sDefinition = styles({
  screen: { flex: true, bg: 'bg' },
});
