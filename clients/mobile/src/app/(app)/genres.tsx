import { Icon, styles, useStyles } from '@kromatv/ui/kit';
import { ScrollView } from 'react-native';
import { GenreTiles } from '#mobile/components/genre-tiles.component';
import { PageHeader } from '#mobile/components/page-header.component';
import { EmptyState, Loading, Screen } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { useGutters } from '#mobile/lib/layout';
import { useLibraryGenres } from '#mobile/lib/library-genres.hook';
import { spacing } from '#mobile/lib/theme';

export default function Genres() {
  const s = useStyles(sDefinition);

  const t = useT();
  const gutters = useGutters();
  const { pending, genres, showcases } = useLibraryGenres();

  if (pending) {
    return <Loading label={t('common.loading')} />;
  }

  return (
    <Screen padded={false}>
      <PageHeader title={t('nav.genres')} />
      {genres.length === 0 ? (
        <EmptyState
          icon={<Icon name="category" size={34} thickness={1.8} color="textMuted" />}
          title={t('genres.empty')}
        />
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
