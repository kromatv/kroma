import { hasPermission } from '@kromatv/client/accounts';
import { type DiscoverDetail, type TmdbKind, tmdbKindOf } from '@kromatv/client/discovery';
import { formatRuntime } from '@kromatv/core';
import { useAskForTitle } from '@kromatv/core/react';
import { Box, Button, styles, useStyles } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { Redirect } from 'expo-router';
import { DiscoverEpisodes } from '#mobile/components/discover-episodes.component';
import { HeroMeta } from '#mobile/components/hero-meta.component';
import { CastSection } from '#mobile/components/title-page/cast-section.component';
import { TitlePage } from '#mobile/components/title-page/title-page.component';
import { TrailerButton } from '#mobile/components/trailer-button.component';
import { ErrorBanner, ExpandableText } from '#mobile/components/ui';
import { UnansweredPage } from '#mobile/components/unanswered-page.component';
import { useT } from '#mobile/lib/i18n';
import { contentWidth, useGutters } from '#mobile/lib/layout';
import { useClient, useSession } from '#mobile/lib/session';
import { spacing } from '#mobile/lib/theme';

type DetailProps = Readonly<{ detail: DiscoverDetail }>;

function AskAction({ detail }: DetailProps) {
  const t = useT();
  const { status, asking, failed, ask } = useAskForTitle(useClient(), detail);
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

function DiscoverMeta({ detail }: DetailProps) {
  const t = useT();
  const { year, seasons, runtimeMin, genres, rating } = detail;
  const span =
    seasons.length > 0
      ? t('content.seasonCount', { count: seasons.length })
      : formatRuntime(t, (runtimeMin ?? 0) * 60_000);
  return <HeroMeta facts={[year, span, genres[0]]} rating={rating} />;
}

function DiscoverBody({ detail }: DetailProps) {
  const s = useStyles(sDefinition);
  const gutters = useGutters();
  const { user } = useSession();
  return (
    <Box style={[s.body, gutters.style]}>
      <Box style={s.column}>
        {user && hasPermission(user, 'requests.create') ? <AskAction detail={detail} /> : null}
        <TrailerButton kind={tmdbKindOf(detail.kind)} tmdbId={detail.tmdbId} title={detail.title} />
        {detail.overview ? <ExpandableText>{detail.overview}</ExpandableText> : null}
      </Box>
    </Box>
  );
}

function DiscoverPage({ detail }: DetailProps) {
  const t = useT();
  const { artwork } = useClient().media;
  const isShow = detail.kind === 'show';
  const kind = t(isShow ? 'discover.kindShow' : 'discover.kindMovie');
  return (
    <TitlePage
      art={artwork.resolve(detail.backdropUrl ?? detail.posterUrl)}
      seed={String(detail.tmdbId)}
      title={detail.title}
      context={`${kind} · ${t('discover.notInLibrary')}`}
      meta={<DiscoverMeta detail={detail} />}
    >
      <DiscoverBody detail={detail} />
      {isShow ? <DiscoverEpisodes tmdbId={detail.tmdbId} seasons={detail.seasons} /> : null}
      <CastSection cast={detail.cast} />
    </TitlePage>
  );
}

/** A title the library does not hold, as the provider knows it, and the way to
 *  ask for it. One the library holds by now leads to its own page. */
export function DiscoverScreen({ kind, tmdbId }: Readonly<{ kind: TmdbKind; tmdbId: number }>) {
  const t = useT();
  const lookup = useQuery(useClient().query.discovery.detail(kind, tmdbId));
  const detail = lookup.data;
  if (detail === undefined) {
    return <UnansweredPage lookup={lookup} message={t('requests.ledgerFailed')} />;
  }
  if (detail.localId) {
    const page = detail.kind === 'show' ? 'show' : 'item';
    return <Redirect href={`/${page}/${detail.localId}`} />;
  }
  return <DiscoverPage detail={detail} />;
}

const sDefinition = styles({
  body: { pt: spacing.md },
  column: { gap: spacing.md, maxW: contentWidth.reading },
});
