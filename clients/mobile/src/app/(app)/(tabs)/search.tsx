// Shows a suggested list and the genres to browse while the query is empty;
// debounced results render as a poster grid.

import type { MediaItem } from '@kromatv/client/media';
import { sizedImageUrl } from '@kromatv/core';
import { useDebouncedValue } from '@kromatv/core/react';
import {
  Box,
  EmptyState,
  Field,
  Icon,
  radius as cornerRadius,
  styles,
  Text,
  typeSpec as textRoles,
  useStyles,
} from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type CardModel, movieCard, PosterCard, showCard } from '#mobile/components/cards';
import { FadeImage } from '#mobile/components/fade-image.component';
import { KeptSearchResults } from '#mobile/components/kept-search-results.component';
import { GenreTiles } from '#mobile/components/genre-tiles.component';
import { PosterGrid } from '#mobile/components/poster-grid.component';
import { gridMetrics } from '#mobile/lib/poster-columns';
import { PeopleStrip } from '#mobile/components/people-strip.component';
import { Loading, SectionTitle } from '#mobile/components/ui';
import { discoverCard } from '#mobile/lib/discover';
import { useT } from '#mobile/lib/i18n';
import { useLibraryGenres } from '#mobile/lib/library-genres.hook';
import { useBeyondLibrary } from '#mobile/lib/use-beyond-library.hook';
import { contentWidth, useGutters, usePageWidth } from '#mobile/lib/layout';
import { useServerReachable } from '#mobile/lib/offline/offline';
import { usePlay } from '#mobile/lib/play.hook';
import { useClient } from '#mobile/lib/session';
import { radius, spacing, TAB_BAR_CLEARANCE, type } from '#mobile/lib/theme';

function SuggestedRow({ item }: Readonly<{ item: MediaItem }>) {
  const s = useStyles(sDefinition);

  const client = useClient();
  const router = useRouter();
  const { play } = usePlay();
  const gutters = useGutters();
  return (
    <Pressable
      onPress={() => router.push(`/item/${item.id}` as never)}
      style={({ pressed }) => [s.suggestRow, gutters.style, pressed && s.suggestRowPressed]}
    >
      <FadeImage
        uri={sizedImageUrl(
          client.media.artwork.backdropFor(item) ?? client.media.artwork.posterFor(item),
          480,
        )}
        seed={item.id}
        radius={radius.sm}
        style={s.suggestThumb}
      />
      <Text lines={2} style={s.suggestTitle}>
        {item.metadata?.title ?? item.title}
      </Text>
      <Pressable
        onPress={() => void play(item.id)}
        hitSlop={8}
        style={({ pressed }) => [s.suggestPlay, pressed && s.suggestPlayPressed]}
      >
        <Icon name="player-play-filled" size={16} />
      </Pressable>
    </Pressable>
  );
}

const SUGGESTED_MAX = 12;

