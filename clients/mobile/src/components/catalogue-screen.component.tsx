// Shared catalogue browser for the Films / Series tabs: the masthead and its
// filter strip, an exact-fit poster grid, and the A-Z rail beside it.

import { AlphabetRail, RAIL_RESERVE } from '@kromatv/app';
import type { KromaClient } from '@kromatv/client';
import type { MediaCard, Show, ShowCard } from '@kromatv/client/media';
import {
  collectGenres,
  genreLabel,
  type LanguageFilter,
  languagesByStream,
  letterMarks,
  type SortMode,
  sizedImageUrl,
  sortTitles,
  titleLetter,
} from '@kromatv/core';
import { Box, EmptyState, styles, useStyles } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { narrowCatalogue } from '#mobile/lib/catalogue-filter';
import { type ItemRange, lettersOnScreen } from '#mobile/lib/grid-scroll';
import { useT } from '#mobile/lib/i18n';
import { useGutters, usePageWidth } from '#mobile/lib/layout';
import type { Lookup } from '#mobile/lib/offline/answer';
import { useRecheckServer } from '#mobile/lib/offline/offline';
import { useClient } from '#mobile/lib/session';
import { CatalogueHeader } from './catalogue-header.component';
import { type CardModel, movieCard, showCard } from './cards';
import { LanguageChip } from './language-chip.component';
import { gridMetrics } from '#mobile/lib/poster-columns';
import { PosterGrid, type PosterGridHandle } from './poster-grid.component';
import { NoAnswer } from './no-answer.component';

// Under this the grid is a couple of flicks tall and the rail is noise.
const RAIL_MIN_ITEMS = 24;

type Title = MediaCard | ShowCard;

function featuredBackdrop(entries: readonly Title[], client: KromaClient): string | null {
  let best: { rating: number; url: string } | null = null;
  for (const entry of entries) {
    const url = client.media.artwork.backdropFor(entry);
    if (url === null) {
      continue;
    }
    const rating = entry.metadata?.rating ?? -1;
    if (best === null || rating > best.rating) {
      best = { rating, url };
    }
  }
  return best === null ? null : sizedImageUrl(best.url, 1200);
}

export function CatalogueScreen<T extends Title>({
  title,
  entries,
  kind,
  lookup,
  refreshing,
}: Readonly<{
  title: string;
  entries: T[] | undefined;
  kind: 'movie' | 'show';
  lookup: Lookup;
  refreshing: boolean;
}>) {
  const s = useStyles(sDefinition);

  const t = useT();
  const client = useClient();
  const recheck = useRecheckServer();
  const width = usePageWidth();
  const { height } = useWindowDimensions();
  const gutters = useGutters();
  const [sort, setSort] = useState<SortMode>('added');
  const [genre, setGenre] = useState<string | null>(null);
  const [languages, setLanguages] = useState<LanguageFilter>({});
  const [visible, setVisible] = useState<ItemRange | null>(null);
  const pendingJump = useRef<string | null>(null);
  const grid = useRef<PosterGridHandle>(null);
  const watched = useQuery({ ...client.query.playback.watched(), staleTime: 60_000 });
  const watchedIds = useMemo(() => new Set<string>(watched.data ?? []), [watched.data]);

  // Sorted and bucketed by the name on the card, not the scanned file's.
  const titled = useMemo(
    () => (entries ?? []).map((e) => ({ ...e, title: e.metadata?.title ?? e.title })),
    [entries],
  );
  const genres = useMemo(() => collectGenres(titled).slice(0, 14), [titled]);
  const streams = useMemo(() => languagesByStream(titled), [titled]);
  const filtered = useMemo(
    () => narrowCatalogue(titled, genre, languages),
    [titled, genre, languages],
  );
  const view = useMemo(() => sortTitles(filtered, sort), [filtered, sort]);
  const marks = useMemo(() => (sort === 'title' ? letterMarks(view) : []), [view, sort]);
  const letters = useMemo(() => new Set(filtered.map((e) => titleLetter(e.title))), [filtered]);
  const backdrop = useMemo(() => featuredBackdrop(filtered, client), [filtered, client]);

  // A landscape phone is too short for the alphabet, and flicks a wide grid.
  const showRail = height > width && filtered.length >= RAIL_MIN_ITEMS && letters.size > 1;
  const pad = { left: gutters.left, right: gutters.right + (showRail ? RAIL_RESERVE : 0) };
  const { cardW } = gridMetrics(width, pad.left + pad.right);
  const cards: CardModel[] = useMemo(
    () =>
      view.map((entry) => ({
        ...(kind === 'show'
          ? showCard(entry as Show, client, cardW)
          : movieCard(entry as MediaCard, client, cardW)),
        watched: watchedIds.has(entry.id),
      })),
    [view, kind, client, cardW, watchedIds],
  );

  const scrollToLetter = useCallback(
    (letter: string) => {
      const mark = marks.find((m) => m.letter === letter);
      if (mark) {
        grid.current?.scrollToItem(mark.index);
      }
    },
    [marks],
  );
  // A jump from another sort first flips to title order, then lands once the
  // re-sorted grid has rendered.
  const jump = (letter: string) => {
    if (sort === 'title') {
      scrollToLetter(letter);
      return;
    }
    pendingJump.current = letter;
    setSort('title');
  };
  useEffect(() => {
    if (pendingJump.current === null || sort !== 'title') {
      return;
    }
    scrollToLetter(pendingJump.current);
    pendingJump.current = null;
  }, [sort, scrollToLetter]);

  if (entries === undefined) {
    return <NoAnswer lookups={[lookup]} />;
  }
  const refresh = () => {
    recheck();
    void lookup.refetch();
  };

  const active = genre === null ? undefined : genres.find((g) => g.slug === genre);
  const header = (
    <CatalogueHeader
      title={title}
      eyebrow={active ? genreLabel(t, active.name) : t('browse.library')}
      countText={t(kind === 'show' ? 'browse.count.series' : 'browse.count.movies', {
        count: view.length,
      })}
      backdrop={backdrop}
      sort={sort}
      onSort={setSort}
      filters={streams.map(({ stream, languages: spoken }) => (
        <LanguageChip
          key={stream}
          stream={stream}
          languages={spoken}
          value={languages[stream]}
          onValueChange={(code) => setLanguages((was) => ({ ...was, [stream]: code }))}
        />
      ))}
      genres={genres}
      genre={genre}
      onGenre={setGenre}
      insetRight={showRail ? RAIL_RESERVE : 0}
    />
  );

  return (
    <Box style={s.screen}>
      <PosterGrid
        ref={grid}
        cards={cards}
        gutters={pad}
        header={header}
        onVisibleItems={setVisible}
        empty={
          <EmptyState.Root layout="fill" icon="movie">
            <EmptyState.Title>{t('search.noResults')}</EmptyState.Title>
          </EmptyState.Root>
        }
        refreshing={refreshing}
        onRefresh={refresh}
      />
      {showRail ? (
        <AlphabetRail
          available={letters}
          range={lettersOnScreen(marks, view.length, visible)}
          onJump={jump}
        />
      ) : null}
    </Box>
  );
}

const sDefinition = styles({
  screen: { flex: true, bg: 'bg' },
});
