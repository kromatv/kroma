import { useT } from '@kromatv/ui';
import { libraryMatches } from '#tv/features/catalog/search/library-matches';
import { useSearchAnswers } from '#tv/features/catalog/use-search-answers.hook';
import {
  type SearchTileHandlers,
  useSearchTiles,
} from '#tv/features/catalog/use-search-tiles.hook';
import { useConnection } from '#tv/shared/providers/connection';

/** The tiles that answer `query`. A server that cannot search leaves it to the
 * catalogue already loaded. */
export function useFoundTiles(query: string, handlers: SearchTileHandlers) {
  const { movies, shows } = useConnection();
  const t = useT();
  const offline = (asked: string) => libraryMatches(asked, { movies, shows }, t);
  return useSearchTiles(useSearchAnswers(query, offline), handlers);
}
