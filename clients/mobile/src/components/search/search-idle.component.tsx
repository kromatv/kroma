import { Box } from '@kromatv/ui/kit';
import { ScrollView } from 'react-native';
import { GenreTiles } from '#mobile/components/genre-tiles.component';
import { SectionTitle } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { useGutters } from '#mobile/lib/layout';
import { useLibraryGenres } from '#mobile/lib/library-genres.hook';
import { TAB_BAR_CLEARANCE } from '#mobile/lib/theme';
import { SuggestedTitles } from './suggested-titles.component';

/** The search tab with nothing searched for: suggestions, then the genres of
 *  the library. */
export function SearchIdle() {
  return (
    <ScrollView
      contentContainerStyle={{ paddingBottom: TAB_BAR_CLEARANCE }}
      keyboardShouldPersistTaps="handled"
    >
      <SuggestedTitles />
      <BrowseGenres />
    </ScrollView>
  );
}

function BrowseGenres() {
  const t = useT();
  const gutters = useGutters();
  const { genres, showcases } = useLibraryGenres();
  if (genres.length === 0) {
    return null;
  }
  return (
    <Box>
      <SectionTitle>{t('search.browseGenres')}</SectionTitle>
      <Box style={gutters.style}>
        <GenreTiles genres={genres} showcases={showcases} />
      </Box>
    </Box>
  );
}
