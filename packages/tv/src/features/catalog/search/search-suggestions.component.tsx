import { entryId, entryPoster } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { PosterCard, Text } from '@kromatv/ui/kit';
import { useHomeTile } from '#tv/features/catalog/home/use-home-tile.hook';
import { PosterSection } from '#tv/features/catalog/search/poster-section.component';
import { suggestedSection } from '#tv/features/catalog/search/suggested-section';
import type { HeldTitle } from '#tv/features/catalog/title-menu.hook';
import { useClient } from '#tv/shared/navigation/router';
import { useRecommend } from '#tv/shared/providers/recommend';

const MOST = 12;
const POSTER_W = 320;

interface SearchSuggestionsProps {
  width?: number;
  onHold: (title: HeldTitle) => void;
}

/** The titles a search offers before a word is typed, read from the home already loaded. */
export function SearchSuggestions({ width, onHold }: Readonly<SearchSuggestionsProps>) {
  const t = useT();
  const client = useClient();
  const tileOf = useHomeTile(onHold);
  const suggested = suggestedSection(useRecommend().sections);
  if (!suggested) {
    return (
      <Text variant="leadTv" color="textDim">
        {t('search.empty')}
      </Text>
    );
  }
  return (
    <PosterSection title={suggested.title} width={width}>
      {suggested.items.slice(0, MOST).map((entry) => (
        <PosterCard
          key={entryId(entry)}
          {...tileOf(entry)}
          art={entryPoster(client, entry, POSTER_W)}
          caption="fallback"
        />
      ))}
    </PosterSection>
  );
}
