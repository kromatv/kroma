import { styles, Text } from '@kromatv/ui/kit';
import { useT } from '#mobile/lib/i18n';
import { usePosterPage } from '#mobile/lib/poster-page.hook';
import { useClient } from '#mobile/lib/session';
import { spacing, type } from '#mobile/lib/theme';
import { sectionCard } from './cards';
import { EmptyPage } from './empty-page.component';
import { PosterGrid } from './poster-grid.component';
import { useKeptMatches } from './search/kept-matches.hook';

/** What `query` finds among the films and shows the phone kept, for a search
 *  made with the server out of reach. */
export function KeptSearchResults({ query }: Readonly<{ query: string }>) {
  const t = useT();
  const client = useClient();
  const { gutters, cardW } = usePosterPage();
  const entries = useKeptMatches(query);

  if (entries.length === 0) {
    return <EmptyPage icon="search" title={t('search.noResults')} hint={t('offline.searchKept')} />;
  }
  return (
    <PosterGrid
      cards={entries.map((entry) => sectionCard(entry, client, cardW))}
      gutters={gutters}
      header={<Text style={[s.note, gutters.style]}>{t('offline.searchKept')}</Text>}
    />
  );
}

const s = styles({
  note: { ...type.small, pb: spacing.sm },
});
