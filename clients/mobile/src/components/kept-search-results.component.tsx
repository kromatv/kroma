import type { MediaCard, Show } from '@kromatv/client/media';
import { EmptyState, styles, Text, useStyles } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useT } from '#mobile/lib/i18n';
import { useGutters, usePageWidth } from '#mobile/lib/layout';
import { searchKept } from '#mobile/lib/offline/kept-search';
import { gridMetrics } from '#mobile/lib/poster-columns';
import { useClient } from '#mobile/lib/session';
import { spacing, type } from '#mobile/lib/theme';
import { sectionCard } from './cards';
import { PosterGrid } from './poster-grid.component';

const NO_MOVIES: MediaCard[] = [];
const NO_SHOWS: Show[] = [];

/** What `query` finds among the films and shows the phone kept, for a search
 *  made with the server out of reach. */
export function KeptSearchResults({ query }: Readonly<{ query: string }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const client = useClient();
  const gutters = useGutters();
  const { cardW } = gridMetrics(usePageWidth(), gutters.left + gutters.right);
  const movies = useQuery({ ...client.query.media.movieCards(), enabled: false }).data;
  const shows = useQuery({ ...client.query.media.showCards(), enabled: false }).data;
  const entries = useMemo(
    () => searchKept({ movies: movies ?? NO_MOVIES, shows: shows ?? NO_SHOWS }, query),
    [movies, shows, query],
  );

  if (entries.length === 0) {
    return (
      <EmptyState.Root layout="fill" icon="search">
        <EmptyState.Title>{t('search.noResults')}</EmptyState.Title>
        <EmptyState.Hint>{t('offline.searchKept')}</EmptyState.Hint>
      </EmptyState.Root>
    );
  }
  return (
    <PosterGrid
      cards={entries.map((entry) => sectionCard(entry, client, cardW))}
      gutters={gutters}
      header={<Text style={[s.note, gutters.style]}>{t('offline.searchKept')}</Text>}
    />
  );
}

const sDefinition = styles({
  note: { ...type.small, pb: spacing.sm },
});
