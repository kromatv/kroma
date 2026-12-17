// A my-list id can name a movie OR a show, so the ids are resolved against both
// catalogues, in the order the server returned them (newest first).

import type { MediaCard, Show } from '@kromatv/client/media';
import { Box, EmptyState, styles, Text, typeSpec as textRoles, useStyles } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type CardModel, movieCard, showCard } from '#mobile/components/cards';
import { PosterGrid } from '#mobile/components/poster-grid.component';
import { gridMetrics } from '#mobile/lib/poster-columns';
import { ErrorView, Loading } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { useGutters, usePageWidth } from '#mobile/lib/layout';
import { useClient } from '#mobile/lib/session';
import { spacing, type } from '#mobile/lib/theme';

function MyListHeading({ count }: Readonly<{ count: number }>) {
  const s = useStyles(sDefinition);
  const t = useT();

  return (
    <Box style={s.heading}>
      <Text accessibilityRole="header" style={s.title}>
        {t('nav.myList')}
      </Text>
      {count > 0 ? <Text style={s.count}>{t('content.titleCount', { count })}</Text> : null}
    </Box>
  );
}

export default function MyList() {
  const s = useStyles(sDefinition);

  const t = useT();
  const client = useClient();
  const width = usePageWidth();
  const insets = useSafeAreaInsets();
  const gutters = useGutters();
  const { cardW } = gridMetrics(width, gutters.left + gutters.right);

  const ids = useQuery(client.query.playback.myList());
  const movies = useQuery(client.query.media.movieCards());
  const shows = useQuery(client.query.media.showCards());

  const cards: CardModel[] = useMemo(() => {
    const movieById = new Map<string, MediaCard>((movies.data ?? []).map((m) => [m.id, m]));
    const showById = new Map<string, Show>((shows.data ?? []).map((show) => [show.id, show]));
    const out: CardModel[] = [];
    for (const id of ids.data ?? []) {
      const movie = movieById.get(id);
      if (movie) {
        out.push(movieCard(movie, client, cardW));
        continue;
      }
      const show = showById.get(id);
      if (show) {
        out.push(showCard(show, client, cardW));
      }
    }
    return out;
  }, [ids.data, movies.data, shows.data, client, cardW]);

  const pending = ids.isPending || movies.isPending || shows.isPending;
  const error = ids.isError || movies.isError || shows.isError;
  if (pending) {
    return <Loading label={t('common.loading')} />;
  }
  if (error) {
    return (
      <ErrorView
        message={t('error.serverBody')}
        retryLabel={t('error.retry')}
        onRetry={() => void ids.refetch()}
      />
    );
  }

  const header = (
    <Box style={[{ paddingTop: insets.top + spacing.sm }, gutters.style]}>
      <MyListHeading count={cards.length} />
    </Box>
  );

  return (
    <Box style={s.screen}>
      <PosterGrid
        cards={cards}
        gutters={gutters}
        header={header}
        empty={
          <EmptyState.Root layout="fill" icon="bookmark">
            <EmptyState.Title>{t('content.myListEmpty')}</EmptyState.Title>
            <EmptyState.Hint>{t('content.myListEmptyHint')}</EmptyState.Hint>
          </EmptyState.Root>
        }
        refreshing={ids.isRefetching}
        onRefresh={() => void ids.refetch()}
      />
    </Box>
  );
}

const sDefinition = styles({
  screen: { flex: true, bg: 'bg' },
  heading: { gap: 2, mb: spacing.md },
  title: { ...type.display, fontSize: textRoles.heading.size },
  count: { ...type.caption, color: 'textMuted', fontVariant: ['tabular-nums'] },
});
