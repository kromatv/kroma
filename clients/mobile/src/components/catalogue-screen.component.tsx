import { AlphabetRail, RAIL_RESERVE } from '@kromatv/app';
import { Box, EmptyState, styles, useStyles } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { useWindowDimensions } from 'react-native';
import { useT } from '#mobile/lib/i18n';
import { useGutters, usePageWidth } from '#mobile/lib/layout';
import type { Lookup } from '#mobile/lib/offline/answer';
import { useRecheckServer } from '#mobile/lib/offline/offline';
import { gridMetrics } from '#mobile/lib/poster-columns';
import { useClient } from '#mobile/lib/session';
import { type CardModel, movieCard, showCard } from './cards';
import { CatalogueMasthead } from './catalogue-masthead.component';
import { type CatalogueTitle, type CatalogueView, useCatalogueView } from './catalogue-view.hook';
import { useLetterRail } from './letter-rail.hook';
import { NoAnswer } from './no-answer.component';
import { PosterGrid } from './poster-grid.component';

// Under this the grid is a couple of flicks tall and the rail is noise.
const RAIL_MIN_ITEMS = 24;

interface Page {
  title: string;
  kind: 'movie' | 'show';
  refreshing: boolean;
}

interface CatalogueScreenProps extends Page {
  entries: readonly CatalogueTitle[] | undefined;
  lookup: Lookup;
}

/** A tab of the library, films or series: its masthead and filters, a grid of
 *  posters, and the alphabet beside it. */
export function CatalogueScreen({ entries, lookup, ...page }: Readonly<CatalogueScreenProps>) {
  const watched = useQuery({ ...useClient().query.playback.watched(), staleTime: 60_000 });
  const recheck = useRecheckServer();
  if (entries === undefined) {
    return <NoAnswer lookups={[lookup]} />;
  }
  const refresh = () => {
    recheck();
    void lookup.refetch();
  };
  return <Catalogue {...page} entries={entries} watched={watched.data ?? []} onRefresh={refresh} />;
}

function useCards(
  { titles }: CatalogueView,
  { watched, width }: { watched: readonly string[]; width: number },
): CardModel[] {
  const client = useClient();
  const seen = new Set(watched);
  return titles.map((entry) => {
    const card = 'kind' in entry ? movieCard(entry, client, width) : showCard(entry, client, width);
    return Object.assign(card, { watched: seen.has(entry.id) });
  });
}

function useRailRoom({ titles, letters }: CatalogueView) {
  const { height } = useWindowDimensions();
  const width = usePageWidth();
  const { left, right } = useGutters();
  // A landscape phone is too short for the alphabet, and flicks a wide grid.
  const railed = height > width && titles.length >= RAIL_MIN_ITEMS && letters.size > 1;
  const reserve = railed ? RAIL_RESERVE : 0;
  const gutters = { left, right: right + reserve };
  return { railed, reserve, gutters, cardW: gridMetrics(width, left + gutters.right).cardW };
}

interface CatalogueProps extends Page {
  entries: readonly CatalogueTitle[];
  watched: readonly string[];
  onRefresh: () => void;
}

function Catalogue(props: Readonly<CatalogueProps>) {
  const { entries, watched, refreshing, onRefresh, ...heading } = props;
  const s = useStyles(sDefinition);
  const t = useT();
  const view = useCatalogueView(entries);
  const { railed, reserve, gutters, cardW } = useRailRoom(view);
  const cards = useCards(view, { watched, width: cardW });
  const { grid, range, jump, setVisible } = useLetterRail(view, cards.length);
  return (
    <Box style={s.screen}>
      <PosterGrid
        ref={grid}
        cards={cards}
        gutters={gutters}
        header={<CatalogueMasthead {...heading} view={view} insetRight={reserve} />}
        onVisibleItems={setVisible}
        empty={
          <EmptyState.Root layout="fill" icon="movie">
            <EmptyState.Title>{t('search.noResults')}</EmptyState.Title>
          </EmptyState.Root>
        }
        refreshing={refreshing}
        onRefresh={onRefresh}
      />
      {railed ? <AlphabetRail available={view.letters} range={range} onJump={jump} /> : null}
    </Box>
  );
}

const sDefinition = styles({
  screen: { flex: true, bg: 'bg' },
});
