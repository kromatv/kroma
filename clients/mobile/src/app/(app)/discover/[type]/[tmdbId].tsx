import { hasPermission } from '@kromatv/client/accounts';
import { type DiscoverDetail, TmdbKind, tmdbKindOf } from '@kromatv/client/discovery';
import { formatRuntime, sizedImageUrl } from '@kromatv/core';
import { useAskForTitle } from '@kromatv/core/react';
import { Box, Button, styles, useStyles } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useWindowDimensions } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { DiscoverEpisodes } from '#mobile/components/discover-episodes.component';
import { TrailerButton } from '#mobile/components/trailer-button.component';
import { CastRail } from '#mobile/components/detail.component';
import { DetailHero } from '#mobile/components/detail-hero.component';
import { HeroMeta } from '#mobile/components/hero-meta.component';
import { ErrorBanner, ExpandableText, SectionTitle } from '#mobile/components/ui';
import { UnansweredPage } from '#mobile/components/unanswered-page.component';
import { heroArtWidth } from '#mobile/lib/hero-height';
import { useT } from '#mobile/lib/i18n';
import { contentWidth, useGutters } from '#mobile/lib/layout';
import { routeParam } from '#mobile/lib/nav';
import { useClient, useSession } from '#mobile/lib/session';
import { spacing } from '#mobile/lib/theme';

function AskAction({ detail }: Readonly<{ detail: DiscoverDetail }>) {
  const t = useT();
  const client = useClient();
  const { status, asking, failed, ask } = useAskForTitle(client, detail);
  return (
    <>
      <Button
        variant="outline"
        icon="download"
        loading={asking}
        disabled={status !== null}
        label={status ? t('requests.newRequestExisting') : t('discover.request')}
        onPress={ask}
      />
      {failed ? <ErrorBanner message={t('discover.requestFailed')} /> : null}
    </>
  );
}

export default function DiscoverRoute() {
  const params = useLocalSearchParams<{ type?: string; tmdbId?: string }>();
  const kind = TmdbKind.safeParse(routeParam(params.type));
  const tmdbId = Number(routeParam(params.tmdbId));
  if (!(kind.success && Number.isFinite(tmdbId))) {
    return <Redirect href="/" />;
  }
  return <DiscoverScreen kind={kind.data} tmdbId={tmdbId} />;
}

function DiscoverScreen({ kind, tmdbId }: Readonly<{ kind: TmdbKind; tmdbId: number }>) {
  const s = useStyles(sDefinition);

  const t = useT();
  const client = useClient();
  const { user } = useSession();
  const frame = useWindowDimensions();
  const gutters = useGutters();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  const fiche = useQuery(client.query.discovery.detail(kind, tmdbId));

  if (fiche.data === undefined) {
    return <UnansweredPage lookup={fiche} message={t('requests.ledgerFailed')} />;
  }

  const detail = fiche.data;
  if (detail.localId) {
    const owned = detail.kind === 'show' ? `/show/${detail.localId}` : `/item/${detail.localId}`;
    return <Redirect href={owned} />;
  }

  const span = detail.seasons.length
    ? t('content.seasonCount', { count: detail.seasons.length })
    : formatRuntime(t, (detail.runtimeMin ?? 0) * 60_000);
  const kindLabel = t(detail.kind === 'show' ? 'discover.kindShow' : 'discover.kindMovie');

  return (
    <Animated.ScrollView
      style={s.screen}
      contentContainerStyle={{ paddingBottom: spacing.xl }}
      onScroll={onScroll}
      scrollEventThrottle={16}
    >
      <DetailHero
        scrollY={scrollY}
        art={sizedImageUrl(
          client.media.artwork.resolve(detail.backdropUrl ?? detail.posterUrl),
          heroArtWidth(frame),
        )}
        seed={String(detail.tmdbId)}
        title={detail.title}
        context={`${kindLabel} · ${t('discover.notInLibrary')}`}
        meta={<DiscoverMeta detail={detail} span={span} />}
      />

      <Box style={[s.body, gutters.style]}>
        <Box style={s.column}>
          {user && hasPermission(user, 'requests.create') ? <AskAction detail={detail} /> : null}
          <TrailerButton
            kind={tmdbKindOf(detail.kind)}
            tmdbId={detail.tmdbId}
            title={detail.title}
          />
          {detail.overview ? <ExpandableText>{detail.overview}</ExpandableText> : null}
        </Box>
      </Box>

      {detail.kind === 'show' ? (
        <DiscoverEpisodes tmdbId={detail.tmdbId} seasons={detail.seasons} />
      ) : null}

      {detail.cast.length > 0 ? (
        <Box>
          <SectionTitle>{t('content.cast')}</SectionTitle>
          <CastRail cast={detail.cast} />
        </Box>
      ) : null}
    </Animated.ScrollView>
  );
}

function DiscoverMeta({ detail, span }: Readonly<{ detail: DiscoverDetail; span: string }>) {
  return <HeroMeta facts={[detail.year, span, detail.genres[0]]} rating={detail.rating} />;
}

const sDefinition = styles({
  screen: { flex: true, bg: 'bg' },
  body: { pt: spacing.md },
  column: { gap: spacing.md, maxW: contentWidth.reading },
});
