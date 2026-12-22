import { useT } from '@kromatv/ui';
import { useDeviceStore } from '@kromatv/ui/device-store';
import { useFocusNav } from '@kromatv/ui/kit';
import { useCallback, useState } from 'react';
import { KeyboardSearch } from '#tv/features/catalog/search/keyboard-search.component';
import { RecentSearches } from '#tv/features/catalog/search/recent-searches.component';
import { resultsWidth } from '#tv/features/catalog/search/results-width';
import { useFoundTiles } from '#tv/features/catalog/search/use-found-tiles.hook';
import { useSearchQuery } from '#tv/features/catalog/search/use-search-query.hook';
import { addRecentSearch, getRecentSearches } from '#tv/features/catalog/search-history';
import { useTitleMenu } from '#tv/features/catalog/title-menu.hook';
import { TvSearchResults } from '#tv/features/catalog/tv-search-results.component';
import { useNav } from '#tv/shared/navigation/router';
import { useSearchShell } from '#tv/shared/search/search-shell';

function useRecentSearches() {
  const storage = useDeviceStore();
  const [terms, setTerms] = useState(() => getRecentSearches(storage));
  const remember = useCallback(
    (found: string) => setTerms(addRecentSearch(found, storage)),
    [storage],
  );
  return { terms, remember };
}

/** Search with a live results grid, typed on our own keyboard or on the
 * platform's where that is the better one: Apple TV, whose keyboard is the only
 * thing that can hear dictation. The platform's draws its own field and header. */
export function TvSearch() {
  const t = useT();
  const { open: hold, onBack, menu } = useTitleMenu(useNav().back);
  useFocusNav({ onBack });
  const search = useSearchQuery();
  const { query, setQuery } = search;
  const { terms, remember } = useRecentSearches();
  const tiles = useFoundTiles(query, { remember, hold });
  const platform = useSearchShell();
  const recent = <RecentSearches terms={terms} onPick={setQuery} />;

  if (!platform) {
    return (
      <KeyboardSearch search={search} tiles={tiles} recent={recent}>
        {menu}
      </KeyboardSearch>
    );
  }
  return (
    <>
      <platform.Shell value={query} onChange={setQuery} placeholder={t('nav.search')}>
        {({ width }) => (
          <TvSearchResults {...tiles} query={query} width={resultsWidth(width)} header={recent} />
        )}
      </platform.Shell>
      {menu}
    </>
  );
}
