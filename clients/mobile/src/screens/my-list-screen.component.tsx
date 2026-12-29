import type { HomeEntry } from '@kromatv/core';
import { Box, styles, Text, typeSpec } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { sectionCard } from '#mobile/components/cards';
import { EmptyPage } from '#mobile/components/empty-page.component';
import { PageKromie } from '#mobile/components/kromie/page-kromie.component';
import { NoAnswer } from '#mobile/components/no-answer.component';
import { PinnedTop } from '#mobile/components/pinned-top.component';
import { PosterGrid } from '#mobile/components/poster-grid.component';
import { useBarFade } from '#mobile/lib/bar-fade.hook';
import { useT } from '#mobile/lib/i18n';
import { useGutters } from '#mobile/lib/layout';
import { listedTitles } from '#mobile/lib/listed-titles';
import { useRecheckServer } from '#mobile/lib/offline/offline';
import { usePosterPage } from '#mobile/lib/poster-page.hook';
import { usePull } from '#mobile/lib/pull.hook';
import { useClient } from '#mobile/lib/session';
import { spacing, type } from '#mobile/lib/theme';

export default function MyListScreen() {
  const { query } = useClient();
  const recheck = useRecheckServer();
  const ids = useQuery(query.playback.myList());
  const movies = useQuery(query.media.movieCards());
  const shows = useQuery(query.media.showCards());
  const pull = usePull(() => {
    recheck();
    return ids.refetch();
  });
  const titles = useMemo(
    () =>
      ids.data &&
      movies.data &&
      shows.data &&
      listedTitles(ids.data, { movies: movies.data, shows: shows.data }),
    [ids.data, movies.data, shows.data],
  );
  if (!titles) {
    return <NoAnswer lookups={[ids, movies, shows]} />;
  }
  return <ListedTitles titles={titles} {...pull} />;
}

const TITLE_GONE = 40;

interface ListedTitlesProps {
  titles: readonly HomeEntry[];
  refreshing: boolean;
  onRefresh(): void;
}

function ListedTitles({ titles, ...pull }: Readonly<ListedTitlesProps>) {
  const t = useT();
  const client = useClient();
  const { gutters, cardW } = usePosterPage();
  const { fade } = useBarFade(TITLE_GONE);
  const cards = useMemo(
    () => titles.map((entry) => sectionCard(entry, client, cardW)),
    [titles, client, cardW],
  );

  return (
    <Box style={s.screen}>
      <PosterGrid
        {...pull}
        scrollY={fade.scrollY}
        cards={cards}
        gutters={gutters}
        header={<Heading count={cards.length} />}
        empty={
          <EmptyPage
            art={<PageKromie scene="popcorn" />}
            title={t('content.myListEmpty')}
            hint={t('content.myListEmptyHint')}
          />
        }
      />
      <PinnedTop title={t('nav.myList')} fade={fade} />
    </Box>
  );
}

function Heading({ count }: Readonly<{ count: number }>) {
  const t = useT();
  const { top } = useSafeAreaInsets();
  const gutters = useGutters();

  return (
    <Box style={[s.heading, gutters.style, { paddingTop: top + spacing.sm }]}>
      <Text accessibilityRole="header" style={s.title}>
        {t('nav.myList')}
      </Text>
      {count > 0 ? <Text style={s.count}>{t('content.titleCount', { count })}</Text> : null}
    </Box>
  );
}

const s = styles({
  screen: { flex: true, bg: 'bg' },
  heading: { gap: 2, mb: spacing.md },
  title: { ...type.display, fontSize: typeSpec.heading.size },
  count: { ...type.caption, color: 'textMuted', tabular: true },
});
