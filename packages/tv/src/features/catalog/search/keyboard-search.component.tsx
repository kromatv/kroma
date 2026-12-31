import {
  Box,
  FocusColumn,
  FocusRegion,
  FocusScroll,
  keyRowWidth,
  type NodeHandle,
  styles,
} from '@kromatv/ui/kit';
import { type ReactNode, useRef } from 'react';
import { GenreShortcuts } from '#tv/features/catalog/search/genre-shortcuts.component';
import { resultsWidth } from '#tv/features/catalog/search/results-width';
import { SearchField } from '#tv/features/catalog/search/search-field.component';
import { SearchHeader } from '#tv/features/catalog/search/search-header.component';
import type { SearchQuery } from '#tv/features/catalog/search/use-search-query.hook';
import type { HeldTitle } from '#tv/features/catalog/title-menu.hook';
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
  onHold: (title: HeldTitle) => void;
  children: ReactNode;
}

const hasTiles = ({ people, sections }: SearchTiles) =>
  people.length > 0 || sections.some(({ hits }) => hits.length > 0);

function enter(results: NodeHandle | null) {
  results?.forget();
  results?.focus();
}

function WaysIn({ recent }: Readonly<Pick<KeyboardSearchProps, 'recent'>>) {
  return (
    <FocusScroll
      style={s.shortcuts}
      contentStyle={s.ways}
      reveal="nearest"
      offsetFromStart={RING_ROOM}
    >
      {recent}
      <GenreShortcuts width={KEYBOARD_W} />
    </FocusScroll>
  );
}

function Listening({ search }: Readonly<Pick<KeyboardSearchProps, 'search'>>) {
  const voice = useVoiceSearchBackend();
  if (!voice || !search.listening) {
    return null;
  }
  return <TvVoiceSearch backend={voice} onText={search.setQuery} onDone={search.stopListening} />;
}

/** The search typed on our own keyboard, the results beside it. The keys and the
 * results are two columns to the remote too, so Right at the end of a line of
 * keys reaches the posters. So does Enter on a real keyboard. */
export function KeyboardSearch(props: Readonly<KeyboardSearchProps>) {
  const { search, tiles, recent, onHold, children } = props;
  const { back } = useNav();
  const voice = useVoiceSearchBackend();
  const { query, setQuery, listen } = search;
  const results = useRef<NodeHandle>(null);
  return (
    <Box fill z={10} bg="bg" px={SCREEN_PAD} pt={48} pb={44}>
      <SearchHeader />
      <FocusRegion style={s.columns}>
        <FocusColumn style={s.keyboard}>
          <SearchField query={query} onQuery={setQuery} onListen={voice ? listen : undefined} />
          <SearchKeyboard
            value={query}
            onValueChange={setQuery}
            onClose={back}
            onSubmit={() => hasTiles(tiles) && enter(results.current)}
          />
          <WaysIn recent={recent} />
        </FocusColumn>
        <FocusRegion ref={results} style={s.results}>
          <TvSearchResults {...tiles} width={RESULTS_W} onHold={onHold} />
        </FocusRegion>
      </FocusRegion>
      <Listening search={search} />
      {children}
    </Box>
  );
}

const KEYBOARD_W = keyRowWidth('tv');
const COLUMN_GAP = 52;
const RING_ROOM = 16;
const RESULTS_W = resultsWidth(STAGE_W - SCREEN_PAD * 2 - KEYBOARD_W - COLUMN_GAP);

const s = styles({
  columns: { row: true, flex: true, gap: COLUMN_GAP, minH: 0 },
  keyboard: { w: KEYBOARD_W, shrink: 0 },
  shortcuts: { flex: true, minH: 0, mx: -RING_ROOM },
  ways: { pt: 28, pb: RING_ROOM, px: RING_ROOM, gap: 24 },
  results: { flex: true, minH: 0 },
});
