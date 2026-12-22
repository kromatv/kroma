import { Box, FocusColumn, FocusRegion, keyRowWidth, styles, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { resultsWidth } from '#tv/features/catalog/search/results-width';
import { SearchField } from '#tv/features/catalog/search/search-field.component';
import { SearchHeader } from '#tv/features/catalog/search/search-header.component';
import type { SearchQuery } from '#tv/features/catalog/search/use-search-query.hook';
import { TvSearchResults } from '#tv/features/catalog/tv-search-results.component';
import { TvVoiceSearch } from '#tv/features/catalog/tv-voice-search.component';
import type { SearchTiles } from '#tv/features/catalog/use-search-tiles.hook';
import { useNav } from '#tv/shared/navigation/router';
import { useVoiceSearchBackend } from '#tv/shared/search/voice-search';
import { SCREEN_PAD, STAGE_W } from '#tv/shared/stage';
import { SearchKeyboard } from '#tv/shared/ui';

interface KeyboardSearchProps {
  search: SearchQuery;
  tiles: SearchTiles;
  recent: ReactNode;
  children: ReactNode;
}

/** The search typed on our own keyboard, the results beside it. The keys and the
 * results are two columns to the remote too, so Right at the end of a line of
 * keys reaches the posters. */
export function KeyboardSearch({ search, tiles, recent, children }: Readonly<KeyboardSearchProps>) {
  const s = useStyles(sDefinition);
  const { back } = useNav();
  const voice = useVoiceSearchBackend();
  const { query, setQuery, listening, listen, stopListening } = search;
  return (
    <Box fill z={10} bg="bg" px={SCREEN_PAD} pt={48} pb={44}>
      <SearchHeader />
      <FocusRegion style={s.columns}>
        <FocusColumn style={s.keyboard}>
          <SearchField query={query} onQuery={setQuery} onListen={voice ? listen : undefined} />
          <SearchKeyboard value={query} onValueChange={setQuery} onClose={back} />
          {recent}
        </FocusColumn>
        <TvSearchResults {...tiles} query={query} width={RESULTS_W} />
      </FocusRegion>
      {listening && voice ? (
        <TvVoiceSearch backend={voice} onText={setQuery} onDone={stopListening} />
      ) : null}
      {children}
    </Box>
  );
}

const KEYBOARD_W = keyRowWidth('tv');
const COLUMN_GAP = 52;
const RESULTS_W = resultsWidth(STAGE_W - SCREEN_PAD * 2 - KEYBOARD_W - COLUMN_GAP);

const sDefinition = styles({
  columns: { row: true, flex: true, gap: COLUMN_GAP, minH: 0 },
  keyboard: { w: KEYBOARD_W, shrink: 0 },
});
