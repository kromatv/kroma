// Movie / episode detail: cinematic hero, Netflix-style action block, genre
// chips, cast and similar rails.

import type { KromaClient } from '@kromatv/client';
import { ItemId, type MediaItem } from '@kromatv/client/media';
import { ageRatingOf, episodeTag, qualityBadge, resumeSeconds, sizedImageUrl } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { formatTimecode } from '@kromatv/ui/intl';
import { Box, styles, useStyles } from '@kromatv/ui/kit';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useWindowDimensions } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { MediaRail, movieCard } from '#mobile/components/cards';
import { CastRail, DetailActions, GenreChips } from '#mobile/components/detail.component';
import { DetailHero } from '#mobile/components/detail-hero.component';
import { HeroMeta } from '#mobile/components/hero-meta.component';
import { ErrorView, ExpandableText, Loading, SectionTitle } from '#mobile/components/ui';
import { heroRuntime } from '#mobile/lib/hero-meta';
import { heroArtWidth } from '#mobile/lib/hero-height';
import { useT } from '#mobile/lib/i18n';
import { SplitColumns, useGutters } from '#mobile/lib/layout';
import { routeParam } from '#mobile/lib/nav';
import { usePlay } from '#mobile/lib/play.hook';
import { useClient } from '#mobile/lib/session';
import { posterWidth, spacing } from '#mobile/lib/theme';

const LOGO_W = 720;

function episodeContext(media: MediaItem): string | undefined {
  if (media.kind !== 'episode' || !media.showTitle) {
    return undefined;
  }
  const numbering = episodeTag(media);
  return numbering ? `${media.showTitle} · ${numbering}` : media.showTitle;
}

// With a TV connected, Play stops meaning "here": the label says where it will land.
function playLabel(t: Translate, device: string | undefined, resumeSec: number): string {
  if (device) {
    return t('cast.playOn', { device });
  }
  if (resumeSec > 0) {
    return t('player.resumeAt', { time: formatTimecode(resumeSec) });
  }
  return t('player.play');
}

function itemBackdrop(
  client: KromaClient,
  media: MediaItem,
  frame: Readonly<{ width: number; height: number }>,
): string | null {
  const { artwork } = client.media;
  return sizedImageUrl(artwork.backdropFor(media) ?? artwork.posterFor(media), heroArtWidth(frame));
}

function titleLogo(client: KromaClient, media: MediaItem): string | null {
  return media.kind === 'episode'
    ? null
    : client.media.artwork.resolve(media.metadata?.logoUrl, LOGO_W);
}

function reportPath(media: MediaItem, title: string): string {
  const kind = media.kind === 'episode' ? 'episode' : 'movie';
  return `/report/${media.id}?kind=${kind}&title=${encodeURIComponent(title)}`;
}

function ItemMeta({ media }: Readonly<{ media: MediaItem }>) {
  const t = useT();
  return (
    <HeroMeta
      facts={[media.year, heroRuntime(t, media.durationMs, media.metadata?.runtime)]}
      rating={media.metadata?.rating}
      ageRating={ageRatingOf(media.metadata)}
      badge={qualityBadge(media)}
    />
  );
}

export default function ItemRoute() {
  const id = routeParam(useLocalSearchParams<{ id?: string }>().id);
  return id ? <ItemDetail id={ItemId.parse(id)} /> : <Redirect href="/" />;
}

function ItemDetail({ id }: Readonly<{ id: ItemId }>) {
  const s = useStyles(sDefinition);

  const t = useT();
  const client = useClient();
  const router = useRouter();
  const { play, device } = usePlay();
  const frame = useWindowDimensions();
  const gutters = useGutters();
  const queryClient = useQueryClient();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });

  const item = useQuery(client.query.media.item(id));
  const progress = useQuery({ ...client.query.playback.itemProgress(id), staleTime: 15_000 });
  const watchedQuery = client.query.playback.watched();
  const watchedIds = useQuery(watchedQuery);
  const similar = useQuery({ ...client.query.media.similar(id), staleTime: 10 * 60_000 });

  const isWatched = (watchedIds.data ?? []).includes(id);
  const toggleWatched = useMutation({
    mutationFn: () =>
      isWatched ? client.playback.unmarkWatched(id) : client.playback.markWatched(id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: watchedQuery.queryKey }),
  });

  if (item.isPending) {
    return <Loading label={t('common.loading')} />;
  }
  if (item.isError) {
    return (
      <ErrorView
        message={t('error.serverBody')}
        retryLabel={t('error.retry')}
        onRetry={() => item.refetch()}
      />
    );
  }

  const media = item.data;
  const backdrop = itemBackdrop(client, media, frame);
  const title = media.metadata?.title ?? media.title;
  const resumeSec = resumeSeconds(progress.data, media.durationMs);
  const cardW = posterWidth(frame.width);
  const cast = media.metadata?.cast ?? [];

  return (
    <Animated.ScrollView
      style={s.screen}
      contentContainerStyle={{ paddingBottom: spacing.xl }}
      onScroll={onScroll}
      scrollEventThrottle={16}
    >
      <DetailHero
        scrollY={scrollY}
        art={backdrop}
        seed={media.id}
        title={title}
        logo={titleLogo(client, media)}
        context={episodeContext(media)}
        meta={<ItemMeta media={media} />}
      />

      {/* Tablets: actions column beside the overview column. */}
      <SplitColumns
        style={[s.body, gutters.style]}
        left={
          <DetailActions
            playLabel={playLabel(t, device?.name, resumeSec)}
            onPlay={() => void play(media.id, resumeSec * 1000)}
            watched={isWatched}
            onToggleWatched={() => toggleWatched.mutate()}
            onReport={() => router.push(reportPath(media, title))}
            item={media}
          />
        }
        right={
          <>
            {media.metadata?.overview ? (
              <ExpandableText>{media.metadata.overview}</ExpandableText>
            ) : null}
            <GenreChips meta={media.metadata} />
          </>
        }
      />

      {cast.length > 0 ? (
        <Box>
          <SectionTitle>{t('content.cast')}</SectionTitle>
          <CastRail cast={cast} />
        </Box>
      ) : null}

      {similar.data?.length ? (
        <Box>
          <SectionTitle>{t('content.similarTitles')}</SectionTitle>
          <MediaRail cards={similar.data.map((m) => movieCard(m, client, cardW))} />
        </Box>
      ) : null}
    </Animated.ScrollView>
  );
}

const sDefinition = styles({
  screen: { flex: true, bg: 'bg' },
  body: { gap: spacing.lg, pt: spacing.md },
});