function ForYou() {
  const t = useT();
  const client = useClient();
  const suggested = useQuery({ ...client.query.playback.forYou(), staleTime: 10 * 60_000 });
  const items = (suggested.data ?? []).slice(0, SUGGESTED_MAX);
  if (items.length === 0) {
    return null;
  }
  return (
    <Box>
      <SectionTitle>{t('content.forYou')}</SectionTitle>
      {items.map((item) => (
        <SuggestedRow key={item.id} item={item} />
      ))}
    </Box>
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

function SearchIdle() {
  return (
    <ScrollView
      contentContainerStyle={{ paddingBottom: TAB_BAR_CLEARANCE }}
      keyboardShouldPersistTaps="handled"
    >
      <ForYou />
      <BrowseGenres />
    </ScrollView>
  );
}

function Results({
  query,
  fromServer,
}: Readonly<{ query: string; fromServer: () => React.ReactElement | null }>) {
  const offline = !useServerReachable() && query.length >= 2;
  return offline ? <KeptSearchResults query={query} /> : fromServer();
}

export default function Search() {
  const s = useStyles(sDefinition);

  const t = useT();
  const client = useClient();
  const width = usePageWidth();
  const insets = useSafeAreaInsets();
  const gutters = useGutters();
  const { cardW } = gridMetrics(width, gutters.left + gutters.right);
  const [query, setQuery] = useState('');
  const q = useDebouncedValue(query.trim(), 300);

  const results = useQuery({
    ...client.query.media.search(q, { limit: 60 }),
    enabled: q.length >= 2,
    placeholderData: (prev) => prev,
  });
  const beyond = useBeyondLibrary(q);

  const cards: CardModel[] = (results.data?.results ?? []).map((hit) =>
    hit.type === 'show' ? showCard(hit.show, client, cardW) : movieCard(hit.item, client, cardW),
  );
  const elsewhere: CardModel[] = (beyond.data?.results ?? [])
    .filter((entry) => !entry.inLibrary)
    .map((entry) => discoverCard(entry, client, cardW));
  const people = results.data?.people ?? [];

  const beyondBlock =
    elsewhere.length > 0 ? (
      <Box>
        <SectionTitle>{t('discover.sectionDiscover')}</SectionTitle>
        <Box style={[s.beyondRow, gutters.style]}>
          {elsewhere.map((card) => (
            <PosterCard key={card.key} card={card} width={cardW} labelled />
          ))}
        </Box>
      </Box>
    ) : undefined;

  function searchBody(): React.ReactElement | null {
    if (q.length >= 2 && results.isPending) {
      return <Loading label={t('common.loading')} />;
    }
    if (q.length >= 2 && (cards.length > 0 || people.length > 0 || beyondBlock)) {
      return (
        <PosterGrid
          cards={cards}
          gutters={gutters}
          header={
            <>
              <PeopleStrip people={people} />
              {cards.length > 0 ? (
                <SectionTitle>{t('discover.sectionLibrary')}</SectionTitle>
              ) : null}
            </>
          }
          footer={beyondBlock}
        />
      );
    }
    if (q.length >= 2 && results.isSuccess) {
      return (
        <EmptyState.Root layout="fill" icon="search">
          <EmptyState.Title>{t('search.noResults')}</EmptyState.Title>
          <EmptyState.Hint>{t('search.placeholder')}</EmptyState.Hint>
        </EmptyState.Root>
      );
    }
    return <SearchIdle />;
  }

  return (
    <Box style={[s.screen, { paddingTop: insets.top + spacing.sm }]}>
      <Box style={[s.inputBox, gutters.style]}>
        <Text style={s.pageTitle}>{t('nav.search')}</Text>
        <Box style={s.field}>
          <Field.Root
            label={t('search.placeholder')}
            hideLabel
            value={query}
            onValueChange={setQuery}
          >
            <Field.Input icon="search" placeholder={t('search.placeholder')} />
          </Field.Root>
        </Box>
      </Box>
      <Results query={q} fromServer={searchBody} />
    </Box>
  );
}

const sDefinition = styles({
  screen: { flex: true, bg: 'bg' },
  inputBox: { gap: spacing.sm, pb: spacing.md },
  pageTitle: { ...type.display, fontSize: textRoles.heading.size },
  field: { maxW: contentWidth.list },
  suggestRow: { row: true, align: 'center', gap: 12, py: 6 },
  suggestRowPressed: { bg: 'surface1' },
  suggestThumb: { w: 130, h: 73 },
  suggestTitle: { ...type.body, flex: true, fontWeight: '600' },
  suggestPlay: {
    center: true,
    w: 38,
    h: 38,
    radius: cornerRadius.search,
    border: 'textMuted',
    borderWidth: 1.5,
  },
  suggestPlayPressed: { border: 'text', bg: 'surface2' },
  beyondRow: { row: true, wrap: true, gap: 12 },
});
