import { useQuery } from '@tanstack/react-query';
import type { BrowseSearch } from '#web/features/catalog/browse-search';
import { Spotlight } from '#web/features/catalog/home/spotlight.component';
import { useWebRuntime } from '#web/shared/lib/web-runtime';

export interface BrowseSpotlightProps {
  kind: 'movies' | 'shows';
  search: BrowseSearch;
}

/** The spotlight section of the films or the series page, drawn as the home
 * draws its own: a title picked for the viewer, or a collection of that kind.
 * Nothing while a filter narrows the page. */
export function BrowseSpotlight({ kind, search }: Readonly<BrowseSpotlightProps>) {
  const runtime = useWebRuntime();
  const { data } = useQuery(runtime.queries.userQueries.band(kind));
  if (!data || search.genre || search.audio || search.subtitles) {
    return null;
  }
  return <Spotlight section={data} />;
}
