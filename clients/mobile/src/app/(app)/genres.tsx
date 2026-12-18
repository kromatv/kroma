import { EmptyState, styles, useStyles } from '@kromatv/ui/kit';
import { ScrollView } from 'react-native';
import { GenreTiles } from '#mobile/components/genre-tiles.component';
import { PageHeader } from '#mobile/components/page-header.component';
import { Screen } from '#mobile/components/ui';
import { UnansweredPage } from '#mobile/components/unanswered-page.component';
import { useT } from '#mobile/lib/i18n';
import { useGutters } from '#mobile/lib/layout';
import { useLibraryGenres } from '#mobile/lib/library-genres.hook';
import { spacing } from '#mobile/lib/theme';

export default function Genres() {
  const s = useStyles(sDefinition);

  const t = useT();
  const gutters = useGutters();
  const { lookup, genres, showcases } = useLibraryGenres();

  if (lookup.data === undefined) {
    return <UnansweredPage lookup={lookup} title={t('nav.genres')} />;
  }

  return (
    <Screen padded={false}>
      <PageHeader title={t('nav.genres')} />
      {genres.length === 0 ? (
        <EmptyState.Root layout="fill" icon="category">
          <EmptyState.Title>{t('genres.empty')}</EmptyState.Title>
        </EmptyState.Root>
      ) : (
        <ScrollView contentContainerStyle={[s.content, gutters.style]}>
          <GenreTiles genres={genres} showcases={showcases} />
        </ScrollView>
      )}
    </Screen>
  );
}

const sDefinition = styles({
  content: { pt: spacing.sm, pb: spacing.xl },
});
